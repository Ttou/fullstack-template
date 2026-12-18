import type { IApprovalFlowGraph, IApprovalFormSchema } from '~shared/types'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator'
import { SysApprovalTemplateEntityDto, SysApprovalTemplateNodeEntityDto } from '~shared/dtos/for-db'
import { YesOrNoEnumMap } from '~shared/enums'
import { PageReqDto, PageResDto } from '../page.dto'

/**
 * 模板分页查询请求
 */
export class FindApprovalTemplatePageReqDto extends PageReqDto {
  @ApiPropertyOptional({ description: '模板名称' })
  @IsOptional()
  @IsString()
  templateName?: string

  @ApiPropertyOptional({ description: '模板标识' })
  @IsOptional()
  @IsString()
  templateKey?: string

  @ApiPropertyOptional({ description: '分类' })
  @IsOptional()
  @IsString()
  category?: string
}

/**
 * 模板列表摘要：不返回 formSchema / ccUserIds / 周期配置，详情接口再取全量
 */
export class ApprovalTemplateSummaryDto {
  @ApiProperty({ description: '模板 ID' })
  id!: string

  @ApiProperty({ description: '模板标识' })
  templateKey!: string

  @ApiProperty({ description: '模板名称' })
  templateName!: string

  @ApiProperty({ description: '分类' })
  category!: string

  @ApiProperty({ description: '图标', type: String, nullable: true })
  icon!: string | null

  @ApiProperty({ description: '版本号' })
  version!: number

  @ApiProperty({ description: '来源表单 ID', type: String, nullable: true })
  formId!: string | null

  @ApiProperty({ description: '来源表单名称', type: String, nullable: true })
  formName!: string | null

  @ApiProperty({ description: '来源表单标识', type: String, nullable: true })
  formKey!: string | null

  @ApiProperty({ description: '模板使用的表单版本', type: Number, nullable: true })
  formVersion!: number | null

  @ApiProperty({ description: '来源表单当前最新版本', type: Number, nullable: true })
  latestFormVersion!: number | null

  @ApiProperty({ description: '所引用表单是否已更新' })
  formOutdated!: boolean

  @ApiProperty({ description: '是否启用', enum: YesOrNoEnumMap })
  isAvailable!: string

  @ApiProperty({ description: '备注', type: String, nullable: true })
  remark!: string | null

  @ApiProperty({ description: '创建时间', type: Date })
  createdAt!: Date

  @ApiProperty({ description: '更新时间', type: Date })
  updatedAt!: Date
}

export class FindApprovalTemplatePageResDto extends PageResDto<ApprovalTemplateSummaryDto> {
  @ApiProperty({
    description: '分页数据',
    type: () => [ApprovalTemplateSummaryDto],
  })
  override data: ApprovalTemplateSummaryDto[] = []
}

/**
 * 新增审批模板请求
 */
export class CreateApprovalTemplateReqDto {
  @ApiProperty({ description: '模板标识' })
  @IsString()
  @IsNotEmpty({ message: '模板标识不能为空' })
  @MaxLength(64, { message: '模板标识不能超过 64 个字符' })
  templateKey!: string

  @ApiProperty({ description: '模板名称' })
  @IsString()
  @IsNotEmpty({ message: '模板名称不能为空' })
  @MaxLength(64, { message: '模板名称不能超过 64 个字符' })
  templateName!: string

  @ApiProperty({ description: '分类' })
  @IsString()
  @IsNotEmpty({ message: '分类不能为空' })
  @MaxLength(32, { message: '分类不能超过 32 个字符' })
  category!: string

  @ApiPropertyOptional({ description: '图标' })
  @IsOptional()
  @IsString()
  @MaxLength(64, { message: '图标不能超过 64 个字符' })
  icon?: string

  @ApiPropertyOptional({ description: '表单设计 ID（下拉选择的低代码表单）' })
  @IsOptional()
  @IsUUID('7', { message: '表单 ID 格式不正确' })
  formId?: string

  @ApiPropertyOptional({
    description: '表单配置（兼容未传 formId 的旧调用；传 formId 时以服务端表单配置为准）',
    type: Object,
  })
  @IsOptional()
  @IsObject({ message: '表单配置必须是对象' })
  formSchema?: IApprovalFormSchema

  @ApiPropertyOptional({
    description: '流程图（流程设计器产出），服务端据此归一化审批节点，是运行时推进的唯一依据',
    type: Object,
  })
  @IsObject({ message: '流程图必须是对象' })
  flowGraph!: IApprovalFlowGraph

  @ApiPropertyOptional({ description: '备注' })
  @IsOptional()
  @IsString()
  @MaxLength(255, { message: '备注不能超过 255 字' })
  remark?: string

  @ApiPropertyOptional({
    description: '抄送人用户 ID（只知会，不参与审批）',
    type: 'array',
    items: { type: 'string' },
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50, { message: '抄送人不能超过 50 个' })
  @IsString({ each: true })
  ccUserIds?: string[]

  @ApiPropertyOptional({ description: '是否启用' })
  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean

  @ApiPropertyOptional({ description: '是否启用周期性发起' })
  @IsOptional()
  @IsBoolean()
  periodicEnabled?: boolean

  @ApiPropertyOptional({ description: '周期性发起 cron（5 或 6 段，秒可省略）' })
  @IsOptional()
  @IsString()
  @MaxLength(64, { message: 'cron 不能超过 64 个字符' })
  periodicCron?: string

  @ApiPropertyOptional({ description: '周期性发起人用户 ID' })
  @IsOptional()
  @IsUUID('7', { message: '周期性发起人 ID 格式不正确' })
  periodicApplicantId?: string
}

/**
 * 修改审批模板请求
 */
export class UpdateApprovalTemplateReqDto extends CreateApprovalTemplateReqDto {
  @ApiProperty({ description: 'ID' })
  @IsUUID('7', { message: 'ID格式不正确' })
  id!: string
}

/**
 * 模板详情：模板 + 节点
 */
export class ApprovalTemplateDetailResDto extends SysApprovalTemplateEntityDto {
  @ApiProperty({
    description: '审批节点',
    type: () => [SysApprovalTemplateNodeEntityDto],
  })
  nodes!: SysApprovalTemplateNodeEntityDto[]
}
