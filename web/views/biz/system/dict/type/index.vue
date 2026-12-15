<script setup lang="ts">
/**
 * 字典类型管理页：维护字典类型清单，支持增删改与导入导出。
 * 点击字典类型可跳转到对应字典数据页；系统内置类型（sys. 前缀）禁止删除。
 */
import type { VxeFormItemProps } from 'vxe-pc-ui'
import type { VxeGridProps, VxeGridPropTypes } from 'vxe-table'
import { Icon } from '@iconify/vue'
import { ElLink } from 'element-plus'
import { cloneDeep } from 'es-toolkit/compat'
import { computed, h, ref, unref } from 'vue'
import { useRouter } from 'vue-router'
import { PermissionEnum, YesOrNoEnum } from '~shared/enums'
import { formatTime } from '~shared/utils'
import { FormDialog, FormDrawer } from '~web/components'
import { hasPermission } from '~web/directives'
import { useGridPage, useGridSearchForm, useImport } from '~web/hooks'
import { createActionColumn, createGridPagerConfig, createGridProxyConfig, gridCheckboxColumn, gridSeqColumn, toPayload } from '~web/utils'
import { useCreate, useExport, useRemove, useUpdate } from './hooks'

const router = useRouter()
const selectedIds = ref<string[]>([])

const defaultPageInfo = { page: 1, pageSize: 20 }

const searchItems = computed<VxeFormItemProps[]>(() => [
  {
    field: 'dictName',
    title: '字典名称',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入字典名称' },
    },
  },
  {
    field: 'dictType',
    title: '字典类型',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入字典类型' },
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
    field: 'dictName',
    title: '字典名称',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入字典名称' },
    },
  },
  {
    field: 'dictType',
    title: '字典类型',
    itemRender: {
      name: 'ElInput',
      props: {
        placeholder: '请输入字典类型',
        disabled: unref(updateVisible),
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
  gridCheckboxColumn,
  gridSeqColumn,
  {
    field: 'dictName',
    title: '字典名称',
    align: 'center',
  },
  {
    field: 'dictType',
    title: '字典类型',
    align: 'center',
    slots: {
      default: ({ row }: any) => h(ElLink, {
        type: 'primary',
        onClick: () => router.push({
          path: '/system/dict/data',
          query: { dictType: row.dictType },
        }),
      }, () => row.dictType),
    },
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
        show: hasPermission(PermissionEnum.SYSTEM_DICT_TYPE_UPDATE),
        props: { type: 'success' },
        onClick({ row }) {
          showUpdate(row)
        },
      },
      {
        text: '删除',
        code: 'delete',
        show: hasPermission(PermissionEnum.SYSTEM_DICT_TYPE_REMOVE),
        props: row => ({
          type: 'warning',
          // sys. 前缀为系统内置字典，业务上不允许删除
          disabled: row.dictType.includes('sys.'),
        }),
        confirm: {
          message: ({ row }) => `确定删除【${row.dictName}】吗？`,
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

      // 日期选择器返回区间数组，转换为后端约定的 beginTime/endTime
      if (_params.createdAt) {
        Reflect.set(_params, 'beginTime', _params.createdAt[0])
        Reflect.set(_params, 'endTime', _params.createdAt[1])
      }

      Reflect.deleteProperty(_params, 'createdAt')

      return await Apis.SystemDictType.findPage({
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
const { confirmExport } = useExport({ pageInstance })
const { importVisible, importValues, importDialogProps, importFormProps, importTemplateLoading, exportTemplateLoading, showImport, exportTemplate, httpRequest, beforeUpload } = useImport({
  pageInstance,
  title: '导入字典类型',
  exportTemplateApi: () => Apis.SystemDictType.exportTemplate({ responseType: 'blob' }),
  importTemplateApi: file => Apis.SystemDictType.importTemplate({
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
                <el-button v-permission="PermissionEnum.SYSTEM_DICT_TYPE_CREATE" type="primary" @click="showCreate">
                  <template #icon>
                    <Icon icon="ep:plus" />
                  </template>
                  {{ '添加' }}
                </el-button>
                <el-button v-permission="PermissionEnum.SYSTEM_DICT_TYPE_REMOVE" type="danger" @click="confirmRemove(selectedIds, true)">
                  <template #icon>
                    <Icon icon="ep:delete" />
                  </template>
                  {{ '批量删除' }}
                </el-button>
                <el-button v-permission="PermissionEnum.SYSTEM_DICT_TYPE_EXPORT" type="success" @click="confirmExport">
                  <template #icon>
                    <Icon icon="ep:download" />
                  </template>
                  {{ '导出' }}
                </el-button>
                <el-button v-permission="PermissionEnum.SYSTEM_DICT_TYPE_IMPORT" type="info" @click="showImport">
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
