/**
 * 鉴权接口：登录、自助注册、邮箱激活、密码找回与重置，以及令牌刷新和退出。
 */

import { Public } from '@nestjs/authentication'
import { Body, Controller, Get, Post, UseInterceptors } from '@nestjs/common'
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import { LoginLogInterceptor } from '~server/interceptors'
import { AuthOptionsResDto, AuthPublicKeyResDto, AuthTokenResDto, ForgotPasswordReqDto, ForgotPasswordResDto, LoginReqDto, RefreshTokenReqDto, RegisterReqDto, RegisterResDto, ResendVerificationReqDto, ResendVerificationResDto, ResetPasswordReqDto, ResetPasswordResDto, VerifyEmailReqDto, VerifyEmailResDto } from '~shared/dtos'
import { AuthService } from './auth.service'

@ApiTags('鉴权接口')
@Controller()
@Public()
/** 对外暴露登录态相关接口，具体校验与令牌操作委托给 AuthService */
export class AuthController {
  constructor(
    private authService: AuthService,
  ) {}

  @ApiOperation({ summary: '登录' })
  @ApiOkResponse({ description: '请求成功', standardSchema: AuthTokenResDto })
  @UseInterceptors(LoginLogInterceptor)
  @Post('login')
  async login(@Body({ schema: LoginReqDto }) dto: LoginReqDto,
  ) {
    return await this.authService.login(dto)
  }

  @ApiOperation({ summary: '自助注册' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: RegisterResDto,
  })
  @Throttle({
    default: { limit: 5, ttl: 60_000 },
  })
  @Post('register')
  async register(@Body({ schema: RegisterReqDto }) dto: RegisterReqDto,
  ) {
    return await this.authService.register(dto)
  }

  @ApiOperation({ summary: '激活邮箱' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: VerifyEmailResDto,
  })
  @Throttle({
    default: { limit: 10, ttl: 60_000 },
  })
  @Post('verify-email')
  async verifyEmail(@Body({ schema: VerifyEmailReqDto }) dto: VerifyEmailReqDto,
  ) {
    return await this.authService.verifyEmail(dto)
  }

  @ApiOperation({ summary: '重发激活邮件' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: ResendVerificationResDto,
  })
  @Throttle({
    default: { limit: 3, ttl: 60_000 },
  })
  @Post('resend-verification')
  async resendVerification(@Body({ schema: ResendVerificationReqDto }) dto: ResendVerificationReqDto,
  ) {
    return await this.authService.resendVerification(dto)
  }

  @ApiOperation({ summary: '忘记密码' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: ForgotPasswordResDto,
  })
  @Throttle({
    default: { limit: 5, ttl: 60_000 },
  })
  @Post('forgot-password')
  async forgotPassword(@Body({ schema: ForgotPasswordReqDto }) dto: ForgotPasswordReqDto,
  ) {
    return await this.authService.forgotPassword(dto)
  }

  @ApiOperation({ summary: '重置密码' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: ResetPasswordResDto,
  })
  @Throttle({
    default: { limit: 10, ttl: 60_000 },
  })
  @Post('reset-password')
  async resetPassword(@Body({ schema: ResetPasswordReqDto }) dto: ResetPasswordReqDto,
  ) {
    return await this.authService.resetPassword(dto)
  }

  @ApiOperation({ summary: '获取登录页选项' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: AuthOptionsResDto,
  })
  @Get('options')
  async getOptions() {
    return await this.authService.getOptions()
  }

  @ApiOperation({ summary: '刷新登录令牌' })
  @ApiOkResponse({ description: '请求成功', standardSchema: AuthTokenResDto })
  @Post('refresh')
  async refresh(@Body({ schema: RefreshTokenReqDto }) dto: RefreshTokenReqDto) {
    return await this.authService.refresh(dto)
  }

  @ApiOperation({ summary: '获取登录公钥' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: AuthPublicKeyResDto,
  })
  @Get('public-key')
  getPublicKey() {
    return this.authService.getPublicKey()
  }

  @ApiOperation({ summary: '退出' })
  @ApiOkResponse({ description: '请求成功' })
  @Post('logout')
  async logout(@Body({ schema: RefreshTokenReqDto }) dto: RefreshTokenReqDto) {
    return await this.authService.logout(dto)
  }
}
