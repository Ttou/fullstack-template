<script setup lang="ts">
/**
 * 低代码表单设计区：左侧统一设置面板（控件属性 / 表单属性），右侧 vxe-design 表单设计器。
 */
import type { ILowcodeFormConfig, ILowcodeFormSchema, ILowcodeFormWidget } from '~shared/types'
import { ref } from 'vue'
import { createEmptyLowcodeFormSchema, LOWCODE_WIDGET_NAMES } from '~shared/utils'
import { loadLowcodeFormDesigner, LOWCODE_DESIGNER_WIDGETS } from '../form-widgets'
import { useDesignerLoader, waitForDesigner } from './designer-loader'
import LowcodeFormSettingPanel from './LowcodeFormSettingPanel.vue'

interface IDesignerInstance {
  getConfig: () => ILowcodeFormSchema
  reloadConfig: (config: Partial<ILowcodeFormSchema>) => Promise<unknown>
  getWidgetById?: (id: number | string) => ILowcodeFormWidget | null
}

const CONFIGURABLE_WIDGET_NAMES = new Set<string>(Object.values(LOWCODE_WIDGET_NAMES))

const designerRef = ref<IDesignerInstance>()
const { designerComp } = useDesignerLoader(loadLowcodeFormDesigner)
const formConfig = ref<ILowcodeFormConfig>({})
const activeWidget = ref<ILowcodeFormWidget | null>(null)

function cloneSchema<T>(schema: T): T {
  return JSON.parse(JSON.stringify(schema)) as T
}

function findFirstWidgetId(widgets?: ILowcodeFormWidget[]): number | undefined {
  for (const widget of widgets ?? []) {
    if (!widget) {
      continue
    }

    if (CONFIGURABLE_WIDGET_NAMES.has(widget.name)) {
      return widget.id
    }

    const childId = findFirstWidgetId(widget.children)

    if (childId !== undefined) {
      return childId
    }
  }
}

function selectFirstWidget(editor: IDesignerInstance) {
  const firstId = findFirstWidgetId(editor.getConfig().widgetData)

  activeWidget.value = firstId !== undefined
    ? editor.getWidgetById?.(firstId) ?? null
    : null
}

function handleWidgetClick(params: { widget?: ILowcodeFormWidget }) {
  if (params?.widget) {
    activeWidget.value = params.widget
  }
}

function handleWidgetAdd(params: { newWidget?: ILowcodeFormWidget }) {
  if (params?.newWidget) {
    activeWidget.value = params.newWidget
  }
}

function handleCopyWidget(params: { widget?: ILowcodeFormWidget }) {
  if (params?.widget) {
    activeWidget.value = params.widget
  }
}

function handleWidgetDrag(params: { widget?: ILowcodeFormWidget }) {
  if (params?.widget) {
    activeWidget.value = params.widget
  }
}

function handleWidgetRemove() {
  activeWidget.value = null
}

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

  if (!schema || !schema.widgetData?.length) {
    await editor.reloadConfig({ widgetData: [] })
    formConfig.value = {}
    activeWidget.value = null
    return
  }

  const next = cloneSchema(schema)
  await editor.reloadConfig(next)
  formConfig.value = cloneSchema(next.formConfig ?? {})
  selectFirstWidget(editor)
}

defineExpose({
  getSchema,
  setSchema,
})
</script>

<template>
  <div class="lowcode-hint lowcode-pane__hint">
    从控件栏拖入组件，在画布中选中控件后通过左侧设置面板配置控件属性与表单属性；字段名（field）即数据键，审批流程条件与列表查询都按字段引用
  </div>
  <div class="lowcode-form-workspace">
    <LowcodeFormSettingPanel
      v-model:form-config="formConfig"
      :widget="activeWidget"
    />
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
  </div>
</template>

<style scoped>
.lowcode-hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.lowcode-pane__hint {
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
</style>
