import type { SysUserEntity } from '~db/entities/sys-user.entity'
import { z } from 'zod'
import { YesOrNoEnumValues } from '~shared/enums'
import { enumSchema } from '../validators'
import { BaseEntityDto } from './base.dto'
import { defineEntityDtoSchema } from './entity-constraint'

/**
 * 系统用户（不含关联）
 */
export const SysUserEntityExcludeRelationDto = defineEntityDtoSchema<SysUserEntity>()(BaseEntityDto.extend({
  userName: z.string().describe('账号'),
  nickName: z.string().describe('昵称'),
  password: z.string().describe('密码'),
  passwordUpdatedAt: z.date().nullable().describe('密码更新时间'),
  email: z.string().nullable().describe('邮箱'),
  phone: z.string().nullable().describe('手机号码'),
  sex: z.string().nullable().describe('性别'),
  avatar: z.string().nullable().describe('头像'),
  isAvailable: enumSchema(YesOrNoEnumValues).describe('是否可用'),
  isEmailVerified: enumSchema(YesOrNoEnumValues).describe('邮箱是否已验证'),
  isDelete: enumSchema(YesOrNoEnumValues).describe('是否删除'),
  remark: z.string().nullable().describe('备注'),
}), { id: 'SysUserEntityExcludeRelationDto', description: '系统用户（不含关联）' })

export type SysUserEntityExcludeRelationDto = z.infer<typeof SysUserEntityExcludeRelationDto>

const SysUserEntityNoPasswordShape = BaseEntityDto.extend({
  userName: z.string().describe('账号'),
  nickName: z.string().describe('昵称'),
  passwordUpdatedAt: z.date().nullable().describe('密码更新时间'),
  email: z.string().nullable().describe('邮箱'),
  phone: z.string().nullable().describe('手机号码'),
  sex: z.string().nullable().describe('性别'),
  avatar: z.string().nullable().describe('头像'),
  isAvailable: enumSchema(YesOrNoEnumValues).describe('是否可用'),
  isEmailVerified: enumSchema(YesOrNoEnumValues).describe('邮箱是否已验证'),
  isDelete: enumSchema(YesOrNoEnumValues).describe('是否删除'),
  remark: z.string().nullable().describe('备注'),
})

/**
 * 系统用户（不含关联、不含密码）
 */
export const SysUserEntityNoPasswordDto = defineEntityDtoSchema<SysUserEntity, 'password'>()(
  SysUserEntityNoPasswordShape,
  { id: 'SysUserEntityNoPasswordDto', description: '系统用户（不含关联、不含密码）' },
)

export type SysUserEntityNoPasswordDto = z.infer<typeof SysUserEntityNoPasswordDto>

/**
 * 系统用户分页项
 */
export const SysUserEntityNoRelationsNoPasswordDto = defineEntityDtoSchema<SysUserEntity, 'password'>()(
  SysUserEntityNoPasswordShape.extend({}),
  { id: 'SysUserEntityNoRelationsNoPasswordDto', description: '系统用户分页项' },
)

export type SysUserEntityNoRelationsNoPasswordDto = z.infer<typeof SysUserEntityNoRelationsNoPasswordDto>
