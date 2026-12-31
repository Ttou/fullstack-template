/**
 * 当前用户接口的 DTO：个人信息、密码、角色菜单、通知公告与收件箱。
 */
import { z } from 'zod'
import { SysDeptEntityExcludeRelationDto, SysMenuEntityExcludeRelationDto, SysNoticeEntityDto, SysRoleEntityExcludeRelationDto, SysUserEntityNoPasswordDto } from '~shared/dtos/for-db'
import { NoticeTypeEnumValues } from '~shared/enums'
import { PageReqDto, pageResSchema } from '../page.dto'
import { optionalEmailSchema, optionalEnumValuesSchema, optionalPhoneSchema, optionalString, passwordSchema, requiredString, uuid7Schema } from '../validators'

/**
 * 更新当前用户密码请求体
 */
export const UpdateCurrentUserPasswordReqDto = z.object({
  oldPassword: requiredString('旧密码不能为空').describe('旧密码'),
  newPassword: passwordSchema('新密码不能为空').describe('新密码'),
  confirmPassword: z.string({ error: '两次密码不一致' }).describe('确认密码'),
}).refine(data => data.confirmPassword === data.newPassword, {
  path: ['confirmPassword'],
  error: '两次密码不一致',
}).meta({ id: 'UpdateCurrentUserPasswordReqDto' })

export type UpdateCurrentUserPasswordReqDto = z.infer<typeof UpdateCurrentUserPasswordReqDto>

/**
 * 更新当前用户个人信息请求体
 */
export const UpdateCurrentUserProfileReqDto = z.object({
  nickName: optionalString().describe('昵称'),
  sex: optionalString().describe('性别'),
  phone: optionalPhoneSchema('手机号码格式不正确').describe('手机号码'),
  email: optionalEmailSchema('邮箱格式不正确').describe('邮箱'),
  avatar: optionalString().describe('头像'),
}).meta({ id: 'UpdateCurrentUserProfileReqDto' })

export type UpdateCurrentUserProfileReqDto = z.infer<typeof UpdateCurrentUserProfileReqDto>

/**
 * 校验当前用户密码请求体（锁屏解锁）
 */
export const VerifyCurrentUserPasswordReqDto = z.object({
  password: requiredString('密码不能为空').describe('密码'),
}).meta({ id: 'VerifyCurrentUserPasswordReqDto' })

export type VerifyCurrentUserPasswordReqDto = z.infer<typeof VerifyCurrentUserPasswordReqDto>

/**
 * 当前用户的角色（含菜单）
 */
const SysRoleEntityWithMenusRelationDto = SysRoleEntityExcludeRelationDto.extend({
  menus: z.array(SysMenuEntityExcludeRelationDto).describe('菜单列表'),
}).meta({ id: 'SysRoleEntityWithMenusRelationDto', description: '当前用户的角色（含菜单）' })

/**
 * 当前用户信息响应传输对象
 */
export const CurrentUserGetInfoResDto = SysUserEntityNoPasswordDto.extend({
  roles: z.array(SysRoleEntityWithMenusRelationDto).describe('角色列表'),
  depts: z.array(SysDeptEntityExcludeRelationDto).describe('部门列表'),
  passwordExpired: z.boolean().describe('密码是否已过期，需先修改密码'),
}).meta({ id: 'CurrentUserGetInfoResDto', description: '当前用户信息响应' })

export type CurrentUserGetInfoResDto = z.infer<typeof CurrentUserGetInfoResDto>

/**
 * 当前用户个人信息响应传输对象
 */
export const CurrentUserGetProfileResDto = SysUserEntityNoPasswordDto.extend({})
  .meta({ id: 'CurrentUserGetProfileResDto', description: '当前用户个人信息响应' })

export type CurrentUserGetProfileResDto = z.infer<typeof CurrentUserGetProfileResDto>

/**
 * 当前用户可见的公告（含已读状态）
 */
export const CurrentUserNoticeItemDto = SysNoticeEntityDto.extend({
  isRead: z.boolean().describe('当前用户是否已读'),
}).meta({ id: 'CurrentUserNoticeItemDto', description: '当前用户可见的公告（含已读状态）' })

export type CurrentUserNoticeItemDto = z.infer<typeof CurrentUserNoticeItemDto>

/**
 * 头部通知角标响应传输对象
 */
export const CurrentUserFindNoticesResDto = z.object({
  total: z.number().describe('公告总数'),
  unreadTotal: z.number().describe('未读公告数'),
  data: z.array(CurrentUserNoticeItemDto).describe('公告列表'),
}).meta({ id: 'CurrentUserFindNoticesResDto', description: '头部通知角标响应' })

export type CurrentUserFindNoticesResDto = z.infer<typeof CurrentUserFindNoticesResDto>

/**
 * 收件箱分页请求
 */
export const FindCurrentUserNoticePageReqDto = PageReqDto.extend({
  noticeTitle: optionalString().describe('公告标题'),
  noticeType: optionalEnumValuesSchema(NoticeTypeEnumValues, '公告类型枚举值不正确').describe('公告类型'),
  isRead: z.boolean().optional().describe('是否已读'),
}).meta({ id: 'FindCurrentUserNoticePageReqDto' })

export type FindCurrentUserNoticePageReqDto = z.infer<typeof FindCurrentUserNoticePageReqDto>

/**
 * 收件箱分页响应
 */
export const FindCurrentUserNoticePageResDto = pageResSchema(CurrentUserNoticeItemDto).extend({
  unreadTotal: z.number().describe('未读公告数'),
}).meta({ id: 'FindCurrentUserNoticePageResDto', description: '收件箱分页响应' })

export type FindCurrentUserNoticePageResDto = z.infer<typeof FindCurrentUserNoticePageResDto>

/**
 * 标记通知已读请求
 */
export const ReadCurrentUserNoticesReqDto = z.object({
  ids: z.array(uuid7Schema('通知ID格式不正确'), { error: '请选择要标记的通知' })
    .default([])
    .describe('通知ID列表'),
  all: z.boolean().default(false).describe('是否标记全部已读'),
}).superRefine((value, ctx) => {
  if (!value.all && value.ids.length === 0) {
    ctx.addIssue({
      code: 'custom',
      path: ['ids'],
      message: '请选择要标记的通知',
    })
  }
}).meta({ id: 'ReadCurrentUserNoticesReqDto' })

export type ReadCurrentUserNoticesReqDto = z.infer<typeof ReadCurrentUserNoticesReqDto>

/**
 * 标记通知已读响应
 */
export const ReadCurrentUserNoticesResDto = z.object({
  unreadTotal: z.number().describe('未读公告数'),
}).meta({ id: 'ReadCurrentUserNoticesResDto', description: '标记通知已读响应' })

export type ReadCurrentUserNoticesResDto = z.infer<typeof ReadCurrentUserNoticesResDto>
