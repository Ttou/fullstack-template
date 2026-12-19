import type {
  ILowcodeApiActionContext,
  ILowcodeFormSchema,
  ILowcodeFormWidgetOption,
  ILowcodeListSchema,
  ILowcodePageApiConfig,
} from '../types/lowcode.ts'
import { flattenLowcodeWidgets } from './lowcode-form.ts'

const API_KEY_PATTERN = /^[A-Z][\w-]{0,63}$/i
const MAX_API_COUNT = 50
const MAX_SCRIPT_LENGTH = 20_000
const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor as new (...args: string[]) => (...args: unknown[]) => Promise<unknown>

export function createEmptyLowcodePageApiConfig(): ILowcodePageApiConfig {
  return {
    apis: [],
  }
}

/** 编译接口脚本并检查语法（仅编译不执行） */
export function compileLowcodeApiScript(script: string, argNames: string[]) {
  return new AsyncFunction(...argNames, script)
}

function validateScript(script: unknown, argNames: string[], label: string): string | null {
  if (typeof script !== 'string' || !script.trim()) {
    return `${label}不能为空`
  }

  if (script.length > MAX_SCRIPT_LENGTH) {
    return `${label}不能超过 ${MAX_SCRIPT_LENGTH} 个字符`
  }

  try {
    compileLowcodeApiScript(script, argNames)
    return null
  }
  catch (error) {
    const message = error instanceof Error
      ? error.message
      : String(error)

    return `${label}语法错误：${message}`
  }
}

/** 校验页面接口配置：定义、脚本语法与表单/工具栏引用 */
export function validateLowcodeApiConfig(
  apiConfig: ILowcodePageApiConfig | null | undefined,
  formSchema?: ILowcodeFormSchema | null,
  listSchema?: ILowcodeListSchema | null,
  dialogSchemas?: ILowcodeFormSchema | Array<ILowcodeFormSchema | null | undefined> | null,
): string | null {
  if (apiConfig === undefined || apiConfig === null) {
    return null
  }

  if (typeof apiConfig !== 'object' || !Array.isArray(apiConfig.apis)) {
    return '接口配置格式不正确'
  }

  if (apiConfig.apis.length > MAX_API_COUNT) {
    return `接口数量不能超过 ${MAX_API_COUNT} 个`
  }

  const apiKeys = new Set<string>()

  for (const api of apiConfig.apis) {
    const displayName = api?.name || api?.key || '未命名接口'

    if (!api || typeof api.key !== 'string' || !API_KEY_PATTERN.test(api.key)) {
      return `接口标识「${api?.key ?? ''}」格式不正确，需以字母开头，仅含字母、数字、下划线或中划线`
    }

    if (apiKeys.has(api.key)) {
      return `接口标识「${api.key}」重复`
    }

    apiKeys.add(api.key)

    if (typeof api.name !== 'string' || !api.name.trim()) {
      return `接口「${api.key}」缺少名称`
    }

    if (api.name.length > 64) {
      return `接口「${api.key}」名称不能超过 64 个字符`
    }

    if (api.description !== undefined && typeof api.description !== 'string') {
      return `接口「${api.key}」描述格式不正确`
    }

    const requestError = validateScript(api.requestScript, ['ctx'], `接口「${displayName}」的发送脚本`)

    if (requestError) {
      return requestError
    }

    const responseError = validateScript(api.responseScript, ['res', 'ctx'], `接口「${displayName}」的返回脚本`)

    if (responseError) {
      return responseError
    }
  }

  if (listSchema?.dataApiKey && !apiKeys.has(listSchema.dataApiKey)) {
    return `列表数据接口「${listSchema.dataApiKey}」不存在`
  }

  const dialogSchemaList = Array.isArray(dialogSchemas)
    ? dialogSchemas
    : [dialogSchemas]

  for (const schema of [formSchema, ...dialogSchemaList]) {
    for (const widget of flattenLowcodeWidgets(schema)) {
      if (widget.options?.optionsSource !== 'api') {
        continue
      }

      const apiKey = widget.options.optionsApiKey
      const label = widget.title || widget.field || '控件'

      if (!apiKey || !apiKeys.has(apiKey)) {
        return `控件「${label}」的选项接口未配置或不存在`
      }
    }
  }

  for (const button of listSchema?.formConfig?.actionButtonList ?? []) {
    const apiKey = button.apiKey || (button.code.startsWith('api:')
      ? button.code.slice(4)
      : '')

    if ((button.apiKey !== undefined || button.code.startsWith('api:')) && (!apiKey || !apiKeys.has(apiKey))) {
      return `行操作按钮「${button.name || button.code}」引用的接口不存在`
    }
  }

  for (const button of listSchema?.toolbarButtons ?? []) {
    const apiKey = button.apiKey || (button.code.startsWith('api:')
      ? button.code.slice(4)
      : '')

    if ((button.apiKey !== undefined || button.code.startsWith('api:')) && (!apiKey || !apiKeys.has(apiKey))) {
      return `工具栏按钮「${button.name || button.code}」引用的接口不存在`
    }
  }

  return null
}

/** 从上下文构造脚本能访问的普通对象，避免把响应式代理直接暴露给脚本 */
export function createLowcodeApiContext(context: ILowcodeApiActionContext): ILowcodeApiActionContext {
  return JSON.parse(JSON.stringify(context)) as ILowcodeApiActionContext
}

/** 归一化接口分页响应：支持数组或 { data, total } */
export function normalizeLowcodeApiListResult(result: unknown): { data: Record<string, unknown>[], total: number } {
  if (Array.isArray(result)) {
    return {
      data: result as Record<string, unknown>[],
      total: result.length,
    }
  }

  if (result && typeof result === 'object') {
    const record = result as Record<string, unknown>
    const data = record.data

    if (Array.isArray(data)) {
      const total = Number(record.total)

      return {
        data: data as Record<string, unknown>[],
        total: Number.isFinite(total)
          ? total
          : data.length,
      }
    }
  }

  throw new Error('接口查询返回格式不正确，应返回数组或 { data, total }')
}

function normalizeOptionItem(value: unknown): ILowcodeFormWidgetOption | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null
  }

  const item = value as Record<string, unknown>
  const optionValue = item.value

  if (typeof optionValue !== 'string' && typeof optionValue !== 'number' && typeof optionValue !== 'boolean') {
    return null
  }

  const label = item.label === undefined || item.label === null
    ? String(optionValue)
    : String(item.label)
  const option: ILowcodeFormWidgetOption = {
    label,
    value: optionValue,
  }

  if (Array.isArray(item.children)) {
    const children = item.children
      .map(child => normalizeOptionItem(child))
      .filter((child): child is ILowcodeFormWidgetOption => Boolean(child))

    if (children.length > 0) {
      option.children = children
    }
  }

  return option
}

/** 归一化接口返回的选项：支持选项数组或 { options: [] }，树形 children 递归保留 */
export function normalizeLowcodeApiOptions(result: unknown): ILowcodeFormWidgetOption[] {
  const source = Array.isArray(result)
    ? result
    : result && typeof result === 'object' && Array.isArray((result as Record<string, unknown>).options)
      ? (result as Record<string, unknown>).options as unknown[]
      : null

  if (!source) {
    throw new Error('接口选项返回格式不正确，应返回选项数组')
  }

  const options = source
    .map(item => normalizeOptionItem(item))
    .filter((item): item is ILowcodeFormWidgetOption => Boolean(item))

  if (source.length !== options.length) {
    throw new Error('接口选项数据不正确，每项需包含可用的 value')
  }

  return options
}
