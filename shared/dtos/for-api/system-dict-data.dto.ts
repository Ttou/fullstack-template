/**
 * 字典数据接口的 DTO：列表查询、增删改与导入结果。
 */
import { z } from 'zod'
import { YesOrNoEnumValues } from '~shared/enums'
import { optionalEnumValuesSchema, optionalString, requiredString, uuid7Schema } from '../validators'
import { ImportResultDto } from './import-result.dto'

export const FindSystemDictDataListReqDto = z.object({
  dictType: requiredString('字典类型不能为空').describe('字典类型'),
  dictLabel: optionalString().describe('字典标签'),
  isAvailable: optionalEnumValuesSchema(YesOrNoEnumValues, '可用状态枚举值不正确').describe('是否可用'),
}).meta({ id: 'FindSystemDictDataListReqDto' })

export type FindSystemDictDataListReqDto = z.infer<typeof FindSystemDictDataListReqDto>

export const CreateSystemDictDataReqDto = z.object({
  dictLabel: requiredString('字典标签不能为空').describe('字典标签'),
  dictValue: requiredString('字典值不能为空').describe('字典值'),
  dictType: requiredString('字典类型不能为空').describe('字典类型'),
  isAvailable: optionalEnumValuesSchema(YesOrNoEnumValues, '可用状态枚举值不正确').describe('是否可用'),
  remark: optionalString().describe('备注'),
}).meta({ id: 'CreateSystemDictDataReqDto' })

export type CreateSystemDictDataReqDto = z.infer<typeof CreateSystemDictDataReqDto>

export const UpdateSystemDictDataReqDto = CreateSystemDictDataReqDto.extend({
  id: uuid7Schema('ID格式不正确').describe('ID'),
}).meta({ id: 'UpdateSystemDictDataReqDto' })

export type UpdateSystemDictDataReqDto = z.infer<typeof UpdateSystemDictDataReqDto>

/**
 * 导入系统字典数据响应传输对象
 */
export const ImportSystemDictDataResDto = ImportResultDto.extend({})
  .meta({ id: 'ImportSystemDictDataResDto', description: '导入系统字典数据响应' })

export type ImportSystemDictDataResDto = z.infer<typeof ImportSystemDictDataResDto>
