<script setup lang="ts">
/**
 * 调度日志页：展示定时任务的执行方式、状态、耗时与结果。
 * 查询条件中的开始时间区间需整理成后端扁平入参。
 */

import type { VxeFormItemProps } from 'vxe-pc-ui'
import type { VxeGridProps, VxeGridPropTypes } from 'vxe-table'
import { Icon } from '@iconify/vue'
import { ElTag, ElText } from 'element-plus'
import { cloneDeep } from 'es-toolkit/compat'
import { computed, h, ref } from 'vue'
import { JobRunStatusEnum, JobTriggerTypeEnum, PermissionEnum } from '~shared/enums'
import { formatTime } from '~shared/utils'
import { FormDialog } from '~web/components'
import { hasPermission } from '~web/directives'
import { useGridPage, useGridSearchForm } from '~web/hooks'
import { createActionColumn, createGridPagerConfig, createGridProxyConfig, gridCheckboxColumn, gridSeqColumn, toPayload } from '~web/utils'
import { useDetail, useLogOperations } from './hooks'

const selectedIds = ref<string[]>([])
const defaultPageInfo = { page: 1, pageSize: 20 }

const searchItems = computed<VxeFormItemProps[]>(() => [
  {
    field: 'jobName',
    title: '任务名称',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入任务名称' },
    },
  },
  {
    field: 'jobKey',
    title: '任务处理器',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入任务处理器' },
    },
  },
  {
    field: 'triggerType',
    title: '执行方式',
    itemRender: {
      name: 'ElSelect',
      options: JobTriggerTypeEnum.items,
      props: { placeholder: '请选择执行方式' },
    },
  },
  {
    field: 'status',
    title: '执行状态',
    itemRender: {
      name: 'ElSelect',
      options: JobRunStatusEnum.items,
      props: { placeholder: '请选择执行状态' },
    },
  },
  {
    field: 'startedAt',
    title: '开始时间',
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
  gridCheckboxColumn,
  gridSeqColumn,
  {
    field: 'jobName',
    title: '任务名称',
    minWidth: 140,
    align: 'center',
  },
  {
    field: 'jobKey',
    title: '任务处理器',
    minWidth: 150,
    align: 'center',
  },
  {
    field: 'triggerType',
    title: '执行方式',
    minWidth: 100,
    align: 'center',
    formatter: ({ cellValue }: any) => JobTriggerTypeEnum.label(cellValue as never),
  },
  {
    field: 'status',
    title: '执行状态',
    minWidth: 100,
    align: 'center',
    slots: {
      default: ({ row }: any) => h(ElTag, {
        type: row.status === JobRunStatusEnum.SUCCESS
          ? 'success'
          : 'danger',
      }, {
        default: () => JobRunStatusEnum.label(row.status as never),
      }),
    },
  },
  {
    field: 'triggerBy',
    title: '触发人',
    align: 'center',
    formatter: ({ cellValue }: any) => cellValue ?? '-',
  },
  {
    field: 'costTime',
    title: '耗时',
    align: 'center',
    slots: {
      default: ({ row }: any) => h(ElText, { type: 'warning' }, {
        default: () => `${row.costTime} ms`,
      }),
    },
  },
  {
    field: 'startedAt',
    title: '开始时间',
    align: 'center',
    formatter: ({ cellValue }: any) => cellValue
      ? formatTime(cellValue)
      : '',
  },
  createActionColumn({
    buttons: [
      {
        text: '详情',
        code: 'info',
        props: { type: 'primary' },
        onClick({ row }) {
          showDetail(row)
        },
      },
      {
        text: '删除',
        code: 'delete',
        show: hasPermission(PermissionEnum.MONITOR_JOB_LOG_REMOVE),
        props: { type: 'warning' },
        confirm: {
          message: '确定删除该调度日志吗？',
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

      // 后端只接受 beginTime/endTime，这里把日期选择器的区间拆开并删除原字段
      if (_params.startedAt) {
        Reflect.set(_params, 'beginTime', _params.startedAt[0])
        Reflect.set(_params, 'endTime', _params.startedAt[1])
      }

      Reflect.deleteProperty(_params, 'startedAt')

      return await Apis.MonitorJobLog.findPage({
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
  onSelectionChange: (rows: any[]) => {
    selectedIds.value = rows.map(item => item.id)
  },
  gridOptions: () => gridOptions.value,
})

const { detailVisible, detailValues, detailDialogProps, detailFormProps, showDetail, closeDetail } = useDetail()
const { confirmRemove, confirmClear } = useLogOperations({ pageInstance, selectedIds })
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
                <el-button v-permission="PermissionEnum.MONITOR_JOB_LOG_REMOVE" type="danger" @click="confirmRemove([], true)">
                  <template #icon>
                    <Icon icon="ep:delete" />
                  </template>
                  {{ '批量删除' }}
                </el-button>
                <el-button v-permission="PermissionEnum.MONITOR_JOB_LOG_CLEAR" type="danger" plain @click="confirmClear">
                  <template #icon>
                    <Icon icon="ep:delete-filled" />
                  </template>
                  {{ '清空' }}
                </el-button>
              </el-space>
            </div>
          </template>
        </vxe-grid>
      </div>
    </el-card>
    <!-- 详情 -->
    <FormDialog
      v-model:visible="detailVisible"
      v-model="detailValues"
      :dialog="detailDialogProps"
      :form="detailFormProps"
      @close="closeDetail"
    />
  </div>
</template>
