<script setup lang="ts">
/**
 * 发起审批弹窗：选择启用中的模板，用 vxe-form-view 渲染模板设计出的表单。
 *
 * 控件由 vxe-form-view + plugin-render-element 的 El* 渲染器输出；
 * 表单配置由模板保存（设计器产出），这里只负责渲染、前端校验与取值；
 * 服务端会按同一份配置再做一次兜底校验。
 */
import type { IApprovalFormSchema, IApprovalFormValue, IApprovalTemplateSnapshot, ILowcodePageApiConfig } from '~shared/types'
import type { ApprovalApproverCandidateDto, ApprovalAvailableTemplateDto, SysApprovalInstanceEntityDto } from '~web/apis/globals'
import { ElMessage, ElMessageBox, ElNotification } from 'element-plus'
import { computed, provide, ref } from 'vue'
import { APPROVAL_WIDGET_NAMES, createEmptyApprovalFormSchema, flattenApprovalWidgets, generateId, LOWCODE_WIDGET_NAMES } from '~shared/utils'
import { createLowcodeApiRuntimeContext, LOWCODE_API_CONTEXT_KEY } from '../../lowcode/api-runtime'
import LowcodeFormRenderer from '../../lowcode/components/LowcodeFormRenderer.vue'
import { normalizeApprovalUploadValue } from '../upload'

defineOptions({
  name: 'ApprovalSubmitDialog',
})

const emit = defineEmits<{
  success: []
}>()

const visible = ref(false)
const loading = ref(false)
const templateLoading = ref(false)
const templates = ref<ApprovalAvailableTemplateDto[]>([])
const approverCandidates = ref<ApprovalApproverCandidateDto[]>([])
const candidateLoading = ref(false)
const selectedTemplateId = ref('')
const title = ref('')
const formSchema = ref<IApprovalFormSchema | null>(null)
const formData = ref<IApprovalFormValue>({})
/** 自选节点 -> 申请人选择的审批人 */
const nodeApproverMap = ref<Record<number, string[]>>({})
/** 驳回后重新提交时的来源实例 */
const resubmitFromId = ref('')
/** 本次提交的幂等键：重复点击或网络重试只会生成一张单 */
const requestId = ref('')
/** 原模板已更新时，用户确认后才允许重新提交 */
const confirmResubmitVersionChange = ref(false)
const formViewRef = ref<{ validate: () => Promise<Record<string, unknown> | void> }>()

/** 表单渲染选项：沿用横向紧凑布局，表单自己控制标题宽度 */
const formOptions = {
  vertical: false,
  titleWidth: '110px',
  titleAlign: 'right',
}

const template = computed(() => templates.value.find(item => item.id === selectedTemplateId.value))

provide(LOWCODE_API_CONTEXT_KEY, createLowcodeApiRuntimeContext({
  getConfig: () => template.value?.apiConfig as unknown as ILowcodePageApiConfig | null | undefined,
  getDesignId: () => '',
  getDesignKey: () => '',
}))

/** 当前模板里需要申请人自选审批人的节点 */
const selfSelectNodes = computed(() => template.value?.selfSelectNodes ?? [])

const hasFormFields = computed(() => flattenApprovalWidgets(formSchema.value).length > 0)

function cloneSchema(schema: IApprovalFormSchema): IApprovalFormSchema {
  return JSON.parse(JSON.stringify(schema)) as IApprovalFormSchema
}

async function loadTemplates() {
  try {
    templateLoading.value = true
    templates.value = await Apis.ApprovalInstance.availableTemplate()
    selectedTemplateId.value = templates.value[0]?.id ?? ''
    applyTemplateRules()
  }
  catch {
    templates.value = []
    rules.value = []
  }
  finally {
    templateLoading.value = false
  }
}

/** 已选审批人必须保留在候选列表里，避免远端搜索后标签丢失 */
function mergeSelectedCandidates(list: ApprovalApproverCandidateDto[]) {
  const selectedIds = new Set(Object.values(nodeApproverMap.value).flat())
  const retained = approverCandidates.value.filter(candidate =>
    selectedIds.has(candidate.id) && !list.some(item => item.id === candidate.id))

  return [
    ...retained,
    ...list,
  ]
}

async function loadApproverCandidates(keyword = '') {
  try {
    candidateLoading.value = true
    const list = await Apis.ApprovalInstance.approverCandidates({
      params: {
        keyword: keyword || undefined,
      },
    })

    approverCandidates.value = mergeSelectedCandidates(list)
  }
  catch {
    approverCandidates.value = []
  }
  finally {
    candidateLoading.value = false
  }
}

/** 切换模板后替换整份配置；上传控件已直接绑定私有附件直传，这里只处理历史值回填 */
function applyTemplateRules(formDataOverride?: IApprovalFormValue) {
  const schema = template.value?.formSchema ?? createEmptyApprovalFormSchema()

  formSchema.value = cloneSchema(schema)
  formData.value = formDataOverride
    ? { ...formDataOverride }
    : {}
  nodeApproverMap.value = {}

  for (const node of selfSelectNodes.value) {
    nodeApproverMap.value[node.nodeOrder] = []
  }
}

function handleTemplateChange() {
  applyTemplateRules()
}

/** 打开弹窗并重新拉取可用模板与自选审批人候选 */
async function open() {
  visible.value = true
  title.value = ''
  resubmitFromId.value = ''
  confirmResubmitVersionChange.value = false
  requestId.value = generateId()
  templates.value = []
  approverCandidates.value = []
  selectedTemplateId.value = ''
  formSchema.value = null
  formData.value = {}
  nodeApproverMap.value = {}
  await Promise.all([
    loadTemplates(),
    loadApproverCandidates(),
  ])
}

/** 驳回后重新提交：用原单的模板、标题与表单值预填，并带回自选节点的原审批人 */
async function openResubmit(instance: SysApprovalInstanceEntityDto) {
  visible.value = true
  title.value = instance.title ?? ''
  resubmitFromId.value = instance.id
  confirmResubmitVersionChange.value = false
  requestId.value = generateId()
  templates.value = []
  approverCandidates.value = []
  selectedTemplateId.value = ''
  formSchema.value = null
  formData.value = {}
  nodeApproverMap.value = {}
  await Promise.all([
    loadTemplates(),
    loadApproverCandidates(),
  ])

  if (!templates.value.some(item => item.id === instance.templateId)) {
    ElMessage.warning('原审批模板已停用或删除，无法重新提交')
    return
  }

  const snapshot = instance.templateSnapshot as unknown as IApprovalTemplateSnapshot
  const currentTemplate = templates.value.find(item => item.id === instance.templateId)

  if (currentTemplate && currentTemplate.version !== snapshot?.version) {
    try {
      await ElMessageBox.confirm(
        `原审批使用模板 v${snapshot?.version ?? '-'}，当前模板已更新到 v${currentTemplate.version}，部分字段可能已变化。确定继续重新提交吗？`,
        '模板已更新',
        {
          type: 'warning',
        },
      )
      confirmResubmitVersionChange.value = true
    }
    catch {
      visible.value = false
      return
    }
  }

  selectedTemplateId.value = instance.templateId
  applyTemplateRules(instance.formData as IApprovalFormValue)

  for (const node of snapshot?.nodes ?? []) {
    if (node.approverType === 'SELF_SELECT' && nodeApproverMap.value[node.nodeOrder]) {
      nodeApproverMap.value[node.nodeOrder] = [...node.approverValues]
    }
  }
}

/** 只收集参与提交的控件值，并归一化附件记录，过滤布局容器的临时字段 */
function collectFormValues(): IApprovalFormValue {
  const values: IApprovalFormValue = {}

  for (const widget of flattenApprovalWidgets(formSchema.value)) {
    const raw = formData.value[widget.field]

    const isUpload = widget.name === APPROVAL_WIDGET_NAMES.UPLOAD
      || widget.name === LOWCODE_WIDGET_NAMES.UPLOAD
      || widget.name === LOWCODE_WIDGET_NAMES.IMAGE

    values[widget.field] = isUpload
      ? normalizeApprovalUploadValue(raw)
      : (raw ?? null) as IApprovalFormValue[string]
  }

  return values
}

async function confirm() {
  if (!selectedTemplateId.value) {
    ElMessage.warning('请选择审批模板')
    return
  }

  if (!hasFormFields.value) {
    ElMessage.warning('该模板还没有配置表单，请联系管理员')
    return
  }

  for (const node of selfSelectNodes.value) {
    if ((nodeApproverMap.value[node.nodeOrder] ?? []).length === 0) {
      ElMessage.warning(`请为节点「${node.nodeName}」选择审批人`)
      return
    }
  }

  const errMap = await formViewRef.value?.validate()

  if (errMap && Object.keys(errMap).length > 0) {
    return
  }

  try {
    loading.value = true

    await Apis.ApprovalInstance.submit({
      data: {
        templateId: selectedTemplateId.value,
        title: title.value.trim() || undefined,
        formData: collectFormValues() as IApprovalFormValue,
        nodeApprovers: selfSelectNodes.value.map(node => ({
          nodeOrder: node.nodeOrder,
          approverIds: nodeApproverMap.value[node.nodeOrder] ?? [],
        })),
        resubmitFromId: resubmitFromId.value || undefined,
        confirmResubmitVersionChange: confirmResubmitVersionChange.value,
        requestId: requestId.value || undefined,
      },
    })

    visible.value = false
    ElNotification.success({
      title: '通知',
      message: '发起成功',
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
  openResubmit,
})
</script>

<template>
  <el-dialog v-model="visible" title="发起审批" width="680px" destroy-on-close>
    <div v-loading="templateLoading">
      <el-form label-width="110px">
        <el-form-item label="审批模板" required>
          <el-select
            v-model="selectedTemplateId"
            placeholder="请选择审批模板"
            style="width: 100%"
            @change="handleTemplateChange"
          >
            <el-option
              v-for="item in templates"
              :key="item.id"
              :label="item.templateName"
              :value="item.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="标题">
          <el-input v-model="title" maxlength="128" show-word-limit placeholder="留空则自动生成" />
        </el-form-item>
      </el-form>

      <el-empty v-if="!templateLoading && templates.length === 0" description="没有可用的审批模板，请联系管理员" :image-size="60" />

      <LowcodeFormRenderer
        v-if="hasFormFields && formSchema"
        :key="selectedTemplateId"
        ref="formViewRef"
        v-model="formData"
        :config="formSchema as unknown as any"
        :form-options="formOptions"
      />

      <template v-if="selfSelectNodes.length > 0">
        <el-divider content-position="left">
          自选审批人
        </el-divider>
        <el-form label-width="110px">
          <el-form-item
            v-for="node in selfSelectNodes"
            :key="node.nodeOrder"
            :label="node.nodeName"
            required
          >
            <el-select
              v-model="nodeApproverMap[node.nodeOrder]"
              multiple
              filterable
              remote
              collapse-tags
              :remote-method="loadApproverCandidates"
              :loading="candidateLoading"
              placeholder="请选择审批人"
              style="width: 100%"
            >
              <el-option
                v-for="item in approverCandidates"
                :key="item.id"
                :label="item.nickName"
                :value="item.id"
              />
            </el-select>
          </el-form-item>
        </el-form>
      </template>
    </div>
    <template #footer>
      <el-button @click="visible = false">
        取消
      </el-button>
      <el-button type="primary" :loading="loading" :disabled="templates.length === 0" @click="confirm">
        提交
      </el-button>
    </template>
  </el-dialog>
</template>
