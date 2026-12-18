/**
 * 浏览器端遥测：页面加载与 fetch 链路、Web Vitals 指标、全局错误日志。
 *
 * 数据经同源 `/api/telemetry/*` 代理转发到 OpenObserve，避免在前端暴露采集凭证；
 * 由 `VITE_TELEMETRY_ENABLED` 控制开关，未开启时不注册任何全局副作用。
 */
import type { Resource } from '@opentelemetry/resources'
import { context, metrics, SpanKind, SpanStatusCode, trace } from '@opentelemetry/api'
import { W3CTraceContextPropagator } from '@opentelemetry/core'
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http'
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http'
import { resourceFromAttributes } from '@opentelemetry/resources'
import { MeterProvider, PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics'
import { BatchSpanProcessor, ParentBasedSampler, TraceIdRatioBasedSampler, TracerProvider } from '@opentelemetry/sdk-trace'
import { ATTR_DEPLOYMENT_ENVIRONMENT_NAME, ATTR_SERVICE_NAME, ATTR_SERVICE_VERSION } from '@opentelemetry/semantic-conventions'

const TELEMETRY_BASE = '/api/telemetry'
const SERVICE_NAME = 'fullstack_template_web'
const TRACER_NAME = 'fullstack-template-web'
/** 错误日志批量上报：达到条数或等待窗口后发送 */
const LOG_BATCH_SIZE = 20
const LOG_FLUSH_DELAY_MS = 5000

const propagator = new W3CTraceContextPropagator()

let initialized = false

export function setupTelemetry(): void {
  if (initialized || typeof window === 'undefined' || import.meta.env.VITE_TELEMETRY_ENABLED !== 'true') {
    return
  }
  initialized = true

  const resource = resourceFromAttributes({
    [ATTR_SERVICE_NAME]: SERVICE_NAME,
    [ATTR_SERVICE_VERSION]: import.meta.env.VITE_APP_VERSION ?? '0.0.0',
    [ATTR_DEPLOYMENT_ENVIRONMENT_NAME]: import.meta.env.MODE,
  })

  setupTracing(resource)
  setupMetrics(resource)
  setupErrorLogs()
}

function parseSampleRatio(value: string | undefined): number {
  const ratio = Number(value)
  return Number.isFinite(ratio) && ratio >= 0 && ratio <= 1
    ? ratio
    : 1
}

function setupTracing(resource: Resource): void {
  const provider = new TracerProvider({
    resource,
    sampler: new ParentBasedSampler({
      root: new TraceIdRatioBasedSampler(parseSampleRatio(import.meta.env.VITE_TELEMETRY_SAMPLE_RATIO)),
    }),
    spanProcessors: [
      new BatchSpanProcessor({
        exporter: new OTLPTraceExporter({ url: `${TELEMETRY_BASE}/v1/traces` }),
      }),
    ],
  })
  trace.setGlobalTracerProvider(provider)

  recordDocumentLoad()
  instrumentFetch()
}

/** 页面加载 span：起止时间取自 Navigation Timing，避免插件晚于加载事件导致时长失真 */
function recordDocumentLoad(): void {
  const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
  const startTime = navigation
    ? performance.timeOrigin + navigation.startTime
    : performance.timeOrigin
  const span = trace.getTracer(TRACER_NAME).startSpan('document.load', {
    kind: SpanKind.CLIENT,
    startTime,
    attributes: {
      'url.full': location.href,
    },
  })

  const end = () => {
    if (navigation && navigation.loadEventEnd > 0) {
      span.setAttribute('document.load.duration', navigation.loadEventEnd - navigation.startTime)
      span.end(performance.timeOrigin + navigation.loadEventEnd)
      return
    }
    span.end()
  }

  if (document.readyState === 'complete') {
    end()
  }
  else {
    window.addEventListener('load', end, { once: true })
  }
}

/** 包装全局 fetch：记录 CLIENT span 并注入 traceparent，服务端据此串联同一条 trace */
function instrumentFetch(): void {
  const tracer = trace.getTracer(TRACER_NAME)
  const originalFetch = window.fetch.bind(window)

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const request = input instanceof Request
      ? input
      : undefined
    let url: URL

    try {
      url = new URL(request?.url ?? input.toString(), location.href)
    }
    catch {
      return originalFetch(input, init)
    }

    // 遥测上报自身不埋点，避免自激
    if (url.pathname.startsWith(TELEMETRY_BASE)) {
      return originalFetch(input, init)
    }

    const method = init?.method ?? request?.method ?? 'GET'
    const span = tracer.startSpan(`${method} ${url.pathname}`, {
      kind: SpanKind.CLIENT,
      attributes: {
        'http.request.method': method,
        'url.full': url.href,
      },
    })
    const headers = new Headers(init?.headers ?? request?.headers)
    propagator.inject(trace.setSpan(context.active(), span), headers, {
      set: (carrier, key, value) => carrier.set(key, value),
    })

    try {
      const response = await originalFetch(input, { ...init, headers })
      span.setAttribute('http.response.status_code', response.status)
      if (response.status >= 500) {
        span.setStatus({ code: SpanStatusCode.ERROR })
      }
      return response
    }
    catch (error) {
      span.recordException(error as Error)
      span.setStatus({
        code: SpanStatusCode.ERROR,
        message: error instanceof Error
          ? error.message
          : String(error),
      })
      throw error
    }
    finally {
      span.end()
    }
  }
}

function setupMetrics(resource: Resource): void {
  const provider = new MeterProvider({
    resource,
    readers: [
      new PeriodicExportingMetricReader({
        exporter: new OTLPMetricExporter({ url: `${TELEMETRY_BASE}/v1/metrics` }),
        exportIntervalMillis: 30000,
      }),
    ],
  })
  metrics.setGlobalMeterProvider(provider)

  recordWebVitals(provider)
}

/**
 * 采集 FCP/LCP/CLS 并以 ObservableGauge 周期上报：指标在每次采集时读取当前值，
 * 不依赖页面卸载时机，短会话也能在下一个导出周期送达。
 */
function recordWebVitals(provider: MeterProvider): void {
  let fcp = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0
  let lcp = 0
  let cls = 0

  observe('paint', (entries) => {
    const entry = entries.find(item => item.name === 'first-contentful-paint')
    if (entry) {
      fcp = entry.startTime
    }
  })

  observe('largest-contentful-paint', (entries) => {
    const last = entries.at(-1)
    if (last) {
      lcp = last.startTime
    }
  })

  observe('layout-shift', (entries) => {
    for (const entry of entries) {
      const shift = entry as PerformanceEntry & { hadRecentInput: boolean, value: number }
      if (!shift.hadRecentInput) {
        cls += shift.value
      }
    }
  })

  const meter = provider.getMeter(TRACER_NAME)
  const gauge = meter.createObservableGauge('web.vitals', {
    description: 'Web Vitals：FCP/LCP 为毫秒，CLS 为分数',
  })
  gauge.addCallback((result) => {
    if (fcp > 0) {
      result.observe(fcp, { vital: 'FCP' })
    }
    if (lcp > 0) {
      result.observe(lcp, { vital: 'LCP' })
    }
    result.observe(cls, { vital: 'CLS' })
  })
}

function observe(type: string, onEntries: (entries: PerformanceEntryList) => void): void {
  try {
    new PerformanceObserver((list) => {
      onEntries(list.getEntries())
    }).observe({ type, buffered: true } as PerformanceObserverInit)
  }
  catch {
    // 浏览器不支持该指标类型时忽略
  }
}

interface WebLogRecord {
  level: 'error'
  msg: string
  stack?: string
  url: string
  source: string
  filename?: string
  lineno?: number
  colno?: number
  user_agent: string
  trace_id?: string
  span_id?: string
}

let logBuffer: WebLogRecord[] = []
let logTimer: number | undefined

function setupErrorLogs(): void {
  window.addEventListener('error', (event) => {
    const error = event.error instanceof Error
      ? event.error
      : undefined
    enqueueLog({
      ...traceFields(),
      level: 'error',
      msg: event.message || error?.message || 'Unknown error',
      stack: error?.stack,
      url: location.href,
      source: 'window.error',
      filename: event.filename,
      lineno: event.lineno,
      colno: event.colno,
      user_agent: navigator.userAgent,
    })
  })

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason as unknown
    enqueueLog({
      ...traceFields(),
      level: 'error',
      msg: reason instanceof Error
        ? reason.message
        : String(reason),
      stack: reason instanceof Error
        ? reason.stack
        : undefined,
      url: location.href,
      source: 'unhandledrejection',
      user_agent: navigator.userAgent,
    })
  })

  window.addEventListener('pagehide', () => {
    void flushLogs()
  }, { capture: true })
}

/** 当前活动 span 的关联字段；错误事件通常不在 span 内触发，取不到时省略 */
function traceFields(): { trace_id?: string, span_id?: string } {
  const span = trace.getActiveSpan()
  if (!span) {
    return {}
  }
  const { traceId, spanId } = span.spanContext()
  return { trace_id: traceId, span_id: spanId }
}

function enqueueLog(record: WebLogRecord): void {
  logBuffer.push(record)

  if (logBuffer.length >= LOG_BATCH_SIZE) {
    void flushLogs()
    return
  }

  logTimer ??= window.setTimeout(() => {
    void flushLogs()
  }, LOG_FLUSH_DELAY_MS)
}

async function flushLogs(): Promise<void> {
  if (logTimer !== undefined) {
    window.clearTimeout(logTimer)
    logTimer = undefined
  }

  if (logBuffer.length === 0) {
    return
  }

  const batch = logBuffer
  logBuffer = []

  try {
    await fetch(`${TELEMETRY_BASE}/logs`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(batch),
      keepalive: true,
    })
  }
  catch {
    // 遥测上报失败静默丢弃，避免影响页面
  }
}
