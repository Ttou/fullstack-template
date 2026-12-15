import type { Ref } from 'vue'
import type { IGridPageInstance } from '~web/types/components'
import { ElMessage, ElMessageBox, ElNotification } from 'element-plus'

interface UseCreateParams {
  pageInstance: Ref<IGridPageInstance>
  selectedIds: Ref<string[]>
}

/**
 * 字典类型删除：单条直接删除，批量删除需确认且校验选中项，成功后刷新列表。
 */
export function useRemove({ pageInstance, selectedIds }: UseCreateParams) {
  function handleRemove(ids: string[]) {
    Apis.SystemDictType.remove({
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

  /** 删除入口：batch 为 true 时先确认选中项，否则直接删除单条 */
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
