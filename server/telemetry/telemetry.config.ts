import { Buffer } from 'node:buffer'
import { env } from 'node:process'

/**
 * OpenObserve 遥测配置
 *
 * 默认值面向本地 compose 中的 openobserve（端口 5080）；容器内通过
 * OPENOBSERVE_ENDPOINT 改为 http://openobserve:5080 即可。
 */
export interface TelemetryConfig {
  /** 总开关，false 时 tracer/meter/日志流均不创建 */
  enabled: boolean
  /** OpenObserve 根地址，不带结尾斜杠 */
  endpoint: string
  /** 组织名，对应 URL 中的 {org} 段 */
  organization: string
  /** Basic Auth 用户名（根用户邮箱或采集账号） */
  user: string
  /** Basic Auth 密码或采集 token */
  password: string
  /** 服务名，写入 resource 属性 service.name */
  serviceName: string
  /** 采样比例 0~1，仅对根 span 生效 */
  sampleRatio: number
  logStream: string
  traceStream: string
  metricStream: string
  /** 浏览器端上报的链路与日志独立成流，便于区分来源与单独设置保留策略 */
  webTraceStream: string
  webLogStream: string
}

function parseSampleRatio(value: string | undefined): number {
  const ratio = Number(value)
  return Number.isFinite(ratio) && ratio >= 0 && ratio <= 1
    ? ratio
    : 1
}

export const telemetryConfig: TelemetryConfig = {
  // 默认开启：OpenObserve 不可用时导出静默失败，不影响业务
  enabled: env.TELEMETRY_ENABLED !== 'false',
  endpoint: (env.OPENOBSERVE_ENDPOINT || 'http://127.0.0.1:5080').replace(/\/+$/, ''),
  organization: env.OPENOBSERVE_ORG || 'default',
  user: env.OPENOBSERVE_USER || 'admin@example.com',
  password: env.OPENOBSERVE_PASSWORD || 'Complexpass#123',
  serviceName: env.OTEL_SERVICE_NAME || env.APP_NAME || 'fullstack_template',
  sampleRatio: parseSampleRatio(env.OTEL_TRACES_SAMPLE_RATIO),
  logStream: env.OTEL_LOG_STREAM || 'server_logs',
  traceStream: env.OTEL_TRACE_STREAM || 'server_traces',
  metricStream: env.OTEL_METRIC_STREAM || 'server_metrics',
  webTraceStream: env.OTEL_WEB_TRACE_STREAM || 'web_traces',
  webLogStream: env.OTEL_WEB_LOG_STREAM || 'web_logs',
}

/** Authorization: Basic base64(user:password) */
export function basicAuthHeader(user: string, password: string): string {
  return `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}`
}
