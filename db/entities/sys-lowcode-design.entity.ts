import type { Opt } from '@mikro-orm/core'
import type { IYesOrNoEnum } from '../../shared/enums/index.ts'
import type { ILowcodeFormSchema, ILowcodeListSchema, ILowcodePageApiConfig, ILowcodePageDialogConfig } from '../../shared/types/index.ts'
import { Entity, Enum, Property } from '@mikro-orm/decorators/legacy'
import { YesOrNoEnum, YesOrNoEnumValues } from '../../shared/enums/index.ts'
import { BaseEntity } from './base.entity.ts'

/**
 * 低代码页面设计表 sys_lowcode_design：一份设计同时挂表单配置与列表配置。
 *
 * designKey 全局唯一，版本随保存递增；记录表按 designId 关联本表。
 */
@Entity({ tableName: 'sys_lowcode_design' })
export class SysLowcodeDesignEntity extends BaseEntity {
  @Property({ type: 'string', length: 64, unique: true })
  designKey!: string

  @Property({ type: 'string', length: 64 })
  designName!: string

  /** 表单配置（vxe-design 表单设计器产出） */
  @Property({ type: 'json' })
  formSchema!: ILowcodeFormSchema

  /** 列表配置（vxe-design 列表设计器产出） */
  @Property({ type: 'json' })
  listSchema!: ILowcodeListSchema

  /** 页面接口配置：命名接口库、脚本与动作绑定 */
  @Property({ type: 'json', nullable: true })
  apiConfig?: ILowcodePageApiConfig | null

  /** 页面弹窗配置：独立设计的弹窗内容与外观 */
  @Property({ type: 'json', nullable: true })
  dialogConfig?: ILowcodePageDialogConfig | null

  /** 每次保存 +1 */
  @Property({ type: 'integer', default: 1 })
  version!: Opt<number>

  @Enum({
    items: () => YesOrNoEnumValues,
    default: YesOrNoEnum.YES,
  })
  isAvailable!: Opt<IYesOrNoEnum>

  @Enum({
    items: () => YesOrNoEnumValues,
    default: YesOrNoEnum.NO,
  })
  isDelete!: Opt<IYesOrNoEnum>

  @Property({ type: 'string', nullable: true })
  remark?: string | null
}
