import type { Component } from 'vue'
import type { ILowcodeFormWidgetOptions } from '~shared/types'
import {
  ElCheckbox,
  ElCheckboxGroup,
  ElDatePicker,
  ElInput,
  ElInputNumber,
  ElOption,
  ElRadio,
  ElRadioGroup,
  ElRate,
  ElSelect,
  ElSlider,
  ElSwitch,
  ElTreeSelect,
} from 'element-plus'
import { h } from 'vue'
import { VxeUI } from 'vxe-pc-ui/es/ui'
import { formatLowcodeWidgetValue, getLowcodeWidgetDefaultValue, LOWCODE_LIST_ACTION_CODES, LOWCODE_WIDGET_NAMES } from '~shared/utils'
import { LowcodeUploadField } from './LowcodeUploadField'
import { LowcodeWidgetConfigPanel } from './LowcodeWidgetConfigPanel'
import { LowcodeWidgetView } from './LowcodeWidgetView'

/** 设计器左侧控件分组：基础控件 + 布局控件 */
export const LOWCODE_DESIGNER_WIDGETS = [
  {
    customGroup: '基础控件',
    children: [
      LOWCODE_WIDGET_NAMES.INPUT,
      LOWCODE_WIDGET_NAMES.TEXTAREA,
      LOWCODE_WIDGET_NAMES.NUMBER,
      LOWCODE_WIDGET_NAMES.AMOUNT,
      LOWCODE_WIDGET_NAMES.SELECT,
      LOWCODE_WIDGET_NAMES.TREE_SELECT,
      LOWCODE_WIDGET_NAMES.RADIO,
      LOWCODE_WIDGET_NAMES.CHECKBOX,
      LOWCODE_WIDGET_NAMES.DATE,
      LOWCODE_WIDGET_NAMES.SWITCH,
      LOWCODE_WIDGET_NAMES.RATE,
      LOWCODE_WIDGET_NAMES.SLIDER,
      LOWCODE_WIDGET_NAMES.UPLOAD,
      LOWCODE_WIDGET_NAMES.IMAGE,
    ],
  },
  {
    customGroup: '布局控件',
    children: ['row', 'text', 'title'],
  },
]

function createDefaultOptions() {
  return [
    { label: '选项1', value: 'option1' },
    { label: '选项2', value: 'option2' },
    { label: '选项3', value: 'option3' },
  ]
}

function createDefaultTreeOptions() {
  return [
    {
      label: '节点1',
      value: 'node1',
      children: [
        { label: '子节点1', value: 'node1-1' },
        { label: '子节点2', value: 'node1-2' },
      ],
    },
    {
      label: '节点2',
      value: 'node2',
    },
  ]
}

interface IWidgetDefinition {
  title: string
  icon: string
  query?: boolean
  options: () => ILowcodeFormWidgetOptions
}

const WIDGET_DEFINITIONS: Record<string, IWidgetDefinition> = {
  [LOWCODE_WIDGET_NAMES.INPUT]: {
    title: '单行文本',
    icon: 'vxe-icon-input',
    options: () => ({ placeholder: '请输入', maxlength: 200 }),
  },
  [LOWCODE_WIDGET_NAMES.TEXTAREA]: {
    title: '多行文本',
    icon: 'vxe-icon-textarea',
    options: () => ({ placeholder: '请输入', maxlength: 500 }),
  },
  [LOWCODE_WIDGET_NAMES.NUMBER]: {
    title: '数字',
    icon: 'vxe-icon-number',
    options: () => ({ placeholder: '请输入', step: 1 }),
  },
  [LOWCODE_WIDGET_NAMES.AMOUNT]: {
    title: '金额',
    icon: 'vxe-icon-number',
    options: () => ({
      placeholder: '请输入金额',
      min: 0,
      step: 0.01,
      precision: 2,
    }),
  },
  [LOWCODE_WIDGET_NAMES.SELECT]: {
    title: '下拉选择',
    icon: 'vxe-icon-select',
    options: () => ({
      placeholder: '请选择',
      multiple: false,
      options: createDefaultOptions(),
    }),
  },
  [LOWCODE_WIDGET_NAMES.TREE_SELECT]: {
    title: '树形选择',
    icon: 'vxe-icon-tree-select',
    options: () => ({
      placeholder: '请选择',
      options: createDefaultTreeOptions(),
    }),
  },
  [LOWCODE_WIDGET_NAMES.RADIO]: {
    title: '单选框',
    icon: 'vxe-icon-radio-checked',
    options: () => ({
      options: createDefaultOptions(),
    }),
  },
  [LOWCODE_WIDGET_NAMES.CHECKBOX]: {
    title: '多选框',
    icon: 'vxe-icon-checkbox-checked',
    options: () => ({
      options: createDefaultOptions(),
    }),
  },
  [LOWCODE_WIDGET_NAMES.DATE]: {
    title: '日期时间',
    icon: 'vxe-icon-calendar',
    options: () => ({ placeholder: '请选择', dateType: 'date' }),
  },
  [LOWCODE_WIDGET_NAMES.SWITCH]: {
    title: '开关',
    icon: 'vxe-icon-switch',
    options: () => ({ defaultValue: false }),
  },
  [LOWCODE_WIDGET_NAMES.RATE]: {
    title: '评分',
    icon: 'vxe-icon-star',
    query: false,
    options: () => ({ max: 5, allowHalf: false }),
  },
  [LOWCODE_WIDGET_NAMES.SLIDER]: {
    title: '滑块',
    icon: 'vxe-icon-slider',
    query: false,
    options: () => ({
      min: 0,
      max: 100,
      step: 1,
      defaultValue: 0,
    }),
  },
  [LOWCODE_WIDGET_NAMES.UPLOAD]: {
    title: '上传附件',
    icon: 'vxe-icon-file',
    query: false,
    options: () => ({ limit: 5 }),
  },
  [LOWCODE_WIDGET_NAMES.IMAGE]: {
    title: '上传图片',
    icon: 'vxe-icon-file-image',
    query: false,
    options: () => ({ limit: 5 }),
  },
}

interface IFormItemRenderParams {
  $form?: {
    updateStatus: (params: unknown) => void
  }
  data?: Record<string, unknown>
  field: string
}

function readOptions(renderOpts: Record<string, unknown>): ILowcodeFormWidgetOptions {
  return (renderOpts.props ?? renderOpts ?? {}) as ILowcodeFormWidgetOptions
}

function readNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value)
    ? value
    : undefined
}

function buildDateProps(options: ILowcodeFormWidgetOptions) {
  const placeholder = options.placeholder || '请选择'

  if (options.dateType === 'time') {
    return {
      type: 'time' as const,
      placeholder,
      valueFormat: 'HH:mm',
      format: 'HH:mm',
    }
  }

  if (options.dateType === 'datetime') {
    return {
      type: 'datetime' as const,
      placeholder,
      valueFormat: 'YYYY-MM-DD HH:mm:ss',
      format: 'YYYY-MM-DD HH:mm:ss',
    }
  }

  return {
    type: 'date' as const,
    placeholder,
    valueFormat: 'YYYY-MM-DD',
    format: 'YYYY-MM-DD',
  }
}

function createFormItemRender(widgetName: string) {
  return function (renderOpts: Record<string, unknown>, params: IFormItemRenderParams) {
    const options = readOptions(renderOpts)
    const { data, field } = params
    const value = data?.[field]
    const updateValue = (next: unknown) => {
      if (data) {
        data[field] = next
      }
      params.$form?.updateStatus(params)
    }
    const common = {
      'modelValue': value,
      'onUpdate:modelValue': updateValue,
    }

    switch (widgetName) {
      case LOWCODE_WIDGET_NAMES.TEXTAREA:
        return [
          h(ElInput as any, {
            ...common,
            type: 'textarea',
            placeholder: options.placeholder || '请输入',
            maxlength: readNumber(options.maxlength),
            autosize: { minRows: 3, maxRows: 8 },
          }),
        ]
      case LOWCODE_WIDGET_NAMES.NUMBER:
      case LOWCODE_WIDGET_NAMES.AMOUNT:
        return [
          h(ElInputNumber as any, {
            ...common,
            placeholder: options.placeholder || '请输入',
            min: readNumber(options.min),
            max: readNumber(options.max),
            step: readNumber(options.step),
            precision: readNumber(options.precision),
            controlsPosition: 'right',
          }),
        ]
      case LOWCODE_WIDGET_NAMES.SELECT:
        return [
          h(ElSelect as any, {
            ...common,
            placeholder: options.placeholder || '请选择',
            multiple: options.multiple === true,
            clearable: true,
          }, {
            default: () => (options.options ?? []).map(option => h(ElOption as any, {
              key: String(option.value),
              label: option.label,
              value: option.value,
            })),
          }),
        ]
      case LOWCODE_WIDGET_NAMES.TREE_SELECT:
        return [
          h(ElTreeSelect as any, {
            ...common,
            placeholder: options.placeholder || '请选择',
            data: options.options ?? [],
            nodeKey: 'value',
            props: { label: 'label', children: 'children' },
            clearable: true,
          }),
        ]
      case LOWCODE_WIDGET_NAMES.RADIO:
        return [
          h(ElRadioGroup as any, common, {
            default: () => (options.options ?? []).map(option => h(ElRadio as any, {
              key: String(option.value),
              value: option.value,
            }, () => option.label)),
          }),
        ]
      case LOWCODE_WIDGET_NAMES.CHECKBOX:
        return [
          h(ElCheckboxGroup as any, common, {
            default: () => (options.options ?? []).map(option => h(ElCheckbox as any, {
              key: String(option.value),
              value: option.value,
            }, () => option.label)),
          }),
        ]
      case LOWCODE_WIDGET_NAMES.DATE:
        return [
          h(ElDatePicker as any, {
            ...common,
            ...buildDateProps(options),
          }),
        ]
      case LOWCODE_WIDGET_NAMES.SWITCH:
        return [
          h(ElSwitch as any, common),
        ]
      case LOWCODE_WIDGET_NAMES.RATE:
        return [
          h(ElRate as any, {
            ...common,
            max: readNumber(options.max) ?? 5,
            allowHalf: options.allowHalf === true,
          }),
        ]
      case LOWCODE_WIDGET_NAMES.SLIDER:
        return [
          h(ElSlider as any, {
            ...common,
            min: readNumber(options.min) ?? 0,
            max: readNumber(options.max) ?? 100,
            step: readNumber(options.step) ?? 1,
          }),
        ]
      case LOWCODE_WIDGET_NAMES.UPLOAD:
      case LOWCODE_WIDGET_NAMES.IMAGE:
        return [
          h(LowcodeUploadField as any, {
            'modelValue': value,
            'onUpdate:modelValue': updateValue,
            options,
            'image': widgetName === LOWCODE_WIDGET_NAMES.IMAGE,
          }),
        ]
      default:
        return [
          h(ElInput as any, {
            ...common,
            placeholder: options.placeholder || '请输入',
            maxlength: readNumber(options.maxlength),
            clearable: true,
          }),
        ]
    }
  }
}

function createTableRender(widgetName: string) {
  return function (renderOpts: Record<string, unknown>, params: { row?: Record<string, unknown>, column?: { field?: string } }) {
    const field = params.column?.field ?? ''
    const value = params.row?.[field]

    return h('span', formatLowcodeWidgetValue({
      name: widgetName,
      options: readOptions(renderOpts),
    }, value))
  }
}

let registered = false

/** 注册低代码表单控件与列表操作按钮渲染器到 VxeUI */
export function registerLowcodeFormWidgets() {
  if (registered) {
    return
  }

  registered = true

  const renderers: Record<string, Record<string, unknown>> = {}

  for (const [name, definition] of Object.entries(WIDGET_DEFINITIONS)) {
    renderers[name] = {
      createFormDesignWidgetConfig: () => ({
        title: definition.title,
        icon: definition.icon,
        query: definition.query !== false,
        options: definition.options(),
      }),
      createFormDesignWidgetFieldValue: ({ widget }: { widget: Parameters<typeof getLowcodeWidgetDefaultValue>[0] }) =>
        getLowcodeWidgetDefaultValue(widget),
      renderFormDesignWidgetView: (renderOpts: Record<string, unknown>, renderParams: Record<string, unknown>) =>
        h(LowcodeWidgetView, {
          renderOpts,
          renderParams: renderParams as unknown as { widget: Parameters<typeof getLowcodeWidgetDefaultValue>[0] },
        }),
      renderFormDesignWidgetFormView: (renderOpts: Record<string, unknown>, renderParams: Record<string, unknown>) =>
        h(LowcodeWidgetConfigPanel, {
          renderOpts,
          renderParams: renderParams as unknown as { widget: Parameters<typeof getLowcodeWidgetDefaultValue>[0] },
        }),
      renderFormItemContent: createFormItemRender(name),
      renderTableDefault: createTableRender(name),
    }
  }

  renderers[LOWCODE_LIST_ACTION_CODES.EDIT] = {
    createListDesignSettingActionButtonConfig: () => ({
      name: '编辑',
      icon: 'vxe-icon-edit',
      status: 'primary',
    }),
  }
  renderers[LOWCODE_LIST_ACTION_CODES.DELETE] = {
    createListDesignSettingActionButtonConfig: () => ({
      name: '删除',
      icon: 'vxe-icon-delete',
      status: 'danger',
    }),
  }

  VxeUI.renderer.mixin(renderers)
}

let formDesignerPromise: Promise<Component> | null = null

/** 按需加载表单设计器（体积较大，不进主包） */
export function loadLowcodeFormDesigner(): Promise<Component> {
  registerLowcodeFormWidgets()

  if (!formDesignerPromise) {
    formDesignerPromise = (async () => {
      await import('vxe-design/es/ui')
      await import('vxe-design/es/vxe-form-design/style.css')
      const mod = await import('vxe-design/es/form-design')

      return (mod.VxeFormDesign ?? mod.default) as unknown as Component
    })()
  }

  return formDesignerPromise
}

let listDesignerPromise: Promise<Component> | null = null

/** 按需加载列表设计器 */
export function loadLowcodeListDesigner(): Promise<Component> {
  registerLowcodeFormWidgets()

  if (!listDesignerPromise) {
    listDesignerPromise = (async () => {
      await import('vxe-design/es/ui')
      await import('vxe-design/es/vxe-list-design/style.css')
      await import('vxe-design/es/vxe-list-view/style.css')
      const mod = await import('vxe-design/es/list-design')

      return (mod.VxeListDesign ?? mod.default) as unknown as Component
    })()
  }

  return listDesignerPromise
}

let listViewPromise: Promise<Component> | null = null

/** 按需加载列表运行态组件 */
export function loadLowcodeListView(): Promise<Component> {
  registerLowcodeFormWidgets()

  if (!listViewPromise) {
    listViewPromise = (async () => {
      await import('vxe-design/es/ui')
      await import('vxe-design/es/vxe-list-design/style.css')
      await import('vxe-design/es/vxe-list-view/style.css')
      const mod = await import('vxe-design/es/list-view')

      return (mod.VxeListView ?? mod.default) as unknown as Component
    })()
  }

  return listViewPromise
}
