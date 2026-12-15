import type { MaybeRefOrGetter, Ref } from 'vue'
import type { VxeFormItemProps } from 'vxe-pc-ui'
import type { IFormValues, IGridPageInstance } from '~web/types/components'
import { ElNotification } from 'element-plus'
import { computed, ref, toValue, unref } from 'vue'
import { UpdateSystemMenuReqDto } from '~shared/dtos'
import { emptyPayload, toPayload, validatorFormRules } from '~web/utils'

interface UseUpdateParams {
  pageInstance: Ref<IGridPageInstance>
  formItems: MaybeRefOrGetter<VxeFormItemProps[]>
  getTree: () => Promise<void>
}

/**
 * 系统菜单编辑抽屉：回显行数据并刷新菜单树，提交成功后刷新列表。
 */
export function useUpdate({ pageInstance, formItems, getTree }: UseUpdateParams) {
  const updateVisible = ref(false)
  const updateValues = ref<UpdateSystemMenuReqDto>(emptyPayload())
  const updateConfirmLoading = ref(false)

  const updateDrawerProps = computed(() => ({
    title: '编辑菜单',
    size: '700px',
    confirmLoading: unref(updateConfirmLoading),
    destroyOnClose: true,
    form: {
      titleWidth: '120px',
      titleAlign: 'right' as const,
      items: toValue(formItems),
      rules: validatorFormRules(UpdateSystemMenuReqDto, {
        model: () => updateValues.value,
      }),
    },
  }))

  /** 打开编辑抽屉并回显，等待菜单树加载完成后再放开确认按钮 */
  async function showUpdate(params: Partial<UpdateSystemMenuReqDto>) {
    Object.assign(updateValues.value, params)
    updateVisible.value = true

    try {
      await getTree()
      updateConfirmLoading.value = false
    }
    catch {
      updateConfirmLoading.value = false
    }
  }

  async function confirmUpdate(values: IFormValues) {
    try {
      updateConfirmLoading.value = true

      await Apis.SystemMenu.update({
        data: toPayload<UpdateSystemMenuReqDto>(values),
      })

      updateValues.value = Object.create({})
      updateVisible.value = false
      updateConfirmLoading.value = false

      ElNotification.success({
        title: '通知',
        message: '编辑成功',
      })

      pageInstance.value.getList()
    }
    catch {
      updateConfirmLoading.value = false
    }
  }

  return {
    updateVisible,
    updateValues,
    updateDrawerProps,
    showUpdate,
    confirmUpdate,
  }
}
