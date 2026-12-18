import type { IApprovalFormSchema, IApprovalFormValue } from '~shared/types'
import { BadRequestException } from '@nestjs/common'
import { validateLowcodeFormData } from '~shared/utils'

/**
 * 表单值与模板配置的二次校验：复用低代码统一控件校验规则（兼容历史 Approval* 控件名）。
 */
export function validateApprovalFormData(schema: IApprovalFormSchema, formData: IApprovalFormValue): void {
  const errors = validateLowcodeFormData(
    schema as unknown as Parameters<typeof validateLowcodeFormData>[0],
    formData as unknown as Parameters<typeof validateLowcodeFormData>[1],
  )

  if (errors.length > 0) {
    throw new BadRequestException(errors.join('；'))
  }
}
