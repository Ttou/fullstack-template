<script setup lang="ts">
/**
 * 低代码弹窗设计区：左侧字段列表（来源为表单字段）配置弹窗显示字段与字段属性，
 * 右侧实时预览弹窗内容。
 */
import type { ILowcodeFormSchema, ILowcodePageApiConfig } from '~shared/types'
import { Icon } from '@iconify/vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import VxeFormView from 'vxe-design/es/form-view'
import { createEmptyLowcodeFormSchema, createLowcodeFormViewOptions, flattenLowcodeWidgets, resolveLowcodeFormSchemaSpans } from '~shared/utils'
import { LowcodeWidgetConfigPanel } from '../form-widgets/LowcodeWidgetConfigPanel'
import LowcodeFormSettingPanel from './LowcodeFormSettingPanel.vue'

defineOptions({
  name: 'LowcodeDialogDesignerPane',
})

const props = defineProps<{
  apiConfig?: ILowcodePageApiConfig | null
}>()

const formSchema = ref<ILowcodeFormSchema | null>(null)
const dialogSchema = ref<ILowcodeFormSchema>(createEmptyLowcodeFormSchema())
const fieldOrder = ref<string[]>([])
const editingField = ref('')
const formSettingVisible = ref(false)
const draggingField = ref('')
const dragOverField = ref('')
const previewFormData = ref<Record<string, unknown>>({})
const previewKey = ref(0)
let suppressFieldClick = false

const apiOptions = computed(() => (props.apiConfig?.apis ?? []).map(api => ({
  label: `${api.name || api.key}（${api.key}）`,
  value: api.key,
  name: api.name || api.key,
})))

const formWidgets = computed(() => flattenLowcodeWidgets(formSchema.value)
  .filter(widget => Boolean(widget.field)))

const formWidgetMap = computed(() => new Map(formWidgets.value.map(widget => [widget.field, widget])))

const dialogWidgetMap = computed(() => new Map((dialogSchema.value.widgetData ?? [])
  .filter(widget => Boolean(widget.field))
  .map(widget => [widget.field, widget])))

const fieldRows = computed(() => {
  const orderMap = new Map(fieldOrder.value.map((field, index) => [field, index]))

  return [...formWidgets.value].sort((a, b) => {
    const left = orderMap.get(a.field) ?? Number.MAX_SAFE_INTEGER
    const right = orderMap.get(b.field) ?? Number.MAX_SAFE_INTEGER
    return left - right
  })
})

const selectedWidget = computed(() => editingField.value
  ? dialogWidgetMap.value.get(editingField.value)
  : undefined)

const selectedWidgetParams = computed(() => ({
  widget: selectedWidget.value,
}))

const previewSchema = computed(() => resolveLowcodeFormSchemaSpans(dialogSchema.value))
const previewFormOptions = computed(() => createLowcodeFormViewOptions(previewSchema.value.formConfig))

const dialogFormConfig = computed({
  get: () => dialogSchema.value.formConfig ?? {},
  set: (value) => {
    dialogSchema.value = {
      ...dialogSchema.value,
      formConfig: value,
    }
  },
})

function toggleFormSetting() {
  formSettingVisible.value = !formSettingVisible.value
}

watch(dialogSchema, () => {
  previewFormData.value = {}
  previewKey.value += 1
}, { deep: true })

function cloneSchema<T>(schema: T): T {
  return JSON.parse(JSON.stringify(schema)) as T
}

function ensureFieldOrder() {
  const formFields = formWidgets.value.map(widget => widget.field)
  const dialogFields = (dialogSchema.value.widgetData ?? [])
    .map(widget => widget.field)
    .filter(field => Boolean(field) && formFields.includes(field))
  const nextOrder = [
    ...dialogFields,
    ...formFields.filter(field => !dialogFields.includes(field)),
  ]

  fieldOrder.value = [
    ...new Set(nextOrder),
  ]
}

function reorderDialogWidgets() {
  const orderMap = new Map(fieldOrder.value.map((field, index) => [field, index]))
  const widgets = [
    ...(dialogSchema.value.widgetData ?? []),
  ]

  widgets.sort((a, b) => {
    const left = orderMap.get(a.field) ?? Number.MAX_SAFE_INTEGER
    const right = orderMap.get(b.field) ?? Number.MAX_SAFE_INTEGER
    return left - right
  })
  dialogSchema.value = {
    ...dialogSchema.value,
    widgetData: widgets,
  }
}

function isFieldSelected(field: string) {
  return dialogWidgetMap.value.has(field)
}

function getFieldTitle(field: string) {
  const dialogWidget = dialogWidgetMap.value.get(field)
  const formWidget = formWidgetMap.value.get(field)

  return dialogWidget?.title || formWidget?.title || field
}

function nextWidgetId() {
  return Math.max(0, ...(dialogSchema.value.widgetData ?? []).map(widget => widget.id), ...formWidgets.value.map(widget => widget.id)) + 1
}

function toggleField(field: string, checked: boolean) {
  if (checked) {
    if (isFieldSelected(field)) {
      return
    }

    const formWidget = formWidgetMap.value.get(field)

    if (!formWidget) {
      return
    }

    const widget = {
      ...cloneSchema(formWidget),
      id: nextWidgetId(),
    }

    dialogSchema.value = {
      ...dialogSchema.value,
      widgetData: [
        ...(dialogSchema.value.widgetData ?? []),
        widget,
      ],
    }
    ensureFieldOrder()
    reorderDialogWidgets()
  }
  else {
    dialogSchema.value = {
      ...dialogSchema.value,
      widgetData: (dialogSchema.value.widgetData ?? []).filter(widget => widget.field !== field),
    }

    if (editingField.value === field) {
      editingField.value = ''
    }
  }
}

function toggleFieldPopover(field: string) {
  if (suppressFieldClick) {
    return
  }

  if (!isFieldSelected(field)) {
    toggleField(field, true)
    editingField.value = field
    return
  }

  editingField.value = editingField.value === field
    ? ''
    : field
}

function handleDocumentPointerDown(event: PointerEvent) {
  const target = event.target as HTMLElement | null

  if (formSettingVisible.value
    && !target?.closest('.lowcode-dialog-props-popover')
    && !target?.closest('.lowcode-dialog-props-trigger')
    && !target?.closest('.el-popper')) {
    formSettingVisible.value = false
  }

  if (editingField.value
    && !target?.closest('.field-row')
    && !target?.closest('.field-popover')
    && !target?.closest('.el-popper')) {
    editingField.value = ''
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', handleDocumentPointerDown)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', handleDocumentPointerDown)
})

function handleFieldDragStart(event: DragEvent, field: string) {
  editingField.value = ''
  suppressFieldClick = true
  draggingField.value = field

  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', field)
  }
}

function handleFieldDragOver(event: DragEvent, field: string) {
  if (!draggingField.value || draggingField.value === field) {
    return
  }

  event.preventDefault()

  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = 'move'
  }

  dragOverField.value = field
}

function handleFieldDrop(field: string) {
  const fromField = draggingField.value
  draggingField.value = ''
  dragOverField.value = ''

  if (!fromField || fromField === field) {
    return
  }

  const next = [...fieldOrder.value]
  const fromIndex = next.indexOf(fromField)
  const toIndex = next.indexOf(field)

  if (fromIndex < 0 || toIndex < 0) {
    return
  }

  const [moved] = next.splice(fromIndex, 1)

  if (moved) {
    next.splice(toIndex, 0, moved)
  }

  fieldOrder.value = next
  reorderDialogWidgets()
}

function handleFieldDragEnd() {
  draggingField.value = ''
  dragOverField.value = ''
  setTimeout(() => {
    suppressFieldClick = false
  }, 0)
}

function getSchema(): ILowcodeFormSchema {
  return cloneSchema(dialogSchema.value)
}

/** 写入弹窗配置；传空时清空弹窗字段 */
async function setSchema(schema?: ILowcodeFormSchema | null, nextFormSchema?: ILowcodeFormSchema | null) {
  if (nextFormSchema !== undefined) {
    formSchema.value = nextFormSchema
      ? cloneSchema(nextFormSchema)
      : null
  }

  editingField.value = ''

  if (!schema?.widgetData?.length) {
    dialogSchema.value = createEmptyLowcodeFormSchema()
    ensureFieldOrder()
    return
  }

  const next = cloneSchema(schema)

  next.widgetData = next.widgetData.filter(widget => Boolean(widget.field))
  dialogSchema.value = next
  ensureFieldOrder()
  reorderDialogWidgets()
}

/** 表单字段变更后同步字段列表，并清理已不存在字段的弹窗控件 */
function syncFormSchema(nextFormSchema?: ILowcodeFormSchema | null) {
  formSchema.value = nextFormSchema
    ? cloneSchema(nextFormSchema)
    : null

  const formFields = new Set(formWidgets.value.map(widget => widget.field))
  const widgets = (dialogSchema.value.widgetData ?? []).filter(widget => formFields.has(widget.field))

  if (widgets.length !== (dialogSchema.value.widgetData ?? []).length) {
    dialogSchema.value = {
      ...dialogSchema.value,
      widgetData: widgets,
    }
  }

  ensureFieldOrder()
  reorderDialogWidgets()

  if (editingField.value && !formFields.has(editingField.value)) {
    editingField.value = ''
  }
}

watch(() => formWidgets.value.length, async () => {
  await nextTick()
  ensureFieldOrder()
})

defineExpose({
  getSchema,
  setSchema,
  syncFormSchema,
})
</script>

<template>
  <div class="lowcode-dialog-workspace">
    <div class="lowcode-dialog-panel">
      <div class="lowcode-dialog-panel__head">
        <span class="setting-section__title">字段列表</span>
        <span class="setting-hint">拖拽排序，点击字段配置属性</span>
      </div>
      <div class="field-list">
        <div v-if="fieldRows.length === 0" class="setting-empty">
          表单暂无字段
        </div>
        <el-popover
          v-for="row in fieldRows"
          :key="row.field"
          :visible="editingField === row.field"
          placement="right-start"
          :width="380"
          :persistent="false"
        >
          <template #reference>
            <div
              class="field-row"
              :class="{
                'is-selected': row.field === editingField,
                'is-dragging': row.field === draggingField,
                'is-drag-over': row.field === dragOverField,
              }"
              draggable="true"
              @click.stop="toggleFieldPopover(row.field)"
              @dragstart="handleFieldDragStart($event, row.field)"
              @dragover="handleFieldDragOver($event, row.field)"
              @drop.prevent="handleFieldDrop(row.field)"
              @dragend="handleFieldDragEnd"
            >
              <Icon icon="ep:rank" class="field-row__drag" />
              <el-checkbox
                :model-value="isFieldSelected(row.field)"
                @click.stop
                @change="(value: string | number | boolean) => toggleField(row.field, Boolean(value))"
              />
              <span class="field-row__title">{{ getFieldTitle(row.field) }}</span>
              <span class="field-row__field">{{ row.field }}</span>
              <span v-if="isFieldSelected(row.field)" class="field-row__tag">弹窗</span>
            </div>
          </template>
          <div v-if="selectedWidget" class="field-popover">
            <div class="field-popover__head">
              <span class="field-popover__title">{{ selectedWidget.title || selectedWidget.field }}</span>
              <span class="setting-hint">{{ selectedWidget.name }}</span>
            </div>
            <LowcodeWidgetConfigPanel
              :render-opts="{}"
              :render-params="selectedWidgetParams"
              :api-options="apiOptions"
            />
          </div>
        </el-popover>
      </div>
    </div>

    <div class="lowcode-dialog-workspace__preview">
      <div class="lowcode-dialog-preview__head">
        <span class="lowcode-dialog-preview__title">弹窗预览</span>
        <el-popover
          :visible="formSettingVisible"
          placement="bottom-end"
          :width="360"
          :persistent="false"
        >
          <template #reference>
            <el-button
              class="lowcode-dialog-props-trigger"
              size="small"
              @click.stop="toggleFormSetting"
            >
              <template #icon>
                <Icon icon="ep:setting" />
              </template>
              表单属性
            </el-button>
          </template>
          <div class="lowcode-dialog-props-popover">
            <LowcodeFormSettingPanel v-model:form-config="dialogFormConfig" />
          </div>
        </el-popover>
      </div>
      <div class="lowcode-dialog-preview__card">
        <VxeFormView
          v-if="previewSchema.widgetData.length > 0"
          :key="previewKey"
          v-model="previewFormData"
          :config="previewSchema"
          :form-options="previewFormOptions"
          :disabled="previewSchema.formConfig?.disabled === true"
        />
        <el-empty v-else description="请勾选左侧字段加入弹窗" :image-size="60" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.setting-section__title {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.setting-hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.setting-empty {
  padding: 14px 0;
  font-size: 12px;
  text-align: center;
  color: var(--el-text-color-placeholder);
}

.lowcode-dialog-workspace {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  width: 100%;
  min-width: 0;
}

.lowcode-dialog-panel {
  flex-shrink: 0;

  width: 340px;
  height: 600px;
  padding: 10px 12px;

  overflow: auto;

  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-light);
  border-radius: 4px;
}

.lowcode-dialog-panel__head {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.lowcode-dialog-workspace__preview {
  flex: 1;
  min-width: 0;
}

.lowcode-dialog-preview__head {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.lowcode-dialog-preview__title {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.lowcode-dialog-props-popover {
  padding-top: 2px;
}

.lowcode-dialog-preview__card {
  min-height: 600px;
  padding: 16px;

  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-light);
  border-radius: 4px;
}

.field-list {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
}

.field-row {
  position: relative;
  display: flex;
  gap: 6px;
  align-items: center;

  padding: 6px 8px;

  cursor: pointer;
  border-bottom: 1px solid var(--el-border-color-extra-light);
  transition: background-color 0.15s;
}

.field-row:last-child {
  border-bottom: none;
}

.field-row:hover {
  background: var(--el-fill-color-light);
}

.field-row.is-selected {
  background: var(--el-color-primary-light-9);
}

.field-row.is-dragging {
  opacity: 0.4;
}

.field-row.is-drag-over::before {
  content: '';

  position: absolute;
  top: 0;
  right: 0;
  left: 0;

  height: 2px;
  background: var(--el-color-primary);
}

.field-row__drag {
  flex-shrink: 0;
  color: var(--el-text-color-placeholder);
  cursor: grab;
}

.field-row__title {
  overflow: hidden;
  flex: 0 1 auto;
  font-size: 13px;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--el-text-color-primary);
}

.field-row__field {
  overflow: hidden;

  flex: 1 1 0;

  min-width: 0;
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--el-text-color-secondary);
}

.field-row__tag {
  flex-shrink: 0;
  padding: 0 6px;
  font-size: 11px;
  line-height: 18px;
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
  border-radius: 8px;
}

.field-popover__head {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}

.field-popover__title {
  overflow: hidden;
  font-size: 13px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--el-text-color-primary);
}

.field-popover :deep(.vxe-form-design--widget-render-form-wrapper) {
  padding: 0;
}

.field-popover :deep(.vxe-form) {
  --vxe-ui-form-current-font-size: 12px;
  --vxe-ui-form-current-padding: 0px;
  --vxe-ui-form-current-item-min-height: 32px;
}

.field-popover :deep(.vxe-form--item) {
  padding-bottom: 8px;
}

.field-popover :deep(.vxe-form--item:last-child) {
  padding-bottom: 0;
}

.field-popover :deep(.vxe-form--item.is--padding > .vxe-form--item-title) {
  padding: 0 10px 0 0;
}

.field-popover :deep(.vxe-form--item.is--padding > .vxe-form--item-content) {
  padding: 0;
}

.field-popover :deep(.vxe-form--item-title) {
  font-weight: normal;
  color: var(--el-text-color-secondary);
}
</style>
