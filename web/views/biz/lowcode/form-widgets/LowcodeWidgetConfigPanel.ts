import type { PropType, VNode } from 'vue'
import type { ILowcodeFormWidget, ILowcodeFormWidgetOption } from '~shared/types'
import type { ILowcodeFormWidgetOptionsWithError, ILowcodeFormWidgetWithError } from './config-validation'
import { ElButton, ElInput, ElInputNumber, ElOption, ElSelect } from 'element-plus'
import { defineComponent, h, ref, watch } from 'vue'
import { VxeUI } from 'vxe-pc-ui/es/ui'
import { LOWCODE_WIDGET_NAMES } from '~shared/utils'

const DATE_TYPE_OPTIONS = [
  { label: '日期', value: 'date' },
  { label: '日期时间', value: 'datetime' },
  { label: '时间', value: 'time' },
]

const OPTION_WIDGET_NAMES = new Set<string>([
  LOWCODE_WIDGET_NAMES.SELECT,
  LOWCODE_WIDGET_NAMES.RADIO,
  LOWCODE_WIDGET_NAMES.CHECKBOX,
])

const NUMBER_WIDGET_NAMES = new Set<string>([
  LOWCODE_WIDGET_NAMES.NUMBER,
  LOWCODE_WIDGET_NAMES.AMOUNT,
])

const API_OPTIONS_WIDGET_NAMES = new Set<string>([
  ...OPTION_WIDGET_NAMES,
  LOWCODE_WIDGET_NAMES.TREE_SELECT,
])

const OPTIONS_SOURCE_OPTIONS = [
  { label: '静态配置', value: 'static' },
  { label: '接口获取', value: 'api' },
]

export interface ILowcodeApiOptionItem {
  label: string
  value: string
}

function normalizeOptions(options: ILowcodeFormWidgetOption[] | undefined): ILowcodeFormWidgetOption[] {
  return (options ?? []).map(item => ({
    label: `${item.label ?? item.value ?? ''}`,
    value: item.value,
  }))
}

function buildFieldItem(field: string, title: string, itemRender: Record<string, unknown>) {
  const FormItem = VxeUI.getComponent('VxeFormItem')

  return h(FormItem, {
    title,
    field,
    itemRender,
  })
}

const OPTION_VALUE_TYPES = [
  { label: '文本', value: 'string' },
  { label: '数字', value: 'number' },
  { label: '布尔', value: 'boolean' },
] as const

type OptionValueType = typeof OPTION_VALUE_TYPES[number]['value']

function readOptionValueType(option: ILowcodeFormWidgetOption): OptionValueType {
  if (typeof option.value === 'number') {
    return 'number'
  }

  if (typeof option.value === 'boolean') {
    return 'boolean'
  }

  return 'string'
}

function convertOptionValue(value: unknown, type: OptionValueType): string | number | boolean {
  if (type === 'number') {
    const next = typeof value === 'number'
      ? value
      : Number(value)

    return Number.isFinite(next)
      ? next
      : 0
  }

  if (type === 'boolean') {
    return typeof value === 'boolean'
      ? value
      : value === 'true' || value === '1' || value === 1
  }

  return value === undefined || value === null
    ? ''
    : String(value)
}

function isValidOptionTree(value: unknown): value is ILowcodeFormWidgetOption[] {
  if (!Array.isArray(value)) {
    return false
  }

  return value.every((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return false
    }

    const option = item as Record<string, unknown>

    if (typeof option.label !== 'string' || !['string', 'number', 'boolean'].includes(typeof option.value)) {
      return false
    }

    return option.children === undefined || isValidOptionTree(option.children)
  })
}

const TreeOptionsField = defineComponent({
  name: 'LowcodeTreeOptionsField',
  props: {
    widget: {
      type: Object as PropType<ILowcodeFormWidget>,
      required: true,
    },
  },
  setup(props) {
    const text = ref(JSON.stringify(props.widget.options?.options ?? [], null, 2))
    const error = ref('')

    function setError(message: string) {
      error.value = message
      const target = props.widget as ILowcodeFormWidgetWithError
      const optionsTarget = props.widget.options as ILowcodeFormWidgetOptionsWithError | undefined

      if (message) {
        target.__configError = message

        if (optionsTarget) {
          optionsTarget.__configError = message
        }
      }
      else {
        delete target.__configError
        delete optionsTarget?.__configError
      }
    }

    watch(() => props.widget, (widget, oldWidget) => {
      if (widget !== oldWidget) {
        text.value = JSON.stringify(widget.options?.options ?? [], null, 2)
        setError('')
      }
    })

    function handleInput(value: string) {
      text.value = value

      try {
        const parsed = JSON.parse(value) as unknown

        if (!isValidOptionTree(parsed)) {
          setError('树形选项需为 JSON 数组，节点需包含 label 与 value')
          return
        }

        props.widget.options.options = parsed
        setError('')
      }
      catch {
        setError('树形选项 JSON 解析失败，请检查格式')
      }
    }

    return () => h('div', { class: 'lowcode-tree-options-field' }, [
      h(ElInput, {
        'modelValue': text.value,
        'onUpdate:modelValue': handleInput,
        'type': 'textarea',
        'rows': 5,
        'placeholder': 'JSON 树形选项，例如 [{"label":"节点1","value":"node1","children":[...]}]',
      }),
      error.value
        ? h('div', {
            style: {
              marginTop: '4px',
              fontSize: '12px',
              color: 'var(--el-color-danger)',
            },
          }, error.value)
        : null,
    ])
  },
})

function buildTreeOptionsEditor(widget: ILowcodeFormWidget): VNode {
  const FormItem = VxeUI.getComponent('VxeFormItem')

  return h(FormItem, { title: '树形选项' }, {
    default: () => h(TreeOptionsField, { widget }),
  })
}

function buildOptionValueEditor(option: ILowcodeFormWidgetOption): VNode {
  const valueType = readOptionValueType(option)

  if (valueType === 'number') {
    return h(ElInputNumber, {
      modelValue: option.value as number,
      controlsPosition: 'right',
      style: {
        width: '130px',
      },
      onUpdate: (value: number | undefined) => {
        option.value = typeof value === 'number' && Number.isFinite(value)
          ? value
          : 0
      },
    })
  }

  if (valueType === 'boolean') {
    return h(ElSelect, {
      'modelValue': option.value,
      'style': {
        width: '110px',
      },
      'onUpdate:modelValue': (value: boolean) => {
        option.value = value === true
      },
    }, {
      default: () => [
        h(ElOption, { label: '是', value: true }),
        h(ElOption, { label: '否', value: false }),
      ],
    })
  }

  return h(ElInput, {
    'modelValue': `${option.value ?? ''}`,
    'placeholder': '提交值',
    'onUpdate:modelValue': (value: string) => {
      option.value = value
    },
  })
}

function buildOptionsEditor(widget: ILowcodeFormWidget): VNode {
  const FormItem = VxeUI.getComponent('VxeFormItem')
  const list = widget.options?.options ?? []

  const addOption = () => {
    const next = list.length + 1
    widget.options.options = [
      ...list,
      { label: `选项${next}`, value: `option${next}` },
    ]
  }

  const removeOption = (index: number) => {
    widget.options.options = list.filter((_, itemIndex) => itemIndex !== index)
  }

  return h(FormItem, { title: '选项' }, {
    default: () => [
      ...list.map((option, index) => h('div', {
        key: index,
        style: {
          display: 'flex',
          gap: '4px',
          alignItems: 'center',
          marginBottom: '4px',
        },
      }, [
        h(ElInput, {
          'modelValue': option.label,
          'placeholder': '显示文本',
          'onUpdate:modelValue': (value: string) => {
            option.label = value
          },
        }),
        h(ElSelect, {
          'modelValue': readOptionValueType(option),
          'style': {
            width: '92px',
          },
          'onUpdate:modelValue': (value: OptionValueType) => {
            option.value = convertOptionValue(option.value, value)
          },
        }, {
          default: () => OPTION_VALUE_TYPES.map(item => h(ElOption, {
            key: item.value,
            label: item.label,
            value: item.value,
          })),
        }),
        buildOptionValueEditor(option),
        h(ElButton, {
          link: true,
          type: 'danger',
          onClick: () => removeOption(index),
        }, () => '删除'),
      ])),
      h(ElButton, {
        link: true,
        type: 'primary',
        onClick: addOption,
      }, () => '添加选项'),
    ],
  })
}

function buildDefaultValueItem(widget: ILowcodeFormWidget): VNode | null {
  const type = widget.name
  const options = widget.options ?? {}

  if (type === LOWCODE_WIDGET_NAMES.UPLOAD
    || type === LOWCODE_WIDGET_NAMES.IMAGE
    || type === LOWCODE_WIDGET_NAMES.TREE_SELECT) {
    return null
  }

  if (type === LOWCODE_WIDGET_NAMES.NUMBER
    || type === LOWCODE_WIDGET_NAMES.AMOUNT
    || type === LOWCODE_WIDGET_NAMES.RATE
    || type === LOWCODE_WIDGET_NAMES.SLIDER) {
    return buildFieldItem('options.defaultValue', '默认值', {
      name: 'ElInputNumber',
      props: { controlsPosition: 'right', placeholder: '请输入默认值' },
    })
  }

  if (type === LOWCODE_WIDGET_NAMES.SWITCH) {
    return buildFieldItem('options.defaultValue', '默认值', { name: 'ElSwitch' })
  }

  if (OPTION_WIDGET_NAMES.has(type)) {
    const optionProps = { label: 'label', value: 'value' }

    if (type === LOWCODE_WIDGET_NAMES.CHECKBOX || (type === LOWCODE_WIDGET_NAMES.SELECT && options.multiple === true)) {
      return buildFieldItem('options.defaultValue', '默认值', {
        name: 'ElSelect',
        props: { multiple: true, clearable: true, placeholder: '请选择默认值' },
        options: normalizeOptions(options.options),
        optionProps,
      })
    }

    return buildFieldItem('options.defaultValue', '默认值', {
      name: type === LOWCODE_WIDGET_NAMES.SELECT
        ? 'ElSelect'
        : 'ElRadioGroup',
      props: { clearable: true, placeholder: '请选择默认值' },
      options: normalizeOptions(options.options),
      optionProps,
    })
  }

  if (type === LOWCODE_WIDGET_NAMES.DATE) {
    const format = options.dateType === 'time'
      ? 'HH:mm'
      : options.dateType === 'datetime'
        ? 'YYYY-MM-DD HH:mm:ss'
        : 'YYYY-MM-DD'

    return buildFieldItem('options.defaultValue', '默认值', {
      name: 'ElInput',
      props: { placeholder: `格式如 ${format}` },
    })
  }

  return buildFieldItem('options.defaultValue', '默认值', {
    name: 'ElInput',
    props: { placeholder: '请输入默认值' },
  })
}

/** 控件属性面板：按控件类型渲染可配置项 */
export const LowcodeWidgetConfigPanel = defineComponent({
  name: 'LowcodeWidgetConfigPanel',
  props: {
    renderOpts: {
      type: Object as PropType<Record<string, unknown>>,
      default: () => ({}),
    },
    renderParams: {
      type: Object as PropType<{ widget: ILowcodeFormWidget }>,
      default: () => ({}) as { widget: ILowcodeFormWidget },
    },
    apiOptions: {
      type: Array as PropType<ILowcodeApiOptionItem[]>,
      default: () => [],
    },
  },
  setup(props) {
    const Form = VxeUI.getComponent('VxeForm')

    return () => {
      const { widget } = props.renderParams
      const type = widget.name

      if (type === LOWCODE_WIDGET_NAMES.SWITCH && widget.options.defaultValue === undefined) {
        widget.options.defaultValue = false
      }

      if (type === LOWCODE_WIDGET_NAMES.RATE && widget.options.allowHalf === undefined) {
        widget.options.allowHalf = false
      }

      const items: VNode[] = [
        buildFieldItem('title', '标题', {
          name: 'ElInput',
          props: { placeholder: '请输入标题' },
        }),
        buildFieldItem('field', '字段名', {
          name: 'ElInput',
          props: { placeholder: '请输入字段名' },
        }),
        buildFieldItem('required', '必填', { name: 'ElSwitch' }),
      ]

      if (type === LOWCODE_WIDGET_NAMES.INPUT
        || type === LOWCODE_WIDGET_NAMES.TEXTAREA
        || type === LOWCODE_WIDGET_NAMES.NUMBER
        || type === LOWCODE_WIDGET_NAMES.AMOUNT
        || type === LOWCODE_WIDGET_NAMES.SELECT
        || type === LOWCODE_WIDGET_NAMES.TREE_SELECT
        || type === LOWCODE_WIDGET_NAMES.DATE) {
        items.push(buildFieldItem('options.placeholder', '占位提示', {
          name: 'ElInput',
          props: { placeholder: '请输入占位文本' },
        }))
      }

      if (type === LOWCODE_WIDGET_NAMES.INPUT || type === LOWCODE_WIDGET_NAMES.TEXTAREA) {
        items.push(buildFieldItem('options.maxlength', '最大长度', {
          name: 'ElInputNumber',
          props: { min: 1, max: 5000, controlsPosition: 'right' },
        }))
      }

      if (NUMBER_WIDGET_NAMES.has(type)) {
        items.push(
          buildFieldItem('options.min', '最小值', {
            name: 'ElInputNumber',
            props: { controlsPosition: 'right' },
          }),
          buildFieldItem('options.max', '最大值', {
            name: 'ElInputNumber',
            props: { controlsPosition: 'right' },
          }),
          buildFieldItem('options.step', '步长', {
            name: 'ElInputNumber',
            props: { controlsPosition: 'right' },
          }),
          buildFieldItem('options.precision', '小数位', {
            name: 'ElInputNumber',
            props: { min: 0, max: 10, controlsPosition: 'right' },
          }),
        )
      }

      if (type === LOWCODE_WIDGET_NAMES.SLIDER) {
        items.push(
          buildFieldItem('options.min', '最小值', {
            name: 'ElInputNumber',
            props: { controlsPosition: 'right' },
          }),
          buildFieldItem('options.max', '最大值', {
            name: 'ElInputNumber',
            props: { controlsPosition: 'right' },
          }),
          buildFieldItem('options.step', '步长', {
            name: 'ElInputNumber',
            props: { min: 0.1, controlsPosition: 'right' },
          }),
        )
      }

      if (type === LOWCODE_WIDGET_NAMES.RATE) {
        items.push(
          buildFieldItem('options.max', '最高分', {
            name: 'ElInputNumber',
            props: { min: 1, max: 10, controlsPosition: 'right' },
          }),
          buildFieldItem('options.allowHalf', '允许半星', { name: 'ElSwitch' }),
        )
      }

      if (type === LOWCODE_WIDGET_NAMES.SELECT) {
        items.push(buildFieldItem('options.multiple', '多选', { name: 'ElSwitch' }))
      }

      if (type === LOWCODE_WIDGET_NAMES.UPLOAD || type === LOWCODE_WIDGET_NAMES.IMAGE) {
        items.push(buildFieldItem('options.limit', '最多上传', {
          name: 'ElInputNumber',
          props: { min: 1, max: 20, controlsPosition: 'right' },
        }))
      }

      if (type === LOWCODE_WIDGET_NAMES.DATE) {
        items.push(buildFieldItem('options.dateType', '日期类型', {
          name: 'ElSelect',
          props: { placeholder: '请选择日期类型' },
          options: DATE_TYPE_OPTIONS,
        }))
      }

      const supportApiOptions = API_OPTIONS_WIDGET_NAMES.has(type)

      if (supportApiOptions && !widget.options.optionsSource) {
        widget.options.optionsSource = 'static'
      }

      const useApiOptions = supportApiOptions && widget.options.optionsSource === 'api'

      if (supportApiOptions) {
        items.push(buildFieldItem('options.optionsSource', '选项来源', {
          name: 'ElSelect',
          props: { placeholder: '请选择选项来源' },
          options: OPTIONS_SOURCE_OPTIONS,
        }))
      }

      if (useApiOptions) {
        items.push(buildFieldItem('options.optionsApiKey', '选项接口', {
          name: 'ElSelect',
          props: {
            placeholder: props.apiOptions.length > 0
              ? '请选择接口'
              : '请先在接口配置中新增接口',
            clearable: true,
            filterable: true,
          },
          options: props.apiOptions,
        }))
      }

      if (OPTION_WIDGET_NAMES.has(type) && !useApiOptions) {
        items.push(buildOptionsEditor(widget))
      }

      if (type === LOWCODE_WIDGET_NAMES.TREE_SELECT && !useApiOptions) {
        items.push(buildTreeOptionsEditor(widget))
      }

      if (!useApiOptions) {
        const defaultValueItem = buildDefaultValueItem(widget)

        if (defaultValueItem) {
          items.push(defaultValueItem)
        }
      }

      return h(Form, {
        class: 'vxe-form-design--widget-render-form-wrapper',
        vertical: false,
        titleWidth: '82px',
        titleAlign: 'left',
        titleColon: false,
        titleBold: false,
        titleOverflow: true,
        span: 24,
        data: widget,
      }, {
        default: () => items,
      })
    }
  },
})
