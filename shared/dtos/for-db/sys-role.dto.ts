import type { SysRoleEntity } from '~db/entities/sys-role.entity'
import { z } from 'zod'
import { DataScopeEnumValues, YesOrNoEnumValues } from '~shared/enums'
import { enumSchema } from '../validators'
import { BaseEntityDto } from './base.dto'
import { defineEntityDtoSchema } from './entity-constraint'

/**
 * 系统角色（不含关联）
 */
export const SysRoleEntityExcludeRelationDto = defineEntityDtoSchema<SysRoleEntity>()(BaseEntityDto.extend({
  roleKey: z.string().describe('角色键值'),
  roleName: z.string().describe('角色名称'),
  dataScope: enumSchema(DataScopeEnumValues).describe('数据范围'),
  isAvailable: enumSchema(YesOrNoEnumValues).describe('是否可用'),
  isDelete: enumSchema(YesOrNoEnumValues).describe('是否删除'),
  remark: z.string().nullable().describe('备注'),
}), { id: 'SysRoleEntityExcludeRelationDto', description: '系统角色（不含关联）' })

export type SysRoleEntityExcludeRelationDto = z.infer<typeof SysRoleEntityExcludeRelationDto>
