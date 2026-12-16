import type { MaybeRefOrGetter } from 'vue'
import type { VxeFormItemProps } from 'vxe-pc-ui'
import type { VxeGridPropTypes } from 'vxe-table'
import { ElButton } from 'element-plus'
import { cloneDeep } from 'es-toolkit/compat'
import { computed, h, ref, toValue } from 'vue'

interface IUseGridSearchFormOptions {
  showNumber?: number
  defaultValues?: Record<string, any>
  labelWidth?: string | number
  span?: number | string
}

function normalizeWidth(width: string | number) {
  return typeof width === 'number'
    ? `${width}px`
    : width
}

/** 日期范围选择器内容较长，默认占两个网格列宽，避免时间文案被裁切 */
function resolveItemSpan(item: VxeFormItemProps, defaultSpan: number | string) {
  if (item.span !== undefined) {
    return item.span
  }

  const itemRender = item.itemRender as { name?: string, props?: { type?: string } } | undefined
  const isRangePicker = itemRender?.name === 'ElDatePicker'
    && typeof itemRender.props?.type === 'string'
    && itemRender.props.type.includes('range')
  const numericSpan = Number(defaultSpan)

  if (!isRangePicker || Number.isNaN(numericSpan)) {
    return defaultSpan
  }

  return Math.min(numericSpan * 2, 24)
}

/**
 * 生成 vxe-grid 原生搜索表单配置
 *
 * items 为原生 vxe-form 表单项，配合 plugin-render-element 渲染 Element Plus 控件；
 * 自动追加查询/重置/展开收起操作项，并处理 showNumber 折叠与默认值/resetValue。
 */
export function useGridSearchForm(
  items: MaybeRefOrGetter<VxeFormItemProps[]>,
  options: IUseGridSearchFormOptions = {},
) {
  const {
    showNumber = 2,
    defaultValues = {},
    labelWidth = '80px',
    span = 6,
  } = options
  const collapsed = ref(true)

  const formConfig = computed<VxeGridPropTypes.FormConfig>(() => {
    const sourceItems = toValue(items)
    const collapsable = sourceItems.length > showNumber

    const normalizedItems: VxeFormItemProps[] = sourceItems.map((item, index) => {
      const field = item.field
      const defaultValue = field && field in defaultValues
        ? cloneDeep(defaultValues[field])
        : undefined
      const next: VxeFormItemProps = {
        ...item,
        span: resolveItemSpan(item, span),
      }

      if (collapsable && index >= showNumber) {
        next.folding = true
      }
      if (defaultValue !== undefined) {
        next.resetValue = defaultValue
        next.itemRender = {
          ...item.itemRender,
          defaultValue,
        }
      }
      return next
    })

    const actionItem: VxeFormItemProps = {
      field: '__gridSearchActions',
      title: '',
      span,
      showTitle: false,
      slots: {
        default: (params: any) => {
          const $form = params?.$form
          const $grid = params?.$grid
          const actions = [
            h(ElButton, { type: 'primary', nativeType: 'submit' }, () => '查询'),
            h(ElButton, {
              onClick: () => {
                $form?.reset?.()
                // vxe-form.reset() 只重置字段值不派发 reset 事件，这里主动触发代理重载
                if ($grid?.commitProxy) {
                  void $grid.commitProxy('reload')
                }
                else {
                  $form?.handleSubmitEvent?.(new Event('submit'))
                }
              },
            }, () => '重置'),
          ]
          if (collapsable) {
            actions.push(h(ElButton, {
              type: 'primary',
              link: true,
              onClick: () => {
                collapsed.value = !collapsed.value
              },
            }, () => (collapsed.value ? '展开' : '收起')))
          }
          return h('div', { class: 'grid-search-actions' }, actions)
        },
      },
    }

    return {
      items: [...normalizedItems, actionItem],
      titleWidth: normalizeWidth(labelWidth),
      titleAlign: 'left',
      collapseStatus: collapsable ? collapsed.value : false,
      padding: false,
      span,
    }
  })

  return {
    formConfig,
  }
}
