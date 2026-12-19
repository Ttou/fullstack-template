<script setup lang="ts">
import type { ILowcodeFormConfig } from '~shared/types'
import { computed } from 'vue'
import { createLowcodeFormViewOptions } from '~shared/utils'

defineOptions({
  name: 'LowcodeFormSettingPanel',
})

const formConfig = defineModel<ILowcodeFormConfig>('formConfig', { required: true })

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

const viewOptions = computed(() => createLowcodeFormViewOptions(formConfig.value))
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
      <div class="form-setting-field form-setting-field--switch">
        <span class="form-setting-field__label">禁用</span>
        <div class="form-setting-field__control">
          <el-switch
            :model-value="viewOptions.disabled"
            @update:model-value="(value: string | number | boolean) => updateFormConfig({ disabled: Boolean(value) })"
          />
        </div>
      </div>
      <div class="form-setting-field">
        <span class="form-setting-field__label">栅格跨度</span>
        <div class="form-setting-field__control">
          <el-input-number
            :model-value="viewOptions.span"
            :min="1"
            :max="24"
            :step="1"
            controls-position="right"
            @update:model-value="(value: string | number | null | undefined) => updateFormConfig({ span: typeof value === 'number' ? value : undefined })"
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
  </div>
</template>

<style scoped>
.lowcode-form-setting-panel {
  display: block;
}

.setting-hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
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
</style>
