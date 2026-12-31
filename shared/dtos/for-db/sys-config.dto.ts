import type { SysConfigEntity } from '~db/entities/sys-config.entity'
import { z } from 'zod'
import { YesOrNoEnumValues } from '~shared/enums'
import { enumSchema } from '../validators'
import { BaseEntityDto } from './base.dto'
import { defineEntityDtoSchema } from './entity-constraint'

/**
 * 系统配置
 */
export const SysConfigEntityDto = defineEntityDtoSchema<SysConfigEntity>()(BaseEntityDto.extend({
  configKey: z.string().describe('配置键值'),
  configName: z.string().describe('配置名称'),
  configValue: z.string().describe('配置值'),
  isBuiltin: enumSchema(YesOrNoEnumValues).describe('是否内置'),
  isAvailable: enumSchema(YesOrNoEnumValues).describe('是否可用'),
  isDelete: enumSchema(YesOrNoEnumValues).describe('是否删除'),
  remark: z.string().nullable().describe('备注'),
}), { id: 'SysConfigEntityDto', description: '系统配置' })

export type SysConfigEntityDto = z.infer<typeof SysConfigEntityDto>
