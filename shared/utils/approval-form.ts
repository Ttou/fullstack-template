/**
 * 审批表单配置的通用处理：展开控件树、取默认值、把表单值格式化成可读文本。
 *
 * 服务端校验与前端详情展示共用，避免两处各自实现一遍 vxe-design 控件解析。
 */
import type { IApprovalFormFile, IApprovalFormSchema, IApprovalFormValue, IApprovalFormWidget } from '../types/approval.ts'
import { LOWCODE_WIDGET_NAMES, normalizeFormWidgetName } from './form-widget-names.ts'
import { flattenLowcodeWidgets, formatLowcodeWidgetValue, isFormUploadWidgetName, isLowcodeReservedField } from './lowcode-form.ts'

/** 空表单配置：新建模板或未保存过表单时使用 */
export function createEmptyApprovalFormSchema(): IApprovalFormSchema {
  return {
    formConfig: {},
    widgetData: [],
  }
}

/** 递归展开控件树，返回参与提交的录入控件（布局容器只递归其子控件） */
export function flattenApprovalWidgets(schema?: IApprovalFormSchema | null): IApprovalFormWidget[] {
  return flattenLowcodeWidgets(schema as unknown as Parameters<typeof flattenLowcodeWidgets>[0]) as unknown as IApprovalFormWidget[]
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

/**
 * 表单值格式化为详情页展示用的文本。
 *
 * 与低代码格式化逻辑共用统一控件实现，兼容历史 Approval* 控件名。
 */
export function formatApprovalWidgetValue(widget: IApprovalFormWidget, value?: unknown): string {
  return formatLowcodeWidgetValue({
    name: normalizeFormWidgetName(widget.name) || LOWCODE_WIDGET_NAMES.INPUT,
    options: widget.options,
  }, value)
}

/**
 * 取表单配置里的默认值：周期发起没有申请人填写，使用设计器配置的默认值。
 */
export function getApprovalDefaultFormData(schema?: IApprovalFormSchema | null): IApprovalFormValue {
  const values: IApprovalFormValue = {}

  for (const widget of flattenApprovalWidgets(schema)) {
    if (!widget.field || isLowcodeReservedField(widget.field)) {
      continue
    }

    const defaultValue = widget.options?.defaultValue

    if (defaultValue !== undefined && defaultValue !== null) {
      values[widget.field] = defaultValue as IApprovalFormValue[string]
    }
  }

  return values
}

/** 只保留表单配置里的字段，防止配置外的脏数据写入实例 */
export function pickApprovalFormData(
  schema: IApprovalFormSchema | null | undefined,
  formData?: Record<string, unknown> | null,
): IApprovalFormValue {
  const result: IApprovalFormValue = {}
  const source = formData ?? {}

  for (const widget of flattenApprovalWidgets(schema)) {
    if (widget.field && !isLowcodeReservedField(widget.field) && widget.field in source) {
      result[widget.field] = source[widget.field] as IApprovalFormValue[string]
    }
  }

  return result
}

/** 归一化附件值：统一成文件记录数组，去掉 uid / url 等临时字段 */
export function normalizeApprovalFormData(
  schema: IApprovalFormSchema | null | undefined,
  formData: IApprovalFormValue,
): IApprovalFormValue {
  const result: IApprovalFormValue = {
    ...formData,
  }

  for (const widget of flattenApprovalWidgets(schema)) {
    if (!widget.field || !isFormUploadWidgetName(widget.name)) {
      continue
    }

    const value = formData[widget.field]

    if (value === undefined || value === null) {
      continue
    }

    const files: unknown[] = Array.isArray(value)
      ? value
      : [value]

    result[widget.field] = files
      .filter((item): item is IApprovalFormFile =>
        Boolean(item)
        && typeof item === 'object'
        && typeof (item as IApprovalFormFile).id === 'string')
      .map((file) => {
        const record: IApprovalFormFile = {
          id: file.id,
        }

        if (typeof file.key === 'string') {
          record.key = file.key
        }

        if (typeof file.name === 'string') {
          record.name = file.name
        }

        return record
      })
  }

  return result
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
