import type { SysOperLogEntity } from '~db/entities/sys-oper-log.entity'
import { z } from 'zod'
import { OperLogBusinessTypeEnumValues } from '~shared/enums'
import { enumSchema } from '../validators'
import { defineEntityDtoSchema } from './entity-constraint'

/**
 * 系统操作日志
 */
export const SysOperLogEntityDto = defineEntityDtoSchema<SysOperLogEntity>()(z.object({
  id: z.string().describe('主键'),
  title: z.string().describe('操作模块'),
  businessType: enumSchema(OperLogBusinessTypeEnumValues).describe('业务类型'),
  method: z.string().describe('操作方法'),
  requestMethod: z.string().describe('请求方式'),
  operName: z.string().describe('操作人'),
  operUrl: z.string().describe('请求地址'),
  operIp: z.string().describe('请求IP'),
  location: z.string().describe('请求地点'),
  operParam: z.string().nullable().describe('请求参数'),
  status: z.number().describe('请求状态'),
  errorMsg: z.string().nullable().describe('错误信息'),
  operateTime: z.date().describe('操作时间'),
  costTime: z.number().describe('耗时'),
}), { id: 'SysOperLogEntityDto', description: '系统操作日志' })

export type SysOperLogEntityDto = z.infer<typeof SysOperLogEntityDto>
