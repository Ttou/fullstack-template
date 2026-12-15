import type { SysLoginLogEntityDto } from '~web/apis/globals'
import type { IFormDialogProps, IGridFormConfig } from '~web/types/components'
import { ElInput, ElTag, ElText } from 'element-plus'
import { computed, h, ref } from 'vue'
import { formatTime } from '~shared/utils'

/**
 * 登录日志详情弹窗：只读展示登录信息，状态码与操作时间使用标签/格式化时间。
 */
export function useDetail() {
  const detailVisible = ref(false)
  const detailValues = ref<Partial<SysLoginLogEntityDto>>({})

  const detailDialogProps = computed<IFormDialogProps>(() => ({
    title: '登录详情',
    width: '1000px',
    hasFooter: false,
    destroyOnClose: true,
  }))

  const detailFormProps = computed<IGridFormConfig>(() => ({
    titleWidth: '120px',
    titleAlign: 'right',
    span: 12,
    items: [
      {
        field: 'ip',
        title: '请求IP',
        slots: {
          default: ({ itemValue }: any) => h(ElText, { type: 'info' }, () => itemValue),
        },
      },
      {
        field: 'location',
        title: '请求地点',
        slots: {
          default: ({ itemValue }: any) => h(ElText, { type: 'info' }, () => itemValue),
        },
      },
      {
        field: 'status',
        title: '请求状态',
        slots: {
          default: ({ itemValue }: any) => h(ElTag, {
            type: itemValue === 200
              ? 'success'
              : 'danger',
          }, () => itemValue),
        },
      },
      {
        field: 'userName',
        title: '登录人账号',
        slots: {
          default: ({ itemValue }: any) => h(ElText, { type: 'info' }, () => itemValue),
        },
      },
      {
        field: 'costTime',
        title: '耗时',
        slots: {
          default: ({ itemValue }: any) => h(ElText, { type: 'warning' }, () => `${itemValue} ms`),
        },
      },
      {
        field: 'operateTime',
        title: '操作时间',
        slots: {
          default: ({ itemValue }: any) => h(ElText, { type: 'primary' }, () => formatTime(itemValue as string | number)),
        },
      },
      {
        field: 'token',
        title: '登录密钥',
        itemRender: {
          name: 'ElInput',
          props: {
            type: 'textarea',
            rows: 4,
            readonly: true,
            placeholder: '无',
          },
        },
      },
      {
        field: 'errorMsg',
        title: '错误信息',
        itemRender: {
          name: 'ElInput',
          props: {
            type: 'textarea',
            rows: 4,
            readonly: true,
            placeholder: '无',
          },
        },
      },
      {
        field: 'userAgent',
        title: '用户代理',
        slots: {
          default: ({ itemValue }: any) => h(ElInput, {
            type: 'textarea',
            rows: 4,
            readonly: true,
            placeholder: '无',
            modelValue: typeof itemValue === 'string'
              ? itemValue
              : JSON.stringify(itemValue),
          }),
        },
      },
    ],
  }))

  function showDetail(params: any) {
    Object.assign(detailValues.value, params)
    detailVisible.value = true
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
