<script setup lang="ts">
/**
 * 定时任务管理页：维护任务名称、处理器、Cron 与启用状态。
 * 启停即时同步 BullMQ 调度器；「执行一次」只入队，结果在调度日志中查看。
 */

import type { VxeFormItemProps } from 'vxe-pc-ui'
import type { VxeGridProps, VxeGridPropTypes } from 'vxe-table'
import { Icon } from '@iconify/vue'
import { CronElementPlus } from '@vue-js-cron/element-plus'
import { ElSwitch } from 'element-plus'
import { cloneDeep } from 'es-toolkit/compat'
import { computed, h, onMounted, ref, unref } from 'vue'
import { PermissionEnum, YesOrNoEnum } from '~shared/enums'
import { formatTime } from '~shared/utils'
import { FormDrawer } from '~web/components'
import { hasPermission } from '~web/directives'
import { useGridPage, useGridSearchForm } from '~web/hooks'
import { createActionColumn, createGridPagerConfig, createGridProxyConfig, gridCheckboxColumn, gridSeqColumn, toPayload } from '~web/utils'
import { useCreate, useRemove, useRun, useTaskOptions, useToggleAvailable, useUpdate } from './hooks'
import '@vue-js-cron/element-plus/dist/element-plus.css'

const selectedIds = ref<string[]>([])
const defaultPageInfo = { page: 1, pageSize: 20 }

const { taskOptions, loadTaskOptions } = useTaskOptions()
const jobKeyOptions = computed(() => taskOptions.value.map(item => ({
  label: item.jobName,
  value: item.jobKey,
})))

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
      name: 'ElSelect',
      options: jobKeyOptions.value,
      props: { placeholder: '请选择任务处理器' },
    },
  },
  {
    field: 'isAvailable',
    title: '是否启用',
    itemRender: {
      name: 'ElSelect',
      options: YesOrNoEnum.items,
      props: { placeholder: '请选择是否启用' },
    },
  },
  {
    field: 'createdAt',
    title: '创建时间',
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

const formItems = computed<VxeFormItemProps[]>(() => [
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
      name: 'ElSelect',
      options: jobKeyOptions.value,
      props: {
        placeholder: '请选择任务处理器',
        disabled: unref(updateVisible),
      },
    },
  },
  {
    field: 'cronExpression',
    title: 'Cron 表达式',
    span: 24,
    slots: {
      default: ({ data, field, itemValue, $form }: any) => h(CronElementPlus, {
        'modelValue': typeof itemValue === 'string'
          ? itemValue
          : '',
        'format': { inherit: 'crontab', seconds: true },
        'locale': 'zh',
        'cols': {
          second: 6,
          minute: 6,
          hour: 4,
          day: 7,
        },
        'buttonProps': {
          plain: true,
        },
        'onUpdate:modelValue': (value: any) => {
          data[field] = value
          $form?.updateStatus?.({ field }, value)
        },
      }),
    },
  },
  {
    field: 'isAvailable',
    title: '是否启用',
    itemRender: {
      name: 'ElSelect',
      options: YesOrNoEnum.items,
      props: { placeholder: '请选择是否启用' },
    },
  },
  {
    field: 'remark',
    title: '备注',
    itemRender: {
      name: 'ElInput',
      props: {
        type: 'textarea',
        rows: 3,
        placeholder: '请输入备注',
      },
    },
  },
])

const gridColumns = computed<VxeGridPropTypes.Columns>(() => [
  gridCheckboxColumn,
  gridSeqColumn,
  {
    field: 'jobName',
    title: '任务名称',
    align: 'center',
  },
  {
    field: 'jobKey',
    title: '任务处理器',
    align: 'center',
  },
  {
    field: 'cronExpression',
    title: 'Cron 表达式',
    align: 'center',
    showOverflow: 'tooltip',
  },
  {
    field: 'isAvailable',
    title: '是否启用',
    minWidth: 100,
    align: 'center',
    slots: {
      default: ({ row }: any) => h(ElSwitch, {
        modelValue: row.isAvailable === YesOrNoEnum.YES,
        loading: togglingId.value === row.id,
        disabled: !hasPermission(PermissionEnum.MONITOR_JOB_TOGGLE_AVAILABLE),
        onChange: (next: string | number | boolean) => toggleAvailable({
          row,
          value: Boolean(next),
        }),
      }),
    },
  },
  {
    field: 'nextRunAt',
    title: '下次执行时间',
    minWidth: 180,
    align: 'center',
    formatter: ({ cellValue }: any) => cellValue
      ? formatTime(cellValue)
      : '-',
  },
  {
    field: 'remark',
    title: '备注',
    align: 'center',
    showOverflow: 'tooltip',
  },
  {
    field: 'createdAt',
    title: '创建时间',
    align: 'center',
    formatter: ({ cellValue }: any) => cellValue
      ? formatTime(cellValue)
      : '',
  },
  {
    field: 'updatedAt',
    title: '更新时间',
    align: 'center',
    formatter: ({ cellValue }: any) => cellValue
      ? formatTime(cellValue)
      : '',
  },
  createActionColumn({
    buttons: [
      {
        text: '执行一次',
        code: 'run',
        show: hasPermission(PermissionEnum.MONITOR_JOB_RUN),
        props: { type: 'primary' },
        confirm: {
          message: ({ row }) => `确定立即执行【${row.jobName}】吗？`,
          options: { type: 'warning' },
        },
        onConfirm({ row }) {
          run(row.id)
        },
      },
      {
        text: '编辑',
        code: 'update',
        show: hasPermission(PermissionEnum.MONITOR_JOB_UPDATE),
        props: { type: 'success' },
        onClick({ row }) {
          showUpdate(row)
        },
      },
      {
        text: '删除',
        code: 'delete',
        show: hasPermission(PermissionEnum.MONITOR_JOB_REMOVE),
        props: { type: 'warning' },
        confirm: {
          message: ({ row }) => `确定删除【${row.jobName}】吗？`,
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
      if (_params.createdAt) {
        Reflect.set(_params, 'beginTime', _params.createdAt[0])
        Reflect.set(_params, 'endTime', _params.createdAt[1])
      }

      Reflect.deleteProperty(_params, 'createdAt')

      return await Apis.MonitorJob.findPage({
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

const { createVisible, createValues, createDrawerProps, showCreate, confirmCreate } = useCreate({ pageInstance, formItems })
const { updateVisible, updateValues, updateDrawerProps, showUpdate, confirmUpdate } = useUpdate({ pageInstance, formItems })
const { confirmRemove } = useRemove({ pageInstance, selectedIds })
const { run } = useRun()
const { togglingId, toggleAvailable } = useToggleAvailable({ pageInstance })

onMounted(() => {
  loadTaskOptions()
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
                <el-button v-permission="PermissionEnum.MONITOR_JOB_CREATE" type="primary" @click="showCreate">
                  <template #icon>
                    <Icon icon="ep:plus" />
                  </template>
                  {{ '添加' }}
                </el-button>
                <el-button v-permission="PermissionEnum.MONITOR_JOB_REMOVE" type="danger" @click="confirmRemove(selectedIds, true)">
                  <template #icon>
                    <Icon icon="ep:delete" />
                  </template>
                  {{ '批量删除' }}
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
  </div>
</template>
