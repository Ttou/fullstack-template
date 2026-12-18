import { Buffer } from 'node:buffer'
import { Writable } from 'node:stream'
import { basicAuthHeader, telemetryConfig } from './telemetry.config'

const LOG_STREAM_INSTANCE = Symbol.for('fullstack-template.telemetry.log-stream')

// eslint-disable-next-line no-control-regex -- ANSI 颜色码必须包含 \x1B
const ANSI_ESCAPE = /\u001B\[[0-9;]*m/g

function stripAnsi(value: unknown): unknown {
  if (typeof value === 'string') {
    return value.replace(ANSI_ESCAPE, '')
  }
  if (Array.isArray(value)) {
    return value.map(stripAnsi)
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        stripAnsi(item),
      ]),
    )
  }
  return value
}

/** 启动期的依赖/路由映射日志只对控制台有意义，热重载时会刷爆日志流 */
const CONSOLE_ONLY_CONTEXTS = new Set([
  'InstanceLoader',
  'RouterExplorer',
  'RoutesResolver',
])

/**
 * 单行 pino JSON 转 OO 记录：用事件时间写 `_timestamp`（微秒），
 * 避免批量 flush 与摄入延迟导致日志按到达时间错序；同时剥离终端颜色码。
 * 返回 null 表示该条仅保留在控制台。
 */
function toOpenObserveRecord(line: string): string | null {
  try {
    const record = JSON.parse(line) as Record<string, unknown>
    if (typeof record.context === 'string' && CONSOLE_ONLY_CONTEXTS.has(record.context)) {
      return null
    }
    if (typeof record.time === 'number') {
      record._timestamp = record.time * 1000
    }
    return JSON.stringify(stripAnsi(record))
  }
  catch {
    return line
  }
}

interface LogStreamOptions {
  /** 单批最大条数 */
  batchSize?: number
  /** 定时 flush 间隔（毫秒） */
  flushIntervalMs?: number
  /** 缓冲上限，超过后丢弃最旧的日志，避免端点不可用时无限增长 */
  maxBufferSize?: number
}

/**
 * 把 pino 输出的 JSON 行批量推送到 OpenObserve 的 JSON 采集接口
 * （POST /api/{org}/{stream}/_json）。
 *
 * 导出失败只丢弃当前批次，不向 pino 回写日志，避免产生递归与噪音。
 */
class OpenObserveLogStream extends Writable {
  private buffer: string[] = []
  private readonly batchSize: number
  private readonly maxBufferSize: number
  private readonly url: string
  private readonly headers: Record<string, string>
  private readonly timer: NodeJS.Timeout

  constructor(options: LogStreamOptions = {}) {
    super({ decodeStrings: false })
    this.batchSize = options.batchSize ?? 100
    this.maxBufferSize = options.maxBufferSize ?? 1000
    this.url = `${telemetryConfig.endpoint}/api/${telemetryConfig.organization}/${telemetryConfig.logStream}/_json`
    this.headers = {
      'content-type': 'application/json',
      'authorization': basicAuthHeader(telemetryConfig.user, telemetryConfig.password),
    }

    this.timer = setInterval(() => this.flush(), options.flushIntervalMs ?? 2000)
    // 不要因为日志流让进程无法退出
    this.timer.unref()
  }

  override _write(chunk: Buffer | string, _encoding: BufferEncoding, callback: (error?: Error | null) => void): void {
    const line = chunk.toString().trim()
    if (line) {
      this.buffer.push(line)
      if (this.buffer.length > this.maxBufferSize) {
        this.buffer.splice(0, this.buffer.length - this.maxBufferSize)
      }
      if (this.buffer.length >= this.batchSize) {
        this.flush()
      }
    }
    callback()
  }

  override _final(callback: (error?: Error | null) => void): void {
    clearInterval(this.timer)
    this.flush()
    callback()
  }

  private flush(): void {
    if (this.buffer.length === 0) {
      return
    }

    const records = this.buffer
      .map(toOpenObserveRecord)
      .filter((record): record is string => record !== null)
    this.buffer = []

    if (records.length === 0) {
      return
    }

    const body = `[${records.join(',')}]`

    fetch(this.url, {
      method: 'POST',
      headers: this.headers,
      body,
    })
      .then((res) => {
        // 消费响应体以释放连接
        return res.arrayBuffer()
      })
      .catch(() => {
        // OpenObserve 不可用时静默丢弃，业务日志仍输出到控制台
      })
  }
}

/** 进程内单例，避免热重载重复创建定时器与缓冲 */
export function createOpenObserveLogStream(options?: LogStreamOptions): OpenObserveLogStream {
  const store = globalThis as { [LOG_STREAM_INSTANCE]?: OpenObserveLogStream }
  store[LOG_STREAM_INSTANCE] ??= new OpenObserveLogStream(options)
  return store[LOG_STREAM_INSTANCE]
}
