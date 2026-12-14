import type { CallHandler, ExecutionContext, NestInterceptor } from '@nestjs/common'
import type { Counter, Histogram } from '@opentelemetry/api'
import type { Observable } from 'rxjs'
import { Injectable } from '@nestjs/common'
import { context, SpanKind, SpanStatusCode, trace } from '@opentelemetry/api'
import { W3CTraceContextPropagator } from '@opentelemetry/core'
import { ATTR_HTTP_REQUEST_METHOD, ATTR_HTTP_RESPONSE_STATUS_CODE, ATTR_HTTP_ROUTE, ATTR_URL_PATH, ATTR_URL_SCHEME } from '@opentelemetry/semantic-conventions'
import { MetricService, TraceService } from 'nestjs-otel'
import { defer, finalize, tap } from 'rxjs'
import { setRequestTraceContext } from './request-trace-context'

/** 与日志类似，遥测上报请求不计入 RED 指标，避免稀释真实流量 */
const EXCLUDED_PATH_PREFIXES = [
  '/api/telemetry',
]

/** 解析浏览器注入的 traceparent，使前后端共用同一条 trace */
const propagator = new W3CTraceContextPropagator()

interface HttpRequestLike {
  method?: string
  path?: string
  url?: string
  baseUrl?: string
  protocol?: string
  route?: { path?: string | string[] }
  headers?: Record<string, unknown>
}

interface HttpResponseLike {
  statusCode?: number
}

interface HttpInstruments {
  duration: Histogram
  requests: Counter
}

/** Express 在路由匹配后才挂载 req.route，取不到时用 unknown 控制维度基数 */
function resolveRoute(request: HttpRequestLike): string {
  const routePath = request.route?.path
  const path = Array.isArray(routePath)
    ? routePath[0]
    : routePath

  if (!path) {
    return 'unknown'
  }

  return `${request.baseUrl ?? ''}${path}`.replace(/\/+/g, '/')
}

function resolveStatus(error: unknown, response: HttpResponseLike): number {
  if (response.statusCode) {
    return response.statusCode
  }
  if (error && typeof error === 'object' && 'status' in error && typeof error.status === 'number') {
    return error.status
  }
  return error ? 500 : 0
}

/**
 * 为每个 HTTP 请求创建服务端 span，并记录 RED 指标（请求量 + 耗时）。
 *
 * 采样与导出配置见 `server/telemetry/telemetry.ts`；未启用遥测时 OTel API
 * 返回 noop tracer/meter，拦截器逻辑保持无副作用。
 */
@Injectable()
export class HttpTelemetryInterceptor implements NestInterceptor {
  private instruments?: HttpInstruments

  constructor(
    private readonly traceService: TraceService,
    private readonly metricService: MetricService,
  ) {}

  /** 首次请求时创建指标句柄，避免模块初始化早于全局 MeterProvider 注册 */
  private getInstruments(): HttpInstruments {
    this.instruments ??= {
      duration: this.metricService.getHistogram('http.server.request.duration', {
        unit: 's',
        description: 'HTTP 服务端请求耗时',
      }),
      requests: this.metricService.getCounter('http.server.requests', {
        description: 'HTTP 服务端请求总量，按状态码区分',
      }),
    }
    return this.instruments
  }

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (ctx.getType() !== 'http') {
      return next.handle()
    }

    const http = ctx.switchToHttp()
    const request = http.getRequest<HttpRequestLike>()
    const response = http.getResponse<HttpResponseLike>()
    const path = request.path ?? request.url ?? '/'

    if (EXCLUDED_PATH_PREFIXES.some(prefix => path.startsWith(prefix))) {
      return next.handle()
    }

    const method = request.method ?? 'GET'
    const route = resolveRoute(request)
    const start = performance.now()
    const parentContext = propagator.extract(context.active(), request.headers ?? {}, {
      get: (carrier, key) => {
        const value = carrier[key]
        return Array.isArray(value)
          ? value[0]
          : typeof value === 'string'
            ? value
            : undefined
      },
      keys: carrier => Object.keys(carrier),
    })
    const span = this.traceService.getTracer().startSpan(`${method} ${route}`, {
      kind: SpanKind.SERVER,
      attributes: {
        [ATTR_HTTP_REQUEST_METHOD]: method,
        [ATTR_HTTP_ROUTE]: route,
        [ATTR_URL_PATH]: path,
        [ATTR_URL_SCHEME]: request.protocol ?? 'http',
      },
    }, parentContext)
    // pino-http 的响应日志在 span 结束后才写，提前把上下文挂到请求上供 customProps 读取
    setRequestTraceContext(request, span.spanContext())

    let error: unknown

    return defer(() => context.with(trace.setSpan(context.active(), span), () => next.handle())).pipe(
      tap({
        error: (err) => {
          error = err
        },
      }),
      finalize(() => {
        const statusCode = resolveStatus(error, response)
        const attributes = {
          [ATTR_HTTP_REQUEST_METHOD]: method,
          [ATTR_HTTP_ROUTE]: route,
          [ATTR_HTTP_RESPONSE_STATUS_CODE]: statusCode,
        }

        span.setAttribute(ATTR_HTTP_RESPONSE_STATUS_CODE, statusCode)
        if (error) {
          span.recordException(error as Error)
          span.setStatus({
            code: SpanStatusCode.ERROR,
            message: error instanceof Error
              ? error.message
              : String(error),
          })
        }
        else if (statusCode >= 500) {
          span.setStatus({ code: SpanStatusCode.ERROR })
        }
        span.end()

        const { duration, requests } = this.getInstruments()
        requests.add(1, attributes)
        duration.record((performance.now() - start) / 1000, attributes)
      }),
    )
  }
}
