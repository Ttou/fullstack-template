import type { MailType } from './mails'

/**
 * 邮件队列任务
 */
export interface MailQueueData {
  /** 对应邮件日志记录的主键 */
  logId: string
  /** 邮件类型，决定使用哪个模板 */
  mailType: MailType
  to: string | string[]
  cc?: string[]
  bcc?: string[]
  /** 模板渲染语言，不传使用默认语言 */
  locale?: string
  /** 模板渲染数据 */
  data: unknown
}

/**
 * 业务入队参数
 */
export interface EnqueueMailInput extends Omit<MailQueueData, 'logId'> {
  bizType?: string
  bizId?: string
}

/**
 * 预览用的示例数据
 *
 * 仅用于开发环境模板走查，不含真实令牌。
 */
export const MAIL_SAMPLE_DATA: Record<MailType, unknown> = {
  resetPassword: {
    userName: '张三',
    resetUrl: 'https://example.com/reset-password?token=preview-token',
    expiresMinutes: 15,
  },
  userCreated: {
    userName: '张三',
    loginUrl: 'https://example.com/login',
  },
  verifyEmail: {
    userName: '张三',
    verifyUrl: 'https://example.com/activate?token=preview-token',
    expiresHours: 24,
  },
  test: {
    sentAt: new Date().toLocaleString('zh-CN'),
  },
}
