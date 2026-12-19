<script setup lang="ts">
/**
 * 低代码列表设计区：按需加载 vxe-design 列表设计器。
 *
 * 列由表单字段同步而来，保留同名字段的宽度 / 显隐；在此配置查询条件、列展示与操作按钮。
 */
import type { ILowcodeFormSchema, ILowcodeListSchema, ILowcodeListToolbarButton } from '~shared/types'
import { Icon } from '@iconify/vue'
import { computed, ref } from 'vue'
import { PermissionEnum } from '~shared/enums'
import { createDefaultLowcodeListToolbarButtons, createEmptyLowcodeListSchema, LOWCODE_LIST_TOOLBAR_ACTION_CODES, LOWCODE_LIST_TOOLBAR_BUTTON_TYPES, syncLowcodeListSchemaWithForm } from '~shared/utils'
import { loadLowcodeListDesigner } from '../form-widgets'
import { useDesignerLoader, waitForDesigner } from './designer-loader'

interface IListDesignerInstance {
  getConfig: () => ILowcodeListSchema
  reloadConfig: (config: Partial<ILowcodeListSchema>) => Promise<unknown>
}

interface IToolbarActionOption {
  code: string
  label: string
  defaultButton: ILowcodeListToolbarButton
  showConfirm: boolean
}

const TOOLBAR_ACTIONS: IToolbarActionOption[] = [
  {
    code: LOWCODE_LIST_TOOLBAR_ACTION_CODES.CREATE,
    label: '新增数据',
    showConfirm: false,
    defaultButton: {
      code: LOWCODE_LIST_TOOLBAR_ACTION_CODES.CREATE,
      name: '新增数据',
      icon: 'ep:plus',
      type: 'primary',
      permissionCode: PermissionEnum.LOWCODE_RECORD_CREATE,
    },
  },
  {
    code: LOWCODE_LIST_TOOLBAR_ACTION_CODES.DELETE_SELECTED,
    label: '批量删除',
    showConfirm: true,
    defaultButton: {
      code: LOWCODE_LIST_TOOLBAR_ACTION_CODES.DELETE_SELECTED,
      name: '批量删除',
      icon: 'ep:delete',
      type: 'danger',
      permissionCode: PermissionEnum.LOWCODE_RECORD_REMOVE,
      confirmText: '确定删除选中的 {count} 条数据吗？',
    },
  },
  {
    code: LOWCODE_LIST_TOOLBAR_ACTION_CODES.REFRESH,
    label: '刷新',
    showConfirm: false,
    defaultButton: {
      code: LOWCODE_LIST_TOOLBAR_ACTION_CODES.REFRESH,
      name: '刷新',
      icon: 'ep:refresh',
      type: '',
    },
  },
]

const TOOLBAR_BUTTON_TYPE_LABELS: Record<string, string> = {
  '': '默认',
  'primary': '主要',
  'success': '成功',
  'warning': '警告',
  'danger': '危险',
  'info': '信息',
}

const TOOLBAR_BUTTON_TYPES = LOWCODE_LIST_TOOLBAR_BUTTON_TYPES.map(value => ({
  label: TOOLBAR_BUTTON_TYPE_LABELS[value] ?? value,
  value,
}))

const TOOLBAR_PERMISSION_OPTIONS = [
  { label: '数据分页', value: PermissionEnum.LOWCODE_RECORD_FIND_PAGE },
  { label: '数据新增', value: PermissionEnum.LOWCODE_RECORD_CREATE },
  { label: '数据编辑', value: PermissionEnum.LOWCODE_RECORD_UPDATE },
  { label: '数据删除', value: PermissionEnum.LOWCODE_RECORD_REMOVE },
]

const designerRef = ref<IListDesignerInstance>()
const { designerComp } = useDesignerLoader(loadLowcodeListDesigner)
const toolbarButtons = ref<ILowcodeListToolbarButton[]>([])
const selectedToolbarCode = ref('')
const draggingCode = ref('')
const dragOverCode = ref('')

const selectedToolbarButton = computed(() => toolbarButtons.value.find(button => button.code === selectedToolbarCode.value))
const selectedToolbarAction = computed(() => TOOLBAR_ACTIONS.find(action => action.code === selectedToolbarCode.value))
const availableToolbarActions = computed(() => TOOLBAR_ACTIONS.filter(action => !isToolbarEnabled(action.code)))
const hasAvailableToolbarActions = computed(() => availableToolbarActions.value.length > 0)

function cloneSchema<T>(schema: T): T {
  return JSON.parse(JSON.stringify(schema)) as T
}

function findToolbarButton(code: string): ILowcodeListToolbarButton | undefined {
  return toolbarButtons.value.find(button => button.code === code)
}

function isToolbarEnabled(code: string): boolean {
  return Boolean(findToolbarButton(code))
}

function selectToolbarButton(code: string) {
  selectedToolbarCode.value = code
}

function addToolbarButton(action: IToolbarActionOption) {
  if (!findToolbarButton(action.code)) {
    toolbarButtons.value = [
      ...toolbarButtons.value,
      cloneSchema(action.defaultButton),
    ]
  }

  selectedToolbarCode.value = action.code
}

function removeToolbarButton(code: string) {
  const index = toolbarButtons.value.findIndex(button => button.code === code)

  if (index < 0) {
    return
  }

  toolbarButtons.value = toolbarButtons.value.filter(button => button.code !== code)

  if (selectedToolbarCode.value === code) {
    const fallback = toolbarButtons.value[index] ?? toolbarButtons.value[index - 1]
    selectedToolbarCode.value = fallback?.code ?? ''
  }
}

function removeSelectedToolbarButton() {
  if (selectedToolbarCode.value) {
    removeToolbarButton(selectedToolbarCode.value)
  }
}

function handleAddToolbarCommand(command: string | number | object) {
  const action = TOOLBAR_ACTIONS.find(item => item.code === String(command))

  if (action) {
    addToolbarButton(action)
  }
}

function updateToolbarButton(code: string, patch: Partial<ILowcodeListToolbarButton>) {
  const target = findToolbarButton(code)

  if (target) {
    Object.assign(target, patch)
  }
}

function updateSelectedToolbarButton(patch: Partial<ILowcodeListToolbarButton>) {
  if (selectedToolbarCode.value) {
    updateToolbarButton(selectedToolbarCode.value, patch)
  }
}

function handleToolbarDragStart(event: DragEvent, code: string) {
  draggingCode.value = code

  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', code)
  }
}

function handleToolbarDragOver(event: DragEvent, code: string) {
  if (!draggingCode.value || draggingCode.value === code) {
    return
  }

  event.preventDefault()

  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = 'move'
  }

  dragOverCode.value = code
}

function handleToolbarDrop(code: string) {
  const fromCode = draggingCode.value
  draggingCode.value = ''
  dragOverCode.value = ''

  if (!fromCode || fromCode === code) {
    return
  }

  const next = [...toolbarButtons.value]
  const fromIndex = next.findIndex(button => button.code === fromCode)
  const toIndex = next.findIndex(button => button.code === code)

  if (fromIndex < 0 || toIndex < 0) {
    return
  }

  const [moved] = next.splice(fromIndex, 1)

  if (moved) {
    next.splice(toIndex, 0, moved)
  }

  toolbarButtons.value = next
  selectedToolbarCode.value = fromCode
}

function handleToolbarDragEnd() {
  draggingCode.value = ''
  dragOverCode.value = ''
}

function getSchema(): ILowcodeListSchema {
  const schema = designerRef.value?.getConfig() ?? createEmptyLowcodeListSchema()

  return cloneSchema({
    ...schema,
    toolbarButtons: toolbarButtons.value,
  })
}

/** 写入列表配置，并按表单配置同步列与查询字段 */
async function setSchema(schema?: ILowcodeListSchema | null, formSchema?: ILowcodeFormSchema | null) {
  const editor = await waitForDesigner(() => designerComp.value
    ? designerRef.value
    : undefined)

  if (!editor) {
    return
  }

  const merged = syncLowcodeListSchemaWithForm(schema, formSchema)
  toolbarButtons.value = cloneSchema(merged.toolbarButtons ?? createDefaultLowcodeListToolbarButtons())

  if (!findToolbarButton(selectedToolbarCode.value)) {
    selectedToolbarCode.value = toolbarButtons.value[0]?.code ?? ''
  }

  await editor.reloadConfig(merged)
}

/** 表单字段变更后同步列表字段，保留已有宽度 / 显隐 / 查询 / 操作按钮 */
async function syncFormSchema(formSchema?: ILowcodeFormSchema | null) {
  const editor = await waitForDesigner(() => designerComp.value
    ? designerRef.value
    : undefined)

  if (!editor) {
    return
  }

  const current = editor.getConfig()
  await editor.reloadConfig(syncLowcodeListSchemaWithForm({
    ...current,
    toolbarButtons: toolbarButtons.value,
  }, formSchema))
}

defineExpose({
  getSchema,
  setSchema,
  syncFormSchema,
})
</script>

<template>
  <div class="lowcode-hint lowcode-pane__hint">
    字段来源为表单设计；在右侧配置查询条件、显示列与操作按钮，字段变更时自动同步
  </div>
  <div class="lowcode-toolbar-config">
    <div class="lowcode-toolbar-config__header">
      <div class="lowcode-toolbar-config__heading">
        <span class="lowcode-toolbar-config__title">顶部工具栏按钮</span>
        <span class="lowcode-toolbar-config__hint">点击按钮编辑属性，拖拽调整顺序</span>
      </div>
      <el-dropdown
        trigger="click"
        :disabled="!hasAvailableToolbarActions"
        @command="handleAddToolbarCommand"
      >
        <el-button size="small" type="primary" plain :disabled="!hasAvailableToolbarActions">
          <template #icon>
            <Icon icon="ep:plus" />
          </template>
          添加按钮
        </el-button>
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item
              v-for="action in availableToolbarActions"
              :key="action.code"
              :command="action.code"
            >
              {{ action.label }}
            </el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
    </div>

    <div class="lowcode-toolbar-config__preview">
      <template v-if="toolbarButtons.length > 0">
        <div
          v-for="button in toolbarButtons"
          :key="button.code"
          class="lowcode-toolbar-config__item"
          :class="{
            'is-selected': button.code === selectedToolbarCode,
            'is-dragging': button.code === draggingCode,
            'is-drag-over': button.code === dragOverCode,
          }"
          draggable="true"
          title="点击编辑，拖拽调整顺序"
          @click="selectToolbarButton(button.code)"
          @dragstart="handleToolbarDragStart($event, button.code)"
          @dragover="handleToolbarDragOver($event, button.code)"
          @drop.prevent="handleToolbarDrop(button.code)"
          @dragend="handleToolbarDragEnd"
        >
          <el-button :type="button.type || undefined">
            <template v-if="button.icon" #icon>
              <Icon :icon="button.icon" />
            </template>
            {{ button.name || '未命名' }}
          </el-button>
        </div>
      </template>
      <span v-else class="lowcode-toolbar-config__empty">工具栏暂无按钮，点击「添加按钮」添加</span>
    </div>

    <div v-if="selectedToolbarButton" class="lowcode-toolbar-config__panel">
      <div class="lowcode-toolbar-config__panel-head">
        <span class="lowcode-toolbar-config__panel-title">
          {{ selectedToolbarAction?.label ?? selectedToolbarButton.code }} · 按钮属性
        </span>
        <el-button link type="danger" size="small" @click="removeSelectedToolbarButton">
          从工具栏移除
        </el-button>
      </div>
      <div class="lowcode-toolbar-config__fields">
        <div class="lowcode-toolbar-field">
          <span class="lowcode-toolbar-field__label">按钮名称</span>
          <el-input
            :model-value="selectedToolbarButton.name"
            placeholder="按钮名称"
            @update:model-value="(value: string) => updateSelectedToolbarButton({ name: value })"
          />
        </div>
        <div class="lowcode-toolbar-field lowcode-toolbar-field--narrow">
          <span class="lowcode-toolbar-field__label">按钮样式</span>
          <el-select
            :model-value="selectedToolbarButton.type ?? ''"
            @update:model-value="(value: string) => updateSelectedToolbarButton({ type: value as ILowcodeListToolbarButton['type'] })"
          >
            <el-option
              v-for="item in TOOLBAR_BUTTON_TYPES"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </div>
        <div class="lowcode-toolbar-field">
          <span class="lowcode-toolbar-field__label">权限码</span>
          <el-select
            :model-value="selectedToolbarButton.permissionCode ?? ''"
            clearable
            placeholder="无权限限制"
            @update:model-value="(value: string | undefined) => updateSelectedToolbarButton({ permissionCode: value ?? '' })"
          >
            <el-option
              v-for="item in TOOLBAR_PERMISSION_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </div>
        <div v-if="selectedToolbarAction?.showConfirm" class="lowcode-toolbar-field lowcode-toolbar-field--grow">
          <span class="lowcode-toolbar-field__label">确认文案</span>
          <el-input
            :model-value="selectedToolbarButton.confirmText ?? ''"
            placeholder="支持 {count} 占位符"
            @update:model-value="(value: string) => updateSelectedToolbarButton({ confirmText: value })"
          />
        </div>
      </div>
    </div>
  </div>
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
</template>

<style scoped>
.lowcode-hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.lowcode-pane__hint {
  margin-bottom: 12px;
}

.lowcode-toolbar-config {
  margin-bottom: 12px;
  padding: 10px 12px 12px;
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
}

.lowcode-toolbar-config__header {
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.lowcode-toolbar-config__heading {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: baseline;
}

.lowcode-toolbar-config__title {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.lowcode-toolbar-config__hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.lowcode-toolbar-config__preview {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;

  min-height: 44px;
  padding: 6px 10px;
  border: 1px dashed var(--el-border-color);
  border-radius: 4px;
}

.lowcode-toolbar-config__empty {
  font-size: 12px;
  color: var(--el-text-color-placeholder);
}

.lowcode-toolbar-config__item {
  position: relative;
  display: inline-flex;
  cursor: grab;
  border-radius: 4px;
  transition: opacity 0.15s;
}

.lowcode-toolbar-config__item.is-selected {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 2px;
}

.lowcode-toolbar-config__item.is-dragging {
  opacity: 0.4;
}

.lowcode-toolbar-config__item.is-drag-over::before {
  content: '';

  position: absolute;
  top: 2px;
  bottom: 2px;
  left: -5px;

  width: 2px;
  border-radius: 1px;
  background: var(--el-color-primary);
}

.lowcode-toolbar-config__panel {
  margin-top: 10px;
  padding: 10px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
  background: var(--el-fill-color-lighter);
}

.lowcode-toolbar-config__panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.lowcode-toolbar-config__panel-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.lowcode-toolbar-config__fields {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 12px;
}

.lowcode-toolbar-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: 180px;
}

.lowcode-toolbar-field--narrow {
  width: 130px;
}

.lowcode-toolbar-field--grow {
  flex: 1;
  width: auto;
  min-width: 220px;
}

.lowcode-toolbar-field__label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.lowcode-toolbar-field :deep(.el-select) {
  width: 100%;
}
</style>
