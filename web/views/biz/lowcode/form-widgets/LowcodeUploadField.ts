import type { UploadFile, UploadRequestOptions, UploadUserFile } from 'element-plus'
import type { PropType } from 'vue'
import type { ILowcodeFormFile, ILowcodeFormWidgetOptions } from '~shared/types'
import type { ILowcodeUploadRecord } from './upload'
import { Icon } from '@iconify/vue'
import { ElButton, ElMessage, ElUpload } from 'element-plus'
import { computed, defineComponent, h, ref, watch } from 'vue'
import { readLowcodeUploadFiles, requestLowcodeUpload } from './upload'

type UploadFileWithRecord = UploadUserFile & { value?: ILowcodeFormFile }

/** 低代码附件 / 图片上传控件：值与文件记录数组双向同步 */
export const LowcodeUploadField = defineComponent({
  name: 'LowcodeUploadField',
  props: {
    modelValue: {
      type: null as unknown as PropType<unknown>,
      default: () => [],
    },
    options: {
      type: Object as PropType<ILowcodeFormWidgetOptions>,
      default: () => ({}),
    },
    image: Boolean,
    disabled: Boolean,
  },
  emits: ['update:modelValue'],
  setup(props, { emit }) {
    const fileList = ref<UploadFileWithRecord[]>([])
    const limit = computed(() => {
      const value = props.options?.limit

      return typeof value === 'number' && value > 0
        ? value
        : 5
    })

    watch(() => props.modelValue, (value) => {
      const list = readLowcodeUploadFiles(value)
      const next = list.map((file, index) => ({
        uid: file.uid ?? -(index + 1),
        name: file.name || (props.image ? '图片' : '附件'),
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
      const records: ILowcodeFormFile[] = []

      for (const item of fileList.value) {
        const record = item.value

        if (record && typeof record.id === 'string') {
          records.push({
            id: record.id,
            key: record.key ?? '',
            name: record.name ?? item.name,
          })
        }
      }

      emit('update:modelValue', records)
    }

    return () => h(ElUpload as any, {
      'fileList': fileList.value,
      'action': '#',
      'listType': props.image ? 'picture-card' : 'text',
      'accept': props.image ? 'image/*' : undefined,
      'multiple': limit.value > 1,
      'limit': limit.value,
      'disabled': props.disabled,
      'httpRequest': (options: UploadRequestOptions) => requestLowcodeUpload(options, props.image),
      'onUpdate:fileList': (value: UploadUserFile[]) => {
        fileList.value = value
      },
      onSuccess(response: unknown, file: UploadFile) {
        const record = response as Partial<ILowcodeUploadRecord> | undefined

        if (!record || typeof record.id !== 'string') {
          return
        }

        const target = file as UploadFileWithRecord

        target.value = {
          id: record.id,
          key: record.key ?? '',
          name: record.name || file.name,
        }
        syncModel()
      },
      onError(error: unknown, file: UploadFile) {
        const message = error instanceof Error
          ? error.message
          : ''
        ElMessage.error(`「${file.name || '文件'}」上传失败${message
          ? `：${message}`
          : '，请移除后重试'}`)
      },
      onRemove(_file: UploadFile, uploadFiles: UploadUserFile[]) {
        fileList.value = uploadFiles
        syncModel()
      },
      onExceed() {
        ElMessage.warning(`最多上传 ${limit.value} 个${props.image ? '图片' : '附件'}`)
      },
    }, {
      default: () => props.image
        ? h('div', { class: 'lowcode-upload-image-trigger' }, [
            h(Icon, { icon: 'ep:plus' }),
            h('span', '上传图片'),
          ])
        : h(ElButton as any, {
            type: 'primary',
            disabled: props.disabled,
          }, () => '选择文件'),
    })
  },
})
