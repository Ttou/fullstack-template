<script setup lang="ts">
/**
 * 操作日志页：记录后台操作模块、请求状态与耗时，支持详情、删除、清空与导出。
 * 列表只返回摘要字段，详情需按 id 再查询完整记录。
 */

import type { VxeFormItemProps } from 'vxe-pc-ui'
import type { VxeGridProps, VxeGridPropTypes } from 'vxe-table'
import type { IFormDialogProps, IGridFormConfig } from '~web/types/components'
import { Icon } from '@iconify/vue'
import { ElTag, ElText } from 'element-plus'
import { cloneDeep } from 'es-toolkit/compat'
import { computed, h, ref } from 'vue'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'
import { formatTime } from '~shared/utils'
import { FormDialog } from '~web/components'
import { hasPermission } from '~web/directives'
import { useGridPage, useGridSearchForm } from '~web/hooks'
import { createActionColumn, createGridPagerConfig, createGridProxyConfig, gridCheckboxColumn, gridSeqColumn, toPayload } from '~web/utils'
import { useLogOperations } from '../hooks/useLogOperations'

const selectedIds = ref<string[]>([])
const defaultPageInfo = { page: 1, pageSize: 20 }

const businessTypeLabelMap = new Map(OperLogBusinessTypeEnum.items.map(item => [item.value, item.label]))

const searchItems = computed<VxeFormItemProps[]>(() => [
  {
    field: 'title',
    title: '操作模块',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入操作模块' },
    },
  },
  {
    field: 'businessType',
    title: '业务类型',
    itemRender: {
      name: 'ElSelect',
      options: OperLogBusinessTypeEnum.items,
      props: { placeholder: '请选择业务类型' },
    },
  },
  {
    field: 'operName',
    title: '操作人',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入操作人' },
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
    field: 'title',
    title: '操作模块',
    minWidth: 120,
    align: 'center',
  },
  {
    field: 'businessType',
    title: '业务类型',
    minWidth: 100,
    align: 'center',
    slots: {
      default: ({ row }: any) => h(ElTag, { type: 'info' }, {
        default: () => businessTypeLabelMap.get(row.businessType) ?? row.businessType,
      }),
    },
  },
  {
    field: 'method',
    title: '操作方法',
    minWidth: 260,
    align: 'center',
    slots: {
      default: ({ row }: any) => h(ElText, {}, () => row.method),
    },
  },
  {
    field: 'requestMethod',
    title: '请求方式',
    minWidth: 100,
    align: 'center',
    slots: {
      default: ({ row }: any) => h(ElTag, {
        type: row.requestMethod === 'DELETE'
          ? 'danger'
          : 'success',
      }, {
        default: () => row.requestMethod,
      }),
    },
  },
  {
    field: 'operName',
    title: '操作人',
    minWidth: 120,
    align: 'center',
  },
  {
    field: 'operUrl',
    title: '请求地址',
    minWidth: 220,
    align: 'center',
    slots: {
      default: ({ row }: any) => h(ElText, {}, () => row.operUrl),
    },
  },
  {
    field: 'operIp',
    title: '请求IP',
    minWidth: 120,
    align: 'center',
    slots: {
      default: ({ row }: any) => h(ElText, {}, () => row.operIp),
    },
  },
  {
    field: 'location',
    title: '请求地点',
    minWidth: 120,
    align: 'center',
    slots: {
      default: ({ row }: any) => h(ElText, {}, () => row.location),
    },
  },
  {
    field: 'status',
    title: '请求状态',
    minWidth: 100,
    align: 'center',
    slots: {
      default: ({ row }: any) => h(ElTag, {
        type: row.status < 400
          ? 'success'
          : 'danger',
      }, {
        default: () => row.status,
      }),
    },
  },
  {
    field: 'costTime',
    title: '耗时',
    minWidth: 100,
    align: 'center',
    slots: {
      default: ({ row }: any) => h(ElText, { type: 'warning' }, {
        default: () => `${row.costTime} ms`,
      }),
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
        show: hasPermission(PermissionEnum.MONITOR_OPER_LOG_FIND_PAGE),
        props: { type: 'primary' },
        onClick({ row }) {
          showDetail(row)
        },
      },
      {
        text: '删除',
        code: 'delete',
        show: hasPermission(PermissionEnum.MONITOR_OPER_LOG_REMOVE),
        props: { type: 'warning' },
        confirm: {
          message: '确定删除该操作日志吗？',
          options: { type: 'warning' },
        },
        onConfirm({ row }) {
          remove([row.id])
        },
      },
    ],
  }),
])

/** 将操作时间区间拆成后端约定的 beginTime/endTime */
function buildParams(params: Record<string, any>) {
  const _params = cloneDeep(params)

  if (_params?.operateTime) {
    Reflect.set(_params, 'beginTime', _params.operateTime[0])
    Reflect.set(_params, 'endTime', _params.operateTime[1])
  }

  Reflect.deleteProperty(_params, 'operateTime')

  return _params
}

const gridOptions = computed<VxeGridProps>(() => ({
  columns: gridColumns.value,
  formConfig: formConfig.value,
  proxyConfig: createGridProxyConfig({
    defaultPageInfo,
    request: async (params) => {
      return await Apis.MonitorOperLog.findPage({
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

const detailVisible = ref(false)
const detailValues = ref<Record<string, unknown>>({})

const detailDialogProps = computed<IFormDialogProps>(() => ({
  title: '操作详情',
  width: '1000px',
  hasFooter: false,
  destroyOnClose: true,
}))

const detailFormProps = computed<IGridFormConfig>(() => ({
  titleWidth: '120px',
  titleAlign: 'right',
  span: 12,
  items: [
    {
      field: 'title',
      title: '操作模块',
      slots: {
        default: ({ itemValue }: any) => h(ElText, { type: 'info' }, () => itemValue),
      },
    },
    {
      field: 'businessType',
      title: '业务类型',
      slots: {
        default: ({ itemValue }: any) => h(ElTag, { type: 'info' }, {
          default: () => businessTypeLabelMap.get(itemValue) ?? itemValue,
        }),
      },
    },
    {
      field: 'method',
      title: '操作方法',
      slots: {
        default: ({ itemValue }: any) => h(ElText, { type: 'info' }, () => itemValue),
      },
    },
    {
      field: 'requestMethod',
      title: '请求方式',
      slots: {
        default: ({ itemValue }: any) => h(ElTag, {
          type: itemValue === 'DELETE'
            ? 'danger'
            : 'success',
        }, {
          default: () => itemValue,
        }),
      },
    },
    {
      field: 'operName',
      title: '操作人',
      slots: {
        default: ({ itemValue }: any) => h(ElText, { type: 'info' }, () => itemValue),
      },
    },
    {
      field: 'operUrl',
      title: '请求地址',
      slots: {
        default: ({ itemValue }: any) => h(ElText, { type: 'info' }, () => itemValue),
      },
    },
    {
      field: 'operIp',
      title: '请求IP',
      slots: {
        default: ({ itemValue }: any) => h(ElText, { type: 'info' }, () => itemValue),
      },
    },
    {
      field: 'location',
      title: '请求地点',
      slots: {
        default: ({ itemValue }: any) => h(ElText, { type: 'info' }, () => itemValue),
      },
    },
    {
      field: 'status',
      title: '请求状态',
      slots: {
        default: ({ itemValue }: any) => h(ElTag, {
          type: itemValue < 400
            ? 'success'
            : 'danger',
        }, {
          default: () => itemValue,
        }),
      },
    },
    {
      field: 'costTime',
      title: '耗时',
      slots: {
        default: ({ itemValue }: any) => h(ElText, { type: 'warning' }, {
          default: () => `${itemValue} ms`,
        }),
      },
    },
    {
      field: 'operateTime',
      title: '操作时间',
      slots: {
        default: ({ itemValue }: any) => h(ElText, { type: 'primary' }, {
          default: () => formatTime(itemValue as string | number),
        }),
      },
    },
    {
      field: 'operParam',
      title: '请求参数',
      itemRender: {
        name: 'ElInput',
        props: {
          type: 'textarea',
          rows: 4,
          readonly: true,
          placeholder: '无',
        },
      },
    },
    {
      field: 'errorMsg',
      title: '错误信息',
      itemRender: {
        name: 'ElInput',
        props: {
          type: 'textarea',
          rows: 4,
          readonly: true,
          placeholder: '无',
        },
      },
    },
  ],
}))

/** 详情按 id 单独请求，列表数据不含请求参数、错误信息等大字段 */
async function showDetail(row: Record<string, unknown>) {
  const record = await Apis.MonitorOperLog.findOne({
    data: { id: row.id as string },
  })

  Object.assign(detailValues.value, record)
  detailVisible.value = true
}

function closeDetail() {
  detailValues.value = Object.create({})
}

const { remove, confirmRemove, confirmClear, confirmExport } = useLogOperations({
  apis: Apis.MonitorOperLog,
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
                <el-button v-permission="PermissionEnum.MONITOR_OPER_LOG_REMOVE" type="danger" @click="confirmRemove">
                  <template #icon>
                    <Icon icon="ep:delete" />
                  </template>
                  {{ '批量删除' }}
                </el-button>
                <el-button v-permission="PermissionEnum.MONITOR_OPER_LOG_CLEAR" type="danger" plain @click="confirmClear">
                  <template #icon>
                    <Icon icon="ep:delete-filled" />
                  </template>
                  {{ '清空' }}
                </el-button>
                <el-button v-permission="PermissionEnum.MONITOR_OPER_LOG_EXPORT" type="success" @click="confirmExport">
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
