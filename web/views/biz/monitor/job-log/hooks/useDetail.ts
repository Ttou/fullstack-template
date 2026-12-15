import type { SysJobLogEntityDto } from '~web/apis/globals'
import type { IFormDialogProps, IGridFormConfig } from '~web/types/components'
import { ElTag, ElText } from 'element-plus'
import { computed, h, ref } from 'vue'
import { JobRunStatusEnum, JobTriggerTypeEnum } from '~shared/enums'
import { formatTime } from '~shared/utils'

/** 调度日志详情：只读展示状态、耗时与完整结果/失败堆栈 */
export function useDetail() {
  const detailVisible = ref(false)
  const detailValues = ref<Partial<SysJobLogEntityDto>>({})

  const detailDialogProps = computed<IFormDialogProps>(() => ({
    title: '执行详情',
    width: '900px',
    hasFooter: false,
    destroyOnClose: true,
  }))

  const detailFormProps = computed<IGridFormConfig>(() => ({
    titleWidth: '120px',
    titleAlign: 'right',
    span: 12,
    items: [
      {
        field: 'jobName',
        title: '任务名称',
        itemRender: {
          name: 'ElInput',
          props: { disabled: true },
        },
      },
      {
        field: 'jobKey',
        title: '任务处理器',
        itemRender: {
          name: 'ElInput',
          props: { disabled: true },
        },
      },
      {
        field: 'triggerType',
        title: '执行方式',
        slots: {
          default: ({ itemValue }: any) => h(ElText, {}, () => JobTriggerTypeEnum.label(itemValue as never)),
        },
      },
      {
        field: 'status',
        title: '执行状态',
        slots: {
          default: ({ itemValue }: any) => h(ElTag, {
            type: itemValue === JobRunStatusEnum.SUCCESS
              ? 'success'
              : 'danger',
          }, {
            default: () => JobRunStatusEnum.label(itemValue as never),
          }),
        },
      },
      {
        field: 'triggerBy',
        title: '触发人',
        slots: {
          default: ({ itemValue }: any) => h(ElText, {}, () => itemValue ?? '-'),
        },
      },
      {
        field: 'costTime',
        title: '耗时',
        slots: {
          default: ({ itemValue }: any) => h(ElText, {}, () => `${itemValue} ms`),
        },
      },
      {
        field: 'startedAt',
        title: '开始时间',
        slots: {
          default: ({ itemValue }: any) => h(ElText, {}, () => formatTime(itemValue as string)),
        },
      },
      {
        field: 'endedAt',
        title: '结束时间',
        slots: {
          default: ({ itemValue }: any) => h(ElText, {}, () => itemValue
            ? formatTime(itemValue as string)
            : '-'),
        },
      },
      {
        field: 'message',
        title: '执行结果',
        span: 24,
        itemRender: {
          name: 'ElInput',
          props: {
            type: 'textarea',
            rows: 6,
            readonly: true,
            placeholder: '无',
          },
        },
      },
      {
        field: 'errorMsg',
        title: '失败信息',
        span: 24,
        itemRender: {
          name: 'ElInput',
          props: {
            type: 'textarea',
            rows: 8,
            readonly: true,
            placeholder: '无',
          },
        },
      },
    ],
  }))

  function showDetail(params: Partial<SysJobLogEntityDto>) {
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
