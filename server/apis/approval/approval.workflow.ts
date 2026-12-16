import type { Duration, WorkflowContext } from '@nestjs/workflows'
import type { IApprovalWorkflowState } from './approval.types'
import { Injectable } from '@nestjs/common'
import { Workflow } from '@nestjs/workflows'
import { ApprovalNotifier } from './approval.notifier'
import { approvalDecision, approvalDecisionKey } from './approval.signals'
import { APPROVAL_STEPS, APPROVAL_WORKFLOW_NAME, roundStepName } from './approval.steps'
import { ApprovalInstanceService } from './instance/instance.service'

/**
 * 审批实例工作流：读状态 → 等人工决策（或超时提醒）→ 推进，循环到实例结束。
 *
 * 约束：
 * - `run()` 会被重放，不能用 `Date.now()` / `Math.random()`，需要时用 `ctx.now()` / `ctx.uuid()`；
 * - 副作用全部放在 `ctx.step()` 内；
 * - 一次 run 内步骤 / 等待名唯一，循环里用轮次拼名。
 */
@Workflow(APPROVAL_WORKFLOW_NAME)
@Injectable()
export class ApprovalInstanceWorkflow {
  constructor(
    private readonly instanceService: ApprovalInstanceService,
    private readonly notifier: ApprovalNotifier,
  ) {}

  async run(ctx: WorkflowContext, input: { instanceId: string }): Promise<void> {
    const settings = await ctx.step(APPROVAL_STEPS.loadReminderSettings, () =>
      this.instanceService.loadReminderSettings())
    // 提醒次数为 0 时用一个极长间隔，等价于关闭提醒
    const reminderInterval: Duration = settings.maxCount === 0
      ? '876000h'
      : `${settings.intervalHours}h`
    let current = await ctx.step(APPROVAL_STEPS.loadInstance, () =>
      this.instanceService.loadWorkflowState(input.instanceId))

    let round = 0
    let reminderCount = 0

    while (current) {
      // 用 const 固定本轮状态：闭包里的 let 不会被收窄，且下面会重新赋值
      const state: IApprovalWorkflowState = current

      ctx.setStatus({
        nodeOrder: state.nodeOrder,
        nodeName: state.nodeName,
      })

      const outcome = await ctx.waitForAny(roundStepName(APPROVAL_STEPS.waitDecision, round), {
        decision: ctx.signalWait(approvalDecision, {
          key: approvalDecisionKey(state.instanceId, state.nodeOrder),
        }),
        reminder: ctx.timer(reminderInterval),
      })

      if (outcome.key === 'reminder') {
        reminderCount += 1

        if (reminderCount <= settings.maxCount) {
          // 只提醒，不改状态；下一轮继续等待同一节点
          await ctx.step(roundStepName(APPROVAL_STEPS.notifyReminder, round), () =>
            this.notifier.remindPending(state), { retry: 2 })
        }
        else if (reminderCount === settings.maxCount + 1) {
          // 提醒次数用尽后升级通知管理员一次
          await ctx.step(roundStepName(APPROVAL_STEPS.escalateReminder, round), () =>
            this.notifier.escalatePending(state), { retry: 2 })
        }
      }
      else {
        reminderCount = 0
        current = await ctx.step(roundStepName(APPROVAL_STEPS.applyDecision, round), () =>
          this.instanceService.applyDecision(state, outcome.value))
      }

      round += 1
    }
  }
}
