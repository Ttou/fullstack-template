import type { MaybeRefOrGetter, Ref } from 'vue'
import type { VxeFormItemProps } from 'vxe-pc-ui'
import type { IFormValues, IGridPageInstance } from '~web/types/components'
import { ElNotification } from 'element-plus'
import { computed, ref, toValue, unref } from 'vue'
import { CreateSystemRoleReqDto } from '~shared/dtos'
import { DataScopeEnum } from '~shared/enums'
import { toPayload, validatorFormRules } from '~web/utils'

interface UseCreateParams {
  pageInstance: Ref<IGridPageInstance>
  formItems: MaybeRefOrGetter<VxeFormItemProps[]>
}

/**
 * 系统角色新增抽屉：默认数据范围为「全部」，提交成功后刷新列表。
 */
export function useCreate({ pageInstance, formItems }: UseCreateParams) {
  const createVisible = ref(false)
  const createValues = ref({})
  const createConfirmLoading = ref(false)

  const createDrawerProps = computed(() => ({
    title: '新增角色',
    size: '700px',
    confirmLoading: unref(createConfirmLoading),
    destroyOnClose: true,
    form: {
      titleWidth: '120px',
      titleAlign: 'right' as const,
      items: toValue(formItems),
      rules: validatorFormRules(CreateSystemRoleReqDto, {
        model: () => createValues.value,
      }),
    },
  }))

  /** 打开新增抽屉，并把数据范围预置为「全部」，避免用户漏选导致权限为空 */
  function showCreate() {
    createValues.value = { dataScope: DataScopeEnum.ALL }
    createVisible.value = true
  }

  async function confirmCreate(values: IFormValues) {
    try {
      createConfirmLoading.value = true

      await Apis.SystemRole.create({
        data: toPayload<CreateSystemRoleReqDto>(values),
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
