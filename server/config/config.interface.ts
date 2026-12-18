import type { MikroOrmModuleOptions } from '@mikro-orm/nestjs'
import type { BullRootModuleOptions } from '@nestjs/bullmq'
import type { MailRetryOptions, SmtpTransportOptions } from '@nestjs/mail'
import type { StorageModuleOptions } from '@nestjs/storage'
import type { Duration } from '@nestjs/workflows'
import type { XltTokenModuleOptions } from '@xlt-token/nestjs'
import type { StringValue } from 'ms'
import type { ClsModuleFactoryOptions } from 'nestjs-cls'
import type { Params as LoggerModuleOptions } from 'nestjs-pino'
import type { AlovaModuleOptions } from '~nestjs-modules/alova'
import type { CacheModuleOptions } from '~nestjs-modules/cache'
import type { CaptchaModuleOptions } from '~nestjs-modules/captcha'
import type { ExcelModuleOptions } from '~nestjs-modules/excel'
import type { HashModuleOptions } from '~nestjs-modules/hash'
import type { RedisModuleOptions } from '~nestjs-modules/redis'

/**
 * 应用配置的类型定义集合。
 *
 * 这里只描述各配置块的结构，具体取值在 `configuration.ts` 的 `createConfiguration` 中结合 Nacos 配置生成。
 */
export interface ISharedConfig {
  appName: string
  redis: {
    host: string
    port: number
    db: number
    /** 生产环境 Redis 密码，未设置时不鉴权 */
    password?: string
    /** 建立连接超时（毫秒），避免 Redis 不可达时启动干等 */
    connectTimeout?: number
  }
}

export interface IAuthConfig {
  /** 登录密码加密用的 RSA 公钥（PEM），下发给前端加密明文密码 */
  publicKey: string
  /** 与公钥配对的 RSA 私钥（PEM），仅服务端持有用于解密 */
  privateKey: string
}

/**
 * 孤儿文件清理任务配置
 *
 * 「孤儿」包含两类：存储里存在但库里没有记录的对象，以及库里有记录但存储里已不存在的行。
 */
export interface IStorageCleanupConfig {
  /** 是否注册定时任务 */
  enabled: boolean
  /** 执行间隔，vercel/ms 格式，如 `1d`、`6h` */
  every: StringValue
  /** 保留天数：早于该时间的孤儿才会被处理，给晚到的业务引用留缓冲 */
  retentionDays: number
  /** 只统计不删除 */
  dryRun: boolean
}

/**
 * 全局接口限流配置
 */
export interface IRateLimitConfig {
  /** 单个窗口内允许的请求数 */
  limit: number
  /** 固定窗口时长（秒） */
  windowSeconds: number
}

/**
 * 日志自动清理配置
 *
 * 按保留天数清理登录日志与操作日志，避免日志表无限增长。
 */
export interface ILogRetentionConfig {
  /** 是否注册定时任务 */
  enabled: boolean
  /** 执行间隔，vercel/ms 格式，如 `1d`、`12h` */
  every: StringValue
  /** 保留天数：早于该时间的日志会被删除 */
  retentionDays: number
}

/**
 * 邮件服务配置
 *
 * 传输方式、发件人、站点地址与模板目录全部由 Nacos 提供。
 */
export interface IMailConfig {
  /** 传输方式：log 只打印到日志，smtp 真实发信 */
  transport: 'log' | 'smtp'
  /** 默认发件人，如 `Fullstack Template <no-reply@example.com>` */
  from: string
  /** 默认 Reply-To */
  replyTo?: string
  /** 站点地址，邮件内的链接以此拼接，避免 Host 头注入 */
  publicUrl: string
  /** 模板目录（绝对路径） */
  templateDir: string
  /** 内置重试；队列模式下关闭，由 BullMQ 统一重试 */
  retry: false | MailRetryOptions
  smtp?: SmtpTransportOptions
}

/**
 * 工作流编排配置
 *
 * 审批等长期流程由 `@nestjs/workflows` 的 worker 驱动；这里只放运行开关与轮询参数，
 * 存储、连接与迁移都由 `server/modules/workflow` 按用途决定。
 */
export interface IWorkflowConfig {
  /** 是否在本进程内运行 worker；API 与 worker 分角色部署时只在 worker 节点开启 */
  workerEnabled: boolean
  /** 单进程并发执行的实例数 */
  concurrency: number
  /** 轮询间隔，如 `1s` */
  pollInterval: Duration
}

/**
 * 全局配置总表，键名为 Nest 配置命名空间（与 `configuration.ts` 的返回值一一对应）
 */
export interface IConfig {
  'auth': IAuthConfig
  'alova': AlovaModuleOptions
  'bull': BullRootModuleOptions
  'cache': CacheModuleOptions
  'captcha': CaptchaModuleOptions
  'cls': ClsModuleFactoryOptions
  'excel': ExcelModuleOptions
  'hash': HashModuleOptions
  'logger': LoggerModuleOptions
  'mail': IMailConfig
  'mikro-orm': MikroOrmModuleOptions
  'redis': RedisModuleOptions
  'rate-limit': IRateLimitConfig
  'log-retention': ILogRetentionConfig
  'storage': StorageModuleOptions
  'storage-cleanup': IStorageCleanupConfig
  'workflow': IWorkflowConfig
  'xlt-token': XltTokenModuleOptions
}
