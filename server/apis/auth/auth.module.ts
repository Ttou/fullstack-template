/**
 * 鉴权模块：注册鉴权控制器、令牌凭证提供者、邮件激活与密码重置处理器及鉴权存储。
 */
import { Module } from '@nestjs/common'
import { RedisAuthenticationStore } from '~server/customs/authentication-redis.store'
import { AuthController } from './auth.controller'
import { AuthService } from './auth.service'
import { AppEmailVerificationHandler } from './email-verification.handler'
import { AppJwtAuthProvider } from './jwt-auth.provider'
import { AppPasswordResetHandler } from './password-reset.handler'

@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    AppJwtAuthProvider,
    AppEmailVerificationHandler,
    AppPasswordResetHandler,
    RedisAuthenticationStore,
  ],
})
/** 提供登录、注册、邮箱激活与密码重置能力 */
export class AuthModule {}
