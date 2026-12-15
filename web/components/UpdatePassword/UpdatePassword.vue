<script setup lang="ts">
/**
 * 修改密码抽屉
 *
 * 表单规则直接由服务端 DTO 生成，含「两次密码不一致」的对象级校验；
 * 修改成功后提示并注销当前登录，强制用户用新密码重新登录。
 */

import type { IFormDrawerProps, IFormValues } from '~web/types/components'
import { ElNotification } from 'element-plus'
import { computed, ref, unref } from 'vue'
import { UpdateCurrentUserPasswordReqDto } from '~shared/dtos'
import { FormDrawer } from '~web/components'
import { useUserStore } from '~web/store'
import { toPayload, validatorFormRules } from '~web/utils'

defineOptions({
  name: 'UpdatePassword',
})

const visible = ref(false)
const formModel = ref<IFormValues>({})
const confirmLoading = ref(false)
const userStore = useUserStore()

/** 直接复用服务端 DTO，包含「两次密码不一致」的对象级校验 */
const formRules = validatorFormRules(UpdateCurrentUserPasswordReqDto, {
  model: () => formModel.value,
})

const drawerProps = computed<IFormDrawerProps>(() => {
  return {
    title: '修改密码',
    confirmLoading: unref(confirmLoading),
    width: '600px',
    form: {
      titleWidth: '120px',
      titleAlign: 'right',
      span: 24,
      items: [
        {
          field: 'oldPassword',
          title: '旧密码',
          itemRender: {
            name: 'ElInput',
            props: {
              type: 'password',
              showPassword: true,
              placeholder: '请输入旧密码',
            },
          },
        },
        {
          field: 'newPassword',
          title: '新密码',
          itemRender: {
            name: 'ElInput',
            props: {
              type: 'password',
              showPassword: true,
              placeholder: '请输入新密码',
            },
          },
        },
        {
          field: 'confirmPassword',
          title: '确认密码',
          itemRender: {
            name: 'ElInput',
            props: {
              type: 'password',
              showPassword: true,
              placeholder: '请再次输入新密码',
            },
          },
        },
      ],
      rules: formRules,
    },
  }
})

/** 打开抽屉 */
function open() {
  visible.value = true
}

async function handleConfirm(values: IFormValues) {
  try {
    confirmLoading.value = true

    await Apis.CurrentUser.updatePassword({
      data: toPayload<UpdateCurrentUserPasswordReqDto>(values),
    })

    formModel.value = Object.create({})
    visible.value = false
    confirmLoading.value = false

    ElNotification.success({
      title: '通知',
      message: '修改成功，请重新登录',
      onClose: async () => {
        await userStore.logout()
      },
    })
  }
  catch {
    confirmLoading.value = false
  }
}

defineExpose({
  open,
})
</script>

<template>
  <FormDrawer
    v-model:visible="visible"
    v-model="formModel"
    v-bind="drawerProps"
    @confirm="handleConfirm"
  />
</template>
