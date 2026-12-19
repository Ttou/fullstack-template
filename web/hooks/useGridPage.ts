import type { VxeGridInstance, VxeGridProps } from 'vxe-table'
import type { IGridPageInfo, IGridPageInstance } from '~web/types/components'
import { computed, nextTick, ref, useTemplateRef } from 'vue'

interface IUseGridPageOptions<T = any> {
  /** 返回 vxe-grid 原生配置 */
  gridOptions: () => VxeGridProps<T>
  defaultPageInfo?: Partial<IGridPageInfo>
  /** 自适应剩余高度，默认开启 */
  adaptive?: boolean
  onSelectionChange?: (rows: T[]) => void
}

/**
 * 列表页 vxe-grid 通用接线
 *
 * 只负责把原生 vxe-grid 配置与页面实例方法、勾选事件桥接起来，
 * 不参与列配置或表单配置的转换。
 */
export function useGridPage<T = any>(options: IUseGridPageOptions<T>) {
  const gridRef = useTemplateRef<VxeGridInstance>('gridRef')
  const defaultPageInfo: IGridPageInfo = {
    page: options.defaultPageInfo?.page ?? 1,
    pageSize: options.defaultPageInfo?.pageSize ?? 10,
  }

  const gridProps = computed<VxeGridProps<T>>(() => {
    const pageOptions = options.gridOptions()
    return {
      width: '100%',
      ...(options.adaptive === false
        ? {}
        : { height: 'auto' }),
      border: false,
      stripe: false,
      round: false,
      headerCellStyle: {
        backgroundColor: 'var(--el-fill-color-light)',
      },
      showOverflow: 'tooltip',
      showHeaderOverflow: 'tooltip',
      columnConfig: {
        resizable: true,
        minWidth: 120,
      },
      ...pageOptions,
    }
  })

  const pageInstance = ref<IGridPageInstance>({
    getList: () => {
      const grid = gridRef.value
      if (!grid) {
        return Promise.resolve()
      }
      return grid.commitProxy('query').then(() => {})
    },
    getSearchFieldsValue: (key?: string) => {
      const data = (gridRef.value?.getFormData() ?? {}) as Record<string, any>
      return key !== undefined && key !== null
        ? data[key]
        : { ...data }
    },
    getPageInfo: () => {
      const grid = gridRef.value
      const pager = grid?.getProxyInfo?.()?.pager
      return {
        page: Number(pager?.currentPage ?? grid?.getCurrentPage?.() ?? defaultPageInfo.page),
        pageSize: Number(pager?.pageSize ?? grid?.getPageSize?.() ?? defaultPageInfo.pageSize),
      }
    },
    getGridApi: () => gridRef.value ?? null,
  })

  function handleSelectionChange() {
    const rows = (gridRef.value?.getCheckboxRecords?.() ?? []) as T[]
    options.onSelectionChange?.(rows)
  }

  function handleProxyQuery() {
    void nextTick(() => {
      void gridRef.value?.clearCheckboxRow?.()
      options.onSelectionChange?.([])
    })
  }

  return {
    gridRef,
    gridProps,
    pageInstance,
    handleSelectionChange,
    handleProxyQuery,
  }
}
