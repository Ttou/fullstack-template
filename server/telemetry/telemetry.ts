import type { OnApplicationShutdown } from '@nestjs/common'
import { env } from 'node:process'
import { Injectable } from '@nestjs/common'
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks'
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http'
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http'
import { resourceFromAttributes } from '@opentelemetry/resources'
import { PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics'
import { NodeSDK } from '@opentelemetry/sdk-node'
import { BatchSpanProcessor, ParentBasedSampler, TraceIdRatioBasedSampler } from '@opentelemetry/sdk-trace'
import {
  ATTR_DEPLOYMENT_ENVIRONMENT_NAME,
  ATTR_SERVICE_NAME,
  ATTR_SERVICE_VERSION,
} from '@opentelemetry/semantic-conventions'
import { APP_ENV } from '~server/constants'
import { basicAuthHeader, telemetryConfig } from './telemetry.config'

/**
 * OpenTelemetry SDK 启动器。
 *
 * 按 nestjs-otel 文档的方式，用 `NodeSDK` 统一注册 Tracer/Meter/ContextManager，
 * 在 `NestFactory.create` 之前调用 `startTelemetry()`，让启动期日志与首个请求
 * 就能拿到可用的 trace 上下文；`nestjs-otel` 的模块与主机指标消费这些全局 provider。
 */

/** 防止 dev 下模块热重载重复启动 SDK */
const SDK_STATE = Symbol.for('fullstack-template.telemetry.sdk')

interface TelemetryState {
  sdk?: NodeSDK
}

const globalStore = globalThis as { [SDK_STATE]?: TelemetryState }
const state: TelemetryState = globalStore[SDK_STATE] ?? {}

function createNodeSdk(): NodeSDK {
  const resource = resourceFromAttributes({
    [ATTR_SERVICE_NAME]: telemetryConfig.serviceName,
    [ATTR_SERVICE_VERSION]: env.npm_package_version ?? '0.0.0',
    [ATTR_DEPLOYMENT_ENVIRONMENT_NAME]: APP_ENV,
  })

  const authHeader = basicAuthHeader(telemetryConfig.user, telemetryConfig.password)

  return new NodeSDK({
    resource,
    contextManager: new AsyncLocalStorageContextManager(),
    sampler: new ParentBasedSampler({
      root: new TraceIdRatioBasedSampler(telemetryConfig.sampleRatio),
    }),
    spanProcessors: [
      new BatchSpanProcessor({
        exporter: new OTLPTraceExporter({
          url: `${telemetryConfig.endpoint}/api/${telemetryConfig.organization}/v1/traces`,
          headers: {
            'authorization': authHeader,
            'stream-name': telemetryConfig.traceStream,
          },
        }),
        scheduledDelayMillis: 2000,
      }),
    ],
    metricReaders: [
      new PeriodicExportingMetricReader({
        exporter: new OTLPMetricExporter({
          url: `${telemetryConfig.endpoint}/api/${telemetryConfig.organization}/v1/metrics`,
          headers: {
            'authorization': authHeader,
            'stream-name': telemetryConfig.metricStream,
          },
        }),
        exportIntervalMillis: 15000,
      }),
    ],
  })
}

/** 启动 SDK；未启用遥测时不做任何事，重复调用不会重复注册 */
export function startTelemetry(): void {
  if (!telemetryConfig.enabled || state.sdk) {
    return
  }

  const sdk = createNodeSdk()
  sdk.start()
  state.sdk = sdk
  globalStore[SDK_STATE] = state
}

/** 优雅关闭遥测：flush 未导出的 span/指标 */
export async function shutdownTelemetry(): Promise<void> {
  const { sdk } = state
  state.sdk = undefined
  globalStore[SDK_STATE] = state

  await sdk?.shutdown()
}

/** 随 Nest 关闭钩子 flush 遥测数据，需 `app.enableShutdownHooks()` 生效 */
@Injectable()
export class TelemetryShutdown implements OnApplicationShutdown {
  async onApplicationShutdown(): Promise<void> {
    await shutdownTelemetry()
  }
}
