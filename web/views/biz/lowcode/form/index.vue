<script setup lang="ts">
/**
 * 低代码表单设计管理：维护可复用的表单配置，供审批模板下拉选择。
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
import { LowcodeFormDrawer } from '../components'

const selectedIds = ref<string[]>([])
const togglingId = ref('')
const formDrawerRef = useTemplateRef<{ open: (id?: string) => void }>('formDrawerRef')

const defaultPageInfo = {
  page: 1,
  pageSize: 20,
}

const searchItems = computed<VxeFormItemProps[]>(() => [
  {
    field: 'formName',
    title: '表单名称',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入表单名称' },
    },
  },
  {
    field: 'formKey',
    title: '表单标识',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入表单标识' },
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
    field: 'formName',
    title: '表单名称',
    minWidth: 140,
    align: 'center',
  },
  {
    field: 'formKey',
    title: '表单标识',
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
        disabled: !hasPermission(PermissionEnum.LOWCODE_FORM_UPDATE),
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
    width: 180,
    buttons: [
      {
        text: '设计',
        code: 'design',
        show: hasPermission(PermissionEnum.LOWCODE_FORM_UPDATE),
        props: { type: 'primary' },
        onClick({ row }) {
          formDrawerRef.value?.open(row.id)
        },
      },
      {
        text: '删除',
        code: 'delete',
        show: hasPermission(PermissionEnum.LOWCODE_FORM_REMOVE),
        props: { type: 'warning' },
        confirm: {
          message: ({ row }) => `确定删除【${row.formName}】吗？`,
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
      return await Apis.LowcodeForm.findPage({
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
  await Apis.LowcodeForm.remove({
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

  ElMessageBox.confirm(`确定删除选中的 ${ids.length} 个表单吗？已被审批模板引用的表单无法删除。`, {
    type: 'warning',
    title: '提示',
  })
    .then(() => handleRemove(ids))
    .catch(() => {})
}

async function toggleAvailable(id: string) {
  try {
    togglingId.value = id
    await Apis.LowcodeForm.toggleAvailable({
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
                <el-button v-permission="PermissionEnum.LOWCODE_FORM_CREATE" type="primary" @click="formDrawerRef?.open()">
                  <template #icon>
                    <Icon icon="ep:plus" />
                  </template>
                  添加
                </el-button>
                <el-button v-permission="PermissionEnum.LOWCODE_FORM_REMOVE" type="danger" @click="confirmRemove(selectedIds)">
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
    <LowcodeFormDrawer ref="formDrawerRef" @success="refresh" />
  </div>
</template>
