import type { VxeGridPropTypes } from 'vxe-table'
import type { IGridActionButton, IGridActionButtonContext, IGridActionConfig, IGridPageInfo } from '~web/types/components'
import { Icon } from '@iconify/vue'
import { ElDropdown, ElDropdownItem, ElDropdownMenu, ElLink, ElMessageBox } from 'element-plus'
import { h, unref } from 'vue'

export const gridCheckboxColumn: VxeGridPropTypes.Column = {
  type: 'checkbox',
  width: 40,
  fixed: 'left',
  align: 'center',
  headerAlign: 'center',
}

export const gridSeqColumn: VxeGridPropTypes.Column = {
  type: 'seq',
  title: '序号',
  width: 60,
  fixed: 'left',
  align: 'center',
  headerAlign: 'center',
}

/** 生成 vxe-grid 原生分页配置 */
export function createGridPagerConfig(defaultPageInfo: Partial<IGridPageInfo> = {}): VxeGridPropTypes.PagerConfig {
  return {
    currentPage: defaultPageInfo.page ?? 1,
    pageSize: defaultPageInfo.pageSize ?? 20,
    pageSizes: [
      10,
      20,
      30,
      40,
      50,
      100,
      200,
      300,
      400,
      500,
    ],
    layouts: [
      'Total',
      'Sizes',
      'PrevPage',
      'Number',
      'NextPage',
      'Jump',
    ],
    align: 'right',
  }
}

/**
 * 生成 vxe-grid 原生代理请求配置
 *
 * 将搜索表单值与当前分页参数展开后传给业务 request，
 * 并把接口返回的 { data, total } 交给 vxe-grid 解析。
 */
export function createGridProxyConfig<T = any>(options: {
  request: (params: Record<string, any>) => Promise<{ data: T[], total?: number } | T[]>
  defaultPageInfo?: Partial<IGridPageInfo>
  immediate?: boolean
}): VxeGridPropTypes.ProxyConfig {
  const defaultPage = options.defaultPageInfo?.page ?? 1
  const defaultPageSize = options.defaultPageInfo?.pageSize ?? 20

  return {
    enabled: true,
    autoLoad: options.immediate !== false,
    showLoading: true,
    showResponseMsg: false,
    form: true,
    formOptions: {
      submitMode: 'reload',
      resetMode: 'reset',
    },
    seq: true,
    response: {
      result: 'data',
      total: 'total',
      list: 'data',
    },
    ajax: {
      query: async ({ page, form }) => {
        const params = {
          ...(form ?? {}),
          page: Number(page?.currentPage ?? defaultPage),
          pageSize: Number(page?.pageSize ?? defaultPageSize),
        }
        const result = await options.request(params)
        if (Array.isArray(result)) {
          return { data: result, total: result.length }
        }
        const data = result?.data ?? []
        return {
          data,
          total: result?.total ?? data.length,
        }
      },
    },
  }
}

function resolveValue<T>(value: T | ((...args: any[]) => T), ...args: any[]): T {
  return typeof value === 'function'
    ? (value as (...params: any[]) => T)(...args)
    : value
}

function resolveButtonContext(button: IGridActionButton, row: any, index: number): IGridActionButtonContext {
  return {
    text: String(resolveValue(button.text, row, index, button) ?? ''),
    row,
    buttonRow: button,
    index,
  }
}

function resolveConfirmMessage(
  value: string | ((params: IGridActionButtonContext) => string) | undefined,
  context: IGridActionButtonContext,
  fallback: string,
) {
  if (typeof value === 'function') {
    return value(context) || fallback
  }
  return value || fallback
}

async function runButtonHandler(button: IGridActionButton, context: IGridActionButtonContext) {
  try {
    if (button.confirm) {
      if (button.onClick) {
        await button.onClick(context)
      }

      const confirm = button.confirm
      const message = resolveConfirmMessage(confirm.message, context, '确定执行该操作吗？')
      const title = resolveConfirmMessage(confirm.title, context, '提示')

      await ElMessageBox.confirm(message, title, confirm.options)
        .then(async () => {
          await button.onConfirm?.(context)
        })
        .catch(() => {
          button.onCancel?.(context)
        })
      return
    }

    await button.onClick?.(context)
  }
  catch {}
}

function renderActionLink(button: IGridActionButton, row: any, index: number) {
  const context = resolveButtonContext(button, row, index)
  const buttonProps = resolveValue(button.props, row, index, button) ?? {}
  const buttonDisabled = resolveValue(button.disabled, row, index, button)
  const disabled = unref(buttonDisabled) === true || buttonProps.disabled === true

  const linkProps: Record<string, any> = {
    type: buttonProps.type ?? 'primary',
    size: 'small',
    style: 'cursor: pointer;',
    ...buttonProps,
    disabled,
    onClick: (event: Event) => {
      void runButtonHandler(button, { ...context, e: event })
    },
  }
  delete linkProps.href

  return h(ElLink, linkProps, {
    default: () => context.text,
  })
}

function renderActionButtons(config: IGridActionConfig, row: any, index: number) {
  const buttons = config.buttons ?? []
  const visibleButtons = buttons.filter(button => unref(resolveValue(button.show, row, index, button)) !== false)
  if (visibleButtons.length === 0) {
    return null
  }

  const showNumber = config.showNumber ?? 3
  const showMore = visibleButtons.length > showNumber
  const preButtons = showMore
    ? visibleButtons.slice(0, showNumber)
    : visibleButtons
  const nextButtons = showMore
    ? visibleButtons.slice(showNumber)
    : []

  const children: any[] = preButtons.map(button => renderActionLink(button, row, index))
  if (showMore) {
    children.push(
      h(ElDropdown, { trigger: 'click' }, {
        default: () => h('span', { class: 'grid-action-buttons__more' }, [
          h('span', '更多'),
          h(Icon, { icon: 'ep:arrow-down' }),
        ]),
        dropdown: () => h(ElDropdownMenu, {}, () => nextButtons.map(button => h(
          ElDropdownItem,
          {},
          () => renderActionLink(button, row, index),
        ))),
      }),
    )
  }

  return h('div', { class: 'grid-action-buttons' }, children)
}

/** 生成 vxe-grid 原生操作列配置 */
export function createActionColumn(config: IGridActionConfig): VxeGridPropTypes.Column {
  const align = config.align ?? 'center'
  return {
    field: '__gridActions',
    title: config.label ?? '操作',
    width: config.width ?? 200,
    fixed: config.fixed ?? 'right',
    align,
    headerAlign: align,
    className: 'grid-action-column',
    slots: {
      default: ({ row, rowIndex }: { row: any, rowIndex: number }) => renderActionButtons(config, row, rowIndex),
    },
  } as VxeGridPropTypes.Column
}
