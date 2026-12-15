<script setup lang="ts">
/**
 * 更新个人信息抽屉
 *
 * 打开时拉取当前资料回填；头像先在裁剪组件里裁成 1:1，再直传公开存储，
 * 上传与表单提交共用 loading，避免半途关闭导致状态错乱。
 */
import type { UploadRawFile } from 'element-plus'
import type { IFormDrawerProps } from '~web/types/components'
import { Icon } from '@iconify/vue'
import { ElAvatar, ElMessage, ElNotification, ElUpload } from 'element-plus'
import { pick } from 'es-toolkit/compat'
import { computed, h, ref, unref, useTemplateRef } from 'vue'
import { UpdateCurrentUserProfileReqDto } from '~shared/dtos'
import { StorageBizEnum, StorageVisibilityEnum } from '~shared/enums'
import { FormDrawer } from '~web/components'
import { useDict } from '~web/hooks'
import { dictToOptions, uploadDirect, validatorFormRules } from '~web/utils'
import { AvatarCropper } from '../AvatarCropper'

defineOptions({
  name: 'UpdateProfile',
})

/** 头像大小上限 5MB，与服务端上传接口的限制保持一致 */
const AVATAR_MAX_SIZE = 5 * 1024 * 1024

const visible = ref(false)
const formModel = ref({})
const confirmLoading = ref(false)
const uploading = ref(false)
const avatarCropperRef = useTemplateRef<{ open: (file: File) => void }>('avatarCropperRef')

let avatarChangeHandler: ((value: unknown) => void) | undefined

const dict = useDict(['sys.user.sex'])

/** 直接复用服务端 DTO，头像、昵称、性别等字段的规则与接口契约同源 */
const formRules = validatorFormRules(UpdateCurrentUserProfileReqDto)

const sexDictOptions = computed(() => dictToOptions(dict.value.get('sys.user.sex')))

/**
 * 选中头像后先校验大小再交给裁剪框；始终返回 false 阻止 el-upload 自行上传，
 * 真正上传发生在裁剪回调 `uploadAvatar`。
 */
function handleAvatarChange(file: UploadRawFile, onChange: (value: unknown) => void) {
  if (file.size > AVATAR_MAX_SIZE) {
    ElMessage.error('头像不能超过 5MB')
    return false
  }

  avatarChangeHandler = onChange
  avatarCropperRef.value?.open(file)

  return false
}

/** 直传裁剪后的头像并回填表单字段，仅当服务端返回可访问地址时更新 */
async function uploadAvatar(file: File) {
  uploading.value = true

  try {
    const res = await uploadDirect(file, {
      visibility: StorageVisibilityEnum.PUBLIC,
      biz: StorageBizEnum.AVATAR,
      compress: true,
    })

    if (res.url) {
      avatarChangeHandler?.(res.url)
    }
  }
  finally {
    uploading.value = false
  }
}

const drawerProps = computed<IFormDrawerProps>(() => {
  return {
    title: '更新个人信息',
    confirmLoading: unref(confirmLoading) || unref(uploading),
    form: {
      titleWidth: '80px',
      titleAlign: 'right',
      span: 24,
      items: [
        {
          field: 'avatar',
          title: '头像',
          className: 'avatar-form-item',
          slots: {
            default: ({ data, field, itemValue, $form }: any) => h(
              ElUpload,
              {
                class: 'avatar-uploader',
                accept: 'image/jpeg,image/png,image/gif,image/webp,image/avif',
                showFileList: false,
                beforeUpload: (file: UploadRawFile) => handleAvatarChange(file, (value) => {
                  data[field] = value
                  $form?.updateStatus?.({ field }, value)
                }),
              },
              () => h(
                ElAvatar,
                {
                  class: 'avatar-uploader__avatar',
                  src: typeof itemValue === 'string' && itemValue
                    ? itemValue
                    : undefined,
                  size: 80,
                  fit: 'cover',
                  alt: '头像',
                },
                () => h(Icon, { icon: 'ep:plus', class: 'avatar-uploader__icon' }),
              ),
            ),
          },
        },
        {
          field: 'nickName',
          title: '用户昵称',
          itemRender: {
            name: 'ElInput',
            props: { placeholder: '请输入用户昵称' },
          },
        },
        {
          field: 'phone',
          title: '手机',
          itemRender: {
            name: 'ElInput',
            props: { placeholder: '请输入手机' },
          },
        },
        {
          field: 'email',
          title: '邮箱',
          itemRender: {
            name: 'ElInput',
            props: { placeholder: '请输入邮箱' },
          },
        },
        {
          field: 'sex',
          title: '性别',
          itemRender: {
            name: 'ElSelect',
            options: sexDictOptions.value,
            props: { placeholder: '请选择性别' },
          },
        },
      ],
      rules: formRules,
    },
    closeOnClickModal: true,
  }
})

/** 打开抽屉并拉取资料回填，加载期间禁用确认按钮 */
function open() {
  visible.value = true
  confirmLoading.value = true

  Apis.CurrentUser.getProfile()
    .then((res) => {
      Object.assign(formModel.value, pick(res, [
        'avatar',
        'nickName',
        'phone',
        'email',
        'sex',
      ]))
    })
    .finally(() => {
      confirmLoading.value = false
    })
}

/** 提交资料：成功后关闭抽屉并提示，但不刷新页头用户信息，需自行重进页面生效 */
function handleConfirm(values: any) {
  confirmLoading.value = true

  Apis.CurrentUser.updateProfile({ data: values })
    .then(() => {
      visible.value = false
      ElNotification.success({
        title: '通知',
        message: '修改成功',
      })
    })
    .finally(() => {
      confirmLoading.value = false
    })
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
  <AvatarCropper ref="avatarCropperRef" @cropped="uploadAvatar" />
</template>

<style>
.avatar-form-item {
  align-items: center;
}

.avatar-uploader .el-upload {
  cursor: pointer;

  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;

  width: 80px;
  height: 80px;
  border: 1px dashed var(--el-border-color);
  border-radius: 50%;

  transition: var(--el-transition-duration-fast);
}

.avatar-uploader .el-upload:hover {
  border-color: var(--el-color-primary);
}

.avatar-uploader__avatar {
  --el-avatar-bg-color: transparent;
}

.avatar-uploader__icon {
  font-size: 24px;
  color: var(--el-text-color-placeholder);
}
</style>
