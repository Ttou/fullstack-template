/**
 * 系统通知公告接口的请求 / 响应 DTO：分页查询、新增与修改。
 */
import { z } from 'zod'
import { SysNoticeEntityDto } from '~shared/dtos/for-db'
import { NoticeStatusEnumValues, NoticeTypeEnumValues } from '~shared/enums'
import { PageReqDto, pageResSchema } from '../page.dto'
import { enumValuesSchema, optionalDateStringSchema, optionalEnumValuesSchema, optionalString, requiredString, uuid7Schema } from '../validators'

/**
 * 通知公告分页查询请求，按标题 / 类型 / 状态与时间范围过滤
 */
export const FindSystemNoticePageReqDto = PageReqDto.extend({
  noticeTitle: optionalString().describe('公告标题'),
  noticeType: optionalEnumValuesSchema(NoticeTypeEnumValues, '公告类型枚举值不正确').describe('公告类型'),
  status: optionalEnumValuesSchema(NoticeStatusEnumValues, '状态枚举值不正确').describe('状态'),
  beginTime: optionalDateStringSchema('开始时间格式不正确').describe('开始时间'),
  endTime: optionalDateStringSchema('结束时间格式不正确').describe('结束时间'),
}).meta({ id: 'FindSystemNoticePageReqDto' })

export type FindSystemNoticePageReqDto = z.infer<typeof FindSystemNoticePageReqDto>

export const FindSystemNoticePageResDto = pageResSchema(SysNoticeEntityDto)
  .meta({ id: 'FindSystemNoticePageResDto', description: '通知公告分页响应' })

export type FindSystemNoticePageResDto = z.infer<typeof FindSystemNoticePageResDto>

/**
 * 新增通知公告请求
 */
export const CreateSystemNoticeReqDto = z.object({
  noticeTitle: requiredString('公告标题不能为空').describe('公告标题'),
  noticeType: enumValuesSchema(NoticeTypeEnumValues, '公告类型枚举值不正确', '公告类型不能为空').describe('公告类型'),
  noticeContent: requiredString('公告内容不能为空').describe('公告内容'),
  status: optionalEnumValuesSchema(NoticeStatusEnumValues, '状态枚举值不正确').describe('状态'),
  remark: optionalString().describe('备注'),
}).meta({ id: 'CreateSystemNoticeReqDto' })

export type CreateSystemNoticeReqDto = z.infer<typeof CreateSystemNoticeReqDto>

/**
 * 修改通知公告请求，在新增字段基础上补充主键
 */
export const UpdateSystemNoticeReqDto = CreateSystemNoticeReqDto.extend({
  id: uuid7Schema('ID格式不正确').describe('ID'),
}).meta({ id: 'UpdateSystemNoticeReqDto' })

export type UpdateSystemNoticeReqDto = z.infer<typeof UpdateSystemNoticeReqDto>
