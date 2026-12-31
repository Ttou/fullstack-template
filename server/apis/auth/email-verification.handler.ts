import type { EmailVerificationLink } from '@nestjs/authentication'
import { EntityManager } from '@mikro-orm/mysql'
import { AuthenticationRegistry, EmailVerificationHandler } from '@nestjs/authentication'
import { Injectable } from '@nestjs/common'
import { SysUserEntity } from '~db/entities'
import { MailService } from '~server/modules/mail'
import { YesOrNoEnum } from '~shared/enums'
import { EMAIL_VERIFY_EXPIRES_HOURS } from './auth.constant'

/**
 * 邮箱激活处理器：发送激活邮件，并在激活链接被消费后更新用户邮箱验证状态
 */
@Injectable()
export class AppEmailVerificationHandler extends EmailVerificationHandler {
  constructor(
    private readonly em: EntityManager,
    private readonly mailService: MailService,
    registry: AuthenticationRegistry,
  ) {
    super()
    registry.registerHandler('emailVerification', this)
  }

  async send(link: EmailVerificationLink) {
    const user = await this.em.findOne(SysUserEntity, {
      id: { $eq: link.userId },
    }, {
      fields: ['nickName', 'userName'],
    })

    await this.mailService.enqueue({
      mailType: 'verifyEmail',
      to: link.email,
      bizType: 'user',
      bizId: link.userId,
      data: {
        userName: user?.nickName || user?.userName || link.email,
        verifyUrl: link.url,
        expiresHours: EMAIL_VERIFY_EXPIRES_HOURS,
      },
    })
  }

  async markVerified(userId: string, email: string) {
    const user = await this.em.findOne(SysUserEntity, {
      id: { $eq: userId },
      email: { $eq: email },
      isDelete: { $eq: YesOrNoEnum.NO },
    })

    if (!user) {
      return false
    }

    if (user.isEmailVerified !== YesOrNoEnum.YES) {
      user.isEmailVerified = YesOrNoEnum.YES
      await this.em.flush()
    }

    return true
  }
}
