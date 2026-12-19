import type { IApprovalConditionOperatorEnum } from '~shared/enums'
import type { ApprovalConditionFieldKind } from '~shared/utils'
import { ApprovalApproverTypeEnum, ApprovalConditionOperatorEnum } from '~shared/enums'

/** 模板基本信息表单 */
export interface BasicForm {
  templateKey: string
  templateName: string
  category: string
  remark: string
  isAvailable: boolean
}

/** 周期性发起配置 */
export interface PeriodicForm {
  enabled: boolean
  cron: string
  applicantId: string
}

/** 条件字段候选：附字段类型与拍平后的选项，用于收窄运算符与比较值控件 */
export interface ConditionFieldOption {
  label: string
  value: string
  kind: ApprovalConditionFieldKind
  dateType?: 'date' | 'datetime' | 'time'
  options: SelectOption[]
}

/** 下拉选项：用户、角色、字典、表单选项共用 */
export interface SelectOption {
  label: string
  value: string
}

/** 界面上可选的审批人类型：自选与部门主管都在提交时解析，其余由模板指定 */
export const APPROVER_TYPE_OPTIONS = ApprovalApproverTypeEnum.items

/** cron 编辑器需要可解析的初始值：默认每天 03:00，与定时任务内置默认保持一致 */
export const DEFAULT_CRON_EXPRESSION = '0 0 3 * * *'

/** 兼容历史 5 段 cron：编辑器按 6 段（含秒）解析，补一个秒位 */
export function normalizeCronExpression(value: string) {
  const expression = value.trim()
  const segments = expression.split(/\s+/)

  return segments.length === 5
    ? `0 ${expression}`
    : expression
}

/** 需要填写比较值的运算符：为空 / 不为空不需要 */
export function needsConditionValue(operator: IApprovalConditionOperatorEnum | '') {
  return Boolean(operator)
    && operator !== ApprovalConditionOperatorEnum.EMPTY
    && operator !== ApprovalConditionOperatorEnum.NOT_EMPTY
}

/** 数值运算符：比较值必须是数字 */
export function isNumericOperator(operator: IApprovalConditionOperatorEnum | '') {
  return operator === ApprovalConditionOperatorEnum.GT
    || operator === ApprovalConditionOperatorEnum.GTE
    || operator === ApprovalConditionOperatorEnum.LT
    || operator === ApprovalConditionOperatorEnum.LTE
}

/** 多值运算符：属于 / 不属于需要选择多个值 */
export function isMultiValueOperator(operator: IApprovalConditionOperatorEnum | '') {
  return operator === ApprovalConditionOperatorEnum.IN
    || operator === ApprovalConditionOperatorEnum.NOT_IN
}

/** 比较值字符串拆成数组，兼容中英文逗号 */
export function readConditionValues(value: string) {
  return value
    ? value.split(/[,，]/).map(item => item.trim()).filter(Boolean)
    : []
}
