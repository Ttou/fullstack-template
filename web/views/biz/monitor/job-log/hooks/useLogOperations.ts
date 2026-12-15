import type { Ref } from 'vue'
import type { IGridPageInstance } from '~web/types/components'
import { ElMessage, ElMessageBox, ElNotification } from 'element-plus'

interface IUseLogOperationsParams {
  pageInstance: Ref<IGridPageInstance>
  selectedIds: Ref<string[]>
}

/** 调度日志操作：单条/批量删除与清空 */
export function useLogOperations({ pageInstance, selectedIds }: IUseLogOperationsParams) {
  function remove(ids: string[]) {
    Apis.MonitorJobLog.remove({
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

      ElMessageBox.confirm('确定删除选中的日志吗？', {
        type: 'warning',
        title: '提示',
      })
        .then(() => {
          remove([...selectedIds.value])
        })
        .catch(() => {})
    }
    else {
      remove(ids)
    }
  }

  /** 清空全部日志不可恢复，因此确认文案中明确提示风险 */
  function confirmClear() {
    ElMessageBox.confirm('确定清空全部调度日志吗？清空后不可恢复', {
      type: 'warning',
      title: '提示',
    })
      .then(async () => {
        await Apis.MonitorJobLog.clear()
        ElNotification.success({
          title: '通知',
          message: '清空成功',
        })
        pageInstance.value.getList()
      })
      .catch(() => {})
  }

  return {
    remove,
    confirmRemove,
    confirmClear,
  }
}
