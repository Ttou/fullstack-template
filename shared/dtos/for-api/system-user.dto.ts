/**
 * 系统用户接口的 DTO：分页查询、增删改、重置密码、状态切换与导入结果。
 */
import { z } from 'zod'
import { SysDeptEntityExcludeRelationDto, SysPostEntityExcludeRelationDto, SysRoleEntityExcludeRelationDto, SysUserEntityNoPasswordDto } from '~shared/dtos/for-db'
import { YesOrNoEnumValues } from '~shared/enums'
import { PageReqDto, pageResSchema } from '../page.dto'
import { enumValuesSchema, optionalEmailSchema, optionalEnumValuesSchema, optionalPhoneSchema, optionalString, passwordSchema, requiredString, uuid7Schema } from '../validators'
import { ImportResultDto } from './import-result.dto'

export const FindSystemUserPageReqDto = PageReqDto.extend({
  userName: optionalString().describe('用户名'),
  nickName: optionalString().describe('昵称'),
  phone: optionalPhoneSchema('手机号码格式不正确').describe('手机号码'),
  email: optionalEmailSchema('邮箱格式不正确').describe('邮箱'),
  sex: optionalString().describe('性别'),
  isAvailable: optionalEnumValuesSchema(YesOrNoEnumValues, '可用状态枚举值不正确').describe('是否可用'),
  deptId: uuid7Schema('部门ID格式不正确').optional().describe('部门ID'),
}).meta({ id: 'FindSystemUserPageReqDto' })

export type FindSystemUserPageReqDto = z.infer<typeof FindSystemUserPageReqDto>

/**
 * 系统用户（含角色 / 部门 / 岗位，不含密码）
 */
export const SysUserEntityWithRelationsNoPasswordDto = SysUserEntityNoPasswordDto.extend({
  roles: z.array(SysRoleEntityExcludeRelationDto).describe('角色列表'),
  depts: z.array(SysDeptEntityExcludeRelationDto).describe('部门列表'),
  posts: z.array(SysPostEntityExcludeRelationDto).describe('岗位列表'),
}).meta({ id: 'SysUserEntityWithRelationsNoPasswordDto', description: '系统用户（含角色 / 部门 / 岗位，不含密码）' })

export type SysUserEntityWithRelationsNoPasswordDto = z.infer<typeof SysUserEntityWithRelationsNoPasswordDto>

export const FindSystemUserPageResDto = pageResSchema(SysUserEntityWithRelationsNoPasswordDto)
  .meta({ id: 'FindSystemUserPageResDto', description: '用户分页响应' })

export type FindSystemUserPageResDto = z.infer<typeof FindSystemUserPageResDto>

/**
 * 用户新增 / 编辑的公共字段
 *
 * 编辑不包含密码：创建时才做 bcrypt 加密，编辑表单也隐藏了密码字段。
 */
const SystemUserReqBaseDto = z.object({
  userName: requiredString('用户名不能为空').describe('用户名'),
  nickName: requiredString('昵称不能为空').describe('昵称'),
  sex: optionalString().describe('性别'),
  phone: optionalPhoneSchema('手机号码格式不正确').describe('手机号码'),
  email: optionalEmailSchema('邮箱格式不正确').describe('邮箱'),
  remark: optionalString().describe('备注'),
  isAvailable: optionalEnumValuesSchema(YesOrNoEnumValues, '可用状态枚举值不正确').describe('是否可用'),
  roleIds: z.array(uuid7Schema('角色ID格式不正确'))
    .default([])
    .describe('角色ID列表'),
  deptIds: z.array(uuid7Schema('部门ID格式不正确'))
    .default([])
    .describe('部门ID列表'),
  postIds: z.array(uuid7Schema('岗位ID格式不正确'))
    .default([])
    .describe('岗位ID列表'),
})

export const CreateSystemUserReqDto = SystemUserReqBaseDto.extend({
  password: passwordSchema('密码不能为空').describe('密码'),
}).meta({ id: 'CreateSystemUserReqDto' })

export type CreateSystemUserReqDto = z.infer<typeof CreateSystemUserReqDto>

/**
 * 编辑用户请求体
 *
 * 编辑不修改密码：创建时才做 bcrypt 加密，编辑表单也隐藏了密码字段，
 * 若沿用 create schema，未加密的值会被 service 直接 assign 到实体
 */
export const UpdateSystemUserReqDto = SystemUserReqBaseDto.extend({
  id: uuid7Schema('ID格式不正确').describe('ID'),
}).meta({ id: 'UpdateSystemUserReqDto' })

export type UpdateSystemUserReqDto = z.infer<typeof UpdateSystemUserReqDto>

/**
 * 重置用户密码请求体
 *
 * 由管理员发起，不需要旧密码；服务端重新 bcrypt 后写入
 */
export const ResetSystemUserPasswordReqDto = z.object({
  id: uuid7Schema('ID格式不正确').describe('ID'),
  password: passwordSchema('密码不能为空').describe('新密码'),
}).meta({ id: 'ResetSystemUserPasswordReqDto' })

export type ResetSystemUserPasswordReqDto = z.infer<typeof ResetSystemUserPasswordReqDto>

/**
 * 启用/禁用用户请求体
 */
export const UpdateSystemUserAvailableReqDto = z.object({
  id: uuid7Schema('ID格式不正确').describe('ID'),
  isAvailable: enumValuesSchema(YesOrNoEnumValues, '可用状态枚举值不正确', '是否可用不能为空').describe('是否可用'),
}).meta({ id: 'UpdateSystemUserAvailableReqDto' })

export type UpdateSystemUserAvailableReqDto = z.infer<typeof UpdateSystemUserAvailableReqDto>

/**
 * 导入系统用户响应传输对象
 */
export const ImportSystemUserResDto = ImportResultDto.extend({})
  .meta({ id: 'ImportSystemUserResDto', description: '导入系统用户响应' })

export type ImportSystemUserResDto = z.infer<typeof ImportSystemUserResDto>
