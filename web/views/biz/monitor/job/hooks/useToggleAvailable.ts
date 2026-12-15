import type { Ref } from 'vue'
import type { IGridPageInstance } from '~web/types/components'
import { ElNotification } from 'element-plus'
import { ref } from 'vue'
import { YesOrNoEnum } from '~shared/enums'

interface IUseToggleAvailableParams {
  pageInstance: Ref<IGridPageInstance>
}

interface IToggleAvailableParams {
  row: { id: string, isAvailable: string }
  value: boolean
}

/** 定时任务启停开关：先乐观更新行状态，请求失败时回滚，成功后刷新列表 */
export function useToggleAvailable({ pageInstance }: IUseToggleAvailableParams) {
  const togglingId = ref('')

  async function toggleAvailable({ row, value }: IToggleAvailableParams) {
    const previous = row.isAvailable
    const next = value ? YesOrNoEnum.YES : YesOrNoEnum.NO

    togglingId.value = row.id
    row.isAvailable = next

    try {
      await Apis.MonitorJob.toggleAvailable({
        data: { id: row.id, isAvailable: next },
      })

      ElNotification.success({
        title: '通知',
        message: value ? '启用成功' : '停用成功',
      })

      await pageInstance.value.getList()
    }
    catch {
      row.isAvailable = previous
    }
    finally {
      togglingId.value = ''
    }
  }

  return {
    togglingId,
    toggleAvailable,
  }
}
