<script setup lang="ts">
/**
 * 我审批的：分页展示当前用户处理过的任务（含会签被跳过），支持查看详情。
 */

import type { VxeFormItemProps } from 'vxe-pc-ui'
import type { VxeGridProps, VxeGridPropTypes } from 'vxe-table'
import { computed, useTemplateRef } from 'vue'
import { useGridPage, useGridSearchForm } from '~web/hooks'
import { createActionColumn, createGridPagerConfig, createGridProxyConfig, gridSeqColumn, toPayload } from '~web/utils'
import { ApprovalDetailDrawer } from '../components'
import { normalizeApprovalListQuery } from '../query'
import { formatTime, renderTaskStatus } from '../utils'

const detailDrawerRef = useTemplateRef<{ open: (id: string) => void }>('detailDrawerRef')

const defaultPageInfo = {
  page: 1,
  pageSize: 20,
}

const searchItems = computed<VxeFormItemProps[]>(() => [
  {
    field: 'title',
    title: '标题',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入标题' },
    },
  },
  {
    field: 'createdAt',
    title: '申请时间',
    itemRender: {
      name: 'ElDatePicker',
      props: {
        type: 'datetimerange',
        valueFormat: 'YYYY-MM-DD HH:mm:ss',
      },
    },
  },
])

const { formConfig } = useGridSearchForm(searchItems, { showNumber: 3 })

const gridColumns = computed<VxeGridPropTypes.Columns>(() => [
  gridSeqColumn,
  {
    field: 'title',
    title: '标题',
    minWidth: 200,
    align: 'center',
    showOverflow: 'tooltip',
  },
  {
    field: 'taskNodeName',
    title: '审批节点',
    align: 'center',
  },
  {
    field: 'taskStatus',
    title: '处理结果',
    align: 'center',
    slots: {
      default: ({ row }: any) => renderTaskStatus(String(row.taskStatus)),
    },
  },
  {
    field: 'taskActedAt',
    title: '处理时间',
    width: 170,
    align: 'center',
    formatter: ({ cellValue }: any) => formatTime(cellValue),
  },
  {
    field: 'createdAt',
    title: '申请时间',
    width: 170,
    align: 'center',
    formatter: ({ cellValue }: any) => formatTime(cellValue),
  },
  createActionColumn({
    align: 'center',
    buttons: [
      {
        text: '详情',
        code: 'detail',
        props: { type: 'primary' },
        onClick({ row }) {
          detailDrawerRef.value?.open(row.id)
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
      const _params = normalizeApprovalListQuery(params)

      return await Apis.ApprovalInstance.findDonePage({
        data: toPayload(_params),
      })
    },
  }),
  pagerConfig: createGridPagerConfig(defaultPageInfo),
  checkboxConfig: { highlight: true },
  rowConfig: { keyField: 'id', isHover: true },
}))

const { gridRef, gridProps, handleSelectionChange, handleProxyQuery } = useGridPage({
  defaultPageInfo,
  gridOptions: () => gridOptions.value,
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
        />
      </div>
    </el-card>
    <ApprovalDetailDrawer ref="detailDrawerRef" />
  </div>
</template>
