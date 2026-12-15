import type { Ref } from 'vue'
import type { IFormDialogProps, IFormValues, IGridFormConfig, IGridPageInstance } from '~web/types/components'
import { ElNotification } from 'element-plus'
import { computed, ref, unref } from 'vue'
import { ResetSystemUserPasswordReqDto } from '~shared/dtos'
import { validatorFormRules } from '~web/utils'

interface UseResetPasswordParams {
  pageInstance: Ref<IGridPageInstance>
}

/**
 * 系统用户重置密码：独立弹窗只收集新密码，提交成功后刷新列表。
 */
export function useResetPassword({ pageInstance }: UseResetPasswordParams) {
  const resetVisible = ref(false)
  const resetValues = ref<Partial<ResetSystemUserPasswordReqDto>>({})
  const resetConfirmLoading = ref(false)

  const resetDialogProps = computed<IFormDialogProps>(() => ({
    title: '重置密码',
    width: '480px',
    confirmLoading: unref(resetConfirmLoading),
    destroyOnClose: true,
  }))

  const resetFormProps = computed<IGridFormConfig>(() => ({
    titleWidth: '100px',
    titleAlign: 'right',
    span: 24,
    items: [
      {
        field: 'password',
        title: '新密码',
        itemRender: {
          name: 'ElInput',
          props: {
            type: 'password',
            showPassword: true,
            autocomplete: 'new-password',
            placeholder: '请输入新密码',
          },
        },
      },
    ],
    rules: validatorFormRules(ResetSystemUserPasswordReqDto),
  }))

  function showReset(row: { id: string }) {
    resetValues.value = { id: row.id, password: '' }
    resetVisible.value = true
  }

  async function confirmReset(values: IFormValues) {
    try {
      resetConfirmLoading.value = true

      await Apis.SystemUser.resetPassword({
        data: {
          id: resetValues.value.id!,
          password: values.password as string,
        },
      })

      resetValues.value = Object.create({})
      resetVisible.value = false
      resetConfirmLoading.value = false

      ElNotification.success({
        title: '通知',
        message: '重置密码成功',
      })

      pageInstance.value.getList()
    }
    catch {
      resetConfirmLoading.value = false
    }
  }

  return {
    resetVisible,
    resetValues,
    resetDialogProps,
    resetFormProps,
    showReset,
    confirmReset,
  }
}
