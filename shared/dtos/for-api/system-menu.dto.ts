/**
 * 系统菜单接口的请求 DTO：列表查询、新增与修改。
 *
 * 菜单按树形维护，parentId 为空表示顶级菜单。
 */
import { z } from 'zod'
import { MenuTypeEnumValues, YesOrNoEnumValues } from '~shared/enums'
import { enumValuesSchema, optionalEnumValuesSchema, optionalString, requiredString, uuid7Schema } from '../validators'

/**
 * 菜单列表查询请求，不分页，按名称 / 标识 / 可用状态过滤
 */
export const FindSystemMenuListReqDto = z.object({
  menuName: optionalString().describe('菜单名称'),
  menuKey: optionalString().describe('菜单标识'),
  isAvailable: optionalEnumValuesSchema(YesOrNoEnumValues, '可用状态枚举值不正确').describe('是否可用'),
}).meta({ id: 'FindSystemMenuListReqDto' })

export type FindSystemMenuListReqDto = z.infer<typeof FindSystemMenuListReqDto>

/**
 * 新增菜单请求，parentId 为空表示顶级菜单
 */
export const CreateSystemMenuReqDto = z.object({
  parentId: uuid7Schema('父菜单ID格式不正确').optional().describe('父菜单ID'),
  menuKey: requiredString('菜单标识不能为空').describe('菜单标识'),
  menuName: requiredString('菜单名称不能为空').describe('菜单名称'),
  menuType: enumValuesSchema(MenuTypeEnumValues, '菜单类型枚举值不正确', '菜单类型不能为空').describe('菜单类型'),
  orderNum: z.coerce.number({ error: '菜单排序不能为空' })
    .int('菜单排序必须是整数')
    .describe('菜单排序'),
  path: optionalString().describe('路由地址'),
  component: optionalString().describe('组件'),
  redirect: optionalString().describe('重定向'),
  icon: optionalString().describe('图标'),
  isAvailable: optionalEnumValuesSchema(YesOrNoEnumValues, '是否可用枚举值不正确').describe('是否可用'),
  isFrame: optionalEnumValuesSchema(YesOrNoEnumValues, '是否外链枚举值不正确').describe('是否外链'),
  isCache: optionalEnumValuesSchema(YesOrNoEnumValues, '是否缓存枚举值不正确').describe('是否缓存'),
  isVisible: optionalEnumValuesSchema(YesOrNoEnumValues, '是否显示枚举值不正确').describe('是否显示'),
  remark: optionalString().describe('备注'),
}).meta({ id: 'CreateSystemMenuReqDto' })

export type CreateSystemMenuReqDto = z.infer<typeof CreateSystemMenuReqDto>

/**
 * 修改菜单请求，在新增字段基础上补充主键
 */
export const UpdateSystemMenuReqDto = CreateSystemMenuReqDto.extend({
  id: uuid7Schema('ID格式不正确').describe('ID'),
}).meta({ id: 'UpdateSystemMenuReqDto' })

export type UpdateSystemMenuReqDto = z.infer<typeof UpdateSystemMenuReqDto>
