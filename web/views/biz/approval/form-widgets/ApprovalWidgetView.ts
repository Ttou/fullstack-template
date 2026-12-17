import type { UploadFile, UploadUserFile } from 'element-plus'
import type { PropType } from 'vue'
import type { IApprovalFormFile, IApprovalFormWidget } from '~shared/types'
import type { IApprovalUploadRecord } from '../upload'
import { ElButton, ElMessage, ElUpload } from 'element-plus'
import { computed, defineComponent, h, inject, ref, watch } from 'vue'
import { VxeUI } from 'vxe-pc-ui/es/ui'
import { APPROVAL_WIDGET_NAMES } from '~shared/utils'
import { readApprovalUploadFiles, requestApprovalUpload } from '../upload'

interface IFormViewHandle {
  getItemValue: (widget: IApprovalFormWidget) => unknown
  setItemValue: (widget: IApprovalFormWidget, value: unknown) => void
}

type UploadFileWithRecord = UploadUserFile & { value?: IApprovalFormFile }

function readNumberOption(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value)
    ? value
    : undefined
}

/** 日期控件按类型选择 Element Plus 选择器与取值格式 */
function buildDateRender(widget: IApprovalFormWidget) {
  const options = widget.options ?? {}
  const placeholder = options.placeholder || '请选择'

  if (options.dateType === 'time') {
    return {
      name: 'ElTimePicker',
      props: {
        placeholder,
        valueFormat: 'HH:mm',
        format: 'HH:mm',
      },
    }
  }

  if (options.dateType === 'datetime') {
    return {
      name: 'ElDatePicker',
      props: {
        type: 'datetime',
        placeholder,
        valueFormat: 'YYYY-MM-DD HH:mm:ss',
        format: 'YYYY-MM-DD HH:mm:ss',
      },
    }
  }

  return {
    name: 'ElDatePicker',
    props: {
      type: 'date',
      placeholder,
      valueFormat: 'YYYY-MM-DD',
      format: 'YYYY-MM-DD',
    },
  }
}

/**
 * 把审批控件翻译成 plugin-render-element 的 El* 表单项渲染配置。
 *
 * 实际控件由 @vxe-ui/plugin-render-element 渲染（Element Plus 组件），
 * 与项目内其它 vxe-form 表单保持一致；vxe-form-item 负责数据绑定与校验状态。
 */
export function buildApprovalWidgetItemRender(widget: IApprovalFormWidget) {
  const options = widget.options ?? {}

  switch (widget.name) {
    case APPROVAL_WIDGET_NAMES.TEXTAREA:
      return {
        name: 'ElInput',
        props: {
          type: 'textarea',
          placeholder: options.placeholder || '请输入',
          maxlength: readNumberOption(options.maxlength),
          autosize: { minRows: 3, maxRows: 8 },
        },
      }
    case APPROVAL_WIDGET_NAMES.NUMBER:
      return {
        name: 'ElInputNumber',
        props: {
          placeholder: options.placeholder || '请输入',
          min: readNumberOption(options.min),
          max: readNumberOption(options.max),
          step: readNumberOption(options.step),
          precision: readNumberOption(options.precision),
          controlsPosition: 'right',
        },
      }
    case APPROVAL_WIDGET_NAMES.SELECT:
      return {
        name: 'ElSelect',
        props: {
          placeholder: options.placeholder || '请选择',
          multiple: options.multiple === true,
          clearable: true,
        },
        options: options.options ?? [],
        optionProps: { label: 'label', value: 'value' },
      }
    case APPROVAL_WIDGET_NAMES.RADIO:
      return {
        name: 'ElRadioGroup',
        props: {},
        options: options.options ?? [],
        optionProps: { label: 'label', value: 'value' },
      }
    case APPROVAL_WIDGET_NAMES.CHECKBOX:
      return {
        name: 'ElCheckboxGroup',
        props: {},
        options: options.options ?? [],
        optionProps: { label: 'label', value: 'value' },
      }
    case APPROVAL_WIDGET_NAMES.DATE:
      return buildDateRender(widget)
    case APPROVAL_WIDGET_NAMES.SWITCH:
      return { name: 'ElSwitch' }
    default:
      return {
        name: 'ElInput',
        props: {
          placeholder: options.placeholder || '请输入',
          maxlength: readNumberOption(options.maxlength),
          clearable: true,
        },
      }
  }
}

/** 附件控件：el-upload 走项目私有附件直传，值只保留文件记录 */
const ApprovalUploadField = defineComponent({
  name: 'ApprovalUploadField',
  props: {
    widget: {
      type: Object as PropType<IApprovalFormWidget>,
      required: true,
    },
  },
  setup(props) {
    const $xeFormView = inject<IFormViewHandle | null>('$xeFormView', null)
    const fileList = ref<UploadFileWithRecord[]>([])
    const limit = computed(() => {
      const value = readNumberOption(props.widget.options?.limit)

      return value && value > 0
        ? value
        : 5
    })

    const files = computed(() => readApprovalUploadFiles($xeFormView?.getItemValue(props.widget)))

    /** 表单值 → el-upload 列表：已保存的文件记录按成功态回显，同时保留正在上传的临时项 */
    watch(files, (list) => {
      const next = list.map((file, index) => ({
        uid: file.uid ?? -(index + 1),
        name: file.name || '附件',
        status: 'success' as const,
        value: file,
      }))
      const pending = fileList.value.filter(item => !item.value
        && !next.some(record => record.uid === item.uid))

      fileList.value = [
        ...next,
        ...pending,
      ]
    }, { immediate: true })

    function syncModel() {
      const records: IApprovalFormFile[] = []

      for (const item of fileList.value) {
        const record = item.value

        if (record && typeof record.id === 'string') {
          records.push({
            id: record.id,
            key: record.key ?? '',
            name: record.name ?? item.name,
            uid: item.uid,
          })
        }
      }

      $xeFormView?.setItemValue(props.widget, records)
    }

    return () => h(ElUpload, {
      'fileList': fileList.value,
      'action': '#',
      'listType': 'text',
      'multiple': limit.value > 1,
      'limit': limit.value,
      'disabled': !$xeFormView,
      'httpRequest': requestApprovalUpload,
      'onUpdate:fileList': function (value: UploadUserFile[]) {
        fileList.value = value
      },
      onSuccess(response: unknown, file: UploadFile) {
        const record = response as Partial<IApprovalUploadRecord> | undefined

        if (!record || typeof record.id !== 'string') {
          return
        }

        const target = file as unknown as UploadFileWithRecord

        target.value = {
          id: record.id,
          key: record.key ?? '',
          name: record.name || file.name,
          uid: file.uid,
        }
        syncModel()
      },
      onRemove(_file: UploadFile, uploadFiles: UploadUserFile[]) {
        fileList.value = uploadFiles
        syncModel()
      },
      onExceed() {
        ElMessage.warning(`最多上传 ${limit.value} 个附件`)
      },
    }, {
      default: () => h(ElButton, {
        type: 'primary',
        disabled: !$xeFormView,
      }, () => '选择文件'),
    })
  },
})

/** 设计器预览与发起页共用：按控件类型生成 vxe-form-item */
export const ApprovalWidgetView = defineComponent({
  name: 'ApprovalWidgetView',
  props: {
    renderOpts: {
      type: Object as PropType<Record<string, unknown>>,
      default: () => ({}),
    },
    renderParams: {
      type: Object as PropType<{ widget: IApprovalFormWidget }>,
      default: () => ({}) as { widget: IApprovalFormWidget },
    },
  },
  setup(props) {
    const FormItem = VxeUI.getComponent('VxeFormItem')

    return () => {
      const { widget } = props.renderParams
      const base = {
        class: ['vxe-form-design--widget-render-form-item', 'approval-form-widget', `widget-${widget.name}`],
        field: widget.field,
        title: widget.title,
      }

      if (widget.name === APPROVAL_WIDGET_NAMES.UPLOAD) {
        return h(FormItem, base, {
          default: () => h(ApprovalUploadField, { widget }),
        })
      }

      return h(FormItem, {
        ...base,
        itemRender: buildApprovalWidgetItemRender(widget),
      })
    }
  },
})
