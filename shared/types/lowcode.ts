/**
 * 低代码页面配置类型：表单设计（form-schema）与列表设计（list-schema），前后端共用。
 *
 * 结构沿用 vxe-design 的产出，原样存库；服务端只读取表单控件的
 * `field` / `title` / `name` / `required` / `options` 做校验与清洗。
 */

/** vxe-design 表单布局配置 */
export interface ILowcodeFormConfig {
  /** 表单布局：true 垂直排列，false 水平排列 */
  vertical?: boolean
  /** 标题（标签）宽度，如 110px 或 auto */
  titleWidth?: string | number
  /** 标题（标签）对齐方式 */
  titleAlign?: '' | 'left' | 'center' | 'right'
  /** 标题（标签）加粗 */
  titleBold?: boolean
  /** 标题（标签）显示冒号 */
  titleColon?: boolean
  /** 必填项显示星号 */
  titleAsterisk?: boolean
  /** 表单尺寸 */
  size?: '' | 'large' | 'medium' | 'small' | 'mini'
  /** 整体禁用表单内控件 */
  disabled?: boolean
  /** 默认栅格跨度（1-24），默认 24 */
  span?: number
  [key: string]: unknown
}

/** 运行态表单的 vxe-form 选项 */
export interface ILowcodeFormViewOptions {
  vertical: boolean
  titleWidth: string | number
  titleAlign: '' | 'left' | 'center' | 'right'
  titleBold: boolean
  titleColon: boolean
  titleAsterisk: boolean
  size: '' | 'large' | 'medium' | 'small' | 'mini'
  disabled: boolean
  span: number
}

export interface ILowcodeFormWidgetOption {
  label: string
  value: string | number | boolean
  children?: ILowcodeFormWidgetOption[]
}

export interface ILowcodeFormWidgetOptions {
  placeholder?: string
  maxlength?: number
  min?: number
  max?: number
  step?: number
  precision?: number
  multiple?: boolean
  /** 是否禁用 */
  disabled?: boolean
  /** 栅格跨度（1-24），不配置时取表单默认 span */
  span?: number
  /** 选项来源：静态配置或接口获取，默认静态配置 */
  optionsSource?: 'static' | 'api'
  /** 选项来源为接口时引用的页面接口标识 */
  optionsApiKey?: string
  options?: ILowcodeFormWidgetOption[]
  dateType?: 'date' | 'datetime' | 'time'
  /** 评分是否允许半星 */
  allowHalf?: boolean
  /** 上传数量上限 */
  limit?: number
  defaultValue?: unknown
}

/** vxe-design 表单控件配置 */
export interface ILowcodeFormWidget {
  id: number
  /** 数据键，布局控件为空 */
  field: string
  title: string
  /** 控件类型，对应前端注册到 vxe-design 的渲染器名称 */
  name: string
  required: boolean
  hidden?: boolean
  options: ILowcodeFormWidgetOptions
  model?: {
    update?: boolean
    value?: unknown
  }
  children: ILowcodeFormWidget[]
}

/** 表单配置：vxe-design FormDesignConfig */
export interface ILowcodeFormSchema {
  formConfig: ILowcodeFormConfig
  widgetData: ILowcodeFormWidget[]
}

export interface ILowcodeFormFile {
  id: string
  key?: string
  name?: string
  uid?: number
}

export type ILowcodeFormValue = Record<string, string | number | boolean | string[] | ILowcodeFormFile | ILowcodeFormFile[] | null>

export interface ILowcodeListActionButton {
  name: string
  icon: string
  type: 'custom' | ''
  classify: '' | 'cellButton' | 'toolbarButton' | 'toolbarTool'
  status: string
  code: string
  permissionCode: string
  /** 自定义接口按钮绑定的接口标识；code 约定为 api:<apiKey> */
  apiKey?: string
  /** 打开弹窗动作绑定的弹窗标识 */
  dialogKey?: string
  /** 自定义接口按钮执行前确认文案 */
  confirmText?: string
}

/** 列表顶部工具栏按钮：左侧动作与右侧工具共用结构，内置动作码 + 可选权限码 + 删除确认文案 */
export interface ILowcodeListToolbarButton {
  code: string
  name: string
  icon?: string
  type?: '' | 'primary' | 'success' | 'warning' | 'danger' | 'info'
  plain?: boolean
  permissionCode?: string
  confirmText?: string
  /** 自定义接口按钮绑定的接口标识；code 约定为 api:<apiKey> */
  apiKey?: string
  /** 打开弹窗动作绑定的弹窗标识 */
  dialogKey?: string
}

/** 低代码页面接口定义：请求与响应均由前端 JS 脚本转换 */
export interface ILowcodeApiDefinition {
  key: string
  name: string
  description?: string
  requestScript: string
  responseScript: string
}

/** 低代码页面接口配置 */
export interface ILowcodePageApiConfig {
  apis: ILowcodeApiDefinition[]
}

/** 单个弹窗定义：独立设计的弹窗内容与外观 */
export interface ILowcodeDialogDefinition {
  key: string
  name: string
  /** 容器类型：弹窗或抽屉，默认弹窗 */
  type?: 'dialog' | 'drawer'
  title?: string
  width?: number
  schema: ILowcodeFormSchema
}

/** 低代码页面弹窗配置：页面可维护多个命名弹窗 */
export interface ILowcodePageDialogConfig {
  dialogs: ILowcodeDialogDefinition[]
}

/** 接口脚本执行上下文 */
export interface ILowcodeApiActionContext {
  action: 'options' | 'toolbar' | 'query' | 'row'
  apiKey: string
  designId: string
  designKey: string
  page?: number
  pageSize?: number
  params?: Record<string, unknown>
  formData?: Record<string, unknown>
  row?: Record<string, unknown> | null
  rows?: Record<string, unknown>[]
  ids?: string[]
  field?: string
  widget?: Partial<ILowcodeFormWidget> | null
  button?: ILowcodeListToolbarButton | null
}

/** 请求脚本返回的描述 */
export interface ILowcodeApiRequestDescriptor {
  url: string
  method?: string
  params?: Record<string, unknown>
  data?: unknown
  headers?: Record<string, string>
  /** 响应类型：blob 用于文件导出 */
  responseType?: 'blob'
  /** blob 响应的下载文件名 */
  fileName?: string
}

/** 列表设置（vxe-design 列表设计的 formConfig） */
export interface ILowcodeListSetting {
  listView: { enabled: boolean }
  ganttView: { enabled: boolean }
  chartView: { enabled: boolean }
  autoFoldFilter: boolean
  showCheckbox: boolean | 'auto'
  showSeq: boolean
  showStatistics: boolean
  mobileDefaultView: 'list' | 'gantt' | 'chart'
  pcDefaultView: 'list' | 'gantt' | 'chart'
  actionButtonList: ILowcodeListActionButton[]
}

export interface ILowcodeListCellRender {
  name: string
  props?: Record<string, unknown>
  [key: string]: unknown
}

export interface ILowcodeListColumn {
  field: string
  title: string
  visible: boolean
  width: string | number
  /** 列固定位置：左侧 / 右侧，空表示不固定 */
  fixed?: '' | 'left' | 'right'
  cellRender: ILowcodeListCellRender
}

export interface ILowcodeListSearchItem {
  field: string
  title: string
  folding?: boolean
  collapseNode?: boolean
  itemRender: ILowcodeListCellRender
}

/** 列表配置：vxe-design ListDesignConfig */
export interface ILowcodeListActionColumnConfig {
  title?: string
  width?: number
  fixed?: '' | 'left' | 'right'
}

export interface ILowcodeListSchema {
  formConfig: ILowcodeListSetting
  searchItems: ILowcodeListSearchItem[]
  listColumns: ILowcodeListColumn[]
  /** 操作列配置：标题 / 宽度 / 固定位置 */
  actionColumn?: ILowcodeListActionColumnConfig
  /** 列表数据接口标识；为空时使用内置低代码记录接口 */
  dataApiKey?: string
  /** 顶部工具栏左侧按钮；未配置时按兼容默认值渲染 */
  toolbarButtons?: ILowcodeListToolbarButton[]
  /** 顶部工具栏右侧图标工具；未配置时按兼容默认值渲染 */
  toolbarTools?: ILowcodeListToolbarButton[]
}
