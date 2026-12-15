import type { Ref } from 'vue'
import type { IGridPageInstance } from '~web/types/components'
import { ElNotification } from 'element-plus'

interface UseRemoveParams {
  pageInstance: Ref<IGridPageInstance>
}

/**
 * 系统部门删除：调用删除接口并刷新列表，删除前的确认由页面负责。
 */
export function useRemove({ pageInstance }: UseRemoveParams) {
  function confirmRemove(ids: string[]) {
    Apis.SystemDept.remove({
      data: { ids },
    })
      .then(() => {
        ElNotification.success({
          title: '通知',
          message: '删除成功',
        })
        pageInstance.value?.getList()
      })
  }

  return {
    confirmRemove,
  }
}
