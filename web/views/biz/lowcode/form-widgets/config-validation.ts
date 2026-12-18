import type { ILowcodeFormSchema, ILowcodeFormWidget } from '~shared/types'
import { flattenLowcodeWidgets } from '~shared/utils'

export interface ILowcodeFormWidgetWithError extends ILowcodeFormWidget {
  __configError?: string
}

export interface ILowcodeFormWidgetOptionsWithError {
  __configError?: string
}

/** 校验设计器属性面板里的临时配置错误（如树形选项 JSON 解析失败） */
export function validateLowcodeWidgetConfigs(schema: ILowcodeFormSchema | null | undefined): string | null {
  for (const widget of flattenLowcodeWidgets(schema)) {
    const configError = (widget as ILowcodeFormWidgetWithError).__configError
      ?? (widget.options as ILowcodeFormWidgetOptionsWithError | undefined)?.__configError

    if (configError) {
      return `控件「${widget.title || widget.field}」配置有误：${configError}`
    }
  }

  return null
}
