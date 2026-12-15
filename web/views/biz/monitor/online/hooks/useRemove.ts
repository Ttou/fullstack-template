import type { Ref } from 'vue'
import type { IGridPageInstance } from '~web/types/components'
import { ElMessage, ElMessageBox, ElNotification } from 'element-plus'

interface UseRemoveParams {
  pageInstance: Ref<IGridPageInstance>
  selectedIds: Ref<string[]>
}

/**
 * 在线用户强退：单条直接移除，批量移除需确认且校验选中项，成功后刷新列表。
 */
export function useRemove({ pageInstance, selectedIds }: UseRemoveParams) {
  function handleRemove(ids: string[]) {
    Apis.MonitorOnline.remove({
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

  /** 删除入口：batch 为 true 时先确认选中项，否则直接移除单条 */
  function confirmRemove(ids: string[], batch: boolean = false) {
    if (batch) {
      if (!selectedIds.value.length) {
        ElMessage.warning('请选择要删除的数据')
        return
      }

      ElMessageBox.confirm('确定删除选中的数据吗？', {
        type: 'warning',
        title: '提示',
      })
        .then(() => {
          handleRemove(ids)
        })
        .catch(() => {})
    }
    else {
      handleRemove(ids)
    }
  }

  return {
    confirmRemove,
  }
}
