/**
 * 系统角色接口的 DTO：分页查询、增删改与导入结果。
 */
import { z } from 'zod'
import { SysDeptEntityExcludeRelationDto, SysRoleEntityExcludeRelationDto } from '~shared/dtos/for-db'
import { DataScopeEnum, DataScopeEnumValues, YesOrNoEnumValues } from '~shared/enums'
import { PageReqDto, pageResSchema } from '../page.dto'
import { enumValuesSchema, optionalDateStringSchema, optionalEnumValuesSchema, optionalString, requiredString, uuid7Schema } from '../validators'
import { ImportResultDto } from './import-result.dto'

export const FindSystemRolePageReqDto = PageReqDto.extend({
  roleName: optionalString().describe('角色名称'),
  roleKey: optionalString().describe('角色标识'),
  isAvailable: optionalEnumValuesSchema(YesOrNoEnumValues, '可用状态枚举值不正确').describe('是否可用'),
  beginTime: optionalDateStringSchema('开始时间格式不正确').describe('开始时间'),
  endTime: optionalDateStringSchema('结束时间格式不正确').describe('结束时间'),
}).meta({ id: 'FindSystemRolePageReqDto' })

export type FindSystemRolePageReqDto = z.infer<typeof FindSystemRolePageReqDto>

/**
 * 系统角色（含自定义数据范围部门）
 */
export const SysRoleEntityWithDeptsRelationDto = SysRoleEntityExcludeRelationDto.extend({
  depts: z.array(SysDeptEntityExcludeRelationDto).describe('自定义数据范围部门列表'),
}).meta({ id: 'SysRoleEntityWithDeptsRelationDto', description: '系统角色（含自定义数据范围部门）' })

export type SysRoleEntityWithDeptsRelationDto = z.infer<typeof SysRoleEntityWithDeptsRelationDto>

export const FindSystemRolePageResDto = pageResSchema(SysRoleEntityWithDeptsRelationDto)
  .meta({ id: 'FindSystemRolePageResDto', description: '角色分页响应' })

export type FindSystemRolePageResDto = z.infer<typeof FindSystemRolePageResDto>

export const CreateSystemRoleReqDto = z.object({
  roleName: requiredString('角色名称不能为空').describe('角色名称'),
  roleKey: requiredString('角色标识不能为空').describe('角色标识'),
  dataScope: enumValuesSchema(DataScopeEnumValues, '数据范围枚举值不正确')
    .default(DataScopeEnum.ALL)
    .describe('数据范围'),
  deptIds: z.array(uuid7Schema('部门ID格式不正确'))
    .default([])
    .describe('自定义数据范围部门ID列表'),
  isAvailable: optionalEnumValuesSchema(YesOrNoEnumValues, '可用状态枚举值不正确').describe('是否可用'),
  remark: optionalString().describe('备注'),
}).meta({ id: 'CreateSystemRoleReqDto' })

export type CreateSystemRoleReqDto = z.infer<typeof CreateSystemRoleReqDto>

export const UpdateSystemRoleReqDto = CreateSystemRoleReqDto.extend({
  id: uuid7Schema('ID格式不正确').describe('ID'),
}).meta({ id: 'UpdateSystemRoleReqDto' })

export type UpdateSystemRoleReqDto = z.infer<typeof UpdateSystemRoleReqDto>

/**
 * 导入系统角色响应传输对象
 */
export const ImportSystemRoleResDto = ImportResultDto.extend({})
  .meta({ id: 'ImportSystemRoleResDto', description: '导入系统角色响应' })

export type ImportSystemRoleResDto = z.infer<typeof ImportSystemRoleResDto>
