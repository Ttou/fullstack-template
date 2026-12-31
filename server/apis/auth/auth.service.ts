/**
 * 鉴权核心服务：登录风控、令牌签发与刷新、注册与邮箱激活、密码找回与重置。
 */
import type { Redis } from 'ioredis'
import type { IConfig } from '~server/config'
import type { AuthOptionsResDto, AuthPublicKeyResDto, ForgotPasswordReqDto, LoginReqDto, RefreshTokenReqDto, RegisterReqDto, ResendVerificationReqDto, ResetPasswordReqDto, VerifyEmailReqDto } from '~shared/dtos'
import { Buffer } from 'node:buffer'
import { constants, createPublicKey, privateDecrypt } from 'node:crypto'
import { EntityManager } from '@mikro-orm/mysql'
import { EmailVerificationService, PasswordResetService, TokenService } from '@nestjs/authentication'
import { BadRequestException, HttpException, HttpStatus, Injectable, InternalServerErrorException, Logger } from '@nestjs/common'
import { SysRoleEntity, SysUserEntity } from '~db/entities'
import { CaptchaService } from '~nestjs-modules/captcha'
import { HashService } from '~nestjs-modules/hash'
import { InjectRedis } from '~nestjs-modules/redis'
import { ConfigService, sharedConfig } from '~server/config'
import { ErrorEnum } from '~server/constants'
import { ContextService } from '~server/modules/context'
import { getPasswordStrengthMessage } from '~shared/dtos/validators'
import { YesOrNoEnum } from '~shared/enums'
import { DEFAULT_USER_ROLE_KEY, IP_WINDOW_SECONDS, LOGIN_LOCK_SECONDS, MAX_IP_FAILURES, MAX_LOGIN_FAILURES } from './auth.constant'
import { allowMailSend } from './auth.mail-limit'

/** 承载账号登录风控与令牌生命周期管理 */
@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name)

  constructor(
    private captchaService: CaptchaService,
    private configService: ConfigService,
    private hashService: HashService,
    private contextService: ContextService,
    private em: EntityManager,
    private tokenService: TokenService,
    private emailVerificationService: EmailVerificationService,
    private passwordResetService: PasswordResetService,
    @InjectRedis() private redis: Redis,
  ) {}

  /**
   * 账号登录
   *
   * 先校验账号锁定与 IP 频率，按配置校验图形验证码；密码校验失败会计入失败次数，
   * 达到阈值后锁定账号或封禁 IP，登录成功后签发令牌并清除失败计数。
   */
  async login(dto: LoginReqDto) {
    const { captchaId, captchaValue, userName } = dto
    const ip = this.getClientIp()

    await this.assertNotLocked(userName)
    await this.assertIpNotBlocked(ip)

    if (await this.contextService.isCaptchaEnabled()) {
      await this.verifyCaptcha(captchaId, captchaValue)
    }

    const oldRecord = await this.em.findOne(SysUserEntity, {
      userName: { $eq: userName },
      isAvailable: { $eq: YesOrNoEnum.YES },
      isDelete: { $eq: YesOrNoEnum.NO },
    })

    if (!oldRecord) {
      await this.recordFailure(userName, ip)
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.USER_NOT_FOUND_ERROR))
    }

    const isMatch = await this.hashService.bcryptVerify({
      password: this.decryptPassword(dto.password),
      hash: oldRecord.password,
    })

    if (!isMatch) {
      await this.recordFailure(userName, ip)
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.ACCOUNT_OR_PASSWORD_ERROR))
    }

    if (oldRecord.isEmailVerified !== YesOrNoEnum.YES) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.EMAIL_NOT_VERIFIED_ERROR))
    }

    await this.redis.del(this.failureKey(userName))

    return await this.tokenService.issue(oldRecord.id, {
      method: 'password',
      claims: {
        amr: ['pwd'],
      },
    })
  }

  /**
   * 刷新登录令牌
   *
   * 刷新令牌单次有效并轮换，重放会吊销整条令牌家族
   */
  async refresh(dto: RefreshTokenReqDto) {
    return await this.tokenService.refresh(dto.refreshToken)
  }

  /** 返回登录页所需的开关：是否启用图形验证码、是否开放自助注册 */
  async getOptions(): Promise<AuthOptionsResDto> {
    const [captchaEnabled, registerEnabled] = await Promise.all([
      this.contextService.isCaptchaEnabled(),
      this.contextService.isRegisterEnabled(),
    ])

    return {
      captchaEnabled,
      registerEnabled,
    }
  }

  /**
   * 获取登录密码加密公钥
   */
  getPublicKey(): AuthPublicKeyResDto {
    const { publicKey } = this.configService.getOrThrow<IConfig['auth']>('auth')
    const der = createPublicKey(publicKey).export({ type: 'spki', format: 'der' })

    return {
      algorithm: 'RSA-OAEP-256',
      publicKey: der.toString('base64'),
    }
  }

  /** 注销当前请求携带刷新令牌对应的登录会话 */
  async logout(dto: RefreshTokenReqDto) {
    await this.tokenService.revoke(dto.refreshToken)
  }

  /**
   * 自助注册
   *
   * 注册成功后账号处于未激活状态，必须通过邮件中的一次性令牌激活后才能登录。
   */
  async register(dto: RegisterReqDto) {
    if (!(await this.contextService.isRegisterEnabled())) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.REGISTER_DISABLED_ERROR))
    }

    const password = this.decryptPassword(dto.password, '密码格式不正确')
    const passwordMessage = getPasswordStrengthMessage(password)

    if (passwordMessage) {
      throw new BadRequestException(passwordMessage)
    }

    const oldRecord = await this.em.findOne(SysUserEntity, {
      $or: [
        {
          userName: { $eq: dto.userName },
        },
        {
          email: { $eq: dto.email },
        },
      ],
    })

    if (oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.ACCOUNT_OR_EMAIL_EXIST_ERROR))
    }

    const role = await this.em.findOne(SysRoleEntity, {
      roleKey: { $eq: DEFAULT_USER_ROLE_KEY },
      isDelete: { $eq: YesOrNoEnum.NO },
    })

    if (!role) {
      throw new InternalServerErrorException(`缺少默认角色 ${DEFAULT_USER_ROLE_KEY}，请执行 pnpm db:seed`)
    }

    const user = this.em.create(SysUserEntity, {
      userName: dto.userName,
      nickName: dto.nickName,
      email: dto.email,
      password: await this.hashService.bcryptCrypto(password),
      passwordUpdatedAt: new Date(),
      isAvailable: YesOrNoEnum.YES,
      isEmailVerified: YesOrNoEnum.NO,
      isDelete: YesOrNoEnum.NO,
    })

    user.roles.set([role])

    await this.em.persist(user).flush()
    await this.sendVerifyEmail(user)

    return {
      message: '注册成功，请查收激活邮件，激活后即可登录',
    }
  }

  /**
   * 重发激活邮件
   *
   * 无论邮箱是否存在、是否已激活都返回同一提示。
   */
  async resendVerification(dto: ResendVerificationReqDto) {
    const user = await this.em.findOne(SysUserEntity, {
      email: { $eq: dto.email },
      isEmailVerified: { $eq: YesOrNoEnum.NO },
      isDelete: { $eq: YesOrNoEnum.NO },
    })

    if (user?.email && await allowMailSend(this.redis, 'verify', dto.email)) {
      await this.sendVerifyEmail(user)
    }

    return {
      message: '如果该邮箱待激活，激活邮件将在几分钟内送达',
    }
  }

  /**
   * 邮箱激活
   *
   * 激活令牌一次性消费；重复点击旧链接会提示失效。
   */
  async verifyEmail(dto: VerifyEmailReqDto) {
    const verified = await this.emailVerificationService.verify(dto.token)

    if (!verified) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.EMAIL_VERIFY_TOKEN_INVALID_ERROR))
    }

    return {
      message: '账号激活成功，请登录',
    }
  }

  /** 发送激活邮件；发送失败只记录日志，用户可通过重发接口再次获取 */
  private async sendVerifyEmail(user: SysUserEntity) {
    try {
      await this.emailVerificationService.send({
        id: user.id,
        email: user.email!,
      })
    }
    catch (error) {
      this.logger.error(error)
    }
  }

  /**
   * 忘记密码
   *
   * 无论邮箱是否存在都返回同一提示；匹配到账号时由重置服务异步投递一次性链接。
   */
  async forgotPassword(dto: ForgotPasswordReqDto) {
    this.passwordResetService.request(dto.email)

    return {
      message: '如果该邮箱已注册，重置邮件将在几分钟内送达',
    }
  }

  /**
   * 重置密码
   *
   * 重置令牌由存储层原子消费，成功后吊销全部登录会话。
   */
  async resetPassword(dto: ResetPasswordReqDto) {
    const result = await this.passwordResetService.reset(dto.token, dto.newPassword)

    if (!result) {
      throw new BadRequestException('重置链接已失效或已使用，请重新发起')
    }

    return {
      message: '密码重置成功，请重新登录',
    }
  }

  private async verifyCaptcha(captchaId?: string, captchaValue?: string) {
    if (!captchaId || !captchaValue) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.CAPTCHA_ERROR))
    }

    const isCaseSensitive = await this.contextService.isCaptchaCaseSensitive()
    const isVerify = await this.captchaService.verify(captchaId, captchaValue, isCaseSensitive)

    if (!isVerify) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.CAPTCHA_ERROR))
    }
  }

  /**
   * 账号锁定校验
   *
   * 以锁键剩余 TTL 判断，避免额外的过期时间解析
   */
  private async assertNotLocked(userName: string) {
    const ttl = await this.redis.ttl(this.lockKey(userName))

    if (ttl > 0) {
      const minutes = Math.ceil(ttl / 60)
      throw new BadRequestException(`${ErrorEnum.label(ErrorEnum.LOGIN_LOCKED_ERROR)}，请 ${minutes} 分钟后重试`)
    }
  }

  private async assertIpNotBlocked(ip: string) {
    const failures = Number(await this.redis.get(this.ipFailureKey(ip)) ?? 0)

    if (failures >= MAX_IP_FAILURES) {
      throw new HttpException({
        status: HttpStatus.TOO_MANY_REQUESTS,
        message: ErrorEnum.label(ErrorEnum.LOGIN_TOO_MANY_ERROR),
      }, HttpStatus.TOO_MANY_REQUESTS)
    }
  }

  private async recordFailure(userName: string, ip: string) {
    const userFailures = await this.redis.incr(this.failureKey(userName))

    if (userFailures === 1) {
      await this.redis.expire(this.failureKey(userName), LOGIN_LOCK_SECONDS)
    }

    if (userFailures >= MAX_LOGIN_FAILURES) {
      await this.redis.set(this.lockKey(userName), '1', 'EX', LOGIN_LOCK_SECONDS)
      await this.redis.del(this.failureKey(userName))
    }

    const ipFailures = await this.redis.incr(this.ipFailureKey(ip))

    if (ipFailures === 1) {
      await this.redis.expire(this.ipFailureKey(ip), IP_WINDOW_SECONDS)
    }
  }

  private getClientIp() {
    return this.contextService.getRequest().ip ?? 'unknown'
  }

  /**
   * 解密登录密码，失败时统一按账号或密码错误处理
   */
  private decryptPassword(password: string, message = ErrorEnum.label(ErrorEnum.ACCOUNT_OR_PASSWORD_ERROR)) {
    const { privateKey } = this.configService.getOrThrow<IConfig['auth']>('auth')

    try {
      return privateDecrypt(
        {
          key: privateKey,
          padding: constants.RSA_PKCS1_OAEP_PADDING,
          oaepHash: 'sha256',
        },
        Buffer.from(password, 'base64'),
      ).toString('utf8')
    }
    catch {
      throw new BadRequestException(message)
    }
  }

  private get keyPrefix() {
    return [sharedConfig.appName, 'login'].join(':')
  }

  private failureKey(userName: string) {
    return `${this.keyPrefix}:fail:${userName}`
  }

  private lockKey(userName: string) {
    return `${this.keyPrefix}:lock:${userName}`
  }

  private ipFailureKey(ip: string) {
    return `${this.keyPrefix}:ip:${ip}`
  }
}
