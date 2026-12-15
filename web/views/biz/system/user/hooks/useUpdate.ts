import type { MaybeRefOrGetter, Ref } from 'vue'
import type { VxeFormItemProps } from 'vxe-pc-ui'
import type { FindSystemUserPageResDto } from '~web/apis/globals'
import type { IFormValues, IGridPageInstance } from '~web/types/components'
import { ElNotification } from 'element-plus'
import { computed, ref, toValue, unref } from 'vue'
import { UpdateSystemUserReqDto } from '~shared/dtos'
import { emptyPayload, toPayload, validatorFormRules } from '~web/utils'

interface UseUpdateParams {
  pageInstance: Ref<IGridPageInstance>
  formItems: MaybeRefOrGetter<VxeFormItemProps[]>
}

/**
 * 系统用户编辑弹窗：回显行数据时把角色、部门、岗位对象拍平为 id 数组，提交成功后刷新列表。
 */
export function useUpdate({ pageInstance, formItems }: UseUpdateParams) {
  const updateVisible = ref(false)
  const updateValues = ref<UpdateSystemUserReqDto>(emptyPayload())
  const updateConfirmLoading = ref(false)

  const updateDrawerProps = computed(() => ({
    title: '编辑用户',
    size: '640px',
    confirmLoading: unref(updateConfirmLoading),
    destroyOnClose: true,
    form: {
      titleWidth: '120px',
      titleAlign: 'right' as const,
      items: toValue(formItems),
      rules: validatorFormRules(UpdateSystemUserReqDto, {
        model: () => updateValues.value,
      }),
    },
  }))

  /** 打开编辑弹窗并回显：关联字段仅保留 id，避免把完整对象提交回后端 */
  function showUpdate(row: FindSystemUserPageResDto['data'][number]) {
    const { roles, depts, posts, ...rest } = row

    Object.assign(updateValues.value, {
      ...rest,
      roleIds: roles.map(item => item.id),
      deptIds: depts.map(item => item.id),
      postIds: posts.map(item => item.id),
    })
    updateVisible.value = true
  }

  async function confirmUpdate(values: IFormValues) {
    try {
      updateConfirmLoading.value = true

      await Apis.SystemUser.update({
        data: toPayload<UpdateSystemUserReqDto>(values),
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
