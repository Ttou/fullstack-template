<script setup lang="ts">
/**
 * 系统参数管理页：提供列表查询、增删改、导入导出能力。
 * 内置参数（isBuiltin）不可删除、不可批量选中；创建时间区间查询会拆分为 beginTime/endTime。
 */
import type { VxeFormItemProps } from 'vxe-pc-ui'
import type { VxeGridProps, VxeGridPropTypes } from 'vxe-table'
import { Icon } from '@iconify/vue'
import { cloneDeep } from 'es-toolkit/compat'
import { computed, ref, unref } from 'vue'
import { PermissionEnum, YesOrNoEnum } from '~shared/enums'
import { formatTime } from '~shared/utils'
import { FormDialog, FormDrawer } from '~web/components'
import { hasPermission } from '~web/directives'
import { useGridPage, useGridSearchForm, useImport } from '~web/hooks'
import { createActionColumn, createGridPagerConfig, createGridProxyConfig, gridCheckboxColumn, gridSeqColumn, toPayload } from '~web/utils'
import { useCreate, useExport, useRemove, useUpdate } from './hooks'

const selectedIds = ref<string[]>([])

const defaultPageInfo = { page: 1, pageSize: 20 }

const searchItems = computed<VxeFormItemProps[]>(() => [
  {
    field: 'configName',
    title: '参数名称',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入参数名称' },
    },
  },
  {
    field: 'configKey',
    title: '参数标识',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入参数标识' },
    },
  },
  {
    field: 'configValue',
    title: '参数键值',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入参数键值' },
    },
  },
  {
    field: 'isBuiltin',
    title: '系统内置',
    itemRender: {
      name: 'ElSelect',
      options: YesOrNoEnum.items,
      props: { placeholder: '请选择是否系统内置' },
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
    field: 'configName',
    title: '参数名称',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入参数名称' },
    },
  },
  {
    field: 'configKey',
    title: '参数标识',
    itemRender: {
      name: 'ElInput',
      props: {
        placeholder: '请输入参数标识',
        disabled: unref(updateVisible),
      },
    },
  },
  {
    field: 'configValue',
    title: '参数键值',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入参数键值' },
    },
  },
  {
    field: 'isBuiltin',
    title: '系统内置',
    itemRender: {
      name: 'ElSelect',
      options: YesOrNoEnum.items,
      props: { placeholder: '请选择是否系统内置' },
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
  gridCheckboxColumn,
  gridSeqColumn,
  {
    field: 'configName',
    title: '参数名称',
    align: 'center',
  },
  {
    field: 'configKey',
    title: '参数标识',
    align: 'center',
  },
  {
    field: 'configValue',
    title: '参数键值',
    align: 'center',
  },
  {
    field: 'isBuiltin',
    title: '系统内置',
    align: 'center',
    formatter: ({ cellValue }: any) => YesOrNoEnum.label(cellValue as never),
  },
  {
    field: 'isAvailable',
    title: '是否可用',
    align: 'center',
    formatter: ({ cellValue }: any) => YesOrNoEnum.label(cellValue as never),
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
        show: hasPermission(PermissionEnum.SYSTEM_CONFIG_UPDATE),
        props: { type: 'success' },
        onClick({ row }) {
          showUpdate(row)
        },
      },
      {
        text: '删除',
        code: 'delete',
        show: hasPermission(PermissionEnum.SYSTEM_CONFIG_REMOVE),
        props: row => ({
          type: 'warning',
          disabled: row.isBuiltin === YesOrNoEnum.YES,
        }),
        confirm: {
          message: ({ row }) => `确定删除【${row.configName}】吗？`,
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

      return await Apis.SystemConfig.findPage({
        data: toPayload(_params),
      })
    },
  }),
  pagerConfig: createGridPagerConfig(defaultPageInfo),
  checkboxConfig: {
    highlight: true,
    // 内置参数不允许批量操作
    checkMethod: ({ row }: any) => row.isBuiltin !== YesOrNoEnum.YES,
  },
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
const { confirmExport } = useExport({ pageInstance })
const { importVisible, importValues, importDialogProps, importFormProps, importTemplateLoading, exportTemplateLoading, showImport, exportTemplate, httpRequest, beforeUpload } = useImport({
  pageInstance,
  title: '导入配置',
  exportTemplateApi: () => Apis.SystemConfig.exportTemplate({ responseType: 'blob' }),
  importTemplateApi: file => Apis.SystemConfig.importTemplate({
    data: { file },
  }),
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
                <el-button v-permission="PermissionEnum.SYSTEM_CONFIG_CREATE" type="primary" @click="showCreate">
                  <template #icon>
                    <Icon icon="ep:plus" />
                  </template>
                  {{ '添加' }}
                </el-button>
                <el-button v-permission="PermissionEnum.SYSTEM_CONFIG_REMOVE" type="danger" @click="confirmRemove(selectedIds, true)">
                  <template #icon>
                    <Icon icon="ep:delete" />
                  </template>
                  {{ '批量删除' }}
                </el-button>
                <el-button v-permission="PermissionEnum.SYSTEM_CONFIG_EXPORT" type="success" @click="confirmExport">
                  <template #icon>
                    <Icon icon="ep:download" />
                  </template>
                  {{ '导出' }}
                </el-button>
                <el-button v-permission="PermissionEnum.SYSTEM_CONFIG_IMPORT" type="info" @click="showImport">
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
