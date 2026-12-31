import type { SysMenuEntity } from '~db/entities/sys-menu.entity'
import { z } from 'zod'
import { MenuTypeEnumValues, YesOrNoEnumValues } from '~shared/enums'
import { enumSchema } from '../validators'
import { BaseEntityDto } from './base.dto'
import { defineEntityDtoSchema } from './entity-constraint'

/**
 * 系统菜单（不含关联）
 */
export const SysMenuEntityExcludeRelationDto = defineEntityDtoSchema<SysMenuEntity>()(BaseEntityDto.extend({
  parentId: z.string().nullable().describe('父菜单ID'),
  menuName: z.string().describe('菜单名称'),
  menuKey: z.string().describe('菜单键值'),
  menuType: enumSchema(MenuTypeEnumValues).describe('菜单类型'),
  orderNum: z.number().describe('排序'),
  path: z.string().nullable().describe('路径'),
  component: z.string().nullable().describe('组件'),
  redirect: z.string().nullable().describe('重定向'),
  icon: z.string().nullable().describe('图标'),
  isAvailable: enumSchema(YesOrNoEnumValues).describe('是否可用'),
  isDelete: enumSchema(YesOrNoEnumValues).describe('是否删除'),
  isCache: enumSchema(YesOrNoEnumValues).nullable().describe('是否缓存'),
  isFrame: enumSchema(YesOrNoEnumValues).nullable().describe('是否内嵌'),
  isVisible: enumSchema(YesOrNoEnumValues).nullable().describe('是否显示'),
  remark: z.string().nullable().describe('备注'),
}), { id: 'SysMenuEntityExcludeRelationDto', description: '系统菜单（不含关联）' })

export type SysMenuEntityExcludeRelationDto = z.infer<typeof SysMenuEntityExcludeRelationDto>
