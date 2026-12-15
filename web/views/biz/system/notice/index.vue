<script setup lang="ts">
/**
 * 通知公告管理页：公告的增删改查、富文本预览与批量删除。
 * 公告内容使用富文本编辑器，提交前需剔除空标签后校验非空。
 */
import type { VxeFormItemProps } from 'vxe-pc-ui'
import type { VxeGridProps, VxeGridPropTypes } from 'vxe-table'
import type { IFormValues } from '~web/types/components'
import { Icon } from '@iconify/vue'
import { ElMessage, ElMessageBox, ElNotification, ElTag } from 'element-plus'
import { cloneDeep } from 'es-toolkit/compat'
import { computed, h, ref, unref } from 'vue'
import { CreateSystemNoticeReqDto, UpdateSystemNoticeReqDto } from '~shared/dtos'
import { NoticeStatusEnum, NoticeTypeEnum, PermissionEnum } from '~shared/enums'
import { formatTime } from '~shared/utils'
import { FormDrawer, RichEditor } from '~web/components'
import { hasPermission } from '~web/directives'
import { useGridPage, useGridSearchForm } from '~web/hooks'
import { createActionColumn, createGridPagerConfig, createGridProxyConfig, emptyPayload, gridCheckboxColumn, gridSeqColumn, sanitizeHtml, toPayload, validatorFormRules } from '~web/utils'

defineOptions({
  name: 'SystemNotice',
})

const defaultPageInfo = { page: 1, pageSize: 20 }

const selectedIds = ref<string[]>([])

const typeLabelMap = new Map(NoticeTypeEnum.items.map(item => [item.value, item.label]))
const statusLabelMap = new Map(NoticeStatusEnum.items.map(item => [item.value, item.label]))

const searchItems = computed<VxeFormItemProps[]>(() => [
  {
    field: 'noticeTitle',
    title: '公告标题',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入公告标题' },
    },
  },
  {
    field: 'noticeType',
    title: '公告类型',
    itemRender: {
      name: 'ElSelect',
      options: NoticeTypeEnum.items,
      props: { placeholder: '请选择公告类型' },
    },
  },
  {
    field: 'status',
    title: '状态',
    itemRender: {
      name: 'ElSelect',
      options: NoticeStatusEnum.items,
      props: { placeholder: '请选择状态' },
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
    field: 'noticeTitle',
    title: '公告标题',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入公告标题' },
    },
  },
  {
    field: 'noticeType',
    title: '公告类型',
    itemRender: {
      name: 'ElSelect',
      options: NoticeTypeEnum.items,
      props: { placeholder: '请选择公告类型' },
    },
  },
  {
    field: 'status',
    title: '状态',
    itemRender: {
      name: 'ElSelect',
      options: NoticeStatusEnum.items,
      props: { placeholder: '请选择状态' },
    },
  },
  {
    field: 'noticeContent',
    title: '公告内容',
    slots: {
      default: ({ data, field, itemValue, $form }: any) => h(RichEditor, {
        'modelValue': typeof itemValue === 'string'
          ? itemValue
          : '',
        'onUpdate:modelValue': (value: string) => {
          data[field] = value
          $form?.updateStatus?.({ field }, value)
        },
      }),
    },
  },
  {
    field: 'remark',
    title: '备注',
    itemRender: {
      name: 'ElInput',
      props: {
        type: 'textarea',
        rows: 2,
        placeholder: '请输入备注',
      },
    },
  },
])

const gridColumns = computed<VxeGridPropTypes.Columns>(() => [
  gridCheckboxColumn,
  gridSeqColumn,
  {
    field: 'noticeTitle',
    title: '公告标题',
    minWidth: 200,
    align: 'center',
    showOverflow: 'tooltip',
  },
  {
    field: 'noticeType',
    title: '公告类型',
    align: 'center',
    slots: {
      default: ({ row }: any) => h(ElTag, {
        type: row.noticeType === NoticeTypeEnum.ANNOUNCEMENT
          ? 'success'
          : 'info',
      }, {
        default: () => typeLabelMap.get(row.noticeType) ?? row.noticeType,
      }),
    },
  },
  {
    field: 'status',
    title: '状态',
    align: 'center',
    slots: {
      default: ({ row }: any) => h(ElTag, {
        type: row.status === NoticeStatusEnum.NORMAL
          ? 'success'
          : 'danger',
      }, {
        default: () => statusLabelMap.get(row.status) ?? row.status,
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
    align: 'center',
    formatter: ({ cellValue }: any) => cellValue
      ? formatTime(cellValue)
      : '',
  },
  createActionColumn({
    buttons: [
      {
        text: '预览',
        code: 'preview',
        props: { type: 'primary' },
        onClick({ row }) {
          showPreview(row)
        },
      },
      {
        text: '编辑',
        code: 'update',
        show: hasPermission(PermissionEnum.SYSTEM_NOTICE_UPDATE),
        props: { type: 'success' },
        onClick({ row }) {
          showUpdate(row)
        },
      },
      {
        text: '删除',
        code: 'delete',
        show: hasPermission(PermissionEnum.SYSTEM_NOTICE_REMOVE),
        props: { type: 'warning' },
        confirm: {
          message: ({ row }) => `确定删除【${row.noticeTitle}】吗？`,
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
      const _params = cloneDeep(params)

      // 日期区间转换为后端约定的 beginTime/endTime
      if (_params.createdAt) {
        Reflect.set(_params, 'beginTime', _params.createdAt[0])
        Reflect.set(_params, 'endTime', _params.createdAt[1])
      }

      Reflect.deleteProperty(_params, 'createdAt')

      return await Apis.SystemNotice.findPage({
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

// 新增
const createVisible = ref(false)
const createValues = ref<Record<string, any>>(emptyPayload())
const createLoading = ref(false)

const createDrawerProps = computed(() => ({
  title: '新增通知公告',
  size: '760px',
  confirmLoading: unref(createLoading),
  destroyOnClose: true,
  form: {
    titleWidth: '100px',
    titleAlign: 'right' as const,
    items: formItems.value,
    rules: validatorFormRules(CreateSystemNoticeReqDto, {
      model: () => createValues.value,
    }),
  },
}))

function showCreate() {
  createValues.value = emptyPayload()
  createVisible.value = true
}

/** 富文本仅含空白标签时视为未填写内容 */
function isRichTextEmpty(html?: string) {
  return !html?.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim()
}

/** 提交新增：富文本内容为空时拦截，避免保存无正文的公告 */
async function confirmCreate(values: IFormValues) {
  if (isRichTextEmpty(values.noticeContent as string)) {
    ElMessage.warning('请输入公告内容')
    return
  }

  try {
    createLoading.value = true

    await Apis.SystemNotice.create({
      data: toPayload(values),
    })

    createVisible.value = false
    createLoading.value = false

    ElNotification.success({
      title: '通知',
      message: '新增成功',
    })

    pageInstance.value.getList()
  }
  catch {
    createLoading.value = false
  }
}

// 编辑
const updateVisible = ref(false)
const updateValues = ref<Record<string, any>>(emptyPayload())
const updateLoading = ref(false)

const updateDrawerProps = computed(() => ({
  title: '编辑通知公告',
  size: '760px',
  confirmLoading: unref(updateLoading),
  destroyOnClose: true,
  form: {
    titleWidth: '100px',
    titleAlign: 'right' as const,
    items: formItems.value,
    rules: validatorFormRules(UpdateSystemNoticeReqDto, {
      model: () => updateValues.value,
    }),
  },
}))

function showUpdate(row: Record<string, any>) {
  updateValues.value = {
    id: row.id,
    noticeTitle: row.noticeTitle,
    noticeType: row.noticeType,
    noticeContent: row.noticeContent,
    status: row.status,
    remark: row.remark,
  }
  updateVisible.value = true
}

/** 提交编辑：与新增一致，需校验富文本正文非空 */
async function confirmUpdate(values: IFormValues) {
  if (isRichTextEmpty(values.noticeContent as string)) {
    ElMessage.warning('请输入公告内容')
    return
  }

  try {
    updateLoading.value = true

    await Apis.SystemNotice.update({
      data: toPayload(values),
    })

    updateVisible.value = false
    updateLoading.value = false

    ElNotification.success({
      title: '通知',
      message: '编辑成功',
    })

    pageInstance.value.getList()
  }
  catch {
    updateLoading.value = false
  }
}

// 预览
const previewVisible = ref(false)
const previewNotice = ref<Record<string, any>>(emptyPayload())

function showPreview(row: Record<string, any>) {
  // 直接复用行数据，正文渲染时再做 XSS 清洗
  previewNotice.value = row
  previewVisible.value = true
}

// 删除
function handleRemove(ids: string[]) {
  Apis.SystemNotice.remove({
    data: { ids },
  })
    .then(() => {
      ElNotification.success({
        title: '通知',
        message: '删除成功',
      })
      pageInstance.value.getList()
    })
}

function confirmRemove(ids: string[]) {
  if (!ids.length) {
    ElMessage.warning('请选择要删除的数据')
    return
  }

  ElMessageBox.confirm('确定删除选中的通知公告吗？', {
    type: 'warning',
    title: '提示',
  })
    .then(() => {
      handleRemove(ids)
    })
    .catch(() => {})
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
                <el-button v-permission="PermissionEnum.SYSTEM_NOTICE_CREATE" type="primary" @click="showCreate">
                  <template #icon>
                    <Icon icon="ep:plus" />
                  </template>
                  {{ '添加' }}
                </el-button>
                <el-button v-permission="PermissionEnum.SYSTEM_NOTICE_REMOVE" type="danger" @click="confirmRemove(selectedIds)">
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

    <!-- 编辑 -->
    <FormDrawer
      v-model:visible="updateVisible"
      v-model="updateValues"
      v-bind="updateDrawerProps"
      @confirm="confirmUpdate"
    />

    <!-- 预览 -->
    <el-dialog v-model="previewVisible" :title="previewNotice.noticeTitle" width="720px" append-to-body>
      <div class="notice-preview">
        <div class="notice-preview__meta">
          <ElTag :type="previewNotice.noticeType === NoticeTypeEnum.ANNOUNCEMENT ? 'success' : 'info'">
            {{ typeLabelMap.get(previewNotice.noticeType) ?? previewNotice.noticeType }}
          </ElTag>
          <ElTag :type="previewNotice.status === NoticeStatusEnum.NORMAL ? 'success' : 'danger'">
            {{ statusLabelMap.get(previewNotice.status) ?? previewNotice.status }}
          </ElTag>
          <span class="notice-preview__time">{{ previewNotice.createdAt }}</span>
        </div>
        <div class="notice-preview__content" v-html="sanitizeHtml(previewNotice.noticeContent)" />
        <div v-if="previewNotice.remark" class="notice-preview__remark">
          备注：{{ previewNotice.remark }}
        </div>
      </div>
      <template #footer>
        <el-button @click="previewVisible = false">
          关闭
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.notice-preview__meta {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-bottom: 16px;
}

.notice-preview__time {
  margin-left: auto;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.notice-preview__content {
  overflow: auto;

  min-height: 120px;
  max-height: 420px;
  padding: 16px;
  border-radius: 6px;

  font-size: 14px;
  line-height: 1.8;
  overflow-wrap: break-word;

  background: var(--el-fill-color-lighter);
}

.notice-preview__content :deep(img) {
  max-width: 100%;
}

.notice-preview__content :deep(p) {
  margin: 0 0 8px;
}

.notice-preview__remark {
  margin-top: 12px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>
