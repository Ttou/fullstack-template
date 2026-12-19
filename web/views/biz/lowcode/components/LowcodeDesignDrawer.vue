<script setup lang="ts">
/**
 * 低代码页面设计抽屉：基本信息 + 表单设计 + 列表设计。
 *
 * 表单与列表配置由 vxe-design 设计器产出并原样存库；列表列由表单字段同步派生，
 * 保留同名字段宽度 / 显隐，保存前再次同步一次，避免表单字段变更后列表配置过期。
 */
import type { ILowcodeDialogDefinition, ILowcodeFormSchema, ILowcodeListSchema, ILowcodePageApiConfig, ILowcodePageDialogConfig } from '~shared/types'
import type { LowcodeFormDetailResDto } from '~web/apis/globals'
import { ElMessage, ElMessageBox, ElNotification } from 'element-plus'
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { YesOrNoEnum } from '~shared/enums'
import { createEmptyLowcodeFormSchema, createEmptyLowcodeListSchema, createEmptyLowcodePageApiConfig, createEmptyLowcodePageDialogConfig, flattenLowcodeWidgets, getLowcodeFormSchemaErrors, LOWCODE_ALLOWED_WIDGET_NAMES, syncLowcodeListSchemaWithForm, validateLowcodeApiConfig } from '~shared/utils'
import { validateLowcodeWidgetConfigs } from '../form-widgets/config-validation'
import { waitForDesigner } from './designer-loader'
import LowcodeApiConfigPanel from './LowcodeApiConfigPanel.vue'
import LowcodeDialogDesignerPane from './LowcodeDialogDesignerPane.vue'
import LowcodeFormDesignerPane from './LowcodeFormDesignerPane.vue'
import LowcodeListDesignerPane from './LowcodeListDesignerPane.vue'

defineOptions({
  name: 'LowcodeDesignDrawer',
})

const emit = defineEmits<{
  success: []
}>()

const visible = ref(false)
const activeTab = ref('basic')
const loading = ref(false)
const isEdit = ref(false)
const editId = ref('')
const basicForm = reactive({
  designKey: '',
  designName: '',
  remark: '',
  isAvailable: true,
})
const loadedListSchema = ref<ILowcodeListSchema | null>(null)
const apiConfig = ref<ILowcodePageApiConfig>(createEmptyLowcodePageApiConfig())
const dialogConfig = ref<ILowcodePageDialogConfig>(createEmptyLowcodePageDialogConfig())
const selectedDialogKey = ref('')
const formPaneRef = ref<{
  getSchema: () => ILowcodeFormSchema
  setSchema: (schema?: ILowcodeFormSchema | null) => Promise<void>
}>()
const dialogPaneRef = ref<{
  getSchema: () => ILowcodeFormSchema
  setSchema: (schema?: ILowcodeFormSchema | null, formSchema?: ILowcodeFormSchema | null) => Promise<void>
  syncFormSchema: (formSchema?: ILowcodeFormSchema | null) => void
}>()
const listPaneRef = ref<{
  getSchema: () => ILowcodeListSchema
  setSchema: (schema?: ILowcodeListSchema | null, formSchema?: ILowcodeFormSchema | null) => Promise<void>
  syncFormSchema: (formSchema?: ILowcodeFormSchema | null) => Promise<void>
}>()
const initialSignature = ref('')
const reusableForms = ref<LowcodeFormDetailResDto[]>([])
const reusableFormsLoading = ref(false)
const selectedReusableFormId = ref('')

const drawerTitle = computed(() => isEdit.value
  ? '编辑低代码页面'
  : '新建低代码页面')

const selectedDialog = computed(() => dialogConfig.value.dialogs
  .find(dialog => dialog.key === selectedDialogKey.value))

const dialogOptions = computed(() => dialogConfig.value.dialogs.map(dialog => ({
  label: dialog.name || dialog.key,
  value: dialog.key,
})))

function resetBasicForm() {
  Object.assign(basicForm, {
    designKey: '',
    designName: '',
    remark: '',
    isAvailable: true,
  })
}

/** 设计器挂载后才可写入 */
async function applyFormSchema(schema?: ILowcodeFormSchema | null) {
  const target = await waitForDesigner(() => formPaneRef.value?.setSchema
    ? formPaneRef.value
    : undefined)

  if (target) {
    await target.setSchema(schema)
  }
}

async function applyDialogSchema(schema?: ILowcodeFormSchema | null, formSchema?: ILowcodeFormSchema | null) {
  const target = await waitForDesigner(() => dialogPaneRef.value?.setSchema
    ? dialogPaneRef.value
    : undefined)

  if (target) {
    await target.setSchema(schema, formSchema)
  }
}

async function applyListSchema(schema?: ILowcodeListSchema | null, formSchema?: ILowcodeFormSchema | null) {
  const target = await waitForDesigner(() => listPaneRef.value?.setSchema
    ? listPaneRef.value
    : undefined)

  if (target) {
    await target.setSchema(schema, formSchema)
  }
}

async function loadReusableForms() {
  try {
    reusableFormsLoading.value = true
    reusableForms.value = await Apis.LowcodeForm.findList()
  }
  catch {
    reusableForms.value = []
  }
  finally {
    reusableFormsLoading.value = false
  }
}

/** 合并导入表单携带的接口配置：同标识覆盖，其余追加 */
function mergeImportedApiConfig(imported?: ILowcodePageApiConfig | null) {
  if (!imported?.apis?.length) {
    return
  }

  const importedApis = JSON.parse(JSON.stringify(imported.apis)) as ILowcodePageApiConfig['apis']
  const merged = [...apiConfig.value.apis]

  for (const api of importedApis) {
    const index = merged.findIndex(item => item.key === api.key)

    if (index >= 0) {
      merged[index] = api
    }
    else {
      merged.push(api)
    }
  }

  apiConfig.value = {
    ...apiConfig.value,
    apis: merged,
  }
}

/** 从全局表单设计导入配置：导入后作为当前页面的专属配置独立维护 */
async function importReusableForm(formId: string) {
  if (!formId) {
    return
  }

  const form = reusableForms.value.find(item => item.id === formId)

  if (!form) {
    return
  }

  try {
    await ElMessageBox.confirm(
      `确定导入表单「${form.formName}」的配置吗？导入后会覆盖当前页面表单设计，并作为页面专属配置独立维护。`,
      '导入已有表单',
      {
        type: 'warning',
      },
    )
  }
  catch {
    selectedReusableFormId.value = ''
    return
  }

  const schema = (form.formSchema ?? createEmptyLowcodeFormSchema()) as unknown as ILowcodeFormSchema

  await applyFormSchema(schema)
  mergeImportedApiConfig((form as unknown as { apiConfig?: ILowcodePageApiConfig | null }).apiConfig)
  selectedReusableFormId.value = ''
  ElNotification.success({
    title: '通知',
    message: `已导入表单「${form.formName}」`,
  })
}

function readFormSchema(): ILowcodeFormSchema {
  return formPaneRef.value?.getSchema() ?? createEmptyLowcodeFormSchema()
}

function readListSchema(): ILowcodeListSchema {
  return listPaneRef.value?.getSchema() ?? loadedListSchema.value ?? createEmptyLowcodeListSchema()
}

function normalizeDialogConfig(raw: unknown): ILowcodePageDialogConfig {
  if (!raw || typeof raw !== 'object') {
    return createEmptyLowcodePageDialogConfig()
  }

  const record = raw as Record<string, unknown>

  if (Array.isArray(record.dialogs)) {
    return JSON.parse(JSON.stringify(raw)) as ILowcodePageDialogConfig
  }

  if (record.schema) {
    return {
      dialogs: [
        {
          key: 'dialog1',
          name: (typeof record.title === 'string' && record.title.trim()) || '弹窗1',
          type: record.type === 'drawer'
            ? 'drawer'
            : 'dialog',
          title: typeof record.title === 'string'
            ? record.title
            : undefined,
          width: typeof record.width === 'number'
            ? record.width
            : 720,
          schema: JSON.parse(JSON.stringify(record.schema)) as ILowcodeFormSchema,
        },
      ],
    }
  }

  return createEmptyLowcodePageDialogConfig()
}

function storeCurrentDialogSchema() {
  if (!selectedDialogKey.value || !dialogPaneRef.value) {
    return
  }

  const current = dialogConfig.value.dialogs.find(dialog => dialog.key === selectedDialogKey.value)

  if (current) {
    current.schema = dialogPaneRef.value.getSchema()
  }
}

function readDialogConfig(): ILowcodePageDialogConfig {
  const dialogs = JSON.parse(JSON.stringify(dialogConfig.value.dialogs ?? [])) as ILowcodeDialogDefinition[]

  if (selectedDialogKey.value && dialogPaneRef.value) {
    const current = dialogs.find(dialog => dialog.key === selectedDialogKey.value)

    if (current) {
      current.schema = dialogPaneRef.value.getSchema()
    }
  }

  return { dialogs }
}

function nextDialogKey() {
  const used = new Set(dialogConfig.value.dialogs.map(dialog => dialog.key))
  let index = dialogConfig.value.dialogs.length + 1

  while (used.has(`dialog${index}`)) {
    index += 1
  }

  return `dialog${index}`
}

async function addDialog() {
  storeCurrentDialogSchema()
  const key = nextDialogKey()

  dialogConfig.value.dialogs.push({
    key,
    name: `弹窗${dialogConfig.value.dialogs.length + 1}`,
    type: 'dialog',
    title: '',
    width: 720,
    schema: createEmptyLowcodeFormSchema(),
  })
  selectedDialogKey.value = key
  await nextTick()
  await applyDialogSchema(null, readFormSchema())
}

async function selectDialog(key: string) {
  if (key === selectedDialogKey.value) {
    return
  }

  storeCurrentDialogSchema()
  selectedDialogKey.value = key
  await nextTick()
  await applyDialogSchema(selectedDialog.value?.schema ?? null, readFormSchema())
}

async function removeDialog(key: string) {
  const index = dialogConfig.value.dialogs.findIndex(dialog => dialog.key === key)

  if (index < 0) {
    return
  }

  dialogConfig.value.dialogs.splice(index, 1)

  if (selectedDialogKey.value === key) {
    const fallback = dialogConfig.value.dialogs[index]
      ?? dialogConfig.value.dialogs[index - 1]
      ?? dialogConfig.value.dialogs[0]

    selectedDialogKey.value = fallback?.key ?? ''

    if (fallback) {
      await nextTick()
      await applyDialogSchema(fallback.schema, readFormSchema())
    }
  }
}

/** 切到列表设计时同步最近一次表单字段变更 */
watch(activeTab, async (tab) => {
  if (tab === 'list') {
    await nextTick()
    await listPaneRef.value?.syncFormSchema(readFormSchema())
    return
  }

  if (tab === 'dialog' && selectedDialogKey.value) {
    await nextTick()
    dialogPaneRef.value?.syncFormSchema(readFormSchema())
  }
})

function currentSignature() {
  return JSON.stringify({
    basicForm,
    formSchema: readFormSchema(),
    listSchema: readListSchema(),
    apiConfig: apiConfig.value,
    dialogConfig: readDialogConfig(),
  })
}

function markInitial() {
  initialSignature.value = currentSignature()
}

function hasUnsavedChanges() {
  return initialSignature.value !== currentSignature()
}

function handleBeforeClose(done: () => void) {
  if (!hasUnsavedChanges()) {
    done()
    return
  }

  ElMessageBox.confirm('当前修改尚未保存，确定关闭吗？', '提示', {
    type: 'warning',
    confirmButtonText: '继续编辑',
    cancelButtonText: '放弃修改',
  })
    .catch((action) => {
      if (action === 'cancel') {
        done()
      }
    })
}

async function handleCancel() {
  if (!hasUnsavedChanges()) {
    visible.value = false
    return
  }

  try {
    await ElMessageBox.confirm('当前修改尚未保存，确定关闭吗？', '提示', {
      type: 'warning',
      confirmButtonText: '继续编辑',
      cancelButtonText: '放弃修改',
    })
    visible.value = false
  }
  catch (action) {
    if (action === 'cancel') {
      visible.value = false
    }
  }
}

function validateForm(): string | null {
  if (!basicForm.designKey.trim()) {
    return '请填写页面标识'
  }

  if (!basicForm.designName.trim()) {
    return '请填写页面名称'
  }

  const schema = readFormSchema()
  const fields = flattenLowcodeWidgets(schema)

  if (fields.length === 0) {
    return '请在表单设计器中至少拖入一个带字段名的组件'
  }

  const schemaError = getLowcodeFormSchemaErrors(schema, {
    allowedWidgetNames: LOWCODE_ALLOWED_WIDGET_NAMES,
  })[0]

  if (schemaError) {
    return schemaError
  }

  const configError = validateLowcodeWidgetConfigs(schema)

  if (configError) {
    return configError
  }

  const dialogs = readDialogConfig().dialogs
  const dialogKeys = new Set<string>()

  for (const dialog of dialogs) {
    if (!dialog.key?.trim()) {
      return '弹窗标识不能为空'
    }

    if (dialogKeys.has(dialog.key)) {
      return `弹窗标识「${dialog.key}」重复`
    }

    dialogKeys.add(dialog.key)

    if (!dialog.name?.trim()) {
      return `弹窗「${dialog.key}」请填写名称`
    }

    const dialogSchema = dialog.schema

    if (dialogSchema.widgetData?.length) {
      const dialogError = getLowcodeFormSchemaErrors(dialogSchema, {
        allowedWidgetNames: LOWCODE_ALLOWED_WIDGET_NAMES,
      })[0]

      if (dialogError) {
        return `弹窗「${dialog.name}」：${dialogError}`
      }

      const dialogConfigError = validateLowcodeWidgetConfigs(dialogSchema)

      if (dialogConfigError) {
        return `弹窗「${dialog.name}」：${dialogConfigError}`
      }
    }
  }

  const apiError = validateLowcodeApiConfig(
    apiConfig.value,
    schema,
    readListSchema(),
    dialogs.map(dialog => dialog.schema),
  )

  if (apiError) {
    return apiError
  }

  return null
}

async function confirm() {
  const error = validateForm()

  if (error) {
    ElMessage.warning(error)
    return
  }

  try {
    loading.value = true

    const formSchema = readFormSchema()
    await listPaneRef.value?.syncFormSchema(formSchema)
    const listSchema = listPaneRef.value?.getSchema() ?? syncLowcodeListSchemaWithForm(loadedListSchema.value, formSchema)
    const payload = {
      designKey: basicForm.designKey.trim(),
      designName: basicForm.designName.trim(),
      formSchema,
      listSchema,
      remark: basicForm.remark.trim() || undefined,
      isAvailable: basicForm.isAvailable,
      apiConfig: apiConfig.value,
      dialogConfig: readDialogConfig(),
    }

    if (isEdit.value) {
      await Apis.LowcodeDesign.update({
        data: { ...payload, id: editId.value },
      })
    }
    else {
      await Apis.LowcodeDesign.create({
        data: payload,
      })
    }

    visible.value = false
    ElNotification.success({
      title: '通知',
      message: isEdit.value
        ? '编辑成功'
        : '新增成功',
    })
    emit('success')
  }
  catch {}
  finally {
    loading.value = false
  }
}

async function loadDetail(designId: string) {
  const detail = await Apis.LowcodeDesign.findDetail({
    pathParams: { id: designId },
  })

  Object.assign(basicForm, {
    designKey: detail.designKey,
    designName: detail.designName,
    remark: detail.remark ?? '',
    isAvailable: detail.isAvailable === YesOrNoEnum.YES,
  })

  const formSchema = (detail.formSchema ?? createEmptyLowcodeFormSchema()) as unknown as ILowcodeFormSchema
  const listSchema = (detail.listSchema ?? createEmptyLowcodeListSchema()) as unknown as ILowcodeListSchema

  loadedListSchema.value = listSchema
  const nextApiConfig = (detail as unknown as { apiConfig?: ILowcodePageApiConfig | null }).apiConfig
  apiConfig.value = nextApiConfig
    ? JSON.parse(JSON.stringify(nextApiConfig)) as ILowcodePageApiConfig
    : createEmptyLowcodePageApiConfig()
  const nextDialogConfig = (detail as unknown as { dialogConfig?: ILowcodePageDialogConfig | null }).dialogConfig
  dialogConfig.value = normalizeDialogConfig(nextDialogConfig)
  selectedDialogKey.value = dialogConfig.value.dialogs[0]?.key ?? ''
  await applyFormSchema(formSchema)
  await nextTick()

  if (selectedDialog.value) {
    await applyDialogSchema(selectedDialog.value.schema, formSchema)
  }

  await applyListSchema(listSchema, formSchema)
}

async function open(designId?: string) {
  visible.value = true
  activeTab.value = 'basic'
  isEdit.value = Boolean(designId)
  editId.value = designId ?? ''
  resetBasicForm()
  loadedListSchema.value = null
  apiConfig.value = createEmptyLowcodePageApiConfig()
  dialogConfig.value = createEmptyLowcodePageDialogConfig()
  selectedDialogKey.value = ''
  selectedReusableFormId.value = ''
  await applyFormSchema(null)
  await applyListSchema(createEmptyLowcodeListSchema(), null)
  await loadReusableForms()

  try {
    loading.value = true

    if (designId) {
      await loadDetail(designId)
    }

    markInitial()
  }
  catch {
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
    :title="drawerTitle"
    size="1200px"
    destroy-on-close
    :close-on-click-modal="false"
    :before-close="handleBeforeClose"
  >
    <div v-loading="loading" class="lowcode-drawer">
      <el-tabs v-model="activeTab" class="lowcode-tabs" type="border-card">
        <el-tab-pane label="基本信息" name="basic">
          <div class="lowcode-hint lowcode-pane__hint">
            页面标识创建后不可修改
          </div>
          <el-form :model="basicForm" label-width="90px">
            <el-row :gutter="16">
              <el-col :span="12">
                <el-form-item label="页面标识" required>
                  <el-input v-model="basicForm.designKey" :disabled="isEdit" placeholder="如 customer，创建后不可修改" />
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="页面名称" required>
                  <el-input v-model="basicForm.designName" placeholder="如 客户管理" />
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="是否启用">
                  <el-switch v-model="basicForm.isAvailable" />
                </el-form-item>
              </el-col>
              <el-col :span="24">
                <el-form-item label="备注">
                  <el-input v-model="basicForm.remark" type="textarea" :rows="2" maxlength="255" show-word-limit />
                </el-form-item>
              </el-col>
            </el-row>
          </el-form>
        </el-tab-pane>

        <el-tab-pane label="接口配置" name="api">
          <LowcodeApiConfigPanel v-model:api-config="apiConfig" />
        </el-tab-pane>

        <el-tab-pane label="表单设计" name="form">
          <div class="lowcode-hint lowcode-form-source-hint">
            页面表单配置为当前页面专属；可导入「表单设计」中的全局表单作为起点，导入后独立维护，不随全局表单更新
          </div>
          <div class="lowcode-form-import">
            <span class="lowcode-hint">导入已有表单：</span>
            <el-select
              v-model="selectedReusableFormId"
              filterable
              clearable
              :loading="reusableFormsLoading"
              placeholder="选择要导入的表单"
              style="width: 260px"
              @change="(value: string) => value && importReusableForm(value)"
            >
              <el-option
                v-for="form in reusableForms"
                :key="form.id"
                :label="`${form.formName}（${form.formKey}）`"
                :value="form.id"
              />
            </el-select>
          </div>
          <LowcodeFormDesignerPane ref="formPaneRef" :api-config="apiConfig" />
        </el-tab-pane>

        <el-tab-pane label="列表设计" name="list">
          <LowcodeListDesignerPane
            ref="listPaneRef"
            :api-config="apiConfig"
            :dialog-options="dialogOptions"
          />
        </el-tab-pane>

        <el-tab-pane label="弹窗设计" name="dialog">
          <div class="lowcode-dialog-layout">
            <div class="lowcode-dialog-list">
              <div class="lowcode-dialog-list__head">
                <span class="lowcode-dialog-list__title">弹窗列表</span>
                <el-button size="small" type="primary" plain @click="addDialog">
                  新增弹窗
                </el-button>
              </div>
              <div v-if="dialogConfig.dialogs.length === 0" class="lowcode-dialog-list__empty">
                暂无弹窗
              </div>
              <div
                v-for="dialog in dialogConfig.dialogs"
                :key="dialog.key"
                class="lowcode-dialog-list__item"
                :class="{ 'is-active': dialog.key === selectedDialogKey }"
                @click="selectDialog(dialog.key)"
              >
                <div class="lowcode-dialog-list__item-info">
                  <div class="lowcode-dialog-list__item-name">
                    {{ dialog.name || '未命名弹窗' }}
                  </div>
                  <div class="lowcode-dialog-list__item-key">
                    {{ dialog.key }}
                  </div>
                </div>
                <el-button link type="danger" size="small" @click.stop="removeDialog(dialog.key)">
                  删除
                </el-button>
              </div>
            </div>

            <div class="lowcode-dialog-editor">
              <template v-if="selectedDialog">
                <div class="lowcode-hint lowcode-pane__hint">
                  设计弹窗内容与布局，可在列表行操作或工具栏按钮中选择「打开弹窗」，字段值从行数据带入
                </div>
                <div class="lowcode-dialog-meta">
                  <span class="lowcode-dialog-meta__label">弹窗名称</span>
                  <el-input v-model="selectedDialog.name" placeholder="如 登录详情" style="width: 140px" />
                  <span class="lowcode-dialog-meta__label">容器类型</span>
                  <el-select v-model="selectedDialog.type" style="width: 100px">
                    <el-option label="弹窗" value="dialog" />
                    <el-option label="抽屉" value="drawer" />
                  </el-select>
                  <span class="lowcode-dialog-meta__label">标题</span>
                  <el-input v-model="selectedDialog.title" placeholder="默认取弹窗名称" style="width: 140px" />
                  <span class="lowcode-dialog-meta__label">宽度</span>
                  <el-input-number
                    v-model="selectedDialog.width"
                    :min="320"
                    :max="1200"
                    :step="20"
                    controls-position="right"
                  />
                  <span class="lowcode-hint">px</span>
                </div>
                <LowcodeDialogDesignerPane ref="dialogPaneRef" :api-config="apiConfig" />
              </template>
              <el-empty v-else description="请新增或选择弹窗" :image-size="60" />
            </div>
          </div>
        </el-tab-pane>
      </el-tabs>
    </div>
    <template #footer>
      <el-button @click="handleCancel">
        取消
      </el-button>
      <el-button type="primary" :loading="loading" @click="confirm">
        保存
      </el-button>
    </template>
  </el-drawer>
</template>

<style scoped>
.lowcode-drawer {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.lowcode-tabs {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}

.lowcode-tabs :deep(.el-tabs__content) {
  overflow: auto;
  display: flex;
  flex: 1;

  min-height: 0;
  padding-top: 4px;
}

.lowcode-tabs :deep(.el-tab-pane) {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}

.lowcode-hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.lowcode-pane__hint {
  margin-bottom: 12px;
}

.lowcode-form-source-hint {
  margin-bottom: 8px;
}

.lowcode-form-import {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-bottom: 12px;
}

.lowcode-dialog-layout {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  width: 100%;
  min-width: 0;
}

.lowcode-dialog-list {
  flex-shrink: 0;

  width: 200px;
  padding: 8px;

  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
}

.lowcode-dialog-list__head {
  display: flex;
  gap: 6px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.lowcode-dialog-list__title {
  font-size: 13px;
  font-weight: 600;
}

.lowcode-dialog-list__empty {
  padding: 16px 0;
  font-size: 12px;
  text-align: center;
  color: var(--el-text-color-secondary);
}

.lowcode-dialog-list__item {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  padding: 6px 8px;
  border-radius: 4px;
  cursor: pointer;
}

.lowcode-dialog-list__item:hover {
  background: var(--el-fill-color-light);
}

.lowcode-dialog-list__item.is-active {
  background: var(--el-color-primary-light-9);
}

.lowcode-dialog-list__item-info {
  min-width: 0;
}

.lowcode-dialog-list__item-name {
  overflow: hidden;
  font-size: 13px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lowcode-dialog-list__item-key {
  overflow: hidden;
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--el-text-color-secondary);
}

.lowcode-dialog-editor {
  flex: 1;
  min-width: 0;
}

.lowcode-dialog-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin-bottom: 12px;
}

.lowcode-dialog-meta__label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>
