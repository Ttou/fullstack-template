import type { Opt } from '@mikro-orm/core'
import type { IYesOrNoEnum } from '../../shared/enums/index.ts'
import type { ILowcodeFormSchema, ILowcodePageApiConfig } from '../../shared/types/index.ts'
import { Entity, Enum, Property } from '@mikro-orm/decorators/legacy'
import { YesOrNoEnum, YesOrNoEnumValues } from '../../shared/enums/index.ts'
import { BaseEntity } from './base.entity.ts'

/**
 * 低代码表单表 sys_lowcode_form：可复用表单设计，供审批模板等业务下拉选择。
 *
 * formKey 全局唯一，版本随保存递增；审批模板保存时会把 formSchema 复制一份，
 * 后续编辑表单不会影响已保存的审批模板，除非重新保存模板。
 */
@Entity({ tableName: 'sys_lowcode_form' })
export class SysLowcodeFormEntity extends BaseEntity {
  @Property({ type: 'string', length: 64, unique: true })
  formKey!: string

  @Property({ type: 'string', length: 64 })
  formName!: string

  /** 表单配置（vxe-design 表单设计器产出） */
  @Property({ type: 'json' })
  formSchema!: ILowcodeFormSchema

  /** 表单接口配置（下拉等选项远程加载） */
  @Property({ type: 'json', nullable: true })
  apiConfig?: ILowcodePageApiConfig | null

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
