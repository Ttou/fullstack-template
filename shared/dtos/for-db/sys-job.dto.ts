import type { SysJobEntity } from '~db/entities/sys-job.entity'
import { z } from 'zod'
import { YesOrNoEnumValues } from '~shared/enums'
import { enumSchema } from '../validators'
import { BaseEntityDto } from './base.dto'
import { defineEntityDtoSchema } from './entity-constraint'

/**
 * 定时任务
 *
 * `nextRunAt` 为按 Cron 表达式计算的派生字段，不落库
 */
export const SysJobEntityDto = defineEntityDtoSchema<SysJobEntity>()(BaseEntityDto.extend({
  jobName: z.string().describe('任务名称'),
  jobKey: z.string().describe('任务处理器'),
  cronExpression: z.string().describe('Cron 表达式'),
  isAvailable: enumSchema(YesOrNoEnumValues).describe('是否启用'),
  isDelete: enumSchema(YesOrNoEnumValues).describe('是否删除'),
  remark: z.string().nullable().describe('备注'),
  nextRunAt: z.date().nullable().optional().describe('下次执行时间'),
}), { id: 'SysJobEntityDto', description: '定时任务' })

export type SysJobEntityDto = z.infer<typeof SysJobEntityDto>
