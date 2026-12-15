import type { Ref } from 'vue'
import type { IGridPageInstance } from '~web/types/components'
import { ElMessage, ElMessageBox, ElNotification } from 'element-plus'

interface IUseRemoveParams {
  pageInstance: Ref<IGridPageInstance>
  selectedIds: Ref<string[]>
}

/** 定时任务删除：单条直接删除，批量删除需确认且校验选中项 */
export function useRemove({ pageInstance, selectedIds }: IUseRemoveParams) {
  function handleRemove(ids: string[]) {
    Apis.MonitorJob.remove({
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
