import type { SysLowcodeFormEntity } from '~db/entities/sys-lowcode-form.entity'
import type { IYesOrNoEnum } from '~shared/enums'
import type { ILowcodeFormSchema, ILowcodePageApiConfig } from '~shared/types'
import type { EntityDtoInstance } from './entity-constraint'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { YesOrNoEnumMap } from '~shared/enums'
import { BaseEntityDto } from './base.dto'

/**
 * 低代码表单
 */
export class SysLowcodeFormEntityDto extends BaseEntityDto implements EntityDtoInstance<SysLowcodeFormEntity> {
  @ApiProperty({ description: '表单标识' })
  formKey!: string

  @ApiProperty({ description: '表单名称' })
  formName!: string

  @ApiProperty({
    description: '表单配置（vxe-design 表单设计器产出）',
    type: Object,
  })
  formSchema!: ILowcodeFormSchema

  @ApiPropertyOptional({
    description: '表单接口配置（命名接口与脚本）',
    type: Object,
    nullable: true,
  })
  apiConfig?: ILowcodePageApiConfig | null

  @ApiProperty({ description: '版本号' })
  version!: number

  @ApiProperty({ description: '是否启用', enum: YesOrNoEnumMap })
  isAvailable!: IYesOrNoEnum

  @ApiProperty({ description: '是否删除', enum: YesOrNoEnumMap })
  isDelete!: IYesOrNoEnum

  @ApiProperty({ description: '备注', type: String, nullable: true })
  remark!: string | null
}
