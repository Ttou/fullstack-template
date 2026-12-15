import type { MaybeRefOrGetter, Ref } from 'vue'
import type { VxeFormItemProps } from 'vxe-pc-ui'
import type { IFormValues, IGridPageInstance } from '~web/types/components'
import { ElNotification } from 'element-plus'
import { computed, ref, toValue, unref } from 'vue'
import { CreateSystemMenuReqDto } from '~shared/dtos'
import { emptyPayload, toPayload, validatorFormRules } from '~web/utils'

interface UseCreateParams {
  pageInstance: Ref<IGridPageInstance>
  formItems: MaybeRefOrGetter<VxeFormItemProps[]>
  getTree: () => Promise<void>
}

/**
 * 系统菜单新增抽屉：打开前刷新菜单树供上级菜单选择，提交成功后刷新列表。
 */
export function useCreate({ pageInstance, formItems, getTree }: UseCreateParams) {
  const createVisible = ref(false)
  const createValues = ref<CreateSystemMenuReqDto>(emptyPayload())
  const createConfirmLoading = ref(false)

  const createDrawerProps = computed(() => ({
    title: '新增菜单',
    size: '700px',
    confirmLoading: unref(createConfirmLoading),
    destroyOnClose: true,
    form: {
      titleWidth: '120px',
      titleAlign: 'right' as const,
      items: toValue(formItems),
      rules: validatorFormRules(CreateSystemMenuReqDto, {
        model: () => createValues.value,
      }),
    },
  }))

  /** 打开新增抽屉，并在菜单树加载完成前禁用确认按钮 */
  async function showCreate() {
    createVisible.value = true
    createConfirmLoading.value = true

    try {
      await getTree()
      createConfirmLoading.value = false
    }
    catch {
      createConfirmLoading.value = false
    }
  }

  async function confirmCreate(values: IFormValues) {
    try {
      createConfirmLoading.value = true

      await Apis.SystemMenu.create({
        data: toPayload<CreateSystemMenuReqDto>(values),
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
