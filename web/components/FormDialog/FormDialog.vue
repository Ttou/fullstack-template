<script setup lang="ts">
import type { VxeFormInstance } from 'vxe-pc-ui'
/**
 * 弹窗配置表单
 *
 * 使用 el-dialog + vxe-form 组合，页面直接传入 vxe-form 原生 items / rules。
 */
import type { IFormDialogProps, IFormValues, IGridFormConfig } from '~web/types/components'
import { ElButton, ElDialog, ElMessage } from 'element-plus'
import { computed, ref, useSlots } from 'vue'
import { getFirstValidateMessage, toVxeFormRules } from '~web/utils'

defineOptions({
  name: 'FormDialog',
})

const props = withDefaults(defineProps<{
  visible?: boolean
  modelValue?: IFormValues
  dialog?: IFormDialogProps
  form?: IGridFormConfig
}>(), {
  visible: false,
  modelValue: () => ({}),
  dialog: () => ({}),
})

const emit = defineEmits<{
  'update:visible': [value: boolean]
  'update:modelValue': [value: IFormValues]
  'confirm': [values: IFormValues]
  'cancel': []
  'close': []
  'confirmError': [errMap: any]
}>()

const slots = useSlots()
const formRef = ref<VxeFormInstance>()

const visibleModel = computed({
  get: () => props.visible,
  set: (value: boolean) => emit('update:visible', value),
})

const dialogTitle = computed(() => props.dialog?.title ?? '')
const dialogWidth = computed(() => props.dialog?.width ?? '460px')
const dialogTop = computed(() => props.dialog?.top ?? '15vh')
const hasFooter = computed(() => props.dialog?.hasFooter !== false)
const confirmLoading = computed(() => props.dialog?.confirmLoading === true)
const cancelText = computed(() => props.dialog?.cancelText || '取消')
const confirmText = computed(() => props.dialog?.confirmText || '确定')
const closeOnClickModal = computed(() => props.dialog?.closeOnClickModal === true)
const closeOnPressEscape = computed(() => props.dialog?.closeOnPressEscape === true)
const destroyOnClose = computed(() => props.dialog?.destroyOnClose === true)
const appendToBody = computed(() => props.dialog?.appendToBody === true)

const vxeFormProps = computed(() => ({
  data: props.modelValue,
  items: props.form?.items ?? [],
  rules: toVxeFormRules(props.form?.rules),
  titleWidth: typeof props.form?.titleWidth === 'number'
    ? `${props.form.titleWidth}px`
    : (props.form?.titleWidth ?? '120px'),
  titleAlign: props.form?.titleAlign ?? 'right',
  titleAsterisk: true,
  span: props.form?.span ?? 24,
}))

async function handleConfirm() {
  const errMap = await formRef.value?.validate()
  const hasError = Boolean(errMap && Object.keys(errMap).length > 0)
  if (hasError) {
    ElMessage.warning(getFirstValidateMessage(errMap))
    emit('confirmError', errMap)
    return
  }

  emit('confirm', { ...props.modelValue })
}

function handleClose() {
  emit('cancel')
  emit('close')
}
</script>

<template>
  <ElDialog
    v-model="visibleModel"
    class="form-dialog"
    :title="dialogTitle"
    :width="dialogWidth"
    :top="dialogTop"
    :close-on-click-modal="closeOnClickModal"
    :close-on-press-escape="closeOnPressEscape"
    :destroy-on-close="destroyOnClose"
    :append-to-body="appendToBody"
    @close="handleClose"
  >
    <vxe-form
      ref="formRef"
      class="config-form"
      v-bind="vxeFormProps"
    >
      <template v-for="(_, slotName) in slots" :key="slotName" #[slotName]="slotProps">
        <slot :name="slotName" v-bind="slotProps ?? {}" />
      </template>
    </vxe-form>
    <template v-if="hasFooter" #footer>
      <div class="form-dialog__footer">
        <ElButton @click="visibleModel = false">
          {{ cancelText }}
        </ElButton>
        <ElButton type="primary" :loading="confirmLoading" @click="handleConfirm">
          {{ confirmText }}
        </ElButton>
      </div>
    </template>
  </ElDialog>
</template>

<style scoped>
.form-dialog__footer {
  display: flex;
  gap: 12px;
  justify-content: flex-end;
}

.form-dialog :deep(.el-dialog__body) {
  padding-top: 16px;
}
</style>
