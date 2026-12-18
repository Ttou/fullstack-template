import type { Opt } from '@mikro-orm/core'
import type { IYesOrNoEnum } from '../../shared/enums/index.ts'
import type { ILowcodeFormValue } from '../../shared/types/index.ts'
import { Entity, Enum, Index, Property } from '@mikro-orm/decorators/legacy'
import { YesOrNoEnum, YesOrNoEnumValues } from '../../shared/enums/index.ts'
import { BaseEntity } from './base.entity.ts'

/**
 * 低代码业务数据表 sys_lowcode_record：键为表单控件 field 的值统一存 data JSON。
 *
 * 列表展示列、查询字段由所属设计（sys_lowcode_design）的 listSchema 决定。
 */
@Entity({ tableName: 'sys_lowcode_record' })
@Index({
  properties: ['designId', 'createdAt'],
})
export class SysLowcodeRecordEntity extends BaseEntity {
  @Property({ type: 'string' })
  designId!: string

  @Property({ type: 'json' })
  data!: ILowcodeFormValue

  @Enum({
    items: () => YesOrNoEnumValues,
    default: YesOrNoEnum.NO,
  })
  isDelete!: Opt<IYesOrNoEnum>
}
