/**
 * 定时任务接口的 DTO：分页、任务处理器选项、新增、修改、启停与手动执行。
 */
import { z } from 'zod'
import { SysJobEntityDto } from '~shared/dtos/for-db'
import { YesOrNoEnumValues } from '~shared/enums'
import { PageReqDto, pageResSchema } from '../page.dto'
import { enumValuesSchema, optionalDateStringSchema, optionalEnumValuesSchema, optionalString, uuid7Schema } from '../validators'

export const FindMonitorJobPageReqDto = PageReqDto.extend({
  jobName: optionalString().describe('任务名称'),
  jobKey: optionalString().describe('任务处理器'),
  isAvailable: optionalEnumValuesSchema(YesOrNoEnumValues, '启用状态枚举值不正确').describe('是否启用'),
  beginTime: optionalDateStringSchema('开始时间格式不正确').describe('开始时间'),
  endTime: optionalDateStringSchema('结束时间格式不正确').describe('结束时间'),
}).meta({ id: 'FindMonitorJobPageReqDto' })

export type FindMonitorJobPageReqDto = z.infer<typeof FindMonitorJobPageReqDto>

export const FindMonitorJobPageResDto = pageResSchema(SysJobEntityDto)
  .meta({ id: 'FindMonitorJobPageResDto', description: '定时任务分页响应' })

export type FindMonitorJobPageResDto = z.infer<typeof FindMonitorJobPageResDto>

/** 可调度的内置任务处理器，供新增/编辑表单选择 */
export const FindMonitorJobTaskOptionResDto = z.object({
  jobKey: z.string().describe('任务处理器'),
  jobName: z.string().describe('任务名称'),
}).meta({ id: 'FindMonitorJobTaskOptionResDto', description: '任务处理器选项' })

export type FindMonitorJobTaskOptionResDto = z.infer<typeof FindMonitorJobTaskOptionResDto>

export const CreateMonitorJobReqDto = z.object({
  jobName: z.string({ error: '任务名称不能为空' }).describe('任务名称'),
  jobKey: z.string({ error: '任务处理器不能为空' }).describe('任务处理器'),
  cronExpression: z.string({ error: 'Cron 表达式不能为空' })
    .max(120, 'Cron 表达式不能超过120个字符')
    .describe('Cron 表达式'),
  isAvailable: optionalEnumValuesSchema(YesOrNoEnumValues, '启用状态枚举值不正确').describe('是否启用'),
  remark: optionalString().describe('备注'),
}).meta({ id: 'CreateMonitorJobReqDto' })

export type CreateMonitorJobReqDto = z.infer<typeof CreateMonitorJobReqDto>

export const UpdateMonitorJobReqDto = CreateMonitorJobReqDto.extend({
  id: uuid7Schema('ID格式不正确').describe('ID'),
}).meta({ id: 'UpdateMonitorJobReqDto' })

export type UpdateMonitorJobReqDto = z.infer<typeof UpdateMonitorJobReqDto>

export const UpdateMonitorJobAvailableReqDto = z.object({
  id: uuid7Schema('ID格式不正确').describe('ID'),
  isAvailable: enumValuesSchema(YesOrNoEnumValues, '启用状态枚举值不正确', '是否启用不能为空').describe('是否启用'),
}).meta({ id: 'UpdateMonitorJobAvailableReqDto' })

export type UpdateMonitorJobAvailableReqDto = z.infer<typeof UpdateMonitorJobAvailableReqDto>

export const RunMonitorJobReqDto = z.object({
  id: uuid7Schema('ID格式不正确').describe('ID'),
}).meta({ id: 'RunMonitorJobReqDto' })

export type RunMonitorJobReqDto = z.infer<typeof RunMonitorJobReqDto>
