<script setup lang="ts">
/**
 * 审批模板编辑抽屉：基本信息 + 周期性发起 + 表单选择 + 流程设计。
 *
 * 审批流程只通过流程图配置：保存时提交 `flowGraph`，审批节点表由服务端按图派生。
 * 表单从低代码「表单设计」中下拉选择，保存模板时服务端会复制所选表单的最新配置；
 * 表单控件的二次校验由服务端按控件配置完成。
 */
import type { IApprovalFlowGraph, IApprovalFormSchema } from '~shared/types'
import type { LowcodeFormDetailResDto } from '~web/apis/globals'
import type { BasicForm, ConditionFieldOption, PeriodicForm, SelectOption } from './template/approval-template.shared'
import { ElMessage, ElMessageBox, ElNotification } from 'element-plus'
import { computed, reactive, ref, watch } from 'vue'
import { YesOrNoEnum } from '~shared/enums'
import { collectApprovalNodes, createEmptyApprovalFormSchema, flattenApprovalWidgets } from '~shared/utils'
import { useDict } from '~web/hooks'
import { normalizeCronExpression } from './template/approval-template.shared'
import ApprovalTemplateBasicPane from './template/ApprovalTemplateBasicPane.vue'
import ApprovalTemplateFlowPane from './template/ApprovalTemplateFlowPane.vue'
import ApprovalTemplateFormPane from './template/ApprovalTemplateFormPane.vue'
import ApprovalTemplatePeriodicPane from './template/ApprovalTemplatePeriodicPane.vue'
import { createEmptyFlowGraph, flowGraphSignature, validateFlowGraph } from './template/flow/flow-graph'

defineOptions({
  name: 'ApprovalTemplateDrawer',
})

const emit = defineEmits<{
  success: []
}>()

const visible = ref(false)
/** 抽屉内的分区标签：基本信息 / 表单选择 / 周期性发起 / 流程设计 */
const activeTab = ref('basic')
const loading = ref(false)
const isEdit = ref(false)
const editId = ref('')
const basicForm = reactive<BasicForm>({
  templateKey: '',
  templateName: '',
  category: '',
  remark: '',
  isAvailable: true,
})
/** 周期性发起：启用后由服务端调度按 cron 自动生成实例 */
const periodic = reactive<PeriodicForm>({
  enabled: false,
  cron: '',
  applicantId: '',
})
/** 抄送人只知会不参与审批，模板级配置，发起时展开 */
const ccUserIds = ref<string[]>([])
/** 流程图：模板与运行态推进的唯一配置来源 */
const flowGraph = ref<IApprovalFlowGraph>(createEmptyFlowGraph())
const userOptions = ref<SelectOption[]>([])
const roleOptions = ref<SelectOption[]>([])
const optionsLoaded = ref(false)
const flowPaneRef = ref<{ flush: () => IApprovalFlowGraph }>()
/** 可选的已建表单与当前选中表单 */
const forms = ref<LowcodeFormDetailResDto[]>([])
const formsLoading = ref(false)
const selectedFormId = ref('')
/** 编辑态来源表单 ID 与模板保存时记录的表单版本，用于提示表单已更新 */
const originFormId = ref('')
const savedFormVersion = ref<number | null>(null)
const selectedForm = computed(() => forms.value.find(form => form.id === selectedFormId.value))

/** 模板分类走字典 approval_category，保留手工输入以兼容历史分类 */
const dict = useDict(['approval_category'])
const categoryOptions = computed<SelectOption[]>(() => (dict.value.get('approval_category') ?? []).map(item => ({
  label: item.dictLabel,
  value: item.dictValue,
})))

/** 条件字段候选：只能引用当前表单里带字段名的组件 */
const conditionFieldOptions = ref<ConditionFieldOption[]>([])

const drawerTitle = computed(() => isEdit.value
  ? '编辑审批模板'
  : '新建审批模板')

function resetForm() {
  Object.assign(basicForm, {
    templateKey: '',
    templateName: '',
    category: '',
    remark: '',
    isAvailable: true,
  })
  Object.assign(periodic, {
    enabled: false,
    cron: '',
    applicantId: '',
  })
  ccUserIds.value = []
  flowGraph.value = createEmptyFlowGraph()
  selectedFormId.value = ''
  originFormId.value = ''
  savedFormVersion.value = null
}

async function loadForms() {
  try {
    formsLoading.value = true
    forms.value = await Apis.LowcodeForm.findList()
  }
  catch {
    forms.value = []
  }
  finally {
    formsLoading.value = false
  }
}

async function loadApproverOptions() {
  if (optionsLoaded.value) {
    return
  }

  const [users, roles] = await Promise.all([
    Apis.SystemUser.findPage({
      data: { page: 1, pageSize: 1000 },
    }),
    Apis.SystemRole.findPage({
      data: { page: 1, pageSize: 1000 },
    }),
  ])

  userOptions.value = users.data.map(item => ({ label: item.nickName, value: item.id }))
  roleOptions.value = roles.data.map(item => ({ label: item.roleName, value: item.id }))
  optionsLoaded.value = true
}

/** 当前选中表单的表单配置 */
function readSelectedFormSchema(): IApprovalFormSchema {
  return (selectedForm.value?.formSchema ?? createEmptyApprovalFormSchema()) as unknown as IApprovalFormSchema
}

function refreshConditionFields() {
  conditionFieldOptions.value = flattenApprovalWidgets(readSelectedFormSchema()).map(widget => ({
    label: widget.title || widget.field,
    value: widget.field,
    options: (widget.options?.options ?? []).map(option => ({
      label: option.label ?? String(option.value),
      value: String(option.value),
    })),
  }))
}

watch(selectedFormId, () => {
  refreshConditionFields()
})

async function loadDetail(templateId: string) {
  try {
    loading.value = true

    const detail = await Apis.ApprovalTemplate.findDetail({
      pathParams: { id: templateId },
    })

    Object.assign(basicForm, {
      templateKey: detail.templateKey,
      templateName: detail.templateName,
      category: detail.category,
      remark: detail.remark ?? '',
      isAvailable: detail.isAvailable === YesOrNoEnum.YES,
    })
    Object.assign(periodic, {
      enabled: detail.periodicEnabled === YesOrNoEnum.YES,
      cron: normalizeCronExpression(detail.periodicCron ?? ''),
      applicantId: detail.periodicApplicantId ?? '',
    })
    ccUserIds.value = detail.ccUserIds ?? []

    // 生成的接口类型把 json 列标成 object，这里按存储结构收窄
    const storedGraph = detail.flowGraph as unknown as IApprovalFlowGraph | null

    flowGraph.value = storedGraph ?? createEmptyFlowGraph()
    originFormId.value = detail.formId ?? ''
    savedFormVersion.value = detail.formVersion ?? null
    selectedFormId.value = detail.formId ?? ''

    if (selectedFormId.value && !forms.value.some(form => form.id === selectedFormId.value)) {
      try {
        const form = await Apis.LowcodeForm.findDetail({
          pathParams: { id: selectedFormId.value },
        })
        forms.value = [form, ...forms.value]
      }
      catch {}
    }

    refreshConditionFields()
    markInitial()
  }
  catch {
    visible.value = false
  }
  finally {
    loading.value = false
  }
}

/** 打开抽屉：传 id 为编辑，否则新建 */
async function open(templateId?: string) {
  visible.value = true
  activeTab.value = 'basic'
  isEdit.value = Boolean(templateId)
  editId.value = templateId ?? ''
  resetForm()
  refreshConditionFields()
  await Promise.all([
    loadApproverOptions(),
    loadForms(),
  ])

  if (templateId) {
    await loadDetail(templateId)
  }
  else {
    markInitial()
  }
}

/** 当前编辑内容的指纹：关闭前据此判断是否有未保存修改 */
const initialSignature = ref('')

function currentSignature() {
  return JSON.stringify({
    basicForm,
    periodic,
    ccUserIds: ccUserIds.value,
    flowGraph: flowGraphSignature(flowGraph.value),
    selectedFormId: selectedFormId.value,
  })
}

function markInitial() {
  initialSignature.value = currentSignature()
}

function hasUnsavedChanges() {
  return initialSignature.value !== currentSignature()
}

/** 用户主动关闭（取消 / 右上角 / ESC）时确认，程序化保存成功关闭不触发 */
function handleBeforeClose(done: () => void) {
  if (!hasUnsavedChanges()) {
    done()
    return
  }

  // 确认键是「继续编辑」：默认焦点与回车都落在安全操作上，误触不会丢修改
  ElMessageBox.confirm('当前修改尚未保存，确定关闭吗？', '提示', {
    type: 'warning',
    confirmButtonText: '继续编辑',
    cancelButtonText: '放弃修改',
  })
    .catch((action) => {
      if (action === 'cancel') {
        done()
      }
    })
}

async function handleCancel() {
  if (!hasUnsavedChanges()) {
    visible.value = false
    return
  }

  try {
    await ElMessageBox.confirm('当前修改尚未保存，确定关闭吗？', '提示', {
      type: 'warning',
      confirmButtonText: '继续编辑',
      cancelButtonText: '放弃修改',
    })
  }
  catch (action) {
    if (action === 'cancel') {
      visible.value = false
    }
  }
}

function validateForm(): string | null {
  if (!basicForm.templateKey.trim()) {
    return '请填写模板标识'
  }

  if (!basicForm.templateName.trim()) {
    return '请填写模板名称'
  }

  if (!basicForm.category.trim()) {
    return '请填写分类'
  }

  if (!selectedFormId.value) {
    return '请选择表单'
  }

  const fields = flattenApprovalWidgets(readSelectedFormSchema())

  if (fields.length === 0) {
    return '所选表单没有可用字段，请到表单设计中配置'
  }

  const duplicated = fields.find((field, index) => fields.findIndex(item => item.field === field.field) !== index)

  if (duplicated) {
    return `表单字段「${duplicated.field}」重复，请修改字段名`
  }

  if (periodic.enabled) {
    if (!periodic.cron.trim()) {
      return '启用周期性发起时必须填写 cron 表达式'
    }

    if (!periodic.applicantId) {
      return '启用周期性发起时必须选择发起人'
    }

    const hasSelfSelect = collectApprovalNodes(flowGraph.value)
      .some(node => node.data.approverType === 'SELF_SELECT')

    if (hasSelfSelect) {
      return '含「发起人自选」节点的模板不支持周期性发起'
    }
  }

  return null
}

function buildPayload() {
  return {
    templateKey: basicForm.templateKey.trim(),
    templateName: basicForm.templateName.trim(),
    category: basicForm.category.trim(),
    remark: basicForm.remark.trim() || undefined,
    isAvailable: basicForm.isAvailable,
    periodicEnabled: periodic.enabled,
    periodicCron: periodic.enabled
      ? periodic.cron.trim()
      : undefined,
    periodicApplicantId: periodic.enabled
      ? periodic.applicantId
      : undefined,
    ccUserIds: ccUserIds.value,
    formId: selectedFormId.value,
    flowGraph: flowPaneRef.value?.flush() ?? flowGraph.value,
  }
}

async function confirm() {
  // 画布可能还在防抖窗口内，保存前强制同步一次
  flowGraph.value = flowPaneRef.value?.flush() ?? flowGraph.value

  const error = validateForm()

  if (error) {
    ElMessage.warning(error)
    return
  }

  // 结构校验：连线、分支默认边、可达性与条件字段
  const formFields = new Set(flattenApprovalWidgets(readSelectedFormSchema())
    .map(widget => widget.field)
    .filter((field): field is string => Boolean(field)))
  const graphError = validateFlowGraph(flowGraph.value, formFields)

  if (graphError) {
    ElMessage.warning(graphError)
    return
  }

  try {
    loading.value = true

    const payload = buildPayload()

    if (isEdit.value) {
      await Apis.ApprovalTemplate.update({
        data: { ...payload, id: editId.value },
      })
    }
    else {
      await Apis.ApprovalTemplate.create({
        data: payload,
      })
    }

    visible.value = false
    ElNotification.success({
      title: '通知',
      message: isEdit.value
        ? '编辑成功'
        : '新增成功',
    })
    emit('success')
  }
  catch {}
  finally {
    loading.value = false
  }
}

defineExpose({
  open,
})
</script>

<template>
  <el-drawer
    v-model="visible"
    :title="drawerTitle"
    size="1200px"
    destroy-on-close
    :close-on-click-modal="false"
    :before-close="handleBeforeClose"
  >
    <div v-loading="loading" class="template-drawer">
      <el-tabs v-model="activeTab" class="template-tabs" type="border-card">
        <el-tab-pane label="基本信息" name="basic">
          <ApprovalTemplateBasicPane
            v-model:cc-user-ids="ccUserIds"
            :basic-form="basicForm"
            :is-edit="isEdit"
            :category-options="categoryOptions"
            :user-options="userOptions"
          />
        </el-tab-pane>

        <el-tab-pane label="周期性发起" name="periodic">
          <ApprovalTemplatePeriodicPane :periodic="periodic" :user-options="userOptions" />
        </el-tab-pane>

        <el-tab-pane label="表单选择" name="form">
          <ApprovalTemplateFormPane
            v-model:selected-form-id="selectedFormId"
            :forms="forms"
            :loading="formsLoading"
            :origin-form-id="originFormId"
            :saved-form-version="savedFormVersion"
            @sync="confirm"
          />
        </el-tab-pane>

        <el-tab-pane label="流程设计" name="flow" lazy>
          <ApprovalTemplateFlowPane
            ref="flowPaneRef"
            v-model:flow-graph="flowGraph"
            :user-options="userOptions"
            :role-options="roleOptions"
            :condition-field-options="conditionFieldOptions"
          />
        </el-tab-pane>
      </el-tabs>
    </div>
    <template #footer>
      <el-button @click="handleCancel">
        取消
      </el-button>
      <el-button type="primary" :loading="loading" @click="confirm">
        保存
      </el-button>
    </template>
  </el-drawer>
</template>

<style src="./template/approval-template.css"></style>

<style scoped>
/* 抽屉内固定一屏：内容区吃掉剩余高度，流程画布按可用空间自适应，避免整页被撑出滚动条 */
.template-drawer {
  display: flex;
  flex-direction: column;
  gap: 16px;
  height: 100%;
}

.template-tabs {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}

.template-tabs :deep(.el-tabs__content) {
  overflow: auto;
  display: flex;
  flex: 1;

  min-height: 0;
  padding-top: 4px;
}

.template-tabs :deep(.el-tab-pane) {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}
</style>
