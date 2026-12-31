/**
 * 系统部门接口的 DTO：列表查询、增删改与导入结果。
 */
import { z } from 'zod'
import { YesOrNoEnumValues } from '~shared/enums'
import { optionalEnumValuesSchema, optionalString, requiredString, uuid7Schema } from '../validators'
import { ImportResultDto } from './import-result.dto'

export const FindSystemDeptListReqDto = z.object({
  deptName: optionalString().describe('部门名称'),
  deptKey: optionalString().describe('部门标识'),
  isAvailable: optionalEnumValuesSchema(YesOrNoEnumValues, '可用状态枚举值不正确').describe('可用状态'),
}).meta({ id: 'FindSystemDeptListReqDto' })

export type FindSystemDeptListReqDto = z.infer<typeof FindSystemDeptListReqDto>

export const CreateSystemDeptReqDto = z.object({
  parentId: uuid7Schema('父部门ID格式不正确').optional().describe('父部门ID'),
  deptName: requiredString('部门名称不能为空').describe('部门名称'),
  deptKey: requiredString('部门标识不能为空').describe('部门标识'),
  leaderUserId: uuid7Schema('部门负责人 ID 格式不正确').optional().describe('部门负责人用户 ID'),
  isAvailable: optionalEnumValuesSchema(YesOrNoEnumValues, '可用状态枚举值不正确').describe('可用状态'),
  remark: optionalString().describe('备注'),
}).meta({ id: 'CreateSystemDeptReqDto' })

export type CreateSystemDeptReqDto = z.infer<typeof CreateSystemDeptReqDto>

export const UpdateSystemDeptReqDto = CreateSystemDeptReqDto.extend({
  id: uuid7Schema('ID格式不正确').describe('ID'),
}).meta({ id: 'UpdateSystemDeptReqDto' })

export type UpdateSystemDeptReqDto = z.infer<typeof UpdateSystemDeptReqDto>

/**
 * 导入系统部门响应传输对象
 */
export const ImportSystemDeptResDto = ImportResultDto.extend({})
  .meta({ id: 'ImportSystemDeptResDto', description: '导入系统部门响应' })

export type ImportSystemDeptResDto = z.infer<typeof ImportSystemDeptResDto>
