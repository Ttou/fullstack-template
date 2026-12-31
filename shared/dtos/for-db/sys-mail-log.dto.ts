import type { SysMailLogEntity } from '~db/entities/sys-mail-log.entity'
import { z } from 'zod'
import { MailStatusEnumValues, MailTypeEnumValues } from '~shared/enums'
import { enumSchema } from '../validators'
import { BaseEntityDto } from './base.dto'
import { defineEntityDtoSchema } from './entity-constraint'

/**
 * 邮件发送日志
 */
export const SysMailLogEntityDto = defineEntityDtoSchema<SysMailLogEntity>()(BaseEntityDto.extend({
  mailType: enumSchema(MailTypeEnumValues).describe('邮件类型'),
  toAddress: z.string().describe('收件人'),
  ccAddress: z.string().nullable().describe('抄送人'),
  bccAddress: z.string().nullable().describe('密送人'),
  subject: z.string().nullable().describe('邮件主题'),
  template: z.string().describe('模板名'),
  status: enumSchema(MailStatusEnumValues).describe('发送状态'),
  attempts: z.number().describe('尝试次数'),
  messageId: z.string().nullable().describe('Message-ID'),
  providerMessageId: z.string().nullable().describe('服务商消息 ID'),
  errorMsg: z.string().nullable().describe('失败原因'),
  bizType: z.string().nullable().describe('业务类型'),
  bizId: z.string().nullable().describe('业务主键'),
  sentAt: z.date().nullable().describe('发送时间'),
}), { id: 'SysMailLogEntityDto', description: '邮件发送日志' })

export type SysMailLogEntityDto = z.infer<typeof SysMailLogEntityDto>
