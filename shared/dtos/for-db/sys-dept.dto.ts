import type { SysDeptEntity } from '~db/entities/sys-dept.entity'
import { z } from 'zod'
import { YesOrNoEnumValues } from '~shared/enums'
import { enumSchema } from '../validators'
import { BaseEntityDto } from './base.dto'
import { defineEntityDtoSchema } from './entity-constraint'

/**
 * 系统部门（不含关联）
 */
export const SysDeptEntityExcludeRelationDto = defineEntityDtoSchema<SysDeptEntity>()(BaseEntityDto.extend({
  parentId: z.string().nullable().describe('父部门ID'),
  deptKey: z.string().describe('部门键值'),
  deptName: z.string().describe('部门名称'),
  leaderUserId: z.string().nullable().describe('部门负责人用户 ID'),
  isAvailable: enumSchema(YesOrNoEnumValues).describe('是否可用'),
  isDelete: enumSchema(YesOrNoEnumValues).describe('是否删除'),
  remark: z.string().nullable().describe('备注'),
}), { id: 'SysDeptEntityExcludeRelationDto', description: '系统部门（不含关联）' })

export type SysDeptEntityExcludeRelationDto = z.infer<typeof SysDeptEntityExcludeRelationDto>
