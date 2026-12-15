import type { Ref } from 'vue'
import type { IGridPageInstance } from '~web/types/components'
import { ElMessageBox } from 'element-plus'
import { download, getPageParams, getSearchParams } from '~web/utils'

interface UseExportParams {
  pageInstance: Ref<IGridPageInstance>
}

/**
 * 系统用户导出：确认后携带当前筛选与分页条件请求 blob，并触发浏览器下载。
 */
export function useExport({ pageInstance }: UseExportParams) {
  function confirmExport() {
    ElMessageBox.confirm('确定要导出吗？', {
      type: 'warning',
      title: '提示',
    })
      .then(async () => {
        const searchParams = getSearchParams(pageInstance.value)
        const pageParams = getPageParams(pageInstance.value)

        const res = await Apis.SystemUser.export({
          responseType: 'blob',
          data: {
            ...searchParams,
            ...pageParams,
          },
        })

        download(res)
      })
      .catch(() => {})
  }

  return {
    confirmExport,
  }
}
