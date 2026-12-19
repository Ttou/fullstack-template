<script setup lang="ts">
/**
 * 低代码表单设计抽屉：基本信息 + 表单设计。
 */
import type { ILowcodeFormSchema, ILowcodePageApiConfig } from '~shared/types'
import { ElMessage, ElMessageBox, ElNotification } from 'element-plus'
import { computed, reactive, ref } from 'vue'
import { YesOrNoEnum } from '~shared/enums'
import { createEmptyLowcodeFormSchema, createEmptyLowcodePageApiConfig, flattenLowcodeWidgets, getLowcodeFormSchemaErrors, LOWCODE_ALLOWED_WIDGET_NAMES, validateLowcodeApiConfig } from '~shared/utils'
import { validateLowcodeWidgetConfigs } from '../form-widgets/config-validation'
import { waitForDesigner } from './designer-loader'
import LowcodeApiConfigPanel from './LowcodeApiConfigPanel.vue'
import LowcodeFormDesignerPane from './LowcodeFormDesignerPane.vue'

defineOptions({
  name: 'LowcodeFormDrawer',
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
  formKey: '',
  formName: '',
  remark: '',
  isAvailable: true,
})
const designerRef = ref<{
  getSchema: () => ILowcodeFormSchema
  setSchema: (schema?: ILowcodeFormSchema | null) => Promise<void>
}>()
const apiConfig = ref<ILowcodePageApiConfig>(createEmptyLowcodePageApiConfig())
const initialSignature = ref('')

const drawerTitle = computed(() => isEdit.value
  ? '编辑低代码表单'
  : '新建低代码表单')

function resetBasicForm() {
  Object.assign(basicForm, {
    formKey: '',
    formName: '',
    remark: '',
    isAvailable: true,
  })
}

/** 设计器挂载后才可写入 */
async function applySchema(schema?: ILowcodeFormSchema | null) {
  const target = await waitForDesigner(() => designerRef.value?.setSchema
    ? designerRef.value
    : undefined)

  if (target) {
    await target.setSchema(schema)
  }
}

function readSchema(): ILowcodeFormSchema {
  return designerRef.value?.getSchema() ?? createEmptyLowcodeFormSchema()
}

function currentSignature() {
  return JSON.stringify({
    basicForm,
    formSchema: readSchema(),
    apiConfig: apiConfig.value,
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
  if (!basicForm.formKey.trim()) {
    return '请填写表单标识'
  }

  if (!basicForm.formName.trim()) {
    return '请填写表单名称'
  }

  const schema = readSchema()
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

  return validateLowcodeApiConfig(apiConfig.value, schema)
}

async function confirm() {
  const error = validateForm()

  if (error) {
    ElMessage.warning(error)
    return
  }

  try {
    loading.value = true

    const payload = {
      formKey: basicForm.formKey.trim(),
      formName: basicForm.formName.trim(),
      formSchema: readSchema(),
      apiConfig: apiConfig.value,
      remark: basicForm.remark.trim() || undefined,
      isAvailable: basicForm.isAvailable,
    }

    if (isEdit.value) {
      await Apis.LowcodeForm.update({
        data: { ...payload, id: editId.value },
      })
    }
    else {
      await Apis.LowcodeForm.create({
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

async function loadDetail(formId: string) {
  const detail = await Apis.LowcodeForm.findDetail({
    pathParams: { id: formId },
  })

  Object.assign(basicForm, {
    formKey: detail.formKey,
    formName: detail.formName,
    remark: detail.remark ?? '',
    isAvailable: detail.isAvailable === YesOrNoEnum.YES,
  })

  const nextApiConfig = (detail as unknown as { apiConfig?: ILowcodePageApiConfig | null }).apiConfig
  apiConfig.value = nextApiConfig
    ? JSON.parse(JSON.stringify(nextApiConfig)) as ILowcodePageApiConfig
    : createEmptyLowcodePageApiConfig()
  await applySchema((detail.formSchema ?? createEmptyLowcodeFormSchema()) as unknown as ILowcodeFormSchema)
}

async function open(formId?: string) {
  visible.value = true
  activeTab.value = 'basic'
  isEdit.value = Boolean(formId)
  editId.value = formId ?? ''
  resetBasicForm()
  apiConfig.value = createEmptyLowcodePageApiConfig()
  await applySchema(null)

  try {
    loading.value = true

    if (formId) {
      await loadDetail(formId)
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
            表单标识创建后不可修改；这是全局表单，可在审批模板中下拉选择，也可在页面设计的「表单设计 → 导入已有表单」中复用为页面专属配置
          </div>
          <el-form :model="basicForm" label-width="90px">
            <el-row :gutter="16">
              <el-col :span="12">
                <el-form-item label="表单标识" required>
                  <el-input v-model="basicForm.formKey" :disabled="isEdit" placeholder="如 leave_form，创建后不可修改" />
                </el-form-item>
              </el-col>
              <el-col :span="12">
                <el-form-item label="表单名称" required>
                  <el-input v-model="basicForm.formName" placeholder="如 请假申请表" />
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
          <LowcodeFormDesignerPane ref="designerRef" :api-config="apiConfig" />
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
  min-height: 0;
}

.lowcode-hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.lowcode-pane__hint {
  margin-bottom: 12px;
}
</style>
