/** 请求上挂载的 OTel 上下文，供 pino-http 的 customProps 读取 */
const REQUEST_TRACE_CONTEXT = Symbol.for('fullstack-template.telemetry.request-trace-context')

export interface RequestTraceContext {
  traceId: string
  spanId: string
}

interface RequestWithTraceContext {
  [REQUEST_TRACE_CONTEXT]?: RequestTraceContext
}

export function setRequestTraceContext(request: object, context: RequestTraceContext): void {
  (request as RequestWithTraceContext)[REQUEST_TRACE_CONTEXT] = context
}

export function getRequestTraceContext(request: unknown): RequestTraceContext | undefined {
  if (!request || typeof request !== 'object') {
    return undefined
  }
  return (request as RequestWithTraceContext)[REQUEST_TRACE_CONTEXT]
}
