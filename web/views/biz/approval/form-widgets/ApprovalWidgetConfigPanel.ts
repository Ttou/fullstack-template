import type { PropType, VNode } from 'vue'
import type { IApprovalFormWidget, IApprovalFormWidgetOption } from '~shared/types'
import { ElButton, ElInput } from 'element-plus'
import { defineComponent, h } from 'vue'
import { VxeUI } from 'vxe-pc-ui/es/ui'
import { APPROVAL_WIDGET_NAMES } from '~shared/utils'

const DATE_TYPE_OPTIONS = [
  { label: '日期', value: 'date' },
  { label: '日期时间', value: 'datetime' },
  { label: '时间', value: 'time' },
]

const OPTION_WIDGET_NAMES = new Set<string>([
  APPROVAL_WIDGET_NAMES.SELECT,
  APPROVAL_WIDGET_NAMES.RADIO,
  APPROVAL_WIDGET_NAMES.CHECKBOX,
])

function normalizeOptions(options: IApprovalFormWidgetOption[] | undefined): IApprovalFormWidgetOption[] {
  return (options ?? []).map(item => ({
    label: `${item.label ?? item.value ?? ''}`,
    value: item.value,
  }))
}

/** 字段配置表单项：基于 plugin-render-element 的 El* 渲染器绑定 widget 字段 */
function buildFieldItem(field: string, title: string, itemRender: Record<string, unknown>) {
  const FormItem = VxeUI.getComponent('VxeFormItem')

  return h(FormItem, {
    title,
    field,
    itemRender,
  })
}

/** 选项列表编辑：label 展示、value 提交 */
function buildOptionsEditor(widget: IApprovalFormWidget): VNode {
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

/** 默认值编辑：按控件类型选择对应 Element Plus 控件 */
function buildDefaultValueItem(widget: IApprovalFormWidget): VNode | null {
  const type = widget.name
  const options = widget.options ?? {}

  if (type === APPROVAL_WIDGET_NAMES.UPLOAD) {
    return null
  }

  if (type === APPROVAL_WIDGET_NAMES.NUMBER) {
    return buildFieldItem('options.defaultValue', '默认值', {
      name: 'ElInputNumber',
      props: { controlsPosition: 'right', placeholder: '请输入默认值' },
    })
  }

  if (type === APPROVAL_WIDGET_NAMES.SWITCH) {
    return buildFieldItem('options.defaultValue', '默认值', { name: 'ElSwitch' })
  }

  if (OPTION_WIDGET_NAMES.has(type)) {
    const optionProps = { label: 'label', value: 'value' }

    if (type === APPROVAL_WIDGET_NAMES.CHECKBOX || (type === APPROVAL_WIDGET_NAMES.SELECT && options.multiple === true)) {
      return buildFieldItem('options.defaultValue', '默认值', {
        name: 'ElSelect',
        props: { multiple: true, clearable: true, placeholder: '请选择默认值' },
        options: normalizeOptions(options.options),
        optionProps,
      })
    }

    return buildFieldItem('options.defaultValue', '默认值', {
      name: type === APPROVAL_WIDGET_NAMES.SELECT
        ? 'ElSelect'
        : 'ElRadioGroup',
      props: { clearable: true, placeholder: '请选择默认值' },
      options: normalizeOptions(options.options),
      optionProps,
    })
  }

  if (type === APPROVAL_WIDGET_NAMES.DATE) {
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

/** 控件属性表单：按控件类型渲染可配置项 */
export const ApprovalWidgetConfigPanel = defineComponent({
  name: 'ApprovalWidgetConfigPanel',
  props: {
    renderOpts: {
      type: Object as PropType<Record<string, unknown>>,
      default: () => ({}),
    },
    renderParams: {
      type: Object as PropType<{ widget: IApprovalFormWidget }>,
      default: () => ({}) as { widget: IApprovalFormWidget },
    },
  },
  setup(props) {
    const Form = VxeUI.getComponent('VxeForm')

    return () => {
      const { widget } = props.renderParams
      const type = widget.name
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

      if (type === APPROVAL_WIDGET_NAMES.INPUT
        || type === APPROVAL_WIDGET_NAMES.TEXTAREA
        || type === APPROVAL_WIDGET_NAMES.NUMBER
        || type === APPROVAL_WIDGET_NAMES.SELECT
        || type === APPROVAL_WIDGET_NAMES.DATE) {
        items.push(buildFieldItem('options.placeholder', '占位提示', {
          name: 'ElInput',
          props: { placeholder: '请输入占位文本' },
        }))
      }

      if (type === APPROVAL_WIDGET_NAMES.INPUT || type === APPROVAL_WIDGET_NAMES.TEXTAREA) {
        items.push(buildFieldItem('options.maxlength', '最大长度', {
          name: 'ElInputNumber',
          props: { min: 1, max: 5000, controlsPosition: 'right' },
        }))
      }

      if (type === APPROVAL_WIDGET_NAMES.NUMBER) {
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

      if (type === APPROVAL_WIDGET_NAMES.SELECT) {
        items.push(buildFieldItem('options.multiple', '多选', { name: 'ElSwitch' }))
      }

      if (type === APPROVAL_WIDGET_NAMES.DATE) {
        items.push(buildFieldItem('options.dateType', '日期类型', {
          name: 'ElSelect',
          props: { placeholder: '请选择日期类型' },
          options: DATE_TYPE_OPTIONS,
        }))
      }

      if (type === APPROVAL_WIDGET_NAMES.UPLOAD) {
        items.push(buildFieldItem('options.limit', '最多上传', {
          name: 'ElInputNumber',
          props: { min: 1, max: 20, controlsPosition: 'right' },
        }))
      }

      if (OPTION_WIDGET_NAMES.has(type)) {
        items.push(buildOptionsEditor(widget))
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
