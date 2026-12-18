<script setup lang="ts">
/**
 * 低代码页面设计管理：分页维护页面配置，进入设计器维护表单与列表设计，或打开运行态管理业务数据。
 */
import type { VxeFormItemProps } from 'vxe-pc-ui'
import type { VxeGridProps, VxeGridPropTypes } from 'vxe-table'
import { Icon } from '@iconify/vue'
import { ElMessage, ElMessageBox, ElNotification, ElSwitch } from 'element-plus'
import { computed, h, ref, useTemplateRef } from 'vue'
import { PermissionEnum, YesOrNoEnum } from '~shared/enums'
import { formatTime } from '~shared/utils'
import { hasPermission } from '~web/directives'
import { useGridPage, useGridSearchForm } from '~web/hooks'
import { createActionColumn, createGridPagerConfig, createGridProxyConfig, gridCheckboxColumn, gridSeqColumn, toPayload } from '~web/utils'
import { LowcodeDesignDrawer, LowcodeRuntimeDrawer } from '../components'

const selectedIds = ref<string[]>([])
const togglingId = ref('')
const designDrawerRef = useTemplateRef<{ open: (id?: string) => void }>('designDrawerRef')
const runtimeDrawerRef = useTemplateRef<{ open: (id: string) => void }>('runtimeDrawerRef')

const defaultPageInfo = {
  page: 1,
  pageSize: 20,
}

const searchItems = computed<VxeFormItemProps[]>(() => [
  {
    field: 'designName',
    title: '页面名称',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入页面名称' },
    },
  },
  {
    field: 'designKey',
    title: '页面标识',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入页面标识' },
    },
  },
  {
    field: 'isAvailable',
    title: '是否启用',
    itemRender: {
      name: 'ElSelect',
      options: YesOrNoEnum.items,
      props: {
        placeholder: '请选择启用状态',
        clearable: true,
      },
    },
  },
])

const { formConfig } = useGridSearchForm(searchItems, { showNumber: 3 })

const gridColumns = computed<VxeGridPropTypes.Columns>(() => [
  gridCheckboxColumn,
  gridSeqColumn,
  {
    field: 'designName',
    title: '页面名称',
    minWidth: 140,
    align: 'center',
  },
  {
    field: 'designKey',
    title: '页面标识',
    minWidth: 140,
    align: 'center',
  },
  {
    field: 'version',
    title: '版本',
    width: 80,
    align: 'center',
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
        disabled: !hasPermission(PermissionEnum.LOWCODE_DESIGN_UPDATE),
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
    width: 240,
    buttons: [
      {
        text: '设计',
        code: 'design',
        show: hasPermission(PermissionEnum.LOWCODE_DESIGN_UPDATE),
        props: { type: 'primary' },
        onClick({ row }) {
          designDrawerRef.value?.open(row.id)
        },
      },
      {
        text: '数据',
        code: 'data',
        show: hasPermission(PermissionEnum.LOWCODE_RECORD_FIND_PAGE),
        props: { type: 'success' },
        onClick({ row }) {
          runtimeDrawerRef.value?.open(row.id)
        },
      },
      {
        text: '删除',
        code: 'delete',
        show: hasPermission(PermissionEnum.LOWCODE_DESIGN_REMOVE),
        props: { type: 'warning' },
        confirm: {
          message: ({ row }) => `确定删除【${row.designName}】吗？其下业务数据也会一并删除。`,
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
      return await Apis.LowcodeDesign.findPage({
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
  onSelectionChange: (rows: any[]) => {
    selectedIds.value = Array.from(rows, item => item.id)
  },
  gridOptions: () => gridOptions.value,
})

async function handleRemove(ids: string[]) {
  await Apis.LowcodeDesign.remove({
    data: { ids },
  })
  ElNotification.success({
    title: '通知',
    message: '删除成功',
  })
  pageInstance.value.getList()
}

function confirmRemove(ids: string[]) {
  if (ids.length === 0) {
    ElMessage.warning('请选择要删除的数据')
    return
  }

  ElMessageBox.confirm(`确定删除选中的 ${ids.length} 个页面吗？其下业务数据也会一并删除。`, {
    type: 'warning',
    title: '提示',
  })
    .then(() => handleRemove(ids))
    .catch(() => {})
}

async function toggleAvailable(id: string) {
  try {
    togglingId.value = id
    await Apis.LowcodeDesign.toggleAvailable({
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
                <el-button v-permission="PermissionEnum.LOWCODE_DESIGN_CREATE" type="primary" @click="designDrawerRef?.open()">
                  <template #icon>
                    <Icon icon="ep:plus" />
                  </template>
                  添加
                </el-button>
                <el-button v-permission="PermissionEnum.LOWCODE_DESIGN_REMOVE" type="danger" @click="confirmRemove(selectedIds)">
                  <template #icon>
                    <Icon icon="ep:delete" />
                  </template>
                  批量删除
                </el-button>
              </el-space>
            </div>
          </template>
        </vxe-grid>
      </div>
    </el-card>
    <LowcodeDesignDrawer ref="designDrawerRef" @success="refresh" />
    <LowcodeRuntimeDrawer ref="runtimeDrawerRef" />
  </div>
</template>
