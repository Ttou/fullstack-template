import type { SysPostEntity } from '~db/entities/sys-post.entity'
import { z } from 'zod'
import { YesOrNoEnumValues } from '~shared/enums'
import { enumSchema } from '../validators'
import { BaseEntityDto } from './base.dto'
import { defineEntityDtoSchema } from './entity-constraint'

/**
 * 系统岗位（不含关联）
 */
export const SysPostEntityExcludeRelationDto = defineEntityDtoSchema<SysPostEntity>()(BaseEntityDto.extend({
  postKey: z.string().describe('岗位键值'),
  postName: z.string().describe('岗位名称'),
  isAvailable: enumSchema(YesOrNoEnumValues).describe('是否可用'),
  isDelete: enumSchema(YesOrNoEnumValues).describe('是否删除'),
  remark: z.string().nullable().describe('备注'),
}), { id: 'SysPostEntityExcludeRelationDto', description: '系统岗位（不含关联）' })

export type SysPostEntityExcludeRelationDto = z.infer<typeof SysPostEntityExcludeRelationDto>
