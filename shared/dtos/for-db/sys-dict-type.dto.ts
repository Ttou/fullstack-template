import type { SysDictTypeEntity } from '~db/entities/sys-dict-type.entity'
import { z } from 'zod'
import { YesOrNoEnumValues } from '~shared/enums'
import { enumSchema } from '../validators'
import { BaseEntityDto } from './base.dto'
import { defineEntityDtoSchema } from './entity-constraint'

/**
 * 系统字典类型
 */
export const SysDictTypeEntityDto = defineEntityDtoSchema<SysDictTypeEntity>()(BaseEntityDto.extend({
  dictName: z.string().describe('字典名称'),
  dictType: z.string().describe('字典类型'),
  isAvailable: enumSchema(YesOrNoEnumValues).describe('是否可用'),
  isDelete: enumSchema(YesOrNoEnumValues).describe('是否删除'),
  remark: z.string().nullable().describe('备注'),
}), { id: 'SysDictTypeEntityDto', description: '系统字典类型' })

export type SysDictTypeEntityDto = z.infer<typeof SysDictTypeEntityDto>
