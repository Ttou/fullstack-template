/**
 * 节点条件求值：按表单值判断某个审批节点是否参与本次流程。
 *
 * 条件只在提交时求值一次（表单值提交后不再变化），不满足的节点直接从快照里剔除；
 * 前后端共用同一实现，前端用于配置提示，服务端是最终判定。
 */
import type { IApprovalConditionOperatorEnum } from '../enums/approval.ts'
import type { IApprovalFormValue, IApprovalFormWidget, IApprovalNodeCondition } from '../types/approval.ts'
import { ApprovalConditionOperatorEnum } from '../enums/approval.ts'
import { isApprovalValueEmpty } from './approval-form.ts'
import { LOWCODE_WIDGET_NAMES, normalizeFormWidgetName } from './form-widget-names.ts'
import { flattenLowcodeOptions } from './lowcode-form.ts'

/** 条件字段类型：决定可选运算符与比较值控件 */
export type ApprovalConditionFieldKind = 'text' | 'number' | 'boolean' | 'choice' | 'date'

const CONDITION_FIELD_KIND_MAP: Record<string, ApprovalConditionFieldKind> = {
  [LOWCODE_WIDGET_NAMES.INPUT]: 'text',
  [LOWCODE_WIDGET_NAMES.TEXTAREA]: 'text',
  [LOWCODE_WIDGET_NAMES.UPLOAD]: 'text',
  [LOWCODE_WIDGET_NAMES.IMAGE]: 'text',
  [LOWCODE_WIDGET_NAMES.NUMBER]: 'number',
  [LOWCODE_WIDGET_NAMES.AMOUNT]: 'number',
  [LOWCODE_WIDGET_NAMES.RATE]: 'number',
  [LOWCODE_WIDGET_NAMES.SLIDER]: 'number',
  [LOWCODE_WIDGET_NAMES.SELECT]: 'choice',
  [LOWCODE_WIDGET_NAMES.RADIO]: 'choice',
  [LOWCODE_WIDGET_NAMES.CHECKBOX]: 'choice',
  [LOWCODE_WIDGET_NAMES.TREE_SELECT]: 'choice',
  [LOWCODE_WIDGET_NAMES.SWITCH]: 'boolean',
  [LOWCODE_WIDGET_NAMES.DATE]: 'date',
}

const OPERATORS_BY_KIND: Record<ApprovalConditionFieldKind, IApprovalConditionOperatorEnum[]> = {
  text: [
    ApprovalConditionOperatorEnum.EQ,
    ApprovalConditionOperatorEnum.NE,
    ApprovalConditionOperatorEnum.IN,
    ApprovalConditionOperatorEnum.NOT_IN,
    ApprovalConditionOperatorEnum.EMPTY,
    ApprovalConditionOperatorEnum.NOT_EMPTY,
  ],
  number: [
    ApprovalConditionOperatorEnum.EQ,
    ApprovalConditionOperatorEnum.NE,
    ApprovalConditionOperatorEnum.GT,
    ApprovalConditionOperatorEnum.GTE,
    ApprovalConditionOperatorEnum.LT,
    ApprovalConditionOperatorEnum.LTE,
    ApprovalConditionOperatorEnum.EMPTY,
    ApprovalConditionOperatorEnum.NOT_EMPTY,
  ],
  boolean: [
    ApprovalConditionOperatorEnum.EQ,
    ApprovalConditionOperatorEnum.NE,
    ApprovalConditionOperatorEnum.EMPTY,
    ApprovalConditionOperatorEnum.NOT_EMPTY,
  ],
  choice: [
    ApprovalConditionOperatorEnum.EQ,
    ApprovalConditionOperatorEnum.NE,
    ApprovalConditionOperatorEnum.IN,
    ApprovalConditionOperatorEnum.NOT_IN,
    ApprovalConditionOperatorEnum.EMPTY,
    ApprovalConditionOperatorEnum.NOT_EMPTY,
  ],
  date: [
    ApprovalConditionOperatorEnum.EQ,
    ApprovalConditionOperatorEnum.NE,
    ApprovalConditionOperatorEnum.EMPTY,
    ApprovalConditionOperatorEnum.NOT_EMPTY,
  ],
}

const ALL_CONDITION_OPERATORS = ApprovalConditionOperatorEnum.items.map(item => item.value)

/** 按控件类型识别条件字段类型，兼容历史 Approval* 控件名 */
export function getApprovalConditionFieldKind(widgetName?: string | null): ApprovalConditionFieldKind {
  const normalized = normalizeFormWidgetName(widgetName) || LOWCODE_WIDGET_NAMES.INPUT

  return CONDITION_FIELD_KIND_MAP[normalized] ?? 'text'
}

/** 字段类型可用的条件运算符；未提供类型时返回全部运算符 */
export function getApprovalConditionOperators(kind?: ApprovalConditionFieldKind): IApprovalConditionOperatorEnum[] {
  return kind
    ? OPERATORS_BY_KIND[kind]
    : ALL_CONDITION_OPERATORS
}

/** 条件字段候选：附字段类型、日期类型与拍平后的选项 */
export interface ApprovalConditionFieldDescriptor {
  label: string
  value: string
  kind: ApprovalConditionFieldKind
  dateType?: 'date' | 'datetime' | 'time'
  options: Array<{ label: string, value: string }>
}

/** 根据表单控件构造条件字段候选：树形选项递归拍平，开关补齐是 / 否选项 */
export function createApprovalConditionFieldOptions(widgets: IApprovalFormWidget[]): ApprovalConditionFieldDescriptor[] {
  return widgets
    .filter(widget => Boolean(widget.field))
    .map((widget) => {
      const kind = getApprovalConditionFieldKind(widget.name)
      const options = kind === 'boolean'
        ? [
            { label: '是', value: 'true' },
            { label: '否', value: 'false' },
          ]
        : flattenLowcodeOptions(widget.options?.options).map(option => ({
            label: option.label ?? String(option.value),
            value: String(option.value),
          }))

      return {
        label: widget.title || widget.field,
        value: widget.field,
        kind,
        dateType: widget.options?.dateType,
        options,
      }
    })
}

/** 条件值统一成字符串数组，便于 in / notIn 比较 */
function toValueList(value: string | string[] | undefined): string[] {
  if (value === undefined || value === null || value === '') {
    return []
  }

  return (Array.isArray(value)
    ? value
    : [value])
    .filter(item => item !== undefined && item !== null && item !== '')
    .map(item => String(item))
}

/** 实际值是否命中条件值；多选值任意一项命中即可 */
function matchValue(actual: unknown, expected: string[]): boolean {
  const actualList = Array.isArray(actual)
    ? actual
    : [actual]

  return actualList.some(item => expected.includes(String(item)))
}

/**
 * 求值单个节点条件：无条件直接通过。
 *
 * - eq / ne：字符串化比较，多选值任意一项命中即算相等；
 * - gt / gte / lt / lte：按数字比较，任一侧不是数字即不满足；
 * - in / notIn：命中条件值集合；
 * - empty / notEmpty：空串、空数组、null 均算空。
 */
export function evaluateApprovalNodeCondition(
  condition: IApprovalNodeCondition | null | undefined,
  formData: IApprovalFormValue,
): boolean {
  if (!condition) {
    return true
  }

  const actual = formData[condition.field]
  const expected = toValueList(condition.value)

  switch (condition.operator) {
    case 'empty':
      return isApprovalValueEmpty(actual)
    case 'notEmpty':
      return !isApprovalValueEmpty(actual)
    case 'in':
      return matchValue(actual, expected)
    case 'notIn':
      return !matchValue(actual, expected)
    case 'gt':
    case 'gte':
    case 'lt':
    case 'lte': {
      const left = Number(actual)
      const right = Number(expected[0])

      if (!Number.isFinite(left) || !Number.isFinite(right)) {
        return false
      }

      if (condition.operator === 'gt') {
        return left > right
      }

      if (condition.operator === 'gte') {
        return left >= right
      }

      return condition.operator === 'lt'
        ? left < right
        : left <= right
    }
    default: {
      const equal = matchValue(actual, expected)

      return condition.operator === 'ne'
        ? !equal
        : equal
    }
  }
}
