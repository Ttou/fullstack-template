import type { Type } from '@nestjs/common'
import type { Mailable } from '@nestjs/mail'
import type { IMailTypeEnum } from '~shared/enums'
import { ResetPasswordMail } from './reset-password.mail'
import { TestMail } from './test.mail'
import { UserCreatedMail } from './user-created.mail'
import { VerifyEmailMail } from './verify-email.mail'

/**
 * 邮件类型到邮件类、模板的映射
 *
 * `satisfies` 保证枚举值与注册项一一对应，新增类型时漏注册会直接编译失败。
 */
export const MAIL_REGISTRY = {
  resetPassword: {
    mail: ResetPasswordMail,
    template: 'reset-password',
  },
  userCreated: {
    mail: UserCreatedMail,
    template: 'user-created',
  },
  verifyEmail: {
    mail: VerifyEmailMail,
    template: 'verify-email',
  },
  test: {
    mail: TestMail,
    template: 'test',
  },
} satisfies Record<IMailTypeEnum, {
  mail: Type<Mailable<any>>
  template: string
}>

export type MailType = keyof typeof MAIL_REGISTRY

export * from './reset-password.mail'
export * from './test.mail'
export * from './user-created.mail'
export * from './verify-email.mail'
