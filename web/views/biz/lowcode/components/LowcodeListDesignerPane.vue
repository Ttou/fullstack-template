<script setup lang="ts">
/**
 * 低代码列表设计区：左侧统一设置面板（字段 / 参数 / 工具栏），右侧紧凑预览。
 *
 * 列表配置由左侧面板维护并实时同步到预览，表单字段变更时自动按新字段同步列与查询条件。
 */
import type { ILowcodeFormSchema, ILowcodeListSchema, ILowcodePageApiConfig } from '~shared/types'
import { computed, ref } from 'vue'
import { createEmptyLowcodeListSchema, syncLowcodeListSchemaWithForm } from '~shared/utils'
import LowcodeListSettingPanel from './LowcodeListSettingPanel.vue'

const props = defineProps<{
  apiConfig?: ILowcodePageApiConfig | null
  dialogOptions?: { label: string, value: string }[]
}>()

const listSchema = ref<ILowcodeListSchema>(createEmptyLowcodeListSchema())
const formSchema = ref<ILowcodeFormSchema | null>(null)

const apiOptions = computed(() => (props.apiConfig?.apis ?? []).map(api => ({
  label: `${api.name || api.key}（${api.key}）`,
  value: api.key,
  name: api.name || api.key,
})))

const previewColumns = computed(() => (listSchema.value.listColumns ?? [])
  .filter(column => column.visible !== false))

const previewActions = computed(() => (listSchema.value.formConfig?.actionButtonList ?? [])
  .filter(button => !button.classify || button.classify === 'cellButton'))

const previewSearchItems = computed(() => listSchema.value.searchItems ?? [])

function cloneSchema<T>(schema: T): T {
  return JSON.parse(JSON.stringify(schema)) as T
}

function getSchema(): ILowcodeListSchema {
  return cloneSchema(listSchema.value)
}

/** 写入列表配置 */
async function setSchema(schema?: ILowcodeListSchema | null, nextFormSchema?: ILowcodeFormSchema | null) {
  formSchema.value = nextFormSchema ?? null
  const merged = syncLowcodeListSchemaWithForm(schema, nextFormSchema)
  listSchema.value = cloneSchema(merged)
}

/** 表单字段变更后同步列表字段，保留已有宽度 / 显隐 / 查询 / 工具栏配置 */
async function syncFormSchema(nextFormSchema?: ILowcodeFormSchema | null) {
  formSchema.value = nextFormSchema ?? null
  const next = syncLowcodeListSchemaWithForm(listSchema.value, nextFormSchema)
  listSchema.value = cloneSchema(next)
}

function searchPlaceholder(title?: string, fallback?: unknown) {
  return typeof fallback === 'string' && fallback
    ? fallback
    : `请输入${title ?? ''}`
}

defineExpose({
  getSchema,
  setSchema,
  syncFormSchema,
})
</script>

<template>
  <div class="lowcode-hint lowcode-pane__hint">
    字段来源为表单设计；在左侧统一配置查询条件、显示列、操作按钮与工具栏，字段变更时自动同步
  </div>
  <div class="lowcode-list-workspace">
    <LowcodeListSettingPanel
      v-model="listSchema"
      :form-schema="formSchema"
      :api-options="apiOptions"
      :dialog-options="props.dialogOptions"
    />
    <div class="lowcode-list-workspace__canvas">
      <div class="list-preview">
        <div class="list-preview__search">
          <div class="list-preview__search-title">
            查询条件
          </div>
          <div class="list-preview__search-row">
            <div
              v-for="item in previewSearchItems"
              :key="item.field"
              class="list-preview__search-item"
            >
              <span class="list-preview__search-label">{{ item.title }}</span>
              <el-input
                model-value=""
                size="small"
                :placeholder="searchPlaceholder(item.title, item.itemRender?.props?.placeholder)"
                disabled
              />
            </div>
            <div class="list-preview__search-actions">
              <el-button size="small" type="primary" disabled>
                查询
              </el-button>
              <el-button size="small" disabled>
                重置
              </el-button>
            </div>
          </div>
        </div>

        <div class="list-preview__table">
          <div class="list-preview__table-title">
            列表字段
          </div>
          <div class="list-preview__table-scroller">
            <table class="list-preview__table-element">
              <thead>
                <tr>
                  <th v-if="listSchema.formConfig?.showSeq !== false" class="is-seq">
                    序号
                  </th>
                  <th v-for="column in previewColumns" :key="column.field">
                    {{ column.title || column.field }}
                  </th>
                  <th v-if="previewActions.length > 0" class="is-action">
                    {{ listSchema.actionColumn?.title || '操作' }}
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in 2" :key="row">
                  <td v-if="listSchema.formConfig?.showSeq !== false" class="is-seq">
                    {{ row }}
                  </td>
                  <td v-for="column in previewColumns" :key="column.field">
                    -
                  </td>
                  <td v-if="previewActions.length > 0" class="is-action">
                    -
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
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

.lowcode-list-workspace {
  display: flex;
  width: 100%;
  min-width: 0;
  gap: 12px;
  align-items: flex-start;
}

.lowcode-list-workspace__canvas {
  flex: 1;
  min-width: 0;
}

.list-preview {
  padding: 12px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-light);
  border-radius: 4px;
}

.list-preview__search-title,
.list-preview__table-title {
  margin-bottom: 8px;
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.list-preview__search {
  padding-bottom: 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.list-preview__search-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  align-items: center;
}

.list-preview__search-item {
  display: flex;
  gap: 6px;
  align-items: center;
}

.list-preview__search-label {
  flex-shrink: 0;
  font-size: 12px;
  color: var(--el-text-color-regular);
}

.list-preview__search-item :deep(.el-input) {
  width: 140px;
}

.list-preview__search-actions {
  display: flex;
  gap: 6px;
  align-items: center;
}

.list-preview__table {
  padding-top: 12px;
}

.list-preview__table-scroller {
  width: 100%;
  overflow-x: auto;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
}

.list-preview__table-element {
  width: 100%;
  min-width: 100%;
  font-size: 12px;
  border-collapse: collapse;
}

.list-preview__table-element th,
.list-preview__table-element td {
  padding: 8px 10px;
  text-align: center;
  white-space: nowrap;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.list-preview__table-element th {
  font-weight: 600;
  color: var(--el-text-color-regular);
  background: var(--el-fill-color-light);
}

.list-preview__table-element td {
  color: var(--el-text-color-secondary);
}

.list-preview__table-element tbody tr:last-child td {
  border-bottom: none;
}

.list-preview__table-element .is-seq {
  width: 64px;
}

.list-preview__table-element .is-action {
  width: 110px;
}
</style>
