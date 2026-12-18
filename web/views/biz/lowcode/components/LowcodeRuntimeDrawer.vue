<script setup lang="ts">
/**
 * 低代码数据运行态：用 VxeListView 渲染列表设计，用 VxeFormView 渲染表单设计。
 *
 * 列表查询 / 新增 / 编辑 / 删除全部走通用低代码数据接口，字段校验由表单配置与服务端共同完成。
 */
import type { Component } from 'vue'
import type { VxeGridProps, VxeGridPropTypes } from 'vxe-table'
import type { ILowcodeFormSchema, ILowcodeFormValue, ILowcodeListSchema } from '~shared/types'
import { ElMessage, ElMessageBox, ElNotification } from 'element-plus'
import { markRaw, ref, shallowRef } from 'vue'
import VxeFormView from 'vxe-design/es/form-view'
import { PermissionEnum } from '~shared/enums'
import { createEmptyLowcodeFormSchema, createEmptyLowcodeListSchema, createLowcodeFormDefaultData, LOWCODE_LIST_ACTION_CODES, pickLowcodeFormData, syncLowcodeListSchemaWithForm } from '~shared/utils'
import { createGridPagerConfig } from '~web/utils'
import { loadLowcodeListView } from '../form-widgets'

defineOptions({
  name: 'LowcodeRuntimeDrawer',
})

interface IListViewInstance {
  commitProxy: (code: string, ...args: unknown[]) => Promise<unknown>
}

interface IFormViewInstance {
  validate: () => Promise<Record<string, unknown> | void>
}

const visible = ref(false)
const loading = ref(false)
const activeDesignId = ref('')
const designName = ref('')
const listSchema = ref<ILowcodeListSchema>(createEmptyLowcodeListSchema())
const formSchema = ref<ILowcodeFormSchema>(createEmptyLowcodeFormSchema())
const listViewComp = shallowRef<Component>()
const listViewRef = ref<IListViewInstance>()
const formViewRef = ref<IFormViewInstance>()

const recordDialogVisible = ref(false)
const recordSaving = ref(false)
const editingId = ref('')
const formData = ref<ILowcodeFormValue>({})

const formOptions = {
  vertical: false,
  titleWidth: '110px',
  titleAlign: 'right',
}

const defaultPageInfo = {
  page: 1,
  pageSize: 20,
}

function cleanFilters(form: Record<string, unknown> | undefined) {
  return Object.fromEntries(
    Object.entries(form ?? {}).filter(([, value]) => value !== undefined && value !== null && value !== ''),
  )
}

const gridOptions: VxeGridProps = {
  pagerConfig: createGridPagerConfig(defaultPageInfo),
  rowConfig: { keyField: 'id', isHover: true },
  columnConfig: { resizable: true },
  proxyConfig: {
    enabled: true,
    autoLoad: false,
    showLoading: true,
    showResponseMsg: false,
    form: true,
    formOptions: {
      submitMode: 'reload',
      resetMode: 'reset',
    },
    response: {
      result: 'data',
      total: 'total',
      list: 'data',
    },
    ajax: {
      query: async ({ page, form }: { page?: { currentPage?: number, pageSize?: number }, form?: Record<string, unknown> }) => {
        const result = await Apis.LowcodeRecord.findPage({
          data: {
            designId: activeDesignId.value,
            page: Number(page?.currentPage ?? defaultPageInfo.page),
            pageSize: Number(page?.pageSize ?? defaultPageInfo.pageSize),
            filters: cleanFilters(form),
          },
        })

        return {
          data: result.data.map(record => ({
            ...(record.data as Record<string, unknown>),
            id: record.id,
            createdAt: record.createdAt,
            updatedAt: record.updatedAt,
          })),
          total: result.total,
        }
      },
    },
  } as VxeGridPropTypes.ProxyConfig,
}

function refreshList() {
  return listViewRef.value?.commitProxy('reload')
}

function openRecordDialog(row?: Record<string, unknown>) {
  editingId.value = row && typeof row.id === 'string'
    ? row.id
    : ''
  formData.value = row
    ? pickLowcodeFormData(formSchema.value, row)
    : createLowcodeFormDefaultData(formSchema.value)
  recordDialogVisible.value = true
}

async function submitRecord() {
  try {
    await formViewRef.value?.validate()
  }
  catch {
    return
  }

  try {
    recordSaving.value = true
    const data = pickLowcodeFormData(formSchema.value, formData.value)

    if (editingId.value) {
      await Apis.LowcodeRecord.update({
        data: { id: editingId.value, data },
      })
    }
    else {
      await Apis.LowcodeRecord.create({
        data: { designId: activeDesignId.value, data },
      })
    }

    recordDialogVisible.value = false
    ElNotification.success({
      title: '通知',
      message: editingId.value ? '编辑成功' : '新增成功',
    })
    await refreshList()
  }
  catch {}
  finally {
    recordSaving.value = false
  }
}

async function removeRecord(row: Record<string, unknown>) {
  try {
    await ElMessageBox.confirm('确定删除这条数据吗？', '提示', {
      type: 'warning',
    })
  }
  catch {
    return
  }

  await Apis.LowcodeRecord.remove({
    data: {
      ids: [
        String(row.id),
      ],
    },
  })
  ElNotification.success({
    title: '通知',
    message: '删除成功',
  })
  await refreshList()
}

function handleCellAction(params: Record<string, unknown>) {
  const row = params.row as Record<string, unknown> | undefined
  const button = params.button as { name?: string, code?: string, content?: string } | undefined
  const code = String(button?.name ?? button?.code ?? '')

  if (!row) {
    return
  }

  if (code === LOWCODE_LIST_ACTION_CODES.EDIT) {
    openRecordDialog(row)
    return
  }

  if (code === LOWCODE_LIST_ACTION_CODES.DELETE) {
    void removeRecord(row)
  }
}

/** 打开指定设计的数据管理：加载详情并按表单字段同步一次列表配置 */
async function open(designId: string) {
  visible.value = true
  loading.value = true
  activeDesignId.value = designId
  designName.value = ''
  listSchema.value = createEmptyLowcodeListSchema()
  formSchema.value = createEmptyLowcodeFormSchema()
  listViewRef.value = undefined

  try {
    const [comp, detail] = await Promise.all([
      listViewComp.value
        ? Promise.resolve(listViewComp.value)
        : loadLowcodeListView(),
      Apis.LowcodeDesign.findDetail({
        pathParams: { id: designId },
      }),
    ])

    if (!listViewComp.value) {
      listViewComp.value = markRaw(comp)
    }

    const nextFormSchema = (detail.formSchema ?? createEmptyLowcodeFormSchema()) as unknown as ILowcodeFormSchema
    const nextListSchema = (detail.listSchema ?? createEmptyLowcodeListSchema()) as unknown as ILowcodeListSchema

    designName.value = detail.designName
    formSchema.value = nextFormSchema
    listSchema.value = syncLowcodeListSchemaWithForm(nextListSchema, nextFormSchema)
  }
  catch {
    ElMessage.error('加载低代码页面失败')
    visible.value = false
  }
  finally {
    loading.value = false
  }
}

defineExpose({
  open,
})
</script>

<template>
  <el-drawer
    v-model="visible"
    :title="`数据管理${designName ? ` - ${designName}` : ''}`"
    size="90%"
    destroy-on-close
  >
    <div v-loading="loading" class="lowcode-runtime">
      <div class="lowcode-runtime__toolbar">
        <el-button v-permission="PermissionEnum.LOWCODE_RECORD_CREATE" type="primary" @click="openRecordDialog()">
          新增数据
        </el-button>
      </div>
      <div class="lowcode-runtime__list">
        <component
          :is="listViewComp"
          v-if="listViewComp"
          ref="listViewRef"
          :config="listSchema"
          :grid-options="gridOptions"
          @cell-action="handleCellAction"
        />
      </div>
    </div>

    <el-dialog
      v-model="recordDialogVisible"
      :title="editingId ? '编辑数据' : '新增数据'"
      width="720px"
      destroy-on-close
      :close-on-click-modal="false"
    >
      <VxeFormView
        v-if="formSchema.widgetData.length > 0"
        ref="formViewRef"
        :key="editingId || 'new'"
        v-model="formData"
        :config="formSchema"
        :form-options="formOptions"
      />
      <el-empty v-else description="当前页面尚未设计表单字段" :image-size="60" />
      <template #footer>
        <el-button @click="recordDialogVisible = false">
          取消
        </el-button>
        <el-button type="primary" :loading="recordSaving" :disabled="formSchema.widgetData.length === 0" @click="submitRecord">
          保存
        </el-button>
      </template>
    </el-dialog>
  </el-drawer>
</template>

<style scoped>
.lowcode-runtime {
  display: flex;
  flex-direction: column;
  gap: 12px;
  height: 100%;
}

.lowcode-runtime__toolbar {
  display: flex;
  justify-content: flex-start;
}

.lowcode-runtime__list {
  flex: 1;
  min-height: 0;
}
</style>
