/**
 * 低代码表单配置的通用处理：展开控件树、默认值、取值清洗、服务端校验与列表展示格式化。
 *
 * 前后端共用一套控件解析逻辑；服务端校验只信任控件配置，不信任前端提交。
 */
import type {
  ILowcodeFormSchema,
  ILowcodeFormValue,
  ILowcodeFormWidget,
  ILowcodeListSchema,
  ILowcodeListSearchItem,
  ILowcodeListSetting,
} from '../types/lowcode.ts'

/** 低代码控件类型：与前端注册到 vxe-design 的渲染器名称保持一致 */
export const LOWCODE_WIDGET_NAMES = {
  INPUT: 'LowcodeInput',
  NUMBER: 'LowcodeNumber',
  SELECT: 'LowcodeSelect',
  RADIO: 'LowcodeRadio',
  CHECKBOX: 'LowcodeCheckbox',
  DATE: 'LowcodeDate',
  SWITCH: 'LowcodeSwitch',
} as const

/** 默认列表操作按钮编码，与前端注册的列表设计操作按钮渲染器一致 */
export const LOWCODE_LIST_ACTION_CODES = {
  EDIT: 'LowcodeEditAction',
  DELETE: 'LowcodeDeleteAction',
} as const

/** 布局控件：只负责排版或展示文字，不参与提交与校验 */
const LAYOUT_WIDGET_NAMES = new Set(['text', 'row', 'subtable'])

export function createEmptyLowcodeFormSchema(): ILowcodeFormSchema {
  return {
    formConfig: {},
    widgetData: [],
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

export function createEmptyLowcodeListSchema(): ILowcodeListSchema {
  return {
    formConfig: createDefaultLowcodeListFormConfig(),
    searchItems: [],
    listColumns: [],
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

/** 控件初始值：优先默认值，多选与开关给出类型正确的空值 */
export function getLowcodeWidgetDefaultValue(widget: ILowcodeFormWidget): unknown {
  const defaultValue = widget.options?.defaultValue

  if (defaultValue !== undefined && defaultValue !== null && defaultValue !== '') {
    return defaultValue
  }

  if (widget.name === LOWCODE_WIDGET_NAMES.CHECKBOX
    || (widget.name === LOWCODE_WIDGET_NAMES.SELECT && widget.options?.multiple === true)) {
    return []
  }

  if (widget.name === LOWCODE_WIDGET_NAMES.SWITCH) {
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
    if (widget.field && widget.field in source) {
      result[widget.field] = source[widget.field] as ILowcodeFormValue[string]
    }
  }

  return result
}

function readOptionLabel(widget: Pick<ILowcodeFormWidget, 'options'>, value: unknown): string | undefined {
  const option = (widget.options?.options ?? []).find(item => String(item.value) === String(value))

  return option?.label
}

/** 把控件取值格式化成可读文本：列表单元格与详情展示共用 */
export function formatLowcodeWidgetValue(widget: Pick<ILowcodeFormWidget, 'name' | 'options'>, value?: unknown): string {
  if (isLowcodeValueEmpty(value)) {
    return '-'
  }

  if (widget.name === LOWCODE_WIDGET_NAMES.SWITCH) {
    return value ? '是' : '否'
  }

  if (Array.isArray(value)) {
    return value
      .map(item => readOptionLabel(widget, item) ?? String(item))
      .join('、')
  }

  return readOptionLabel(widget, value) ?? String(value)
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
  }
}

function readNumberOption(widget: ILowcodeFormWidget, key: string): number | undefined {
  const value = (widget.options as Record<string, unknown> | undefined)?.[key]

  return typeof value === 'number' && Number.isFinite(value)
    ? value
    : undefined
}

function assertOptionsValue(widget: ILowcodeFormWidget, values: unknown[], label: string, errors: string[]) {
  const options = widget.options?.options ?? []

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

    const type = widget.name || LOWCODE_WIDGET_NAMES.INPUT

    if (type === LOWCODE_WIDGET_NAMES.NUMBER) {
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
    else if (type === LOWCODE_WIDGET_NAMES.CHECKBOX
      || (type === LOWCODE_WIDGET_NAMES.SELECT && widget.options?.multiple === true)) {
      if (!Array.isArray(value)) {
        errors.push(`${label}格式不正确`)
        continue
      }

      assertOptionsValue(widget, value, label, errors)
    }
    else if (type === LOWCODE_WIDGET_NAMES.SELECT || type === LOWCODE_WIDGET_NAMES.RADIO) {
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
    else if (type === LOWCODE_WIDGET_NAMES.INPUT) {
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
