<script setup lang="ts">
/**
 * 低代码列表设计区：按需加载 vxe-design 列表设计器。
 *
 * 列由表单字段同步而来，保留同名字段的宽度 / 显隐；在此配置查询条件、列展示与操作按钮。
 */
import type { ILowcodeFormSchema, ILowcodeListSchema, ILowcodeListToolbarButton } from '~shared/types'
import { ref } from 'vue'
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

const TOOLBAR_BUTTON_TYPES = LOWCODE_LIST_TOOLBAR_BUTTON_TYPES.map(value => ({
  label: value || '默认',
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

function cloneSchema<T>(schema: T): T {
  return JSON.parse(JSON.stringify(schema)) as T
}

function findToolbarButton(code: string): ILowcodeListToolbarButton | undefined {
  return toolbarButtons.value.find(button => button.code === code)
}

function isToolbarEnabled(code: string): boolean {
  return Boolean(findToolbarButton(code))
}

function toggleToolbarButton(action: IToolbarActionOption, enabled: boolean) {
  if (enabled) {
    if (!findToolbarButton(action.code)) {
      toolbarButtons.value = [
        ...toolbarButtons.value,
        cloneSchema(action.defaultButton),
      ]
    }
    return
  }

  toolbarButtons.value = toolbarButtons.value.filter(button => button.code !== action.code)
}

function updateToolbarButton(code: string, patch: Partial<ILowcodeListToolbarButton>) {
  const target = findToolbarButton(code)

  if (target) {
    Object.assign(target, patch)
  }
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
    <div class="lowcode-toolbar-config__title">
      顶部工具栏按钮
    </div>
    <div
      v-for="action in TOOLBAR_ACTIONS"
      :key="action.code"
      class="lowcode-toolbar-config__row"
    >
      <el-checkbox
        :model-value="isToolbarEnabled(action.code)"
        @change="(value: string | number | boolean) => toggleToolbarButton(action, Boolean(value))"
      >
        {{ action.label }}
      </el-checkbox>
      <template v-if="findToolbarButton(action.code)">
        <el-input
          :model-value="findToolbarButton(action.code)?.name"
          size="small"
          placeholder="按钮名称"
          style="width: 120px"
          @update:model-value="(value: string) => updateToolbarButton(action.code, { name: value })"
        />
        <el-select
          :model-value="findToolbarButton(action.code)?.type ?? ''"
          size="small"
          style="width: 90px"
          @update:model-value="(value: string) => updateToolbarButton(action.code, { type: value as ILowcodeListToolbarButton['type'] })"
        >
          <el-option
            v-for="item in TOOLBAR_BUTTON_TYPES"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>
        <el-select
          :model-value="findToolbarButton(action.code)?.permissionCode ?? ''"
          size="small"
          clearable
          placeholder="权限码"
          style="width: 140px"
          @update:model-value="(value: string | undefined) => updateToolbarButton(action.code, { permissionCode: value ?? '' })"
        >
          <el-option
            v-for="item in TOOLBAR_PERMISSION_OPTIONS"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>
        <el-input
          v-if="action.showConfirm"
          :model-value="findToolbarButton(action.code)?.confirmText ?? ''"
          size="small"
          placeholder="确认文案，支持 {count}"
          style="width: 210px"
          @update:model-value="(value: string) => updateToolbarButton(action.code, { confirmText: value })"
        />
      </template>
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
  padding: 10px 12px;
  border: 1px solid var(--el-border-color-light);
  border-radius: 4px;
}

.lowcode-toolbar-config__title {
  margin-bottom: 8px;
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.lowcode-toolbar-config__row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;

  margin-bottom: 8px;
}

.lowcode-toolbar-config__row:last-child {
  margin-bottom: 0;
}
</style>
