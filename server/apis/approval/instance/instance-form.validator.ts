import type { IApprovalFormSchema, IApprovalFormValue, IApprovalFormWidget } from '~shared/types'
import { BadRequestException } from '@nestjs/common'
import { APPROVAL_WIDGET_NAMES, flattenApprovalWidgets, isApprovalValueEmpty, isApprovalWidgetRequired } from '~shared/utils'

/** 读取控件配置里的数值参数（如 maxlength / limit / min / max） */
function readNumberOption(widget: IApprovalFormWidget, key: string): number | undefined {
  const value = (widget.options as Record<string, unknown> | undefined)?.[key]

  return typeof value === 'number' && Number.isFinite(value)
    ? value
    : undefined
}

/** 校验数组取值是否都在控件选项内 */
function assertOptionsValue(widget: IApprovalFormWidget, values: unknown[], label: string, errors: string[]) {
  const options = widget.options?.options ?? []

  if (options.length > 0 && values.some(item => !options.some(option => String(option.value) === String(item)))) {
    errors.push(`${label}取值不正确`)
  }
}

/**
 * 表单值与模板配置的二次校验。
 *
 * 前端由 vxe-form-view 做一次校验，这里按控件的 `field` / `title` / `name` / `required` / `options`
 * 兜底，防止绕过前端提交非法数据；未识别的控件类型只校验必填，保持向后兼容。
 */
export function validateApprovalFormData(schema: IApprovalFormSchema, formData: IApprovalFormValue): void {
  const errors: string[] = []

  for (const widget of flattenApprovalWidgets(schema)) {
    const label = widget.title || widget.field || '字段'
    const value = formData[widget.field]!

    if (isApprovalValueEmpty(value)) {
      if (isApprovalWidgetRequired(widget)) {
        errors.push(`${label}不能为空`)
      }

      continue
    }

    const type = widget.name || APPROVAL_WIDGET_NAMES.INPUT

    if (type === APPROVAL_WIDGET_NAMES.NUMBER) {
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        errors.push(`${label}必须是数字`)
        continue
      }

      const min = readNumberOption(widget, 'min')
      const max = readNumberOption(widget, 'max')

      if (min !== undefined && value < min) {
        errors.push(`${label}不能小于 ${min}`)
      }
      else if (max !== undefined && value > max) {
        errors.push(`${label}不能大于 ${max}`)
      }
    }
    else if (type === APPROVAL_WIDGET_NAMES.UPLOAD) {
      // 附件值是文件记录数组；`limit` 为 1 时也可能退回单个记录，统一成数组再校验
      const files: unknown[] = Array.isArray(value)
        ? value
        : [value]
      const valid = files.every(item => Boolean(item)
        && typeof item === 'object'
        && typeof (item as { id?: unknown }).id === 'string')

      if (!valid) {
        errors.push(`${label}格式不正确`)
        continue
      }

      const limit = readNumberOption(widget, 'limit')

      if (limit !== undefined && files.length > limit) {
        errors.push(`${label}最多上传 ${limit} 个`)
      }
    }
    else if (type === APPROVAL_WIDGET_NAMES.CHECKBOX
      || (type === APPROVAL_WIDGET_NAMES.SELECT && widget.options?.multiple === true)) {
      if (!Array.isArray(value)) {
        errors.push(`${label}格式不正确`)
        continue
      }

      assertOptionsValue(widget, value, label, errors)
    }
    else if (type === APPROVAL_WIDGET_NAMES.SELECT || type === APPROVAL_WIDGET_NAMES.RADIO) {
      assertOptionsValue(widget, [value], label, errors)
    }
    else if (type === APPROVAL_WIDGET_NAMES.SWITCH) {
      if (typeof value !== 'boolean') {
        errors.push(`${label}格式不正确`)
      }
    }
    else if (type === APPROVAL_WIDGET_NAMES.INPUT
      || type === APPROVAL_WIDGET_NAMES.TEXTAREA) {
      if (typeof value !== 'string') {
        errors.push(`${label}格式不正确`)
        continue
      }

      const maxlength = readNumberOption(widget, 'maxlength')

      if (maxlength !== undefined && value.length > maxlength) {
        errors.push(`${label}不能超过 ${maxlength} 字`)
      }
    }
    else if (type === APPROVAL_WIDGET_NAMES.DATE) {
      if (typeof value !== 'string') {
        errors.push(`${label}格式不正确`)
      }
    }
  }

  if (errors.length > 0) {
    throw new BadRequestException(errors.join('；'))
  }
}
