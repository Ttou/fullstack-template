<script setup lang="ts">
/**
 * 低代码表单设计区：左侧表单属性面板，右侧 vxe-design 表单设计器；
 * 点击画布控件时在控件旁弹出控件属性 Popover。
 */
import type { ILowcodeFormConfig, ILowcodeFormSchema, ILowcodeFormWidget, ILowcodePageApiConfig } from '~shared/types'
import { Icon } from '@iconify/vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { createEmptyLowcodeFormSchema, LOWCODE_WIDGET_NAMES } from '~shared/utils'
import { loadLowcodeFormDesigner, LOWCODE_DESIGNER_WIDGETS } from '../form-widgets'
import { LowcodeWidgetConfigPanel } from '../form-widgets/LowcodeWidgetConfigPanel'
import { useDesignerLoader, waitForDesigner } from './designer-loader'
import LowcodeFormSettingPanel from './LowcodeFormSettingPanel.vue'

interface IDesignerInstance {
  getConfig: () => ILowcodeFormSchema
  reloadConfig: (config: Partial<ILowcodeFormSchema>) => Promise<unknown>
}

interface IWidgetEventParams {
  widget?: ILowcodeFormWidget
  newWidget?: ILowcodeFormWidget
  $event?: Event
}

const props = defineProps<{
  apiConfig?: ILowcodePageApiConfig | null
}>()

const CONFIGURABLE_WIDGET_NAMES = new Set<string>(Object.values(LOWCODE_WIDGET_NAMES))

const designerRef = ref<IDesignerInstance>()
const { designerComp } = useDesignerLoader(loadLowcodeFormDesigner)
const formConfig = ref<ILowcodeFormConfig>({})
const formSettingVisible = ref(false)
const activeWidget = ref<ILowcodeFormWidget | null>(null)
const widgetAnchor = shallowRef<HTMLElement | null>(null)

const widgetPopoverVisible = computed(() => Boolean(activeWidget.value && widgetAnchor.value))
const isConfigurableWidget = computed(() => Boolean(activeWidget.value && CONFIGURABLE_WIDGET_NAMES.has(activeWidget.value.name)))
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

function findWidgetAnchor(widget?: ILowcodeFormWidget | null, event?: Event): HTMLElement | null {
  if (!widget) {
    return null
  }

  const target = event?.target as Element | null
  const fromEvent = target?.closest<HTMLElement>('[data-widget-id]')

  if (fromEvent && fromEvent.getAttribute('data-widget-id') === String(widget.id)) {
    return fromEvent
  }

  return document.querySelector<HTMLElement>(`.vxe-form-design--preview [data-widget-id="${widget.id}"]`)
}

function openWidgetPopover(widget: ILowcodeFormWidget, event?: Event) {
  activeWidget.value = widget
  widgetAnchor.value = findWidgetAnchor(widget, event)
}

function closeWidgetPopover() {
  activeWidget.value = null
  widgetAnchor.value = null
}

function handleWidgetClick(params: IWidgetEventParams) {
  if (params?.widget) {
    openWidgetPopover(params.widget, params.$event)
  }
}

function handleWidgetAdd(params: IWidgetEventParams) {
  const widget = params?.newWidget

  if (!widget) {
    return
  }

  void nextTick(() => {
    openWidgetPopover(widget)
  })
}

function handleCopyWidget(params: IWidgetEventParams) {
  const widget = params?.widget

  if (!widget) {
    return
  }

  void nextTick(() => {
    openWidgetPopover(widget)
  })
}

function handleWidgetDrag(params: IWidgetEventParams) {
  if (params?.widget && activeWidget.value?.id === params.widget.id) {
    widgetAnchor.value = findWidgetAnchor(params.widget)
  }
}

function handleWidgetRemove() {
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
    || target?.closest('.vxe-form-design--preview-item')) {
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
  const config = designerRef.value?.getConfig() ?? createEmptyLowcodeFormSchema()

  return cloneSchema({
    ...config,
    formConfig: cloneSchema(formConfig.value),
  })
}

/** 写入配置；传空时清空设计器 */
async function setSchema(schema?: ILowcodeFormSchema | null) {
  const editor = await waitForDesigner(() => designerComp.value
    ? designerRef.value
    : undefined)

  if (!editor) {
    return
  }

  closeWidgetPopover()
  formSettingVisible.value = false

  if (!schema || !schema.widgetData?.length) {
    await editor.reloadConfig({ widgetData: [] })
    formConfig.value = {}
    return
  }

  const next = cloneSchema(schema)
  await editor.reloadConfig(next)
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
      从控件栏拖入组件，点击画布中的控件编辑控件属性；点击右侧「表单属性」配置表单布局与标题样式；字段名（field）即数据键，审批流程条件与列表查询都按字段引用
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
    <div class="lowcode-form-workspace__canvas">
      <component
        :is="designerComp"
        v-if="designerComp"
        ref="designerRef"
        height="600px"
        :widgets="LOWCODE_DESIGNER_WIDGETS"
        :show-header="false"
        :show-pc="false"
        :show-mobile="false"
        :show-style-setting="false"
        @widget-click="handleWidgetClick"
        @widget-add="handleWidgetAdd"
        @copy-widget="handleCopyWidget"
        @remove-widget="handleWidgetRemove"
        @drag-widget="handleWidgetDrag"
      />
      <div v-else class="lowcode-hint">
        设计器加载中…
      </div>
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
          <span class="lowcode-widget-popover__title">{{ activeWidget.title || activeWidget.field || activeWidget.name }}</span>
          <span class="lowcode-hint">{{ activeWidget.name }}</span>
        </div>
        <LowcodeWidgetConfigPanel
          v-if="isConfigurableWidget"
          :render-opts="{}"
          :render-params="widgetParams"
          :api-options="apiOptions"
        />
        <el-empty v-else description="布局控件请在画布中直接调整" :image-size="60" />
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
}

.lowcode-form-workspace__canvas {
  flex: 1;
  min-width: 0;
}

.lowcode-form-workspace__canvas :deep(.vxe-form-design--setting) {
  display: none;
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

.lowcode-widget-popover :deep(.vxe-form-design--widget-render-form-wrapper) {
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
