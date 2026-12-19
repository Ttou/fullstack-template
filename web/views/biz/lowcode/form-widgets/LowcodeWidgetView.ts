import type { PropType } from 'vue'
import type { ILowcodeFormWidget } from '~shared/types'
import { defineComponent, h } from 'vue'
import { VxeUI } from 'vxe-pc-ui/es/ui'

/** 低代码表单控件渲染：与 vxe-form-view / 列表设计器共用同一套 renderer */
export const LowcodeWidgetView = defineComponent({
  name: 'LowcodeWidgetView',
  props: {
    renderOpts: {
      type: Object as PropType<Record<string, unknown>>,
      default: () => ({}),
    },
    renderParams: {
      type: Object as PropType<{ widget: ILowcodeFormWidget, disabled?: boolean, readonly?: boolean }>,
      default: () => ({}) as { widget: ILowcodeFormWidget },
    },
  },
  setup(props) {
    const FormItem = VxeUI.getComponent('VxeFormItem')

    return () => {
      const { widget } = props.renderParams
      const disabled = Boolean(props.renderParams?.disabled || props.renderParams?.readonly)

      const span = Number(widget.options?.span)
      const spanClass = Number.isInteger(span) && span >= 1 && span <= 24
        ? `lowcode-form-item-span-${span}`
        : ''

      return h(FormItem, {
        class: [
          'vxe-form-design--widget-render-form-item',
          'lowcode-form-widget',
          `widget-${widget.name}`,
          spanClass,
        ],
        field: widget.field,
        title: widget.title,
        itemRender: {
          name: widget.name,
          props: {
            ...widget.options,
            disabled,
          },
        },
      })
    }
  },
})
