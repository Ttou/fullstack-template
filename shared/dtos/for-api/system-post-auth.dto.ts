/**
 * 岗位授权用户的 DTO：已分配 / 未分配用户分页，以及批量分配与取消分配。
 */
import { z } from 'zod'
import { SysPostEntityExcludeRelationDto, SysUserEntityNoPasswordDto } from '~shared/dtos/for-db'
import { PageReqDto, pageResSchema } from '../page.dto'
import { optionalString, uuid7ArraySchema, uuid7Schema } from '../validators'

export const FindAllocatedUserPageForPostReqDto = PageReqDto.extend({
  id: uuid7Schema('ID格式不正确').describe('岗位ID'),
  userName: optionalString().describe('用户名'),
  nickName: optionalString().describe('昵称'),
}).meta({ id: 'FindAllocatedUserPageForPostReqDto' })

export type FindAllocatedUserPageForPostReqDto = z.infer<typeof FindAllocatedUserPageForPostReqDto>

export const FindUnallocatedUserPageForPostReqDto = FindAllocatedUserPageForPostReqDto.extend({})
  .meta({ id: 'FindUnallocatedUserPageForPostReqDto' })

export type FindUnallocatedUserPageForPostReqDto = z.infer<typeof FindUnallocatedUserPageForPostReqDto>

export const AllocateUserForPostReqDto = z.object({
  id: uuid7Schema('ID格式不正确').describe('岗位ID'),
  ids: uuid7ArraySchema('ID格式不正确', 'ID数组不能为空').describe('用户ID数组'),
}).meta({ id: 'AllocateUserForPostReqDto' })

export type AllocateUserForPostReqDto = z.infer<typeof AllocateUserForPostReqDto>

export const UnallocateUserForPostReqDto = AllocateUserForPostReqDto.extend({})
  .meta({ id: 'UnallocateUserForPostReqDto' })

export type UnallocateUserForPostReqDto = z.infer<typeof UnallocateUserForPostReqDto>

/**
 * 带岗位的用户分页项
 */
export const SysUserEntityWithPostsDto = SysUserEntityNoPasswordDto.extend({
  posts: z.array(SysPostEntityExcludeRelationDto).describe('岗位列表'),
}).meta({ id: 'SysUserEntityWithPostsDto', description: '带岗位的用户分页项' })

export type SysUserEntityWithPostsDto = z.infer<typeof SysUserEntityWithPostsDto>

export const FindAllocatedUserPageForPostResDto = pageResSchema(SysUserEntityWithPostsDto)
  .meta({ id: 'FindAllocatedUserPageForPostResDto', description: '已分配用户分页响应' })

export type FindAllocatedUserPageForPostResDto = z.infer<typeof FindAllocatedUserPageForPostResDto>

export const FindUnallocatedUserPageForPostResDto = FindAllocatedUserPageForPostResDto.extend({})
  .meta({ id: 'FindUnallocatedUserPageForPostResDto', description: '未分配用户分页响应' })

export type FindUnallocatedUserPageForPostResDto = z.infer<typeof FindUnallocatedUserPageForPostResDto>
