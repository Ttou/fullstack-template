import type { SysApprovalTemplateNodeEntity } from '~db/entities/sys-approval-template-node.entity'
import type { SysApprovalTemplateEntity } from '~db/entities/sys-approval-template.entity'
import type { IApprovalApproverTypeEnum, IApprovalMultiModeEnum, IYesOrNoEnum } from '~shared/enums'
import type { IApprovalFlowGraph, IApprovalFormSchema, IApprovalNodeCondition, ILowcodePageApiConfig } from '~shared/types'
import type { EntityDtoInstance } from './entity-constraint'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { ApprovalApproverTypeEnumValues, ApprovalMultiModeEnumValues, YesOrNoEnumMap } from '~shared/enums'
import { BaseEntityDto } from './base.dto'

/**
 * 审批模板
 */
export class SysApprovalTemplateEntityDto extends BaseEntityDto implements EntityDtoInstance<SysApprovalTemplateEntity> {
  @ApiProperty({ description: '模板标识' })
  templateKey!: string

  @ApiProperty({ description: '模板名称' })
  templateName!: string

  @ApiProperty({ description: '分类' })
  category!: string

  @ApiProperty({ description: '来源表单设计 ID', type: String, nullable: true })
  formId!: string | null

  @ApiProperty({ description: '来源表单版本号', type: Number, nullable: true })
  formVersion!: number | null

  @ApiProperty({ description: '图标', type: String, nullable: true })
  icon!: string | null

  @ApiProperty({
    description: '表单配置（vxe-design 设计器产出）',
    type: Object,
  })
  formSchema!: IApprovalFormSchema

  @ApiPropertyOptional({
    description: '接口配置快照（表单控件远程选项）',
    type: Object,
    nullable: true,
  })
  apiConfig?: ILowcodePageApiConfig | null

  @ApiProperty({
    description: '流程图（Vue Flow 设计器产出），为空时使用节点表',
    type: Object,
    nullable: true,
  })
  flowGraph!: IApprovalFlowGraph | null

  @ApiProperty({
    description: '抄送人用户 ID',
    type: 'array',
    items: { type: 'string' },
    nullable: true,
  })
  ccUserIds!: string[] | null

  @ApiProperty({ description: '版本号' })
  version!: number

  @ApiProperty({ description: '是否启用周期性发起', enum: YesOrNoEnumMap })
  periodicEnabled!: IYesOrNoEnum

  @ApiProperty({ description: '周期性发起 cron', type: String, nullable: true })
  periodicCron!: string | null

  @ApiProperty({ description: '周期性发起人用户 ID', type: String, nullable: true })
  periodicApplicantId!: string | null

  @ApiProperty({ description: '是否启用', enum: YesOrNoEnumMap })
  isAvailable!: IYesOrNoEnum

  @ApiProperty({ description: '是否删除', enum: YesOrNoEnumMap })
  isDelete!: IYesOrNoEnum

  @ApiProperty({ description: '备注', type: String, nullable: true })
  remark!: string | null
}

/**
 * 审批模板节点
 */
export class SysApprovalTemplateNodeEntityDto extends BaseEntityDto implements EntityDtoInstance<SysApprovalTemplateNodeEntity> {
  @ApiProperty({ description: '模板 ID' })
  templateId!: string

  @ApiProperty({ description: '节点序号' })
  nodeOrder!: number

  @ApiProperty({ description: '节点名称' })
  nodeName!: string

  @ApiProperty({ description: '审批人类型', enum: ApprovalApproverTypeEnumValues })
  approverType!: IApprovalApproverTypeEnum

  @ApiProperty({
    description: '审批人取值',
    type: 'array',
    items: { type: 'string' },
  })
  approverValues!: string[]

  @ApiProperty({ description: '多人审批模式', enum: ApprovalMultiModeEnumValues })
  multiMode!: IApprovalMultiModeEnum

  @ApiProperty({
    description: '节点条件：满足才执行该节点，为空表示无条件',
    type: Object,
    nullable: true,
  })
  condition!: IApprovalNodeCondition | null

  @ApiProperty({ description: '是否允许转交', enum: YesOrNoEnumMap })
  allowTransfer!: IYesOrNoEnum
}
