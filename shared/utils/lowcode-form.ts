/**
 * 低代码表单配置的通用处理：展开控件树、默认值、取值清洗、服务端校验与列表展示格式化。
 *
 * 前后端共用一套控件解析逻辑；服务端校验只信任控件配置，不信任前端提交。
 */
import type {
  ILowcodeFormConfig,
  ILowcodeFormFile,
  ILowcodeFormSchema,
  ILowcodeFormValue,
  ILowcodeFormViewOptions,
  ILowcodeFormWidget,
  ILowcodeFormWidgetOption,
  ILowcodeListSchema,
  ILowcodeListSearchItem,
  ILowcodeListSetting,
  ILowcodeListToolbarButton,
  ILowcodePageDialogConfig,
} from '../types/lowcode.ts'
import { PermissionEnum } from '../enums/permission.ts'
import { LOWCODE_WIDGET_NAMES, normalizeFormWidgetName } from './form-widget-names.ts'

/** 默认列表操作按钮编码，与前端注册的列表设计操作按钮渲染器一致 */
export const LOWCODE_LIST_ACTION_CODES = {
  DETAIL: 'LowcodeDetailAction',
  DIALOG: 'LowcodeDialogAction',
  EDIT: 'LowcodeEditAction',
  DELETE: 'LowcodeDeleteAction',
} as const

/** 顶部工具栏内置动作码白名单 */
export const LOWCODE_LIST_TOOLBAR_ACTION_CODES = {
  CREATE: 'create',
  DELETE_SELECTED: 'deleteSelected',
  DIALOG: 'openDialog',
  REFRESH: 'refresh',
} as const

/** 顶部工具栏右侧内置工具码白名单 */
export const LOWCODE_LIST_TOOLBAR_TOOL_CODES = {
  REFRESH: 'refresh',
  PRINT: 'print',
  FULLSCREEN: 'fullscreen',
  COLUMN_SETTING: 'columnSetting',
} as const

export const LOWCODE_LIST_TOOLBAR_BUTTON_TYPES = [
  '',
  'primary',
  'success',
  'warning',
  'danger',
  'info',
] as const

/** 系统保留字段：不能作为表单字段名，避免覆盖运行态行主键与时间字段 */
export const LOWCODE_RESERVED_FIELD_NAMES = [
  'id',
  'createdAt',
  'updatedAt',
  '_seq',
  '_meta',
] as const

const LOWCODE_RESERVED_FIELD_SET = new Set<string>(LOWCODE_RESERVED_FIELD_NAMES)

/** 是否系统保留字段（__ 开头字段同样保留） */
export function isLowcodeReservedField(field: string): boolean {
  return LOWCODE_RESERVED_FIELD_SET.has(field) || field.startsWith('__')
}

/** 布局控件：只负责排版或展示文字，不参与提交与校验 */
const LAYOUT_WIDGET_NAMES = new Set(['text', 'title', 'row', 'subtable'])

/** 低代码表单设计器允许使用的控件集合（统一控件集，不含历史 Approval* 控件） */
export const LOWCODE_ALLOWED_WIDGET_NAMES = [
  ...Object.values(LOWCODE_WIDGET_NAMES),
  'row',
  'text',
  'title',
] as const

export function createDefaultLowcodeListToolbarButtons(): ILowcodeListToolbarButton[] {
  return [
    {
      code: LOWCODE_LIST_TOOLBAR_ACTION_CODES.CREATE,
      name: '新增数据',
      icon: 'ep:plus',
      type: 'primary',
      permissionCode: PermissionEnum.LOWCODE_RECORD_CREATE,
    },
    {
      code: LOWCODE_LIST_TOOLBAR_ACTION_CODES.DELETE_SELECTED,
      name: '批量删除',
      icon: 'ep:delete',
      type: 'danger',
      permissionCode: PermissionEnum.LOWCODE_RECORD_REMOVE,
      confirmText: '确定删除选中的 {count} 条数据吗？',
    },
  ]
}

export function createDefaultLowcodeListToolbarTools(): ILowcodeListToolbarButton[] {
  return [
    {
      code: LOWCODE_LIST_TOOLBAR_TOOL_CODES.REFRESH,
      name: '刷新',
      icon: 'ep:refresh',
      type: '',
    },
    {
      code: LOWCODE_LIST_TOOLBAR_TOOL_CODES.PRINT,
      name: '打印',
      icon: 'ep:printer',
      type: '',
    },
    {
      code: LOWCODE_LIST_TOOLBAR_TOOL_CODES.FULLSCREEN,
      name: '全屏',
      icon: 'ep:full-screen',
      type: '',
    },
    {
      code: LOWCODE_LIST_TOOLBAR_TOOL_CODES.COLUMN_SETTING,
      name: '列设置',
      icon: 'ep:setting',
      type: '',
    },
  ]
}

export function createEmptyLowcodeFormSchema(): ILowcodeFormSchema {
  return {
    formConfig: {},
    widgetData: [],
  }
}

const LOWCODE_FORM_TITLE_ALIGNS = new Set(['', 'left', 'center', 'right'])
const LOWCODE_FORM_SIZES = new Set(['', 'large', 'medium', 'small', 'mini'])

/** 解析运行态表单选项：未配置时保持与历史版本一致的默认值 */
export function createLowcodeFormViewOptions(formConfig?: ILowcodeFormConfig | null): ILowcodeFormViewOptions {
  const config = formConfig ?? {}
  const titleWidth = config.titleWidth
  const titleAlign = config.titleAlign
  const size = config.size

  return {
    vertical: config.vertical === true,
    titleWidth: typeof titleWidth === 'string' || typeof titleWidth === 'number'
      ? titleWidth || '110px'
      : '110px',
    titleAlign: typeof titleAlign === 'string' && LOWCODE_FORM_TITLE_ALIGNS.has(titleAlign)
      ? titleAlign as ILowcodeFormViewOptions['titleAlign']
      : 'right',
    titleBold: config.titleBold === true,
    titleColon: config.titleColon === true,
    titleAsterisk: config.titleAsterisk !== false,
    size: typeof size === 'string' && LOWCODE_FORM_SIZES.has(size)
      ? size as ILowcodeFormViewOptions['size']
      : '',
    disabled: config.disabled === true,
    span: normalizeLowcodeFormSpan(config.span) ?? 24,
  }
}

export function normalizeLowcodeFormSpan(value: unknown): number | undefined {
  if (typeof value !== 'number' && typeof value !== 'string') {
    return undefined
  }

  const span = Number(value)

  return Number.isInteger(span) && span >= 1 && span <= 24
    ? span
    : undefined
}

/** 解析控件栅格跨度：字段 span 优先，否则回退到表单默认 span（默认 24） */
export function resolveLowcodeFormSchemaSpans(schema: ILowcodeFormSchema): ILowcodeFormSchema {
  const defaultSpan = normalizeLowcodeFormSpan(schema.formConfig?.span) ?? 24
  const resolveWidgets = (widgets: ILowcodeFormWidget[]): ILowcodeFormWidget[] => widgets.map(widget => ({
    ...widget,
    options: {
      ...widget.options,
      span: normalizeLowcodeFormSpan(widget.options?.span) ?? defaultSpan,
    },
    children: resolveWidgets(widget.children ?? []),
  }))

  return {
    ...schema,
    widgetData: resolveWidgets(schema.widgetData ?? []),
  }
}

export function createDefaultLowcodeListFormConfig(): ILowcodeListSetting {
  return {
    listView: { enabled: true },
    ganttView: { enabled: false },
    chartView: { enabled: false },
    autoFoldFilter: true,
    showCheckbox: 'auto',
    showSeq: true,
    showStatistics: false,
    mobileDefaultView: 'list',
    pcDefaultView: 'list',
    actionButtonList: [
      {
        name: '',
        icon: '',
        type: '',
        classify: '',
        code: LOWCODE_LIST_ACTION_CODES.EDIT,
        status: '',
        permissionCode: '',
      },
      {
        name: '',
        icon: '',
        type: '',
        classify: '',
        code: LOWCODE_LIST_ACTION_CODES.DELETE,
        status: '',
        permissionCode: '',
      },
    ],
  }
}

export function createEmptyLowcodePageDialogConfig(): ILowcodePageDialogConfig {
  return {
    dialogs: [],
  }
}

export function createEmptyLowcodeListSchema(): ILowcodeListSchema {
  return {
    formConfig: createDefaultLowcodeListFormConfig(),
    searchItems: [],
    listColumns: [],
    toolbarButtons: createDefaultLowcodeListToolbarButtons(),
    toolbarTools: createDefaultLowcodeListToolbarTools(),
  }
}

/** 递归展开控件树，返回参与提交的录入控件（布局容器只递归其子控件） */
export function flattenLowcodeWidgets(schema?: ILowcodeFormSchema | null): ILowcodeFormWidget[] {
  const result: ILowcodeFormWidget[] = []

  const walk = (widgets?: ILowcodeFormWidget[]) => {
    for (const widget of widgets ?? []) {
      if (!widget) {
        continue
      }

      if (widget.name === 'row') {
        walk(widget.children)
        continue
      }

      if (!widget.name || LAYOUT_WIDGET_NAMES.has(widget.name)) {
        continue
      }

      if (widget.field) {
        result.push(widget)
      }

      if (widget.children?.length) {
        walk(widget.children)
      }
    }
  }

  walk(schema?.widgetData)

  return result
}

export function isLowcodeValueEmpty(value: unknown): boolean {
  return value === undefined
    || value === null
    || value === ''
    || (Array.isArray(value) && value.length === 0)
}

/** 控件初始值：优先默认值，多选、上传与开关给出类型正确的空值 */
export function getLowcodeWidgetDefaultValue(widget: ILowcodeFormWidget): unknown {
  const defaultValue = widget.options?.defaultValue
  const type = normalizeFormWidgetName(widget.name) || LOWCODE_WIDGET_NAMES.INPUT

  if (defaultValue !== undefined && defaultValue !== null && defaultValue !== '') {
    return defaultValue
  }

  if (type === LOWCODE_WIDGET_NAMES.CHECKBOX
    || type === LOWCODE_WIDGET_NAMES.UPLOAD
    || type === LOWCODE_WIDGET_NAMES.IMAGE
    || (type === LOWCODE_WIDGET_NAMES.SELECT && widget.options?.multiple === true)) {
    return []
  }

  if (type === LOWCODE_WIDGET_NAMES.SWITCH) {
    return false
  }

  return null
}

/** 生成整份表单的初始值 */
export function createLowcodeFormDefaultData(schema?: ILowcodeFormSchema | null): ILowcodeFormValue {
  const data: ILowcodeFormValue = {}

  for (const widget of flattenLowcodeWidgets(schema)) {
    data[widget.field] = getLowcodeWidgetDefaultValue(widget) as ILowcodeFormValue[string]
  }

  return data
}

/** 只保留表单配置里的字段，防止脏数据写入 */
export function pickLowcodeFormData(schema: ILowcodeFormSchema | null | undefined, data?: Record<string, unknown> | null): ILowcodeFormValue {
  const result: ILowcodeFormValue = {}
  const source = data ?? {}

  for (const widget of flattenLowcodeWidgets(schema)) {
    if (widget.field && !isLowcodeReservedField(widget.field) && widget.field in source) {
      result[widget.field] = source[widget.field] as ILowcodeFormValue[string]
    }
  }

  return result
}

/** 是否上传类控件（兼容历史 ApprovalUpload 名称） */
export function isFormUploadWidgetName(name?: string | null): boolean {
  const type = normalizeFormWidgetName(name) || LOWCODE_WIDGET_NAMES.INPUT

  return type === LOWCODE_WIDGET_NAMES.UPLOAD || type === LOWCODE_WIDGET_NAMES.IMAGE
}

/** 表单配置结构校验：结构、控件类型、字段保留名与重复字段 */
export function getLowcodeFormSchemaErrors(
  schema: ILowcodeFormSchema | null | undefined,
  options?: { allowedWidgetNames?: Iterable<string> },
): string[] {
  if (!schema || !Array.isArray(schema.widgetData)) {
    return ['表单配置结构不正确']
  }

  const errors: string[] = []
  const seen = new Set<string>()
  const allowed = options?.allowedWidgetNames
    ? new Set(options.allowedWidgetNames)
    : null

  const walk = (widgets: ILowcodeFormWidget[]) => {
    for (const widget of widgets) {
      if (!widget || typeof widget !== 'object') {
        errors.push('表单控件配置不正确')
        continue
      }

      if (!widget.name) {
        errors.push('表单控件缺少类型')
      }
      else if (allowed && !allowed.has(widget.name)) {
        errors.push(`不支持的表单控件类型：${widget.name}`)
      }

      if (typeof widget.field === 'string' && widget.field) {
        if (isLowcodeReservedField(widget.field)) {
          errors.push(`表单字段「${widget.field}」为系统保留字段`)
        }
        else if (seen.has(widget.field)) {
          errors.push(`表单字段「${widget.field}」重复`)
        }

        seen.add(widget.field)
      }

      if (Array.isArray(widget.children)) {
        walk(widget.children)
      }
    }
  }

  walk(schema.widgetData)

  return errors
}

/** 把配置里的历史 Approval* 控件名统一为 Lowcode* 控件名 */
export function normalizeLowcodeFormSchema(schema: ILowcodeFormSchema): ILowcodeFormSchema {
  const normalizeWidgets = (widgets: ILowcodeFormWidget[]): ILowcodeFormWidget[] => widgets.map(widget => ({
    ...widget,
    name: normalizeFormWidgetName(widget.name) || widget.name,
    children: normalizeWidgets(widget.children ?? []),
  }))

  return {
    ...schema,
    widgetData: normalizeWidgets(schema.widgetData ?? []),
  }
}

/** 递归拍平选项树，兼容树形选择的嵌套 children */
export function flattenLowcodeOptions(options?: ILowcodeFormWidgetOption[] | null): ILowcodeFormWidgetOption[] {
  const result: ILowcodeFormWidgetOption[] = []

  for (const option of options ?? []) {
    result.push(option)

    if (option.children?.length) {
      result.push(...flattenLowcodeOptions(option.children))
    }
  }

  return result
}

/** 按取值递归查找选项文案 */
export function findLowcodeOptionLabel(options: ILowcodeFormWidgetOption[] | undefined, value: unknown): string | undefined {
  return flattenLowcodeOptions(options).find(item => String(item.value) === String(value))?.label
}

function readAttachmentName(value: unknown): string | undefined {
  if (typeof value === 'string') {
    return value || undefined
  }

  if (value && typeof value === 'object' && 'name' in value) {
    const name = (value as { name?: unknown }).name

    return typeof name === 'string' && name
      ? name
      : undefined
  }

  return undefined
}

/** 把表单值格式化成可读文本：列表单元格与详情展示共用 */
export function formatLowcodeWidgetValue(widget: Pick<ILowcodeFormWidget, 'name' | 'options'>, value?: unknown): string {
  if (isLowcodeValueEmpty(value)) {
    return '-'
  }

  const type = normalizeFormWidgetName(widget.name) || LOWCODE_WIDGET_NAMES.INPUT

  if (type === LOWCODE_WIDGET_NAMES.SWITCH) {
    return value ? '是' : '否'
  }

  if (type === LOWCODE_WIDGET_NAMES.UPLOAD || type === LOWCODE_WIDGET_NAMES.IMAGE) {
    const files = Array.isArray(value)
      ? value
      : [value]
    const names = files
      .map(readAttachmentName)
      .filter((name): name is string => Boolean(name))

    return names.length > 0
      ? names.join('、')
      : `${files.length} 个附件`
  }

  if (Array.isArray(value)) {
    return value
      .map(item => findLowcodeOptionLabel(widget.options?.options, item) ?? String(item))
      .join('、')
  }

  return findLowcodeOptionLabel(widget.options?.options, value) ?? String(value)
}

/** 从表单控件派生列表列配置：字段、标题、隐藏状态，宽度由列表设计器维护 */
export function createLowcodeListColumnsFromFormSchema(schema?: ILowcodeFormSchema | null): ILowcodeListSchema['listColumns'] {
  const columns: ILowcodeListSchema['listColumns'] = []

  const pushColumn = (widget: ILowcodeFormWidget) => {
    if (!widget.name || LAYOUT_WIDGET_NAMES.has(widget.name) || !widget.field) {
      return
    }

    columns.push({
      field: widget.field,
      title: widget.title || widget.field,
      visible: !widget.hidden,
      width: '',
      cellRender: {
        name: widget.name,
        props: {
          ...widget.options,
        },
      },
    })
  }

  for (const widget of schema?.widgetData ?? []) {
    if (!widget) {
      continue
    }

    if (widget.name === 'row') {
      for (const child of widget.children ?? []) {
        pushColumn(child)
      }
      continue
    }

    if (widget.name === 'subtable') {
      continue
    }

    pushColumn(widget)
  }

  return columns
}

/**
 * 表单字段变更后同步列表配置：
 * 列按表单顺序重建并保留同名字段的宽度 / 显隐，查询条件只保留仍然存在的字段。
 */
export function syncLowcodeListSchemaWithForm(listSchema: ILowcodeListSchema | null | undefined, formSchema?: ILowcodeFormSchema | null): ILowcodeListSchema {
  const base: ILowcodeListSchema = listSchema ?? createEmptyLowcodeListSchema()
  const oldColumns = new Map((base.listColumns ?? []).map(column => [column.field, column]))
  const nextColumns = createLowcodeListColumnsFromFormSchema(formSchema).map((column) => {
    const old = oldColumns.get(column.field)

    return old
      ? {
          ...column,
          width: old.width,
          visible: old.visible,
          fixed: old.fixed ?? '',
        }
      : column
  })
  const widgetMap = new Map(flattenLowcodeWidgets(formSchema).map(widget => [widget.field, widget]))
  const nextSearchItems: ILowcodeListSearchItem[] = (base.searchItems ?? [])
    .filter(item => widgetMap.has(item.field))
    .map((item) => {
      const widget = widgetMap.get(item.field)!

      return {
        ...item,
        title: widget.title || item.title,
        itemRender: {
          name: widget.name,
          props: {
            ...widget.options,
          },
        },
      }
    })

  return {
    formConfig: {
      ...createDefaultLowcodeListFormConfig(),
      ...(base.formConfig ?? {}),
      actionButtonList: base.formConfig?.actionButtonList ?? createDefaultLowcodeListFormConfig().actionButtonList,
    },
    searchItems: nextSearchItems,
    listColumns: nextColumns,
    actionColumn: base.actionColumn,
    dataApiKey: base.dataApiKey,
    toolbarButtons: base.toolbarButtons ?? createDefaultLowcodeListToolbarButtons(),
    toolbarTools: base.toolbarTools ?? createDefaultLowcodeListToolbarTools(),
  }
}

/** 归一化附件值：统一成文件记录数组，去掉 uid / url 等临时字段 */
export function normalizeLowcodeFormData(schema: ILowcodeFormSchema | null | undefined, formData: ILowcodeFormValue): ILowcodeFormValue {
  const result: ILowcodeFormValue = {
    ...formData,
  }

  for (const widget of flattenLowcodeWidgets(schema)) {
    if (!widget.field || !isFormUploadWidgetName(widget.name)) {
      continue
    }

    const value = formData[widget.field]

    if (value === undefined || value === null) {
      continue
    }

    const files: unknown[] = Array.isArray(value)
      ? value
      : [value]

    result[widget.field] = files
      .filter((item): item is ILowcodeFormFile =>
        Boolean(item)
        && typeof item === 'object'
        && typeof (item as ILowcodeFormFile).id === 'string')
      .map((file) => {
        const record: ILowcodeFormFile = {
          id: file.id,
        }

        if (typeof file.key === 'string') {
          record.key = file.key
        }

        if (typeof file.name === 'string') {
          record.name = file.name
        }

        return record
      })
  }

  return result
}

function readNumberOption(widget: ILowcodeFormWidget, key: string): number | undefined {
  const value = (widget.options as Record<string, unknown> | undefined)?.[key]

  return typeof value === 'number' && Number.isFinite(value)
    ? value
    : undefined
}

function assertOptionsValue(widget: ILowcodeFormWidget, values: unknown[], label: string, errors: string[]) {
  if (widget.options?.optionsSource === 'api') {
    return
  }

  const options = flattenLowcodeOptions(widget.options?.options)

  if (options.length > 0 && values.some(item => !options.some(option => String(option.value) === String(item)))) {
    errors.push(`${label}取值不正确`)
  }
}

/**
 * 表单值与表单配置的二次校验：返回错误文案列表，空数组表示通过。
 *
 * 前端由 vxe-form-view 先校验一次，服务端再按控件配置兜底，防止绕过前端提交非法数据。
 */
export function validateLowcodeFormData(schema: ILowcodeFormSchema, formData: ILowcodeFormValue): string[] {
  const errors: string[] = []

  for (const widget of flattenLowcodeWidgets(schema)) {
    const label = widget.title || widget.field || '字段'
    const value = formData[widget.field]

    if (isLowcodeValueEmpty(value)) {
      if (widget.required) {
        errors.push(`${label}不能为空`)
      }

      continue
    }

    const type = normalizeFormWidgetName(widget.name) || LOWCODE_WIDGET_NAMES.INPUT

    if (type === LOWCODE_WIDGET_NAMES.NUMBER
      || type === LOWCODE_WIDGET_NAMES.AMOUNT
      || type === LOWCODE_WIDGET_NAMES.RATE
      || type === LOWCODE_WIDGET_NAMES.SLIDER) {
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        errors.push(`${label}必须是数字`)
        continue
      }

      const min = readNumberOption(widget, 'min')
      const max = readNumberOption(widget, 'max')

      if (min !== undefined && value < min) {
        errors.push(`${label}不能小于 ${min}`)
      }
      else if (max !== undefined && value > max) {
        errors.push(`${label}不能大于 ${max}`)
      }
    }
    else if (type === LOWCODE_WIDGET_NAMES.UPLOAD || type === LOWCODE_WIDGET_NAMES.IMAGE) {
      const files: unknown[] = Array.isArray(value)
        ? value
        : [value]
      const valid = files.every(item => Boolean(item)
        && typeof item === 'object'
        && typeof (item as { id?: unknown }).id === 'string')

      if (!valid) {
        errors.push(`${label}格式不正确`)
        continue
      }

      const limit = readNumberOption(widget, 'limit')

      if (limit !== undefined && files.length > limit) {
        errors.push(`${label}最多上传 ${limit} 个`)
      }
    }
    else if (type === LOWCODE_WIDGET_NAMES.CHECKBOX
      || (type === LOWCODE_WIDGET_NAMES.SELECT && widget.options?.multiple === true)) {
      if (!Array.isArray(value)) {
        errors.push(`${label}格式不正确`)
        continue
      }

      assertOptionsValue(widget, value, label, errors)
    }
    else if (type === LOWCODE_WIDGET_NAMES.SELECT
      || type === LOWCODE_WIDGET_NAMES.TREE_SELECT
      || type === LOWCODE_WIDGET_NAMES.RADIO) {
      assertOptionsValue(widget, [value], label, errors)
    }
    else if (type === LOWCODE_WIDGET_NAMES.SWITCH) {
      if (typeof value !== 'boolean') {
        errors.push(`${label}格式不正确`)
      }
    }
    else if (type === LOWCODE_WIDGET_NAMES.DATE) {
      if (typeof value !== 'string') {
        errors.push(`${label}格式不正确`)
      }
    }
    else if (type === LOWCODE_WIDGET_NAMES.INPUT || type === LOWCODE_WIDGET_NAMES.TEXTAREA) {
      if (typeof value !== 'string') {
        errors.push(`${label}格式不正确`)
        continue
      }

      const maxlength = readNumberOption(widget, 'maxlength')

      if (maxlength !== undefined && value.length > maxlength) {
        errors.push(`${label}不能超过 ${maxlength} 字`)
      }
    }
  }

  return errors
}
