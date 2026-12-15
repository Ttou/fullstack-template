<script setup lang="ts">
/**
 * 系统用户管理页：用户列表、增删改、重置密码、启用禁用与导入导出。
 * 表单中的部门/岗位/角色选项在页面挂载时一次性加载，用户头像走直传并支持裁剪。
 */
import type { UploadRawFile } from 'element-plus'
import type { VxeFormItemProps } from 'vxe-pc-ui'
import type { VxeGridProps, VxeGridPropTypes } from 'vxe-table'
import { Icon } from '@iconify/vue'
import { ElAvatar, ElImage, ElMessage, ElSwitch, ElTag, ElTreeSelect, ElUpload } from 'element-plus'
import { computed, h, onMounted, ref, unref, useTemplateRef } from 'vue'
import { useRoute } from 'vue-router'
import { PermissionEnum, StorageBizEnum, StorageVisibilityEnum, YesOrNoEnum } from '~shared/enums'
import { formatTime } from '~shared/utils'
import { AvatarCropper, FormDialog, FormDrawer } from '~web/components'
import { hasPermission } from '~web/directives'
import { useDict, useGridPage, useGridSearchForm, useImport } from '~web/hooks'
import { useUserStore } from '~web/store'
import { createActionColumn, createGridPagerConfig, createGridProxyConfig, dictToOptions, gridCheckboxColumn, gridSeqColumn, listToTree, toPayload, uploadDirect } from '~web/utils'
import { useCreate, useExport, useRemove, useResetPassword, useToggleAvailable, useUpdate } from './hooks'

const route = useRoute()
const userStore = useUserStore()
const selectedIds = ref<string[]>([])
const dict = useDict(['sys.user.sex'])
const avatarCropperRef = useTemplateRef<{ open: (file: File) => void }>('avatarCropperRef')

// 保存 vxe-form 注入的 onChange，裁剪完成后再回填表单值
let avatarChangeHandler: ((value: unknown) => void) | undefined

const defaultPageInfo = { page: 1, pageSize: 20 }

const sexDictOptions = computed(() => dictToOptions(dict.value.get('sys.user.sex')))

/** 头像上传（新增 / 编辑用户表单复用） */
function handleAvatarChange(file: UploadRawFile, onChange: (value: unknown) => void) {
  // 5MB 为头像上限，超过直接拦截，避免裁剪与上传耗时过长
  if (file.size > 5 * 1024 * 1024) {
    ElMessage.error('头像不能超过 5MB')
    return false
  }

  avatarChangeHandler = onChange
  avatarCropperRef.value?.open(file)

  // 阻止 el-upload 默认上传，实际由裁剪组件触发 uploadAvatar
  return false
}

/** 裁剪完成后直传公开存储并开启压缩，成功后将地址回填到表单 */
async function uploadAvatar(file: File) {
  const res = await uploadDirect(file, {
    visibility: StorageVisibilityEnum.PUBLIC,
    biz: StorageBizEnum.AVATAR,
    compress: true,
  })

  if (res.url) {
    avatarChangeHandler?.(res.url)
  }
}

const roleOptions = ref<{ label: string, value: string }[]>([])
const postOptions = ref<{ label: string, value: string }[]>([])
const deptTreeOptions = ref<any[]>([])

function renderTags(names?: string[]) {
  if (!names || names.length === 0) {
    return h('span')
  }

  return h('div', names.map(name => h(ElTag, {
    size: 'small',
    type: 'info',
    style: 'margin: 2px 4px 2px 0;',
  }, () => name)))
}

function createTreeSelectSlot(multiple: boolean) {
  return ({ data, field, itemValue, $form }: any) => h(ElTreeSelect, {
    'data': deptTreeOptions.value,
    'nodeKey': 'id',
    'props': {
      label: 'deptName',
      children: 'children',
    },
    multiple,
    'checkStrictly': true,
    'clearable': true,
    'filterable': true,
    'placeholder': '请选择部门',
    'modelValue': itemValue,
    'onUpdate:modelValue': (value: any) => {
      data[field] = value
      $form?.updateStatus?.({ field }, value)
    },
  })
}

// 角色/岗位下拉数量有限，用较大 pageSize 一次性取全，避免额外分页请求
onMounted(async () => {
  const [rolePage, postPage, deptList] = await Promise.all([
    Apis.SystemRole.findPage({
      data: { page: 1, pageSize: 1000 },
    }),
    Apis.SystemPost.findPage({
      data: { page: 1, pageSize: 1000 },
    }),
    Apis.SystemDept.findList({ data: {} }),
  ])

  roleOptions.value = rolePage.data.map(item => ({ label: item.roleName, value: item.id }))
  postOptions.value = postPage.data.map(item => ({ label: item.postName, value: item.id }))
  deptTreeOptions.value = listToTree(deptList)
})

const searchItems = computed<VxeFormItemProps[]>(() => [
  {
    field: 'userName',
    title: '账号',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入账号' },
    },
  },
  {
    field: 'nickName',
    title: '昵称',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入昵称' },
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
    field: 'deptId',
    title: '部门',
    slots: {
      default: createTreeSelectSlot(false),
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
])

const { formConfig } = useGridSearchForm(searchItems, {
  showNumber: 3,
  defaultValues: {
    userName: route.query.userName,
  },
})

const formItems = computed<VxeFormItemProps[]>(() => [
  {
    field: 'userName',
    title: '账号',
    itemRender: {
      name: 'ElInput',
      props: {
        placeholder: '请输入账号',
        disabled: unref(updateVisible),
      },
    },
  },
  ...(unref(updateVisible)
    ? []
    : [
        {
          field: 'password',
          title: '密码',
          itemRender: {
            name: 'ElInput',
            props: {
              type: 'password',
              placeholder: '请输入密码',
            },
          },
        },
      ]),
  {
    field: 'nickName',
    title: '昵称',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入昵称' },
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
    field: 'deptIds',
    title: '部门',
    slots: {
      default: createTreeSelectSlot(true),
    },
  },
  {
    field: 'postIds',
    title: '岗位',
    itemRender: {
      name: 'ElSelect',
      options: postOptions.value,
      props: {
        placeholder: '请选择岗位',
        multiple: true,
        clearable: true,
      },
    },
  },
  {
    field: 'roleIds',
    title: '角色',
    itemRender: {
      name: 'ElSelect',
      options: roleOptions.value,
      props: {
        placeholder: '请选择角色',
        multiple: true,
        clearable: true,
      },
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
  {
    field: 'avatar',
    title: '头像',
    slots: {
      default: ({ data, field, itemValue, $form }: any) => h(
        ElUpload,
        {
          class: 'user-avatar-uploader',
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
            class: 'user-avatar-uploader__avatar',
            src: typeof itemValue === 'string' && itemValue
              ? itemValue
              : undefined,
            size: 80,
            fit: 'cover',
            alt: '头像',
          },
          () => h(Icon, { icon: 'ep:plus', class: 'user-avatar-uploader__icon' }),
        ),
      ),
    },
  },
])

const gridColumns = computed<VxeGridPropTypes.Columns>(() => [
  gridCheckboxColumn,
  gridSeqColumn,
  {
    field: 'userName',
    title: '账号',
    align: 'center',
  },
  {
    field: 'nickName',
    title: '昵称',
    align: 'center',
  },
  {
    field: 'phone',
    title: '手机',
    minWidth: 120,
    align: 'center',
  },
  {
    field: 'email',
    title: '邮箱',
    minWidth: 180,
    align: 'center',
  },
  {
    field: 'depts',
    title: '所属部门',
    minWidth: 160,
    align: 'center',
    slots: {
      default: ({ row }: any) => renderTags(row.depts?.map((item: any) => item.deptName)),
    },
  },
  {
    field: 'posts',
    title: '所属岗位',
    minWidth: 140,
    align: 'center',
    slots: {
      default: ({ row }: any) => renderTags(row.posts?.map((item: any) => item.postName)),
    },
  },
  {
    field: 'roles',
    title: '所属角色',
    minWidth: 160,
    align: 'center',
    slots: {
      default: ({ row }: any) => renderTags(row.roles?.map((item: any) => item.roleName)),
    },
  },
  {
    field: 'sex',
    title: '性别',
    align: 'center',
    formatter: ({ cellValue }: any) => sexDictOptions.value.find(item => item.value === cellValue)?.label ?? cellValue,
  },
  {
    field: 'avatar',
    title: '头像',
    align: 'center',
    slots: {
      default: ({ row }: any) => row.avatar
        ? h(ElImage, {
            class: 'user-avatar-image',
            src: row.avatar,
            fit: 'cover',
            previewTeleported: true,
            previewSrcList: [row.avatar],
          })
        : h('span'),
    },
  },
  {
    field: 'isAvailable',
    title: '是否可用',
    minWidth: 100,
    align: 'center',
    slots: {
      default: ({ row }: any) => h(ElSwitch, {
        modelValue: row.isAvailable === YesOrNoEnum.YES,
        loading: togglingId.value === row.id,
        // 无权限或操作自己时禁用，防止把自身账号禁用
        disabled: !hasPermission(PermissionEnum.SYSTEM_USER_TOGGLE_AVAILABLE) || row.id === userStore.user?.id,
        onChange: (next: string | number | boolean) => toggleAvailable({
          row,
          value: Boolean(next),
        }),
      }),
    },
  },
  {
    field: 'createdAt',
    title: '创建时间',
    width: 180,
    align: 'center',
    formatter: ({ cellValue }: any) => cellValue
      ? formatTime(cellValue)
      : '',
  },
  {
    field: 'updatedAt',
    title: '更新时间',
    width: 180,
    align: 'center',
    formatter: ({ cellValue }: any) => cellValue
      ? formatTime(cellValue)
      : '',
  },
  createActionColumn({
    buttons: [
      {
        text: '重置密码',
        code: 'resetPassword',
        show: hasPermission(PermissionEnum.SYSTEM_USER_RESET_PASSWORD),
        props: { type: 'primary' },
        onClick({ row }) {
          showReset(row)
        },
      },
      {
        text: '编辑',
        code: 'update',
        show: hasPermission(PermissionEnum.SYSTEM_USER_UPDATE),
        props: { type: 'success' },
        onClick({ row }) {
          showUpdate(row)
        },
      },
      {
        text: '删除',
        code: 'delete',
        show: hasPermission(PermissionEnum.SYSTEM_USER_REMOVE),
        props: row => ({
          type: 'warning',
          // 拥有系统内置角色（sys. 前缀）的用户禁止删除
          disabled: row.roles?.some((item: { roleKey: string }) => item.roleKey.includes('sys.')),
        }),
        confirm: {
          message: ({ row }) => `确定删除【${row.nickName}】吗？`,
          options: { type: 'warning' },
        },
        onConfirm({ row }) {
          confirmRemove([row.id])
        },
      },
    ],
  }),
])

const gridOptions = computed<VxeGridProps>(() => ({
  columns: gridColumns.value,
  formConfig: formConfig.value,
  proxyConfig: createGridProxyConfig({
    defaultPageInfo,
    request: async (params) => {
      return await Apis.SystemUser.findPage({
        data: toPayload(params),
      })
    },
  }),
  pagerConfig: createGridPagerConfig(defaultPageInfo),
  checkboxConfig: { highlight: true },
  rowConfig: { keyField: 'id', isHover: true },
}))

const { gridRef, gridProps, pageInstance, handleSelectionChange, handleProxyQuery } = useGridPage({
  defaultPageInfo,
  gridOptions: () => gridOptions.value,
  onSelectionChange: (rows: any[]) => {
    selectedIds.value = rows.map(item => item.id)
  },
})

const { togglingId, toggleAvailable } = useToggleAvailable({ pageInstance })
const { createVisible, createValues, createDrawerProps, showCreate, confirmCreate } = useCreate({ pageInstance, formItems })
const { updateVisible, updateValues, updateDrawerProps, showUpdate, confirmUpdate } = useUpdate({ pageInstance, formItems })
const { resetVisible, resetValues, resetDialogProps, resetFormProps, showReset, confirmReset } = useResetPassword({ pageInstance })
const { confirmRemove } = useRemove({ pageInstance, selectedIds })
const { confirmExport } = useExport({ pageInstance })
const { importVisible, importValues, importDialogProps, importFormProps, importTemplateLoading, exportTemplateLoading, showImport, exportTemplate, httpRequest, beforeUpload } = useImport({
  pageInstance,
  title: '导入用户',
  exportTemplateApi: () => Apis.SystemUser.exportTemplate({ responseType: 'blob' }),
  importTemplateApi: file => Apis.SystemUser.importTemplate({
    data: { file },
  }),
})
</script>

<template>
  <div class="auto-page">
    <el-card shadow="never" class="table-page-card">
      <div class="table-page__grid-wrapper">
        <vxe-grid
          ref="gridRef"
          v-bind="gridProps"
          @checkbox-change="handleSelectionChange"
          @checkbox-all="handleSelectionChange"
          @proxy-query="handleProxyQuery"
        >
          <template #toolbar>
            <div class="table-toolbar">
              <el-space>
                <el-button v-permission="PermissionEnum.SYSTEM_USER_CREATE" type="primary" @click="showCreate">
                  <template #icon>
                    <Icon icon="ep:plus" />
                  </template>
                  {{ '添加' }}
                </el-button>
                <el-button v-permission="PermissionEnum.SYSTEM_USER_REMOVE" type="danger" @click="confirmRemove(selectedIds, true)">
                  <template #icon>
                    <Icon icon="ep:delete" />
                  </template>
                  {{ '批量删除' }}
                </el-button>
                <el-button v-permission="PermissionEnum.SYSTEM_USER_EXPORT" type="success" @click="confirmExport">
                  <template #icon>
                    <Icon icon="ep:download" />
                  </template>
                  {{ '导出' }}
                </el-button>
                <el-button v-permission="PermissionEnum.SYSTEM_USER_IMPORT" type="info" @click="showImport">
                  <template #icon>
                    <Icon icon="ep:upload" />
                  </template>
                  {{ '导入' }}
                </el-button>
              </el-space>
            </div>
          </template>
        </vxe-grid>
      </div>
    </el-card>
    <!-- 新增 -->
    <FormDrawer
      v-model:visible="createVisible"
      v-model="createValues"
      v-bind="createDrawerProps"
      @confirm="confirmCreate"
    />
    <!-- 更新 -->
    <FormDrawer
      v-model:visible="updateVisible"
      v-model="updateValues"
      v-bind="updateDrawerProps"
      @confirm="confirmUpdate"
    />
    <!-- 重置密码 -->
    <FormDialog
      v-model:visible="resetVisible"
      v-model="resetValues"
      :dialog="resetDialogProps"
      :form="resetFormProps"
      @confirm="confirmReset"
    />
    <!-- 导入 -->
    <FormDialog
      v-model:visible="importVisible"
      v-model="importValues"
      :dialog="importDialogProps"
      :form="importFormProps"
    >
      <template #field-template>
        <el-button type="primary" :loading="exportTemplateLoading" @click="exportTemplate">
          <template #icon>
            <Icon icon="ep:download" />
          </template>
          {{ '下载' }}
        </el-button>
      </template>
      <template #field-file>
        <ElUpload
          v-loading="importTemplateLoading"
          element-loading-text="上传中..."
          class="upload-wrap"
          drag
          :http-request="httpRequest"
          :before-upload="beforeUpload"
          :show-file-list="false"
        >
          <Icon class="upload-icon" icon="ep:upload-filled" />
          <div class="el-upload__text">
            {{ '拖放文件或' }} <em>{{ '点击上传' }}</em>
          </div>
          <template #tip>
            <div class="el-upload__tip">
              {{ 'Excel 文件大小不能超过 10mb' }}
            </div>
          </template>
        </ElUpload>
      </template>
    </FormDialog>
    <AvatarCropper ref="avatarCropperRef" @cropped="uploadAvatar" />
  </div>
</template>

<style scoped>
.upload-wrap {
  width: 90%;
}

.upload-icon {
  margin-bottom: 16px;
  font-size: 67px;
  line-height: 50px;
  color: var(--el-text-color-placeholder);
}

.user-avatar-uploader :deep(.el-upload) {
  cursor: pointer;

  display: flex;
  align-items: center;
  justify-content: center;

  width: 80px;
  height: 80px;
  border: 1px dashed var(--el-border-color);
  border-radius: 50%;

  transition: var(--el-transition-duration-fast);
}

.user-avatar-uploader :deep(.el-upload:hover) {
  border-color: var(--el-color-primary);
}

.user-avatar-uploader__avatar {
  --el-avatar-bg-color: transparent;
}

.user-avatar-uploader__icon {
  font-size: 24px;
  color: var(--el-text-color-placeholder);
}

.user-avatar-image {
  width: 40px;
  height: 40px;
  border-radius: 4px;
}
</style>
