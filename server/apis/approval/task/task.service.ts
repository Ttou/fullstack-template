import type { TransactionalAdapterMikroOrm } from '~server/customs'
import type { AddApprovalTaskSignerReqDto, ApprovalCandidateQueryReqDto, ApproveApprovalTaskReqDto, FindApprovalPendingPageReqDto, TransferApprovalTaskReqDto } from '~shared/dtos'
import { EntityManager } from '@mikro-orm/mysql'
import { TransactionHost } from '@nestjs-cls/transactional'
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common'
import { WorkflowClient } from '@nestjs/workflows'
import { SysApprovalInstanceEntity, SysApprovalLogEntity, SysApprovalTaskEntity, SysUserEntity } from '~db/entities'
import { ContextService } from '~server/modules/context'
import { ApprovalInstanceStatusEnum, ApprovalMultiModeEnum, ApprovalTaskStatusEnum, YesOrNoEnum } from '~shared/enums'
import { ApprovalStreamService } from '../approval-stream.service'
import { ApprovalNotifier } from '../approval.notifier'
import { approvalDecision, approvalDecisionKey } from '../approval.signals'
import { ApprovalCandidateService } from '../candidate.service'

/** 审批动作：只允许同意 / 驳回，写入任务状态并发信号给工作流 */
type ApprovalTaskAction = typeof ApprovalTaskStatusEnum.APPROVED | typeof ApprovalTaskStatusEnum.REJECTED

/**
 * 审批任务服务：HTTP 端点的同意 / 驳回。
 *
 * 任务状态、日志与工作流信号在同一个事务里：任务改成功就一定发出信号，
 * 事务回滚则任务与信号一起消失。
 */
@Injectable()
export class ApprovalTaskService {
  constructor(
    private readonly em: EntityManager,
    private readonly contextService: ContextService,
    private readonly candidateService: ApprovalCandidateService,
    private readonly transactionHost: TransactionHost<TransactionalAdapterMikroOrm>,
    private readonly client: WorkflowClient,
    private readonly stream: ApprovalStreamService,
    private readonly notifier: ApprovalNotifier,
  ) {}

  /** 同意：意见可选 */
  async approve(taskId: string, dto: ApproveApprovalTaskReqDto) {
    return await this.decide(taskId, ApprovalTaskStatusEnum.APPROVED, dto.comment)
  }

  /** 驳回：意见必填（由 DTO 校验），实例随即结束 */
  async reject(taskId: string, comment: string) {
    return await this.decide(taskId, ApprovalTaskStatusEnum.REJECTED, comment)
  }

  /** 批量同意：逐条走单条审批事务，单条失败不影响其他任务 */
  async batchApprove(dto: {
    taskIds: string[]
    comment?: string
  }) {
    const items: Array<{ taskId: string, success: boolean, message?: string }> = []
    let success = 0
    let fail = 0

    for (const taskId of dto.taskIds) {
      try {
        await this.approve(taskId, {
          comment: dto.comment,
        })
        success += 1
        items.push({
          taskId,
          success: true,
        })
      }
      catch (error) {
        fail += 1
        items.push({
          taskId,
          success: false,
          message: error instanceof Error
            ? error.message
            : String(error),
        })
      }
    }

    return {
      success,
      fail,
      items,
    }
  }

  /**
   * 转交候选人：启用中的其他用户。
   *
   * 审批人通常没有用户管理权限，所以只暴露 ID 与昵称。
   */
  async findTransferCandidates(query?: ApprovalCandidateQueryReqDto) {
    return await this.candidateService.findCandidates(query)
  }

  /** 加签候选人：与转交候选人一致 */
  async findSignerCandidates(query?: ApprovalCandidateQueryReqDto) {
    return await this.candidateService.findCandidates(query)
  }

  /** 管理员改派候选人：与转交候选人一致 */
  async findReassignCandidates(query?: ApprovalCandidateQueryReqDto) {
    return await this.candidateService.findCandidates(query)
  }

  /**
   * 管理员待办分页：查看全部待处理任务，可按标题与审批人不可用状态过滤。
   *
   * 用于停用账号等场景下定位无人处理的待办，再通过 `reassign` 改派。
   */
  async findPendingPage(dto: FindApprovalPendingPageReqDto) {
    const { page, pageSize, ...rest } = dto
    const em = this.em.fork()
    const conditions = [
      't.status = ?',
      'i.is_delete = ?',
    ]
    const params: unknown[] = [
      ApprovalTaskStatusEnum.PENDING,
      YesOrNoEnum.NO,
    ]

    if (rest.title) {
      conditions.push('i.title like ?')
      params.push(`%${rest.title}%`)
    }

    if (rest.onlyUnavailable) {
      conditions.push('(u.id is null or u.is_available = ? or u.is_delete = ?)')
      params.push(YesOrNoEnum.NO, YesOrNoEnum.YES)
    }

    const whereSql = conditions.join(' and ')
    const joinSql = 'from sys_approval_task t'
      + ' inner join sys_approval_instance i on i.id = t.instance_id'
      + ' left join sys_user u on u.id = t.approver_id'
    const countRows = await em.getConnection().execute(
      `select count(*) as total ${joinSql} where ${whereSql}`,
      params,
    ) as Array<{ total: number | string }>
    const total = Number(countRows[0]?.total ?? 0)

    if (total === 0) {
      return { page, pageSize, total: 0, data: [] }
    }

    const idRows = await em.getConnection().execute(
      `select t.id ${joinSql} where ${whereSql} order by t.created_at asc limit ? offset ?`,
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
    const approvers = await em.find(SysUserEntity, {
      id: {
        $in: [
          ...new Set(tasks.map(task => task.approverId)),
        ],
      },
    }, {
      fields: [
        'id',
        'nickName',
        'isAvailable',
        'isDelete',
      ],
    })
    const approverMap = new Map(approvers.map(approver => [approver.id, approver]))

    const data = tasks.flatMap((task) => {
      const instance = instanceMap.get(task.instanceId)

      if (!instance) {
        return []
      }

      const approver = approverMap.get(task.approverId)
      const approverAvailable = approver
        ? approver.isAvailable === YesOrNoEnum.YES && approver.isDelete === YesOrNoEnum.NO
        : false

      return [
        {
          taskId: task.id,
          instanceId: task.instanceId,
          title: instance.title,
          templateName: instance.templateSnapshot.templateName,
          nodeOrder: task.nodeOrder,
          nodeName: task.nodeName,
          approverId: task.approverId,
          approverName: approver?.nickName ?? task.approverId,
          approverAvailable,
          submittedAt: instance.submittedAt,
          taskCreatedAt: task.createdAt,
        },
      ]
    })

    return { page, pageSize, total, data }
  }

  /**
   * 转交：把待办改派给其他审批人。
   *
   * 任务行原地改 `approverId`，节点与实例状态不变，也不发信号——工作流仍在等同一节点的
   * 决策信号，改派后由新审批人处理即可；`fromTaskId` 记录原任务便于追溯。
   */
  async transfer(taskId: string, dto: TransferApprovalTaskReqDto) {
    const user = this.contextService.getCurrentUser()

    const result = await this.transactionHost.withTransaction(async () => {
      const tx = this.transactionHost.tx
      const task = await tx.findOne(SysApprovalTaskEntity, { id: taskId })

      if (!task) {
        throw new NotFoundException('审批任务不存在')
      }

      if (task.approverId !== user.id) {
        throw new ForbiddenException('只能转交自己的审批任务')
      }

      if (task.status !== ApprovalTaskStatusEnum.PENDING) {
        throw new ConflictException('该审批任务已处理')
      }

      const instance = await tx.findOne(SysApprovalInstanceEntity, { id: task.instanceId })

      if (!instance || instance.status !== ApprovalInstanceStatusEnum.PENDING) {
        throw new BadRequestException('审批实例已结束')
      }

      if (instance.currentNodeOrder !== task.nodeOrder) {
        throw new BadRequestException('当前节点已推进，该任务无需处理')
      }

      const node = instance.templateSnapshot.nodes.find(item => item.nodeOrder === task.nodeOrder)

      if (node?.allowTransfer === false) {
        throw new BadRequestException('当前节点不允许转交，请联系管理员处理')
      }

      if (dto.targetUserId === instance.applicantId) {
        throw new BadRequestException('不能转交给发起人本人')
      }

      if (dto.targetUserId === user.id) {
        throw new BadRequestException('不能转交给自己')
      }

      const target = await tx.findOne(SysUserEntity, {
        id: dto.targetUserId,
        isAvailable: YesOrNoEnum.YES,
        isDelete: YesOrNoEnum.NO,
      })

      if (!target) {
        throw new BadRequestException('转交对象不存在或已停用')
      }

      // 同一节点已有该审批人的任务时拒绝，避免同一人多条重复待办
      const duplicated = await tx.count(SysApprovalTaskEntity, {
        instanceId: task.instanceId,
        nodeOrder: task.nodeOrder,
        approverId: dto.targetUserId,
      })

      if (duplicated > 0) {
        throw new BadRequestException('该审批人已在此节点中')
      }

      const affected = await tx.nativeUpdate(SysApprovalTaskEntity, {
        id: task.id,
        status: ApprovalTaskStatusEnum.PENDING,
        approverId: user.id,
      }, {
        approverId: dto.targetUserId,
        fromTaskId: task.id,
        transferFromId: task.approverId,
      })

      if (affected !== 1) {
        throw new ConflictException('该审批任务已处理')
      }

      tx.persist(tx.create(SysApprovalLogEntity, {
        instanceId: instance.id,
        taskId: task.id,
        operatorId: user.id,
        action: 'TRANSFER',
        detail: {
          nodeOrder: task.nodeOrder,
          nodeName: task.nodeName,
          fromUserId: user.id,
          toUserId: dto.targetUserId,
          toUserName: target.nickName,
          comment: dto.comment ?? null,
        },
      }))

      return {
        id: task.id,
        approverId: dto.targetUserId,
        instanceId: instance.id,
        title: instance.title,
        nodeName: task.nodeName,
      }
    })

    // 转出人与转入人的待办同时变化
    await this.stream.publishTodoChanged([user.id, dto.targetUserId])
    await this.notifier.notifyTodo([dto.targetUserId], {
      instanceId: result.instanceId,
      title: result.title,
      nodeName: result.nodeName,
    })

    return result
  }

  /**
   * 管理员改派：把任意待办改派给其他用户，用于审批人停用 / 离职后解卡。
   *
   * 与转交不同，这里不要求任务属于当前操作人，由 `APPROVAL_TASK_REASSIGN` 权限控制；
   * 改派后清空委托来源，避免详情把管理员改派误显示成委托。
   */
  async reassign(taskId: string, dto: TransferApprovalTaskReqDto) {
    const user = this.contextService.getCurrentUser()

    const result = await this.transactionHost.withTransaction(async () => {
      const tx = this.transactionHost.tx
      const task = await tx.findOne(SysApprovalTaskEntity, { id: taskId })

      if (!task) {
        throw new NotFoundException('审批任务不存在')
      }

      if (task.status !== ApprovalTaskStatusEnum.PENDING) {
        throw new ConflictException('该审批任务已处理')
      }

      const instance = await tx.findOne(SysApprovalInstanceEntity, { id: task.instanceId })

      if (!instance || instance.status !== ApprovalInstanceStatusEnum.PENDING) {
        throw new BadRequestException('审批实例已结束')
      }

      if (instance.currentNodeOrder !== task.nodeOrder) {
        throw new BadRequestException('当前节点已推进，该任务无需处理')
      }

      if (dto.targetUserId === task.approverId) {
        throw new BadRequestException('改派对象不能是当前审批人')
      }

      if (dto.targetUserId === instance.applicantId) {
        throw new BadRequestException('不能改派给发起人本人')
      }

      const target = await tx.findOne(SysUserEntity, {
        id: dto.targetUserId,
        isAvailable: YesOrNoEnum.YES,
        isDelete: YesOrNoEnum.NO,
      })

      if (!target) {
        throw new BadRequestException('改派对象不存在或已停用')
      }

      const duplicated = await tx.count(SysApprovalTaskEntity, {
        instanceId: task.instanceId,
        nodeOrder: task.nodeOrder,
        approverId: dto.targetUserId,
      })

      if (duplicated > 0) {
        throw new BadRequestException('该审批人已在此节点中')
      }

      const oldApproverId = task.approverId
      const affected = await tx.nativeUpdate(SysApprovalTaskEntity, {
        id: task.id,
        status: ApprovalTaskStatusEnum.PENDING,
      }, {
        approverId: dto.targetUserId,
        originApproverId: null,
        transferFromId: oldApproverId,
      })

      if (affected !== 1) {
        throw new ConflictException('该审批任务已处理')
      }

      tx.persist(tx.create(SysApprovalLogEntity, {
        instanceId: instance.id,
        taskId: task.id,
        operatorId: user.id,
        action: 'TRANSFER',
        detail: {
          byAdmin: true,
          nodeOrder: task.nodeOrder,
          nodeName: task.nodeName,
          fromUserId: oldApproverId,
          toUserId: dto.targetUserId,
          toUserName: target.nickName,
          comment: dto.comment ?? null,
        },
      }))

      return {
        oldApproverId,
        newApproverId: dto.targetUserId,
        instanceId: instance.id,
        title: instance.title,
        nodeName: task.nodeName,
      }
    })

    await this.stream.publishTodoChanged([result.oldApproverId, result.newApproverId])
    await this.notifier.notifyTodo([result.newApproverId], {
      instanceId: result.instanceId,
      title: result.title,
      nodeName: result.nodeName,
    })

    return {
      id: taskId,
      approverId: result.newApproverId,
    }
  }

  /**
   * 加签：把追加的审批人挂到当前节点，节点转为会签（全部处理完才推进）。
   *
   * 只允许当前待办人给自己加签；不向工作流发信号，工作流仍在等待同一节点的决策，
   * 凑齐后由 apply-decision 统一推进。节点快照的 multiMode 改成 ALL 并随实例持久化。
   */
  async addSigner(taskId: string, dto: AddApprovalTaskSignerReqDto) {
    const user = this.contextService.getCurrentUser()
    const approverIds = [
      ...new Set(dto.approverIds),
    ].filter(approverId => approverId !== user.id)

    if (approverIds.length === 0) {
      throw new BadRequestException('请选择其他审批人加签')
    }

    const result = await this.transactionHost.withTransaction(async () => {
      const tx = this.transactionHost.tx
      const task = await tx.findOne(SysApprovalTaskEntity, { id: taskId })

      if (!task) {
        throw new NotFoundException('审批任务不存在')
      }

      if (task.approverId !== user.id) {
        throw new ForbiddenException('只能给自己的审批任务加签')
      }

      if (task.status !== ApprovalTaskStatusEnum.PENDING) {
        throw new ConflictException('该审批任务已处理')
      }

      const instance = await tx.findOne(SysApprovalInstanceEntity, { id: task.instanceId })

      if (!instance || instance.status !== ApprovalInstanceStatusEnum.PENDING) {
        throw new BadRequestException('审批实例已结束')
      }

      if (instance.currentNodeOrder !== task.nodeOrder) {
        throw new BadRequestException('当前节点已推进，该任务无需处理')
      }

      if (approverIds.includes(instance.applicantId)) {
        throw new BadRequestException('不能把发起人本人加签为审批人')
      }

      const nodeTasks = await tx.find(SysApprovalTaskEntity, {
        instanceId: task.instanceId,
        nodeOrder: task.nodeOrder,
      })
      const existingApproverIds = new Set(nodeTasks.map(nodeTask => nodeTask.approverId))

      if (approverIds.some(approverId => existingApproverIds.has(approverId))) {
        throw new BadRequestException('部分审批人已在该节点中')
      }

      const signers = await tx.find(SysUserEntity, {
        id: {
          $in: approverIds,
        },
        isAvailable: YesOrNoEnum.YES,
        isDelete: YesOrNoEnum.NO,
      }, {
        fields: ['id', 'nickName'],
      })

      if (signers.length !== approverIds.length) {
        throw new BadRequestException('加签审批人不存在或已停用')
      }

      for (const approverId of approverIds) {
        tx.persist(tx.create(SysApprovalTaskEntity, {
          instanceId: task.instanceId,
          nodeOrder: task.nodeOrder,
          nodeName: task.nodeName,
          approverId,
          status: ApprovalTaskStatusEnum.PENDING,
          isAddedSigner: YesOrNoEnum.YES,
          addedByUserId: user.id,
        }))
      }

      // 有加签人后节点按会签处理：所有待办处理完才推进
      instance.templateSnapshot = {
        ...instance.templateSnapshot,
        nodes: instance.templateSnapshot.nodes.map(node => node.nodeOrder === task.nodeOrder
          ? {
              ...node,
              multiMode: ApprovalMultiModeEnum.ALL,
            }
          : node),
      }

      tx.persist(tx.create(SysApprovalLogEntity, {
        instanceId: instance.id,
        taskId: task.id,
        operatorId: user.id,
        action: 'ADD_SIGNER',
        detail: {
          nodeOrder: task.nodeOrder,
          nodeName: task.nodeName,
          approverIds,
          approverNames: signers.map(signer => signer.nickName),
          comment: dto.comment ?? null,
        },
      }))

      return {
        instanceId: instance.id,
        title: instance.title,
        nodeName: task.nodeName,
        signerNames: signers.map(signer => signer.nickName),
      }
    })

    await this.stream.publishTodoChanged([
      user.id,
      ...approverIds,
    ])
    await this.notifier.notifyTodo(approverIds, {
      instanceId: result.instanceId,
      title: result.title,
      nodeName: result.nodeName,
    })

    return {
      id: taskId,
      addedUserIds: approverIds,
      addedUserNames: result.signerNames,
    }
  }

  private async decide(taskId: string, action: ApprovalTaskAction, comment?: string) {
    const user = this.contextService.getCurrentUser()

    const notifyUserIds = await this.transactionHost.withTransaction(async () => {
      const tx = this.transactionHost.tx
      const task = await tx.findOne(SysApprovalTaskEntity, { id: taskId })

      if (!task) {
        throw new NotFoundException('审批任务不存在')
      }

      if (task.approverId !== user.id) {
        throw new ForbiddenException('只能处理自己的审批任务')
      }

      if (task.status !== ApprovalTaskStatusEnum.PENDING) {
        throw new ConflictException('该审批任务已处理')
      }

      const instance = await tx.findOne(SysApprovalInstanceEntity, { id: task.instanceId })

      if (!instance || instance.status !== ApprovalInstanceStatusEnum.PENDING) {
        throw new BadRequestException('审批实例已结束')
      }

      if (instance.currentNodeOrder !== task.nodeOrder) {
        throw new BadRequestException('当前节点已推进，该任务无需处理')
      }

      if (task.approverId === instance.applicantId) {
        throw new BadRequestException('不能审批自己发起的申请，请联系管理员改派')
      }

      // 条件更新是第一道闸：并发双击只有一个能改到这一行
      const affected = await tx.nativeUpdate(SysApprovalTaskEntity, {
        id: task.id,
        status: ApprovalTaskStatusEnum.PENDING,
      }, {
        status: action,
        comment: comment ?? null,
        actedAt: new Date(),
      })

      if (affected !== 1) {
        throw new ConflictException('该审批任务已处理')
      }

      tx.persist(tx.create(SysApprovalLogEntity, {
        instanceId: instance.id,
        taskId: task.id,
        operatorId: user.id,
        action: action === ApprovalTaskStatusEnum.APPROVED
          ? 'APPROVE'
          : 'REJECT',
        detail: {
          nodeOrder: task.nodeOrder,
          nodeName: task.nodeName,
          comment: comment ?? null,
        },
      }))

      await this.client.signal(approvalDecision, {
        instanceId: instance.id,
        nodeOrder: task.nodeOrder,
        taskId: task.id,
        action,
        operatorId: user.id,
        comment,
      }, {
        key: approvalDecisionKey(instance.id, task.nodeOrder),
        id: task.id,
        transaction: tx,
      })

      // 同一节点其他人的待办可能被跳过 / 取消，连同自己一起推送刷新
      const peers = await tx.find(SysApprovalTaskEntity, {
        instanceId: instance.id,
        nodeOrder: task.nodeOrder,
        id: { $ne: task.id },
      })

      return [
        user.id,
        ...peers.map(peer => peer.approverId),
      ]
    })

    await this.stream.publishTodoChanged(notifyUserIds)

    return {
      id: taskId,
      status: action,
    }
  }
}
