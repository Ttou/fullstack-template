import type { TransactionalAdapterMikroOrm } from '~server/customs'
import type { SubmitApprovalInstanceReqDto } from '~shared/dtos'
import type { IApprovalInstanceStatusEnum } from '~shared/enums'
import type { IApprovalFlowNode, IApprovalNodeSnapshot, IApprovalTemplateSnapshot } from '~shared/types'
import type { ApprovalDecisionPayload } from '../approval.signals'
import type { IApprovalWorkflowState } from '../approval.types'
import { EntityManager } from '@mikro-orm/mysql'
import { TransactionHost } from '@nestjs-cls/transactional'
import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common'
import { WorkflowClient } from '@nestjs/workflows'
import dayjs from 'dayjs'
import {
  SysApprovalCcEntity,
  SysApprovalInstanceEntity,
  SysApprovalLogEntity,
  SysApprovalTaskEntity,
  SysApprovalTemplateEntity,
  SysConfigEntity,
} from '~db/entities'
import { CacheService } from '~nestjs-modules/cache'
import { ContextService } from '~server/modules/context'
import { ApprovalApproverTypeEnum, ApprovalInstanceStatusEnum, ApprovalMultiModeEnum, ApprovalTaskStatusEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'
import { advanceApprovalFlow, collectApprovalNodes, collectApprovalPath, normalizeApprovalFormData, pickApprovalFormData } from '~shared/utils'
import { ApprovalStreamService } from '../approval-stream.service'
import { ApprovalNotifier } from '../approval.notifier'
import { APPROVAL_WORKFLOW_NAME, APPROVAL_WORKFLOW_STATUS } from '../approval.steps'
import { ApprovalApproverService } from '../approver.service'
import { ApprovalDelegationService } from '../delegation/delegation.service'
import { validateApprovalFormData } from './instance-form.validator'

/** 发起幂等键有效期：10 分钟内重复提交返回首次生成的实例 */
const SUBMIT_IDEMPOTENCY_TTL = 10 * 60 * 1000
/** 表单值最大序列化体积：防止超大 JSON 写入数据库 */
const MAX_FORM_DATA_BYTES = 200_000

/**
 * 审批实例服务：发起 / 撤回 / 催办与工作流推进。
 *
 * 列表、详情与候选查询已拆到 `ApprovalInstanceQueryService`，表单二次校验拆到
 * `instance-form.validator`，这里只保留写操作与工作流步骤。
 */
@Injectable()
export class ApprovalInstanceService {
  private readonly logger = new Logger(ApprovalInstanceService.name)

  constructor(
    private readonly em: EntityManager,
    private readonly cacheService: CacheService,
    private readonly contextService: ContextService,
    private readonly approverService: ApprovalApproverService,
    private readonly delegationService: ApprovalDelegationService,
    private readonly transactionHost: TransactionHost<TransactionalAdapterMikroOrm>,
    private readonly client: WorkflowClient,
    private readonly stream: ApprovalStreamService,
    private readonly notifier: ApprovalNotifier,
  ) {}

  /**
   * 发起审批：先按 `requestId` 做幂等占位，成功后缓存实例 ID。
   *
   * 双击或客户端重试带同一个 `requestId` 时只会创建一张单；占位失败且首次请求已完成时直接返回原实例。
   */
  async submit(dto: SubmitApprovalInstanceReqDto) {
    const user = this.contextService.getCurrentUser()
    const idempotencyKey = dto.requestId
      ? `approval-submit:${user.id}:${dto.requestId}`
      : null

    if (idempotencyKey) {
      const acquired = await this.cacheService.setIfAbsent(idempotencyKey, 'pending', SUBMIT_IDEMPOTENCY_TTL)

      if (!acquired) {
        const existingId = await this.cacheService.get<string>(idempotencyKey)

        if (existingId && existingId !== 'pending') {
          return { id: existingId }
        }

        throw new ConflictException('审批正在提交，请勿重复操作')
      }
    }

    try {
      const id = await this.submitInstance(dto, user)

      if (idempotencyKey) {
        await this.cacheService.set(idempotencyKey, id, SUBMIT_IDEMPOTENCY_TTL)
      }

      return { id }
    }
    catch (error) {
      // 发起失败释放占位，允许用户修正后重试
      if (idempotencyKey) {
        await this.cacheService.delete(idempotencyKey)
      }

      throw error
    }
  }

  /**
   * 实际的发起逻辑：实例 + 首个节点任务 + 日志 + 工作流启动在同一事务里。
   *
   * 模板与节点在这里冻进快照；首个节点解析不到审批人时直接拒绝，不产生空单。
   */
  private async submitInstance(
    dto: SubmitApprovalInstanceReqDto,
    user: ReturnType<ContextService['getCurrentUser']>,
  ): Promise<string> {
    if (JSON.stringify(dto.formData).length > MAX_FORM_DATA_BYTES) {
      throw new BadRequestException('表单内容过大，请精简后重试')
    }

    const em = this.em.fork()
    const template = await em.findOne(SysApprovalTemplateEntity, {
      id: dto.templateId,
      isAvailable: YesOrNoEnum.YES,
      isDelete: YesOrNoEnum.NO,
    })

    if (!template) {
      throw new BadRequestException('审批模板不存在或已停用')
    }

    // 驳回后重新提交：只允许原发起人用原模板重提，且原单必须已驳回
    if (dto.resubmitFromId) {
      const origin = await em.findOne(SysApprovalInstanceEntity, {
        id: dto.resubmitFromId,
        isDelete: YesOrNoEnum.NO,
      })

      if (!origin) {
        throw new BadRequestException('原审批不存在')
      }

      if (origin.applicantId !== user.id) {
        throw new ForbiddenException('只能重新提交自己的申请')
      }

      if (origin.status !== ApprovalInstanceStatusEnum.REJECTED) {
        throw new BadRequestException('只有已驳回的审批可以重新提交')
      }

      if (origin.templateId !== template.id) {
        throw new BadRequestException('重新提交必须使用原审批模板')
      }

      if (origin.templateSnapshot.version !== template.version && !dto.confirmResubmitVersionChange) {
        throw new ConflictException('原审批使用的模板已更新，请确认表单字段变化后再重新提交')
      }
    }

    const rawFormData = pickApprovalFormData(template.formSchema, dto.formData)
    validateApprovalFormData(template.formSchema, rawFormData)
    const formData = normalizeApprovalFormData(template.formSchema, rawFormData)

    if (JSON.stringify(formData).length > MAX_FORM_DATA_BYTES) {
      throw new BadRequestException('表单内容过大，请精简后重试')
    }

    const graph = template.flowGraph

    if (!graph) {
      throw new BadRequestException('审批模板未配置流程图，请先在流程设计器中保存')
    }

    // 快照按图节点生成，节点 ID 是运行态推进的唯一依据
    const snapshotNodes: IApprovalNodeSnapshot[] = collectApprovalNodes(graph).map((node, index) => ({
      nodeId: node.id,
      nodeOrder: index + 1,
      nodeName: node.data.name.trim(),
      approverType: node.data.approverType ?? ApprovalApproverTypeEnum.USER,
      approverValues: node.data.approverValues ?? [],
      multiMode: node.data.multiMode ?? ApprovalMultiModeEnum.ANY,
      allowTransfer: node.data.allowTransfer ?? true,
    }))

    // 条件只依赖冻结的表单值：提交时就能确定整条路径，走不到的分支直接从快照剔除
    const path = collectApprovalPath(graph, formData)
    const pathNodeIds = new Set(path.approvalNodes.map(node => node.id))
    const activeNodes = snapshotNodes.filter(node => pathNodeIds.has(node.nodeId))
    const skippedNodes = snapshotNodes.filter(node => !pathNodeIds.has(node.nodeId))

    if (activeNodes.length === 0) {
      throw new BadRequestException('当前表单值没有匹配到需要审批的节点，请检查流程配置')
    }

    // 第一个审批节点之前的抄送节点在发起时直接写入
    const initial = advanceApprovalFlow(graph, null, formData)
    const leadingCcNodes = initial.ccNodes
    const firstNode = activeNodes.find(node => node.nodeId === initial.approvalNode?.id)

    if (!firstNode) {
      throw new BadRequestException('当前表单值没有匹配到需要审批的节点，请检查流程配置')
    }

    const snapshot: IApprovalTemplateSnapshot = {
      templateId: template.id,
      templateKey: template.templateKey,
      templateName: template.templateName,
      version: template.version,
      formSchema: template.formSchema,
      ccUserIds: template.ccUserIds ?? [],
      nodes: activeNodes,
      flowGraph: graph,
    }

    // 自选节点由申请人选择审批人，选择结果随快照冻结，后续推进按用户 ID 解析
    await this.fillSelfSelectedApprovers(snapshot.nodes, dto.nodeApprovers)

    // 部门主管节点按发起人部门逐级向上查找负责人，同样冻结进快照
    await this.fillDeptLeaderApprovers(snapshot.nodes, user.deptIds?.[0], user.id)

    const resolvedApprovers = new Map<number, string[]>()

    // 逐个节点解析并拦截自审：发起人不能成为本次审批的审批人
    for (const node of snapshot.nodes) {
      const approvers = await this.approverService.resolve(node)

      if (approvers.includes(user.id)) {
        throw new BadRequestException(`节点「${node.nodeName}」的审批人是发起人本人，请调整模板或由他人发起`)
      }

      // 冻结解析结果：ROLE 节点后续不再随角色成员变化
      node.resolvedApproverValues = approvers
      resolvedApprovers.set(node.nodeOrder, approvers)
    }

    const firstApprovers = resolvedApprovers.get(firstNode.nodeOrder) ?? []

    if (firstApprovers.length === 0) {
      throw new BadRequestException(`节点「${firstNode.nodeName}」没有可用的审批人`)
    }

    // 生效中的委托把新任务改派给代理人，原审批人记在任务的 originApproverId 上
    const firstAssignees = await this.delegationService.resolveAssignees(firstApprovers)
    const firstNotifyUserIds = firstAssignees.map(assignee => assignee.approverId)
    // 模板级抄送人 + 路径上第一个审批节点之前的抄送节点，统一在发起时展开
    const submitCcUserIds = [
      ...new Set([
        ...snapshot.ccUserIds ?? [],
        ...leadingCcNodes.flatMap(node => node.data.ccUserIds ?? []),
      ]),
    ].filter(ccUserId => ccUserId !== user.id)

    const title = (dto.title?.trim() || `${template.templateName} - ${user.userName} - ${dayjs().format('YYYY-MM-DD')}`).slice(0, 128)

    const id = await this.transactionHost.withTransaction(async () => {
      const tx = this.transactionHost.tx
      const instance = tx.create(SysApprovalInstanceEntity, {
        templateId: template.id,
        templateSnapshot: snapshot,
        title,
        formData,
        resubmitFromId: dto.resubmitFromId ?? null,
        applicantId: user.id,
        applicantDeptId: user.deptIds?.[0] ?? null,
        status: ApprovalInstanceStatusEnum.PENDING,
        currentNodeOrder: firstNode.nodeOrder,
        currentNodeId: firstNode.nodeId ?? null,
        submittedAt: new Date(),
        workflowStatus: APPROVAL_WORKFLOW_STATUS.running,
      })

      await tx.persist(instance).flush()

      // 工作流 id 用实例 id：同 id 重复启动只会复用已有实例，天然幂等
      instance.workflowId = instance.id

      for (const assignee of firstAssignees) {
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
        operatorId: user.id,
        action: 'SUBMIT',
        detail: {
          nodeId: firstNode.nodeId ?? null,
          nodeOrder: firstNode.nodeOrder,
          nodeName: firstNode.nodeName,
          // 条件不满足被跳过的节点，便于发起后核对走了哪条分支
          skippedNodes: skippedNodes.map(node => ({
            nodeId: node.nodeId ?? null,
            nodeOrder: node.nodeOrder,
            nodeName: node.nodeName,
          })),
        },
      }))

      for (const ccNode of leadingCcNodes) {
        tx.persist(tx.create(SysApprovalLogEntity, {
          instanceId: instance.id,
          operatorId: user.id,
          action: 'CC',
          detail: {
            nodeId: ccNode.id,
            nodeName: ccNode.data.name.trim(),
            ccUserIds: ccNode.data.ccUserIds ?? [],
          },
        }))
      }

      // 抄送只知会：按快照与路径展开，发起人自己被抄送没有意义
      for (const ccUserId of submitCcUserIds) {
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

    // 审批人与抄送人的角标都变了，提交成功后再推送（事务已提交，推送失败不影响业务）
    await this.stream.publishTodoChanged([
      ...firstNotifyUserIds,
      ...submitCcUserIds,
    ])
    await this.notifier.notifyTodo(firstNotifyUserIds, {
      instanceId: id,
      title,
      nodeName: firstNode.nodeName,
    })

    if (submitCcUserIds.length > 0) {
      await this.notifier.notifyCc(submitCcUserIds, {
        instanceId: id,
        title,
        nodeName: firstNode.nodeName,
      })
    }

    return id
  }

  /**
   * 把申请人选择的审批人写入自选节点。
   *
   * 只处理本次生效的节点（条件不满足的节点已在快照里剔除），选择结果冻结进快照，
   * 后续节点推进与详情展示都无需再关心审批人来源。
   */
  private async fillSelfSelectedApprovers(
    nodes: IApprovalNodeSnapshot[],
    selections: SubmitApprovalInstanceReqDto['nodeApprovers'],
  ) {
    const selectionMap = new Map((selections ?? []).map(item => [item.nodeOrder, item.approverIds]))

    for (const node of nodes) {
      if (node.approverType !== ApprovalApproverTypeEnum.SELF_SELECT) {
        continue
      }

      const approverIds = [
        ...new Set(selectionMap.get(node.nodeOrder) ?? []),
      ]

      if (approverIds.length === 0) {
        throw new BadRequestException(`节点「${node.nodeName}」需要由发起人选择审批人`)
      }

      const validIds = await this.approverService.resolve({
        ...node,
        approverValues: approverIds,
      })

      if (validIds.length !== approverIds.length) {
        throw new BadRequestException(`节点「${node.nodeName}」选择的审批人不可用，请重新选择`)
      }

      node.approverValues = validIds
    }
  }

  /**
   * 部门主管节点：按发起人部门逐级向上查找负责人并写入快照。
   *
   * 任何生效的部门主管节点找不到负责人都拒绝发起，避免生成无人可审的实例。
   */
  private async fillDeptLeaderApprovers(
    nodes: IApprovalNodeSnapshot[],
    deptId?: string | null,
    applicantId?: string | null,
  ) {
    const cache = new Map<string, string[]>()

    for (const node of nodes) {
      if (node.approverType !== ApprovalApproverTypeEnum.DEPT_LEADER) {
        continue
      }

      const cacheKey = deptId ?? ''
      let leaders = cache.get(cacheKey)

      if (!leaders) {
        leaders = await this.approverService.resolveDeptLeader(deptId, applicantId)
        cache.set(cacheKey, leaders)
      }

      if (leaders.length === 0) {
        throw new BadRequestException(`节点「${node.nodeName}」找不到发起人部门的负责人，请先在部门设置中配置负责人`)
      }

      node.approverValues = leaders
    }
  }

  /**
   * 发起人撤回：只有审批中、且当前节点没人处理过才允许。
   *
   * `client.cancel()` 没有事务参数，业务提交后再调用；失败只记日志（见方案 §9 的运维处理）。
   */
  async cancel(id: string, reason?: string) {
    const user = this.contextService.getCurrentUser()

    const { canceledApprovers, title, ccUserIds } = await this.transactionHost.withTransaction(async () => {
      const tx = this.transactionHost.tx
      const instance = await tx.findOne(SysApprovalInstanceEntity, {
        id,
        isDelete: YesOrNoEnum.NO,
      })

      if (!instance) {
        throw new NotFoundException('审批实例不存在')
      }

      if (instance.applicantId !== user.id) {
        throw new ForbiddenException('只有发起人可以撤回')
      }

      if (instance.status !== ApprovalInstanceStatusEnum.PENDING) {
        throw new BadRequestException('只有审批中的实例可以撤回')
      }

      const handled = await tx.count(SysApprovalTaskEntity, {
        instanceId: id,
        nodeOrder: instance.currentNodeOrder,
        status: {
          $in: [
            ApprovalTaskStatusEnum.APPROVED,
            ApprovalTaskStatusEnum.REJECTED,
          ],
        },
      })

      if (handled > 0) {
        throw new BadRequestException('当前节点已有人处理，不能撤回')
      }

      instance.status = ApprovalInstanceStatusEnum.CANCELED
      instance.currentNodeOrder = null
      instance.currentNodeId = null
      instance.finishedAt = new Date()

      // 撤回前先捞出待处理任务，事务提交后据此推送待办变更
      const pendingTasks = await tx.find(SysApprovalTaskEntity, {
        instanceId: id,
        status: ApprovalTaskStatusEnum.PENDING,
      })

      await tx.nativeUpdate(SysApprovalTaskEntity, {
        instanceId: id,
        status: ApprovalTaskStatusEnum.PENDING,
      }, {
        status: ApprovalTaskStatusEnum.CANCELED,
      })

      tx.persist(tx.create(SysApprovalLogEntity, {
        instanceId: id,
        operatorId: user.id,
        action: 'CANCEL',
        detail: {
          reason: reason ?? null,
        },
      }))

      return {
        canceledApprovers: pendingTasks.map(task => task.approverId),
        title: instance.title,
        ccUserIds: instance.templateSnapshot.ccUserIds ?? [],
      }
    })

    await this.stream.publishTodoChanged([
      ...canceledApprovers,
      ...ccUserIds,
    ])
    // 待办已作废，知会当前节点的审批人
    await this.notifier.notifyResult(canceledApprovers, {
      instanceId: id,
      title,
      status: ApprovalInstanceStatusEnum.CANCELED,
      comment: reason,
    })

    if (ccUserIds.length > 0) {
      await this.notifier.notifyCcResult(ccUserIds, {
        instanceId: id,
        title,
        status: ApprovalInstanceStatusEnum.CANCELED,
        comment: reason,
      })
    }

    try {
      await this.client.cancel(id, reason ?? '发起人撤回')
    }
    catch (error) {
      // 业务已置为 CANCELED，工作流稍后重放 cancel 即可，不阻塞响应；
      // 此时工作流状态保持 running，真实状态以 journal 为准
      this.logger.warn(`撤回工作流失败，可稍后重试：${String(error)}`)

      return { id }
    }

    await this.em.fork().nativeUpdate(SysApprovalInstanceEntity, { id }, {
      workflowStatus: APPROVAL_WORKFLOW_STATUS.cancelled,
    })

    return { id }
  }

  /** 手动催办：发起人或管理员对当前节点待处理审批人发一次提醒 */
  async remind(id: string) {
    const user = this.contextService.getCurrentUser()
    const em = this.em.fork()
    const instance = await em.findOne(SysApprovalInstanceEntity, {
      id,
      isDelete: YesOrNoEnum.NO,
    })

    if (!instance) {
      throw new NotFoundException('审批实例不存在')
    }

    if (instance.status !== ApprovalInstanceStatusEnum.PENDING || instance.currentNodeOrder == null) {
      throw new BadRequestException('只有审批中的实例可以催办')
    }

    const canRemind = instance.applicantId === user.id
      || user.permissions?.includes(PermissionEnum.APPROVAL_INSTANCE_FIND_ALL)

    if (!canRemind) {
      throw new ForbiddenException('只有发起人或管理员可以催办')
    }

    const node = instance.templateSnapshot.nodes.find(item => item.nodeOrder === instance.currentNodeOrder)
    const nodeName = node?.nodeName ?? `节点 ${instance.currentNodeOrder}`

    await this.notifier.remindPending({
      instanceId: instance.id,
      nodeOrder: instance.currentNodeOrder,
      nodeName,
    })

    return { id }
  }

  /**
   * 失败工作流一键重试：只处理审批中且工作流真实状态为 failed 的实例。
   *
   * `workflow_status` 只是冗余展示，重试前以 `client.getStatus()` 为准；
   * 重试成功后把冗余状态改回 running，worker 会从 journal 继续执行。
   */
  async retryWorkflow(id: string) {
    const em = this.em.fork()
    const instance = await em.findOne(SysApprovalInstanceEntity, {
      id,
      isDelete: YesOrNoEnum.NO,
    })

    if (!instance) {
      throw new NotFoundException('审批实例不存在')
    }

    if (instance.status !== ApprovalInstanceStatusEnum.PENDING) {
      throw new BadRequestException('只有审批中的实例可以重试')
    }

    const status = await this.client.getStatus(id)

    if (!status) {
      throw new BadRequestException('审批工作流实例不存在，无法重试')
    }

    if (status.status !== 'failed') {
      throw new BadRequestException(`当前工作流状态为「${status.status}」，只有失败实例可以重试`)
    }

    try {
      await this.client.retry(id)
    }
    catch (error) {
      throw new BadRequestException(`重试失败：${error instanceof Error
        ? error.message
        : String(error)}`)
    }

    instance.workflowStatus = APPROVAL_WORKFLOW_STATUS.running
    this.contextService.bindCurrentUserToEntity(instance, 'update')
    await em.flush()

    return { id, workflowStatus: instance.workflowStatus }
  }

  /** 工作流步骤：读取审批超时提醒配置，缺省 24 小时 / 3 次 */
  async loadReminderSettings(): Promise<{ intervalHours: number, maxCount: number }> {
    const configs = await this.em.fork().find(SysConfigEntity, {
      configKey: {
        $in: [
          'sys.approval.reminderIntervalHours',
          'sys.approval.reminderMaxCount',
        ],
      },
      isDelete: YesOrNoEnum.NO,
    }, {
      fields: [
        'configKey',
        'configValue',
      ],
    })
    const configMap = new Map(configs.map(config => [config.configKey, config.configValue]))
    const interval = Number(configMap.get('sys.approval.reminderIntervalHours'))
    const maxCount = Number(configMap.get('sys.approval.reminderMaxCount'))

    return {
      intervalHours: Number.isFinite(interval) && interval >= 1
        ? Math.floor(interval)
        : 24,
      maxCount: Number.isFinite(maxCount) && maxCount >= 0
        ? Math.floor(maxCount)
        : 3,
    }
  }

  /** 工作流步骤：读实例当前待处理的节点；已结束（或不存在）返回 null */
  async loadWorkflowState(instanceId: string): Promise<IApprovalWorkflowState | null> {
    const instance = await this.em.fork().findOne(SysApprovalInstanceEntity, { id: instanceId })

    return this.toWorkflowState(instance)
  }

  /**
   * 工作流步骤：按一次决策推进实例。
   *
   * - 幂等：实例已结束、或已推进到别的节点时返回当前状态（不重复推进）；
   * - 或签：任意一人同意即推进，其余待办置 SKIPPED；会签：等所有人同意；
   * - 驳回：实例结束，其余待办置 CANCELED；
   * - 推进到下一节点时按节点规则解析审批人并建任务，解析不到人则抛错（实例 failed，可排查后 retry）。
   */
  async applyDecision(
    current: IApprovalWorkflowState,
    decision: ApprovalDecisionPayload,
  ): Promise<IApprovalWorkflowState | null> {
    /** 路径上抄送节点的知会通知：事务内确定，提交后再推送 */
    const ccNotice: { value: { userIds: string[], title: string, nodeName: string } | null } = { value: null }
    const { next, notifyUserIds, todo, result, skipped } = await this.em.transactional(async (em): Promise<{
      next: IApprovalWorkflowState | null
      notifyUserIds: string[]
      /** 推进到下一节点时的待办通知 */
      todo: { userIds: string[], title: string, nodeName: string } | null
      /** 实例结束时的结果通知（收件人是发起人） */
      result: { applicantId: string, title: string, status: IApprovalInstanceStatusEnum, comment?: string, ccUserIds?: string[] } | null
      /** 因无人可审被自动跳过的节点，用于通知管理员 */
      skipped: { title: string, nodes: Array<{ nodeOrder: number, nodeName: string }> } | null
    }> => {
      const instance = await em.findOne(SysApprovalInstanceEntity, { id: current.instanceId })
      const skippedNodes: Array<{ nodeId?: string | null, nodeOrder: number, nodeName: string }> = []

      // 信号已被处理过（或实例被撤回 / 结束）：直接返回当前状态
      if (!instance
        || instance.status !== ApprovalInstanceStatusEnum.PENDING
        || instance.currentNodeOrder !== current.nodeOrder) {
        return {
          next: this.toWorkflowState(instance),
          notifyUserIds: [],
          todo: null,
          result: null,
          skipped: null,
        }
      }

      if (decision.action === 'REJECTED') {
        instance.status = ApprovalInstanceStatusEnum.REJECTED
        instance.currentNodeOrder = null
        instance.currentNodeId = null
        instance.finishedAt = new Date()
        instance.workflowStatus = APPROVAL_WORKFLOW_STATUS.completed

        const canceled = await em.find(SysApprovalTaskEntity, {
          instanceId: instance.id,
          status: ApprovalTaskStatusEnum.PENDING,
        })

        await em.nativeUpdate(SysApprovalTaskEntity, {
          instanceId: instance.id,
          status: ApprovalTaskStatusEnum.PENDING,
        }, {
          status: ApprovalTaskStatusEnum.CANCELED,
        })

        return {
          next: null,
          notifyUserIds: canceled.map(task => task.approverId),
          todo: null,
          result: {
            applicantId: instance.applicantId,
            title: instance.title,
            status: ApprovalInstanceStatusEnum.REJECTED,
            comment: decision.comment,
            ccUserIds: instance.templateSnapshot.ccUserIds ?? [],
          },
          skipped: null,
        }
      }

      const node = instance.templateSnapshot.nodes.find(item => item.nodeOrder === current.nodeOrder)
      const tasks = await em.find(SysApprovalTaskEntity, {
        instanceId: instance.id,
        nodeOrder: current.nodeOrder,
      })
      const pendingTasks = tasks.filter(task => task.status === ApprovalTaskStatusEnum.PENDING)
      const approvedCount = tasks.filter(task => task.status === ApprovalTaskStatusEnum.APPROVED).length
      const nodeFinished = node?.multiMode === 'ALL'
        ? pendingTasks.length === 0
        : approvedCount > 0

      // 会签还没凑齐：继续等同一节点，返回当前状态让工作流再挂起
      if (!nodeFinished) {
        return {
          next: current,
          notifyUserIds: [],
          todo: null,
          result: null,
          skipped: null,
        }
      }

      // 或签：被跳过的人待办消失，需要推送刷新
      const skippedApproverIds = node?.multiMode === 'ALL'
        ? []
        : pendingTasks.map(task => task.approverId)

      if (node?.multiMode !== 'ALL' && pendingTasks.length > 0) {
        await em.nativeUpdate(SysApprovalTaskEntity, {
          id: {
            $in: pendingTasks.map(task => task.id),
          },
        }, {
          status: ApprovalTaskStatusEnum.SKIPPED,
        })
      }

      const graph = instance.templateSnapshot.flowGraph
      const currentNodeId = current.nodeId ?? instance.currentNodeId

      if (!graph || !currentNodeId) {
        throw new Error('审批实例缺少流程图快照，请执行数据迁移后再重试')
      }

      const graphNodes = new Map<string, IApprovalNodeSnapshot>()

      for (const item of instance.templateSnapshot.nodes) {
        graphNodes.set(item.nodeId, item)
      }

      let nextNode: IApprovalNodeSnapshot | undefined
      let nextAssignees: Array<{ approverId: string, originApproverId: string | null }> = []
      /** 本次推进途经的抄送节点 */
      const passedCcNodes: IApprovalFlowNode[] = []
      // 按图推进：条件边决定下一节点，抄送节点自动通过
      let fromNodeId = currentNodeId
      let advanced = advanceApprovalFlow(graph, fromNodeId, instance.formData)

      passedCcNodes.push(...advanced.ccNodes)

      while (advanced.approvalNode) {
        const candidate = graphNodes.get(advanced.approvalNode.id)

        if (!candidate) {
          throw new Error(`审批快照与流程图不一致：找不到节点「${advanced.approvalNode.data.name}」`)
        }

        const approverIds = candidate.resolvedApproverValues
          ?? await this.approverService.resolve(candidate)
        const assignees = approverIds.length > 0
          ? await this.delegationService.resolveAssignees(approverIds, em)
          : []

        if (assignees.length > 0) {
          nextNode = candidate
          nextAssignees = assignees
          break
        }

        skippedNodes.push({
          nodeId: candidate.nodeId,
          nodeOrder: candidate.nodeOrder,
          nodeName: candidate.nodeName,
        })
        em.persist(em.create(SysApprovalLogEntity, {
          instanceId: instance.id,
          operatorId: instance.applicantId,
          action: 'SKIP_NODE',
          detail: {
            nodeId: candidate.nodeId,
            nodeOrder: candidate.nodeOrder,
            nodeName: candidate.nodeName,
            reason: 'NO_APPROVER',
          },
        }))

        fromNodeId = candidate.nodeId
        advanced = advanceApprovalFlow(graph, fromNodeId, instance.formData)
        passedCcNodes.push(...advanced.ccNodes)
      }

      // 抄送节点只知会：写抄送表 + 留痕，不产生待办
      const passedCcUserIds = [
        ...new Set(passedCcNodes.flatMap(item => item.data.ccUserIds ?? [])),
      ].filter(userId => userId !== instance.applicantId)
      const existingCcRows = passedCcUserIds.length > 0
        ? await em.find(SysApprovalCcEntity, { instanceId: instance.id }, {
            fields: [
              'userId',
            ],
          })
        : []
      const existingCcUserIds = new Set(existingCcRows.map(row => row.userId))
      // 同一个人可能在多个抄送节点被知会，已抄送过的不再重复写行
      const newCcUserIds = passedCcUserIds.filter(userId => !existingCcUserIds.has(userId))

      for (const ccNode of passedCcNodes) {
        const ccUserIds = (ccNode.data.ccUserIds ?? []).filter(userId => userId !== instance.applicantId)

        em.persist(em.create(SysApprovalLogEntity, {
          instanceId: instance.id,
          operatorId: instance.applicantId,
          action: 'CC',
          detail: {
            nodeId: ccNode.id,
            nodeName: ccNode.data.name.trim(),
            ccUserIds,
          },
        }))
      }

      for (const ccUserId of newCcUserIds) {
        em.persist(em.create(SysApprovalCcEntity, {
          instanceId: instance.id,
          userId: ccUserId,
          isRead: YesOrNoEnum.NO,
        }))
      }

      if (newCcUserIds.length > 0) {
        ccNotice.value = {
          userIds: newCcUserIds,
          title: instance.title,
          nodeName: passedCcNodes[passedCcNodes.length - 1]?.data.name.trim() || '抄送',
        }
      }

      const skipComment = skippedNodes.length > 0
        ? `节点「${skippedNodes.map(node => node.nodeName).join('、')}」没有可用的审批人，已自动跳过`
        : undefined

      if (!nextNode) {
        instance.status = ApprovalInstanceStatusEnum.APPROVED
        instance.currentNodeOrder = null
        instance.currentNodeId = null
        instance.finishedAt = new Date()
        instance.workflowStatus = APPROVAL_WORKFLOW_STATUS.completed

        return {
          next: null,
          notifyUserIds: [
            ...skippedApproverIds,
            ...newCcUserIds,
          ],
          todo: null,
          result: {
            applicantId: instance.applicantId,
            title: instance.title,
            status: ApprovalInstanceStatusEnum.APPROVED,
            comment: [
              decision.comment,
              skipComment,
            ].filter(Boolean).join('；') || undefined,
            ccUserIds: instance.templateSnapshot.ccUserIds ?? [],
          },
          skipped: skippedNodes.length > 0
            ? {
                title: instance.title,
                nodes: skippedNodes,
              }
            : null,
        }
      }

      const currentNextNode = nextNode
      const currentNextAssignees = nextAssignees

      // 生效中的委托同样作用于后续节点；委托后仍无人时按上面的逻辑继续跳过
      for (const assignee of currentNextAssignees) {
        em.create(SysApprovalTaskEntity, {
          instanceId: instance.id,
          nodeId: currentNextNode.nodeId ?? null,
          nodeOrder: currentNextNode.nodeOrder,
          nodeName: currentNextNode.nodeName,
          approverId: assignee.approverId,
          originApproverId: assignee.originApproverId,
          status: ApprovalTaskStatusEnum.PENDING,
        })
      }

      const nextNotifyUserIds = currentNextAssignees.map(assignee => assignee.approverId)

      instance.currentNodeOrder = currentNextNode.nodeOrder
      instance.currentNodeId = currentNextNode.nodeId ?? null

      return {
        next: {
          instanceId: instance.id,
          nodeId: currentNextNode.nodeId ?? null,
          nodeOrder: currentNextNode.nodeOrder,
          nodeName: currentNextNode.nodeName,
        },
        notifyUserIds: [
          ...skippedApproverIds,
          ...nextNotifyUserIds,
          ...newCcUserIds,
        ],
        todo: {
          userIds: nextNotifyUserIds,
          title: instance.title,
          nodeName: currentNextNode.nodeName,
        },
        result: null,
        skipped: skippedNodes.length > 0
          ? {
              title: instance.title,
              nodes: skippedNodes,
            }
          : null,
      }
    })

    await this.stream.publishTodoChanged(notifyUserIds)

    if (todo) {
      await this.notifier.notifyTodo(todo.userIds, {
        instanceId: current.instanceId,
        title: todo.title,
        nodeName: todo.nodeName,
      })
    }

    if (ccNotice.value) {
      await this.notifier.notifyCc(ccNotice.value.userIds, {
        instanceId: current.instanceId,
        title: ccNotice.value.title,
        nodeName: ccNotice.value.nodeName,
      })
    }

    if (result) {
      await this.notifier.notifyResult([result.applicantId], {
        instanceId: current.instanceId,
        title: result.title,
        status: result.status,
        comment: result.comment,
      })

      const ccUserIds = (result.ccUserIds ?? []).filter(userId => userId !== result.applicantId)

      if (ccUserIds.length > 0) {
        await this.notifier.notifyCcResult(ccUserIds, {
          instanceId: current.instanceId,
          title: result.title,
          status: result.status,
          comment: result.comment,
        })
      }
    }

    if (skipped) {
      await this.notifier.notifySkippedNodes({
        instanceId: current.instanceId,
        title: skipped.title,
        nodeNames: skipped.nodes.map(node => node.nodeName),
      })
    }

    return next
  }

  /** 实例 → 工作流状态：只有审批中的实例才有「当前节点」 */
  private toWorkflowState(instance?: SysApprovalInstanceEntity | null): IApprovalWorkflowState | null {
    if (!instance || instance.status !== ApprovalInstanceStatusEnum.PENDING) {
      return null
    }

    const nodeId = instance.currentNodeId

    if (!nodeId) {
      throw new Error('审批实例缺少当前节点 ID，请执行数据迁移后再重试')
    }

    const node = instance.templateSnapshot.nodes.find(item => item.nodeId === nodeId)

    return {
      instanceId: instance.id,
      nodeId,
      nodeOrder: node?.nodeOrder ?? instance.currentNodeOrder ?? 0,
      nodeName: node?.nodeName ?? '审批节点',
    }
  }
}
