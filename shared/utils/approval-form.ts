/**
 * 审批表单配置的通用处理：展开控件树、取默认值、把表单值格式化成可读文本。
 *
 * 服务端校验与前端详情展示共用，避免两处各自实现一遍 vxe-design 控件解析。
 */
import type { IApprovalFormSchema, IApprovalFormValue, IApprovalFormWidget } from '../types/approval.ts'
import { findLowcodeOptionLabel, LOWCODE_WIDGET_NAMES } from './lowcode-form.ts'

/** 审批控件类型：与前端注册到 vxe-design 的自定义控件名称保持一致 */
export const APPROVAL_WIDGET_NAMES = {
  INPUT: 'ApprovalInput',
  TEXTAREA: 'ApprovalTextarea',
  NUMBER: 'ApprovalNumber',
  SELECT: 'ApprovalSelect',
  RADIO: 'ApprovalRadio',
  CHECKBOX: 'ApprovalCheckbox',
  DATE: 'ApprovalDate',
  SWITCH: 'ApprovalSwitch',
  UPLOAD: 'ApprovalUpload',
} as const

/** 布局控件：只负责排版或展示文字，不参与提交与校验 */
const LAYOUT_WIDGET_NAMES = new Set(['text', 'row', 'subtable'])

/** 空表单配置：新建模板或未保存过表单时使用 */
export function createEmptyApprovalFormSchema(): IApprovalFormSchema {
  return {
    formConfig: {},
    widgetData: [],
  }
}

/** 递归展开控件树，返回参与提交的录入控件（布局容器只递归其子控件） */
export function flattenApprovalWidgets(schema?: IApprovalFormSchema | null): IApprovalFormWidget[] {
  const result: IApprovalFormWidget[] = []

  const walk = (widgets?: IApprovalFormWidget[]) => {
    for (const widget of widgets ?? []) {
      if (!widget) {
        continue
      }

      if (widget.name === 'row') {
        walk(widget.children)
        continue
      }

      if (!widget.name || LAYOUT_WIDGET_NAMES.has(widget.name)) {
        continue
      }

      if (widget.field) {
        result.push(widget)
      }

      if (widget.children?.length) {
        walk(widget.children)
      }
    }
  }

  walk(schema?.widgetData)

  return result
}

/** 控件是否必填 */
export function isApprovalWidgetRequired(widget: IApprovalFormWidget): boolean {
  return widget.required === true
}

/** 表单值是否为空：空串、空数组、null / undefined 都算未填 */
export function isApprovalValueEmpty(value: unknown): boolean {
  return value === undefined
    || value === null
    || value === ''
    || (Array.isArray(value) && value.length === 0)
}

/** 根据控件选项把取值映射成文案 */
function readOptionLabel(widget: IApprovalFormWidget, value: unknown): string | undefined {
  return findLowcodeOptionLabel(widget.options?.options, value)
}

/** 附件记录的文件名，兼容历史上直接存地址的字符串值 */
function readAttachmentName(value: unknown): string | undefined {
  if (typeof value === 'string') {
    return value || undefined
  }

  if (value && typeof value === 'object' && 'name' in value) {
    const name = (value as { name?: unknown }).name

    return typeof name === 'string' && name
      ? name
      : undefined
  }

  return undefined
}

/**
 * 表单值格式化为详情页展示用的文本。
 *
 * 附件列出文件名，下拉 / 单选 / 多选映射选项文案，开关显示是 / 否，其余转字符串。
 */
export function formatApprovalWidgetValue(widget: IApprovalFormWidget, value?: unknown): string {
  if (isApprovalValueEmpty(value)) {
    return '-'
  }

  const type = widget.name || APPROVAL_WIDGET_NAMES.INPUT

  if (type === APPROVAL_WIDGET_NAMES.UPLOAD
    || type === LOWCODE_WIDGET_NAMES.UPLOAD
    || type === LOWCODE_WIDGET_NAMES.IMAGE) {
    const files = Array.isArray(value)
      ? value
      : [value]
    const names = files
      .map(readAttachmentName)
      .filter((name): name is string => Boolean(name))

    return names.length > 0
      ? names.join('、')
      : `${files.length} 个附件`
  }

  if (type === APPROVAL_WIDGET_NAMES.SWITCH || type === LOWCODE_WIDGET_NAMES.SWITCH) {
    return value ? '是' : '否'
  }

  if (Array.isArray(value)) {
    return value
      .map(item => readOptionLabel(widget, item) ?? String(item))
      .join('、')
  }

  return readOptionLabel(widget, value) ?? String(value)
}

/**
 * 取表单配置里的默认值：周期发起没有申请人填写，使用设计器配置的默认值。
 */
export function getApprovalDefaultFormData(schema?: IApprovalFormSchema | null): IApprovalFormValue {
  const values: IApprovalFormValue = {}

  for (const widget of flattenApprovalWidgets(schema)) {
    const defaultValue = widget.options?.defaultValue

    if (widget.field && defaultValue !== undefined && defaultValue !== null) {
      values[widget.field] = defaultValue as IApprovalFormValue[string]
    }
  }

  return values
}

/** 把整份表单值按控件顺序整理为展示条目 */
export function formatApprovalFormValues(
  schema: IApprovalFormSchema,
  values: IApprovalFormValue,
): Array<{ title: string, text: string }> {
  return flattenApprovalWidgets(schema).map(widget => ({
    title: widget.title || widget.field || '-',
    text: formatApprovalWidgetValue(widget, values[widget.field]),
  }))
}
