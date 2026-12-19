import type { IYesOrNoEnum } from '~shared/enums'
import type { ILowcodeFormSchema, ILowcodeFormValue, ILowcodeListSchema, ILowcodePageApiConfig, ILowcodePageDialogConfig } from '~shared/types'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsBoolean, IsNotEmpty, IsObject, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator'
import { SysLowcodeDesignEntityDto, SysLowcodeFormEntityDto } from '~shared/dtos/for-db'
import { YesOrNoEnumMap, YesOrNoEnumValues } from '~shared/enums'
import { PageReqDto, PageResDto } from '../page.dto'
import { IsEnumValues } from '../validators'

/**
 * 页面设计分页查询
 */
export class FindLowcodeDesignPageReqDto extends PageReqDto {
  @ApiPropertyOptional({ description: '页面名称' })
  @IsOptional()
  @IsString()
  designName?: string

  @ApiPropertyOptional({ description: '页面标识' })
  @IsOptional()
  @IsString()
  designKey?: string

  @ApiPropertyOptional({ description: '是否启用', enum: YesOrNoEnumMap })
  @IsOptional()
  @IsEnumValues(YesOrNoEnumValues, { message: '启用状态枚举值不正确' })
  isAvailable?: IYesOrNoEnum
}

/**
 * 页面设计列表摘要：不返回表单 / 列表配置，详情接口再取全量
 */
export class LowcodeDesignSummaryDto {
  @ApiProperty({ description: 'ID' })
  id!: string

  @ApiProperty({ description: '页面标识' })
  designKey!: string

  @ApiProperty({ description: '页面名称' })
  designName!: string

  @ApiProperty({ description: '版本号' })
  version!: number

  @ApiProperty({ description: '是否启用', enum: YesOrNoEnumMap })
  isAvailable!: IYesOrNoEnum

  @ApiProperty({ description: '备注', type: String, nullable: true })
  remark!: string | null

  @ApiProperty({ description: '创建时间', type: Date })
  createdAt!: Date

  @ApiProperty({ description: '更新时间', type: Date })
  updatedAt!: Date
}

export class FindLowcodeDesignPageResDto extends PageResDto<LowcodeDesignSummaryDto> {
  @ApiProperty({
    description: '分页数据',
    type: () => [LowcodeDesignSummaryDto],
  })
  override data: LowcodeDesignSummaryDto[] = []
}

/**
 * 新增低代码页面设计
 */
export class CreateLowcodeDesignReqDto {
  @ApiProperty({ description: '页面标识' })
  @IsString()
  @IsNotEmpty({ message: '页面标识不能为空' })
  @MaxLength(64, { message: '页面标识不能超过 64 个字符' })
  designKey!: string

  @ApiProperty({ description: '页面名称' })
  @IsString()
  @IsNotEmpty({ message: '页面名称不能为空' })
  @MaxLength(64, { message: '页面名称不能超过 64 个字符' })
  designName!: string

  @ApiProperty({
    description: '表单配置（vxe-design 表单设计器产出）',
    type: Object,
  })
  @IsObject({ message: '表单配置必须是对象' })
  formSchema!: ILowcodeFormSchema

  @ApiProperty({
    description: '列表配置（vxe-design 列表设计器产出）',
    type: Object,
  })
  @IsObject({ message: '列表配置必须是对象' })
  listSchema!: ILowcodeListSchema

  @ApiPropertyOptional({
    description: '页面接口配置（命名接口与脚本）',
    type: Object,
  })
  @IsOptional()
  @IsObject({ message: '接口配置必须是对象' })
  apiConfig?: ILowcodePageApiConfig

  @ApiPropertyOptional({
    description: '页面弹窗配置（独立设计的弹窗内容与外观）',
    type: Object,
  })
  @IsOptional()
  @IsObject({ message: '弹窗配置必须是对象' })
  dialogConfig?: ILowcodePageDialogConfig

  @ApiPropertyOptional({ description: '备注' })
  @IsOptional()
  @IsString()
  @MaxLength(255, { message: '备注不能超过 255 字' })
  remark?: string

  @ApiPropertyOptional({ description: '是否启用' })
  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean
}

/**
 * 修改低代码页面设计
 */
export class UpdateLowcodeDesignReqDto extends CreateLowcodeDesignReqDto {
  @ApiProperty({ description: 'ID' })
  @IsUUID('7', { message: 'ID格式不正确' })
  id!: string
}

export class LowcodeDesignDetailResDto extends SysLowcodeDesignEntityDto {}

/**
 * 表单设计分页查询
 */
export class FindLowcodeFormPageReqDto extends PageReqDto {
  @ApiPropertyOptional({ description: '表单名称' })
  @IsOptional()
  @IsString()
  formName?: string

  @ApiPropertyOptional({ description: '表单标识' })
  @IsOptional()
  @IsString()
  formKey?: string

  @ApiPropertyOptional({ description: '是否启用', enum: YesOrNoEnumMap })
  @IsOptional()
  @IsEnumValues(YesOrNoEnumValues, { message: '启用状态枚举值不正确' })
  isAvailable?: IYesOrNoEnum
}

/**
 * 表单设计列表摘要：不返回 formSchema，详情接口再取全量
 */
export class LowcodeFormSummaryDto {
  @ApiProperty({ description: 'ID' })
  id!: string

  @ApiProperty({ description: '表单标识' })
  formKey!: string

  @ApiProperty({ description: '表单名称' })
  formName!: string

  @ApiProperty({ description: '版本号' })
  version!: number

  @ApiProperty({ description: '是否启用', enum: YesOrNoEnumMap })
  isAvailable!: IYesOrNoEnum

  @ApiProperty({ description: '备注', type: String, nullable: true })
  remark!: string | null

  @ApiProperty({ description: '创建时间', type: Date })
  createdAt!: Date

  @ApiProperty({ description: '更新时间', type: Date })
  updatedAt!: Date
}

export class FindLowcodeFormPageResDto extends PageResDto<LowcodeFormSummaryDto> {
  @ApiProperty({
    description: '分页数据',
    type: () => [LowcodeFormSummaryDto],
  })
  override data: LowcodeFormSummaryDto[] = []
}

/**
 * 新增低代码表单请求
 */
export class CreateLowcodeFormReqDto {
  @ApiProperty({ description: '表单标识' })
  @IsString()
  @IsNotEmpty({ message: '表单标识不能为空' })
  @MaxLength(64, { message: '表单标识不能超过 64 个字符' })
  formKey!: string

  @ApiProperty({ description: '表单名称' })
  @IsString()
  @IsNotEmpty({ message: '表单名称不能为空' })
  @MaxLength(64, { message: '表单名称不能超过 64 个字符' })
  formName!: string

  @ApiProperty({
    description: '表单配置（vxe-design 表单设计器产出）',
    type: Object,
  })
  @IsObject({ message: '表单配置必须是对象' })
  formSchema!: ILowcodeFormSchema

  @ApiPropertyOptional({
    description: '表单接口配置（命名接口与脚本）',
    type: Object,
  })
  @IsOptional()
  @IsObject({ message: '接口配置必须是对象' })
  apiConfig?: ILowcodePageApiConfig

  @ApiPropertyOptional({ description: '备注' })
  @IsOptional()
  @IsString()
  @MaxLength(255, { message: '备注不能超过 255 字' })
  remark?: string

  @ApiPropertyOptional({ description: '是否启用' })
  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean
}

/**
 * 修改低代码表单请求
 */
export class UpdateLowcodeFormReqDto extends CreateLowcodeFormReqDto {
  @ApiProperty({ description: 'ID' })
  @IsUUID('7', { message: 'ID格式不正确' })
  id!: string
}

export class LowcodeFormDetailResDto extends SysLowcodeFormEntityDto {}

export class LowcodeIdParamDto {
  @ApiProperty({ description: 'ID' })
  @IsUUID('7', { message: 'ID 格式不正确' })
  id!: string
}

/**
 * 低代码业务数据分页查询：filters 为列表设计里配置的查询字段值
 */
export class FindLowcodeRecordPageReqDto extends PageReqDto {
  @ApiProperty({ description: '所属页面设计 ID' })
  @IsUUID('7', { message: '页面设计 ID 格式不正确' })
  designId!: string

  @ApiPropertyOptional({
    description: '查询条件：键为表单字段，值为查询关键字',
    type: Object,
  })
  @IsOptional()
  @IsObject({ message: '查询条件必须是对象' })
  filters?: Record<string, unknown>
}

export class LowcodeRecordItemDto {
  @ApiProperty({ description: '记录 ID' })
  id!: string

  @ApiProperty({ description: '所属页面设计 ID' })
  designId!: string

  @ApiProperty({ description: '业务数据', type: Object })
  data!: ILowcodeFormValue

  @ApiProperty({ description: '创建时间', type: Date })
  createdAt!: Date

  @ApiProperty({ description: '更新时间', type: Date })
  updatedAt!: Date
}

export class FindLowcodeRecordPageResDto extends PageResDto<LowcodeRecordItemDto> {
  @ApiProperty({
    description: '分页数据',
    type: () => [LowcodeRecordItemDto],
  })
  override data: LowcodeRecordItemDto[] = []
}

export class CreateLowcodeRecordReqDto {
  @ApiProperty({ description: '所属页面设计 ID' })
  @IsUUID('7', { message: '页面设计 ID 格式不正确' })
  designId!: string

  @ApiProperty({ description: '业务数据，键为表单字段', type: Object })
  @IsObject({ message: '业务数据必须是对象' })
  data!: Record<string, unknown>
}

export class UpdateLowcodeRecordReqDto {
  @ApiProperty({ description: '记录 ID' })
  @IsUUID('7', { message: 'ID格式不正确' })
  id!: string

  @ApiProperty({ description: '业务数据，键为表单字段', type: Object })
  @IsObject({ message: '业务数据必须是对象' })
  data!: Record<string, unknown>
}
