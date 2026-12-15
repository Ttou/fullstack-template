import type { MaybeRefOrGetter, Ref } from 'vue'
import type { VxeFormItemProps } from 'vxe-pc-ui'
import type { IFormValues, IGridPageInstance } from '~web/types/components'
import { ElNotification } from 'element-plus'
import { computed, ref, toValue, unref } from 'vue'
import { CreateSystemDeptReqDto } from '~shared/dtos'
import { toPayload, validatorFormRules } from '~web/utils'

interface UseCreateParams {
  pageInstance: Ref<IGridPageInstance>
  formItems: MaybeRefOrGetter<VxeFormItemProps[]>
  getDeptTree: () => Promise<void>
}

/**
 * 系统部门新增抽屉：打开前先拉取部门树作为上级选项，提交成功后刷新列表。
 */
export function useCreate({ pageInstance, formItems, getDeptTree }: UseCreateParams) {
  const createVisible = ref(false)
  const createValues = ref({})
  const createConfirmLoading = ref(false)

  const createDrawerProps = computed(() => ({
    title: '新增部门',
    size: '700px',
    confirmLoading: unref(createConfirmLoading),
    destroyOnClose: true,
    form: {
      titleWidth: '120px',
      titleAlign: 'right' as const,
      items: toValue(formItems),
      rules: validatorFormRules(CreateSystemDeptReqDto, {
        model: () => createValues.value,
      }),
    },
  }))

  /** 打开新增抽屉，并等待部门树加载完成再放开确认按钮，避免上级部门下拉为空 */
  async function showCreate() {
    createVisible.value = true
    createConfirmLoading.value = true

    try {
      await getDeptTree()
      createConfirmLoading.value = false
    }
    catch {
      createConfirmLoading.value = false
    }
  }

  async function confirmCreate(values: IFormValues) {
    try {
      createConfirmLoading.value = true

      await Apis.SystemDept.create({
        data: toPayload<CreateSystemDeptReqDto>(values),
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
