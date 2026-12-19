import type { FilterQuery } from '@mikro-orm/mysql'
import type { ApprovalCandidateQueryReqDto, FindAllApprovalInstancePageReqDto, FindApprovalTaskPageReqDto, FindMyApprovalCcPageReqDto, FindMyApprovalInstancePageReqDto } from '~shared/dtos'
import type { IApprovalTaskStatusEnum } from '~shared/enums'
import { wrap } from '@mikro-orm/core'
import { EntityManager } from '@mikro-orm/mysql'
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common'
import {
  SysApprovalCcEntity,
  SysApprovalInstanceEntity,
  SysApprovalLogEntity,
  SysApprovalTaskEntity,
  SysApprovalTemplateNodeEntity,
  SysDeptEntity,
  SysUserEntity,
} from '~db/entities'
import { ContextService } from '~server/modules/context'
import { ApprovalApproverTypeEnum, ApprovalTaskStatusEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'
import { ApprovalStreamService } from '../approval-stream.service'
import { buildApprovalCreatedAtFilter, formatApprovalTime } from '../approval-time'
import { ApprovalCandidateService } from '../candidate.service'
import { ApprovalTemplateService } from '../template/template.service'

/**
 * 审批实例查询：发起页候选、各类列表与详情。
 *
 * 只做读操作；发起 / 撤回 / 工作流推进仍在 `ApprovalInstanceService`，
 * 避免读写混在一个 1000+ 行文件里。
 */
@Injectable()
export class ApprovalInstanceQueryService {
  constructor(
    private readonly em: EntityManager,
    private readonly contextService: ContextService,
    private readonly templateService: ApprovalTemplateService,
    private readonly candidateService: ApprovalCandidateService,
    private readonly stream: ApprovalStreamService,
  ) {}

  /** 发起页可选模板：只返回启用中的，并附上需要申请人自选审批人的节点 */
  async findAvailableTemplateList() {
    const templates = await this.templateService.findAvailableList()

    if (templates.length === 0) {
      return []
    }

    const nodes = await this.em.fork().find(SysApprovalTemplateNodeEntity, {
      templateId: {
        $in: templates.map(template => template.id),
      },
      approverType: ApprovalApproverTypeEnum.SELF_SELECT,
    }, {
      orderBy: {
        nodeOrder: 'asc',
      },
    })
    const nodeMap = new Map<string, SysApprovalTemplateNodeEntity[]>()

    for (const node of nodes) {
      nodeMap.set(node.templateId, [
        ...nodeMap.get(node.templateId) ?? [],
        node,
      ])
    }

    return templates.map(template => ({
      ...wrap(template).toObject(),
      selfSelectNodes: (nodeMap.get(template.id) ?? []).map(node => ({
        nodeOrder: node.nodeOrder,
        nodeName: node.nodeName,
        multiMode: node.multiMode,
      })),
    }))
  }

  /** 自选审批人候选人：统一候选服务，已排除当前用户 */
  async findApproverCandidates(query?: ApprovalCandidateQueryReqDto) {
    return await this.candidateService.findCandidates(query)
  }

  /** 我的申请：按发起人过滤 */
  async findMinePage(dto: FindMyApprovalInstancePageReqDto) {
    const { page, pageSize, ...rest } = dto
    const user = this.contextService.getCurrentUser()
    const where: FilterQuery<SysApprovalInstanceEntity> = {
      applicantId: user.id,
      isDelete: YesOrNoEnum.NO,
      ...(rest.status
        ? {
            status: rest.status,
          }
        : {}),
      ...this.titleAndTimeFilter(rest),
    }

    const [data, total] = await this.em.fork().findAndCount(SysApprovalInstanceEntity, where, {
      limit: pageSize,
      offset: (page - 1) * pageSize,
      orderBy: {
        createdAt: 'desc',
      },
    })

    return {
      page,
      pageSize,
      data: data.map(instance => this.toInstanceSummary(instance)),
      total,
    }
  }

  /** 管理员全量审批：按标题 / 状态 / 提交时间过滤，附带发起人名称 */
  async findAllPage(dto: FindAllApprovalInstancePageReqDto) {
    const { page, pageSize, ...rest } = dto
    const em = this.em.fork()
    const where: FilterQuery<SysApprovalInstanceEntity> = {
      isDelete: YesOrNoEnum.NO,
      ...(rest.status
        ? {
            status: rest.status,
          }
        : {}),
      ...this.titleAndTimeFilter(rest),
    }
    const [instances, total] = await em.findAndCount(SysApprovalInstanceEntity, where, {
      limit: pageSize,
      offset: (page - 1) * pageSize,
      orderBy: {
        createdAt: 'desc',
      },
    })
    const applicantIds = [
      ...new Set(instances.map(instance => instance.applicantId)),
    ]
    const applicants = applicantIds.length > 0
      ? await em.find(SysUserEntity, {
          id: {
            $in: applicantIds,
          },
        }, {
          fields: [
            'id',
            'nickName',
          ],
        })
      : []
    const applicantMap = new Map(applicants.map(applicant => [applicant.id, applicant.nickName]))

    return {
      page,
      pageSize,
      total,
      data: instances.map(instance => ({
        ...this.toInstanceSummary(instance),
        applicantName: applicantMap.get(instance.applicantId) ?? instance.applicantId,
      })),
    }
  }

  /** 待我审批：按「我的待处理任务」分页，附带实例信息 */
  async findTodoPage(dto: FindApprovalTaskPageReqDto) {
    return await this.findTaskPage(dto, [ApprovalTaskStatusEnum.PENDING])
  }

  /** 我审批的：我处理过的任务（含被跳过） */
  async findDonePage(dto: FindApprovalTaskPageReqDto) {
    return await this.findTaskPage(dto, [
      ApprovalTaskStatusEnum.APPROVED,
      ApprovalTaskStatusEnum.REJECTED,
      ApprovalTaskStatusEnum.SKIPPED,
    ])
  }

  /** 待办与抄送未读数量：顶栏角标 */
  async todoCount() {
    const user = this.contextService.getCurrentUser()
    const em = this.em.fork()
    const [count, ccUnreadCount] = await Promise.all([
      em.count(SysApprovalTaskEntity, {
        approverId: user.id,
        status: ApprovalTaskStatusEnum.PENDING,
      }),
      em.count(SysApprovalCcEntity, {
        userId: user.id,
        isRead: YesOrNoEnum.NO,
      }),
    ])

    return { count, ccUnreadCount }
  }

  /**
   * 抄送我的：抄送表与实例表在 SQL 内分页，避免先把全部抄送记录读进内存。
   */
  async findCcPage(dto: FindMyApprovalCcPageReqDto) {
    const { page, pageSize, ...rest } = dto
    const em = this.em.fork()
    const user = this.contextService.getCurrentUser()
    const conditions = [
      'cc.user_id = ?',
      'i.is_delete = ?',
    ]
    const params: unknown[] = [
      user.id,
      YesOrNoEnum.NO,
    ]

    if (rest.isRead) {
      conditions.push('cc.is_read = ?')
      params.push(rest.isRead)
    }

    if (rest.status) {
      conditions.push('i.status = ?')
      params.push(rest.status)
    }

    if (rest.title) {
      conditions.push('i.title like ?')
      params.push(`%${rest.title}%`)
    }

    if (rest.beginTime) {
      conditions.push('i.created_at >= ?')
      params.push(formatApprovalTime(rest.beginTime))
    }

    if (rest.endTime) {
      conditions.push('i.created_at <= ?')
      params.push(formatApprovalTime(rest.endTime))
    }

    const whereSql = conditions.join(' and ')
    const countRows = await em.getConnection().execute(
      `select count(*) as total from sys_approval_cc cc inner join sys_approval_instance i on i.id = cc.instance_id where ${whereSql}`,
      params,
    ) as Array<{ total: number | string }>
    const total = Number(countRows[0]?.total ?? 0)

    if (total === 0) {
      return { page, pageSize, data: [], total: 0 }
    }

    const idRows = await em.getConnection().execute(
      `select i.id from sys_approval_cc cc inner join sys_approval_instance i on i.id = cc.instance_id`
      + ` where ${whereSql} order by i.created_at desc limit ? offset ?`,
      [
        ...params,
        pageSize,
        (page - 1) * pageSize,
      ],
    ) as Array<{ id: string }>
    const instanceIds = idRows.map(row => row.id)
    const [instances, ccRows] = await Promise.all([
      em.find(SysApprovalInstanceEntity, {
        id: {
          $in: instanceIds,
        },
      }),
      em.find(SysApprovalCcEntity, {
        userId: user.id,
        instanceId: {
          $in: instanceIds,
        },
      }),
    ])
    const instanceMap = new Map(instances.map(instance => [instance.id, instance]))
    const ccMap = new Map(ccRows.map(row => [row.instanceId, row]))
    const data = instanceIds.flatMap((instanceId) => {
      const instance = instanceMap.get(instanceId)
      const cc = ccMap.get(instanceId)

      return instance && cc
        ? [
            {
              ...this.toInstanceSummary(instance),
              ccId: cc.id,
              isRead: cc.isRead,
            },
          ]
        : []
    })

    return { page, pageSize, data, total }
  }

  /** 实例详情：实例 + 节点进度（含任务与审批人姓名）+ 日志 + 我的待办 */
  async findDetail(id: string) {
    const em = this.em.fork()
    const instance = await em.findOne(SysApprovalInstanceEntity, {
      id,
      isDelete: YesOrNoEnum.NO,
    })

    if (!instance) {
      throw new NotFoundException('审批实例不存在')
    }

    const tasks = await em.find(SysApprovalTaskEntity, { instanceId: id }, {
      orderBy: {
        nodeOrder: 'asc',
        createdAt: 'asc',
      },
    })
    const user = this.contextService.getCurrentUser()
    const cc = await em.findOne(SysApprovalCcEntity, {
      instanceId: id,
      userId: user.id,
    })
    const isParticipant = instance.applicantId === user.id
      || Boolean(cc)
      || tasks.some(task => task.approverId === user.id)
    const canViewAll = user.permissions?.includes(PermissionEnum.APPROVAL_INSTANCE_FIND_ALL)

    if (!isParticipant && !canViewAll) {
      throw new ForbiddenException('无权查看该审批')
    }

    // 抄送人打开详情即视为已读，列表未读标记随之消失
    let ccChanged = false

    if (cc && cc.isRead !== YesOrNoEnum.YES) {
      cc.isRead = YesOrNoEnum.YES
      await em.flush()
      ccChanged = true
    }

    if (ccChanged) {
      await this.stream.publishTodoChanged([
        user.id,
      ])
    }

    const ccRows = await em.find(SysApprovalCcEntity, { instanceId: id })
    const logs = await em.find(SysApprovalLogEntity, { instanceId: id }, {
      orderBy: {
        createdAt: 'asc',
      },
    })
    const userIds = [
      ...new Set([
        instance.applicantId,
        ...tasks.map(task => task.approverId),
        ...tasks.flatMap(task => task.originApproverId
          ? [
              task.originApproverId,
            ]
          : []),
        ...tasks.flatMap(task => task.transferFromId
          ? [
              task.transferFromId,
            ]
          : []),
        ...ccRows.map(row => row.userId),
        ...logs.map(log => log.operatorId),
      ]),
    ]
    const users = userIds.length > 0
      ? await em.find(SysUserEntity, {
          id: { $in: userIds },
        }, {
          fields: [
            'id',
            'nickName',
          ],
        })
      : []
    const nameMap = new Map(users.map(item => [item.id, item.nickName]))
    const dept = instance.applicantDeptId
      ? await em.findOne(SysDeptEntity, {
          id: instance.applicantDeptId,
        }, {
          fields: [
            'id',
            'deptName',
          ],
        })
      : null
    const resubmitFrom = instance.resubmitFromId
      ? await em.findOne(SysApprovalInstanceEntity, {
          id: instance.resubmitFromId,
        }, {
          fields: [
            'id',
            'title',
          ],
        })
      : null
    const myTask = tasks.find(task =>
      task.approverId === user.id
      && task.status === ApprovalTaskStatusEnum.PENDING
      && task.nodeOrder === instance.currentNodeOrder) ?? null

    return {
      instance: wrap(instance).toObject(),
      applicantName: nameMap.get(instance.applicantId) ?? instance.applicantId,
      applicantDeptName: dept?.deptName ?? null,
      ccUsers: ccRows.map(row => ({
        id: row.userId,
        nickName: nameMap.get(row.userId) ?? row.userId,
      })),
      resubmitFromTitle: resubmitFrom?.title ?? null,
      nodes: instance.templateSnapshot.nodes.map((node) => {
        const nodeTasks = tasks.filter(task => task.nodeOrder === node.nodeOrder)

        return {
          nodeId: node.nodeId ?? null,
          nodeOrder: node.nodeOrder,
          nodeName: node.nodeName,
          multiMode: node.multiMode,
          tasks: nodeTasks.map(task => wrap(task).toObject()),
          approverNames: nodeTasks.map(task => nameMap.get(task.approverId) ?? task.approverId),
          originApproverNames: nodeTasks.map(task => task.originApproverId
            ? nameMap.get(task.originApproverId) ?? task.originApproverId
            : ''),
          transferFromNames: nodeTasks.map(task => task.transferFromId
            ? nameMap.get(task.transferFromId) ?? task.transferFromId
            : ''),
        }
      }),
      logs: logs.map(log => ({
        ...wrap(log).toObject(),
        operatorName: nameMap.get(log.operatorId) ?? log.operatorId,
      })),
      myTask: myTask
        ? wrap(myTask).toObject()
        : null,
    }
  }

  /**
   * 待办 / 已办共用的任务分页：任务表与实例表在 SQL 内分页。
   *
   * 标题与时间筛选直接 join 实例表，避免先查出全部实例 ID 再拼无界 IN。
   */
  private async findTaskPage(dto: FindApprovalTaskPageReqDto, statuses: IApprovalTaskStatusEnum[]) {
    const { page, pageSize, ...rest } = dto
    const user = this.contextService.getCurrentUser()
    const em = this.em.fork()
    const statusPlaceholders = statuses.map(() => '?').join(', ')
    const conditions = [
      't.approver_id = ?',
      `t.status in (${statusPlaceholders})`,
      'i.is_delete = ?',
    ]
    const params: unknown[] = [
      user.id,
      ...statuses,
      YesOrNoEnum.NO,
    ]

    if (rest.title) {
      conditions.push('i.title like ?')
      params.push(`%${rest.title}%`)
    }

    if (rest.beginTime) {
      conditions.push('i.created_at >= ?')
      params.push(formatApprovalTime(rest.beginTime))
    }

    if (rest.endTime) {
      conditions.push('i.created_at <= ?')
      params.push(formatApprovalTime(rest.endTime))
    }

    const whereSql = conditions.join(' and ')
    const countRows = await em.getConnection().execute(
      `select count(*) as total from sys_approval_task t inner join sys_approval_instance i on i.id = t.instance_id where ${whereSql}`,
      params,
    ) as Array<{ total: number | string }>
    const total = Number(countRows[0]?.total ?? 0)

    if (total === 0) {
      return { page, pageSize, total: 0, data: [] }
    }

    const idRows = await em.getConnection().execute(
      `select t.id from sys_approval_task t inner join sys_approval_instance i on i.id = t.instance_id`
      + ` where ${whereSql} order by t.created_at desc limit ? offset ?`,
      [
        ...params,
        pageSize,
        (page - 1) * pageSize,
      ],
    ) as Array<{ id: string }>
    const taskIds = idRows.map(row => row.id)
    const taskRows = await em.find(SysApprovalTaskEntity, {
      id: {
        $in: taskIds,
      },
    })
    const taskMap = new Map(taskRows.map(task => [task.id, task]))
    const tasks = taskIds.flatMap((taskId) => {
      const task = taskMap.get(taskId)

      return task
        ? [
            task,
          ]
        : []
    })
    const instances = await em.find(SysApprovalInstanceEntity, {
      id: {
        $in: [
          ...new Set(tasks.map(task => task.instanceId)),
        ],
      },
    })
    const instanceMap = new Map(instances.map(instance => [instance.id, instance]))
    const originApproverIds = [
      ...new Set(tasks.flatMap(task => task.originApproverId
        ? [
            task.originApproverId,
          ]
        : [])),
    ]
    const originApprovers = originApproverIds.length > 0
      ? await em.find(SysUserEntity, {
          id: { $in: originApproverIds },
        }, {
          fields: ['id', 'nickName'],
        })
      : []
    const originNameMap = new Map(originApprovers.map(user => [user.id, user.nickName]))
    const data = tasks.flatMap((task) => {
      const instance = instanceMap.get(task.instanceId)

      if (!instance) {
        return []
      }

      return [
        {
          ...this.toInstanceSummary(instance),
          taskId: task.id,
          taskCreatedAt: task.createdAt,
          taskStatus: task.status,
          taskNodeOrder: task.nodeOrder,
          taskNodeName: task.nodeName,
          taskActedAt: task.actedAt,
          taskOriginApproverName: task.originApproverId
            ? originNameMap.get(task.originApproverId) ?? task.originApproverId
            : null,
        },
      ]
    })

    return { page, pageSize, total, data }
  }

  /** 列表摘要：列表不返回 templateSnapshot 与 formData 大字段 */
  private toInstanceSummary(instance: SysApprovalInstanceEntity) {
    return {
      id: instance.id,
      templateId: instance.templateId,
      templateName: instance.templateSnapshot.templateName,
      title: instance.title,
      applicantId: instance.applicantId,
      status: instance.status,
      currentNodeId: instance.currentNodeId ?? null,
      currentNodeOrder: instance.currentNodeOrder ?? null,
      submittedAt: instance.submittedAt,
      finishedAt: instance.finishedAt ?? null,
      workflowStatus: instance.workflowStatus ?? null,
      createdAt: instance.createdAt,
      updatedAt: instance.updatedAt,
    }
  }

  /** 标题模糊 + 申请时间（createdAt）范围过滤，实例与任务列表共用，开始 / 结束时间任一存在都生效 */
  private titleAndTimeFilter(rest: { title?: string, beginTime?: string, endTime?: string }) {
    const createdAt = buildApprovalCreatedAtFilter(rest)

    return {
      ...(rest.title
        ? {
            title: {
              $like: `%${rest.title}%`,
            },
          }
        : {}),
      ...(createdAt
        ? {
            createdAt,
          }
        : {}),
    }
  }
}
