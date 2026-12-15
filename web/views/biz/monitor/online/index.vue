<script setup lang="ts">
/**
 * 在线用户监控页：查看当前在线会话，支持单条/批量强制下线。
 * 系统内置会话（isBuiltin）不允许选中或下线。
 */

import type { VxeFormItemProps } from 'vxe-pc-ui'
import type { VxeGridProps, VxeGridPropTypes } from 'vxe-table'
import { Icon } from '@iconify/vue'
import { cloneDeep } from 'es-toolkit/compat'
import { computed, ref } from 'vue'
import { PermissionEnum, YesOrNoEnum } from '~shared/enums'
import { hasPermission } from '~web/directives'
import { useGridPage, useGridSearchForm } from '~web/hooks'
import { createActionColumn, createGridPagerConfig, createGridProxyConfig, gridCheckboxColumn, gridSeqColumn, toPayload } from '~web/utils'
import { useRemove } from './hooks'

const selectedIds = ref<string[]>([])
const defaultPageInfo = { page: 1, pageSize: 20 }

const searchItems = computed<VxeFormItemProps[]>(() => [
  {
    field: 'userName',
    title: '登录名称',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入登录名称' },
    },
  },
  {
    field: 'nickName',
    title: '登录昵称',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入登录昵称' },
    },
  },
])

const { formConfig } = useGridSearchForm(searchItems, { showNumber: 3 })

const gridColumns = computed<VxeGridPropTypes.Columns>(() => [
  gridCheckboxColumn,
  gridSeqColumn,
  {
    field: 'userName',
    title: '登录名称',
    minWidth: 120,
    align: 'center',
  },
  {
    field: 'nickName',
    title: '登录昵称',
    minWidth: 120,
    align: 'center',
  },
  createActionColumn({
    buttons: [
      {
        text: '下线',
        code: 'delete',
        show: hasPermission(PermissionEnum.MONITOR_ONLINE_REMOVE),
        props: row => ({
          type: 'warning',
          // 内置会话不允许下线
          disabled: row.isBuiltin === YesOrNoEnum.YES,
        }),
        confirm: {
          message: ({ row }) => `确定下线【${row.userName}】吗？`,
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
      const _params = cloneDeep(params)

      return await Apis.MonitorOnline.findPage({
        data: toPayload(_params),
      })
    },
  }),
  pagerConfig: createGridPagerConfig(defaultPageInfo),
  checkboxConfig: {
    highlight: true,
    // 内置会话不可批量下线
    checkMethod: ({ row }: any) => row.isBuiltin !== YesOrNoEnum.YES,
  },
  rowConfig: { keyField: 'id', isHover: true },
}))

const { gridRef, gridProps, pageInstance, handleSelectionChange, handleProxyQuery } = useGridPage({
  defaultPageInfo,
  onSelectionChange: (rows: any[]) => {
    selectedIds.value = rows.map(item => item.id)
  },
  gridOptions: () => gridOptions.value,
})

const { confirmRemove } = useRemove({ pageInstance, selectedIds })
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
                <el-button v-permission="PermissionEnum.MONITOR_ONLINE_REMOVE" type="danger" @click="confirmRemove(selectedIds, true)">
                  <template #icon>
                    <Icon icon="ep:delete" />
                  </template>
                  {{ '批量下线' }}
                </el-button>
              </el-space>
            </div>
          </template>
        </vxe-grid>
      </div>
    </el-card>
  </div>
</template>
