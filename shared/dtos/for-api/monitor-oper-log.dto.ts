/**
 * 操作日志接口的 DTO：分页查询与详情查询。
 */
import { z } from 'zod'
import { SysOperLogEntityDto } from '~shared/dtos/for-db'
import { OperLogBusinessTypeEnumValues } from '~shared/enums'
import { PageReqDto, pageResSchema } from '../page.dto'
import { optionalDateStringSchema, optionalEnumValuesSchema, optionalString, uuid7Schema } from '../validators'

/**
 * 分页查询操作日志请求
 */
export const FindMonitorOperLogPageReqDto = PageReqDto.extend({
  title: optionalString().describe('操作模块'),
  operName: optionalString().describe('操作人'),
  businessType: optionalEnumValuesSchema(OperLogBusinessTypeEnumValues, '业务类型不正确').describe('业务类型'),
  beginTime: optionalDateStringSchema('开始时间格式不正确').describe('开始时间'),
  endTime: optionalDateStringSchema('结束时间格式不正确').describe('结束时间'),
}).meta({ id: 'FindMonitorOperLogPageReqDto' })

export type FindMonitorOperLogPageReqDto = z.infer<typeof FindMonitorOperLogPageReqDto>

export const FindMonitorOperLogPageResDto = pageResSchema(SysOperLogEntityDto)
  .meta({ id: 'FindMonitorOperLogPageResDto', description: '操作日志分页响应' })

export type FindMonitorOperLogPageResDto = z.infer<typeof FindMonitorOperLogPageResDto>

/**
 * 查询操作日志详情请求
 */
export const FindMonitorOperLogDetailReqDto = z.object({
  id: uuid7Schema('日志ID格式不正确').describe('日志ID'),
}).meta({ id: 'FindMonitorOperLogDetailReqDto' })

export type FindMonitorOperLogDetailReqDto = z.infer<typeof FindMonitorOperLogDetailReqDto>

export const FindMonitorOperLogDetailResDto = SysOperLogEntityDto.extend({})
  .meta({ id: 'FindMonitorOperLogDetailResDto', description: '操作日志详情响应' })

export type FindMonitorOperLogDetailResDto = z.infer<typeof FindMonitorOperLogDetailResDto>
