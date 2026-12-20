<script setup lang="ts">
/**
 * 低代码表单设计区：左侧组件面板，右侧所见即所得画布；
 * 点击画布控件在控件旁弹出属性 Popover，拖拽或点击左侧控件添加到画布。
 */
import type { ILowcodeFormConfig, ILowcodeFormSchema, ILowcodeFormWidget, ILowcodePageApiConfig } from '~shared/types'
import { Icon } from '@iconify/vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { createEmptyLowcodeFormSchema, LOWCODE_WIDGET_NAMES } from '~shared/utils'
import { LowcodeWidgetConfigPanel } from '../form-widgets/LowcodeWidgetConfigPanel'
import { LOWCODE_WIDGET_DEFINITIONS } from '../form-widgets/runtime'
import LowcodeFormRenderer from './LowcodeFormRenderer.vue'
import LowcodeFormSettingPanel from './LowcodeFormSettingPanel.vue'

defineOptions({
  name: 'LowcodeFormDesignerPane',
})

const props = defineProps<{
  apiConfig?: ILowcodePageApiConfig | null
}>()

const PALETTE_ORDER = [
  LOWCODE_WIDGET_NAMES.INPUT,
  LOWCODE_WIDGET_NAMES.TEXTAREA,
  LOWCODE_WIDGET_NAMES.NUMBER,
  LOWCODE_WIDGET_NAMES.AMOUNT,
  LOWCODE_WIDGET_NAMES.SELECT,
  LOWCODE_WIDGET_NAMES.TREE_SELECT,
  LOWCODE_WIDGET_NAMES.RADIO,
  LOWCODE_WIDGET_NAMES.CHECKBOX,
  LOWCODE_WIDGET_NAMES.DATE,
  LOWCODE_WIDGET_NAMES.SWITCH,
  LOWCODE_WIDGET_NAMES.RATE,
  LOWCODE_WIDGET_NAMES.SLIDER,
  LOWCODE_WIDGET_NAMES.UPLOAD,
  LOWCODE_WIDGET_NAMES.IMAGE,
  'text',
  'title',
]

const DRAG_WIDGET_TYPE = 'application/x-lowcode-widget-name'
const DRAG_ITEM_TYPE = 'application/x-lowcode-widget-id'

const formSchema = ref<ILowcodeFormSchema>(createEmptyLowcodeFormSchema())
const formConfig = ref<ILowcodeFormConfig>({})
const previewValues = ref<Record<string, unknown>>({})
const formSettingVisible = ref(false)
const activeWidgetId = ref<number | null>(null)
const widgetAnchor = shallowRef<HTMLElement | null>(null)

const paletteItems = computed(() => PALETTE_ORDER
  .filter(name => Boolean(LOWCODE_WIDGET_DEFINITIONS[name]))
  .map(name => ({
    name,
    ...LOWCODE_WIDGET_DEFINITIONS[name]!,
  })))

const previewSchema = computed<ILowcodeFormSchema>(() => ({
  ...formSchema.value,
  formConfig: formConfig.value,
}))

const activeWidget = computed(() => formSchema.value.widgetData
  .find(widget => widget.id === activeWidgetId.value))

const widgetPopoverVisible = computed(() => Boolean(activeWidget.value && widgetAnchor.value))
const widgetParams = computed(() => ({
  widget: activeWidget.value,
}))
const apiOptions = computed(() => (props.apiConfig?.apis ?? []).map(api => ({
  label: `${api.name || api.key}（${api.key}）`,
  value: api.key,
  name: api.name || api.key,
})))

function cloneSchema<T>(schema: T): T {
  return JSON.parse(JSON.stringify(schema)) as T
}

function nextWidgetId() {
  return Math.max(0, ...formSchema.value.widgetData.map(widget => widget.id)) + 1
}

function createWidget(name: string, insertIndex = formSchema.value.widgetData.length): ILowcodeFormWidget {
  const definition = LOWCODE_WIDGET_DEFINITIONS[name]
  const id = nextWidgetId()
  const isLayout = name === 'text' || name === 'title'
  const widget: ILowcodeFormWidget = {
    id,
    field: isLayout
      ? ''
      : `${name.replace(/^Lowcode/i, '').toLowerCase()}${id}`,
    title: definition?.title ?? name,
    name,
    required: false,
    hidden: false,
    options: definition
      ? cloneSchema(definition.options())
      : {},
    model: {
      update: false,
      value: null,
    },
    children: [],
  }

  const widgets = [...formSchema.value.widgetData]
  widgets.splice(insertIndex, 0, widget)
  formSchema.value = {
    ...formSchema.value,
    widgetData: widgets,
  }

  return widget
}

async function openWidgetPopover(widget: ILowcodeFormWidget) {
  activeWidgetId.value = widget.id
  await nextTick()
  widgetAnchor.value = document.querySelector<HTMLElement>(`.lowcode-form-renderer [data-widget-id="${widget.id}"]`)
}

function closeWidgetPopover() {
  activeWidgetId.value = null
  widgetAnchor.value = null
}

async function addWidget(name: string, insertIndex?: number) {
  const widget = createWidget(name, insertIndex)
  await openWidgetPopover(widget)
}

function findWidgetIdFromEvent(event: Event): number | null {
  const target = event.target as HTMLElement | null
  const item = target?.closest<HTMLElement>('[data-widget-id]')
  const id = Number(item?.getAttribute('data-widget-id'))

  return Number.isFinite(id)
    ? id
    : null
}

function findWidgetElementFromEvent(event: Event): HTMLElement | null {
  const target = event.target as HTMLElement | null

  return target?.closest<HTMLElement>('[data-widget-id]') ?? null
}

function handlePaletteClick(name: string) {
  void addWidget(name)
}

function handlePaletteDragStart(event: DragEvent, name: string) {
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'copy'
    event.dataTransfer.setData(DRAG_WIDGET_TYPE, name)
  }
}

function handleCanvasClick(event: MouseEvent) {
  const id = findWidgetIdFromEvent(event)

  if (id === null) {
    closeWidgetPopover()
    return
  }

  const widget = formSchema.value.widgetData.find(item => item.id === id)

  if (!widget) {
    closeWidgetPopover()
    return
  }

  const element = findWidgetElementFromEvent(event)

  if (activeWidgetId.value === id && widgetAnchor.value) {
    closeWidgetPopover()
    return
  }

  activeWidgetId.value = id
  widgetAnchor.value = element
}

function handleCanvasDragStart(event: DragEvent) {
  const id = findWidgetIdFromEvent(event)

  if (id === null || !event.dataTransfer) {
    return
  }

  event.dataTransfer.effectAllowed = 'move'
  event.dataTransfer.setData(DRAG_ITEM_TYPE, String(id))
}

function handleCanvasDragOver(event: DragEvent) {
  if (!event.dataTransfer) {
    return
  }

  const types = Array.from(event.dataTransfer.types)

  if (types.includes(DRAG_WIDGET_TYPE) || types.includes(DRAG_ITEM_TYPE)) {
    event.preventDefault()
  }
}

function resolveDropIndex(targetId: number | null): number {
  if (targetId === null) {
    return formSchema.value.widgetData.length
  }

  const index = formSchema.value.widgetData.findIndex(widget => widget.id === targetId)

  return index < 0
    ? formSchema.value.widgetData.length
    : index
}

function handleCanvasDrop(event: DragEvent) {
  if (!event.dataTransfer) {
    return
  }

  event.preventDefault()
  const targetId = findWidgetIdFromEvent(event)
  const paletteName = event.dataTransfer.getData(DRAG_WIDGET_TYPE)

  if (paletteName && LOWCODE_WIDGET_DEFINITIONS[paletteName]) {
    void addWidget(paletteName, resolveDropIndex(targetId))
    return
  }

  const draggedId = Number(event.dataTransfer.getData(DRAG_ITEM_TYPE))

  if (!Number.isFinite(draggedId)) {
    return
  }

  const widgets = [...formSchema.value.widgetData]
  const fromIndex = widgets.findIndex(widget => widget.id === draggedId)

  if (fromIndex < 0) {
    return
  }

  const [moved] = widgets.splice(fromIndex, 1)

  if (!moved) {
    return
  }

  let insertIndex = targetId === null
    ? widgets.length
    : widgets.findIndex(widget => widget.id === targetId)

  if (insertIndex < 0) {
    insertIndex = widgets.length
  }

  widgets.splice(insertIndex, 0, moved)
  formSchema.value = {
    ...formSchema.value,
    widgetData: widgets,
  }
}

async function copyActiveWidget() {
  const widget = activeWidget.value

  if (!widget) {
    return
  }

  const index = formSchema.value.widgetData.findIndex(item => item.id === widget.id)
  const copy = cloneSchema(widget)
  copy.id = nextWidgetId()
  copy.field = widget.field
    ? `${widget.field}_copy`
    : ''
  copy.title = `${widget.title || widget.name} 副本`

  const widgets = [...formSchema.value.widgetData]
  widgets.splice(index + 1, 0, copy)
  formSchema.value = {
    ...formSchema.value,
    widgetData: widgets,
  }
  await openWidgetPopover(copy)
}

function removeActiveWidget() {
  const id = activeWidgetId.value

  if (id === null) {
    return
  }

  formSchema.value = {
    ...formSchema.value,
    widgetData: formSchema.value.widgetData.filter(widget => widget.id !== id),
  }
  closeWidgetPopover()
}

function handleDocumentPointerDown(event: PointerEvent) {
  const target = event.target as Element | null

  if (formSettingVisible.value
    && !target?.closest('.lowcode-form-props-popover')
    && !target?.closest('.lowcode-form-props-trigger')
    && !target?.closest('.el-popper')) {
    formSettingVisible.value = false
  }

  if (!widgetPopoverVisible.value) {
    return
  }

  if (target?.closest('.lowcode-widget-popover')
    || target?.closest('.el-popper')
    || target?.closest('[data-widget-id]')) {
    return
  }

  closeWidgetPopover()
}

function handleFormSettingClick() {
  formSettingVisible.value = !formSettingVisible.value
}

onMounted(() => {
  document.addEventListener('pointerdown', handleDocumentPointerDown)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', handleDocumentPointerDown)
})

function getSchema(): ILowcodeFormSchema {
  return cloneSchema({
    ...formSchema.value,
    formConfig: cloneSchema(formConfig.value),
  })
}

/** 写入配置；传空时清空设计器 */
async function setSchema(schema?: ILowcodeFormSchema | null) {
  closeWidgetPopover()
  formSettingVisible.value = false

  if (!schema || !schema.widgetData?.length) {
    formSchema.value = createEmptyLowcodeFormSchema()
    formConfig.value = {}
    return
  }

  const next = cloneSchema(schema)
  formSchema.value = {
    ...next,
    widgetData: next.widgetData ?? [],
  }
  formConfig.value = cloneSchema(next.formConfig ?? {})
}

defineExpose({
  getSchema,
  setSchema,
})
</script>

<template>
  <div class="lowcode-form-topbar">
    <div class="lowcode-hint">
      从左侧点击或拖入控件到画布，点击画布中的控件编辑控件属性；点击右侧「表单属性」配置表单布局与标题样式；字段名（field）即数据键，审批流程条件与列表查询都按字段引用
    </div>
    <el-popover
      :visible="formSettingVisible"
      placement="bottom-end"
      :width="360"
      :persistent="false"
    >
      <template #reference>
        <el-button
          class="lowcode-form-props-trigger"
          size="small"
          @click.stop="handleFormSettingClick"
        >
          <template #icon>
            <Icon icon="ep:setting" />
          </template>
          表单属性
        </el-button>
      </template>
      <div class="lowcode-form-props-popover">
        <LowcodeFormSettingPanel v-model:form-config="formConfig" />
      </div>
    </el-popover>
  </div>

  <div class="lowcode-form-workspace">
    <div class="lowcode-form-palette">
      <div class="lowcode-form-palette__title">
        基础控件
      </div>
      <div class="lowcode-form-palette__grid">
        <div
          v-for="item in paletteItems"
          :key="item.name"
          class="palette-item"
          draggable="true"
          @click="handlePaletteClick(item.name)"
          @dragstart="handlePaletteDragStart($event, item.name)"
        >
          <Icon :icon="item.icon" />
          <span>{{ item.title }}</span>
        </div>
      </div>
    </div>

    <div
      class="lowcode-form-canvas"
      @click="handleCanvasClick"
      @dragstart="handleCanvasDragStart"
      @dragover="handleCanvasDragOver"
      @drop="handleCanvasDrop"
    >
      <LowcodeFormRenderer
        v-if="formSchema.widgetData.length > 0"
        v-model="previewValues"
        :config="previewSchema"
        design-mode
        :selected-widget-id="activeWidgetId"
      />
      <el-empty v-else description="从左侧点击或拖入控件到画布" :image-size="60" />
    </div>

    <el-popover
      :visible="widgetPopoverVisible"
      :virtual-ref="widgetAnchor"
      virtual-triggering
      placement="right-start"
      :width="380"
      :persistent="false"
    >
      <div v-if="activeWidget" class="lowcode-widget-popover">
        <div class="lowcode-widget-popover__head">
          <span class="lowcode-widget-popover__title">
            {{ activeWidget.title || activeWidget.field || activeWidget.name }}
          </span>
          <div class="lowcode-widget-popover__actions">
            <el-button link type="primary" size="small" @click="copyActiveWidget">
              复制
            </el-button>
            <el-button link type="danger" size="small" @click="removeActiveWidget">
              删除
            </el-button>
          </div>
        </div>
        <LowcodeWidgetConfigPanel
          :render-opts="{}"
          :render-params="widgetParams"
          :api-options="apiOptions"
        />
      </div>
    </el-popover>
  </div>
</template>

<style scoped>
.lowcode-hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.lowcode-form-topbar {
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.lowcode-form-workspace {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  width: 100%;
  min-width: 0;
}

.lowcode-form-palette {
  flex-shrink: 0;

  width: 220px;
  height: 600px;
  padding: 10px 12px;

  overflow: auto;

  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-light);
  border-radius: 4px;
}

.lowcode-form-palette__title {
  margin-bottom: 8px;
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.lowcode-form-palette__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.palette-item {
  display: flex;
  gap: 6px;
  align-items: center;
  padding: 6px 8px;
  font-size: 12px;
  color: var(--el-text-color-regular);
  cursor: grab;
  background: var(--el-fill-color-light);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
  transition: border-color 0.15s, color 0.15s;
}

.palette-item:hover {
  color: var(--el-color-primary);
  border-color: var(--el-color-primary-light-5);
}

.lowcode-form-canvas {
  box-sizing: border-box;
  flex: 1;
  min-width: 0;
  min-height: 600px;
  padding: 16px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-light);
  border-radius: 4px;
}

.lowcode-form-props-popover {
  padding-top: 2px;
}

.lowcode-widget-popover {
  max-height: 520px;
  overflow: auto;
}

.lowcode-widget-popover__head {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.lowcode-widget-popover__title {
  overflow: hidden;
  font-size: 13px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--el-text-color-primary);
}

.lowcode-widget-popover__actions {
  display: flex;
  flex-shrink: 0;
  gap: 4px;
  align-items: center;
}

.lowcode-widget-popover :deep(.lowcode-widget-config-form) {
  padding: 0;
}

.lowcode-widget-popover :deep(.vxe-form) {
  --vxe-ui-form-current-font-size: 12px;
  --vxe-ui-form-current-padding: 0px;
  --vxe-ui-form-current-item-min-height: 32px;
}

.lowcode-widget-popover :deep(.vxe-form--item) {
  padding-bottom: 8px;
}

.lowcode-widget-popover :deep(.vxe-form--item:last-child) {
  padding-bottom: 0;
}

.lowcode-widget-popover :deep(.vxe-form--item.is--padding > .vxe-form--item-title) {
  padding: 0 10px 0 0;
}

.lowcode-widget-popover :deep(.vxe-form--item.is--padding > .vxe-form--item-content) {
  padding: 0;
}

.lowcode-widget-popover :deep(.vxe-form--item-title) {
  font-weight: normal;
  color: var(--el-text-color-secondary);
}
</style>
