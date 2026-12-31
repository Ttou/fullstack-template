/**
 * 字典类型接口的 DTO：分页查询、增删改、按类型查字典项与导入结果。
 */
import { z } from 'zod'
import { SysDictDataEntityDto, SysDictTypeEntityDto } from '~shared/dtos/for-db'
import { YesOrNoEnumValues } from '~shared/enums'
import { PageReqDto, pageResSchema } from '../page.dto'
import { optionalDateStringSchema, optionalEnumValuesSchema, optionalString, requiredString, uuid7Schema } from '../validators'
import { ImportResultDto } from './import-result.dto'

export const FindSystemDictTypePageReqDto = PageReqDto.extend({
  dictName: optionalString().describe('字典名称'),
  dictType: optionalString().describe('字典类型'),
  isAvailable: optionalEnumValuesSchema(YesOrNoEnumValues, '可用状态枚举值不正确').describe('可用状态'),
  beginTime: optionalDateStringSchema('开始时间格式不正确').describe('开始时间'),
  endTime: optionalDateStringSchema('结束时间格式不正确').describe('结束时间'),
}).meta({ id: 'FindSystemDictTypePageReqDto' })

export type FindSystemDictTypePageReqDto = z.infer<typeof FindSystemDictTypePageReqDto>

export const FindSystemDictTypePageResDto = pageResSchema(SysDictTypeEntityDto)
  .meta({ id: 'FindSystemDictTypePageResDto', description: '字典类型分页响应' })

export type FindSystemDictTypePageResDto = z.infer<typeof FindSystemDictTypePageResDto>

export const CreateSystemDictTypeReqDto = z.object({
  dictName: requiredString('字典名称不能为空').describe('字典名称'),
  dictType: requiredString('字典类型不能为空').describe('字典类型'),
  isAvailable: optionalEnumValuesSchema(YesOrNoEnumValues, '可用状态枚举值不正确').describe('可用状态'),
  remark: optionalString().describe('备注'),
}).meta({ id: 'CreateSystemDictTypeReqDto' })

export type CreateSystemDictTypeReqDto = z.infer<typeof CreateSystemDictTypeReqDto>

export const UpdateSystemDictTypeReqDto = CreateSystemDictTypeReqDto.extend({
  id: uuid7Schema('ID格式不正确').describe('ID'),
}).meta({ id: 'UpdateSystemDictTypeReqDto' })

export type UpdateSystemDictTypeReqDto = z.infer<typeof UpdateSystemDictTypeReqDto>

export const FindSystemDictDetailByKeyReqDto = z.object({
  dictType: requiredString('字典类型不能为空').describe('字典类型'),
})

export type FindSystemDictDetailByKeyReqDto = z.infer<typeof FindSystemDictDetailByKeyReqDto>

export const FindSystemDictDetailByKeyResDto = SysDictDataEntityDto.extend({})
  .meta({ id: 'FindSystemDictDetailByKeyResDto', description: '按字典类型查询字典数据响应' })

export type FindSystemDictDetailByKeyResDto = z.infer<typeof FindSystemDictDetailByKeyResDto>

/**
 * 导入系统字典类型响应传输对象
 */
export const ImportSystemDictTypeResDto = ImportResultDto.extend({})
  .meta({ id: 'ImportSystemDictTypeResDto', description: '导入系统字典类型响应' })

export type ImportSystemDictTypeResDto = z.infer<typeof ImportSystemDictTypeResDto>
