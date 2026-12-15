import type { ComputedRef, MaybeRefOrGetter, Ref } from 'vue'
import type { VxeFormItemProps } from 'vxe-pc-ui'
import type { IFormValues, IGridPageInstance } from '~web/types/components'
import { ElNotification } from 'element-plus'
import { computed, ref, toValue, unref } from 'vue'
import { CreateSystemDictDataReqDto } from '~shared/dtos'
import { toPayload, validatorFormRules } from '~web/utils'

interface UseCreateParams {
  pageInstance: Ref<IGridPageInstance>
  dictType: ComputedRef<string>
  formItems: MaybeRefOrGetter<VxeFormItemProps[]>
}

/**
 * 字典数据新增抽屉：提交时自动补上当前字典类型 dictType，成功后刷新列表。
 */
export function useCreate({ pageInstance, dictType, formItems }: UseCreateParams) {
  const createVisible = ref(false)
  const createValues = ref({})
  const createConfirmLoading = ref(false)

  const createDrawerProps = computed(() => ({
    title: '新增字典数据',
    size: '700px',
    confirmLoading: unref(createConfirmLoading),
    destroyOnClose: true,
    form: {
      titleWidth: '120px',
      titleAlign: 'right' as const,
      items: toValue(formItems),
      rules: validatorFormRules(CreateSystemDictDataReqDto, {
        model: () => createValues.value,
      }),
    },
  }))

  function showCreate() {
    createVisible.value = true
  }

  async function confirmCreate(values: IFormValues) {
    try {
      createConfirmLoading.value = true

      await Apis.SystemDictData.create({
        data: toPayload<CreateSystemDictDataReqDto>({
          ...values,
          dictType: unref(dictType),
        }),
      })

      createValues.value = Object.create({})
      createVisible.value = false
      createConfirmLoading.value = false

      ElNotification.success({
        title: '通知',
        message: '新增成功',
      })

      pageInstance.value.getList()
    }
    catch {
      createConfirmLoading.value = false
    }
  }

  return {
    createVisible,
    createValues,
    createDrawerProps,
    showCreate,
    confirmCreate,
  }
}
