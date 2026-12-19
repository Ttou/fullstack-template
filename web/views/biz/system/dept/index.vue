<script setup lang="ts">
/**
 * 系统部门管理页：以树形表格展示部门，支持增删改与导入导出。
 * 部门数据无分页，前端把平铺列表转换为树后交由 vxe-grid 渲染。
 */
import type { VxeFormItemProps } from 'vxe-pc-ui'
import type { VxeGridProps, VxeGridPropTypes } from 'vxe-table'
import { Icon } from '@iconify/vue'
import { ElTreeSelect } from 'element-plus'
import { computed, h, onMounted, ref, unref } from 'vue'
import { PermissionEnum, YesOrNoEnum } from '~shared/enums'
import { formatTime } from '~shared/utils'
import { FormDialog, FormDrawer } from '~web/components'
import { hasPermission } from '~web/directives'
import { useGridPage, useGridSearchForm, useImport } from '~web/hooks'
import { createActionColumn, createGridProxyConfig, listToTree } from '~web/utils'
import { useCreate, useExport, useRemove, useUpdate } from './hooks'

const defaultPageInfo = { page: 1, pageSize: 20 }

const deptTree = ref<any[]>([])
const leaderOptions = ref<{ label: string, value: string }[]>([])

/** 负责人候选：部门管理页通常由管理员使用，直接复用用户分页接口取前 1000 个 */
async function loadLeaderOptions() {
  try {
    const users = await Apis.SystemUser.findPage({
      data: {
        page: 1,
        pageSize: 1000,
      },
    })

    leaderOptions.value = users.data.map(item => ({
      label: item.nickName,
      value: item.id,
    }))
  }
  catch {
    leaderOptions.value = []
  }
}

onMounted(loadLeaderOptions)

const searchItems = computed<VxeFormItemProps[]>(() => [
  {
    field: 'deptName',
    title: '部门名称',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入部门名称' },
    },
  },
  {
    field: 'deptKey',
    title: '部门标识',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入部门标识' },
    },
  },
  {
    field: 'isAvailable',
    title: '是否可用',
    itemRender: {
      name: 'ElSelect',
      options: YesOrNoEnum.items,
      props: { placeholder: '请选择是否可用' },
    },
  },
])

const { formConfig } = useGridSearchForm(searchItems, { showNumber: 3 })

const formItems = computed<VxeFormItemProps[]>(() => [
  {
    field: 'parentId',
    title: '上级部门',
    slots: {
      default: ({ data, field, itemValue, $form }: any) => h(ElTreeSelect, {
        'data': deptTree.value,
        'nodeKey': 'id',
        'props': {
          label: 'deptName',
          children: 'children',
        },
        'checkStrictly': true,
        'filterable': true,
        'placeholder': '请选择上级部门',
        'modelValue': itemValue,
        'onUpdate:modelValue': (value: any) => {
          data[field] = value
          $form?.updateStatus?.({ field }, value)
        },
      }),
    },
  },
  {
    field: 'deptName',
    title: '部门名称',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入部门名称' },
    },
  },
  {
    field: 'deptKey',
    title: '部门标识',
    itemRender: {
      name: 'ElInput',
      props: {
        placeholder: '请输入部门标识',
        disabled: unref(updateVisible),
      },
    },
  },
  {
    field: 'leaderUserId',
    title: '负责人',
    itemRender: {
      name: 'ElSelect',
      options: leaderOptions.value,
      props: {
        placeholder: '请选择负责人',
        filterable: true,
        clearable: true,
      },
    },
  },
  {
    field: 'isAvailable',
    title: '是否可用',
    itemRender: {
      name: 'ElSelect',
      options: YesOrNoEnum.items,
      props: { placeholder: '请选择是否可用' },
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
  {
    field: 'deptName',
    title: '部门名称',
    treeNode: true,
    minWidth: 220,
  },
  {
    field: 'deptKey',
    title: '部门标识',
    align: 'center',
  },
  {
    field: 'leaderUserId',
    title: '负责人',
    align: 'center',
    formatter: ({ cellValue }: any) => unref(leaderOptions).find(item => item.value === cellValue)?.label ?? '-',
  },
  {
    field: 'isAvailable',
    title: '是否可用',
    align: 'center',
    formatter: ({ cellValue }: any) => YesOrNoEnum.label(cellValue),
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
    width: 180,
    align: 'center',
    formatter: ({ cellValue }: any) => cellValue
      ? formatTime(cellValue)
      : '',
  },
  {
    field: 'updatedAt',
    title: '更新时间',
    width: 180,
    align: 'center',
    formatter: ({ cellValue }: any) => cellValue
      ? formatTime(cellValue)
      : '',
  },
  createActionColumn({
    buttons: [
      {
        text: '编辑',
        code: 'update',
        show: hasPermission(PermissionEnum.SYSTEM_DEPT_UPDATE),
        props: { type: 'success' },
        onClick({ row }) {
          showUpdate(row)
        },
      },
      {
        text: '删除',
        code: 'delete',
        show: hasPermission(PermissionEnum.SYSTEM_DEPT_REMOVE),
        props: {
          type: 'warning',
        },
        confirm: {
          message: ({ row }) => `确定删除【${row.deptName}】吗？`,
          options: {
            type: 'warning',
          },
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
    request: async ({ page, pageSize, ...rest }) => {
      const list = await Apis.SystemDept.findList({ data: rest })
      const data = listToTree(list)

      // 树形数据一次性返回，无分页，total 仅作占位
      return { data, total: data.length }
    },
  }),
  treeConfig: { childrenField: 'children', expandAll: true },
  checkboxConfig: { highlight: true },
  rowConfig: { keyField: 'id', isHover: true },
}))

const { gridRef, gridProps, pageInstance, handleSelectionChange, handleProxyQuery } = useGridPage({
  defaultPageInfo,
  gridOptions: () => gridOptions.value,
})

/** 拉取部门列表并转成树，供上级部门选择器与导入后刷新使用 */
async function getDeptTree() {
  const list = await Apis.SystemDept.findList({ data: { } })
  deptTree.value = listToTree(list)
}

const { createVisible, createValues, createDrawerProps, showCreate, confirmCreate } = useCreate({ pageInstance, formItems, getDeptTree })
const { updateVisible, updateValues, updateDrawerProps, showUpdate, confirmUpdate } = useUpdate({ pageInstance, formItems, getDeptTree })
const { confirmRemove } = useRemove({ pageInstance })
const { confirmExport } = useExport({ pageInstance })
const { importVisible, importValues, importDialogProps, importFormProps, importTemplateLoading, exportTemplateLoading, showImport, exportTemplate, httpRequest, beforeUpload } = useImport({
  pageInstance,
  title: '导入部门',
  exportTemplateApi: () => Apis.SystemDept.exportTemplate({ responseType: 'blob' }),
  importTemplateApi: file => Apis.SystemDept.importTemplate({
    data: { file },
  }),
  onImported: getDeptTree,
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
                <el-button v-permission="PermissionEnum.SYSTEM_DEPT_CREATE" type="primary" @click="showCreate">
                  <template #icon>
                    <Icon icon="ep:plus" />
                  </template>
                  {{ '添加' }}
                </el-button>
                <el-button v-permission="PermissionEnum.SYSTEM_DEPT_EXPORT" type="success" @click="confirmExport">
                  <template #icon>
                    <Icon icon="ep:download" />
                  </template>
                  {{ '导出' }}
                </el-button>
                <el-button v-permission="PermissionEnum.SYSTEM_DEPT_IMPORT" type="info" @click="showImport">
                  <template #icon>
                    <Icon icon="ep:upload" />
                  </template>
                  {{ '导入' }}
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
    <!-- 导入 -->
    <FormDialog
      v-model:visible="importVisible"
      v-model="importValues"
      :dialog="importDialogProps"
      :form="importFormProps"
    >
      <template #field-template>
        <el-button type="primary" :loading="exportTemplateLoading" @click="exportTemplate">
          <template #icon>
            <Icon icon="ep:download" />
          </template>
          {{ '下载' }}
        </el-button>
      </template>
      <template #field-file>
        <el-upload
          v-loading="importTemplateLoading"
          element-loading-text="上传中..."
          class="upload-wrap"
          drag
          :http-request="httpRequest"
          :before-upload="beforeUpload"
          :show-file-list="false"
        >
          <Icon class="upload-icon" icon="ep:upload-filled" />
          <div class="el-upload__text">
            {{ '拖放文件或' }} <em>{{ '点击上传' }}</em>
          </div>
          <template #tip>
            <div class="el-upload__tip">
              {{ 'Excel 文件大小不能超过 10mb' }}
            </div>
          </template>
        </el-upload>
      </template>
    </FormDialog>
  </div>
</template>

<style scoped>
.upload-wrap {
  width: 90%;
}

.upload-icon {
  margin-bottom: 16px;
  font-size: 67px;
  line-height: 50px;
  color: var(--el-text-color-placeholder);
}
</style>
