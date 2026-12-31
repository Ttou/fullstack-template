import type { PasswordResetAccount, PasswordResetLink } from '@nestjs/authentication'
import type { Redis } from 'ioredis'
import type { TransactionalAdapterMikroOrm } from '~server/customs'
import { EntityManager } from '@mikro-orm/mysql'
import { TransactionHost } from '@nestjs-cls/transactional'
import { AuthenticationRegistry, PasswordResetHandler } from '@nestjs/authentication'
import { BadRequestException, Injectable } from '@nestjs/common'
import { SysUserEntity } from '~db/entities'
import { HashService } from '~nestjs-modules/hash'
import { InjectRedis } from '~nestjs-modules/redis'
import { ErrorEnum } from '~server/constants'
import { MailService } from '~server/modules/mail'
import { PasswordPolicyService } from '~server/modules/password'
import { YesOrNoEnum } from '~shared/enums'
import { RESET_PASSWORD_EXPIRES_MINUTES } from './auth.constant'
import { allowMailSend } from './auth.mail-limit'

/**
 * 密码重置处理器：查询账号、发送重置邮件，并以原 bcrypt 格式写入新密码
 */
@Injectable()
export class AppPasswordResetHandler extends PasswordResetHandler {
  constructor(
    private readonly em: EntityManager,
    private readonly mailService: MailService,
    private readonly hashService: HashService,
    private readonly passwordPolicyService: PasswordPolicyService,
    private readonly transactionHost: TransactionHost<TransactionalAdapterMikroOrm>,
    @InjectRedis() private readonly redis: Redis,
    registry: AuthenticationRegistry,
  ) {
    super()
    registry.registerHandler('passwordReset', this)
  }

  async findUser(email: string) {
    const user = await this.em.findOne(SysUserEntity, {
      email: { $eq: email },
      isAvailable: { $eq: YesOrNoEnum.YES },
      isDelete: { $eq: YesOrNoEnum.NO },
    })

    if (!user?.email) {
      return null
    }

    return {
      id: user.id,
      email: user.email,
      passwordHash: user.password,
    }
  }

  async send(link: PasswordResetLink) {
    if (!await allowMailSend(this.redis, 'forgot', link.email)) {
      return
    }

    const user = await this.em.findOne(SysUserEntity, {
      id: { $eq: link.userId },
    }, {
      fields: ['nickName', 'userName'],
    })

    await this.mailService.enqueue({
      mailType: 'resetPassword',
      to: link.email,
      bizType: 'user',
      bizId: link.userId,
      data: {
        userName: user?.nickName || user?.userName || link.email,
        resetUrl: link.url,
        expiresMinutes: RESET_PASSWORD_EXPIRES_MINUTES,
      },
    })
  }

  override hashPassword(password: string) {
    return this.hashService.bcryptCrypto(password)
  }

  override async validateNewPassword(account: PasswordResetAccount, password: string) {
    if (account.passwordHash) {
      await this.passwordPolicyService.assertNotReused({
        id: account.id,
        password: account.passwordHash,
      }, password)
    }
  }

  override async updatePassword(userId: string, passwordHash: string) {
    const oldRecord = await this.em.findOne(SysUserEntity, {
      id: { $eq: userId },
      isDelete: { $eq: YesOrNoEnum.NO },
    })

    if (!oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.USER_NOT_FOUND_ERROR))
    }

    const oldPasswordHash = oldRecord.password

    // 历史密码裁剪、新历史写入与密码更新必须原子完成，任一步失败整体回滚
    await this.transactionHost.withTransaction(async () => {
      const em = this.transactionHost.tx
      const record = await em.findOne(SysUserEntity, {
        id: { $eq: userId },
        isDelete: { $eq: YesOrNoEnum.NO },
      })

      if (!record) {
        throw new BadRequestException(ErrorEnum.label(ErrorEnum.USER_NOT_FOUND_ERROR))
      }

      record.password = passwordHash
      await this.passwordPolicyService.recordPasswordChange(em, record, oldPasswordHash)
      await em.persist(record).flush()
    })
  }
}
