import { Public } from '@nestjs/authentication'
import { Body, Controller, HttpCode, Post } from '@nestjs/common'
import { ApiExcludeController } from '@nestjs/swagger'
import { SkipThrottle } from '@nestjs/throttler'
import { basicAuthHeader, telemetryConfig } from '~server/telemetry/telemetry.config'

type WebLogRecord = Record<string, unknown>

/**
 * 浏览器遥测接收端：把前端 OTLP/JSON 与错误日志转发到 OpenObserve。
 *
 * 前端直接上报会暴露 OpenObserve 凭证且需要跨域配置，这里统一走同源代理，
 * 凭证保留在服务端；遥测失败绝不能影响业务，转发异常一律吞掉并返回 204。
 */
@ApiExcludeController()
@Controller()
export class TelemetryController {
  /** OTLP/HTTP traces（浏览器 exporter 使用 JSON） */
  @Public()
  @SkipThrottle()
  @Post('v1/traces')
  @HttpCode(204)
  async ingestTraces(@Body() body: Record<string, unknown>) {
    await this.forward('v1/traces', body, {
      'stream-name': telemetryConfig.webTraceStream,
    })
  }

  /** OTLP/HTTP metrics */
  @Public()
  @SkipThrottle()
  @Post('v1/metrics')
  @HttpCode(204)
  async ingestMetrics(@Body() body: Record<string, unknown>) {
    await this.forward('v1/metrics', body)
  }

  /** 前端全局错误日志，按 JSON 数组批量写入日志流 */
  @Public()
  @SkipThrottle()
  @Post('logs')
  @HttpCode(204)
  async ingestLogs(@Body() body: WebLogRecord[]) {
    await this.forward(`${telemetryConfig.webLogStream}/_json`, body)
  }

  private async forward(path: string, body: unknown, headers: Record<string, string> = {}) {
    if (!telemetryConfig.enabled) {
      return
    }

    try {
      await fetch(`${telemetryConfig.endpoint}/api/${telemetryConfig.organization}/${path}`, {
        method: 'POST',
        headers: {
          'authorization': basicAuthHeader(telemetryConfig.user, telemetryConfig.password),
          'content-type': 'application/json',
          ...headers,
        },
        body: JSON.stringify(body),
      })
    }
    catch {
      // 遥测链路不可用时静默降级，避免影响前端请求
    }
  }
}
