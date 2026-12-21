import { Enum } from 'enum-plus'

/**
 * 邮件类型，与 `MAIL_REGISTRY` 的键保持一致
 */
export const MailTypeEnum = Enum({
  RESET_PASSWORD: { label: '重置密码', value: 'resetPassword' },
  USER_CREATED: { label: '账号创建', value: 'userCreated' },
  VERIFY_EMAIL: { label: '账号激活', value: 'verifyEmail' },
  TEST: { label: '测试邮件', value: 'test' },
} as const)

export const MailTypeEnumValues = MailTypeEnum.values

export type IMailTypeEnum = typeof MailTypeEnum.valueType

/**
 * 邮件发送状态
 */
export const MailStatusEnum = Enum({
  QUEUED: { label: '排队中', value: 'queued' },
  SENDING: { label: '发送中', value: 'sending' },
  SENT: { label: '已发送', value: 'sent' },
  FAILED: { label: '发送失败', value: 'failed' },
} as const)

export const MailStatusEnumValues = MailStatusEnum.values

export type IMailStatusEnum = typeof MailStatusEnum.valueType
