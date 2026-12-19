<script setup lang="ts">
import type { ILowcodeFormConfig, ILowcodeFormWidget } from '~shared/types'
import { computed, ref, watch } from 'vue'
import { createLowcodeFormViewOptions, LOWCODE_WIDGET_NAMES } from '~shared/utils'
import { LowcodeWidgetConfigPanel } from '../form-widgets/LowcodeWidgetConfigPanel'

defineOptions({
  name: 'LowcodeFormSettingPanel',
})

const props = defineProps<{
  widget?: ILowcodeFormWidget | null
}>()

const formConfig = defineModel<ILowcodeFormConfig>('formConfig', { required: true })

type TSettingTab = 'widget' | 'form'

const CONFIGURABLE_WIDGET_NAMES = new Set<string>(Object.values(LOWCODE_WIDGET_NAMES))

const LAYOUT_OPTIONS = [
  { label: '水平排列', value: 'horizontal' },
  { label: '垂直排列', value: 'vertical' },
]

const TITLE_ALIGN_OPTIONS = [
  { label: '左对齐', value: 'left' },
  { label: '居中', value: 'center' },
  { label: '右对齐', value: 'right' },
]

const SIZE_OPTIONS = [
  { label: '默认', value: 'default' },
  { label: '大', value: 'large' },
  { label: '中', value: 'medium' },
  { label: '小', value: 'small' },
  { label: '迷你', value: 'mini' },
]

const activeTab = ref<TSettingTab>('widget')

const viewOptions = computed(() => createLowcodeFormViewOptions(formConfig.value))
const isConfigurableWidget = computed(() => Boolean(props.widget && CONFIGURABLE_WIDGET_NAMES.has(props.widget.name)))
const widgetParams = computed(() => ({
  widget: props.widget,
}))
const layoutValue = computed(() => viewOptions.value.vertical ? 'vertical' : 'horizontal')
const sizeValue = computed(() => viewOptions.value.size || 'default')
const rawTitleWidth = computed(() => {
  const width = formConfig.value.titleWidth

  return typeof width === 'number'
    ? String(width)
    : typeof width === 'string'
      ? width
      : ''
})

watch(() => props.widget, (widget) => {
  if (widget && CONFIGURABLE_WIDGET_NAMES.has(widget.name)) {
    activeTab.value = 'widget'
  }
})

function updateFormConfig(patch: Partial<ILowcodeFormConfig>) {
  formConfig.value = {
    ...formConfig.value,
    ...patch,
  }
}

function setLayout(value: string) {
  updateFormConfig({
    vertical: value === 'vertical',
  })
}

function setTitleWidth(value: string) {
  updateFormConfig({
    titleWidth: value,
  })
}

function setTitleAlign(value: string | number | boolean | undefined) {
  updateFormConfig({
    titleAlign: value as ILowcodeFormConfig['titleAlign'],
  })
}

function setSize(value: string | number | boolean | undefined) {
  updateFormConfig({
    size: value === 'default'
      ? ''
      : value as ILowcodeFormConfig['size'],
  })
}
</script>

<template>
  <div class="lowcode-form-setting-panel">
    <el-tabs v-model="activeTab" class="lowcode-form-setting-panel__tabs">
      <el-tab-pane label="控件属性" name="widget">
        <template v-if="widget">
          <div class="form-setting-widget-head">
            <span class="form-setting-widget-head__title">{{ widget.title || widget.field || widget.name }}</span>
            <span class="setting-hint">{{ widget.name }}</span>
          </div>
          <LowcodeWidgetConfigPanel
            v-if="isConfigurableWidget"
            :render-opts="{}"
            :render-params="widgetParams"
          />
          <el-empty v-else description="布局控件请在画布中直接调整" :image-size="60" />
        </template>
        <el-empty v-else description="在画布中点击控件编辑属性" :image-size="60" />
      </el-tab-pane>

      <el-tab-pane label="表单属性" name="form">
        <div class="setting-hint form-setting-hint">
          以下 vxe-form 属性作用于运行态表单
        </div>
        <div class="form-setting-fields">
          <div class="form-setting-field">
            <span class="form-setting-field__label">布局方向</span>
            <div class="form-setting-field__control">
              <el-select :model-value="layoutValue" @update:model-value="setLayout">
                <el-option
                  v-for="item in LAYOUT_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </div>
          </div>
          <div class="form-setting-field">
            <span class="form-setting-field__label">标签宽度</span>
            <div class="form-setting-field__control">
              <el-input
                :model-value="rawTitleWidth"
                placeholder="默认 110px，如 120px 或 auto"
                @update:model-value="setTitleWidth"
              />
            </div>
          </div>
          <div class="form-setting-field">
            <span class="form-setting-field__label">标签对齐</span>
            <div class="form-setting-field__control">
              <el-select :model-value="viewOptions.titleAlign" @update:model-value="setTitleAlign">
                <el-option
                  v-for="item in TITLE_ALIGN_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </div>
          </div>
          <div class="form-setting-field form-setting-field--switch">
            <span class="form-setting-field__label">标签加粗</span>
            <div class="form-setting-field__control">
              <el-switch
                :model-value="viewOptions.titleBold"
                @update:model-value="(value: string | number | boolean) => updateFormConfig({ titleBold: Boolean(value) })"
              />
            </div>
          </div>
          <div class="form-setting-field form-setting-field--switch">
            <span class="form-setting-field__label">显示冒号</span>
            <div class="form-setting-field__control">
              <el-switch
                :model-value="viewOptions.titleColon"
                @update:model-value="(value: string | number | boolean) => updateFormConfig({ titleColon: Boolean(value) })"
              />
            </div>
          </div>
          <div class="form-setting-field form-setting-field--switch">
            <span class="form-setting-field__label">必填星号</span>
            <div class="form-setting-field__control">
              <el-switch
                :model-value="viewOptions.titleAsterisk"
                @update:model-value="(value: string | number | boolean) => updateFormConfig({ titleAsterisk: Boolean(value) })"
              />
            </div>
          </div>
          <div class="form-setting-field">
            <span class="form-setting-field__label">表单尺寸</span>
            <div class="form-setting-field__control">
              <el-select :model-value="sizeValue" @update:model-value="setSize">
                <el-option
                  v-for="item in SIZE_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </div>
          </div>
        </div>
      </el-tab-pane>
    </el-tabs>
  </div>
</template>

<style scoped>
.lowcode-form-setting-panel {
  display: flex;
  flex-shrink: 0;
  flex-direction: column;

  width: 340px;
  height: 600px;

  border: 1px solid var(--el-border-color-light);
  border-radius: 4px;
  overflow: hidden;
}

.lowcode-form-setting-panel__tabs {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}

.lowcode-form-setting-panel__tabs :deep(.el-tabs__header) {
  margin: 0;
  padding: 0 8px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.lowcode-form-setting-panel__tabs :deep(.el-tabs__content) {
  flex: 1;
  min-height: 0;
  padding: 10px 12px;
  overflow: auto;
}

.lowcode-form-setting-panel__tabs :deep(.el-tab-pane) {
  min-height: 100%;
}

.setting-hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.form-setting-widget-head {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.form-setting-widget-head__title {
  overflow: hidden;
  font-size: 13px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--el-text-color-primary);
}

.form-setting-hint {
  margin-bottom: 10px;
}

.form-setting-fields {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.form-setting-field {
  display: flex;
  gap: 10px;
  align-items: center;
  min-width: 0;
}

.form-setting-field__label {
  flex: 0 0 72px;
  font-size: 12px;
  line-height: 1.4;
  color: var(--el-text-color-secondary);
}

.form-setting-field__control {
  display: flex;
  flex: 1;
  align-items: center;
  min-width: 0;
}

.form-setting-field--switch .form-setting-field__control {
  justify-content: flex-end;
}

.form-setting-field__control :deep(.el-select),
.form-setting-field__control :deep(.el-input) {
  width: 100%;
}

.lowcode-form-setting-panel__tabs :deep(.vxe-form-design--widget-render-form-wrapper) {
  padding: 0;
}

.lowcode-form-setting-panel__tabs :deep(.vxe-form--item) {
  padding-bottom: 8px;
}

.lowcode-form-setting-panel__tabs :deep(.vxe-form--item-title) {
  font-weight: normal;
  color: var(--el-text-color-secondary);
}
</style>
