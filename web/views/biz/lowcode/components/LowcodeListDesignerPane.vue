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
import { createDefaultLowcodeListToolbarButtons, createDefaultLowcodeListToolbarTools, createEmptyLowcodeListSchema, LOWCODE_LIST_TOOLBAR_ACTION_CODES, LOWCODE_LIST_TOOLBAR_BUTTON_TYPES, LOWCODE_LIST_TOOLBAR_TOOL_CODES, syncLowcodeListSchemaWithForm } from '~shared/utils'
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

type TToolbarGroup = 'buttons' | 'tools'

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

const TOOLBAR_TOOL_ACTIONS: IToolbarActionOption[] = [
  {
    code: LOWCODE_LIST_TOOLBAR_TOOL_CODES.REFRESH,
    label: '刷新',
    showConfirm: false,
    defaultButton: {
      code: LOWCODE_LIST_TOOLBAR_TOOL_CODES.REFRESH,
      name: '刷新',
      icon: 'ep:refresh',
      type: '',
    },
  },
  {
    code: LOWCODE_LIST_TOOLBAR_TOOL_CODES.PRINT,
    label: '打印',
    showConfirm: false,
    defaultButton: {
      code: LOWCODE_LIST_TOOLBAR_TOOL_CODES.PRINT,
      name: '打印',
      icon: 'ep:printer',
      type: '',
    },
  },
  {
    code: LOWCODE_LIST_TOOLBAR_TOOL_CODES.FULLSCREEN,
    label: '全屏',
    showConfirm: false,
    defaultButton: {
      code: LOWCODE_LIST_TOOLBAR_TOOL_CODES.FULLSCREEN,
      name: '全屏',
      icon: 'ep:full-screen',
      type: '',
    },
  },
  {
    code: LOWCODE_LIST_TOOLBAR_TOOL_CODES.COLUMN_SETTING,
    label: '列设置',
    showConfirm: false,
    defaultButton: {
      code: LOWCODE_LIST_TOOLBAR_TOOL_CODES.COLUMN_SETTING,
      name: '列设置',
      icon: 'ep:setting',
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
const toolbarTools = ref<ILowcodeListToolbarButton[]>([])
const selectedToolbarGroup = ref<TToolbarGroup>('buttons')
const selectedToolbarCode = ref('')
const draggingGroup = ref<TToolbarGroup | ''>('')
const draggingCode = ref('')
const dragOverGroup = ref<TToolbarGroup | ''>('')
const dragOverCode = ref('')

const selectedToolbarButton = computed(() => findToolbarButton(selectedToolbarGroup.value, selectedToolbarCode.value))
const selectedToolbarAction = computed(() => toolbarActions(selectedToolbarGroup.value)
  .find(action => action.code === selectedToolbarCode.value))
const availableButtonActions = computed(() => TOOLBAR_ACTIONS.filter(action => !isToolbarEnabled('buttons', action.code)))
const availableToolActions = computed(() => TOOLBAR_TOOL_ACTIONS.filter(action => !isToolbarEnabled('tools', action.code)))

function cloneSchema<T>(schema: T): T {
  return JSON.parse(JSON.stringify(schema)) as T
}

function toolbarList(group: TToolbarGroup): ILowcodeListToolbarButton[] {
  return group === 'buttons'
    ? toolbarButtons.value
    : toolbarTools.value
}

function setToolbarList(group: TToolbarGroup, list: ILowcodeListToolbarButton[]) {
  if (group === 'buttons') {
    toolbarButtons.value = list
  }
  else {
    toolbarTools.value = list
  }
}

function toolbarActions(group: TToolbarGroup): IToolbarActionOption[] {
  return group === 'buttons'
    ? TOOLBAR_ACTIONS
    : TOOLBAR_TOOL_ACTIONS
}

function findToolbarButton(group: TToolbarGroup, code: string): ILowcodeListToolbarButton | undefined {
  return toolbarList(group).find(button => button.code === code)
}

function isToolbarEnabled(group: TToolbarGroup, code: string): boolean {
  return Boolean(findToolbarButton(group, code))
}

function selectToolbarButton(group: TToolbarGroup, code: string) {
  selectedToolbarGroup.value = group
  selectedToolbarCode.value = code
}

function addToolbarButton(group: TToolbarGroup, action: IToolbarActionOption) {
  if (!isToolbarEnabled(group, action.code)) {
    setToolbarList(group, [
      ...toolbarList(group),
      cloneSchema(action.defaultButton),
    ])
  }

  selectToolbarButton(group, action.code)
}

function removeToolbarButton(group: TToolbarGroup, code: string) {
  const list = toolbarList(group)
  const index = list.findIndex(button => button.code === code)

  if (index < 0) {
    return
  }

  const next = list.filter(button => button.code !== code)
  setToolbarList(group, next)

  if (selectedToolbarGroup.value === group && selectedToolbarCode.value === code) {
    const fallback = next[index] ?? next[index - 1]

    if (fallback) {
      selectedToolbarCode.value = fallback.code
    }
    else {
      const otherGroup: TToolbarGroup = group === 'buttons'
        ? 'tools'
        : 'buttons'
      const otherList = toolbarList(otherGroup)

      selectedToolbarGroup.value = otherList.length > 0
        ? otherGroup
        : group
      selectedToolbarCode.value = otherList[0]?.code ?? ''
    }
  }
}

function removeSelectedToolbarButton() {
  if (selectedToolbarCode.value) {
    removeToolbarButton(selectedToolbarGroup.value, selectedToolbarCode.value)
  }
}

function handleAddToolbarCommand(group: TToolbarGroup, command: string | number | object) {
  const action = toolbarActions(group).find(item => item.code === String(command))

  if (action) {
    addToolbarButton(group, action)
  }
}

function updateToolbarButton(group: TToolbarGroup, code: string, patch: Partial<ILowcodeListToolbarButton>) {
  const target = findToolbarButton(group, code)

  if (target) {
    Object.assign(target, patch)
  }
}

function updateSelectedToolbarButton(patch: Partial<ILowcodeListToolbarButton>) {
  if (selectedToolbarCode.value) {
    updateToolbarButton(selectedToolbarGroup.value, selectedToolbarCode.value, patch)
  }
}

function handleToolbarDragStart(event: DragEvent, group: TToolbarGroup, code: string) {
  draggingGroup.value = group
  draggingCode.value = code

  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', `${group}:${code}`)
  }
}

function handleToolbarDragOver(event: DragEvent, group: TToolbarGroup, code: string) {
  if (draggingGroup.value !== group || !draggingCode.value || draggingCode.value === code) {
    return
  }

  event.preventDefault()

  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = 'move'
  }

  dragOverGroup.value = group
  dragOverCode.value = code
}

function handleToolbarDrop(group: TToolbarGroup, code: string) {
  const fromGroup = draggingGroup.value
  const fromCode = draggingCode.value
  draggingGroup.value = ''
  draggingCode.value = ''
  dragOverGroup.value = ''
  dragOverCode.value = ''

  if (fromGroup !== group || !fromCode || fromCode === code) {
    return
  }

  const next = [
    ...toolbarList(group),
  ]
  const fromIndex = next.findIndex(button => button.code === fromCode)
  const toIndex = next.findIndex(button => button.code === code)

  if (fromIndex < 0 || toIndex < 0) {
    return
  }

  const [moved] = next.splice(fromIndex, 1)

  if (moved) {
    next.splice(toIndex, 0, moved)
  }

  setToolbarList(group, next)
  selectToolbarButton(group, fromCode)
}

function handleToolbarDragEnd() {
  draggingGroup.value = ''
  draggingCode.value = ''
  dragOverGroup.value = ''
  dragOverCode.value = ''
}

function getSchema(): ILowcodeListSchema {
  const schema = designerRef.value?.getConfig() ?? createEmptyLowcodeListSchema()

  return cloneSchema({
    ...schema,
    toolbarButtons: toolbarButtons.value,
    toolbarTools: toolbarTools.value,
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
  toolbarTools.value = cloneSchema(merged.toolbarTools ?? createDefaultLowcodeListToolbarTools())

  if (!findToolbarButton(selectedToolbarGroup.value, selectedToolbarCode.value)) {
    const fallbackGroup: TToolbarGroup = toolbarButtons.value.length > 0
      ? 'buttons'
      : 'tools'
    const fallbackList = toolbarList(fallbackGroup)

    selectedToolbarGroup.value = fallbackGroup
    selectedToolbarCode.value = fallbackList[0]?.code ?? ''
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
    toolbarTools: toolbarTools.value,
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
        <span class="lowcode-toolbar-config__title">顶部工具栏</span>
        <span class="lowcode-toolbar-config__hint">点击编辑属性，拖拽调整同组顺序</span>
      </div>
      <div class="lowcode-toolbar-config__adds">
        <el-dropdown
          trigger="click"
          :disabled="availableButtonActions.length === 0"
          @command="(command: string | number | object) => handleAddToolbarCommand('buttons', command)"
        >
          <el-button size="small" type="primary" plain :disabled="availableButtonActions.length === 0">
            <template #icon>
              <Icon icon="ep:plus" />
            </template>
            添加按钮
          </el-button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item
                v-for="action in availableButtonActions"
                :key="action.code"
                :command="action.code"
              >
                {{ action.label }}
              </el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
        <el-dropdown
          trigger="click"
          :disabled="availableToolActions.length === 0"
          @command="(command: string | number | object) => handleAddToolbarCommand('tools', command)"
        >
          <el-button size="small" plain :disabled="availableToolActions.length === 0">
            <template #icon>
              <Icon icon="ep:plus" />
            </template>
            添加工具
          </el-button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item
                v-for="action in availableToolActions"
                :key="action.code"
                :command="action.code"
              >
                {{ action.label }}
              </el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </div>
    </div>

    <div class="lowcode-toolbar-config__preview">
      <div class="lowcode-toolbar-config__section">
        <span v-if="toolbarButtons.length === 0" class="lowcode-toolbar-config__empty">未添加左侧按钮</span>
        <div
          v-for="button in toolbarButtons"
          :key="button.code"
          class="lowcode-toolbar-config__item"
          :class="{
            'is-selected': selectedToolbarGroup === 'buttons' && button.code === selectedToolbarCode,
            'is-dragging': draggingGroup === 'buttons' && button.code === draggingCode,
            'is-drag-over': dragOverGroup === 'buttons' && button.code === dragOverCode,
          }"
          draggable="true"
          title="点击编辑，拖拽调整顺序"
          @click="selectToolbarButton('buttons', button.code)"
          @dragstart="handleToolbarDragStart($event, 'buttons', button.code)"
          @dragover="handleToolbarDragOver($event, 'buttons', button.code)"
          @drop.prevent="handleToolbarDrop('buttons', button.code)"
          @dragend="handleToolbarDragEnd"
        >
          <el-button :type="button.type || undefined">
            <template v-if="button.icon" #icon>
              <Icon :icon="button.icon" />
            </template>
            {{ button.name || '未命名' }}
          </el-button>
        </div>
      </div>
      <div class="lowcode-toolbar-config__section lowcode-toolbar-config__section--tools">
        <span v-if="toolbarTools.length === 0" class="lowcode-toolbar-config__empty">未添加右侧工具</span>
        <div
          v-for="tool in toolbarTools"
          :key="tool.code"
          class="lowcode-toolbar-config__item"
          :class="{
            'is-selected': selectedToolbarGroup === 'tools' && tool.code === selectedToolbarCode,
            'is-dragging': draggingGroup === 'tools' && tool.code === draggingCode,
            'is-drag-over': dragOverGroup === 'tools' && tool.code === dragOverCode,
          }"
          draggable="true"
          title="点击编辑，拖拽调整顺序"
          @click="selectToolbarButton('tools', tool.code)"
          @dragstart="handleToolbarDragStart($event, 'tools', tool.code)"
          @dragover="handleToolbarDragOver($event, 'tools', tool.code)"
          @drop.prevent="handleToolbarDrop('tools', tool.code)"
          @dragend="handleToolbarDragEnd"
        >
          <el-button :type="tool.type || undefined" :aria-label="tool.name" circle>
            <Icon v-if="tool.icon" :icon="tool.icon" />
            <span v-else>{{ tool.name || '未命名' }}</span>
          </el-button>
        </div>
      </div>
    </div>

    <div v-if="selectedToolbarButton" class="lowcode-toolbar-config__panel">
      <div class="lowcode-toolbar-config__panel-head">
        <span class="lowcode-toolbar-config__panel-title">
          {{ selectedToolbarAction?.label ?? selectedToolbarButton.code }} · {{ selectedToolbarGroup === 'tools' ? '工具属性' : '按钮属性' }}
        </span>
        <el-button link type="danger" size="small" @click="removeSelectedToolbarButton">
          从工具栏移除
        </el-button>
      </div>
      <div class="lowcode-toolbar-config__fields">
        <div class="lowcode-toolbar-field">
          <span class="lowcode-toolbar-field__label">{{ selectedToolbarGroup === 'tools' ? '工具名称' : '按钮名称' }}</span>
          <el-input
            :model-value="selectedToolbarButton.name"
            :placeholder="selectedToolbarGroup === 'tools' ? '工具名称' : '按钮名称'"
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

.lowcode-toolbar-config__adds {
  display: flex;
  gap: 8px;
  align-items: center;
}

.lowcode-toolbar-config__preview {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 12px;
  align-items: center;
  justify-content: space-between;

  min-height: 44px;
  padding: 6px 10px;
  border: 1px dashed var(--el-border-color);
  border-radius: 4px;
}

.lowcode-toolbar-config__section {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  min-height: 32px;
}

.lowcode-toolbar-config__section--tools {
  margin-left: auto;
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
