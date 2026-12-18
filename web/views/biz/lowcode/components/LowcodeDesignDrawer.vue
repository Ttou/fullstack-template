<script setup lang="ts">
/**
 * 低代码页面设计抽屉：基本信息 + 表单设计 + 列表设计。
 *
 * 表单与列表配置由 vxe-design 设计器产出并原样存库；列表列由表单字段同步派生，
 * 保留同名字段宽度 / 显隐，保存前再次同步一次，避免表单字段变更后列表配置过期。
 */
import type { ILowcodeFormSchema, ILowcodeListSchema } from '~shared/types'
import { ElMessage, ElMessageBox, ElNotification } from 'element-plus'
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { YesOrNoEnum } from '~shared/enums'
import { createEmptyLowcodeFormSchema, createEmptyLowcodeListSchema, flattenLowcodeWidgets, syncLowcodeListSchemaWithForm } from '~shared/utils'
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
const formPaneRef = ref<{
  getSchema: () => ILowcodeFormSchema
  setSchema: (schema?: ILowcodeFormSchema | null) => Promise<void>
}>()
const listPaneRef = ref<{
  getSchema: () => ILowcodeListSchema
  setSchema: (schema?: ILowcodeListSchema | null, formSchema?: ILowcodeFormSchema | null) => Promise<void>
  syncFormSchema: (formSchema?: ILowcodeFormSchema | null) => Promise<void>
}>()
const initialSignature = ref('')

const drawerTitle = computed(() => isEdit.value
  ? '编辑低代码页面'
  : '新建低代码页面')

function resetBasicForm() {
  Object.assign(basicForm, {
    designKey: '',
    designName: '',
    remark: '',
    isAvailable: true,
  })
}

/** 设计器挂载后才可写入，轮询等待就绪，最多 10 秒 */
async function applyFormSchema(schema?: ILowcodeFormSchema | null) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    await nextTick()

    if (formPaneRef.value?.setSchema) {
      await formPaneRef.value.setSchema(schema)
      return
    }

    await new Promise(resolve => setTimeout(resolve, 100))
  }
}

async function applyListSchema(schema?: ILowcodeListSchema | null, formSchema?: ILowcodeFormSchema | null) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    await nextTick()

    if (listPaneRef.value?.setSchema) {
      await listPaneRef.value.setSchema(schema, formSchema)
      return
    }

    await new Promise(resolve => setTimeout(resolve, 100))
  }
}

function readFormSchema(): ILowcodeFormSchema {
  return formPaneRef.value?.getSchema() ?? createEmptyLowcodeFormSchema()
}

function readListSchema(): ILowcodeListSchema {
  return listPaneRef.value?.getSchema() ?? loadedListSchema.value ?? createEmptyLowcodeListSchema()
}

/** 切到列表设计时同步最近一次表单字段变更 */
watch(activeTab, async (tab) => {
  if (tab !== 'list') {
    return
  }

  await nextTick()
  await listPaneRef.value?.syncFormSchema(readFormSchema())
})

function currentSignature() {
  return JSON.stringify({
    basicForm,
    formSchema: readFormSchema(),
    listSchema: readListSchema(),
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

  const fields = flattenLowcodeWidgets(readFormSchema())

  if (fields.length === 0) {
    return '请在表单设计器中至少拖入一个带字段名的组件'
  }

  const duplicated = fields.find((field, index) => fields.findIndex(item => item.field === field.field) !== index)

  if (duplicated) {
    return `表单字段「${duplicated.field}」重复，请修改字段名`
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
  await applyFormSchema(formSchema)
  await applyListSchema(listSchema, formSchema)
}

async function open(designId?: string) {
  visible.value = true
  activeTab.value = 'basic'
  isEdit.value = Boolean(designId)
  editId.value = designId ?? ''
  resetBasicForm()
  loadedListSchema.value = null
  await applyFormSchema(null)
  await applyListSchema(createEmptyLowcodeListSchema(), null)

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

        <el-tab-pane label="表单设计" name="form">
          <LowcodeFormDesignerPane ref="formPaneRef" />
        </el-tab-pane>

        <el-tab-pane label="列表设计" name="list">
          <LowcodeListDesignerPane ref="listPaneRef" />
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
