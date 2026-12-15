import type { UploadRequestOptions } from 'element-plus'
import type { Ref } from 'vue'
import type { IFormDialogProps, IGridFormConfig, IGridPageInstance } from '~web/types/components'
import { ElMessage, ElMessageBox, ElNotification, ElProgress } from 'element-plus'
import { computed, defineComponent, h, ref, unref } from 'vue'
import { useUserStore } from '~web/store'
import { download } from '~web/utils'

type UploadError = Parameters<UploadRequestOptions['onError']>[0]

export interface ImportFailure {
  /** Excel 行号（表头占第 1 行） */
  row: number
  reason: string
  /** 与 headers 顺序一致的原始单元格值 */
  values: string[]
}

export interface ImportRes {
  success: number
  fail: number
  headers: string[]
  items: ImportFailure[]
}

/** 上传接口返回的导入任务 */
interface ImportTaskStartRes {
  taskId: string
}

/** SSE 推送事件 */
type ImportStreamEvent
  = | { type: 'progress', processed: number, total: number, success: number, fail: number }
    | { type: 'result', result: ImportRes }
    | { type: 'error', message: string }

/** 导入结果弹窗中最多展示的失败条数 */
const FAILURE_PREVIEW_SIZE = 5

function escapeHtml(value: string) {
  const entities: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    '\'': '&#39;',
  }

  return value.replace(/[&<>"']/g, char => entities[char]!)
}

/**
 * 生成并下载失败明细 Excel
 *
 * 失败行自带原始数据，前端按导入表头回填，下载后可直接修改再导入。
 */
async function downloadFailures(res: ImportRes, title: string) {
  const { Workbook, Worksheet } = await import('documonster/excel')
  const workbook = Workbook.create()
  const worksheet = Workbook.addWorksheet(workbook, '失败明细')

  Worksheet.setColumns(worksheet, [
    { header: '行号', key: 'row', width: 10 },
    { header: '失败原因', key: 'reason', width: 40 },
    ...res.headers.map((header, index) => ({
      header,
      key: `column_${index}`,
      width: 18,
    })),
  ])

  res.items.forEach((item) => {
    const row: Record<string, unknown> = {
      row: item.row,
      reason: item.reason,
    }

    res.headers.forEach((_, index) => {
      row[`column_${index}`] = item.values[index] ?? ''
    })

    Worksheet.addRow(worksheet, row)
  })

  const buffer = await Workbook.toBuffer(workbook)

  download(new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  }), `${title}-失败明细.xlsx`)
}

/**
 * 展示导入进度通知
 *
 * 通知内容用渲染函数读取响应式进度，无需各页面额外维护进度 UI。
 */
function openImportProgress(title: string) {
  const percentage = ref(0)
  const detail = ref('正在上传文件...')

  const instance = ElNotification({
    title,
    duration: 0,
    showClose: false,
    message: h(defineComponent({
      name: 'ImportProgress',
      setup() {
        return () => h('div', [
          h(ElProgress, {
            percentage: percentage.value,
            strokeWidth: 8,
          }),
          h('div', {
            style: 'margin-top: 8px; font-size: 12px; color: var(--el-text-color-secondary)',
          }, detail.value),
        ])
      },
    })),
  })

  return {
    update(percent: number, text: string) {
      percentage.value = percent
      detail.value = text
    },
    close() {
      instance.close()
    },
  }
}

/** 解析单个 SSE 数据块 */
function parseStreamEvent(block: string) {
  const data = block
    .split('\n')
    .filter(line => line.startsWith('data:'))
    .map(line => line.slice(5).trimStart())
    .join('\n')

  if (!data) {
    return null
  }

  try {
    return JSON.parse(data) as ImportStreamEvent
  }
  catch {
    return null
  }
}

/**
 * 读取导入进度事件流
 *
 * 使用 fetch 而非 EventSource，以便复用 `Authorization` 请求头。
 */
async function readImportStream(
  taskId: string,
  token: string,
  onProgress: (event: Extract<ImportStreamEvent, { type: 'progress' }>) => void,
): Promise<ImportRes> {
  const response = await fetch(`/api/system/import-task/stream?taskId=${encodeURIComponent(taskId)}`, {
    headers: {
      Accept: 'text/event-stream',
      Authorization: `Bearer ${token}`,
    },
  })

  if (!response.ok || !response.body) {
    throw new Error(response.status === 403
      ? '导入任务不存在或已过期，请重新上传文件'
      : `导入失败：${response.status}`)
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  try {
    while (true) {
      const { done, value } = await reader.read()

      if (done) {
        break
      }

      buffer += decoder.decode(value, { stream: true })

      const blocks = buffer.split('\n\n')
      buffer = blocks.pop() ?? ''

      for (const block of blocks) {
        const event = parseStreamEvent(block)

        if (!event) {
          continue
        }

        if (event.type === 'progress') {
          onProgress(event)
        }
        else if (event.type === 'result') {
          return event.result
        }
        else if (event.type === 'error') {
          throw new Error(event.message)
        }
      }
    }
  }
  finally {
    void reader.cancel()
  }

  throw new Error('导入连接已断开，请重试')
}

/** useImport 的依赖项：页面实例与导入导出接口由调用方提供 */
interface UseImportParams {
  pageInstance: Ref<IGridPageInstance>
  title: string
  exportTemplateApi: () => Promise<Blob>
  importTemplateApi: (file: File) => Promise<ImportTaskStartRes>
  onImported?: () => void | Promise<void>
}

/**
 * Excel 导入 / 模板下载的通用流程
 *
 * 导入本身是异步任务：上传文件拿到 `taskId` 后改用 SSE 读取进度，结束后按失败条数
 * 展示结果弹窗并支持下载失败明细。成功后自动刷新列表并回调 `onImported`。
 */
export function useImport({ pageInstance, title, exportTemplateApi, importTemplateApi, onImported }: UseImportParams) {
  const userStore = useUserStore()
  const importVisible = ref(false)
  const importValues = ref({})
  const exportTemplateLoading = ref(false)
  const importTemplateLoading = ref(false)

  const importDialogProps = computed<IFormDialogProps>(() => ({
    title,
    width: '600px',
    confirmLoading: unref(importTemplateLoading),
    destroyOnClose: true,
    hasFooter: false,
  }))

  const importFormProps = computed<IGridFormConfig>(() => ({
    titleWidth: '120px',
    titleAlign: 'right',
    span: 24,
    items: [
      {
        field: 'template',
        title: '导入模板',
        span: 24,
        slots: {
          default: 'field-template',
        },
      },
      {
        field: 'file',
        title: '导入文件',
        span: 24,
        slots: {
          default: 'field-file',
        },
      },
    ],
    rules: {
      file: [
        {
          required: true,
          message: '请上传文件',
          trigger: 'blur',
        },
      ],
    },
  }))

  function showImport() {
    importVisible.value = true
  }

  function exportTemplate() {
    exportTemplateLoading.value = true
    exportTemplateApi().then((res) => {
      download(res)
    }).finally(() => {
      exportTemplateLoading.value = false
    })
  }

  async function httpRequest(options: UploadRequestOptions) {
    const { file, onSuccess, onError } = options
    importTemplateLoading.value = true
    const progress = openImportProgress(title)

    try {
      // 请求层检测到 Blob 字段会自动转成 FormData，无需手工构造
      const { taskId } = await importTemplateApi(file)
      const res = await readImportStream(taskId, userStore.token, (event) => {
        const percentage = event.total > 0
          ? Math.floor(event.processed / event.total * 100)
          : 100

        progress.update(percentage, `已处理 ${event.processed} / ${event.total} 行`)
      })

      progress.close()

      if (res.fail > 0) {
        const preview = res.items
          .slice(0, FAILURE_PREVIEW_SIZE)
          .map(item => `第 ${item.row} 行：${escapeHtml(item.reason)}`)
          .join('<br>')
        const more = res.fail > FAILURE_PREVIEW_SIZE
          ? `<br>仅展示前 ${FAILURE_PREVIEW_SIZE} 条，共 ${res.fail} 条失败`
          : ''

        try {
          await ElMessageBox.confirm(
            `成功导入 ${res.success} 条，失败 ${res.fail} 条。<br>${preview}${more}`,
            '导入结果',
            {
              confirmButtonText: '下载失败明细',
              cancelButtonText: '关闭',
              dangerouslyUseHTMLString: true,
              type: 'warning',
            },
          )
          await downloadFailures(res, title)
        }
        catch {
          // 用户取消下载不影响导入结果
        }
      }
      else {
        ElNotification.success({
          title: '导入结果',
          message: `成功导入 ${res.success} 条记录。`,
        })
      }

      onSuccess?.(res)
      importVisible.value = false
      pageInstance.value?.getList()
      await onImported?.()
    }
    catch (error) {
      progress.close()
      ElMessage.error(error instanceof Error
        ? error.message
        : '导入失败')
      // 上传组件仅用该回调置为失败态，实际错误来自接口请求
      onError?.(error as UploadError)
    }
    finally {
      importTemplateLoading.value = false
    }
  }

  function beforeUpload(file: File) {
    const isExcel = file.type === 'application/vnd.ms-excel' || file.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    if (!isExcel) {
      ElMessage.error('只能上传 Excel 文件!')
      return false
    }
    const isLt10M = file.size / 1024 / 1024 < 10
    if (!isLt10M) {
      ElMessage.error('文件大小不能超过 10MB!')
      return false
    }
    return true
  }

  return {
    importVisible,
    importValues,
    importDialogProps,
    importFormProps,
    importTemplateLoading,
    exportTemplateLoading,
    showImport,
    exportTemplate,
    httpRequest,
    beforeUpload,
  }
}
