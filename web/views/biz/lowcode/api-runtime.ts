import type { MethodType, RequestBody } from 'alova'
import type { InjectionKey } from 'vue'
import type { ILowcodeApiActionContext, ILowcodeApiRequestDescriptor, ILowcodePageApiConfig } from '~shared/types'
import { Method } from 'alova'
import { ElMessage } from 'element-plus'
import { compileLowcodeApiScript, createLowcodeApiContext } from '~shared/utils'
import { alovaInstance } from '~web/apis'
import { download } from '~web/utils'

const ALLOWED_METHODS = new Set<MethodType>([
  'GET',
  'POST',
  'PUT',
  'DELETE',
  'PATCH',
])

type TApiActionContext = Omit<ILowcodeApiActionContext, 'apiKey' | 'designId' | 'designKey'>

export interface ILowcodeApiRuntimeContext {
  runApi: (apiKey: string, context: TApiActionContext) => Promise<unknown>
}

export const LOWCODE_API_CONTEXT_KEY: InjectionKey<ILowcodeApiRuntimeContext> = Symbol('lowcode-api-runtime')

function errorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : String(error)
}

function reportScriptError(apiName: string, phase: string, error: unknown) {
  const message = `接口「${apiName}」${phase}失败：${errorMessage(error)}`
  ElMessage.error(message)

  return new Error(message)
}

function normalizeRequestDescriptor(value: unknown): ILowcodeApiRequestDescriptor {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('发送脚本需返回请求配置对象')
  }

  const record = value as Record<string, unknown>
  const url = typeof record.url === 'string'
    ? record.url.trim()
    : ''

  if (!url) {
    throw new Error('发送脚本返回的 url 不能为空')
  }

  const method = String(record.method ?? 'GET').toUpperCase() as MethodType

  if (!ALLOWED_METHODS.has(method)) {
    throw new Error(`不支持的请求方法：${method}`)
  }

  if (record.params !== undefined && (!record.params || typeof record.params !== 'object' || Array.isArray(record.params))) {
    throw new Error('发送脚本返回的 params 必须是对象')
  }

  if (record.headers !== undefined && (!record.headers || typeof record.headers !== 'object' || Array.isArray(record.headers))) {
    throw new Error('发送脚本返回的 headers 必须是对象')
  }

  if (record.responseType !== undefined && record.responseType !== 'blob') {
    throw new Error(`不支持的响应类型：${String(record.responseType)}`)
  }

  if (record.fileName !== undefined && typeof record.fileName !== 'string') {
    throw new Error('发送脚本返回的 fileName 必须是字符串')
  }

  return {
    url,
    method,
    params: record.params as Record<string, unknown> | undefined,
    data: record.data,
    headers: record.headers as Record<string, string> | undefined,
    responseType: record.responseType as 'blob' | undefined,
    fileName: record.fileName as string | undefined,
  }
}

async function sendLowcodeApiRequest(descriptor: ILowcodeApiRequestDescriptor) {
  const config: Record<string, unknown> = {}

  if (descriptor.params) {
    config.params = descriptor.params
  }

  if (descriptor.headers) {
    config.headers = descriptor.headers
  }

  if (descriptor.responseType) {
    config.responseType = descriptor.responseType
  }

  const request = new Method(
    (descriptor.method ?? 'GET') as MethodType,
    alovaInstance,
    descriptor.url,
    config,
    descriptor.data as RequestBody | undefined,
  )

  return await request.send()
}

/** 执行页面命名接口：发送脚本生成请求描述，经 Alova 鉴权链路请求后由返回脚本转换结果 */
export async function runLowcodeApi(
  config: ILowcodePageApiConfig | null | undefined,
  context: ILowcodeApiActionContext,
): Promise<unknown> {
  const api = config?.apis?.find(item => item.key === context.apiKey)

  if (!api) {
    const message = `接口「${context.apiKey}」未配置`
    ElMessage.error(message)
    throw new Error(message)
  }

  const apiName = api.name || api.key
  const scriptContext = createLowcodeApiContext(context)
  let descriptor: ILowcodeApiRequestDescriptor

  try {
    const requestFn = compileLowcodeApiScript(api.requestScript, ['ctx'])
    descriptor = normalizeRequestDescriptor(await requestFn(scriptContext))
  }
  catch (error) {
    throw reportScriptError(apiName, '发送脚本执行', error)
  }

  const response = await sendLowcodeApiRequest(descriptor)

  if (descriptor.responseType === 'blob' && (response instanceof Response || response instanceof Blob)) {
    await download(response, descriptor.fileName || 'export')
  }

  try {
    const responseFn = compileLowcodeApiScript(api.responseScript, ['res', 'ctx'])
    return await responseFn(response, scriptContext)
  }
  catch (error) {
    throw reportScriptError(apiName, '返回脚本执行', error)
  }
}

/** 创建供组件注入的运行态接口上下文，配置与设计标识实时读取 */
export function createLowcodeApiRuntimeContext(options: {
  getConfig: () => ILowcodePageApiConfig | null | undefined
  getDesignId: () => string
  getDesignKey: () => string
}): ILowcodeApiRuntimeContext {
  return {
    runApi: (apiKey, context) => runLowcodeApi(options.getConfig(), {
      ...context,
      apiKey,
      designId: options.getDesignId(),
      designKey: options.getDesignKey(),
    }),
  }
}
