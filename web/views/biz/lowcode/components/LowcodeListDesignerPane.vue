<script setup lang="ts">
/**
 * 低代码列表设计区：左侧 vxe-design 列表设计器预览，右侧统一设置面板（字段 / 参数 / 工具栏）。
 *
 * 列表配置由右侧面板维护并同步到预览，表单字段变更时自动按新字段同步列与查询条件。
 */
import type { ILowcodeFormSchema, ILowcodeListSchema, ILowcodePageApiConfig } from '~shared/types'
import { computed, onBeforeUnmount, ref } from 'vue'
import { createEmptyLowcodeListSchema, syncLowcodeListSchemaWithForm } from '~shared/utils'
import { loadLowcodeListDesigner } from '../form-widgets'
import { useDesignerLoader, waitForDesigner } from './designer-loader'
import LowcodeListSettingPanel from './LowcodeListSettingPanel.vue'

interface IListDesignerInstance {
  getConfig: () => ILowcodeListSchema
  reloadConfig: (config: Partial<ILowcodeListSchema>) => Promise<unknown>
}

const props = defineProps<{
  apiConfig?: ILowcodePageApiConfig | null
  dialogOptions?: { label: string, value: string }[]
}>()

const designerRef = ref<IListDesignerInstance>()
const { designerComp } = useDesignerLoader(loadLowcodeListDesigner)
const listSchema = ref<ILowcodeListSchema>(createEmptyLowcodeListSchema())
const formSchema = ref<ILowcodeFormSchema | null>(null)
const apiOptions = computed(() => (props.apiConfig?.apis ?? []).map(api => ({
  label: `${api.name || api.key}（${api.key}）`,
  value: api.key,
  name: api.name || api.key,
})))

function cloneSchema<T>(schema: T): T {
  return JSON.parse(JSON.stringify(schema)) as T
}

let previewSyncTimer: ReturnType<typeof setTimeout> | undefined

/** 设置面板变更后延迟同步预览，避免连续输入时频繁重绘 */
function schedulePreviewSync() {
  clearTimeout(previewSyncTimer)
  previewSyncTimer = setTimeout(() => {
    void designerRef.value?.reloadConfig(listSchema.value)
  }, 120)
}

async function applySchemaToDesigner(schema: ILowcodeListSchema) {
  clearTimeout(previewSyncTimer)
  await designerRef.value?.reloadConfig(schema)
}

function getSchema(): ILowcodeListSchema {
  return cloneSchema(listSchema.value)
}

/** 写入列表配置并同步到预览 */
async function setSchema(schema?: ILowcodeListSchema | null, nextFormSchema?: ILowcodeFormSchema | null) {
  const editor = await waitForDesigner(() => designerComp.value
    ? designerRef.value
    : undefined)

  if (!editor) {
    return
  }

  formSchema.value = nextFormSchema ?? null
  const merged = syncLowcodeListSchemaWithForm(schema, nextFormSchema)
  listSchema.value = cloneSchema(merged)
  await applySchemaToDesigner(listSchema.value)
}

/** 表单字段变更后同步列表字段，保留已有宽度 / 显隐 / 查询 / 工具栏配置 */
async function syncFormSchema(nextFormSchema?: ILowcodeFormSchema | null) {
  const editor = await waitForDesigner(() => designerComp.value
    ? designerRef.value
    : undefined)

  if (!editor) {
    return
  }

  formSchema.value = nextFormSchema ?? null
  const next = syncLowcodeListSchemaWithForm(listSchema.value, nextFormSchema)
  listSchema.value = cloneSchema(next)
  await applySchemaToDesigner(listSchema.value)
}

onBeforeUnmount(() => {
  clearTimeout(previewSyncTimer)
})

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
      @change="schedulePreviewSync"
    />
    <div class="lowcode-list-workspace__canvas">
      <component
        :is="designerComp"
        v-if="designerComp"
        ref="designerRef"
        height="600px"
        :show-pc="false"
        :show-mobile="false"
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

.lowcode-list-workspace__canvas :deep(.vxe-list-design--setting) {
  display: none;
}

.lowcode-list-workspace__canvas :deep(.vxe-list-design--preview) {
  padding: 0;
}

.lowcode-list-workspace__canvas :deep(.vxe-list-design--preview-wrapper) {
  height: auto;
  padding: 0;
}

.lowcode-list-workspace__canvas :deep(.vxe-list-design--preview-search),
.lowcode-list-workspace__canvas :deep(.vxe-list-design--preview-table) {
  padding: 8px 12px;
}

.lowcode-list-workspace__canvas :deep(.vxe-list-design--preview-title) {
  padding: 0 0 6px;
}

.lowcode-list-workspace__canvas :deep(.vxe-list-design--preview .vxe-cell--col-resizable) {
  display: none;
}
</style>
