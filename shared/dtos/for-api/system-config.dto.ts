/**
 * 系统参数接口的 DTO：按 key 查询、分页查询、新增、修改与导入结果。
 */
import { z } from 'zod'
import { SysConfigEntityDto } from '~shared/dtos/for-db'
import { YesOrNoEnumValues } from '~shared/enums'
import { PageReqDto, pageResSchema } from '../page.dto'
import { optionalDateStringSchema, optionalEnumValuesSchema, optionalString, requiredString, uuid7Schema } from '../validators'
import { ImportResultDto } from './import-result.dto'

export const FindSystemConfigByKeyReqDto = z.object({
  configKey: requiredString('参数键名不能为空').describe('参数键名'),
})

export type FindSystemConfigByKeyReqDto = z.infer<typeof FindSystemConfigByKeyReqDto>

export const FindSystemConfigPageReqDto = PageReqDto.extend({
  configName: optionalString().describe('参数名称'),
  configKey: optionalString().describe('参数标识'),
  isBuiltin: optionalEnumValuesSchema(YesOrNoEnumValues, '内置参数枚举值不正确').describe('是否内置参数'),
  isAvailable: optionalEnumValuesSchema(YesOrNoEnumValues, '可用状态枚举值不正确').describe('是否可用'),
  beginTime: optionalDateStringSchema('开始时间格式不正确').describe('开始时间'),
  endTime: optionalDateStringSchema('结束时间格式不正确').describe('结束时间'),
}).meta({ id: 'FindSystemConfigPageReqDto' })

export type FindSystemConfigPageReqDto = z.infer<typeof FindSystemConfigPageReqDto>

export const FindSystemConfigPageResDto = pageResSchema(SysConfigEntityDto)
  .meta({ id: 'FindSystemConfigPageResDto', description: '系统配置分页响应' })

export type FindSystemConfigPageResDto = z.infer<typeof FindSystemConfigPageResDto>

export const CreateSystemConfigReqDto = z.object({
  configName: requiredString('参数名称不能为空').describe('参数名称'),
  configKey: requiredString('参数标识不能为空').describe('参数标识'),
  configValue: requiredString('参数键值不能为空').describe('参数键值'),
  isBuiltin: optionalEnumValuesSchema(YesOrNoEnumValues, '内置参数枚举值不正确').describe('是否内置参数'),
  isAvailable: optionalEnumValuesSchema(YesOrNoEnumValues, '可用状态枚举值不正确').describe('是否可用'),
  remark: optionalString().describe('备注'),
}).meta({ id: 'CreateSystemConfigReqDto' })

export type CreateSystemConfigReqDto = z.infer<typeof CreateSystemConfigReqDto>

export const UpdateSystemConfigReqDto = CreateSystemConfigReqDto.extend({
  id: uuid7Schema('ID格式不正确').describe('ID'),
}).meta({ id: 'UpdateSystemConfigReqDto' })

export type UpdateSystemConfigReqDto = z.infer<typeof UpdateSystemConfigReqDto>

/**
 * 导入系统配置响应传输对象
 */
export const ImportSystemConfigResDto = ImportResultDto.extend({})
  .meta({ id: 'ImportSystemConfigResDto', description: '导入系统配置响应' })

export type ImportSystemConfigResDto = z.infer<typeof ImportSystemConfigResDto>
