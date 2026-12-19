<script setup lang="ts">
import type { ILowcodeFormSchema, ILowcodeListActionButton, ILowcodeListColumn, ILowcodeListSchema, ILowcodeListSearchItem, ILowcodeListSetting, ILowcodeListToolbarButton } from '~shared/types'
import { Icon } from '@iconify/vue'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { PermissionEnum } from '~shared/enums'
import {
  createDefaultLowcodeListFormConfig,
  createLowcodeListColumnsFromFormSchema,
  LOWCODE_LIST_ACTION_CODES,
  LOWCODE_LIST_TOOLBAR_ACTION_CODES,
  LOWCODE_LIST_TOOLBAR_BUTTON_TYPES,
  LOWCODE_LIST_TOOLBAR_TOOL_CODES,
  LOWCODE_WIDGET_NAMES,
} from '~shared/utils'

defineOptions({
  name: 'LowcodeListSettingPanel',
})

const props = defineProps<{
  formSchema?: ILowcodeFormSchema | null
  apiOptions?: { label: string, value: string, name?: string }[]
  dialogOptions?: { label: string, value: string }[]
}>()

const emit = defineEmits<{
  change: []
}>()

const model = defineModel<ILowcodeListSchema>({ required: true })

type TSettingTab = 'fields' | 'params' | 'toolbar'
type TToolbarGroup = 'buttons' | 'tools'

interface IToolbarActionOption {
  code: string
  label: string
  defaultButton: ILowcodeListToolbarButton
  showConfirm: boolean
}

const activeTab = ref<TSettingTab>('fields')

function cloneSchema<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function updateSchema(mutator: (draft: ILowcodeListSchema) => void) {
  const draft = cloneSchema(model.value)
  mutator(draft)
  model.value = draft
  emit('change')
}

/* ------------------------------ 字段设置 ------------------------------ */

const NON_QUERY_WIDGETS = new Set<string>([
  LOWCODE_WIDGET_NAMES.RATE,
  LOWCODE_WIDGET_NAMES.SLIDER,
  LOWCODE_WIDGET_NAMES.UPLOAD,
  LOWCODE_WIDGET_NAMES.IMAGE,
])

const COLUMN_FIXED_OPTIONS = [
  { label: '不固定', value: '' },
  { label: '左侧固定', value: 'left' },
  { label: '右侧固定', value: 'right' },
]

const listColumns = computed(() => model.value?.listColumns ?? [])
const searchItems = computed(() => model.value?.searchItems ?? [])

const editingField = ref('')
const draggingField = ref('')
const dragOverField = ref('')

watch(() => listColumns.value.map(column => column.field).join('|'), () => {
  if (editingField.value && !listColumns.value.some(column => column.field === editingField.value)) {
    editingField.value = ''
  }
})

function isQueryField(field: string) {
  return searchItems.value.some(item => item.field === field)
}

function isSearchFolding(field: string) {
  return searchItems.value.some(item => item.field === field && item.folding === true)
}

function canQueryColumn(column: ILowcodeListColumn) {
  return !NON_QUERY_WIDGETS.has(column.cellRender?.name ?? '')
}

function getColumnWidth(column: ILowcodeListColumn) {
  const width = column.width
  const parsed = typeof width === 'number'
    ? width
    : Number.parseFloat(String(width ?? ''))

  return Number.isFinite(parsed) && parsed > 0
    ? parsed
    : undefined
}

let suppressFieldClick = false

function toggleFieldPopover(field: string) {
  if (suppressFieldClick) {
    return
  }

  editingField.value = editingField.value === field
    ? ''
    : field
}

function toggleRowActionPopover(code: string) {
  selectedRowActionCode.value = selectedRowActionCode.value === code
    ? ''
    : code
}

function handleDocumentPointerDown(event: PointerEvent) {
  const target = event.target as HTMLElement | null

  if (editingField.value
    && !target?.closest('.field-row')
    && !target?.closest('.field-popover')) {
    editingField.value = ''
  }

  if (selectedRowActionCode.value
    && !target?.closest('.row-action-item')
    && !target?.closest('.row-action-popover')
    && !target?.closest('.el-popper')) {
    selectedRowActionCode.value = ''
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', handleDocumentPointerDown)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', handleDocumentPointerDown)
})

function sortSearchItemsByColumns(draft: ILowcodeListSchema) {
  const rank = new Map((draft.listColumns ?? []).map((column, index) => [column.field, index]))

  draft.searchItems = [
    ...(draft.searchItems ?? []),
  ].sort(
    (a, b) => (rank.get(a.field) ?? Number.MAX_SAFE_INTEGER) - (rank.get(b.field) ?? Number.MAX_SAFE_INTEGER),
  )
}

function updateColumn(field: string, patch: Partial<ILowcodeListColumn>) {
  updateSchema((draft) => {
    const column = draft.listColumns.find(item => item.field === field)

    if (!column) {
      return
    }

    Object.assign(column, patch)

    if (patch.title !== undefined) {
      const searchItem = draft.searchItems.find(item => item.field === field)

      if (searchItem) {
        searchItem.title = patch.title
      }
    }
  })
}

function updateColumnWidth(field: string, value: string | number | null | undefined) {
  const parsed = typeof value === 'number'
    ? value
    : Number.parseFloat(value ?? '')

  updateColumn(field, {
    width: Number.isFinite(parsed) && parsed > 0
      ? parsed
      : '',
  })
}

function setColumnSearch(field: string, enabled: boolean) {
  updateSchema((draft) => {
    const existing = (draft.searchItems ?? []).some(item => item.field === field)

    if (enabled && !existing) {
      const column = draft.listColumns.find(item => item.field === field)

      if (!column) {
        return
      }

      const item: ILowcodeListSearchItem = {
        field: column.field,
        title: column.title,
        folding: false,
        itemRender: {
          name: column.cellRender?.name ?? '',
          props: {
            ...(column.cellRender?.props ?? {}),
          },
        },
      }

      draft.searchItems = [
        ...(draft.searchItems ?? []),
        item,
      ]
    }
    else if (!enabled) {
      draft.searchItems = (draft.searchItems ?? []).filter(item => item.field !== field)
    }

    sortSearchItemsByColumns(draft)
  })
}

function setSearchFolding(field: string, enabled: boolean) {
  updateSchema((draft) => {
    const item = (draft.searchItems ?? []).find(current => current.field === field)

    if (item) {
      item.folding = enabled
    }
  })
}

function resetColumnsFromForm() {
  if (!props.formSchema) {
    return
  }

  updateSchema((draft) => {
    const currentVisible = new Map((draft.listColumns ?? []).map(column => [column.field, column.visible]))

    draft.listColumns = createLowcodeListColumnsFromFormSchema(props.formSchema).map(column => ({
      ...column,
      visible: currentVisible.get(column.field) ?? true,
    }))
    sortSearchItemsByColumns(draft)
  })
}

function handleFieldDragStart(event: DragEvent, field: string) {
  editingField.value = ''
  suppressFieldClick = true
  draggingField.value = field

  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', field)
  }
}

function handleFieldDragOver(event: DragEvent, field: string) {
  if (!draggingField.value || draggingField.value === field) {
    return
  }

  event.preventDefault()

  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = 'move'
  }

  dragOverField.value = field
}

function handleFieldDrop(field: string) {
  const fromField = draggingField.value
  draggingField.value = ''
  dragOverField.value = ''

  if (!fromField || fromField === field) {
    return
  }

  updateSchema((draft) => {
    const next = [...draft.listColumns]
    const fromIndex = next.findIndex(column => column.field === fromField)
    const toIndex = next.findIndex(column => column.field === field)

    if (fromIndex < 0 || toIndex < 0) {
      return
    }

    const [moved] = next.splice(fromIndex, 1)

    if (moved) {
      next.splice(toIndex, 0, moved)
    }

    draft.listColumns = next
    sortSearchItemsByColumns(draft)
  })
}

function handleFieldDragEnd() {
  draggingField.value = ''
  dragOverField.value = ''
  setTimeout(() => {
    suppressFieldClick = false
  }, 0)
}

/* ------------------------------ 参数设置 ------------------------------ */

const DEFAULT_ACTION_BUTTONS = createDefaultLowcodeListFormConfig().actionButtonList

const SHOW_CHECKBOX_OPTIONS = [
  { label: '自动（存在批量删除时显示）', value: 'auto' },
  { label: '显示', value: true },
  { label: '隐藏', value: false },
]

interface IRowActionOption {
  code: string
  label: string
  defaultButton: ILowcodeListActionButton
}

const DETAIL_ACTION_BUTTON: ILowcodeListActionButton = {
  name: '详情',
  icon: '',
  type: '',
  classify: 'cellButton',
  code: LOWCODE_LIST_ACTION_CODES.DETAIL,
  status: 'primary',
  permissionCode: '',
}

const ROW_ACTION_OPTIONS: IRowActionOption[] = [
  {
    code: LOWCODE_LIST_ACTION_CODES.DETAIL,
    label: '详情',
    defaultButton: DETAIL_ACTION_BUTTON,
  },
  {
    code: LOWCODE_LIST_ACTION_CODES.DIALOG,
    label: '打开弹窗',
    defaultButton: {
      name: '打开弹窗',
      icon: '',
      type: '',
      classify: 'cellButton',
      status: 'primary',
      code: LOWCODE_LIST_ACTION_CODES.DIALOG,
      permissionCode: '',
    },
  },
  ...DEFAULT_ACTION_BUTTONS.map(button => ({
    code: button.code,
    label: button.code === LOWCODE_LIST_ACTION_CODES.EDIT
      ? '编辑'
      : '删除',
    defaultButton: {
      ...button,
      name: button.code === LOWCODE_LIST_ACTION_CODES.EDIT
        ? '编辑'
        : '删除',
    },
  })),
]

const formConfig = computed<ILowcodeListSetting>(() => model.value?.formConfig ?? createDefaultLowcodeListFormConfig())
const actionColumn = computed(() => model.value?.actionColumn ?? {})

function updateActionColumn(patch: Partial<NonNullable<ILowcodeListSchema['actionColumn']>>) {
  updateSchema((draft) => {
    draft.actionColumn = {
      ...(draft.actionColumn ?? {}),
      ...patch,
    }
  })
}
const showSeq = computed(() => formConfig.value.showSeq !== false)
const showCheckbox = computed(() => formConfig.value.showCheckbox ?? 'auto')

function updateFormConfig<K extends keyof ILowcodeListSetting>(key: K, value: ILowcodeListSetting[K]) {
  updateSchema((draft) => {
    draft.formConfig = {
      ...draft.formConfig,
      [key]: value,
    }
  })
}

function setShowCheckbox(value: string | number | boolean | undefined) {
  updateFormConfig('showCheckbox', value as ILowcodeListSetting['showCheckbox'])
}

function updateDataApiKey(value: string | undefined) {
  updateSchema((draft) => {
    draft.dataApiKey = value || undefined
  })
}

const rowActionButtons = computed(() => (formConfig.value.actionButtonList ?? [])
  .filter(button => !button.classify || button.classify === 'cellButton'))
const selectedRowActionCode = ref('')
const selectedRowActionButton = computed(() => rowActionButtons.value
  .find(button => button.code === selectedRowActionCode.value))

const rowApiActions = computed<IRowActionOption[]>(() => (props.apiOptions ?? []).map(api => ({
  code: `api:${api.value}`,
  label: `${api.name || api.label}（接口）`,
  defaultButton: {
    name: api.name || api.label,
    icon: '',
    type: 'custom',
    classify: 'cellButton',
    status: 'primary',
    code: `api:${api.value}`,
    permissionCode: '',
    apiKey: api.value,
  },
})))

const rowActionOptions = computed<IRowActionOption[]>(() => [
  ...ROW_ACTION_OPTIONS,
  ...rowApiActions.value,
])

const availableRowActions = computed(() => rowActionOptions.value
  .filter(option => !rowActionButtons.value.some(button => button.code === option.code)))

watch(() => rowActionButtons.value.map(button => button.code).join('|'), () => {
  if (selectedRowActionCode.value && !selectedRowActionButton.value) {
    selectedRowActionCode.value = ''
  }
})

function getRowActionLabel(button: ILowcodeListActionButton) {
  const option = rowActionOptions.value.find(item => item.code === button.code)

  return button.name?.trim() || option?.label || button.code
}

function addRowAction(option: IRowActionOption) {
  if (!rowActionButtons.value.some(button => button.code === option.code)) {
    const defaultButton = cloneSchema(option.defaultButton)

    if (defaultButton.code === LOWCODE_LIST_ACTION_CODES.DIALOG) {
      defaultButton.dialogKey = props.dialogOptions?.[0]?.value ?? ''
    }

    updateSchema((draft) => {
      draft.formConfig = {
        ...draft.formConfig,
        actionButtonList: [
          ...(draft.formConfig.actionButtonList ?? []),
          defaultButton,
        ],
      }
    })
  }

  selectedRowActionCode.value = option.code
}

function handleAddRowActionCommand(command: string | number | object) {
  const option = rowActionOptions.value.find(item => item.code === String(command))

  if (option) {
    addRowAction(option)
  }
}

function removeRowAction(code: string) {
  updateSchema((draft) => {
    draft.formConfig = {
      ...draft.formConfig,
      actionButtonList: (draft.formConfig.actionButtonList ?? [])
        .filter(button => (button.classify && button.classify !== 'cellButton') || button.code !== code),
    }
  })

  if (selectedRowActionCode.value === code) {
    selectedRowActionCode.value = ''
  }
}

function updateRowActionButton(code: string, patch: Partial<ILowcodeListActionButton>) {
  updateSchema((draft) => {
    const target = (draft.formConfig.actionButtonList ?? [])
      .find(button => (!button.classify || button.classify === 'cellButton') && button.code === code)

    if (target) {
      Object.assign(target, patch)
    }
  })
}

function updateSelectedRowActionApiKey(value?: string) {
  const button = selectedRowActionButton.value
  const prevCode = selectedRowActionCode.value
  const apiKey = value || ''

  if (!button || !prevCode) {
    return
  }

  const prevApi = props.apiOptions?.find(item => item.value === button.apiKey)
  const nextApi = props.apiOptions?.find(item => item.value === apiKey)
  const nextCode = apiKey
    ? `api:${apiKey}`
    : prevCode
  const patch: Partial<ILowcodeListActionButton> = {
    code: nextCode,
    apiKey: apiKey || undefined,
  }

  if (nextApi && (!button.name || button.name === prevApi?.name)) {
    patch.name = nextApi.name || nextApi.label
  }

  updateRowActionButton(prevCode, patch)
  selectedRowActionCode.value = nextCode
}

/* ------------------------------ 工具栏设置 ------------------------------ */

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
    code: LOWCODE_LIST_TOOLBAR_ACTION_CODES.DIALOG,
    label: '打开弹窗',
    showConfirm: false,
    defaultButton: {
      code: LOWCODE_LIST_TOOLBAR_ACTION_CODES.DIALOG,
      name: '打开弹窗',
      icon: 'ep:document',
      type: 'primary',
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

const apiToolbarActions = computed<IToolbarActionOption[]>(() => (props.apiOptions ?? []).map(api => ({
  code: `api:${api.value}`,
  label: `${api.name || api.label}（接口）`,
  showConfirm: false,
  defaultButton: {
    code: `api:${api.value}`,
    name: api.name || api.label,
    icon: 'ep:connection',
    type: 'primary',
    apiKey: api.value,
  },
})))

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

const toolbarButtons = computed(() => model.value?.toolbarButtons ?? [])
const toolbarTools = computed(() => model.value?.toolbarTools ?? [])

const selectedToolbarGroup = ref<TToolbarGroup>('buttons')
const selectedToolbarCode = ref('')
const draggingGroup = ref<TToolbarGroup | ''>('')
const draggingCode = ref('')
const dragOverGroup = ref<TToolbarGroup | ''>('')
const dragOverCode = ref('')

const selectedToolbarButton = computed(() => findToolbarButton(selectedToolbarGroup.value, selectedToolbarCode.value))
const selectedToolbarAction = computed(() => toolbarActions(selectedToolbarGroup.value)
  .find(action => action.code === selectedToolbarCode.value))
const availableButtonActions = computed(() => [
  ...TOOLBAR_ACTIONS,
  ...apiToolbarActions.value,
]
  .filter(action => !isToolbarEnabled('buttons', action.code)))
const availableToolActions = computed(() => TOOLBAR_TOOL_ACTIONS.filter(action => !isToolbarEnabled('tools', action.code)))

watch(activeTab, (tab) => {
  if (tab !== 'toolbar' || selectedToolbarCode.value) {
    return
  }

  const firstButton = toolbarButtons.value[0]

  if (firstButton) {
    selectToolbarButton('buttons', firstButton.code)
    return
  }

  const firstTool = toolbarTools.value[0]

  if (firstTool) {
    selectToolbarButton('tools', firstTool.code)
  }
})

function toolbarList(group: TToolbarGroup): ILowcodeListToolbarButton[] {
  return group === 'buttons'
    ? toolbarButtons.value
    : toolbarTools.value
}

function setToolbarList(group: TToolbarGroup, items: ILowcodeListToolbarButton[]) {
  updateSchema((draft) => {
    if (group === 'buttons') {
      draft.toolbarButtons = items
    }
    else {
      draft.toolbarTools = items
    }
  })
}

function toolbarActions(group: TToolbarGroup): IToolbarActionOption[] {
  return group === 'buttons'
    ? [
        ...TOOLBAR_ACTIONS,
        ...apiToolbarActions.value,
      ]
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
    const defaultButton = cloneSchema(action.defaultButton)

    if (group === 'buttons' && defaultButton.code === LOWCODE_LIST_TOOLBAR_ACTION_CODES.DIALOG) {
      defaultButton.dialogKey = props.dialogOptions?.[0]?.value ?? ''
    }

    setToolbarList(group, [
      ...toolbarList(group),
      defaultButton,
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
  updateSchema((draft) => {
    const list = group === 'buttons'
      ? draft.toolbarButtons
      : draft.toolbarTools
    const target = (list ?? []).find(button => button.code === code)

    if (target) {
      Object.assign(target, patch)
    }
  })
}

function updateSelectedToolbarButton(patch: Partial<ILowcodeListToolbarButton>) {
  if (selectedToolbarCode.value) {
    updateToolbarButton(selectedToolbarGroup.value, selectedToolbarCode.value, patch)
  }
}

function updateSelectedToolbarApiKey(value?: string) {
  const button = selectedToolbarButton.value
  const prevCode = selectedToolbarCode.value
  const apiKey = value || ''

  if (!button || !prevCode) {
    return
  }

  const prevApi = props.apiOptions?.find(item => item.value === button.apiKey)
  const nextApi = props.apiOptions?.find(item => item.value === apiKey)
  const nextCode = apiKey
    ? `api:${apiKey}`
    : prevCode
  const patch: Partial<ILowcodeListToolbarButton> = {
    code: nextCode,
    apiKey: apiKey || undefined,
  }

  if (nextApi && (!button.name || button.name === prevApi?.name)) {
    patch.name = nextApi.name || nextApi.label
  }

  updateToolbarButton(selectedToolbarGroup.value, prevCode, patch)
  selectedToolbarCode.value = nextCode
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
</script>

<template>
  <div class="lowcode-setting-panel">
    <el-tabs v-model="activeTab" class="lowcode-setting-panel__tabs">
      <el-tab-pane label="字段设置" name="fields">
        <div class="setting-section">
          <div class="setting-section__head">
            <span class="setting-section__title">字段列表</span>
            <div class="setting-section__actions">
              <span class="setting-hint">拖拽排序，点击字段编辑</span>
              <el-button link type="primary" size="small" :disabled="!formSchema" @click="resetColumnsFromForm">
                按表单重置
              </el-button>
            </div>
          </div>
          <div class="field-list">
            <div v-if="listColumns.length === 0" class="setting-empty">
              表单暂无字段
            </div>
            <el-popover
              v-for="column in listColumns"
              :key="column.field"
              :visible="editingField === column.field"
              placement="right-start"
              :width="280"
              :persistent="false"
            >
              <template #reference>
                <div
                  class="field-row"
                  :class="{
                    'is-selected': column.field === editingField,
                    'is-dragging': column.field === draggingField,
                    'is-drag-over': column.field === dragOverField,
                  }"
                  draggable="true"
                  @click.stop="toggleFieldPopover(column.field)"
                  @dragstart="handleFieldDragStart($event, column.field)"
                  @dragover="handleFieldDragOver($event, column.field)"
                  @drop.prevent="handleFieldDrop(column.field)"
                  @dragend="handleFieldDragEnd"
                >
                  <Icon icon="ep:rank" class="field-row__drag" />
                  <el-checkbox
                    :model-value="column.visible !== false"
                    @click.stop
                    @change="(value: string | number | boolean) => updateColumn(column.field, { visible: Boolean(value) })"
                  />
                  <span class="field-row__title">{{ column.title || column.field }}</span>
                  <span class="field-row__field">{{ column.field }}</span>
                  <span v-if="isQueryField(column.field)" class="field-row__tag">查询</span>
                  <span v-if="column.fixed" class="field-row__tag field-row__tag--fixed">
                    {{ column.fixed === 'left' ? '左固定' : '右固定' }}
                  </span>
                </div>
              </template>
              <div class="field-popover">
                <div class="field-popover__head">
                  <span class="field-popover__title">{{ column.title || column.field }}</span>
                  <span class="setting-hint">{{ column.field }}</span>
                </div>
                <div class="setting-fields">
                  <div class="setting-field">
                    <span class="setting-field__label">列标题</span>
                    <div class="setting-field__control">
                      <el-input
                        :model-value="column.title"
                        placeholder="列标题"
                        @update:model-value="(value: string) => updateColumn(column.field, { title: value })"
                      />
                    </div>
                  </div>
                  <div class="setting-field">
                    <span class="setting-field__label">列宽（px）</span>
                    <div class="setting-field__control">
                      <el-input-number
                        :model-value="getColumnWidth(column)"
                        :min="60"
                        :max="600"
                        :step="10"
                        controls-position="right"
                        placeholder="自动"
                        @update:model-value="(value: string | number | null | undefined) => updateColumnWidth(column.field, value)"
                      />
                    </div>
                  </div>
                  <div class="setting-field setting-field--switch">
                    <span class="setting-field__label">显示列</span>
                    <div class="setting-field__control">
                      <el-switch
                        :model-value="column.visible !== false"
                        @update:model-value="(value: string | number | boolean) => updateColumn(column.field, { visible: Boolean(value) })"
                      />
                    </div>
                  </div>
                  <div class="setting-field setting-field--switch">
                    <span class="setting-field__label">查询条件</span>
                    <div class="setting-field__control">
                      <el-switch
                        :model-value="isQueryField(column.field)"
                        :disabled="!canQueryColumn(column)"
                        @update:model-value="(value: string | number | boolean) => setColumnSearch(column.field, Boolean(value))"
                      />
                    </div>
                  </div>
                  <div v-if="isQueryField(column.field)" class="setting-field setting-field--switch">
                    <span class="setting-field__label">查询折叠</span>
                    <div class="setting-field__control">
                      <el-switch
                        :model-value="isSearchFolding(column.field)"
                        @update:model-value="(value: string | number | boolean) => setSearchFolding(column.field, Boolean(value))"
                      />
                    </div>
                  </div>
                  <div class="setting-field">
                    <span class="setting-field__label">固定列</span>
                    <div class="setting-field__control">
                      <el-select
                        :model-value="column.fixed ?? ''"
                        placeholder="不固定"
                        @update:model-value="(value: string) => updateColumn(column.field, { fixed: value as ILowcodeListColumn['fixed'] })"
                      >
                        <el-option
                          v-for="item in COLUMN_FIXED_OPTIONS"
                          :key="item.value"
                          :label="item.label"
                          :value="item.value"
                        />
                      </el-select>
                    </div>
                  </div>
                  <div v-if="!canQueryColumn(column)" class="setting-hint setting-field__hint">
                    当前控件不支持作为查询条件
                  </div>
                </div>
              </div>
            </el-popover>
          </div>
        </div>
      </el-tab-pane>

      <el-tab-pane label="参数设置" name="params">
        <div class="setting-section">
          <div class="setting-section__title">
            列表参数
          </div>
          <div class="setting-fields">
            <div class="setting-field">
              <span class="setting-field__label">数据接口</span>
              <div class="setting-field__control">
                <el-select
                  :model-value="model.dataApiKey ?? ''"
                  clearable
                  placeholder="内置数据接口"
                  @update:model-value="(value: string | undefined) => updateDataApiKey(value)"
                >
                  <el-option
                    v-for="item in apiOptions ?? []"
                    :key="item.value"
                    :label="item.label"
                    :value="item.value"
                  />
                </el-select>
              </div>
            </div>
            <div class="setting-field setting-field--switch">
              <span class="setting-field__label">显示序号</span>
              <div class="setting-field__control">
                <el-switch
                  :model-value="showSeq"
                  @update:model-value="(value: string | number | boolean) => updateFormConfig('showSeq', Boolean(value))"
                />
              </div>
            </div>
            <div class="setting-field">
              <span class="setting-field__label">批量操作</span>
              <div class="setting-field__control">
                <el-select
                  :model-value="showCheckbox"
                  @update:model-value="setShowCheckbox"
                >
                  <el-option
                    v-for="item in SHOW_CHECKBOX_OPTIONS"
                    :key="String(item.value)"
                    :label="item.label"
                    :value="item.value"
                  />
                </el-select>
              </div>
            </div>
          </div>
        </div>

        <div class="setting-section">
          <div class="setting-section__head">
            <span class="setting-section__title">行操作按钮</span>
            <div class="setting-section__actions">
              <el-dropdown
                trigger="click"
                :disabled="availableRowActions.length === 0"
                @command="(command: string | number | object) => handleAddRowActionCommand(command)"
              >
                <el-button size="small" type="primary" plain :disabled="availableRowActions.length === 0">
                  <template #icon>
                    <Icon icon="ep:plus" />
                  </template>
                  按钮
                </el-button>
                <template #dropdown>
                  <el-dropdown-menu>
                    <el-dropdown-item
                      v-for="option in availableRowActions"
                      :key="option.code"
                      :command="option.code"
                    >
                      {{ option.label }}
                    </el-dropdown-item>
                  </el-dropdown-menu>
                </template>
              </el-dropdown>
            </div>
          </div>
          <div class="row-action-preview">
            <span v-if="rowActionButtons.length === 0" class="setting-empty">暂无</span>
            <el-popover
              v-for="button in rowActionButtons"
              :key="button.code"
              :visible="selectedRowActionCode === button.code"
              placement="bottom-start"
              :width="320"
              :persistent="false"
            >
              <template #reference>
                <div
                  class="toolbar-item row-action-item"
                  :class="{ 'is-selected': selectedRowActionCode === button.code }"
                  @click.stop="toggleRowActionPopover(button.code)"
                >
                  <el-button link size="small" :type="button.status || undefined">
                    {{ getRowActionLabel(button) }}
                  </el-button>
                </div>
              </template>
              <div class="row-action-popover">
                <div class="setting-detail__head">
                  <span class="setting-detail__title">
                    {{ getRowActionLabel(button) }} · 按钮属性
                  </span>
                  <el-button link type="danger" size="small" @click="removeRowAction(button.code)">
                    从操作列移除
                  </el-button>
                </div>
                <div class="setting-fields">
                  <div class="setting-field">
                    <span class="setting-field__label">按钮名称</span>
                    <div class="setting-field__control">
                      <el-input
                        :model-value="button.name ?? ''"
                        placeholder="按钮名称"
                        @update:model-value="(value: string) => updateRowActionButton(button.code, { name: value })"
                      />
                    </div>
                  </div>
                  <div class="setting-field">
                    <span class="setting-field__label">按钮样式</span>
                    <div class="setting-field__control">
                      <el-select
                        :model-value="button.status ?? ''"
                        @update:model-value="(value: string) => updateRowActionButton(button.code, { status: value })"
                      >
                        <el-option
                          v-for="item in TOOLBAR_BUTTON_TYPES"
                          :key="item.value"
                          :label="item.label"
                          :value="item.value"
                        />
                      </el-select>
                    </div>
                  </div>
                  <div class="setting-field">
                    <span class="setting-field__label">权限码</span>
                    <div class="setting-field__control">
                      <el-input
                        :model-value="button.permissionCode ?? ''"
                        clearable
                        placeholder="无权限限制"
                        @update:model-value="(value: string) => updateRowActionButton(button.code, { permissionCode: value })"
                      />
                    </div>
                  </div>
                  <div
                    v-if="button.code === LOWCODE_LIST_ACTION_CODES.DIALOG"
                    class="setting-field"
                  >
                    <span class="setting-field__label">选择弹窗</span>
                    <div class="setting-field__control">
                      <el-select
                        :model-value="button.dialogKey ?? ''"
                        clearable
                        filterable
                        :placeholder="dialogOptions?.length ? '请选择弹窗' : '请先在弹窗设计新增弹窗'"
                        @update:model-value="(value: string | undefined) => updateRowActionButton(button.code, { dialogKey: value ?? '' })"
                      >
                        <el-option
                          v-for="item in dialogOptions ?? []"
                          :key="item.value"
                          :label="item.label"
                          :value="item.value"
                        />
                      </el-select>
                    </div>
                  </div>
                  <div
                    v-if="button.apiKey || button.code.startsWith('api:')"
                    class="setting-field"
                  >
                    <span class="setting-field__label">调用接口</span>
                    <div class="setting-field__control">
                      <el-select
                        :model-value="button.apiKey ?? ''"
                        clearable
                        filterable
                        placeholder="请选择接口"
                        @update:model-value="(value: string | undefined) => updateSelectedRowActionApiKey(value)"
                      >
                        <el-option
                          v-for="item in apiOptions ?? []"
                          :key="item.value"
                          :label="item.label"
                          :value="item.value"
                        />
                      </el-select>
                    </div>
                  </div>
                  <div
                    v-if="button.apiKey || button.code.startsWith('api:')"
                    class="setting-field"
                  >
                    <span class="setting-field__label">确认文案</span>
                    <div class="setting-field__control">
                      <el-input
                        :model-value="button.confirmText ?? ''"
                        placeholder="可选，执行前确认"
                        @update:model-value="(value: string) => updateRowActionButton(button.code, { confirmText: value })"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </el-popover>
          </div>
          <div class="setting-hint setting-field__hint">
            配置操作列按钮，可添加内置动作或接口按钮
          </div>
        </div>

        <div class="setting-section">
          <div class="setting-section__title">
            操作列属性
          </div>
          <div class="setting-fields">
            <div class="setting-field">
              <span class="setting-field__label">列标题</span>
              <div class="setting-field__control">
                <el-input
                  :model-value="actionColumn.title ?? ''"
                  placeholder="操作"
                  @update:model-value="(value: string) => updateActionColumn({ title: value })"
                />
              </div>
            </div>
            <div class="setting-field">
              <span class="setting-field__label">列宽（px）</span>
              <div class="setting-field__control">
                <el-input-number
                  :model-value="actionColumn.width"
                  :min="60"
                  :max="600"
                  :step="10"
                  controls-position="right"
                  placeholder="自动"
                  @update:model-value="(value: string | number | null | undefined) => updateActionColumn({ width: typeof value === 'number' ? value : undefined })"
                />
              </div>
            </div>
            <div class="setting-field">
              <span class="setting-field__label">固定位置</span>
              <div class="setting-field__control">
                <el-select
                  :model-value="actionColumn.fixed ?? 'right'"
                  @update:model-value="(value: string) => updateActionColumn({ fixed: value as NonNullable<ILowcodeListSchema['actionColumn']>['fixed'] })"
                >
                  <el-option label="不固定" value="" />
                  <el-option label="左侧固定" value="left" />
                  <el-option label="右侧固定" value="right" />
                </el-select>
              </div>
            </div>
          </div>
        </div>
      </el-tab-pane>

      <el-tab-pane label="工具栏设置" name="toolbar">
        <div class="setting-section">
          <div class="setting-section__head">
            <span class="setting-section__title">顶部工具栏</span>
            <div class="setting-section__actions">
              <el-dropdown
                trigger="click"
                :disabled="availableButtonActions.length === 0"
                @command="(command: string | number | object) => handleAddToolbarCommand('buttons', command)"
              >
                <el-button size="small" type="primary" plain :disabled="availableButtonActions.length === 0">
                  <template #icon>
                    <Icon icon="ep:plus" />
                  </template>
                  按钮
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
                  工具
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

          <div class="toolbar-preview">
            <div class="toolbar-preview__group">
              <div class="toolbar-preview__label">
                左侧按钮
              </div>
              <div class="toolbar-preview__items">
                <span v-if="toolbarButtons.length === 0" class="setting-empty">暂无</span>
                <div
                  v-for="button in toolbarButtons"
                  :key="button.code"
                  class="toolbar-item"
                  :class="{
                    'is-selected': selectedToolbarGroup === 'buttons' && button.code === selectedToolbarCode,
                    'is-dragging': draggingGroup === 'buttons' && button.code === draggingCode,
                    'is-drag-over': dragOverGroup === 'buttons' && button.code === dragOverCode,
                  }"
                  draggable="true"
                  @click="selectToolbarButton('buttons', button.code)"
                  @dragstart="handleToolbarDragStart($event, 'buttons', button.code)"
                  @dragover="handleToolbarDragOver($event, 'buttons', button.code)"
                  @drop.prevent="handleToolbarDrop('buttons', button.code)"
                  @dragend="handleToolbarDragEnd"
                >
                  <el-button size="small" :type="button.type || undefined" :plain="button.plain === true">
                    <template v-if="button.icon" #icon>
                      <Icon :icon="button.icon" />
                    </template>
                    {{ button.name || '未命名' }}
                  </el-button>
                </div>
              </div>
            </div>
            <div class="toolbar-preview__group">
              <div class="toolbar-preview__label">
                右侧工具
              </div>
              <div class="toolbar-preview__items">
                <span v-if="toolbarTools.length === 0" class="setting-empty">暂无</span>
                <div
                  v-for="tool in toolbarTools"
                  :key="tool.code"
                  class="toolbar-item"
                  :class="{
                    'is-selected': selectedToolbarGroup === 'tools' && tool.code === selectedToolbarCode,
                    'is-dragging': draggingGroup === 'tools' && tool.code === draggingCode,
                    'is-drag-over': dragOverGroup === 'tools' && tool.code === dragOverCode,
                  }"
                  draggable="true"
                  @click="selectToolbarButton('tools', tool.code)"
                  @dragstart="handleToolbarDragStart($event, 'tools', tool.code)"
                  @dragover="handleToolbarDragOver($event, 'tools', tool.code)"
                  @drop.prevent="handleToolbarDrop('tools', tool.code)"
                  @dragend="handleToolbarDragEnd"
                >
                  <el-button size="small" :type="tool.type || undefined" :aria-label="tool.name" circle>
                    <Icon v-if="tool.icon" :icon="tool.icon" />
                    <span v-else>{{ tool.name || '未命名' }}</span>
                  </el-button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div v-if="selectedToolbarButton" class="setting-detail">
          <div class="setting-detail__head">
            <span class="setting-detail__title">
              {{ selectedToolbarAction?.label ?? selectedToolbarButton.name ?? selectedToolbarButton.code }} · {{ selectedToolbarGroup === 'tools' ? '工具属性' : '按钮属性' }}
            </span>
            <el-button link type="danger" size="small" @click="removeSelectedToolbarButton">
              从工具栏移除
            </el-button>
          </div>
          <div class="setting-fields">
            <div class="setting-field">
              <span class="setting-field__label">{{ selectedToolbarGroup === 'tools' ? '工具名称' : '按钮名称' }}</span>
              <div class="setting-field__control">
                <el-input
                  :model-value="selectedToolbarButton.name"
                  :placeholder="selectedToolbarGroup === 'tools' ? '工具名称' : '按钮名称'"
                  @update:model-value="(value: string) => updateSelectedToolbarButton({ name: value })"
                />
              </div>
            </div>
            <div class="setting-field">
              <span class="setting-field__label">按钮样式</span>
              <div class="setting-field__control">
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
            </div>
            <div class="setting-field setting-field--switch">
              <span class="setting-field__label">朴素按钮</span>
              <div class="setting-field__control">
                <el-switch
                  :model-value="selectedToolbarButton.plain === true"
                  @update:model-value="(value: string | number | boolean) => updateSelectedToolbarButton({ plain: Boolean(value) })"
                />
              </div>
            </div>
            <div class="setting-field">
              <span class="setting-field__label">权限码</span>
              <div class="setting-field__control">
                <el-input
                  :model-value="selectedToolbarButton.permissionCode ?? ''"
                  clearable
                  placeholder="无权限限制"
                  @update:model-value="(value: string) => updateSelectedToolbarButton({ permissionCode: value })"
                />
              </div>
            </div>
            <div v-if="selectedToolbarButton.code === LOWCODE_LIST_TOOLBAR_ACTION_CODES.DIALOG" class="setting-field">
              <span class="setting-field__label">选择弹窗</span>
              <div class="setting-field__control">
                <el-select
                  :model-value="selectedToolbarButton.dialogKey ?? ''"
                  clearable
                  filterable
                  :placeholder="dialogOptions?.length ? '请选择弹窗' : '请先在弹窗设计新增弹窗'"
                  @update:model-value="(value: string | undefined) => updateSelectedToolbarButton({ dialogKey: value ?? '' })"
                >
                  <el-option
                    v-for="item in dialogOptions ?? []"
                    :key="item.value"
                    :label="item.label"
                    :value="item.value"
                  />
                </el-select>
              </div>
            </div>
            <div v-if="selectedToolbarButton.apiKey || selectedToolbarButton.code.startsWith('api:')" class="setting-field">
              <span class="setting-field__label">调用接口</span>
              <div class="setting-field__control">
                <el-select
                  :model-value="selectedToolbarButton.apiKey ?? ''"
                  clearable
                  filterable
                  placeholder="请选择接口"
                  @update:model-value="(value: string | undefined) => updateSelectedToolbarApiKey(value)"
                >
                  <el-option
                    v-for="item in apiOptions ?? []"
                    :key="item.value"
                    :label="item.label"
                    :value="item.value"
                  />
                </el-select>
              </div>
            </div>
            <div v-if="selectedToolbarAction?.showConfirm" class="setting-field">
              <span class="setting-field__label">确认文案</span>
              <div class="setting-field__control">
                <el-input
                  :model-value="selectedToolbarButton.confirmText ?? ''"
                  placeholder="支持 {count} 占位符"
                  @update:model-value="(value: string) => updateSelectedToolbarButton({ confirmText: value })"
                />
              </div>
            </div>
          </div>
        </div>
        <div v-else class="setting-hint">
          点击上方按钮或工具编辑属性，拖拽调整同组顺序
        </div>
      </el-tab-pane>
    </el-tabs>
  </div>
</template>

<style scoped>
.lowcode-setting-panel {
  display: flex;
  flex-shrink: 0;
  flex-direction: column;

  width: 340px;
  height: 600px;

  border: 1px solid var(--el-border-color-light);
  border-radius: 4px;
  overflow: hidden;
}

.lowcode-setting-panel__tabs {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}

.lowcode-setting-panel__tabs :deep(.el-tabs__header) {
  margin: 0;
  padding: 0 8px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.lowcode-setting-panel__tabs :deep(.el-tabs__content) {
  flex: 1;
  min-height: 0;
  padding: 10px 12px;
  overflow: auto;
}

.lowcode-setting-panel__tabs :deep(.el-tab-pane) {
  min-height: 100%;
}

.setting-section + .setting-section {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--el-border-color-lighter);
}

.setting-section__head {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.setting-section__title {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.setting-section__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  align-items: center;
}

.setting-hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.setting-empty {
  padding: 14px 0;
  font-size: 12px;
  text-align: center;
  color: var(--el-text-color-placeholder);
}

.field-list {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
}

.field-row {
  position: relative;
  display: flex;
  gap: 6px;
  align-items: center;

  padding: 6px 8px;

  cursor: pointer;
  border-bottom: 1px solid var(--el-border-color-extra-light);
  transition: background-color 0.15s;
}

.field-row:last-child {
  border-bottom: none;
}

.field-row:hover {
  background: var(--el-fill-color-light);
}

.field-row.is-selected {
  background: var(--el-color-primary-light-9);
}

.field-row.is-dragging {
  opacity: 0.4;
}

.field-row.is-drag-over::before {
  content: '';

  position: absolute;
  top: 0;
  right: 0;
  left: 0;

  height: 2px;
  background: var(--el-color-primary);
}

.field-row__drag {
  flex-shrink: 0;
  color: var(--el-text-color-placeholder);
  cursor: grab;
}

.field-row__title {
  overflow: hidden;
  flex: 0 1 auto;
  font-size: 13px;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--el-text-color-primary);
}

.field-row__field {
  overflow: hidden;

  flex: 1 1 0;

  min-width: 0;
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--el-text-color-secondary);
}

.field-row__tag {
  flex-shrink: 0;
  padding: 0 6px;
  font-size: 11px;
  line-height: 18px;
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
  border-radius: 8px;
}

.field-row__tag--fixed {
  color: var(--el-color-warning);
  background: var(--el-color-warning-light-9);
}

.field-popover__head {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}

.field-popover__title {
  overflow: hidden;
  font-size: 13px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--el-text-color-primary);
}

.setting-detail {
  margin-top: 12px;
  padding: 10px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
  background: var(--el-fill-color-lighter);
}

.setting-detail__head {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.setting-detail__title {
  overflow: hidden;
  font-size: 12px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--el-text-color-primary);
}

.setting-fields {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.setting-field {
  display: flex;
  gap: 10px;
  align-items: center;
  min-width: 0;
}

.setting-field__label {
  flex: 0 0 72px;
  font-size: 12px;
  line-height: 1.4;
  color: var(--el-text-color-secondary);
}

.setting-field__control {
  display: flex;
  flex: 1;
  align-items: center;
  min-width: 0;
}

.setting-field--switch .setting-field__control {
  justify-content: flex-end;
}

.setting-field__hint {
  padding-left: 82px;
}

.setting-field__control :deep(.el-select),
.setting-field__control :deep(.el-input),
.setting-field__control :deep(.el-input-number) {
  width: 100%;
}

.row-action-preview {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  min-height: 28px;
  margin-bottom: 8px;
}

.toolbar-preview {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 8px 10px;
  border: 1px dashed var(--el-border-color);
  border-radius: 4px;
}

.toolbar-preview__group {
  display: flex;
  gap: 8px;
  align-items: flex-start;
}

.toolbar-preview__label {
  flex-shrink: 0;
  width: 56px;
  padding-top: 4px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.toolbar-preview__items {
  display: flex;
  flex: 1;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  min-height: 28px;
  min-width: 0;
}

.toolbar-item {
  position: relative;
  display: inline-flex;
  cursor: grab;
  border-radius: 4px;
  transition: opacity 0.15s;
}

.toolbar-item.is-selected {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 2px;
}

.toolbar-item.is-dragging {
  opacity: 0.4;
}

.toolbar-item.is-drag-over::before {
  content: '';

  position: absolute;
  top: 2px;
  bottom: 2px;
  left: -4px;

  width: 2px;
  border-radius: 1px;
  background: var(--el-color-primary);
}
</style>
