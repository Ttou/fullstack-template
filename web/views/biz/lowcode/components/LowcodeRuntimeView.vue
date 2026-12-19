<script setup lang="ts">
import type { VxeFormItemProps } from 'vxe-pc-ui'
import type { VxeGridProps, VxeGridPropTypes } from 'vxe-table'
/**
 * 低代码数据运行态：按表单 / 列表设计渲染查询、表格与新增编辑表单。
 *
 * 列表查询 / 新增 / 编辑 / 删除全部走通用低代码数据接口，字段校验由表单配置与服务端共同完成。
 */
import type { IPermissionEnum } from '~shared/enums'
import type { ILowcodeDialogDefinition, ILowcodeFormSchema, ILowcodeFormValue, ILowcodeListSchema, ILowcodeListToolbarButton, ILowcodePageApiConfig, ILowcodePageDialogConfig } from '~shared/types'
import { Icon } from '@iconify/vue'
import { useFullscreen } from '@vueuse/core'
import { ElButton, ElMessage, ElMessageBox, ElNotification } from 'element-plus'
import { computed, h, provide, ref, watch } from 'vue'
import VxeFormView from 'vxe-design/es/form-view'
import { PermissionEnum } from '~shared/enums'
import {
  createDefaultLowcodeListToolbarButtons,
  createDefaultLowcodeListToolbarTools,
  createEmptyLowcodeFormSchema,
  createEmptyLowcodeListSchema,
  createEmptyLowcodePageApiConfig,
  createLowcodeFormDefaultData,
  createLowcodeFormViewOptions,
  flattenLowcodeWidgets,
  formatLowcodeWidgetValue,
  LOWCODE_LIST_ACTION_CODES,
  LOWCODE_LIST_TOOLBAR_ACTION_CODES,
  LOWCODE_LIST_TOOLBAR_TOOL_CODES,
  LOWCODE_WIDGET_NAMES,
  normalizeLowcodeApiListResult,
  normalizeLowcodeFormData,
  pickLowcodeFormData,
  resolveLowcodeFormSchemaSpans,
  syncLowcodeListSchemaWithForm,
} from '~shared/utils'
import { hasPermission } from '~web/directives'
import { createGridPagerConfig } from '~web/utils'
import { createLowcodeApiRuntimeContext, LOWCODE_API_CONTEXT_KEY, runLowcodeApi } from '../api-runtime'

defineOptions({
  name: 'LowcodeRuntimeView',
})

const props = defineProps<{
  designId?: string
  designKey?: string
}>()

const emit = defineEmits<{
  loaded: [designName: string]
}>()

interface IGridInstance {
  commitProxy: (code: string, ...args: unknown[]) => Promise<unknown>
  showColumn?: (field: string) => void
  hideColumn?: (field: string) => void
  print?: (options?: Record<string, unknown>) => Promise<unknown>
}

interface IFormViewInstance {
  validate: () => Promise<Record<string, unknown> | void>
}

type TRowActionStatus = 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'default'

interface IRowActionMeta {
  code: string
  label: string
  status: TRowActionStatus
  permissionCode: string
  apiKey?: string
  dialogKey?: string
  confirmText?: string
}

const ROW_ACTION_STATUSES = new Set<string>([
  'primary',
  'success',
  'warning',
  'danger',
  'info',
  'default',
])

function normalizeRowActionStatus(value: string | undefined, fallback: TRowActionStatus): TRowActionStatus {
  return value && ROW_ACTION_STATUSES.has(value)
    ? value as TRowActionStatus
    : fallback
}

const ROW_ACTION_META: Record<string, Omit<IRowActionMeta, 'code'>> = {
  [LOWCODE_LIST_ACTION_CODES.DETAIL]: {
    label: '详情',
    status: 'primary',
    permissionCode: '',
  },
  [LOWCODE_LIST_ACTION_CODES.DIALOG]: {
    label: '打开弹窗',
    status: 'primary',
    permissionCode: '',
  },
  [LOWCODE_LIST_ACTION_CODES.EDIT]: {
    label: '编辑',
    status: 'primary',
    permissionCode: PermissionEnum.LOWCODE_RECORD_UPDATE,
  },
  [LOWCODE_LIST_ACTION_CODES.DELETE]: {
    label: '删除',
    status: 'danger',
    permissionCode: PermissionEnum.LOWCODE_RECORD_REMOVE,
  },
}

const loading = ref(true)
const loadError = ref('')
const activeDesignId = ref('')
const activeDesignKey = ref('')
const designName = ref('')
const apiConfig = ref<ILowcodePageApiConfig>(createEmptyLowcodePageApiConfig())
const dialogConfig = ref<ILowcodePageDialogConfig | null>(null)
const listSchema = ref<ILowcodeListSchema>(createEmptyLowcodeListSchema())
const formSchema = ref<ILowcodeFormSchema>(createEmptyLowcodeFormSchema())
const gridRef = ref<IGridInstance>()
const formViewRef = ref<IFormViewInstance>()
const gridKey = ref(0)

const recordDialogVisible = ref(false)
const recordSaving = ref(false)
const detailDialogVisible = ref(false)
const detailRow = ref<Record<string, unknown> | null>(null)
const activeDialog = ref<ILowcodeDialogDefinition | null>(null)
const designDialogVisible = ref(false)
const designDialogFormData = ref<ILowcodeFormValue>({})
const editingId = ref('')
const formData = ref<ILowcodeFormValue>({})

const selectedRows = ref<Record<string, unknown>[]>([])
const removingId = ref('')
const rowActionBusyId = ref('')
const rowActionBusyCode = ref('')
const deletingSelected = ref(false)
const toolbarBusyCode = ref('')
const toolbarToolBusyCode = ref('')
const hiddenColumnFields = ref<Record<string, boolean>>({})
const { toggle: toggleFullscreen } = useFullscreen()

const searchFormData = ref<Record<string, unknown>>({})

provide(LOWCODE_API_CONTEXT_KEY, createLowcodeApiRuntimeContext({
  getConfig: () => apiConfig.value,
  getDesignId: () => activeDesignId.value,
  getDesignKey: () => activeDesignKey.value,
}))

const resolvedFormSchema = computed(() => resolveLowcodeFormSchemaSpans(formSchema.value))
const formOptions = computed(() => createLowcodeFormViewOptions(resolvedFormSchema.value.formConfig))

const designDialogSchema = computed<ILowcodeFormSchema>(() => resolveLowcodeFormSchemaSpans(
  activeDialog.value?.schema ?? createEmptyLowcodeFormSchema(),
))
const designDialogFormOptions = computed(() => createLowcodeFormViewOptions(designDialogSchema.value.formConfig))

const detailEntries = computed(() => {
  const row = detailRow.value

  if (!row) {
    return []
  }

  return flattenLowcodeWidgets(formSchema.value)
    .filter(widget => Boolean(widget.field))
    .map(widget => ({
      field: widget.field,
      title: widget.title || widget.field,
      span: widget.name === LOWCODE_WIDGET_NAMES.TEXTAREA
        ? 2
        : 1,
      value: formatLowcodeWidgetValue(widget, row[widget.field]),
    }))
})

const defaultPageInfo = {
  page: 1,
  pageSize: 20,
}

const DEFAULT_MIN_COLUMN_WIDTH = 120

function resolveMinColumnWidth(width?: string | number) {
  const parsed = typeof width === 'number'
    ? width
    : Number.parseFloat(width ?? '')

  return Number.isFinite(parsed)
    ? Math.max(parsed, DEFAULT_MIN_COLUMN_WIDTH)
    : DEFAULT_MIN_COLUMN_WIDTH
}

function canUsePermission(permissionCode?: string): boolean {
  return !permissionCode || hasPermission(permissionCode as IPermissionEnum)
}

function cleanFilters(form: Record<string, unknown> | undefined) {
  return Object.fromEntries(
    Object.entries(form ?? {}).filter(([, value]) => value !== undefined && value !== null && value !== ''),
  )
}

const toolbarButtons = computed<ILowcodeListToolbarButton[]>(() => {
  const configured = listSchema.value.toolbarButtons ?? createDefaultLowcodeListToolbarButtons()

  return configured.filter(button => canUsePermission(button.permissionCode))
})

const toolbarTools = computed<ILowcodeListToolbarButton[]>(() => {
  const configured = listSchema.value.toolbarTools ?? createDefaultLowcodeListToolbarTools()

  return configured.filter(tool => canUsePermission(tool.permissionCode))
})

const configurableColumns = computed(() => (listSchema.value.listColumns ?? [])
  .filter(column => column.visible !== false))

const selectedIds = computed(() => selectedRows.value
  .map(row => row.id)
  .filter((id): id is string => typeof id === 'string' && Boolean(id)))

const hasBatchDelete = computed(() => toolbarButtons.value
  .some(button => button.code === LOWCODE_LIST_TOOLBAR_ACTION_CODES.DELETE_SELECTED))

const showSelection = computed(() => {
  const setting = listSchema.value.formConfig?.showCheckbox

  if (setting === true) {
    return true
  }

  return setting !== false && hasBatchDelete.value
})

watch(() => listSchema.value.searchItems, (items) => {
  const next: Record<string, unknown> = {}

  for (const item of items ?? []) {
    next[item.field] = null
  }

  searchFormData.value = next
}, { immediate: true })

const searchFormConfig = computed(() => {
  const searchItems = listSchema.value.searchItems ?? []

  if (searchItems.length === 0) {
    return undefined
  }

  const items: VxeFormItemProps[] = searchItems.map(item => ({
    field: item.field,
    title: item.title,
    folding: item.folding,
    collapseNode: item.collapseNode,
    itemRender: item.itemRender,
  }))

  items.push({
    field: 'active',
    title: '',
    folding: false,
    collapseNode: searchItems.some(item => item.folding),
    itemRender: {
      name: 'VxeButtonGroup',
      options: [
        {
          content: '查询',
          icon: 'vxe-icon-search',
          status: 'primary',
          type: 'submit',
        },
        { content: '重置', icon: 'vxe-icon-repeat', type: 'reset' },
      ],
    },
  })

  return {
    data: searchFormData.value,
    items,
  }
})

const gridColumns = computed<VxeGridPropTypes.Columns>(() => {
  const schema = listSchema.value
  const columns: VxeGridPropTypes.Columns = []
  const rowBusyId = removingId.value
  const batchBusy = deletingSelected.value

  if (showSelection.value) {
    columns.push({
      type: 'checkbox',
      width: 48,
      fixed: 'left',
      align: 'center',
      headerAlign: 'center',
    })
  }

  if (schema.formConfig?.showSeq) {
    columns.push({
      type: 'seq',
      field: '_seq',
      title: '序号',
      fixed: 'left',
      width: 70,
      align: 'center',
      headerAlign: 'center',
    })
  }

  for (const column of schema.listColumns ?? []) {
    columns.push({
      field: column.field,
      title: column.title,
      visible: column.visible !== false && !hiddenColumnFields.value[column.field],
      minWidth: resolveMinColumnWidth(column.width),
      fixed: column.fixed || undefined,
      align: 'center',
      headerAlign: 'center',
      showOverflow: 'tooltip',
      showHeaderOverflow: 'tooltip',
      cellRender: column.cellRender,
    })
  }

  const actionButtons = (schema.formConfig?.actionButtonList ?? [])
    .filter(button => !button.classify || button.classify === 'cellButton')
    .map((button): IRowActionMeta | null => {
      const meta = ROW_ACTION_META[button.code]
      const apiKey = button.apiKey || (button.code.startsWith('api:')
        ? button.code.slice(4)
        : '')

      if (meta) {
        return {
          code: button.code,
          label: button.name?.trim() || meta.label,
          status: normalizeRowActionStatus(button.status, meta.status),
          permissionCode: button.permissionCode || meta.permissionCode,
          dialogKey: button.dialogKey,
        }
      }

      if (!apiKey) {
        return null
      }

      return {
        code: button.code,
        label: button.name?.trim() || '操作',
        status: normalizeRowActionStatus(button.status, 'primary'),
        permissionCode: button.permissionCode ?? '',
        apiKey,
        confirmText: button.confirmText,
      }
    })
    .filter((button): button is IRowActionMeta => Boolean(button))

  if (actionButtons.length > 0) {
    const actionColumn = schema.actionColumn ?? {}
    const actionColumnWidth = actionColumn.width && actionColumn.width > 0
      ? actionColumn.width
      : undefined

    columns.push({
      field: '_active',
      title: actionColumn.title?.trim() || '操作',
      fixed: actionColumn.fixed === ''
        ? undefined
        : actionColumn.fixed || 'right',
      align: 'center',
      headerAlign: 'center',
      ...(actionColumnWidth
        ? { width: actionColumnWidth }
        : {
            minWidth: Math.max(120, actionButtons.length * 64 + 32),
          }),
      slots: {
        default: ({ row }) => {
          const actionRow = row as Record<string, unknown>
          const rowId = typeof actionRow.id === 'string'
            ? actionRow.id
            : ''
          const apiBusyId = rowActionBusyId.value
          const buttons = actionButtons
            .filter(button => canUsePermission(button.permissionCode))
            .map(button => h(ElButton, {
              link: true,
              type: button.status === 'default'
                ? undefined
                : button.status,
              size: 'small',
              disabled: batchBusy
                || (Boolean(rowBusyId) && rowBusyId === rowId)
                || (Boolean(apiBusyId) && apiBusyId === rowId),
              loading: (button.code === LOWCODE_LIST_ACTION_CODES.DELETE && rowBusyId === rowId)
                || (button.code === rowActionBusyCode.value && apiBusyId === rowId),
              onClick: () => handleRowAction(actionRow, button),
            }, () => button.label))

          return h('div', {
            style: {
              display: 'flex',
              gap: '4px',
              alignItems: 'center',
              justifyContent: 'center',
            },
          }, buttons)
        },
      },
    })
  }

  return columns
})

const gridProps = computed<VxeGridProps>(() => ({
  height: 'auto',
  pagerConfig: createGridPagerConfig(defaultPageInfo),
  rowConfig: {
    keyField: 'id',
    isHover: true,
  },
  columnConfig: {
    resizable: true,
  },
  checkboxConfig: {
    highlight: true,
  },
  columns: gridColumns.value,
  formConfig: searchFormConfig.value,
  proxyConfig: {
    enabled: true,
    autoLoad: true,
    showLoading: true,
    showResponseMsg: false,
    form: true,
    formOptions: {
      submitMode: 'reload',
      resetMode: 'reset',
    },
    response: {
      result: 'data',
      total: 'total',
      list: 'data',
    },
    ajax: {
      query: async ({ page, form }: { page?: { currentPage?: number, pageSize?: number }, form?: Record<string, unknown> }) => {
        const pageNo = Number(page?.currentPage ?? defaultPageInfo.page)
        const pageSize = Number(page?.pageSize ?? defaultPageInfo.pageSize)
        const filters = cleanFilters(form)
        const dataApiKey = listSchema.value.dataApiKey

        if (dataApiKey) {
          const customResult = await runLowcodeApi(apiConfig.value, {
            action: 'query',
            apiKey: dataApiKey,
            designId: activeDesignId.value,
            designKey: activeDesignKey.value,
            page: pageNo,
            pageSize,
            params: filters,
          })
          const normalized = normalizeLowcodeApiListResult(customResult)

          selectedRows.value = []

          return {
            data: normalized.data,
            total: normalized.total,
          }
        }

        const result = await Apis.LowcodeRecord.findPage({
          data: {
            designId: activeDesignId.value,
            page: pageNo,
            pageSize,
            filters,
          },
        })

        selectedRows.value = []

        return {
          data: result.data.map(record => ({
            ...(record.data as Record<string, unknown>),
            id: record.id,
            createdAt: record.createdAt,
            updatedAt: record.updatedAt,
          })),
          total: result.total,
        }
      },
    },
  } as VxeGridPropTypes.ProxyConfig,
}))

function handleSelectionChange(params: { records?: Record<string, unknown>[] }) {
  selectedRows.value = params.records ?? []
}

function refreshList() {
  return gridRef.value?.commitProxy('reload')
}

function isColumnVisible(field: string) {
  return !hiddenColumnFields.value[field]
}

function setColumnVisible(field: string, visible: boolean) {
  const next = {
    ...hiddenColumnFields.value,
  }

  if (visible) {
    delete next[field]
    gridRef.value?.showColumn?.(field)
  }
  else {
    next[field] = true
    gridRef.value?.hideColumn?.(field)
  }

  hiddenColumnFields.value = next
}

async function handleToolbarTool(tool: ILowcodeListToolbarButton) {
  if (toolbarToolBusyCode.value) {
    return
  }

  if (tool.code === LOWCODE_LIST_TOOLBAR_TOOL_CODES.REFRESH) {
    try {
      toolbarToolBusyCode.value = tool.code
      await refreshList()
    }
    catch {}
    finally {
      toolbarToolBusyCode.value = ''
    }
    return
  }

  if (tool.code === LOWCODE_LIST_TOOLBAR_TOOL_CODES.PRINT) {
    try {
      toolbarToolBusyCode.value = tool.code
      await gridRef.value?.print?.({
        sheetName: designName.value || '数据打印',
      })
    }
    catch {}
    finally {
      toolbarToolBusyCode.value = ''
    }
    return
  }

  if (tool.code === LOWCODE_LIST_TOOLBAR_TOOL_CODES.FULLSCREEN) {
    await toggleFullscreen()
  }
}

function openRecordDialog(row?: Record<string, unknown>) {
  editingId.value = row && typeof row.id === 'string'
    ? row.id
    : ''
  formData.value = row
    ? pickLowcodeFormData(formSchema.value, row)
    : createLowcodeFormDefaultData(formSchema.value)
  recordDialogVisible.value = true
}

async function submitRecord() {
  try {
    await formViewRef.value?.validate()
  }
  catch {
    return
  }

  try {
    recordSaving.value = true
    const data = normalizeLowcodeFormData(
      formSchema.value,
      pickLowcodeFormData(formSchema.value, formData.value),
    )

    if (editingId.value) {
      await Apis.LowcodeRecord.update({
        data: { id: editingId.value, data },
      })
    }
    else {
      await Apis.LowcodeRecord.create({
        data: { designId: activeDesignId.value, data },
      })
    }

    recordDialogVisible.value = false
    ElNotification.success({
      title: '通知',
      message: editingId.value ? '编辑成功' : '新增成功',
    })
    await refreshList()
  }
  catch {}
  finally {
    recordSaving.value = false
  }
}

async function removeRecord(row: Record<string, unknown>) {
  const recordId = typeof row.id === 'string'
    ? row.id
    : ''

  if (!recordId || removingId.value) {
    return
  }

  try {
    await ElMessageBox.confirm('确定删除这条数据吗？', '提示', {
      type: 'warning',
    })
  }
  catch {
    return
  }

  try {
    removingId.value = recordId
    await Apis.LowcodeRecord.remove({
      data: {
        ids: [recordId],
      },
    })
    ElNotification.success({
      title: '通知',
      message: '删除成功',
    })
    await refreshList()
  }
  catch {}
  finally {
    removingId.value = ''
  }
}

async function removeSelectedRecords(button: ILowcodeListToolbarButton) {
  const ids = [...selectedIds.value]

  if (ids.length === 0 || deletingSelected.value) {
    if (ids.length === 0) {
      ElMessage.warning('请先勾选要删除的数据')
    }

    return
  }

  const confirmText = (button.confirmText || '确定删除选中的 {count} 条数据吗？')
    .replaceAll('{count}', String(ids.length))

  try {
    await ElMessageBox.confirm(confirmText, '提示', {
      type: 'warning',
    })
  }
  catch {
    return
  }

  try {
    deletingSelected.value = true
    await Apis.LowcodeRecord.remove({
      data: { ids },
    })
    selectedRows.value = []
    ElNotification.success({
      title: '通知',
      message: `已删除 ${ids.length} 条数据`,
    })
    await refreshList()
  }
  catch {}
  finally {
    deletingSelected.value = false
  }
}

function openDesignDialog(dialogKey?: string, row?: Record<string, unknown> | null) {
  const dialogs = dialogConfig.value?.dialogs ?? []
  const dialog = dialogKey
    ? dialogs.find(item => item.key === dialogKey)
    : dialogs[0]

  if (!dialog) {
    ElMessage.warning(dialogKey
      ? '未找到配置的弹窗'
      : '请先在弹窗设计中配置弹窗内容')
    return
  }

  const schema = dialog.schema

  if (!schema?.widgetData?.length) {
    ElMessage.warning('弹窗尚未设计内容')
    return
  }

  activeDialog.value = dialog
  designDialogFormData.value = {
    ...createLowcodeFormDefaultData(schema),
    ...(row
      ? pickLowcodeFormData(schema, row)
      : {}),
  }
  designDialogVisible.value = true
}

function openDetailDialog(row: Record<string, unknown>) {
  detailRow.value = row
  detailDialogVisible.value = true
}

async function runRowApiAction(row: Record<string, unknown>, action: IRowActionMeta) {
  const apiKey = action.apiKey

  if (!apiKey || rowActionBusyId.value) {
    return
  }

  if (action.confirmText) {
    try {
      await ElMessageBox.confirm(action.confirmText, '提示', {
        type: 'warning',
      })
    }
    catch {
      return
    }
  }

  const rowId = typeof row.id === 'string'
    ? row.id
    : ''

  try {
    rowActionBusyId.value = rowId
    rowActionBusyCode.value = action.code
    const result = await runLowcodeApi(apiConfig.value, {
      action: 'row',
      apiKey,
      designId: activeDesignId.value,
      designKey: activeDesignKey.value,
      row,
      ids: rowId
        ? [rowId]
        : [],
    })
    const message = typeof result === 'string'
      ? result
      : result && typeof result === 'object' && typeof (result as Record<string, unknown>).message === 'string'
        ? (result as Record<string, string>).message
        : `${action.label}执行成功`
    ElNotification.success({
      title: '通知',
      message,
    })
    await refreshList()
  }
  catch {}
  finally {
    rowActionBusyId.value = ''
    rowActionBusyCode.value = ''
  }
}

function handleRowAction(row: Record<string, unknown>, action: IRowActionMeta) {
  if (deletingSelected.value || removingId.value || rowActionBusyId.value) {
    return
  }

  if (action.code === LOWCODE_LIST_ACTION_CODES.DETAIL) {
    openDetailDialog(row)
    return
  }

  if (action.code === LOWCODE_LIST_ACTION_CODES.DIALOG) {
    openDesignDialog(action.dialogKey, row)
    return
  }

  if (action.code === LOWCODE_LIST_ACTION_CODES.EDIT) {
    openRecordDialog(row)
    return
  }

  if (action.code === LOWCODE_LIST_ACTION_CODES.DELETE) {
    void removeRecord(row)
    return
  }

  if (action.apiKey) {
    void runRowApiAction(row, action)
  }
}

async function handleToolbarButton(button: ILowcodeListToolbarButton) {
  if (toolbarBusyCode.value) {
    return
  }

  if (button.code === LOWCODE_LIST_TOOLBAR_ACTION_CODES.CREATE) {
    openRecordDialog()
    return
  }

  if (button.code === LOWCODE_LIST_TOOLBAR_ACTION_CODES.DELETE_SELECTED) {
    await removeSelectedRecords(button)
    return
  }

  if (button.code === LOWCODE_LIST_TOOLBAR_ACTION_CODES.DIALOG) {
    openDesignDialog(
      button.dialogKey,
      selectedRows.value.length === 1
        ? selectedRows.value[0]
        : null,
    )
    return
  }

  const apiKey = button.apiKey || (button.code.startsWith('api:')
    ? button.code.slice(4)
    : '')

  if (apiKey) {
    if (button.confirmText) {
      const needsSelection = button.confirmText.includes('{count}')
      const ids = selectedIds.value

      if (needsSelection && ids.length === 0) {
        ElMessage.warning('请先勾选要操作的数据')
        return
      }

      try {
        await ElMessageBox.confirm(button.confirmText.replaceAll('{count}', String(ids.length)), '提示', {
          type: 'warning',
        })
      }
      catch {
        return
      }
    }

    try {
      toolbarBusyCode.value = button.code
      const result = await runLowcodeApi(apiConfig.value, {
        action: 'toolbar',
        apiKey,
        designId: activeDesignId.value,
        designKey: activeDesignKey.value,
        button,
        ids: selectedIds.value,
        rows: selectedRows.value,
        params: cleanFilters(searchFormData.value),
      })
      const message = typeof result === 'string'
        ? result
        : result && typeof result === 'object' && typeof (result as Record<string, unknown>).message === 'string'
          ? (result as Record<string, string>).message
          : `${button.name || '操作'}执行成功`
      ElNotification.success({
        title: '通知',
        message,
      })
      await refreshList()
    }
    catch {}
    finally {
      toolbarBusyCode.value = ''
    }
    return
  }

  if (button.code === LOWCODE_LIST_TOOLBAR_ACTION_CODES.REFRESH) {
    try {
      toolbarBusyCode.value = button.code
      await refreshList()
    }
    catch {}
    finally {
      toolbarBusyCode.value = ''
    }
  }
}

let loadRequestId = 0

/** 加载指定设计（按 ID 或页面标识）：同步一次列表配置后再渲染 */
async function loadDesign() {
  const requestId = ++loadRequestId
  const designId = props.designId
  const designKey = props.designKey

  loading.value = true
  loadError.value = ''
  activeDesignId.value = designId ?? ''
  activeDesignKey.value = designKey ?? ''
  designName.value = ''
  apiConfig.value = createEmptyLowcodePageApiConfig()
  dialogConfig.value = null
  activeDialog.value = null
  designDialogVisible.value = false
  designDialogFormData.value = {}
  listSchema.value = createEmptyLowcodeListSchema()
  formSchema.value = createEmptyLowcodeFormSchema()
  selectedRows.value = []
  detailDialogVisible.value = false
  detailRow.value = null
  removingId.value = ''
  rowActionBusyId.value = ''
  rowActionBusyCode.value = ''
  deletingSelected.value = false
  toolbarBusyCode.value = ''
  toolbarToolBusyCode.value = ''
  hiddenColumnFields.value = {}

  if (!designId && !designKey) {
    loading.value = false
    loadError.value = '未指定低代码页面'
    return
  }

  try {
    const detail = designId
      ? await Apis.LowcodeDesign.findDetail({
          pathParams: { id: designId },
        })
      : await Apis.LowcodeDesign.findDetailByKey({
          pathParams: { designKey: designKey! },
        })

    if (requestId !== loadRequestId) {
      return
    }

    const nextFormSchema = (detail.formSchema ?? createEmptyLowcodeFormSchema()) as unknown as ILowcodeFormSchema
    const nextListSchema = (detail.listSchema ?? createEmptyLowcodeListSchema()) as unknown as ILowcodeListSchema

    activeDesignId.value = detail.id
    activeDesignKey.value = detail.designKey
    designName.value = detail.designName
    apiConfig.value = (detail as unknown as { apiConfig?: ILowcodePageApiConfig | null }).apiConfig ?? createEmptyLowcodePageApiConfig()
    const rawDialogConfig = (detail as unknown as { dialogConfig?: ILowcodePageDialogConfig | null }).dialogConfig
    dialogConfig.value = rawDialogConfig && Array.isArray(rawDialogConfig.dialogs)
      ? rawDialogConfig
      : null
    formSchema.value = nextFormSchema
    listSchema.value = syncLowcodeListSchemaWithForm(nextListSchema, nextFormSchema)
    emit('loaded', detail.designName)
    gridKey.value += 1
  }
  catch {
    if (requestId === loadRequestId) {
      ElMessage.error('加载低代码页面失败')
      loadError.value = '低代码页面不存在或已停用'
    }
  }
  finally {
    if (requestId === loadRequestId) {
      loading.value = false
    }
  }
}

watch(() => [props.designId, props.designKey], () => {
  void loadDesign()
}, { immediate: true })
</script>

<template>
  <div v-loading="loading" class="lowcode-runtime">
    <el-empty v-if="loadError && !loading" :description="loadError" />
    <template v-else>
      <div class="lowcode-runtime__list">
        <vxe-grid
          v-if="!loading"
          :key="gridKey"
          ref="gridRef"
          v-bind="gridProps"
          @checkbox-change="handleSelectionChange"
          @checkbox-all="handleSelectionChange"
        >
          <template #toolbar>
            <div v-if="toolbarButtons.length > 0 || toolbarTools.length > 0" class="lowcode-runtime__toolbar">
              <el-space>
                <ElButton
                  v-for="button in toolbarButtons"
                  :key="button.code"
                  :type="button.type || undefined"
                  :plain="button.plain === true"
                  :loading="toolbarBusyCode === button.code || (button.code === LOWCODE_LIST_TOOLBAR_ACTION_CODES.DELETE_SELECTED && deletingSelected)"
                  :disabled="button.code === LOWCODE_LIST_TOOLBAR_ACTION_CODES.DELETE_SELECTED && selectedIds.length === 0"
                  @click="handleToolbarButton(button)"
                >
                  <template v-if="button.icon" #icon>
                    <Icon :icon="button.icon" />
                  </template>
                  {{ button.name }}
                </ElButton>
                <span v-if="showSelection" class="lowcode-runtime__selection">
                  已选 {{ selectedIds.length }} 条
                </span>
              </el-space>
              <el-space v-if="toolbarTools.length > 0" class="lowcode-runtime__tools">
                <template v-for="tool in toolbarTools" :key="tool.code">
                  <el-popover
                    v-if="tool.code === LOWCODE_LIST_TOOLBAR_TOOL_CODES.COLUMN_SETTING"
                    placement="bottom-end"
                    :width="180"
                    trigger="click"
                  >
                    <template #reference>
                      <ElButton
                        :type="tool.type || undefined"
                        :aria-label="tool.name"
                        :title="tool.name"
                        circle
                      >
                        <Icon v-if="tool.icon" :icon="tool.icon" />
                        <span v-else>{{ tool.name }}</span>
                      </ElButton>
                    </template>
                    <div class="lowcode-runtime__column-setting">
                      <div class="lowcode-runtime__column-setting-title">
                        显示列
                      </div>
                      <el-checkbox
                        v-for="column in configurableColumns"
                        :key="column.field"
                        :model-value="isColumnVisible(column.field)"
                        @change="(value: string | number | boolean) => setColumnVisible(column.field, Boolean(value))"
                      >
                        {{ column.title || column.field }}
                      </el-checkbox>
                    </div>
                  </el-popover>
                  <ElButton
                    v-else
                    :type="tool.type || undefined"
                    :aria-label="tool.name"
                    :title="tool.name"
                    circle
                    :loading="toolbarToolBusyCode === tool.code"
                    @click="handleToolbarTool(tool)"
                  >
                    <Icon v-if="tool.icon" :icon="tool.icon" />
                    <span v-else>{{ tool.name }}</span>
                  </ElButton>
                </template>
              </el-space>
            </div>
          </template>
        </vxe-grid>
      </div>
    </template>

    <el-drawer
      v-if="activeDialog?.type === 'drawer'"
      v-model="designDialogVisible"
      :title="activeDialog?.title || activeDialog?.name || '弹窗'"
      :size="activeDialog?.width ? `${activeDialog.width}px` : '720px'"
      destroy-on-close
    >
      <div class="lowcode-runtime__design-dialog-body">
        <VxeFormView
          v-if="designDialogSchema.widgetData.length > 0"
          :key="designDialogVisible ? 'design-drawer' : 'closed'"
          v-model="designDialogFormData"
          :config="designDialogSchema"
          :form-options="designDialogFormOptions"
          :disabled="designDialogSchema.formConfig?.disabled === true"
        />
        <el-empty v-else description="弹窗尚未设计内容" :image-size="60" />
      </div>
      <template #footer>
        <ElButton @click="designDialogVisible = false">
          关闭
        </ElButton>
      </template>
    </el-drawer>

    <el-dialog
      v-else
      v-model="designDialogVisible"
      :title="activeDialog?.title || activeDialog?.name || '弹窗'"
      :width="activeDialog?.width ? `${activeDialog.width}px` : '720px'"
      destroy-on-close
      :close-on-click-modal="false"
    >
      <VxeFormView
        v-if="designDialogSchema.widgetData.length > 0"
        :key="designDialogVisible ? 'design-dialog' : 'closed'"
        v-model="designDialogFormData"
        :config="designDialogSchema"
        :form-options="designDialogFormOptions"
        :disabled="designDialogSchema.formConfig?.disabled === true"
      />
      <el-empty v-else description="弹窗尚未设计内容" :image-size="60" />
      <template #footer>
        <ElButton @click="designDialogVisible = false">
          关闭
        </ElButton>
      </template>
    </el-dialog>

    <el-dialog
      v-model="detailDialogVisible"
      title="详情"
      width="800px"
      destroy-on-close
    >
      <el-descriptions v-if="detailEntries.length > 0" :column="2" border>
        <el-descriptions-item
          v-for="entry in detailEntries"
          :key="entry.field"
          :label="entry.title"
          :span="entry.span"
        >
          <span class="lowcode-runtime__detail-value">{{ entry.value }}</span>
        </el-descriptions-item>
      </el-descriptions>
      <el-empty v-else description="暂无可展示字段" :image-size="60" />
      <template #footer>
        <ElButton @click="detailDialogVisible = false">
          关闭
        </ElButton>
      </template>
    </el-dialog>

    <el-dialog
      v-model="recordDialogVisible"
      :title="editingId ? '编辑数据' : '新增数据'"
      width="720px"
      destroy-on-close
      :close-on-click-modal="false"
    >
      <VxeFormView
        v-if="formSchema.widgetData.length > 0"
        ref="formViewRef"
        :key="editingId || 'new'"
        v-model="formData"
        :config="resolvedFormSchema"
        :form-options="formOptions"
        :disabled="resolvedFormSchema.formConfig?.disabled === true"
      />
      <el-empty v-else description="当前页面尚未设计表单字段" :image-size="60" />
      <template #footer>
        <ElButton @click="recordDialogVisible = false">
          取消
        </ElButton>
        <ElButton type="primary" :loading="recordSaving" :disabled="flattenLowcodeWidgets(formSchema).length === 0" @click="submitRecord">
          保存
        </ElButton>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.lowcode-runtime {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 12px;
  min-height: 0;
  height: 100%;
}

.lowcode-runtime__toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;

  padding-bottom: 12px;
}

.lowcode-runtime__tools {
  margin-left: auto;
}

.lowcode-runtime__column-setting {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.lowcode-runtime__column-setting-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--el-text-color-secondary);
}

.lowcode-runtime__column-setting :deep(.el-checkbox) {
  margin-right: 0;
}

.lowcode-runtime__selection {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.lowcode-runtime__list {
  flex: 1;
  min-height: 0;
}

.lowcode-runtime__detail-value {
  white-space: pre-wrap;
  word-break: break-all;
}

.lowcode-runtime__design-dialog-body {
  height: 100%;
  overflow: auto;
}
</style>
