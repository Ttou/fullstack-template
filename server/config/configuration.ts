import type { S3DiskOptions } from '@nestjs/storage'
import type { StringValue } from 'ms'
import type { IncomingHttpHeaders, IncomingMessage, ServerResponse } from 'node:http'
import type { IAuthConfig, IConfig, ISharedConfig } from './config.interface'
import type { IRuntimeConfig, IRuntimeMailConfig, IRuntimeStorageS3Config } from './runtime-config'
import { generateKeyPairSync } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { env, stdout } from 'node:process'
import { MySqlDriver } from '@mikro-orm/mysql'
import { S3Disk } from '@nestjs/storage'
import { trace } from '@opentelemetry/api'
import { createJwtStrategyConfig, JwtStrategy } from '@xlt-token/jwt'
import pino from 'pino'
import pinoPretty from 'pino-pretty'
import { match } from 'ts-pattern'
import * as entities from '~db/entities'
import { genSalt } from '~nestjs-modules/hash'
import { APP_ENV, AppEnvEnum } from '~server/constants'
import { CustomOrmLogger } from '~server/customs'
import { createOpenObserveLogStream } from '~server/telemetry/openobserve-log.stream'
import { getRequestTraceContext } from '~server/telemetry/request-trace-context'
import { telemetryConfig } from '~server/telemetry/telemetry.config'

/**
 * 把 Nacos 运行时配置转换为各模块所需的完整配置。
 *
 * 所有环境相关的取值都来自 Nacos，本地不做任何兜底；缺失项由 `assertRuntimeConfig` 在启动阶段拦截。
 */

/**
 * 各环境共用配置
 *
 * `appName` 与 `redis` 在 Nacos 配置加载后写入，业务代码在请求阶段读取。
 * 使用可变对象而不是重新赋值，保证已经 import 的调用方在配置加载后读到最新值。
 */
export const sharedConfig = {} as ISharedConfig

/**
 * 未配置路径时的默认密钥目录（相对进程工作目录）。
 * 密钥由 pnpm gen:secrets 生成到 resource/secrets/；dev 直接读源码目录，
 * prod 读构建产物下的 secrets/（build:server 时已把 resource/secrets/ 整个目录复制到 dist-ssr/secrets/）。
 */
const defaultKeyDir = APP_ENV === AppEnvEnum.DEV
  ? 'resource/secrets'
  : 'secrets'
const DEFAULT_AUTH_PUBLIC_KEY_PATH = join(defaultKeyDir, 'auth-rsa-public.pem')
const DEFAULT_AUTH_PRIVATE_KEY_PATH = join(defaultKeyDir, 'auth-rsa-private.pem')

/** 从 PEM 文件读取密钥，相对路径以进程工作目录为基准 */
function readAuthKeyFile(envName: string, filePath: string): string {
  const absPath = resolve(filePath)
  try {
    return readFileSync(absPath, 'utf8')
  }
  catch (err) {
    throw new Error(`读取 ${envName} 指向的密钥文件失败：${absPath}`, { cause: err })
  }
}

/** JWT 签名密钥文件（由 pnpm gen:secrets 生成到 resource/secrets/） */
const JWT_KEYS_PATH = join(defaultKeyDir, 'jwt-keys.json')
type JwtKeys = Parameters<typeof createJwtStrategyConfig>[0]['keys']

/** 从 JSON 文件读取 JWT keys，相对路径以进程工作目录为基准 */
function readJwtKeys(): JwtKeys {
  const absPath = resolve(JWT_KEYS_PATH)
  try {
    return JSON.parse(readFileSync(absPath, 'utf8')) as JwtKeys
  }
  catch (err) {
    throw new Error(`读取 JWT 密钥文件失败：${absPath}，请执行 pnpm gen:secrets`, { cause: err })
  }
}

/**
 * 登录密码加密密钥对。
 * AUTH_RSA_PUBLIC_KEY / AUTH_RSA_PRIVATE_KEY 为 PEM 文件路径（不再是密钥内容），
 * 未配置时回退到 resource/secrets/（prod 为构建产物下的 secrets/）中的默认文件；都取不到时 dev 临时生成、prod 直接失败。
 * 前端每次登录都会重新拉取公钥，因此 dev 的临时密钥不影响登录。
 */
function createAuthKeys(): IAuthConfig {
  const publicKeyPath = env.AUTH_RSA_PUBLIC_KEY || DEFAULT_AUTH_PUBLIC_KEY_PATH
  const privateKeyPath = env.AUTH_RSA_PRIVATE_KEY || DEFAULT_AUTH_PRIVATE_KEY_PATH

  // 防止沿用旧配置把 PEM 内容直接塞进环境变量：那样会被当成路径，且私钥可能出现在报错中
  if ([publicKeyPath, privateKeyPath].some(value => value.includes('-----BEGIN'))) {
    throw new Error('AUTH_RSA_PUBLIC_KEY / AUTH_RSA_PRIVATE_KEY 现为 PEM 文件路径，不再接受密钥内容；请执行 pnpm gen:secrets 生成密钥文件')
  }

  if (existsSync(resolve(publicKeyPath)) && existsSync(resolve(privateKeyPath))) {
    return {
      publicKey: readAuthKeyFile('AUTH_RSA_PUBLIC_KEY', publicKeyPath),
      privateKey: readAuthKeyFile('AUTH_RSA_PRIVATE_KEY', privateKeyPath),
    }
  }

  // 生产环境缺文件时直接失败，避免多实例各自生成密钥导致登录随机解密失败
  if (APP_ENV === AppEnvEnum.PROD) {
    throw new Error(
      '缺少登录 RSA 密钥文件，请配置 AUTH_RSA_PUBLIC_KEY / AUTH_RSA_PRIVATE_KEY 为 PEM 文件路径，或执行 pnpm gen:secrets 后重新 build:server：\n'
      + `  publicKey:  ${resolve(publicKeyPath)}\n`
      + `  privateKey: ${resolve(privateKeyPath)}`,
    )
  }

  const pair = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  })

  return {
    publicKey: pair.publicKey,
    privateKey: pair.privateKey,
  }
}

/**
 * S3 磁盘配置（RustFS 等 S3 兼容存储）。上传处按 HTTP server 实例建立的注册表在
 * dev 下无法命中，因此直接复用该实例，配置全部取自 Nacos。
 */
function createS3DiskOptions(raw: IRuntimeStorageS3Config): S3DiskOptions {
  return {
    bucket: raw.bucket,
    region: raw.region,
    endpoint: raw.endpoint,
    // 公开读地址，只有 public/ 前缀的对象匿名可读；生产应指向 CDN 或反向代理
    publicUrl: raw.publicUrl,
    // RustFS/MinIO 等自建服务需要 path-style 访问
    forcePathStyle: true,
    credentials: {
      accessKeyId: raw.accessKeyId,
      secretAccessKey: raw.secretAccessKey,
    },
  }
}

/** 基于 Nacos 配置的磁盘实例，供直接上传场景复用；在配置加载阶段赋值 */
// eslint-disable-next-line import/no-mutable-exports
export let s3DiskOptions!: S3DiskOptions
// eslint-disable-next-line import/no-mutable-exports
export let s3Disk!: S3Disk

/**
 * 把 Nacos 配置同步到模块级的共享状态。
 *
 * 在 `createConfiguration` 中调用（Nacos 配置已加载完成）；
 * 导出的是 `let` 绑定，调用方在配置加载后能读到新的取值。
 */
export function refreshRuntimeState(runtime: IRuntimeConfig): void {
  sharedConfig.appName = runtime.appName
  sharedConfig.redis = { ...runtime.redis }

  s3DiskOptions = createS3DiskOptions(runtime.storage.s3)
  s3Disk = new S3Disk(s3DiskOptions)
}

/** 孤儿文件清理任务配置 */
function createStorageCleanupConfig(raw: IRuntimeConfig['storage-cleanup']): IConfig['storage-cleanup'] {
  return {
    enabled: raw.enabled,
    every: raw.every as StringValue,
    retentionDays: raw.retentionDays,
    dryRun: raw.dryRun,
  }
}

/** 全局限流配置 */
function createRateLimitConfig(raw: IRuntimeConfig['rate-limit']): IConfig['rate-limit'] {
  return {
    limit: raw.limit,
    windowSeconds: raw.windowSeconds,
  }
}

/** 日志自动清理配置 */
function createLogRetentionConfig(raw: IRuntimeConfig['log-retention']): IConfig['log-retention'] {
  return {
    enabled: raw.enabled,
    every: raw.every as StringValue,
    retentionDays: raw.retentionDays,
  }
}

/** 工作流编排配置：开关、并发与轮询间隔在 worker 启动时消费 */
function createWorkflowConfig(raw: IRuntimeConfig['workflow']): IConfig['workflow'] {
  return {
    workerEnabled: raw.workerEnabled,
    concurrency: raw.concurrency,
    pollInterval: raw.pollInterval as IConfig['workflow']['pollInterval'],
  }
}

/**
 * 支持热更新的配置块。
 *
 * 这些配置由业务代码按次读取（每次执行时取最新值），因此可以在 Nacos 变更后直接替换；
 * 数据库、Redis、存储、邮件、限流等配置在模块初始化时消费，变更后需重启生效。
 */
export const HOT_RELOADABLE_CONFIG_KEYS = ['log-retention', 'storage-cleanup'] as const

export type HotReloadableConfigKey = typeof HOT_RELOADABLE_CONFIG_KEYS[number]

/** 把可热更配置写入现有 CONFIG 对象（保留引用），按次读取的调用方立即生效 */
export function applyHotReloadableConfig(target: IConfig, runtime: IRuntimeConfig): void {
  target['log-retention'] = createLogRetentionConfig(runtime['log-retention'])
  target['storage-cleanup'] = createStorageCleanupConfig(runtime['storage-cleanup'])
}

/**
 * 邮件服务配置
 *
 * 连接信息与站点地址全部由 Nacos 托管，代码不提供默认发件人或传输方式。
 */
function createMailConfig(raw: IRuntimeMailConfig): IConfig['mail'] {
  return {
    transport: raw.transport,
    from: raw.from,
    replyTo: raw.replyTo,
    publicUrl: raw.publicUrl,
    templateDir: raw.templateDir,
    retry: false,
    smtp: raw.transport === 'smtp'
      ? {
          host: raw.smtp.host,
          port: raw.smtp.port,
          secure: raw.smtp.secure,
          auth: {
            user: raw.smtp.user,
            pass: raw.smtp.pass,
          },
        }
      : undefined,
  }
}

/**
 * 把当前 OTel span 上下文注入每条日志，便于在 OpenObserve 中按 trace_id 关联链路。
 * 无活跃 span 时返回空对象，不改变原日志结构。
 */
function traceContextMixin(): Record<string, string> {
  const span = trace.getActiveSpan()
  if (!span) {
    return {}
  }
  const { traceId, spanId } = span.spanContext()
  return {
    trace_id: traceId,
    span_id: spanId,
  }
}

/** 访问日志在 span 结束后才写，mixin 取不到活动 span，改读拦截器提前挂到请求上的上下文 */
function requestTraceProps(req: unknown): Record<string, string> {
  const ctx = getRequestTraceContext(req)
  return ctx
    ? { trace_id: ctx.traceId, span_id: ctx.spanId }
    : {}
}

/** 访问日志保留的请求头白名单，其余头（sec-ch-ua、accept-encoding 等）没有排障价值 */
const ACCESS_LOG_HEADERS = ['user-agent', 'content-type', 'referer'] as const

function pickAccessLogHeaders(headers: IncomingHttpHeaders): Record<string, string | string[]> {
  return Object.fromEntries(
    ACCESS_LOG_HEADERS.flatMap(name => headers[name] === undefined
      ? []
      : [
          [name, headers[name]],
        ]),
  )
}

/** 访问日志只保留排障必需字段，避免整包请求头与路由内部参数入库 */
function accessLogSerializers() {
  return {
    req(req: IncomingMessage) {
      return {
        method: req.method,
        url: req.url,
        headers: pickAccessLogHeaders(req.headers),
      }
    },
    res(res: ServerResponse) {
      return { statusCode: res.statusCode }
    },
  }
}

/** 日志脱敏：凭证与常见密码/令牌字段统一替换 */
const LOG_REDACT_OPTIONS = {
  paths: [
    'password',
    '*.password',
    'token',
    '*.token',
    'accessToken',
    '*.accessToken',
    'refreshToken',
    '*.refreshToken',
  ],
  censor: '[REDACTED]',
}

/**
 * dev 与 prod 共用的 pino-http 配置：字段名、级别、时间戳与访问日志内容保持一致，
 * 仅输出目标（pretty / stdout）按环境区分。
 */
function sharedPinoHttpOptions() {
  return {
    messageKey: 'msg',
    // 默认 info：ORM 查询等调试日志只在 LOG_LEVEL=debug 时输出
    level: env.LOG_LEVEL ?? 'info',
    // pino-http 没有关闭请求 id 的开关，返回空串避免默认生成自增 id
    genReqId: () => '',
    timestamp: pino.stdTimeFunctions.epochTime,
    formatters: {
      level: (label: string) => ({ level: label }),
    },
    serializers: accessLogSerializers(),
    redact: LOG_REDACT_OPTIONS,
    mixin: traceContextMixin,
    customProps: requestTraceProps,
    customSuccessMessage() {
      return 'request completed'
    },
    customErrorMessage() {
      return 'request errored'
    },
  }
}

/** 不写访问日志的路径：前端遥测上报 */
const LOGGER_EXCLUDE = [
  '/api/telemetry/*splat',
]

/** 开发环境控制台输出，保留原有的请求耗时/上下文着色 */
function createPrettyStream() {
  return pinoPretty({
    hideObject: true,
    translateTime: 'SYS:yyyy-mm-dd HH:MM:ss.l',
    messageFormat(log, messageKey, _levelLabel, { colors }) {
      /**
       * 响应时间
       * @description 请求会记录响应时间
       */
      const responseTime = log.responseTime !== undefined
        ? colors.yellow(`[${log.responseTime}ms]`)
        : undefined
      // NativeLogger 把异常序列化到 log.error，pino-http 请求错误挂在 log.err
      const errorObj = (log.error as { stack?: string } | undefined)
        ?? (log.err as { stack?: string } | undefined)
      // 仅 NativeLogger 的异常打印堆栈；pino-http customErrorMessage 不打印堆栈
      const errorStack = (log.error as { stack?: string } | undefined)?.stack

      // 访问日志的 msg 统一为固定短语（便于 OO 聚合），控制台用结构化字段还原请求行
      const request = log.req as { method?: string, url?: string } | undefined
      const response = log.res as { statusCode?: number } | undefined
      const httpSummary = responseTime && request?.method
        ? `${request.method} - ${request.url} - ${response?.statusCode}`
        : undefined

      const message = [
        responseTime
          ? colors.gray(`[HttpLogging]`)
          : undefined,
        log.context
          ? colors.gray(`[${log.context}]`)
          : undefined,
        log.namespace
          ? colors.gray(`[${log.namespace}]`)
          : undefined, // ORM 日志命名空间
        httpSummary ?? log[messageKey],
        responseTime,
      ]
        .filter(Boolean)
        .join(' ')

      // 错误日志（含 pino-http customErrorMessage）的消息与堆栈使用 ERROR 级别颜色（红色）
      if (errorObj) {
        if (errorStack) {
          return `${colors.red(message)}\n${colors.red(errorStack)}`
        }
        return colors.red(message)
      }
      return message
    },
  })
}

/**
 * 按目标组合日志输出：控制台始终保留；启用遥测时追加 OpenObserve JSON 流。
 * 两个目标都接收原始 JSON，pretty 只影响控制台可读性。
 */
function createLogStream(pretty: boolean) {
  const streams: pino.StreamEntry[] = [
    {
      level: 'trace',
      stream: pretty
        ? createPrettyStream()
        : stdout,
    },
  ]

  if (telemetryConfig.enabled) {
    streams.push({
      level: 'trace',
      stream: createOpenObserveLogStream(),
    })
  }

  return pino.multistream(streams)
}

/**
 * 把 Nacos 运行时配置转换为各模块所需的完整配置。
 *
 * 由 `ConfigModule` 在启动阶段调用（Nacos 配置已加载完成），
 * 同时把 `appName` / `redis` / `s3Disk` 等共享状态同步给模块级调用方。
 */
export function createConfiguration(runtime: IRuntimeConfig): IConfig {
  refreshRuntimeState(runtime)
  const { appName, redis } = sharedConfig

  return {
    'auth': createAuthKeys(),
    'cls': match(APP_ENV)
      .returnType<IConfig['cls']>()
      .with(AppEnvEnum.DEV, () => ({
        middleware: {
          mount: true,
          saveReq: true,
          saveRes: true,
        },
      }))
      .with(AppEnvEnum.PROD, () => ({}) as IConfig['cls'])
      .run(),
    'logger': match(APP_ENV)
      .returnType<IConfig['logger']>()
      .with(AppEnvEnum.DEV, () => ({
        pinoHttp: {
          ...sharedPinoHttpOptions(),
          stream: createLogStream(true),
        },
        exclude: LOGGER_EXCLUDE,
        nativeLogger: {
          // 让对象形式的附加参数展开到日志根字段，例如 ORM 日志的 namespace
          flattenParams: true,
        },
      }))
      .with(AppEnvEnum.PROD, () => ({
        pinoHttp: {
          ...sharedPinoHttpOptions(),
          stream: createLogStream(false),
        },
        exclude: LOGGER_EXCLUDE,
        nativeLogger: {
          flattenParams: true,
        },
      }))
      .run(),
    'redis': match(APP_ENV)
      .returnType<IConfig['redis']>()
      .with(AppEnvEnum.DEV, () => ({
        ...redis,
      }))
      .with(AppEnvEnum.PROD, () => ({
        ...redis,
      }))
      .run(),
    'rate-limit': createRateLimitConfig(runtime['rate-limit']),
    'log-retention': createLogRetentionConfig(runtime['log-retention']),
    'mail': createMailConfig(runtime.mail),
    'mikro-orm': {
      driver: MySqlDriver,
      host: runtime['mikro-orm'].host,
      port: runtime['mikro-orm'].port,
      user: runtime['mikro-orm'].user,
      password: runtime['mikro-orm'].password,
      dbName: runtime['mikro-orm'].dbName,
      debug: runtime['mikro-orm'].debug,
      // 工作流的轮询与事务也会占用这个池，上限按 Nacos 配置留足
      pool: {
        min: runtime['mikro-orm'].pool.min,
        max: runtime['mikro-orm'].pool.max,
      },
      entities: Object.values(entities),
      loggerFactory: options => new CustomOrmLogger(options),
    },
    'storage': {
      default: 's3',
      disks: {
        s3: s3Disk,
      },
    },
    'storage-cleanup': createStorageCleanupConfig(runtime['storage-cleanup']),
    'workflow': createWorkflowConfig(runtime.workflow),
    'alova': match(APP_ENV)
      .returnType<IConfig['alova']>()
      .with(AppEnvEnum.DEV, () => ({}))
      .with(AppEnvEnum.PROD, () => ({}))
      .run(),
    'xlt-token': match(APP_ENV)
      .returnType<IConfig['xlt-token']>()
      .with(AppEnvEnum.DEV, () => ({
        config: {
          timeout: '7d',
          lifecycle: {
            expiration: {
              mode: 'fixed',
              ttl: '7d',
            },
            refresh: {
              enabled: true,
              ttl: '30d',
              rotate: false,
              // 多标签页同时续期时不做回放熔断，避免误伤整条令牌家族
              replayDetection: 'off',
            },
          },
        },
        strategy: {
          useValue: new JwtStrategy(
            createJwtStrategyConfig({
              activeKid: '2026-08',
              keys: readJwtKeys(),
              issuer: 'xlt-token',
            }),
          ),
        },
      }))
      .with(AppEnvEnum.PROD, () => ({
        config: {
          timeout: '7d',
          lifecycle: {
            expiration: {
              mode: 'fixed',
              ttl: '7d',
            },
            refresh: {
              enabled: true,
              ttl: '30d',
              rotate: false,
              replayDetection: 'off',
            },
          },
        },
        strategy: {
          useValue: new JwtStrategy(
            createJwtStrategyConfig({
              activeKid: '2026-08',
              keys: readJwtKeys(),
              issuer: 'xlt-token',
            }),
          ),
        },
      }))
      .run(),
    'cache': match(APP_ENV)
      .returnType<IConfig['cache']>()
      .with(AppEnvEnum.DEV, () => ({
        keyPrefix: [appName, 'cache'].join(':'),
        expire: '15m',
      }))
      .with(AppEnvEnum.PROD, () => ({
        keyPrefix: [appName, 'cache'].join(':'),
        expire: '15m',
      }))
      .run(),
    'captcha': match(APP_ENV)
      .returnType<IConfig['captcha']>()
      .with(AppEnvEnum.DEV, () => ({
        keyPrefix: [appName, 'captcha'].join(':'),
        expire: '3m',
      }))
      .with(AppEnvEnum.PROD, () => ({
        keyPrefix: [appName, 'captcha'].join(':'),
        expire: '3m',
      }))
      .run(),
    'excel': match(APP_ENV)
      .returnType<IConfig['excel']>()
      .with(AppEnvEnum.DEV, () => ({}))
      .with(AppEnvEnum.PROD, () => ({}))
      .run(),
    'hash': match(APP_ENV)
      .returnType<IConfig['hash']>()
      .with(AppEnvEnum.DEV, () => ({
        bcrypt: {
          salt: genSalt(),
          costFactor: 10,
        },
      }))
      .with(AppEnvEnum.PROD, () => ({}))
      .run(),
    'bull': match(APP_ENV)
      .returnType<IConfig['bull']>()
      .with(AppEnvEnum.DEV, () => ({
        prefix: [appName, 'bull'].join(':'),
        connection: {
          ...redis,
        },
      }))
      .with(AppEnvEnum.PROD, () => ({
        prefix: [appName, 'bull'].join(':'),
        connection: {
          ...redis,
        },
      }))
      .run(),
  }
}
