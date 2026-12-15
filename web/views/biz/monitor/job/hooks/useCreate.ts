import type { MaybeRefOrGetter, Ref } from 'vue'
import type { VxeFormItemProps } from 'vxe-pc-ui'
import type { CreateMonitorJobReqDto } from '~web/apis/globals'
import type { IFormValues, IGridPageInstance } from '~web/types/components'
import { ElNotification } from 'element-plus'
import { computed, ref, toValue, unref } from 'vue'
import { CreateMonitorJobReqDto as CreateMonitorJobDto } from '~shared/dtos'
import { YesOrNoEnum } from '~shared/enums'
import { emptyPayload, toPayload, validatorFormRules } from '~web/utils'

interface IUseCreateParams {
  pageInstance: Ref<IGridPageInstance>
  formItems: MaybeRefOrGetter<VxeFormItemProps[]>
}

// Cron 编辑器需要一个可解析的初始值，默认每天凌晨 3 点，与内置任务保持一致
const DEFAULT_CRON_EXPRESSION = '0 0 3 * * *'

/** 定时任务新增抽屉：默认启用，提交成功后关闭并刷新列表 */
export function useCreate({ pageInstance, formItems }: IUseCreateParams) {
  const createVisible = ref(false)
  const createValues = ref<CreateMonitorJobReqDto>({
    ...emptyPayload<CreateMonitorJobReqDto>(),
    cronExpression: DEFAULT_CRON_EXPRESSION,
    isAvailable: YesOrNoEnum.YES,
  })
  const createConfirmLoading = ref(false)

  const createDrawerProps = computed(() => ({
    title: '新增任务',
    size: 'min(900px, 96vw)',
    confirmLoading: unref(createConfirmLoading),
    destroyOnClose: true,
    form: {
      titleWidth: '120px',
      titleAlign: 'right' as const,
      items: toValue(formItems),
      rules: validatorFormRules(CreateMonitorJobDto),
    },
  }))

  function showCreate() {
    createValues.value = {
      ...emptyPayload<CreateMonitorJobReqDto>(),
      cronExpression: DEFAULT_CRON_EXPRESSION,
      isAvailable: YesOrNoEnum.YES,
    }
    createVisible.value = true
  }

  async function confirmCreate(values: IFormValues) {
    try {
      createConfirmLoading.value = true

      await Apis.MonitorJob.create({
        data: toPayload<CreateMonitorJobReqDto>(values),
      })

      createValues.value = Object.create({})
      createVisible.value = false
      createConfirmLoading.value = false

      ElNotification.success({
        title: '通知',
        message: '新增成功',
      })

      pageInstance.value.getList()
    }
    catch {
      createConfirmLoading.value = false
    }
  }

  return {
    createVisible,
    createValues,
    createDrawerProps,
    showCreate,
    confirmCreate,
  }
}
