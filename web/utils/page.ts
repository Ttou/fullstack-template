import type { IGridPageInfo, IGridPageInstance } from '~web/types/components'

const defaultPageParams: IGridPageInfo = { page: 1, pageSize: 20 }

/**
 * 取 vxe-grid 当前搜索表单值
 *
 * @param pageInstance 页面实例
 */
export function getSearchParams(pageInstance: IGridPageInstance) {
  return pageInstance.getSearchFieldsValue() as Record<string, any>
}

/**
 * 取 vxe-grid 当前分页参数
 *
 * @param pageInstance 页面实例
 */
export function getPageParams(pageInstance: IGridPageInstance): IGridPageInfo {
  const info = pageInstance.getPageInfo?.()
  return {
    page: info?.page || defaultPageParams.page,
    pageSize: info?.pageSize || defaultPageParams.pageSize,
  }
}
