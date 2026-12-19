import type { SysLowcodeDesignEntity } from '~db/entities/sys-lowcode-design.entity'
import type { SysLowcodeRecordEntity } from '~db/entities/sys-lowcode-record.entity'
import type { IYesOrNoEnum } from '~shared/enums'
import type { ILowcodeFormSchema, ILowcodeFormValue, ILowcodeListSchema, ILowcodePageApiConfig, ILowcodePageDialogConfig } from '~shared/types'
import type { EntityDtoInstance } from './entity-constraint'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { YesOrNoEnumMap } from '~shared/enums'
import { BaseEntityDto } from './base.dto'

/**
 * 低代码页面设计
 */
export class SysLowcodeDesignEntityDto extends BaseEntityDto implements EntityDtoInstance<SysLowcodeDesignEntity> {
  @ApiProperty({ description: '页面标识' })
  designKey!: string

  @ApiProperty({ description: '页面名称' })
  designName!: string

  @ApiProperty({
    description: '表单配置（vxe-design 表单设计器产出）',
    type: Object,
  })
  formSchema!: ILowcodeFormSchema

  @ApiProperty({
    description: '列表配置（vxe-design 列表设计器产出）',
    type: Object,
  })
  listSchema!: ILowcodeListSchema

  @ApiPropertyOptional({
    description: '页面接口配置（命名接口与脚本）',
    type: Object,
    nullable: true,
  })
  apiConfig?: ILowcodePageApiConfig | null

  @ApiPropertyOptional({
    description: '页面弹窗配置（独立设计的弹窗内容与外观）',
    type: Object,
    nullable: true,
  })
  dialogConfig?: ILowcodePageDialogConfig | null

  @ApiProperty({ description: '版本号' })
  version!: number

  @ApiProperty({ description: '是否启用', enum: YesOrNoEnumMap })
  isAvailable!: IYesOrNoEnum

  @ApiProperty({ description: '是否删除', enum: YesOrNoEnumMap })
  isDelete!: IYesOrNoEnum

  @ApiProperty({ description: '备注', type: String, nullable: true })
  remark!: string | null
}

/**
 * 低代码业务数据
 */
export class SysLowcodeRecordEntityDto extends BaseEntityDto implements EntityDtoInstance<SysLowcodeRecordEntity> {
  @ApiProperty({ description: '所属页面设计 ID' })
  designId!: string

  @ApiProperty({
    description: '业务数据，键为表单控件 field',
    type: Object,
  })
  data!: ILowcodeFormValue

  @ApiProperty({ description: '是否删除', enum: YesOrNoEnumMap })
  isDelete!: IYesOrNoEnum
}
