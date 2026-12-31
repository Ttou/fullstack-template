/**
 * 邮件日志接口的 DTO：分页查询与测试邮件发送。
 */
import { z } from 'zod'
import { SysMailLogEntityDto } from '~shared/dtos/for-db'
import { MailStatusEnumValues, MailTypeEnumValues } from '~shared/enums'
import { PageReqDto, pageResSchema } from '../page.dto'
import { emailSchema, optionalDateStringSchema, optionalEnumValuesSchema, optionalString } from '../validators'

/**
 * 分页查询邮件日志请求
 */
export const FindSystemMailLogPageReqDto = PageReqDto.extend({
  toAddress: optionalString().describe('收件人'),
  mailType: optionalEnumValuesSchema(MailTypeEnumValues, '邮件类型枚举值不正确').describe('邮件类型'),
  status: optionalEnumValuesSchema(MailStatusEnumValues, '发送状态枚举值不正确').describe('发送状态'),
  beginTime: optionalDateStringSchema('开始时间格式不正确').describe('开始时间'),
  endTime: optionalDateStringSchema('结束时间格式不正确').describe('结束时间'),
}).meta({ id: 'FindSystemMailLogPageReqDto' })

export type FindSystemMailLogPageReqDto = z.infer<typeof FindSystemMailLogPageReqDto>

export const FindSystemMailLogPageResDto = pageResSchema(SysMailLogEntityDto)
  .meta({ id: 'FindSystemMailLogPageResDto', description: '邮件日志分页响应' })

export type FindSystemMailLogPageResDto = z.infer<typeof FindSystemMailLogPageResDto>

/**
 * 发送测试邮件请求
 */
export const SendTestMailReqDto = z.object({
  to: emailSchema('收件邮箱格式不正确').describe('收件邮箱'),
}).meta({ id: 'SendTestMailReqDto' })

export type SendTestMailReqDto = z.infer<typeof SendTestMailReqDto>

/**
 * 发送测试邮件响应
 */
export const SendTestMailResDto = z.object({
  messageId: z.string().describe('Message-ID'),
  providerMessageId: z.string().optional().describe('服务商消息 ID'),
  accepted: z.array(z.string()).describe('已接受的收件人'),
  attempts: z.number().describe('尝试次数'),
}).meta({ id: 'SendTestMailResDto', description: '发送测试邮件响应' })

export type SendTestMailResDto = z.infer<typeof SendTestMailResDto>
