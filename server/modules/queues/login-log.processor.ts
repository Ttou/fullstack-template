import type { Job } from 'bullmq'
import { EntityManager } from '@mikro-orm/mysql'
import { Processor, WorkerHost } from '@nestjs/bullmq'
import { HttpStatus, Logger } from '@nestjs/common'
import { SysLoginLogEntity } from '~db/entities'
import { QueueNameEnum } from './queues.constant'

/** 登录日志队列任务数据 */
export interface LoginLogQueueData {
  /** 客户端 IP，消费时据此解析归属地 */
  ip: string
  /** 登录账号 */
  userName: string
  /** 客户端 UA */
  userAgent: string
  /** 登录成功后签发的访问令牌，失败时不记录 */
  token?: string
  /** 登录请求开始时间 */
  operateTime: Date
  /** 登录耗时（毫秒） */
  costTime: number
  /** HTTP 状态码，用于区分成功/失败 */
  status: HttpStatus
  /** 失败原因 */
  errorMsg?: string
}

/**
 * 登录日志消费者：落库，失败交由 BullMQ 重试
 */
@Processor(QueueNameEnum.LOGIN_LOG)
export class LoginLogProcessor extends WorkerHost {
  private readonly logger = new Logger(LoginLogProcessor.name)

  constructor(
    private readonly em: EntityManager,
  ) {
    super()
  }

  async process(job: Job<LoginLogQueueData>) {
    // BullMQ 以 JSON 序列化任务数据，Date 到消费端已是 ISO 字符串，插入前需还原
    const { ip, operateTime, ...rest } = job.data
    // 注入的是全局 EM，worker 常驻需按 job fork，避免身份映射无限增长
    const em = this.em.fork()

    try {
      const loginLog = em.create(SysLoginLogEntity, {
        ...rest,
        ip,
        // 待接入第三方 IP 归属地服务后替换
        location: '内网IP',
        operateTime: new Date(operateTime),
      })

      await em.persist(loginLog).flush()
    }
    catch (error) {
      // 交给 BullMQ 重试，最终失败的任务留在 failed 集合便于排查
      this.logger.error(error)
      throw error
    }
  }
}
