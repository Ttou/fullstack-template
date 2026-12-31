/**
 * 角色菜单授权接口的 DTO：分配菜单与查询已分配菜单。
 */
import { z } from 'zod'
import { uuid7ArraySchema, uuid7Schema } from '../validators'

/**
 * 为角色分配菜单请求：以 menuIds 全量覆盖该角色已有授权
 */
export const AssignMenuForRoleReqDto = z.object({
  id: uuid7Schema('ID格式不正确').describe('角色ID'),
  menuIds: uuid7ArraySchema('ID格式不正确', 'ID数组不能为空').describe('菜单ID数组'),
}).meta({ id: 'AssignMenuForRoleReqDto' })

export type AssignMenuForRoleReqDto = z.infer<typeof AssignMenuForRoleReqDto>

/**
 * 查询角色已分配菜单请求
 */
export const FindAssignedMenuForRoleReqDto = z.object({
  id: uuid7Schema('ID格式不正确').describe('角色ID'),
}).meta({ id: 'FindAssignedMenuForRoleReqDto' })

export type FindAssignedMenuForRoleReqDto = z.infer<typeof FindAssignedMenuForRoleReqDto>
