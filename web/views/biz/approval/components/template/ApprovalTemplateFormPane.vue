<script setup lang="ts">
/**
 * 审批模板表单选择：从低代码表单设计中下拉选择已建好的表单，并预览字段。
 */
import type { IApprovalFormSchema } from '~shared/types'
import type { LowcodeFormDetailResDto } from '~web/apis/globals'
import { computed } from 'vue'
import { flattenApprovalWidgets } from '~shared/utils'

defineOptions({
  name: 'ApprovalTemplateFormPane',
})

const props = defineProps<{
  forms: LowcodeFormDetailResDto[]
  loading: boolean
  originFormId?: string
  savedFormVersion?: number | null
}>()

const emit = defineEmits<{
  sync: []
}>()

const selectedFormId = defineModel<string>('selectedFormId', { required: true })

const selectedForm = computed(() => props.forms.find(form => form.id === selectedFormId.value))
const fields = computed(() => {
  const schema = selectedForm.value?.formSchema as unknown as IApprovalFormSchema | undefined

  return flattenApprovalWidgets(schema)
})
const formOutdated = computed(() => Boolean(
  props.originFormId
  && props.originFormId === selectedFormId.value
  && selectedForm.value
  && props.savedFormVersion !== selectedForm.value.version,
))
</script>

<template>
  <div class="template-section__hint template-pane__hint">
    审批模板通过下拉选择已建好的表单，可在「低代码 → 表单设计」中维护；保存模板时会同步所选表单的最新配置
  </div>
  <el-form label-width="90px">
    <el-form-item label="表单" required>
      <el-select
        v-model="selectedFormId"
        filterable
        :loading="loading"
        placeholder="请选择表单"
        style="width: 100%"
      >
        <el-option
          v-for="form in forms"
          :key="form.id"
          :label="`${form.formName}（${form.formKey}）`"
          :value="form.id"
        />
      </el-select>
    </el-form-item>
  </el-form>

  <el-alert
    v-if="formOutdated && selectedForm"
    class="approval-form-outdated"
    type="warning"
    :closable="false"
    show-icon
  >
    <template #title>
      表单已更新：当前模板使用 v{{ savedFormVersion ?? '未记录' }}，表单最新版本为 v{{ selectedForm.version }}
    </template>
    <div class="approval-form-outdated__body">
      保存模板后会同步最新表单配置，也可直接点击同步并保存。
      <el-button type="warning" size="small" @click="emit('sync')">
        同步最新表单并保存
      </el-button>
    </div>
  </el-alert>

  <template v-if="selectedForm">
    <el-descriptions :column="2" border size="small">
      <el-descriptions-item label="表单名称">
        {{ selectedForm.formName }}
      </el-descriptions-item>
      <el-descriptions-item label="表单标识">
        {{ selectedForm.formKey }}
      </el-descriptions-item>
      <el-descriptions-item label="版本">
        v{{ selectedForm.version }}
      </el-descriptions-item>
      <el-descriptions-item label="字段数量">
        {{ fields.length }}
      </el-descriptions-item>
    </el-descriptions>
    <div class="approval-form-preview">
      <div class="approval-form-preview__title">
        表单字段
      </div>
      <el-space v-if="fields.length > 0" wrap>
        <el-tag v-for="widget in fields" :key="widget.field" type="info">
          {{ widget.title || widget.field }}
        </el-tag>
      </el-space>
      <el-empty v-else description="所选表单还没有字段" :image-size="60" />
    </div>
  </template>
  <el-empty v-else description="请选择表单" :image-size="60" />
</template>

<style scoped>
.approval-form-outdated {
  margin-bottom: 12px;
}

.approval-form-outdated__body {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-top: 4px;
}

.approval-form-preview {
  margin-top: 16px;
}

.approval-form-preview__title {
  margin-bottom: 8px;
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}
</style>
