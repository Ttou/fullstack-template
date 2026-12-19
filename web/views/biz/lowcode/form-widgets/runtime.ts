import type { ILowcodeFormWidgetOption, ILowcodeFormWidgetOptions } from '~shared/types'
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
import { computed, defineAsyncComponent, defineComponent, h, inject, onMounted, ref, watch } from 'vue'
import { VxeUI } from 'vxe-pc-ui/es/ui'
import { PermissionEnum } from '~shared/enums'
import { formatLowcodeWidgetValue, getLowcodeWidgetDefaultValue, LOWCODE_LIST_ACTION_CODES, LOWCODE_WIDGET_NAMES, normalizeLowcodeApiOptions } from '~shared/utils'
import { LOWCODE_API_CONTEXT_KEY } from '../api-runtime'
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

export interface ILowcodeWidgetDefinition {
  title: string
  icon: string
  query?: boolean
  options: () => ILowcodeFormWidgetOptions
}

export const LOWCODE_WIDGET_DEFINITIONS: Record<string, ILowcodeWidgetDefinition> = {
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

const LowcodeUploadField = defineAsyncComponent(() => import('./LowcodeUploadField').then(module => module.LowcodeUploadField))

interface IFormItemRenderParams {
  $form?: {
    updateStatus: (params: unknown) => void
  }
  data?: Record<string, unknown>
  disabled?: boolean
  field: string
}

function readOptions(renderOpts: Record<string, unknown>): ILowcodeFormWidgetOptions & { disabled?: boolean } {
  return (renderOpts.props ?? renderOpts ?? {}) as ILowcodeFormWidgetOptions & { disabled?: boolean }
}

function readNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value)
    ? value
    : undefined
}

const API_OPTION_WIDGET_NAMES = new Set<string>([
  LOWCODE_WIDGET_NAMES.SELECT,
  LOWCODE_WIDGET_NAMES.TREE_SELECT,
  LOWCODE_WIDGET_NAMES.RADIO,
  LOWCODE_WIDGET_NAMES.CHECKBOX,
])

const LowcodeApiOptionsField = defineComponent({
  name: 'LowcodeApiOptionsField',
  props: {
    widgetName: {
      type: String,
      required: true,
    },
    options: {
      type: Object as () => ILowcodeFormWidgetOptions & { disabled?: boolean },
      required: true,
    },
    field: {
      type: String,
      required: true,
    },
    modelValue: {
      type: null,
      default: undefined,
    },
    formData: {
      type: Object as () => Record<string, unknown> | undefined,
      default: undefined,
    },
    disabled: {
      type: Boolean,
      default: false,
    },
  },
  emits: ['update:modelValue'],
  setup(props, { emit }) {
    const apiRuntime = inject(LOWCODE_API_CONTEXT_KEY, null)
    const remoteOptions = ref<ILowcodeFormWidgetOption[]>([])
    const loading = ref(false)
    const innerValue = ref<unknown>(props.modelValue)
    let loadRequestId = 0
    const apiKey = computed(() => props.options.optionsApiKey ?? '')

    watch(() => props.modelValue, (value) => {
      innerValue.value = value
    })

    async function loadOptions() {
      const requestId = ++loadRequestId

      if (!apiRuntime || !apiKey.value) {
        remoteOptions.value = []
        loading.value = false
        return
      }

      loading.value = true

      try {
        const result = await apiRuntime.runApi(apiKey.value, {
          action: 'options',
          field: props.field,
          widget: {
            field: props.field,
            name: props.widgetName,
            options: props.options,
          },
          formData: props.formData,
        })

        if (requestId === loadRequestId) {
          remoteOptions.value = normalizeLowcodeApiOptions(result)
        }
      }
      catch {
        if (requestId === loadRequestId) {
          remoteOptions.value = []
        }
      }
      finally {
        if (requestId === loadRequestId) {
          loading.value = false
        }
      }
    }

    onMounted(loadOptions)
    watch(apiKey, loadOptions)

    return () => {
      const common = {
        'modelValue': innerValue.value,
        'onUpdate:modelValue': (next: unknown) => {
          innerValue.value = next
          emit('update:modelValue', next)
        },
        'disabled': props.disabled,
      }
      const list = remoteOptions.value

      switch (props.widgetName) {
        case LOWCODE_WIDGET_NAMES.SELECT:
          return h(ElSelect as any, {
            ...common,
            placeholder: props.options.placeholder || '请选择',
            multiple: props.options.multiple === true,
            clearable: true,
            loading: loading.value,
          }, {
            default: () => list.map(option => h(ElOption as any, {
              key: String(option.value),
              label: option.label,
              value: option.value,
            })),
          })
        case LOWCODE_WIDGET_NAMES.TREE_SELECT:
          return h(ElTreeSelect as any, {
            ...common,
            placeholder: props.options.placeholder || '请选择',
            data: list,
            nodeKey: 'value',
            props: { label: 'label', children: 'children' },
            clearable: true,
            loading: loading.value,
          })
        case LOWCODE_WIDGET_NAMES.RADIO:
          return h(ElRadioGroup as any, common, {
            default: () => list.map(option => h(ElRadio as any, {
              key: String(option.value),
              value: option.value,
            }, () => option.label)),
          })
        case LOWCODE_WIDGET_NAMES.CHECKBOX:
          return h(ElCheckboxGroup as any, common, {
            default: () => list.map(option => h(ElCheckbox as any, {
              key: String(option.value),
              value: option.value,
            }, () => option.label)),
          })
        default:
          return null
      }
    }
  },
})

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

export function createLowcodeFormItemRender(widgetName: string) {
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
    const disabled = options.disabled === true || params.disabled === true
    const common = {
      'modelValue': value,
      'onUpdate:modelValue': updateValue,
      disabled,
    }

    if (options.optionsSource === 'api' && API_OPTION_WIDGET_NAMES.has(widgetName)) {
      return [
        h(LowcodeApiOptionsField, {
          'widgetName': widgetName,
          'options': options,
          'field': field,
          'modelValue': value,
          'onUpdate:modelValue': updateValue,
          'formData': data,
          'disabled': disabled,
        }),
      ]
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
            'options': options,
            'disabled': disabled,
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

export function createLowcodeTableRender(widgetName: string) {
  return function (renderOpts: Record<string, unknown>, params: { row?: Record<string, unknown>, column?: { field?: string } }) {
    const field = params.column?.field ?? ''
    const value = params.row?.[field]

    return h('span', formatLowcodeWidgetValue({
      name: widgetName,
      options: readOptions(renderOpts),
    }, value))
  }
}

export function createLowcodeRuntimeRenderer(name: string, definition: ILowcodeWidgetDefinition): Record<string, unknown> {
  return {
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
    renderFormItemContent: createLowcodeFormItemRender(name),
    renderTableDefault: createLowcodeTableRender(name),
  }
}

export function createLowcodeListActionRenderers(): Record<string, Record<string, unknown>> {
  return {
    [LOWCODE_LIST_ACTION_CODES.DETAIL]: {
      createListDesignSettingActionButtonConfig: () => ({
        name: '详情',
        icon: '',
        status: 'primary',
        permissionCode: '',
      }),
    },
    [LOWCODE_LIST_ACTION_CODES.EDIT]: {
      createListDesignSettingActionButtonConfig: () => ({
        name: '编辑',
        icon: 'vxe-icon-edit',
        status: 'primary',
        permissionCode: PermissionEnum.LOWCODE_RECORD_UPDATE,
      }),
    },
    [LOWCODE_LIST_ACTION_CODES.DELETE]: {
      createListDesignSettingActionButtonConfig: () => ({
        name: '删除',
        icon: 'vxe-icon-delete',
        status: 'danger',
        permissionCode: PermissionEnum.LOWCODE_RECORD_REMOVE,
      }),
    },
  }
}

let registered = false

/** 注册运行时轻量渲染器：不引入设计器配置面板等设计期代码 */
export function registerLowcodeRuntimeWidgets() {
  if (registered) {
    return
  }

  registered = true

  const renderers: Record<string, Record<string, unknown>> = {}

  for (const [name, definition] of Object.entries(LOWCODE_WIDGET_DEFINITIONS)) {
    renderers[name] = createLowcodeRuntimeRenderer(name, definition)
  }

  Object.assign(renderers, createLowcodeListActionRenderers())
  VxeUI.renderer.mixin(renderers)
}
