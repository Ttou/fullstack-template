/**
 * 审批表单配置、节点快照与表单值的类型，前后端共用。
 *
 * 表单由 vxe-design 设计器设计，存储的是 `{ formConfig, widgetData }` 配置；
 * 服务端只依赖控件里的 `field` / `title` / `name` / `required` / `options`，
 * 前端渲染与设计器交互逻辑由 vxe-design + plugin-render-element 负责。
 */
import type { IApprovalApproverTypeEnum, IApprovalConditionOperatorEnum, IApprovalMultiModeEnum } from '../enums/approval.ts'
import type { IApprovalFlowGraph } from './approval-flow.ts'

/** vxe-design 表单布局配置（设计器样式面板产出的布局设置） */
export interface IApprovalFormConfig {
  [key: string]: unknown
}

/** 选项控件的一项配置：label 展示，value 提交；树形选择通过 children 嵌套 */
export interface IApprovalFormWidgetOption {
  label: string
  value: string | number | boolean
  children?: IApprovalFormWidgetOption[]
}

/** 控件专属配置，按控件类型取用其中字段 */
export interface IApprovalFormWidgetOptions {
  placeholder?: string
  /** 单行 / 多行文本最大长度 */
  maxlength?: number
  /** 数字控件范围与步长 */
  min?: number
  max?: number
  step?: number
  precision?: number
  /** 下拉框多选 */
  multiple?: boolean
  /** 是否禁用 */
  disabled?: boolean
  /** 栅格跨度（1-24） */
  span?: number
  /** 下拉 / 单选框 / 多选框的选项 */
  options?: IApprovalFormWidgetOption[]
  /** 选项来源：静态配置或接口获取，默认静态配置 */
  optionsSource?: 'static' | 'api'
  /** 选项来源为接口时引用的接口标识 */
  optionsApiKey?: string
  /** 附件最多上传数量 */
  limit?: number
  /** 日期控件类型：日期 / 日期时间 / 时间 */
  dateType?: 'date' | 'datetime' | 'time'
  /** 默认值：周期发起与条件求值使用 */
  defaultValue?: unknown
}

/** vxe-design 控件配置（设计器产出） */
export interface IApprovalFormWidget {
  id: number
  /** 提交数据的键，布局控件为空或不参与提交 */
  field: string
  /** 控件标题 */
  title: string
  /** 控件类型，对应前端注册的审批控件渲染器名称 */
  name: string
  required: boolean
  hidden?: boolean
  options: IApprovalFormWidgetOptions
  model?: {
    update?: boolean
    value?: unknown
  }
  children: IApprovalFormWidget[]
}

/** 审批表单配置：vxe-design 的 FormDesignConfig 结构 */
export interface IApprovalFormSchema {
  formConfig: IApprovalFormConfig
  widgetData: IApprovalFormWidget[]
}

/** 附件控件的取值：只留文件记录 id 与展示名，附件统一存为私有文件 */
export interface IApprovalFormFile {
  /** `sys_storage_file.id` */
  id: string
  /** 文件在存储中的路径 */
  key?: string
  /** 原始文件名，详情页展示用 */
  name?: string
  /** el-upload 列表项的 uid，编辑态回显与删除用 */
  uid?: number
}

/** 表单值：键为控件的 field；附件为文件记录数组（`limit` 为 1 时可能是单个记录） */
export type IApprovalFormValue = Record<string, string | number | boolean | string[] | IApprovalFormFile | IApprovalFormFile[] | null>

/** 节点条件：按表单值决定该节点是否参与审批，条件不满足的节点在提交时被剔除 */
export interface IApprovalNodeCondition {
  /** 表单字段（控件的 field） */
  field: string
  operator: IApprovalConditionOperatorEnum
  /** 单值比较存字符串；in / notIn 存多值；empty / notEmpty 不需要值 */
  value?: string | string[]
}

/** 提交时冻结的节点快照，存于 `sys_approval_instance.template_snapshot` */
export interface IApprovalNodeSnapshot {
  /** 流程图节点 ID，运行态按它推进 */
  nodeId: string
  /** 展示与任务排序用的节点序号，同一实例内唯一 */
  nodeOrder: number
  nodeName: string
  approverType: IApprovalApproverTypeEnum
  /** USER 存用户 ID，ROLE 存角色 ID；DEPT_LEADER / SELF_SELECT 为空 */
  approverValues: string[]
  multiMode: IApprovalMultiModeEnum
  /** 是否允许转交；旧快照没有该字段时按允许处理 */
  allowTransfer?: boolean
  /** 提交时解析出的审批人，ROLE 节点冻结成员，避免角色变更影响在途单据 */
  resolvedApproverValues?: string[]
}

/** 提交时冻结的模板快照 */
export interface IApprovalTemplateSnapshot {
  templateId: string
  templateKey: string
  templateName: string
  version: number
  formSchema: IApprovalFormSchema
  /** 抄送人用户 ID，只知会不参与审批；早期快照可能没有该字段 */
  ccUserIds?: string[]
  nodes: IApprovalNodeSnapshot[]
  /** 提交时冻结的流程图，运行态推进的唯一依据；旧实例为空时需先跑数据迁移 */
  flowGraph?: IApprovalFlowGraph | null
}
