import type { ComputedRef, MaybeRefOrGetter, Ref } from 'vue'
import type { VxeFormItemProps } from 'vxe-pc-ui'
import type { IFormValues, IGridPageInstance } from '~web/types/components'
import { ElNotification } from 'element-plus'
import { computed, ref, toValue, unref } from 'vue'
import { UpdateSystemDictDataReqDto } from '~shared/dtos'
import { toPayload, validatorFormRules } from '~web/utils'

interface UseUpdateParams {
  pageInstance: Ref<IGridPageInstance>
  dictType: ComputedRef<string>
  formItems: MaybeRefOrGetter<VxeFormItemProps[]>
}

/**
 * 字典数据编辑抽屉：回显行数据，提交时补上当前字典类型，成功后刷新列表。
 */
export function useUpdate({ pageInstance, dictType, formItems }: UseUpdateParams) {
  const updateVisible = ref(false)
  const updateValues = ref({})
  const updateConfirmLoading = ref(false)

  const updateDrawerProps = computed(() => ({
    title: '编辑字典数据',
    size: '700px',
    confirmLoading: unref(updateConfirmLoading),
    destroyOnClose: true,
    form: {
      titleWidth: '120px',
      titleAlign: 'right' as const,
      items: toValue(formItems),
      rules: validatorFormRules(UpdateSystemDictDataReqDto, {
        model: () => updateValues.value,
      }),
    },
  }))

  function showUpdate(params: Partial<UpdateSystemDictDataReqDto>) {
    Object.assign(updateValues.value, params)
    updateVisible.value = true
  }

  async function confirmUpdate(values: IFormValues) {
    try {
      updateConfirmLoading.value = true

      await Apis.SystemDictData.update({
        data: toPayload<UpdateSystemDictDataReqDto>({
          ...values,
          dictType: unref(dictType),
        }),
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
