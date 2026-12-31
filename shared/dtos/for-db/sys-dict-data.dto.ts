import type { SysDictDataEntity } from '~db/entities/sys-dict-data.entity'
import { z } from 'zod'
import { YesOrNoEnumValues } from '~shared/enums'
import { enumSchema } from '../validators'
import { BaseEntityDto } from './base.dto'
import { defineEntityDtoSchema } from './entity-constraint'

/**
 * 系统字典数据
 */
export const SysDictDataEntityDto = defineEntityDtoSchema<SysDictDataEntity>()(BaseEntityDto.extend({
  dictLabel: z.string().describe('字典标签'),
  dictValue: z.string().describe('字典值'),
  dictType: z.string().describe('字典类型'),
  isAvailable: enumSchema(YesOrNoEnumValues).describe('是否可用'),
  isDelete: enumSchema(YesOrNoEnumValues).describe('是否删除'),
  remark: z.string().nullable().describe('备注'),
}), { id: 'SysDictDataEntityDto', description: '系统字典数据' })

export type SysDictDataEntityDto = z.infer<typeof SysDictDataEntityDto>
