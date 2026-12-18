import type { PropType, VNode } from 'vue'
import type { ILowcodeFormWidget, ILowcodeFormWidgetOption } from '~shared/types'
import { ElButton, ElInput } from 'element-plus'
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

    watch(() => props.widget, (widget, oldWidget) => {
      if (widget !== oldWidget) {
        text.value = JSON.stringify(widget.options?.options ?? [], null, 2)
      }
    })

    function handleInput(value: string) {
      text.value = value

      try {
        const parsed = JSON.parse(value) as unknown

        if (Array.isArray(parsed)) {
          props.widget.options.options = parsed as ILowcodeFormWidgetOption[]
        }
      }
      catch {}
    }

    return () => h(ElInput, {
      'modelValue': text.value,
      'onUpdate:modelValue': handleInput,
      'type': 'textarea',
      'rows': 5,
      'placeholder': 'JSON 树形选项，例如 [{"label":"节点1","value":"node1","children":[...]}]',
    })
  },
})

function buildTreeOptionsEditor(widget: ILowcodeFormWidget): VNode {
  const FormItem = VxeUI.getComponent('VxeFormItem')

  return h(FormItem, { title: '树形选项' }, {
    default: () => h(TreeOptionsField, { widget }),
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
        h(ElInput, {
          'modelValue': `${option.value ?? ''}`,
          'placeholder': '提交值',
          'onUpdate:modelValue': (value: string) => {
            option.value = value
          },
        }),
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

      if (OPTION_WIDGET_NAMES.has(type)) {
        items.push(buildOptionsEditor(widget))
      }

      if (type === LOWCODE_WIDGET_NAMES.TREE_SELECT) {
        items.push(buildTreeOptionsEditor(widget))
      }

      const defaultValueItem = buildDefaultValueItem(widget)

      if (defaultValueItem) {
        items.push(defaultValueItem)
      }

      return h(Form, {
        class: 'vxe-form-design--widget-render-form-wrapper',
        vertical: true,
        span: 24,
        titleBold: true,
        titleOverflow: true,
        data: widget,
      }, {
        default: () => items,
      })
    }
  },
})
