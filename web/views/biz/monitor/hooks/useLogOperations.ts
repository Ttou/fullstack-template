import type { Ref } from 'vue'
import type { IGridPageInstance } from '~web/types/components'
import { ElMessage, ElMessageBox, ElNotification } from 'element-plus'
import { download, getPageParams, getSearchParams } from '~web/utils'

interface LogOperationApis {
  remove: (options: { data: { ids: string[] } }) => Promise<unknown>
  clear: () => Promise<unknown>
  export: (options: { responseType: 'blob', data: Record<string, any> }) => Promise<Blob | Response>
}

interface UseLogOperationsParams {
  apis: LogOperationApis
  pageInstance: Ref<IGridPageInstance>
  selectedIds: Ref<string[]>
  buildParams: (params: Record<string, any>) => Record<string, any>
}

/**
 * 日志类页面通用操作：删除、清空、导出共用同一套确认与刷新逻辑，通过 apis 注入具体接口。
 */
export function useLogOperations({ apis, pageInstance, selectedIds, buildParams }: UseLogOperationsParams) {
  function remove(ids: string[]) {
    apis.remove({
      data: { ids },
    })
      .then(() => {
        ElNotification.success({
          title: '通知',
          message: '删除成功',
        })
        pageInstance.value.getList()
      })
  }

  function confirmRemove() {
    if (!selectedIds.value.length) {
      ElMessage.warning('请选择要删除的数据')
      return
    }

    ElMessageBox.confirm('确定删除选中的日志吗？', {
      type: 'warning',
      title: '提示',
    })
      .then(() => {
        remove([...selectedIds.value])
      })
      .catch(() => {})
  }

  /** 清空全部日志不可恢复，因此确认文案中明确提示风险 */
  function confirmClear() {
    ElMessageBox.confirm('确定清空全部日志吗？清空后不可恢复', {
      type: 'warning',
      title: '提示',
    })
      .then(async () => {
        await apis.clear()
        ElNotification.success({
          title: '通知',
          message: '清空成功',
        })
        pageInstance.value.getList()
      })
      .catch(() => {})
  }

  /** 导出前用 buildParams 合并筛选与分页条件，适配不同日志接口的入参差异 */
  function confirmExport() {
    ElMessageBox.confirm('确定要导出吗？', {
      type: 'warning',
      title: '提示',
    })
      .then(async () => {
        const params = buildParams({
          ...getSearchParams(pageInstance.value),
          ...getPageParams(pageInstance.value),
        })

        const res = await apis.export({
          responseType: 'blob',
          data: params,
        })

        download(res)
      })
      .catch(() => {})
  }

  return {
    remove,
    confirmRemove,
    confirmClear,
    confirmExport,
  }
}
