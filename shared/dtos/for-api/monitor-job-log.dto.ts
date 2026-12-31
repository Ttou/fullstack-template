/**
 * 调度日志接口的 DTO：分页查询。
 */
import type { z } from 'zod'
import { SysJobLogEntityDto } from '~shared/dtos/for-db'
import { JobRunStatusEnumValues, JobTriggerTypeEnumValues } from '~shared/enums'
import { PageReqDto, pageResSchema } from '../page.dto'
import { optionalDateStringSchema, optionalEnumValuesSchema, optionalString } from '../validators'

export const FindMonitorJobLogPageReqDto = PageReqDto.extend({
  jobName: optionalString().describe('任务名称'),
  jobKey: optionalString().describe('任务处理器'),
  triggerType: optionalEnumValuesSchema(JobTriggerTypeEnumValues, '执行方式枚举值不正确').describe('执行方式'),
  status: optionalEnumValuesSchema(JobRunStatusEnumValues, '执行状态枚举值不正确').describe('执行状态'),
  beginTime: optionalDateStringSchema('开始时间格式不正确').describe('开始时间'),
  endTime: optionalDateStringSchema('结束时间格式不正确').describe('结束时间'),
}).meta({ id: 'FindMonitorJobLogPageReqDto' })

export type FindMonitorJobLogPageReqDto = z.infer<typeof FindMonitorJobLogPageReqDto>

export const FindMonitorJobLogPageResDto = pageResSchema(SysJobLogEntityDto)
  .meta({ id: 'FindMonitorJobLogPageResDto', description: '调度日志分页响应' })

export type FindMonitorJobLogPageResDto = z.infer<typeof FindMonitorJobLogPageResDto>
