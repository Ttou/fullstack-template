/**
 * 系统岗位接口的 DTO：分页查询、增删改与导入结果。
 */
import { z } from 'zod'
import { SysPostEntityExcludeRelationDto } from '~shared/dtos/for-db'
import { YesOrNoEnumValues } from '~shared/enums'
import { PageReqDto, pageResSchema } from '../page.dto'
import { optionalDateStringSchema, optionalEnumValuesSchema, optionalString, requiredString, uuid7Schema } from '../validators'
import { ImportResultDto } from './import-result.dto'

export const FindSystemPostPageReqDto = PageReqDto.extend({
  postKey: optionalString().describe('岗位标识'),
  postName: optionalString().describe('岗位名称'),
  isAvailable: optionalEnumValuesSchema(YesOrNoEnumValues, '可用状态枚举值不正确').describe('是否可用'),
  beginTime: optionalDateStringSchema('开始时间格式不正确').describe('开始时间'),
  endTime: optionalDateStringSchema('结束时间格式不正确').describe('结束时间'),
}).meta({ id: 'FindSystemPostPageReqDto' })

export type FindSystemPostPageReqDto = z.infer<typeof FindSystemPostPageReqDto>

export const FindSystemPostPageResDto = pageResSchema(SysPostEntityExcludeRelationDto)
  .meta({ id: 'FindSystemPostPageResDto', description: '岗位分页响应' })

export type FindSystemPostPageResDto = z.infer<typeof FindSystemPostPageResDto>

export const CreateSystemPostReqDto = z.object({
  postName: requiredString('岗位名称不能为空').describe('岗位名称'),
  postKey: requiredString('岗位标识不能为空').describe('岗位标识'),
  isAvailable: optionalEnumValuesSchema(YesOrNoEnumValues, '可用状态枚举值不正确').describe('是否可用'),
  remark: optionalString().describe('备注'),
}).meta({ id: 'CreateSystemPostReqDto' })

export type CreateSystemPostReqDto = z.infer<typeof CreateSystemPostReqDto>

export const UpdateSystemPostReqDto = CreateSystemPostReqDto.extend({
  id: uuid7Schema('ID格式不正确').describe('ID'),
}).meta({ id: 'UpdateSystemPostReqDto' })

export type UpdateSystemPostReqDto = z.infer<typeof UpdateSystemPostReqDto>

/**
 * 导入系统岗位响应传输对象
 */
export const ImportSystemPostResDto = ImportResultDto.extend({})
  .meta({ id: 'ImportSystemPostResDto', description: '导入系统岗位响应' })

export type ImportSystemPostResDto = z.infer<typeof ImportSystemPostResDto>
