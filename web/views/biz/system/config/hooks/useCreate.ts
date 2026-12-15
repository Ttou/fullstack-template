import type { MaybeRefOrGetter, Ref } from 'vue'
import type { VxeFormItemProps } from 'vxe-pc-ui'
import type { IFormValues, IGridPageInstance } from '~web/types/components'
import { ElNotification } from 'element-plus'
import { computed, ref, toValue, unref } from 'vue'
import { CreateSystemConfigReqDto } from '~shared/dtos'
import { emptyPayload, toPayload, validatorFormRules } from '~web/utils'

interface UseCreateParams {
  pageInstance: Ref<IGridPageInstance>
  formItems: MaybeRefOrGetter<VxeFormItemProps[]>
}

/**
 * 系统参数新增抽屉：提交成功后关闭并刷新列表。
 */
export function useCreate({ pageInstance, formItems }: UseCreateParams) {
  const createVisible = ref(false)
  const createValues = ref<CreateSystemConfigReqDto>(emptyPayload())
  const createConfirmLoading = ref(false)

  const createDrawerProps = computed(() => ({
    title: '新增配置',
    size: '700px',
    confirmLoading: unref(createConfirmLoading),
    destroyOnClose: true,
    form: {
      titleWidth: '120px',
      titleAlign: 'right' as const,
      items: toValue(formItems),
      rules: validatorFormRules(CreateSystemConfigReqDto, {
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

      await Apis.SystemConfig.create({
        data: toPayload<CreateSystemConfigReqDto>(values),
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
