import type { MaybeRefOrGetter, Ref } from 'vue'
import type { VxeFormItemProps } from 'vxe-pc-ui'
import type { IFormValues, IGridPageInstance } from '~web/types/components'
import { ElNotification } from 'element-plus'
import { computed, ref, toValue, unref } from 'vue'
import { UpdateSystemPostReqDto } from '~shared/dtos'
import { toPayload, validatorFormRules } from '~web/utils'

interface UseUpdateParams {
  pageInstance: Ref<IGridPageInstance>
  formItems: MaybeRefOrGetter<VxeFormItemProps[]>
}

/**
 * 系统岗位编辑抽屉：回显行数据，提交成功后关闭并刷新列表。
 */
export function useUpdate({ pageInstance, formItems }: UseUpdateParams) {
  const updateVisible = ref(false)
  const updateValues = ref({})
  const updateConfirmLoading = ref(false)

  const updateDrawerProps = computed(() => ({
    title: '编辑岗位',
    size: '700px',
    confirmLoading: unref(updateConfirmLoading),
    destroyOnClose: true,
    form: {
      titleWidth: '120px',
      titleAlign: 'right' as const,
      items: toValue(formItems),
      rules: validatorFormRules(UpdateSystemPostReqDto, {
        model: () => updateValues.value,
      }),
    },
  }))

  function showUpdate(params: any) {
    Object.assign(updateValues.value, params)
    updateVisible.value = true
  }

  async function confirmUpdate(values: IFormValues) {
    try {
      updateConfirmLoading.value = true

      await Apis.SystemPost.update({
        data: toPayload<UpdateSystemPostReqDto>(values),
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
