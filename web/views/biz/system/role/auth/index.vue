<script setup lang="ts">
/**
 * 角色授权用户页：展示角色下已授权用户，支持添加授权与取消授权。
 * 角色 id 由角色列表页通过路由 query 传入。
 */
import type { VxeFormItemProps } from 'vxe-pc-ui'
import type { VxeGridProps, VxeGridPropTypes } from 'vxe-table'
import type { FindAllocatedUserPageForRoleReqDto } from '~web/apis/globals'
import { Icon } from '@iconify/vue'
import { ElMessage, ElMessageBox, ElNotification } from 'element-plus'
import { computed, ref, unref } from 'vue'
import { useRoute } from 'vue-router'
import { PermissionEnum, YesOrNoEnum } from '~shared/enums'
import { formatTime } from '~shared/utils'
import { hasPermission } from '~web/directives'
import { useGridPage, useGridSearchForm } from '~web/hooks'
import { createActionColumn, createGridPagerConfig, createGridProxyConfig, gridCheckboxColumn, gridSeqColumn, toPayload } from '~web/utils'
import { useCreate } from './hooks'

const route = useRoute()
const selectedIds = ref<string[]>([])

const defaultPageInfo = { page: 1, pageSize: 20 }

/** 当前角色 id，查询已授权用户与添加/取消授权都以此为准 */
const id = computed(() => route.query.id as string)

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
])

const { formConfig } = useGridSearchForm(searchItems, { showNumber: 3 })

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
    align: 'center',
  },
  {
    field: 'email',
    title: '邮箱',
    minWidth: 180,
    align: 'center',
  },
  {
    field: 'isAvailable',
    title: '是否可用',
    align: 'center',
    formatter: ({ cellValue }: any) => YesOrNoEnum.label(cellValue),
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
        text: '取消授权',
        code: 'cancel',
        show: hasPermission(PermissionEnum.SYSTEM_ROLE_AUTH_UNALLOCATE_USER),
        props: { type: 'danger' },
        confirm: {
          message: ({ row }) => `确定取消授权【${row.userName}】吗？`,
          options: {
            type: 'warning',
          },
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
      return await Apis.SystemRoleAuth.findAllocatedUserPage({
        data: toPayload<FindAllocatedUserPageForRoleReqDto>({
          id: unref(id),
          ...params,
        }),
      })
    },
  }),
  pagerConfig: createGridPagerConfig(defaultPageInfo),
  checkboxConfig: { highlight: true },
  rowConfig: { keyField: 'id', isHover: true },
}))

const { gridRef, gridProps, pageInstance, handleSelectionChange, handleProxyQuery } = useGridPage({
  defaultPageInfo,
  onSelectionChange: (rows: any[]) => {
    selectedIds.value = rows.map(item => item.id)
  },
  gridOptions: () => gridOptions.value,
})

const { createVisible, createDialogProps, createGridProps, showCreate, confirmCreate, handleCreateSelectionChange } = useCreate({ pageInstance, id })

/** 取消授权：单条直接提交，批量需校验选中项并二次确认，成功后刷新列表 */
function confirmRemove(ids: string[], batch: boolean = false) {
  const handler = () => Apis.SystemRoleAuth.unallocateUser({
    data: {
      id: unref(id),
      ids,
    },
  })
    .then(() => {
      ElNotification.success({
        title: '通知',
        message: '取消授权成功',
      })
      pageInstance.value?.getList()
    })

  if (batch) {
    if (!selectedIds.value.length) {
      ElMessage.warning('请选择要取消授权的数据')
      return
    }

    ElMessageBox.confirm('确定取消授权选中的数据吗？', {
      type: 'warning',
      title: '提示',
    })
      .then(() => {
        handler()
      })
      .catch(() => {})
  }
  else {
    handler()
  }
}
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
                <el-button v-permission="PermissionEnum.SYSTEM_ROLE_AUTH_ALLOCATE_USER" type="primary" @click="showCreate">
                  <template #icon>
                    <Icon icon="ep:plus" />
                  </template>
                  {{ '添加' }}
                </el-button>
                <el-button v-permission="PermissionEnum.SYSTEM_ROLE_AUTH_UNALLOCATE_USER" type="danger" @click="confirmRemove(selectedIds, true)">
                  <template #icon>
                    <Icon icon="ep:delete" />
                  </template>
                  {{ '批量取消授权' }}
                </el-button>
              </el-space>
            </div>
          </template>
        </vxe-grid>
      </div>
    </el-card>
    <!-- 新增 -->
    <el-dialog
      v-model="createVisible"
      class="auth-dialog"
      :title="createDialogProps.title"
      :width="createDialogProps.width"
      :destroy-on-close="createDialogProps.destroyOnClose"
      :close-on-click-modal="false"
      :close-on-press-escape="false"
    >
      <vxe-grid
        v-bind="createGridProps"
        @checkbox-change="handleCreateSelectionChange"
        @checkbox-all="handleCreateSelectionChange"
      />
      <template #footer>
        <el-button @click="createVisible = false">
          取消
        </el-button>
        <el-button type="primary" :loading="createDialogProps.confirmLoading" @click="confirmCreate">
          确定
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.auth-dialog :deep(.el-dialog__body) {
  overflow: auto;
  max-height: 65vh;
}
</style>
