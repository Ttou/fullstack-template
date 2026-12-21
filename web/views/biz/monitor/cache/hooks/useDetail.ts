import type { IFormDialogProps, IGridFormConfig } from '~web/types/components'
import { ElText } from 'element-plus'
import JsonEditorVue from 'json-editor-vue'
import { computed, h, ref } from 'vue'
import { formatTime } from '~shared/utils'

/**
 * 缓存详情弹窗：展示缓存键、过期时间与只读 JSON 查看器。
 */
export function useDetail() {
  const detailVisible = ref(false)
  const detailValues = ref<Record<string, any>>({})

  const detailDialogProps = computed<IFormDialogProps>(() => ({
    title: '缓存详情',
    width: '1000px',
    hasFooter: false,
    destroyOnClose: true,
  }))

  const detailFormProps = computed<IGridFormConfig>(() => ({
    titleWidth: '120px',
    titleAlign: 'right',
    items: [
      {
        field: 'key',
        title: '缓存键',
        slots: {
          default: ({ itemValue }: any) => h(ElText, { type: 'info' }, () => itemValue),
        },
      },
      {
        field: 'ttl',
        title: '过期时间',
        slots: {
          default: ({ itemValue }: any) => h(ElText, { type: 'warning' }, () => formatTime(itemValue as string | number)),
        },
      },
      {
        field: 'value',
        title: '缓存键值',
        slots: {
          default: ({ itemValue }: any) => h(JsonEditorVue as any, {
            modelValue: itemValue,
            mode: 'tree',
            mainMenuBar: false,
            navigationBar: false,
            statusBar: false,
            readOnly: true,
            style: 'width: 100%; max-height: 400px; overflow-y: auto;',
          }),
        },
      },
    ],
  }))

  /** 打开详情并异步按 key 查询缓存值，避免列表接口返回大体积内容 */
  function showDetail(params: any) {
    detailVisible.value = true
    Object.assign(detailValues.value, params)

    Apis.MonitorCache.findByKey({
      params: { cacheKey: params.key },
    }).then((res) => {
      detailValues.value.value = res
    })
  }

  function closeDetail() {
    detailValues.value = Object.create({})
  }

  return {
    detailVisible,
    detailValues,
    detailDialogProps,
    detailFormProps,
    showDetail,
    closeDetail,
  }
}
