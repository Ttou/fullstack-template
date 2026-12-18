<script setup lang="ts">
/**
 * 审批模板管理：分页维护模板、表单字段与审批节点。
 *
 * 启停用直接切换列表里的开关；删除为软删除，在途实例使用提交时的快照不受影响。
 */

import type { VxeFormItemProps } from 'vxe-pc-ui'
import type { VxeGridProps, VxeGridPropTypes } from 'vxe-table'
import { Icon } from '@iconify/vue'
import { ElMessage, ElMessageBox, ElNotification, ElSwitch, ElTag } from 'element-plus'
import { computed, h, ref, useTemplateRef } from 'vue'
import { PermissionEnum, YesOrNoEnum } from '~shared/enums'
import { hasPermission } from '~web/directives'
import { useDict, useGridPage, useGridSearchForm } from '~web/hooks'
import { createActionColumn, createGridPagerConfig, createGridProxyConfig, dictToOptions, gridCheckboxColumn, gridSeqColumn, toPayload } from '~web/utils'
import { ApprovalTemplateDrawer } from '../components'
import { normalizeApprovalListQuery } from '../query'
import { formatTime } from '../utils'

const selectedIds = ref<string[]>([])
const togglingId = ref('')
const templateDrawerRef = useTemplateRef<{ open: (id?: string) => void }>('templateDrawerRef')
const dict = useDict(['approval_category'])
const categoryOptions = computed(() => dictToOptions(dict.value.get('approval_category')))

const defaultPageInfo = {
  page: 1,
  pageSize: 20,
}

const searchItems = computed<VxeFormItemProps[]>(() => [
  {
    field: 'templateName',
    title: '模板名称',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入模板名称' },
    },
  },
  {
    field: 'templateKey',
    title: '模板标识',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入模板标识' },
    },
  },
  {
    field: 'category',
    title: '分类',
    itemRender: {
      name: 'ElSelect',
      options: categoryOptions.value,
      props: {
        placeholder: '请选择分类',
        clearable: true,
      },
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

const gridColumns = computed<VxeGridPropTypes.Columns>(() => [
  gridCheckboxColumn,
  gridSeqColumn,
  {
    field: 'templateName',
    title: '模板名称',
    align: 'center',
  },
  {
    field: 'templateKey',
    title: '模板标识',
    align: 'center',
  },
  {
    field: 'category',
    title: '分类',
    align: 'center',
    formatter: ({ cellValue }: any) =>
      categoryOptions.value.find(item => item.value === String(cellValue))?.label ?? cellValue,
  },
  {
    field: 'formName',
    title: '使用表单',
    align: 'center',
    showOverflow: 'tooltip',
    slots: {
      default: ({ row }: any) => {
        if (!row.formName) {
          return h('span', '-')
        }

        return h('div', {
          style: {
            display: 'flex',
            gap: '4px',
            alignItems: 'center',
            justifyContent: 'center',
          },
        }, [
          h('span', row.formName),
          row.formOutdated
            ? h(ElTag, { type: 'warning', size: 'small' }, () => '已更新')
            : null,
        ])
      },
    },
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
        disabled: !hasPermission(PermissionEnum.APPROVAL_TEMPLATE_UPDATE),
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
        show: hasPermission(PermissionEnum.APPROVAL_TEMPLATE_UPDATE),
        props: { type: 'success' },
        onClick({ row }) {
          templateDrawerRef.value?.open(row.id)
        },
      },
      {
        text: '删除',
        code: 'delete',
        show: hasPermission(PermissionEnum.APPROVAL_TEMPLATE_REMOVE),
        props: { type: 'warning' },
        confirm: {
          message: ({ row }) => `确定删除【${row.templateName}】吗？`,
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
      const _params = normalizeApprovalListQuery(params)

      return await Apis.ApprovalTemplate.findPage({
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
    selectedIds.value = Array.from(rows, item => item.id)
  },
  gridOptions: () => gridOptions.value,
})

async function handleRemove(ids: string[]) {
  await Apis.ApprovalTemplate.remove({
    data: { ids },
  })

  ElNotification.success({
    title: '通知',
    message: '删除成功',
  })
  pageInstance.value.getList()
}

/** 批量删除入口：先校验勾选，再确认 */
function confirmRemove(ids: string[]) {
  if (ids.length === 0) {
    ElMessage.warning('请选择要删除的数据')
    return
  }

  ElMessageBox.confirm(`确定删除选中的 ${ids.length} 个模板吗？`, {
    type: 'warning',
    title: '提示',
  })
    .then(() => handleRemove(ids))
    .catch(() => {})
}

async function toggleAvailable(id: string) {
  try {
    togglingId.value = id
    await Apis.ApprovalTemplate.toggleAvailable({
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
                <el-button v-permission="PermissionEnum.APPROVAL_TEMPLATE_CREATE" type="primary" @click="templateDrawerRef?.open()">
                  <template #icon>
                    <Icon icon="ep:plus" />
                  </template>
                  添加
                </el-button>
                <el-button v-permission="PermissionEnum.APPROVAL_TEMPLATE_REMOVE" type="danger" @click="confirmRemove(selectedIds)">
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
    <ApprovalTemplateDrawer ref="templateDrawerRef" @success="refresh" />
  </div>
</template>
