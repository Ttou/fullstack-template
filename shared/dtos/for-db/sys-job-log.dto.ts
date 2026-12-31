import type { SysJobLogEntity } from '~db/entities/sys-job-log.entity'
import { z } from 'zod'
import { JobRunStatusEnumValues, JobTriggerTypeEnumValues } from '~shared/enums'
import { enumSchema } from '../validators'
import { defineEntityDtoSchema } from './entity-constraint'

/**
 * 定时任务执行日志
 */
export const SysJobLogEntityDto = defineEntityDtoSchema<SysJobLogEntity>()(z.object({
  id: z.string().describe('主键'),
  jobId: z.string().describe('任务ID'),
  jobName: z.string().describe('任务名称'),
  jobKey: z.string().describe('任务处理器'),
  triggerType: enumSchema(JobTriggerTypeEnumValues).describe('执行方式'),
  status: enumSchema(JobRunStatusEnumValues).describe('执行状态'),
  message: z.string().nullable().describe('执行结果'),
  errorMsg: z.string().nullable().describe('失败信息'),
  triggerBy: z.string().nullable().describe('触发人'),
  startedAt: z.date().describe('开始时间'),
  endedAt: z.date().nullable().describe('结束时间'),
  costTime: z.number().describe('耗时（毫秒）'),
}), { id: 'SysJobLogEntityDto', description: '定时任务执行日志' })

export type SysJobLogEntityDto = z.infer<typeof SysJobLogEntityDto>
