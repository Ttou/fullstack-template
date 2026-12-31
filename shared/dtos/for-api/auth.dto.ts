/**
 * 认证接口的请求 / 响应 DTO：登录、注册、邮箱激活、公钥获取与找回 / 重置密码。
 */
import { z } from 'zod'
import { emailSchema, optionalString, passwordSchema, requiredString } from '../validators'

/**
 * 登录请求传输对象
 *
 * 验证码在配置关闭时可不传，是否校验由服务端决定
 */
export const LoginReqDto = z.object({
  userName: requiredString('账号不能为空').describe('账号'),
  password: requiredString('密码不能为空').describe('密码（RSA-OAEP 加密后的 Base64 密文）'),
  captchaId: optionalString().describe('验证码编号'),
  captchaValue: optionalString().describe('验证码值'),
}).meta({ id: 'LoginReqDto' })

export type LoginReqDto = z.infer<typeof LoginReqDto>

/**
 * 登录 / 刷新令牌响应传输对象
 */
export const AuthTokenResDto = z.object({
  accessToken: z.string().describe('访问令牌'),
  refreshToken: z.string().describe('刷新令牌'),
  expiresIn: z.number().describe('访问令牌有效期（秒）'),
}).meta({ id: 'AuthTokenResDto', description: '登录 / 刷新令牌响应' })

export type AuthTokenResDto = z.infer<typeof AuthTokenResDto>

/**
 * 刷新 / 退出登录请求传输对象
 */
export const RefreshTokenReqDto = z.object({
  refreshToken: requiredString('刷新令牌不能为空').describe('刷新令牌'),
}).meta({ id: 'RefreshTokenReqDto' })

export type RefreshTokenReqDto = z.infer<typeof RefreshTokenReqDto>

/**
 * 自助注册请求传输对象
 *
 * 密码沿用登录的 RSA 加密方式，服务端解密后再校验强度。
 */
export const RegisterReqDto = z.object({
  userName: requiredString('账号不能为空').describe('账号'),
  nickName: requiredString('昵称不能为空').describe('昵称'),
  email: emailSchema('邮箱格式不正确').describe('邮箱'),
  password: requiredString('密码不能为空').describe('密码（RSA-OAEP 加密后的 Base64 密文）'),
}).meta({ id: 'RegisterReqDto' })

export type RegisterReqDto = z.infer<typeof RegisterReqDto>

/**
 * 自助注册响应传输对象
 */
export const RegisterResDto = z.object({
  message: z.string().describe('提示信息'),
}).meta({ id: 'RegisterResDto', description: '自助注册响应' })

export type RegisterResDto = z.infer<typeof RegisterResDto>

/**
 * 邮箱激活请求传输对象
 */
export const VerifyEmailReqDto = z.object({
  token: requiredString('激活令牌不能为空').describe('激活令牌'),
}).meta({ id: 'VerifyEmailReqDto' })

export type VerifyEmailReqDto = z.infer<typeof VerifyEmailReqDto>

/**
 * 邮箱激活响应传输对象
 */
export const VerifyEmailResDto = z.object({
  message: z.string().describe('提示信息'),
}).meta({ id: 'VerifyEmailResDto', description: '邮箱激活响应' })

export type VerifyEmailResDto = z.infer<typeof VerifyEmailResDto>

/**
 * 重发激活邮件请求传输对象
 */
export const ResendVerificationReqDto = z.object({
  email: emailSchema('邮箱格式不正确').describe('注册邮箱'),
}).meta({ id: 'ResendVerificationReqDto' })

export type ResendVerificationReqDto = z.infer<typeof ResendVerificationReqDto>

/**
 * 重发激活邮件响应传输对象
 */
export const ResendVerificationResDto = z.object({
  message: z.string().describe('提示信息'),
}).meta({ id: 'ResendVerificationResDto', description: '重发激活邮件响应' })

export type ResendVerificationResDto = z.infer<typeof ResendVerificationResDto>

/**
 * 登录公钥响应传输对象
 */
export const AuthPublicKeyResDto = z.object({
  algorithm: z.string().describe('加密算法'),
  publicKey: z.string().describe('公钥（SPKI DER 的 Base64）'),
}).meta({ id: 'AuthPublicKeyResDto', description: '登录公钥响应' })

export type AuthPublicKeyResDto = z.infer<typeof AuthPublicKeyResDto>

/**
 * 登录页选项响应传输对象
 */
export const AuthOptionsResDto = z.object({
  captchaEnabled: z.boolean().describe('是否启用登录验证码'),
  registerEnabled: z.boolean().describe('是否开启自助注册'),
}).meta({ id: 'AuthOptionsResDto', description: '登录页选项响应' })

export type AuthOptionsResDto = z.infer<typeof AuthOptionsResDto>

/**
 * 忘记密码请求传输对象
 */
export const ForgotPasswordReqDto = z.object({
  email: emailSchema('邮箱格式不正确').describe('注册邮箱'),
}).meta({ id: 'ForgotPasswordReqDto' })

export type ForgotPasswordReqDto = z.infer<typeof ForgotPasswordReqDto>

/**
 * 忘记密码响应传输对象
 *
 * 无论邮箱是否存在都返回同一提示，避免被用来枚举账号。
 */
export const ForgotPasswordResDto = z.object({
  message: z.string().describe('提示信息'),
}).meta({ id: 'ForgotPasswordResDto', description: '忘记密码响应' })

export type ForgotPasswordResDto = z.infer<typeof ForgotPasswordResDto>

/**
 * 重置密码请求传输对象
 */
export const ResetPasswordReqDto = z.object({
  token: requiredString('重置令牌不能为空').describe('重置令牌'),
  newPassword: passwordSchema('新密码不能为空').describe('新密码'),
  confirmPassword: z.string({ error: '两次输入的密码不一致' }).describe('确认密码'),
}).refine(data => data.confirmPassword === data.newPassword, {
  path: ['confirmPassword'],
  error: '两次输入的密码不一致',
}).meta({ id: 'ResetPasswordReqDto' })

export type ResetPasswordReqDto = z.infer<typeof ResetPasswordReqDto>

/**
 * 重置密码响应传输对象
 */
export const ResetPasswordResDto = z.object({
  message: z.string().describe('提示信息'),
}).meta({ id: 'ResetPasswordResDto', description: '重置密码响应' })

export type ResetPasswordResDto = z.infer<typeof ResetPasswordResDto>
