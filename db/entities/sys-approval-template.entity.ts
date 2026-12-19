import type { Opt } from '@mikro-orm/core'
import type { IYesOrNoEnum } from '../../shared/enums/index.ts'
import type { IApprovalFlowGraph, IApprovalFormSchema, ILowcodePageApiConfig } from '../../shared/types/index.ts'
import { Entity, Enum, Property } from '@mikro-orm/decorators/legacy'
import { YesOrNoEnum, YesOrNoEnumValues } from '../../shared/enums/index.ts'
import { BaseEntity } from './base.entity.ts'

/**
 * 审批模板表 sys_approval_template：templateKey 全局唯一，表单与节点定义挂在模板下。
 *
 * 修改表单或节点时 version +1；在途实例保存提交时的快照，不受后续修改影响。
 */
@Entity({ tableName: 'sys_approval_template' })
export class SysApprovalTemplateEntity extends BaseEntity {
  /** 模板标识，全局唯一，供代码内发起时引用 */
  @Property({ type: 'string', length: 64, unique: true })
  templateKey!: string

  @Property({ type: 'string', length: 64 })
  templateName!: string

  /** 分类，取值走字典 approval_category */
  @Property({ type: 'string', length: 32 })
  category!: string

  /** 来源表单设计 ID（低代码表单），表单配置在保存模板时从该表单复制 */
  @Property({ type: 'string', nullable: true, index: true })
  formId?: string | null

  /** 保存模板时来源表单的版本号，用于提示表单已更新 */
  @Property({ type: 'integer', nullable: true })
  formVersion?: number | null

  /** 发起页图标（Iconify 名） */
  @Property({ type: 'string', length: 64, nullable: true })
  icon?: string | null

  /** 表单配置（vxe-design 设计器产出）：前端据此渲染，服务端据此二次校验 */
  @Property({ type: 'json' })
  formSchema!: IApprovalFormSchema

  /** 来源表单的接口配置快照，用于发起页远程加载控件选项 */
  @Property({ type: 'json', nullable: true })
  apiConfig?: ILowcodePageApiConfig | null

  /** 流程图（流程设计器产出）：模板配置与运行态推进的唯一依据 */
  @Property({ type: 'json', nullable: true })
  flowGraph?: IApprovalFlowGraph | null

  /** 抄送人用户 ID，发起时展开写入 sys_approval_cc，只知会不参与审批 */
  @Property({ type: 'json', nullable: true })
  ccUserIds?: string[] | null

  /** 每次修改表单或节点 +1，实例快照记录该值 */
  @Property({ type: 'integer', default: 1 })
  version!: Opt<number>

  /** 周期性发起：启用后按 cron 自动生成审批实例 */
  @Enum({
    items: () => YesOrNoEnumValues,
    default: YesOrNoEnum.NO,
  })
  periodicEnabled!: Opt<IYesOrNoEnum>

  /** 周期性发起 cron（5 或 6 段，秒可省略） */
  @Property({ type: 'string', length: 64, nullable: true })
  periodicCron?: string | null

  /** 周期性发起人：自动生成的申请单以此用户作为申请人 */
  @Property({ type: 'string', nullable: true })
  periodicApplicantId?: string | null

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
