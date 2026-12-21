/**
 * 运行时配置：定义 Nacos 配置中心托管的应用配置结构，并在启动阶段做必填校验。
 *
 * 这些结构属于业务配置，放在应用侧维护，Nacos 模块只负责读取原始 YAML。
 * 所有字段均由 Nacos 提供，代码中不再保留本地默认值。
 */

/** 运行时 Redis 配置 */
export interface IRuntimeRedisConfig {
  host: string
  port: number
  db: number
  /** 生产环境 Redis 密码，未设置时不鉴权 */
  password?: string
  /** 建立连接超时（毫秒），未设置时使用 ioredis 默认值 */
  connectTimeout?: number
}

interface IRuntimeMailBaseConfig {
  from: string
  replyTo?: string
  /** 站点地址，邮件内的链接以此拼接 */
  publicUrl: string
  /** 模板目录，相对路径以进程工作目录为基准 */
  templateDir: string
}

/** 日志传输：开发环境只打印邮件内容，不真实发信 */
export interface IRuntimeMailLogConfig extends IRuntimeMailBaseConfig {
  transport: 'log'
}

/** SMTP 传输：连接信息全部由配置中心托管 */
export interface IRuntimeMailSmtpConfig extends IRuntimeMailBaseConfig {
  transport: 'smtp'
  smtp: {
    host: string
    port: number
    secure: boolean
    user: string
    pass: string
  }
}

export type IRuntimeMailConfig = IRuntimeMailLogConfig | IRuntimeMailSmtpConfig

/** 运行时对象存储配置 */
export interface IRuntimeStorageS3Config {
  endpoint: string
  publicUrl: string
  bucket: string
  region: string
  accessKeyId: string
  secretAccessKey: string
}

/** 运行时 MySQL 配置 */
export interface IRuntimeMikroOrmConfig {
  host: string
  port: number
  user: string
  password?: string
  dbName: string
  debug: boolean
  /** 连接池上下限：工作流的轮询与事务会和业务查询共用这个池 */
  pool: {
    min: number
    max: number
  }
}

/** 运行时孤儿文件清理配置 */
export interface IRuntimeStorageCleanupConfig {
  enabled: boolean
  /** 执行间隔，vercel/ms 格式，如 `1d`、`6h` */
  every: string
  retentionDays: number
  dryRun: boolean
}

/** 全局限流配置 */
export interface IRuntimeRateLimitConfig {
  limit: number
  windowSeconds: number
}

/** 日志自动清理配置：按保留天数清理登录日志与操作日志 */
export interface IRuntimeLogRetentionConfig {
  enabled: boolean
  /** 执行间隔，vercel/ms 格式，如 `1d`、`12h` */
  every: string
  retentionDays: number
}

/** 配置中心托管的应用运行时配置 */
export interface IRuntimeConfig {
  'appName': string
  'redis': IRuntimeRedisConfig
  'mikro-orm': IRuntimeMikroOrmConfig
  'mail': IRuntimeMailConfig
  'storage': {
    s3: IRuntimeStorageS3Config
  }
  'storage-cleanup': IRuntimeStorageCleanupConfig
  'rate-limit': IRuntimeRateLimitConfig
  'log-retention': IRuntimeLogRetentionConfig
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== ''
}

/** 必填项校验：配置中心漏配时启动直接失败，避免带着空配置运行 */
export function assertRuntimeConfig(raw: Record<string, unknown>): IRuntimeConfig {
  const value = raw as Partial<IRuntimeConfig>
  const missing: string[] = []
  const redis = value.redis
  const db = value['mikro-orm']
  const mail = value.mail
  const s3 = value.storage?.s3
  const cleanup = value['storage-cleanup']
  const rateLimit = value['rate-limit']
  const logRetention = value['log-retention']

  if (!isNonEmptyString(value.appName)) {
    missing.push('appName')
  }

  if (!isNonEmptyString(redis?.host)) {
    missing.push('redis.host')
  }
  if (!Number.isInteger(redis?.port)) {
    missing.push('redis.port')
  }
  if (!Number.isInteger(redis?.db)) {
    missing.push('redis.db')
  }

  for (const key of ['host', 'user', 'dbName'] as const) {
    if (!isNonEmptyString(db?.[key])) {
      missing.push(`mikro-orm.${key}`)
    }
  }
  if (!Number.isInteger(db?.port)) {
    missing.push('mikro-orm.port')
  }
  if (typeof db?.debug !== 'boolean') {
    missing.push('mikro-orm.debug')
  }
  if (!Number.isInteger(db?.pool?.min) || (db?.pool?.min ?? -1) < 0) {
    missing.push('mikro-orm.pool.min')
  }
  if (!Number.isInteger(db?.pool?.max) || (db?.pool?.max ?? 0) <= 0) {
    missing.push('mikro-orm.pool.max')
  }
  else if (Number.isInteger(db?.pool?.min) && (db?.pool?.max ?? 0) < (db?.pool?.min ?? 0)) {
    missing.push('mikro-orm.pool.max（不能小于 min）')
  }

  for (const key of [
    'endpoint',
    'publicUrl',
    'bucket',
    'region',
    'accessKeyId',
    'secretAccessKey',
  ] as const) {
    if (!isNonEmptyString(s3?.[key])) {
      missing.push(`storage.s3.${key}`)
    }
  }

  if (!isNonEmptyString(mail?.from)) {
    missing.push('mail.from')
  }
  if (!isNonEmptyString(mail?.publicUrl)) {
    missing.push('mail.publicUrl')
  }
  if (!isNonEmptyString(mail?.templateDir)) {
    missing.push('mail.templateDir')
  }
  if (mail?.transport !== 'log' && mail?.transport !== 'smtp') {
    missing.push('mail.transport')
  }
  else if (mail.transport === 'smtp') {
    for (const key of ['host', 'user', 'pass'] as const) {
      if (!isNonEmptyString(mail.smtp?.[key])) {
        missing.push(`mail.smtp.${key}`)
      }
    }
    if (!Number.isInteger(mail.smtp?.port)) {
      missing.push('mail.smtp.port')
    }
    if (typeof mail.smtp?.secure !== 'boolean') {
      missing.push('mail.smtp.secure')
    }
  }

  if (typeof cleanup?.enabled !== 'boolean') {
    missing.push('storage-cleanup.enabled')
  }
  if (!isNonEmptyString(cleanup?.every)) {
    missing.push('storage-cleanup.every')
  }
  if (!Number.isInteger(cleanup?.retentionDays)) {
    missing.push('storage-cleanup.retentionDays')
  }
  if (typeof cleanup?.dryRun !== 'boolean') {
    missing.push('storage-cleanup.dryRun')
  }

  if (!Number.isInteger(rateLimit?.limit) || (rateLimit?.limit ?? 0) <= 0) {
    missing.push('rate-limit.limit')
  }
  if (!Number.isInteger(rateLimit?.windowSeconds) || (rateLimit?.windowSeconds ?? 0) <= 0) {
    missing.push('rate-limit.windowSeconds')
  }

  if (typeof logRetention?.enabled !== 'boolean') {
    missing.push('log-retention.enabled')
  }
  if (!isNonEmptyString(logRetention?.every)) {
    missing.push('log-retention.every')
  }
  if (
    !Number.isInteger(logRetention?.retentionDays)
    || (logRetention?.retentionDays ?? 0) <= 0
  ) {
    missing.push('log-retention.retentionDays')
  }

  if (missing.length > 0) {
    throw new Error(`运行时配置缺少必填项：${missing.join(', ')}`)
  }

  return value as IRuntimeConfig
}
