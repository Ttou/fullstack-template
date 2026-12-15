<script setup lang="ts">
import type { VxeFormInstance } from 'vxe-pc-ui'
/**
 * 抽屉配置表单
 *
 * 使用 el-drawer + vxe-form 组合，页面直接传入 vxe-form 原生 items / rules。
 */
import type { IFormDrawerProps, IFormValues } from '~web/types/components'
import { ElButton, ElDrawer, ElMessage } from 'element-plus'
import { computed, ref, useSlots } from 'vue'
import { getFirstValidateMessage, toVxeFormRules } from '~web/utils'

defineOptions({
  name: 'FormDrawer',
})

const props = withDefaults(defineProps<IFormDrawerProps & {
  visible?: boolean
  modelValue?: IFormValues
}>(), {
  visible: false,
  modelValue: () => ({}),
  hasFooter: true,
  closeOnClickModal: false,
  closeOnPressEscape: false,
  cancelText: '取消',
  confirmText: '确定',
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

const drawerSize = computed(() => props.size ?? props.width ?? '540px')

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
  <ElDrawer
    v-model="visibleModel"
    class="form-drawer"
    :title="title"
    :size="drawerSize"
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
      <div class="form-drawer__footer">
        <ElButton @click="visibleModel = false">
          {{ cancelText }}
        </ElButton>
        <ElButton type="primary" :loading="confirmLoading" @click="handleConfirm">
          {{ confirmText }}
        </ElButton>
      </div>
    </template>
  </ElDrawer>
</template>

<style scoped>
.form-drawer__footer {
  display: flex;
  gap: 12px;
  justify-content: flex-end;
}
</style>
