/**
 * 认证接口的请求 / 响应 DTO：登录、注册、邮箱激活、公钥获取与找回 / 重置密码。
 */
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsEmail, IsNotEmpty, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator'
import { IsEqual, IsPasswordStrength } from '../validators'

/**
 * 登录请求传输对象
 *
 * 验证码在配置关闭时可不传，是否校验由服务端决定
 */
export class LoginReqDto {
  @ApiProperty({ description: '账号' })
  @IsString()
  @IsNotEmpty({ message: '账号不能为空' })
  userName!: string

  @ApiProperty({ description: '密码（RSA-OAEP 加密后的 Base64 密文）' })
  @IsString()
  @IsNotEmpty({ message: '密码不能为空' })
  password!: string

  @ApiPropertyOptional({ description: '验证码编号' })
  @IsOptional()
  @IsString()
  captchaId?: string

  @ApiPropertyOptional({ description: '验证码值' })
  @IsOptional()
  @IsString()
  captchaValue?: string
}

/**
 * 登录 / 刷新令牌响应传输对象
 */
export class AuthTokenResDto {
  @ApiProperty({ description: '访问令牌' })
  accessToken!: string

  @ApiProperty({ description: '刷新令牌' })
  refreshToken!: string

  @ApiProperty({ description: '访问令牌有效期（秒）' })
  expiresIn!: number
}

/**
 * 刷新 / 退出登录请求传输对象
 */
export class RefreshTokenReqDto {
  @ApiProperty({ description: '刷新令牌' })
  @IsString()
  @IsNotEmpty({ message: '刷新令牌不能为空' })
  refreshToken!: string
}

/**
 * 自助注册请求传输对象
 *
 * 密码沿用登录的 RSA 加密方式，服务端解密后再校验强度。
 */
export class RegisterReqDto {
  @ApiProperty({ description: '账号' })
  @IsString()
  @IsNotEmpty({ message: '账号不能为空' })
  userName!: string

  @ApiProperty({ description: '昵称' })
  @IsString()
  @IsNotEmpty({ message: '昵称不能为空' })
  nickName!: string

  @ApiProperty({ description: '邮箱' })
  @IsEmail({}, { message: '邮箱格式不正确' })
  email!: string

  @ApiProperty({ description: '密码（RSA-OAEP 加密后的 Base64 密文）' })
  @IsString()
  @IsNotEmpty({ message: '密码不能为空' })
  password!: string
}

/**
 * 自助注册响应传输对象
 */
export class RegisterResDto {
  @ApiProperty({ description: '提示信息' })
  message!: string
}

/**
 * 邮箱激活请求传输对象
 */
export class VerifyEmailReqDto {
  @ApiProperty({ description: '激活令牌' })
  @IsString()
  @IsNotEmpty({ message: '激活令牌不能为空' })
  token!: string
}

/**
 * 邮箱激活响应传输对象
 */
export class VerifyEmailResDto {
  @ApiProperty({ description: '提示信息' })
  message!: string
}

/**
 * 重发激活邮件请求传输对象
 */
export class ResendVerificationReqDto {
  @ApiProperty({ description: '注册邮箱' })
  @IsEmail({}, { message: '邮箱格式不正确' })
  email!: string
}

/**
 * 重发激活邮件响应传输对象
 */
export class ResendVerificationResDto {
  @ApiProperty({ description: '提示信息' })
  message!: string
}

/**
 * 登录公钥响应传输对象
 */
export class AuthPublicKeyResDto {
  @ApiProperty({ description: '加密算法', example: 'RSA-OAEP-256' })
  algorithm!: string

  @ApiProperty({ description: '公钥（SPKI DER 的 Base64）', example: '' })
  publicKey!: string
}

/**
 * 登录页选项响应传输对象
 */
export class AuthOptionsResDto {
  @ApiProperty({ description: '是否启用登录验证码' })
  captchaEnabled!: boolean

  @ApiProperty({ description: '是否开启自助注册' })
  registerEnabled!: boolean
}

/**
 * 忘记密码请求传输对象
 */
export class ForgotPasswordReqDto {
  @ApiProperty({ description: '注册邮箱' })
  @IsEmail({}, { message: '邮箱格式不正确' })
  email!: string
}

/**
 * 忘记密码响应传输对象
 *
 * 无论邮箱是否存在都返回同一提示，避免被用来枚举账号。
 */
export class ForgotPasswordResDto {
  @ApiProperty({ description: '提示信息' })
  message!: string
}

/**
 * 重置密码请求传输对象
 */
export class ResetPasswordReqDto {
  @ApiProperty({ description: '重置令牌' })
  @IsString()
  @IsNotEmpty({ message: '重置令牌不能为空' })
  token!: string

  @ApiProperty({ description: '新密码' })
  @IsNotEmpty({ message: '新密码不能为空' })
  @MinLength(8, { message: '密码长度不能少于8位' })
  @MaxLength(32, { message: '密码长度不能超过32位' })
  @Matches(/^\S*$/, { message: '密码不能包含空白字符' })
  @IsPasswordStrength({ message: '密码需包含大写字母、小写字母、数字、特殊字符中的至少三类' })
  newPassword!: string

  @ApiProperty({ description: '确认密码' })
  @IsEqual('newPassword', { message: '两次输入的密码不一致' })
  confirmPassword!: string
}

/**
 * 重置密码响应传输对象
 */
export class ResetPasswordResDto {
  @ApiProperty({ description: '提示信息' })
  message!: string
}
