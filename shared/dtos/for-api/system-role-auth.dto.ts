/**
 * 角色授权用户的 DTO：已分配 / 未分配用户分页，以及批量分配与取消分配。
 */
import { z } from 'zod'
import { SysRoleEntityExcludeRelationDto, SysUserEntityNoPasswordDto } from '~shared/dtos/for-db'
import { PageReqDto, pageResSchema } from '../page.dto'
import { optionalString, uuid7ArraySchema, uuid7Schema } from '../validators'

export const FindAllocatedUserPageForRoleReqDto = PageReqDto.extend({
  id: uuid7Schema('ID格式不正确').describe('角色ID'),
  userName: optionalString().describe('用户名'),
  nickName: optionalString().describe('昵称'),
}).meta({ id: 'FindAllocatedUserPageForRoleReqDto' })

export type FindAllocatedUserPageForRoleReqDto = z.infer<typeof FindAllocatedUserPageForRoleReqDto>

export const FindUnallocatedUserPageForRoleReqDto = FindAllocatedUserPageForRoleReqDto.extend({})
  .meta({ id: 'FindUnallocatedUserPageForRoleReqDto' })

export type FindUnallocatedUserPageForRoleReqDto = z.infer<typeof FindUnallocatedUserPageForRoleReqDto>

export const AllocateUserForRoleReqDto = z.object({
  id: uuid7Schema('ID格式不正确').describe('角色ID'),
  ids: uuid7ArraySchema('ID格式不正确', 'ID数组不能为空').describe('用户ID数组'),
}).meta({ id: 'AllocateUserForRoleReqDto' })

export type AllocateUserForRoleReqDto = z.infer<typeof AllocateUserForRoleReqDto>

export const UnallocateUserForRoleReqDto = AllocateUserForRoleReqDto.extend({})
  .meta({ id: 'UnallocateUserForRoleReqDto' })

export type UnallocateUserForRoleReqDto = z.infer<typeof UnallocateUserForRoleReqDto>

/**
 * 带角色的用户分页项
 */
export const SysUserEntityWithRolesDto = SysUserEntityNoPasswordDto.extend({
  roles: z.array(SysRoleEntityExcludeRelationDto).describe('角色列表'),
}).meta({ id: 'SysUserEntityWithRolesDto', description: '带角色的用户分页项' })

export type SysUserEntityWithRolesDto = z.infer<typeof SysUserEntityWithRolesDto>

export const FindAllocatedUserPageForRoleResDto = pageResSchema(SysUserEntityWithRolesDto)
  .meta({ id: 'FindAllocatedUserPageForRoleResDto', description: '已分配用户分页响应' })

export type FindAllocatedUserPageForRoleResDto = z.infer<typeof FindAllocatedUserPageForRoleResDto>

export const FindUnallocatedUserPageForRoleResDto = FindAllocatedUserPageForRoleResDto.extend({})
  .meta({ id: 'FindUnallocatedUserPageForRoleResDto', description: '未分配用户分页响应' })

export type FindUnallocatedUserPageForRoleResDto = z.infer<typeof FindUnallocatedUserPageForRoleResDto>
