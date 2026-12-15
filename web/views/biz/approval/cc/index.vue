<script setup lang="ts">
/**
 * 抄送我的：按抄送记录分页展示知会到的审批，支持按已读状态与申请时间筛选。
 *
 * 抄送不参与审批，页面只提供详情；打开详情即标记已读，关闭后刷新列表去掉未读标记。
 */

import type { VxeFormItemProps } from 'vxe-pc-ui'
import type { VxeGridProps, VxeGridPropTypes } from 'vxe-table'
import { ElTag } from 'element-plus'
import { computed, h, onMounted, useTemplateRef } from 'vue'
import { useRoute } from 'vue-router'
import { ApprovalInstanceStatusEnum, YesOrNoEnum } from '~shared/enums'
import { useGridPage, useGridSearchForm } from '~web/hooks'
import { createActionColumn, createGridPagerConfig, createGridProxyConfig, gridSeqColumn, toPayload } from '~web/utils'
import { ApprovalDetailDrawer } from '../components'
import { normalizeApprovalListQuery } from '../query'
import { formatTime, renderInstanceStatus } from '../utils'

const route = useRoute()
const detailDrawerRef = useTemplateRef<{ open: (id: string) => void }>('detailDrawerRef')

const defaultPageInfo = {
  page: 1,
  pageSize: 20,
}

/** 抄送记录的已读状态，与实例状态分开筛选 */
const READ_OPTIONS = [
  { label: '未读', value: YesOrNoEnum.NO },
  { label: '已读', value: YesOrNoEnum.YES },
]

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
    field: 'status',
    title: '审批状态',
    itemRender: {
      name: 'ElSelect',
      options: ApprovalInstanceStatusEnum.items,
      props: { placeholder: '请选择审批状态' },
    },
  },
  {
    field: 'isRead',
    title: '已读状态',
    itemRender: {
      name: 'ElSelect',
      options: READ_OPTIONS,
      props: { placeholder: '请选择已读状态' },
    },
  },
  {
    field: 'createdAt',
    title: '抄送时间',
    itemRender: {
      name: 'ElDatePicker',
      props: {
        type: 'datetimerange',
        valueFormat: 'YYYY-MM-DD HH:mm:ss',
      },
    },
  },
])

const { formConfig } = useGridSearchForm(searchItems, { showNumber: 4 })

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
    field: 'templateName',
    title: '模板',
    minWidth: 120,
    align: 'center',
    slots: {
      default: ({ row }: any) => h('span', row.templateName
        ? String(row.templateName)
        : '-'),
    },
  },
  {
    field: 'status',
    title: '审批状态',
    align: 'center',
    slots: {
      default: ({ row }: any) => renderInstanceStatus(String(row.status)),
    },
  },
  {
    field: 'isRead',
    title: '已读状态',
    width: 100,
    align: 'center',
    slots: {
      default: ({ row }: any) => h(ElTag, {
        type: row.isRead === YesOrNoEnum.YES
          ? 'info'
          : 'warning',
      }, () => row.isRead === YesOrNoEnum.YES
        ? '已读'
        : '未读'),
    },
  },
  {
    field: 'createdAt',
    title: '抄送时间',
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

      return await Apis.ApprovalInstance.findCcPage({
        data: toPayload(_params),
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
})

function refresh() {
  pageInstance.value.getList()
}

// 邮件深链：携带 instanceId 时直接打开详情
onMounted(() => {
  const instanceId = route.query.instanceId

  if (typeof instanceId === 'string' && instanceId) {
    detailDrawerRef.value?.open(instanceId)
  }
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
    <ApprovalDetailDrawer ref="detailDrawerRef" @closed="refresh" />
  </div>
</template>
