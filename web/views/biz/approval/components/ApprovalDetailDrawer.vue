<script setup lang="ts">
/**
 * 审批详情抽屉：实例信息、表单内容、节点进度与流转日志。
 *
 * 数据一次拉全（`/approval/instance/:id`），模板快照里的表单配置用于把 formData 还原成可读文本；
 * 审批动作不在这里做，由列表页的审批弹窗负责。
 */
import type { IApprovalMultiModeEnum } from '~shared/enums'
import type { IApprovalFormFile, IApprovalFormSchema, IApprovalFormValue, IApprovalTemplateSnapshot } from '~shared/types'
import type { ApprovalInstanceDetailResDto } from '~web/apis/globals'
import { computed, ref } from 'vue'
import { ApprovalMultiModeEnum } from '~shared/enums'
import { APPROVAL_WIDGET_NAMES, createEmptyApprovalFormSchema, flattenApprovalWidgets, formatApprovalWidgetValue, LOWCODE_WIDGET_NAMES } from '~shared/utils'
import {
  formatTime,
  instanceStatusLabel,
  instanceStatusTagType,
  logActionLabel,
  readLogDetail,
  taskStatusLabel,
  taskStatusTagType,
} from '../utils'

defineOptions({
  name: 'ApprovalDetailDrawer',
})

const emit = defineEmits<{
  closed: []
}>()

const visible = ref(false)
const loading = ref(false)
const detail = ref<ApprovalInstanceDetailResDto>()

/** 实例上的模板快照与表单值在接口类型里是 object，这里收口成共享类型 */
const snapshot = computed(() => detail.value?.instance.templateSnapshot as unknown as IApprovalTemplateSnapshot | undefined)
const formSchema = computed<IApprovalFormSchema>(() => snapshot.value?.formSchema ?? createEmptyApprovalFormSchema())
const formData = computed(() => (detail.value?.instance.formData ?? {}) as IApprovalFormValue)

/** 附件控件的文件记录，供详情页生成可下载链接 */
function readFiles(value: unknown): IApprovalFormFile[] {
  const list = Array.isArray(value)
    ? value
    : [
        value,
      ]

  return list.filter((item): item is IApprovalFormFile =>
    Boolean(item)
    && typeof item === 'object'
    && typeof (item as IApprovalFormFile).id === 'string')
}

const formEntries = computed(() => flattenApprovalWidgets(formSchema.value).map(widget => ({
  title: widget.title || widget.field || '-',
  text: formatApprovalWidgetValue(widget, formData.value[widget.field]),
  files: widget.name === APPROVAL_WIDGET_NAMES.UPLOAD
    || widget.name === LOWCODE_WIDGET_NAMES.UPLOAD
    || widget.name === LOWCODE_WIDGET_NAMES.IMAGE
    ? readFiles(formData.value[widget.field])
    : [],
})))

const currentNode = computed(() => detail.value?.instance.currentNodeOrder ?? null)

/** 私有附件先换取下载地址，再打开新窗口 */
async function downloadFile(file: IApprovalFormFile) {
  const result = await Apis.Storage.getFileUrl({
    pathParams: {
      id: file.id,
    },
    params: {
      download: true,
    },
  })

  if (result?.url) {
    window.open(result.url, '_blank')
  }
}

function multiModeLabel(mode: unknown) {
  return ApprovalMultiModeEnum.label(mode as IApprovalMultiModeEnum)
}

/** 日志补充说明：转交 / 加签 / 跳过节点等动作的对象与原因 */
function logActionDetail(log: { action: string, detail: unknown }): string {
  const detail = readLogDetail(log.detail)

  switch (log.action) {
    case 'TRANSFER': {
      const target = typeof detail.toUserName === 'string'
        ? detail.toUserName
        : '-'

      return detail.byAdmin === true
        ? `管理员改派给 ${target}`
        : `转交给 ${target}`
    }
    case 'ADD_SIGNER': {
      const names = Array.isArray(detail.approverNames)
        ? detail.approverNames.join('、')
        : '-'

      return `加签审批人：${names}`
    }
    case 'SKIP_NODE':
      return '原因：该节点没有可用审批人，已自动跳过'
    case 'SUBMIT':
      return detail.periodic === true
        ? '周期任务自动发起'
        : ''
    default:
      return ''
  }
}

/** 日志关联的节点名称 */
function logNodeName(detail: unknown): string {
  const value = readLogDetail(detail).nodeName

  return typeof value === 'string'
    ? value
    : ''
}

/** 日志里的审批意见 */
function logComment(detail: unknown): string {
  const value = readLogDetail(detail).comment

  return typeof value === 'string'
    ? value
    : ''
}

async function load(instanceId: string) {
  try {
    loading.value = true
    detail.value = await Apis.ApprovalInstance.findDetail({
      pathParams: { id: instanceId },
    })
  }
  catch {
    visible.value = false
  }
  finally {
    loading.value = false
  }
}

/** 打开指定实例的详情 */
function open(instanceId: string) {
  detail.value = undefined
  visible.value = true
  load(instanceId)
}

defineExpose({
  open,
})
</script>

<template>
  <el-drawer v-model="visible" title="审批详情" size="720px" destroy-on-close @closed="emit('closed')">
    <div v-loading="loading" class="approval-detail">
      <template v-if="detail">
        <el-descriptions :column="2" border>
          <el-descriptions-item label="标题" :span="2">
            {{ detail.instance.title }}
          </el-descriptions-item>
          <el-descriptions-item label="模板">
            {{ snapshot?.templateName ?? '-' }}
          </el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="instanceStatusTagType(String(detail.instance.status))">
              {{ instanceStatusLabel(String(detail.instance.status)) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="提交时间">
            {{ formatTime(detail.instance.submittedAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="结束时间">
            {{ formatTime(detail.instance.finishedAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="发起人">
            {{ detail.applicantName || '-' }}
          </el-descriptions-item>
          <el-descriptions-item label="发起部门">
            {{ detail.applicantDeptName || '-' }}
          </el-descriptions-item>
          <el-descriptions-item label="当前节点">
            {{ currentNode === null ? '已结束' : `第 ${currentNode} 节点` }}
          </el-descriptions-item>
          <el-descriptions-item label="抄送人">
            {{ detail.ccUsers.length > 0 ? detail.ccUsers.map(user => user.nickName).join('、') : '-' }}
          </el-descriptions-item>
          <el-descriptions-item v-if="detail.resubmitFromTitle" label="重新提交来源" :span="2">
            {{ detail.resubmitFromTitle }}
          </el-descriptions-item>
        </el-descriptions>

        <div class="approval-detail__title">
          表单内容
        </div>
        <el-descriptions :column="1" border>
          <el-descriptions-item
            v-for="(entry, index) in formEntries"
            :key="index"
            :label="entry.title"
          >
            <template v-if="entry.files.length > 0">
              <el-link
                v-for="file in entry.files"
                :key="file.id"
                type="primary"
                :underline="false"
                @click="downloadFile(file)"
              >
                {{ file.name || '附件' }}
              </el-link>
            </template>
            <template v-else>
              {{ entry.text }}
            </template>
          </el-descriptions-item>
        </el-descriptions>

        <div class="approval-detail__title">
          审批进度
        </div>
        <div v-for="node in detail.nodes" :key="node.nodeOrder" class="approval-node">
          <div class="approval-node__header">
            <span class="approval-node__name">{{ node.nodeOrder }}. {{ node.nodeName }}</span>
            <el-tag size="small" type="info">
              {{ multiModeLabel(node.multiMode) }}
            </el-tag>
          </div>
          <div v-for="(task, index) in node.tasks" :key="task.id" class="approval-node__task">
            <span class="approval-node__approver">{{ node.approverNames[index] ?? '-' }}</span>
            <el-tag v-if="node.originApproverNames?.[index]" size="small" type="info">
              受 {{ node.originApproverNames[index] }} 委托
            </el-tag>
            <el-tag v-if="task.isAddedSigner === '1'" size="small" type="warning">
              加签
            </el-tag>
            <el-tag v-if="node.transferFromNames?.[index]" size="small" type="info">
              由 {{ node.transferFromNames[index] }} 转交
            </el-tag>
            <el-tag size="small" :type="taskStatusTagType(String(task.status))">
              {{ taskStatusLabel(String(task.status)) }}
            </el-tag>
            <span class="approval-node__comment">{{ task.comment || '无意见' }}</span>
            <span class="approval-node__time">{{ formatTime(task.actedAt) }}</span>
          </div>
        </div>

        <div class="approval-detail__title">
          流转日志
        </div>
        <el-timeline>
          <el-timeline-item
            v-for="log in detail.logs"
            :key="log.id"
            :timestamp="formatTime(log.createdAt)"
            placement="top"
          >
            <div class="approval-log__action">
              {{ log.operatorName || '-' }} {{ logActionLabel(String(log.action)) }}
              <span v-if="logNodeName(log.detail)" class="approval-log__node">
                （{{ logNodeName(log.detail) }}）
              </span>
              <span v-if="logActionDetail(log)" class="approval-log__node">
                {{ logActionDetail(log) }}
              </span>
            </div>
            <div v-if="logComment(log.detail)" class="approval-log__comment">
              {{ logComment(log.detail) }}
            </div>
          </el-timeline-item>
        </el-timeline>
      </template>
    </div>
  </el-drawer>
</template>

<style scoped>
.approval-detail__title {
  margin: 20px 0 12px;
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.approval-node {
  margin-bottom: 12px;
  padding: 12px;
  border-radius: 4px;
  background: var(--el-fill-color-lighter);
}

.approval-node__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.approval-node__name {
  font-weight: 600;
}

.approval-node__task {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;

  padding: 4px 0;

  font-size: 13px;
}

.approval-node__approver {
  min-width: 72px;
  font-weight: 500;
}

.approval-node__comment {
  flex: 1;
  min-width: 120px;
  color: var(--el-text-color-regular);
}

.approval-node__time {
  color: var(--el-text-color-secondary);
}

.approval-log__action {
  font-weight: 500;
}

.approval-log__node {
  font-weight: 400;
  color: var(--el-text-color-secondary);
}

.approval-log__comment {
  margin-top: 4px;
  font-size: 13px;
  color: var(--el-text-color-regular);
}
</style>
