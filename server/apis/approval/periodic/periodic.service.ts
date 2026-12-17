import type { IApprovalNodeSnapshot, IApprovalTemplateSnapshot } from '~shared/types'
import { EntityManager } from '@mikro-orm/mysql'
import { BadRequestException, Injectable, Logger } from '@nestjs/common'
import { WorkflowClient, WorkflowSchedules } from '@nestjs/workflows'
import dayjs from 'dayjs'
import {
  SysApprovalCcEntity,
  SysApprovalInstanceEntity,
  SysApprovalLogEntity,
  SysApprovalTaskEntity,
  SysApprovalTemplateEntity,
  SysUserEntity,
} from '~db/entities'
import {
  ApprovalApproverTypeEnum,
  ApprovalInstanceStatusEnum,
  ApprovalMultiModeEnum,
  ApprovalTaskStatusEnum,
  YesOrNoEnum,
} from '~shared/enums'
import { advanceApprovalFlow, collectApprovalNodes, collectApprovalPath, flattenApprovalWidgets, getApprovalDefaultFormData, isApprovalValueEmpty, isApprovalWidgetRequired } from '~shared/utils'
import { ApprovalStreamService } from '../approval-stream.service'
import { ApprovalNotifier } from '../approval.notifier'
import { APPROVAL_PERIODIC_WORKFLOW_NAME, APPROVAL_WORKFLOW_NAME, APPROVAL_WORKFLOW_STATUS } from '../approval.steps'
import { ApprovalApproverService } from '../approver.service'
import { ApprovalDelegationService } from '../delegation/delegation.service'

/** 周期性审批固定使用国内时区，避免服务器时区不同导致 cron 偏移 */
const PERIODIC_TIMEZONE = 'Asia/Shanghai'

/** 模板周期配置同步给调度器时使用的 schedule id */
function scheduleIdOf(templateId: string) {
  return `approval-periodic:${templateId}`
}

/** 日志里统一把未知错误转成可读文本 */
function errorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : String(error)
}

/**
 * 周期性审批：把模板的 cron 配置同步成 `WorkflowSchedules`，由 `approval-periodic` 工作流按点生成实例。
 *
 * 调度实例只负责「到点创建一张审批单」，后续流转仍走 `approval-instance` 工作流；
 * 自动生成的表单值为空，因此带条件 / 自选审批人的模板需要谨慎使用（保存时会拦截自选节点）。
 */
@Injectable()
export class ApprovalPeriodicService {
  private readonly logger = new Logger(ApprovalPeriodicService.name)

  constructor(
    private readonly em: EntityManager,
    private readonly schedules: WorkflowSchedules,
    private readonly client: WorkflowClient,
    private readonly approverService: ApprovalApproverService,
    private readonly delegationService: ApprovalDelegationService,
    private readonly stream: ApprovalStreamService,
    private readonly notifier: ApprovalNotifier,
  ) {}

  /** 校验 cron 表达式：交给调度器解析，非法直接 400 */
  async validateCron(cron: string) {
    try {
      await this.schedules.preview({
        cron,
        tz: PERIODIC_TIMEZONE,
      }, {
        count: 1,
      })
    }
    catch {
      throw new BadRequestException('周期性发起 cron 表达式不正确')
    }
  }

  /** 模板保存 / 启停 / 删除后同步调度：不可用或停用时移除，否则按最新 cron 覆盖 */
  async syncSchedule(templateId: string) {
    try {
      const template = await this.em.fork().findOne(SysApprovalTemplateEntity, { id: templateId })

      if (!template
        || template.isDelete === YesOrNoEnum.YES
        || template.isAvailable !== YesOrNoEnum.YES
        || template.periodicEnabled !== YesOrNoEnum.YES
        || !template.periodicCron
        || !template.periodicApplicantId) {
        await this.removeSchedule(templateId)
        return
      }

      await this.schedules.upsert(scheduleIdOf(templateId), {
        workflow: APPROVAL_PERIODIC_WORKFLOW_NAME,
        cron: template.periodicCron,
        tz: PERIODIC_TIMEZONE,
        input: {
          templateId,
          applicantId: template.periodicApplicantId,
        },
        overlap: 'skip',
        missed: 'skip',
      })
    }
    catch (error) {
      // 调度同步失败不回滚模板保存，记录日志由运维补偿
      this.logger.warn(`周期性审批调度同步失败（模板 ${templateId}）：${errorMessage(error)}`)
    }
  }

  async removeSchedule(templateId: string) {
    try {
      await this.schedules.remove(scheduleIdOf(templateId))
    }
    catch (error) {
      this.logger.warn(`周期性审批调度移除失败（模板 ${templateId}）：${errorMessage(error)}`)
    }
  }

  /** 周期跳过：记录错误日志并通知管理员，返回 null 让调度工作流正常结束 */
  private async skipOccurrence(title: string, reason: string): Promise<null> {
    this.logger.error(`周期性审批跳过：${reason}`)

    await this.notifier.notifyPeriodicSkip(title, reason)

    return null
  }

  /**
   * 工作流步骤：按模板与发起人生成一张审批实例。
   *
   * 返回 `null` 表示本次不生成（模板停用 / 条件全部不满足 / 审批人不可用），
   * 不抛错以免把调度工作流标记为 failed、影响健康检查。
   */
  async submitOccurrence(input: { templateId: string, applicantId: string }) {
    const em = this.em.fork()
    const template = await em.findOne(SysApprovalTemplateEntity, {
      id: input.templateId,
      isAvailable: YesOrNoEnum.YES,
      isDelete: YesOrNoEnum.NO,
    })

    if (!template || template.periodicEnabled !== YesOrNoEnum.YES) {
      return await this.skipOccurrence(input.templateId, '模板不存在、已停用或未开启周期性发起')
    }

    const applicant = await em.findOne(SysUserEntity, {
      id: input.applicantId,
      isAvailable: YesOrNoEnum.YES,
      isDelete: YesOrNoEnum.NO,
    }, {
      populate: ['depts'],
    })

    if (!applicant) {
      return await this.skipOccurrence(template.templateName, `模板 ${template.templateKey} 的发起人不可用`)
    }

    const applicantDeptId = applicant.depts[0]?.id ?? null

    const graph = template.flowGraph

    if (!graph) {
      return await this.skipOccurrence(template.templateName, `模板 ${template.templateKey} 未配置流程图`)
    }

    const snapshotNodes: IApprovalNodeSnapshot[] = collectApprovalNodes(graph).map((node, index) => ({
      nodeId: node.id,
      nodeOrder: index + 1,
      nodeName: node.data.name.trim(),
      approverType: node.data.approverType ?? ApprovalApproverTypeEnum.USER,
      approverValues: node.data.approverValues ?? [],
      multiMode: node.data.multiMode ?? ApprovalMultiModeEnum.ANY,
      allowTransfer: node.data.allowTransfer ?? true,
    }))

    const snapshot: IApprovalTemplateSnapshot = {
      templateId: template.id,
      templateKey: template.templateKey,
      templateName: template.templateName,
      version: template.version,
      formSchema: template.formSchema,
      ccUserIds: template.ccUserIds ?? [],
      nodes: snapshotNodes,
      flowGraph: graph,
    }

    // 周期发起使用设计器默认值；条件按默认值求值
    const formData = getApprovalDefaultFormData(template.formSchema)
    const missingFields = flattenApprovalWidgets(template.formSchema)
      .filter(widget => isApprovalWidgetRequired(widget) && isApprovalValueEmpty(formData[widget.field]))
      .map(widget => widget.title || widget.field)

    if (missingFields.length > 0) {
      return await this.skipOccurrence(
        template.templateName,
        `必填字段未配置默认值：${missingFields.join('、')}`,
      )
    }

    // 默认值固定，提交时即可确定执行路径，走不到的分支不进入快照
    const path = collectApprovalPath(graph, formData)
    const pathNodeIds = new Set(path.approvalNodes.map(node => node.id))
    const leadingCcNodes = advanceApprovalFlow(graph, null, formData).ccNodes

    snapshot.nodes = snapshotNodes.filter(node => pathNodeIds.has(node.nodeId))

    if (snapshot.nodes.length === 0) {
      return await this.skipOccurrence(
        template.templateName,
        `模板 ${template.templateKey} 在当前表单值下没有任何审批节点`,
      )
    }

    if (snapshot.nodes.some(node => node.approverType === ApprovalApproverTypeEnum.SELF_SELECT)) {
      return await this.skipOccurrence(template.templateName, `模板 ${template.templateKey} 含发起人自选节点`)
    }

    // 部门主管节点按发起人部门解析负责人；同一申请人只查一次部门链
    let deptLeaders: string[] | null = null

    for (const node of snapshot.nodes) {
      if (node.approverType !== ApprovalApproverTypeEnum.DEPT_LEADER) {
        continue
      }

      deptLeaders ??= await this.approverService.resolveDeptLeader(applicantDeptId, applicant.id)

      if (deptLeaders.length === 0) {
        return await this.skipOccurrence(
          template.templateName,
          `模板 ${template.templateKey} 的节点「${node.nodeName}」找不到部门负责人`,
        )
      }

      node.approverValues = deptLeaders
    }

    const firstNode = snapshot.nodes[0]
    const resolvedApprovers = new Map<number, string[]>()

    // 周期发起的申请人固定，出现自审节点时直接跳过本次，避免生成无法处理的单据
    for (const node of snapshot.nodes) {
      const approvers = await this.approverService.resolve(node)

      if (approvers.includes(applicant.id)) {
        return await this.skipOccurrence(
          template.templateName,
          `模板 ${template.templateKey} 的节点「${node.nodeName}」会由发起人本人审批`,
        )
      }

      // 周期实例同样冻结审批人解析结果
      node.resolvedApproverValues = approvers
      resolvedApprovers.set(node.nodeOrder, approvers)
    }

    const firstApprovers = resolvedApprovers.get(firstNode.nodeOrder) ?? []

    if (firstApprovers.length === 0) {
      return await this.skipOccurrence(
        template.templateName,
        `模板 ${template.templateKey} 的首节点没有可用审批人`,
      )
    }

    const title = `${template.templateName} - ${applicant.userName} - ${dayjs().format('YYYY-MM-DD')}`

    // 周期发起同样应用委托：新任务改派给代理人
    const assignees = await this.delegationService.resolveAssignees(firstApprovers)
    const notifyUserIds = assignees.map(assignee => assignee.approverId)
    // 模板级抄送人 + 路径上第一个审批节点之前的抄送节点
    const periodicCcUserIds = [
      ...new Set([
        ...snapshot.ccUserIds ?? [],
        ...leadingCcNodes.flatMap(node => node.data.ccUserIds ?? []),
      ]),
    ].filter(userId => userId !== applicant.id)

    const id = await em.transactional(async (tx) => {
      const instance = tx.create(SysApprovalInstanceEntity, {
        templateId: template.id,
        templateSnapshot: snapshot,
        title,
        formData,
        applicantId: applicant.id,
        applicantDeptId,
        status: ApprovalInstanceStatusEnum.PENDING,
        currentNodeOrder: firstNode.nodeOrder,
        currentNodeId: firstNode.nodeId ?? null,
        submittedAt: new Date(),
        workflowStatus: APPROVAL_WORKFLOW_STATUS.running,
      })

      await tx.persist(instance).flush()

      instance.workflowId = instance.id

      for (const assignee of assignees) {
        tx.create(SysApprovalTaskEntity, {
          instanceId: instance.id,
          nodeId: firstNode.nodeId ?? null,
          nodeOrder: firstNode.nodeOrder,
          nodeName: firstNode.nodeName,
          approverId: assignee.approverId,
          originApproverId: assignee.originApproverId,
          status: ApprovalTaskStatusEnum.PENDING,
        })
      }

      tx.persist(tx.create(SysApprovalLogEntity, {
        instanceId: instance.id,
        operatorId: applicant.id,
        action: 'SUBMIT',
        detail: {
          nodeId: firstNode.nodeId ?? null,
          nodeOrder: firstNode.nodeOrder,
          nodeName: firstNode.nodeName,
          periodic: true,
        },
      }))

      for (const ccNode of leadingCcNodes) {
        tx.persist(tx.create(SysApprovalLogEntity, {
          instanceId: instance.id,
          operatorId: applicant.id,
          action: 'CC',
          detail: {
            nodeId: ccNode.id,
            nodeName: ccNode.data.name.trim(),
            ccUserIds: ccNode.data.ccUserIds ?? [],
          },
        }))
      }

      for (const ccUserId of periodicCcUserIds) {
        tx.persist(tx.create(SysApprovalCcEntity, {
          instanceId: instance.id,
          userId: ccUserId,
          isRead: YesOrNoEnum.NO,
        }))
      }

      await tx.flush()

      await this.client.start(APPROVAL_WORKFLOW_NAME, { instanceId: instance.id }, {
        id: instance.id,
        transaction: tx,
      })

      return instance.id
    })

    await this.stream.publishTodoChanged([
      ...notifyUserIds,
      ...periodicCcUserIds,
    ])
    await this.notifier.notifyTodo(notifyUserIds, {
      instanceId: id,
      title,
      nodeName: firstNode.nodeName,
    })

    if (periodicCcUserIds.length > 0) {
      await this.notifier.notifyCc(periodicCcUserIds, {
        instanceId: id,
        title,
        nodeName: firstNode.nodeName,
      })
    }

    return id
  }
}
