import type { RegisterQueueOptions } from '@nestjs/bullmq'
import { Enum } from 'enum-plus'

/**
 * 队列名称与默认任务选项：统一在此声明，供消费者与投递方共享
 */
export const QueueNameEnum = Enum({
  /** 定时任务 */
  JOB: 'job',
  /** 登录日志 */
  LOGIN_LOG: 'login_log',
  /** 邮件发送 */
  MAIL: 'mail',
  /** 操作日志 */
  OPER_LOG: 'oper_log',
  /** 日志自动清理 */
  LOG_RETENTION: 'log_retention',
  /** 存储孤儿文件清理 */
  STORAGE_ORPHAN: 'storage_orphan',
} as const)

/** 队列注册配置：邮件队列重试次数与失败保留时间更长 */
export const QueueForRegister: RegisterQueueOptions[] = QueueNameEnum.toList().map(item => ({
  name: item.value,
  defaultJobOptions: item.value === QueueNameEnum.MAIL
    ? {
        // 邮件走外部 SMTP，失败后多给几次退避重试
        attempts: 5,
        backoff: {
          type: 'exponential',
          delay: 5000,
        },
        removeOnComplete: {
          age: 2 * 24 * 60 * 60,
          count: 1000,
        },
        removeOnFail: {
          age: 7 * 24 * 60 * 60,
          count: 1000,
        },
      }
    : {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 1000,
        },
        removeOnComplete: {
          // KeepJobs.age 单位为秒
          age: 2 * 24 * 60 * 60,
          count: 100,
        },
        removeOnFail: {
          age: 5 * 24 * 60 * 60,
          count: 100,
        },
      },
}))
