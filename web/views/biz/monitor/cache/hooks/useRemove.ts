import type { Ref } from 'vue'
import type { IGridPageInstance } from '~web/types/components'
import { ElMessage, ElMessageBox, ElNotification } from 'element-plus'

interface UseRemoveParams {
  pageInstance: Ref<IGridPageInstance>
  selectedIds: Ref<string[]>
}

/**
 * 缓存删除与清空：单条/批量删除均需确认，清空会移除全部缓存并在成功后刷新列表。
 */
export function useRemove({ pageInstance, selectedIds }: UseRemoveParams) {
  function handleRemove(keys: string[]) {
    Apis.MonitorCache.remove({
      data: { keys },
    })
      .then(() => {
        ElNotification.success({
          title: '通知',
          message: '删除成功',
        })
        pageInstance.value.getList()
      })
  }

  /** 删除入口：batch 为 true 时校验并确认选中项，否则直接删除单条 */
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

  function confirmClear() {
    ElMessageBox.confirm('确定清空缓存吗？', {
      type: 'warning',
      title: '提示',
    })
      .then(() => {
        Apis.MonitorCache.clear()
          .then(() => {
            ElNotification.success({
              title: '通知',
              message: '清空成功',
            })
            pageInstance.value.getList()
          })
      })
      .catch(() => {})
  }

  return {
    confirmRemove,
    confirmClear,
  }
}
