import type { MaybeRefOrGetter, Ref } from 'vue'
import type { VxeFormItemProps } from 'vxe-pc-ui'
import type { IFormValues, IGridPageInstance } from '~web/types/components'
import { ElNotification } from 'element-plus'
import { computed, ref, toValue, unref } from 'vue'
import { UpdateSystemRoleReqDto } from '~shared/dtos'
import { emptyPayload, toPayload, validatorFormRules } from '~web/utils'

interface UseUpdateParams {
  pageInstance: Ref<IGridPageInstance>
  formItems: MaybeRefOrGetter<VxeFormItemProps[]>
}

/**
 * 系统角色编辑抽屉：回显时把部门对象拍平为 deptIds，提交成功后刷新列表。
 */
export function useUpdate({ pageInstance, formItems }: UseUpdateParams) {
  const updateVisible = ref(false)
  const updateValues = ref<UpdateSystemRoleReqDto>(emptyPayload())
  const updateConfirmLoading = ref(false)

  const updateDrawerProps = computed(() => ({
    title: '编辑角色',
    size: '700px',
    confirmLoading: unref(updateConfirmLoading),
    destroyOnClose: true,
    form: {
      titleWidth: '120px',
      titleAlign: 'right' as const,
      items: toValue(formItems),
      rules: validatorFormRules(UpdateSystemRoleReqDto, {
        model: () => updateValues.value,
      }),
    },
  }))

  /** 打开编辑抽屉并回显：depts 仅保留 id 提交，避免回传完整部门对象 */
  function showUpdate(row: Partial<UpdateSystemRoleReqDto> & { depts?: { id: string }[] }) {
    const { depts = [], ...rest } = row

    Object.assign(updateValues.value, {
      ...rest,
      deptIds: depts.map(item => item.id),
    })
    updateVisible.value = true
  }

  async function confirmUpdate(values: IFormValues) {
    try {
      updateConfirmLoading.value = true

      await Apis.SystemRole.update({
        data: toPayload<UpdateSystemRoleReqDto>(values),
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
