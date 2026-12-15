import type { MaybeRefOrGetter, Ref } from 'vue'
import type { VxeFormItemProps } from 'vxe-pc-ui'
import type { IFormValues, IGridPageInstance } from '~web/types/components'
import { ElNotification } from 'element-plus'
import { computed, ref, toValue, unref } from 'vue'
import { UpdateSystemDeptReqDto } from '~shared/dtos'
import { toPayload, validatorFormRules } from '~web/utils'

interface UseUpdateParams {
  pageInstance: Ref<IGridPageInstance>
  formItems: MaybeRefOrGetter<VxeFormItemProps[]>
  getDeptTree: () => Promise<void>
}

/**
 * 系统部门编辑抽屉：回显行数据并在打开时刷新部门树，保证上级部门选项最新。
 */
export function useUpdate({ pageInstance, formItems, getDeptTree }: UseUpdateParams) {
  const updateVisible = ref(false)
  const updateValues = ref({})
  const updateConfirmLoading = ref(false)

  const updateDrawerProps = computed(() => ({
    title: '编辑部门',
    size: '700px',
    confirmLoading: unref(updateConfirmLoading),
    destroyOnClose: true,
    form: {
      titleWidth: '120px',
      titleAlign: 'right' as const,
      items: toValue(formItems),
      rules: validatorFormRules(UpdateSystemDeptReqDto, {
        model: () => updateValues.value,
      }),
    },
  }))

  /** 打开编辑抽屉并回显，加载部门树期间禁用确认按钮 */
  async function showUpdate(params: Partial<UpdateSystemDeptReqDto>) {
    Object.assign(updateValues.value, params)
    updateVisible.value = true

    updateConfirmLoading.value = true

    try {
      await getDeptTree()
      updateConfirmLoading.value = false
    }
    catch {
      updateConfirmLoading.value = false
    }
  }

  async function confirmUpdate(values: IFormValues) {
    try {
      updateConfirmLoading.value = true

      await Apis.SystemDept.update({
        data: toPayload<UpdateSystemDeptReqDto>(values),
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
