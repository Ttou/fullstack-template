<script setup lang="ts">
/**
 * 登录日志页：记录登录请求的 IP、状态、耗时等，支持详情查看、删除、清空与导出。
 * 查询条件中的用户信息与时间区间需整理成后端扁平入参。
 */

import type { VxeFormItemProps } from 'vxe-pc-ui'
import type { VxeGridProps, VxeGridPropTypes } from 'vxe-table'
import { Icon } from '@iconify/vue'
import { ElLink, ElTag, ElText } from 'element-plus'
import { cloneDeep } from 'es-toolkit/compat'
import { computed, h, ref } from 'vue'
import { useRouter } from 'vue-router'
import { PermissionEnum } from '~shared/enums'
import { formatTime } from '~shared/utils'
import { FormDialog } from '~web/components'
import { hasPermission } from '~web/directives'
import { useGridPage, useGridSearchForm } from '~web/hooks'
import { createActionColumn, createGridPagerConfig, createGridProxyConfig, gridCheckboxColumn, gridSeqColumn, toPayload } from '~web/utils'
import { useLogOperations } from '../hooks/useLogOperations'
import { useDetail } from './hooks'

const router = useRouter()
const selectedIds = ref<string[]>([])
const defaultPageInfo = { page: 1, pageSize: 20 }

const searchItems = computed<VxeFormItemProps[]>(() => [
  {
    field: 'userName',
    title: '登录人账号',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入登录人账号' },
    },
  },
  {
    field: 'operateTime',
    title: '操作时间',
    itemRender: {
      name: 'ElDatePicker',
      props: {
        type: 'datetimerange',
        valueFormat: 'YYYY-MM-DD HH:mm:ss',
      },
    },
  },
])

const { formConfig } = useGridSearchForm(searchItems, { showNumber: 3, labelWidth: 100 })

const gridColumns = computed<VxeGridPropTypes.Columns>(() => [
  gridCheckboxColumn,
  gridSeqColumn,
  {
    field: 'ip',
    title: '请求IP',
    minWidth: 100,
    align: 'center',
    slots: {
      default: ({ row }: any) => h(ElText, { type: 'info' }, () => row.ip),
    },
  },
  {
    field: 'location',
    title: '请求地点',
    minWidth: 120,
    align: 'center',
    slots: {
      default: ({ row }: any) => h(ElText, { type: 'info' }, () => row.location),
    },
  },
  {
    field: 'status',
    title: '请求状态',
    minWidth: 100,
    align: 'center',
    slots: {
      default: ({ row }: any) => h(ElTag, {
        type: row.status === 200
          ? 'success'
          : 'danger',
      }, () => row.status),
    },
  },
  {
    field: 'userName',
    title: '登录人账号',
    minWidth: 150,
    align: 'center',
    slots: {
      default: ({ row }: any) => h(
        ElLink,
        {
          type: 'primary',
          onClick: () => router.push({
            path: '/system/user',
            query: { userName: row.userName },
          }),
        },
        () => row.userName,
      ),
    },
  },
  {
    field: 'operateTime',
    title: '操作时间',
    width: 200,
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
        show: hasPermission(PermissionEnum.MONITOR_LOGIN_LOG_REMOVE),
        props: { type: 'warning' },
        confirm: {
          message: '确定删除该登录日志吗？',
          options: { type: 'warning' },
        },
        onConfirm({ row }) {
          remove([row.id])
        },
      },
    ],
  }),
])

/** 将表单里的用户对象与时间区间拍平为后端可识别的查询参数 */
function buildParams(params: Record<string, any>) {
  const _params = cloneDeep(params)

  if (_params.user?.userName) {
    Reflect.set(_params, 'userName', _params.user.userName)
  }

  if (_params.user?.nickName) {
    Reflect.set(_params, 'nickName', _params.user.nickName)
  }

  if (_params?.operateTime) {
    Reflect.set(_params, 'beginTime', _params.operateTime[0])
    Reflect.set(_params, 'endTime', _params.operateTime[1])
  }

  Reflect.deleteProperty(_params, 'user')
  Reflect.deleteProperty(_params, 'operateTime')

  return _params
}

const gridOptions = computed<VxeGridProps>(() => ({
  columns: gridColumns.value,
  formConfig: formConfig.value,
  proxyConfig: createGridProxyConfig({
    defaultPageInfo,
    request: async (params) => {
      return await Apis.MonitorLoginLog.findPage({
        data: toPayload(buildParams(params)),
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
const { remove, confirmRemove, confirmClear, confirmExport } = useLogOperations({
  apis: Apis.MonitorLoginLog,
  pageInstance,
  selectedIds,
  buildParams,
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
                <el-button v-permission="PermissionEnum.MONITOR_LOGIN_LOG_REMOVE" type="danger" @click="confirmRemove">
                  <template #icon>
                    <Icon icon="ep:delete" />
                  </template>
                  {{ '批量删除' }}
                </el-button>
                <el-button v-permission="PermissionEnum.MONITOR_LOGIN_LOG_CLEAR" type="danger" plain @click="confirmClear">
                  <template #icon>
                    <Icon icon="ep:delete-filled" />
                  </template>
                  {{ '清空' }}
                </el-button>
                <el-button v-permission="PermissionEnum.MONITOR_LOGIN_LOG_EXPORT" type="success" @click="confirmExport">
                  <template #icon>
                    <Icon icon="ep:download" />
                  </template>
                  {{ '导出' }}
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
