<script setup lang="ts">
/**
 * 审批委托：维护自己的委托规则，生效期内新产生的待办自动改派给代理人。
 *
 * 启停用直接切换列表开关；删除为物理删除，已生成的待办保留委托来源快照。
 */

import type { VxeFormItemProps } from 'vxe-pc-ui'
import type { VxeGridProps, VxeGridPropTypes } from 'vxe-table'
import { Icon } from '@iconify/vue'
import { ElNotification, ElSwitch } from 'element-plus'
import { cloneDeep } from 'es-toolkit/compat'
import { computed, h, ref, useTemplateRef } from 'vue'
import { PermissionEnum, YesOrNoEnum } from '~shared/enums'
import { hasPermission } from '~web/directives'
import { useGridPage, useGridSearchForm } from '~web/hooks'
import { createActionColumn, createGridPagerConfig, createGridProxyConfig, gridSeqColumn, toPayload } from '~web/utils'
import { ApprovalDelegationDialog } from '../components'
import { formatTime, renderDelegationStatus } from '../utils'

const togglingId = ref('')
const delegationDialogRef = useTemplateRef<{
  open: (row?: {
    id: string
    delegateId: string
    beginTime: string | Date
    endTime: string | Date
    remark?: string | null
    isAvailable: string
  }) => void
}>('delegationDialogRef')

const defaultPageInfo = {
  page: 1,
  pageSize: 20,
}

const searchItems = computed<VxeFormItemProps[]>(() => [
  {
    field: 'delegateName',
    title: '代理人',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入代理人' },
    },
  },
  {
    field: 'isAvailable',
    title: '是否启用',
    itemRender: {
      name: 'ElSelect',
      options: [
        { label: '启用', value: YesOrNoEnum.YES },
        { label: '停用', value: YesOrNoEnum.NO },
      ],
      props: { placeholder: '请选择是否启用' },
    },
  },
])

const { formConfig } = useGridSearchForm(searchItems, { showNumber: 3 })

const gridColumns = computed<VxeGridPropTypes.Columns>(() => [
  gridSeqColumn,
  {
    field: 'delegateName',
    title: '代理人',
    align: 'center',
  },
  {
    field: 'beginTime',
    title: '生效时间',
    minWidth: 300,
    align: 'center',
    slots: {
      default: ({ row }: any) => `${formatTime(row.beginTime)} ~ ${formatTime(row.endTime)}`,
    },
  },
  {
    field: 'status',
    title: '状态',
    width: 100,
    align: 'center',
    slots: {
      default: ({ row }: any) => renderDelegationStatus(String(row.status)),
    },
  },
  {
    field: 'isAvailable',
    title: '是否启用',
    width: 100,
    align: 'center',
    slots: {
      default: ({ row }: any) => h(ElSwitch, {
        modelValue: row.isAvailable === YesOrNoEnum.YES,
        loading: togglingId.value === row.id,
        disabled: !hasPermission(PermissionEnum.APPROVAL_DELEGATION_UPDATE),
        onChange: () => toggleAvailable(row.id),
      }),
    },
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
    width: 170,
    align: 'center',
    formatter: ({ cellValue }: any) => formatTime(cellValue),
  },
  createActionColumn({
    align: 'center',
    buttons: [
      {
        text: '编辑',
        code: 'update',
        show: hasPermission(PermissionEnum.APPROVAL_DELEGATION_UPDATE),
        props: { type: 'success' },
        onClick({ row }) {
          delegationDialogRef.value?.open(row)
        },
      },
      {
        text: '删除',
        code: 'delete',
        show: hasPermission(PermissionEnum.APPROVAL_DELEGATION_REMOVE),
        props: { type: 'warning' },
        confirm: {
          message: ({ row }) => `确定删除委托给【${row.delegateName}】的规则吗？`,
          options: {
            type: 'warning',
          },
        },
        onConfirm({ row }) {
          handleRemove([row.id])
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
      return await Apis.ApprovalDelegation.findPage({
        data: toPayload(cloneDeep(params)),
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

async function handleRemove(ids: string[]) {
  await Apis.ApprovalDelegation.remove({
    data: { ids },
  })

  ElNotification.success({
    title: '通知',
    message: '删除成功',
  })
  pageInstance.value.getList()
}

async function toggleAvailable(id: string) {
  try {
    togglingId.value = id
    await Apis.ApprovalDelegation.toggleAvailable({
      pathParams: { id },
    })
    ElNotification.success({
      title: '通知',
      message: '操作成功',
    })
    pageInstance.value.getList()
  }
  finally {
    togglingId.value = ''
  }
}

function refresh() {
  pageInstance.value.getList()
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
                <el-button v-permission="PermissionEnum.APPROVAL_DELEGATION_CREATE" type="primary" @click="delegationDialogRef?.open()">
                  <template #icon>
                    <Icon icon="ep:plus" />
                  </template>
                  添加
                </el-button>
              </el-space>
            </div>
          </template>
        </vxe-grid>
      </div>
    </el-card>
    <ApprovalDelegationDialog ref="delegationDialogRef" @success="refresh" />
  </div>
</template>
