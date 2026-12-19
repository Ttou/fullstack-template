<script setup lang="ts">
/**
 * 待我审批：分页展示当前用户的待办任务，支持查看详情、同意、驳回、转交与加签。
 */

import type { VxeFormItemProps } from 'vxe-pc-ui'
import type { VxeGridProps, VxeGridPropTypes } from 'vxe-table'
import type { ApprovalTaskItemDto } from '~web/apis/globals'
import dayjs from 'dayjs'
import { ElMessage, ElMessageBox, ElTag } from 'element-plus'
import { computed, h, onMounted, ref, useTemplateRef } from 'vue'
import { useRoute } from 'vue-router'
import { PermissionEnum } from '~shared/enums'
import { hasPermission } from '~web/directives'
import { useGridPage, useGridSearchForm } from '~web/hooks'
import { createActionColumn, createGridPagerConfig, createGridProxyConfig, gridCheckboxColumn, gridSeqColumn, toPayload } from '~web/utils'
import { ApprovalActionDialog, ApprovalAddSignerDialog, ApprovalDetailDrawer, ApprovalReassignDialog, ApprovalTransferDialog } from '../components'
import { normalizeApprovalListQuery } from '../query'
import { formatTime, renderTaskStatus } from '../utils'

const route = useRoute()
const detailDrawerRef = useTemplateRef<{ open: (id: string) => void }>('detailDrawerRef')
const actionDialogRef = useTemplateRef<{
  open: (target: { taskId: string, nodeName: string }, action?: 'approve' | 'reject') => void
}>('actionDialogRef')
const transferDialogRef = useTemplateRef<{
  open: (target: { taskId: string, nodeName: string }) => void
}>('transferDialogRef')
const addSignerDialogRef = useTemplateRef<{
  open: (target: { taskId: string, nodeName: string }) => void
}>('addSignerDialogRef')
const reassignDialogRef = useTemplateRef<{
  open: (target: { taskId: string, nodeName: string, approverName: string }) => void
}>('reassignDialogRef')

/** 管理员可切换到全部待办视图，处理停用账号等异常待办 */
const scope = ref<'mine' | 'all'>('mine')
const onlyUnavailable = ref(false)
const canReassign = computed(() => hasPermission(PermissionEnum.APPROVAL_TASK_REASSIGN))
const canBatchApprove = computed(() => hasPermission(PermissionEnum.APPROVAL_TASK_APPROVE))
/** 批量同意选中的待办，刷新后自动清空 */
const selectedTasks = ref<ApprovalTaskItemDto[]>([])
const batchApproving = ref(false)

const defaultPageInfo = {
  page: 1,
  pageSize: 20,
}

/** 待办已等待时长：超过 24 小时标红提示，方便优先处理 */
function waitedText(value: unknown) {
  if (!value) {
    return '-'
  }

  const hours = dayjs().diff(dayjs(String(value)), 'hour')

  return hours < 1
    ? '1 小时内'
    : `已等待 ${hours} 小时`
}

const searchItems = computed<VxeFormItemProps[]>(() => [
  {
    field: 'title',
    title: '标题',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入标题' },
    },
  },
  ...(scope.value === 'all'
    ? []
    : [
        {
          field: 'createdAt',
          title: '申请时间',
          itemRender: {
            name: 'ElDatePicker',
            props: {
              type: 'datetimerange',
              valueFormat: 'YYYY-MM-DD HH:mm:ss',
            },
          },
        },
      ]),
])

const { formConfig } = useGridSearchForm(searchItems, { showNumber: 3 })

const gridColumns = computed<VxeGridPropTypes.Columns>(() => [
  ...(scope.value === 'mine'
    ? [gridCheckboxColumn]
    : []),
  gridSeqColumn,
  {
    field: 'title',
    title: '标题',
    minWidth: 200,
    align: 'center',
    showOverflow: 'tooltip',
  },
  {
    field: 'taskNodeName',
    title: '审批节点',
    align: 'center',
  },
  ...(scope.value === 'all'
    ? [
        {
          field: 'approverName',
          title: '审批人',
          width: 140,
          align: 'center' as const,
        },
        {
          field: 'approverAvailable',
          title: '审批人状态',
          width: 110,
          align: 'center' as const,
          slots: {
            default: ({ row }: any) => h(ElTag, {
              type: row.approverAvailable ? 'success' : 'danger',
            }, () => row.approverAvailable ? '可用' : '不可用'),
          },
        },
      ]
    : []),
  ...(scope.value === 'all'
    ? [
        {
          field: 'taskCreatedAt',
          title: '待办生成时间',
          width: 170,
          align: 'center' as const,
          formatter: ({ cellValue }: any) => formatTime(cellValue),
        },
      ]
    : [
        {
          field: 'taskOriginApproverName',
          title: '委托来源',
          width: 140,
          align: 'center' as const,
          slots: {
            default: ({ row }: any) => row.taskOriginApproverName
              ? `受 ${String(row.taskOriginApproverName)} 委托`
              : '-',
          },
        },
        {
          field: 'taskStatus',
          title: '状态',
          align: 'center' as const,
          slots: {
            default: ({ row }: any) => renderTaskStatus(String(row.taskStatus)),
          },
        },
        {
          field: 'taskCreatedAt',
          title: '等待时长',
          width: 130,
          align: 'center' as const,
          slots: {
            default: ({ row }: any) => {
              const hours = row.taskCreatedAt
                ? dayjs().diff(dayjs(String(row.taskCreatedAt)), 'hour')
                : 0

              return h(ElTag, {
                type: hours >= 24
                  ? 'danger'
                  : 'info',
              }, () => waitedText(row.taskCreatedAt))
            },
          },
        },
      ]),
  {
    field: 'submittedAt',
    title: '提交时间',
    width: 170,
    align: 'center',
    formatter: ({ cellValue }: any) => formatTime(cellValue),
  },
  ...(scope.value === 'all'
    ? []
    : [
        {
          field: 'createdAt',
          title: '申请时间',
          width: 170,
          align: 'center' as const,
          formatter: ({ cellValue }: any) => formatTime(cellValue),
        },
      ]),
  createActionColumn({
    // 详情 / 同意 / 驳回 / 转交 四个按钮全部平铺，默认只展示 3 个会折叠成「更多」
    showNumber: scope.value === 'all'
      ? 1
      : 4,
    width: scope.value === 'all'
      ? 120
      : 250,
    align: 'center',
    buttons: scope.value === 'all'
      ? [
          {
            text: '改派',
            code: 'reassign',
            show: canReassign.value,
            props: { type: 'warning' },
            onClick({ row }) {
              reassignDialogRef.value?.open({
                taskId: row.taskId,
                nodeName: row.taskNodeName,
                approverName: row.approverName ?? row.approverId,
              })
            },
          },
        ]
      : [
          {
            text: '详情',
            code: 'detail',
            props: { type: 'primary' },
            onClick({ row }) {
              detailDrawerRef.value?.open(row.id)
            },
          },
          {
            text: '同意',
            code: 'approve',
            show: hasPermission(PermissionEnum.APPROVAL_TASK_APPROVE),
            props: { type: 'success' },
            onClick({ row }) {
              actionDialogRef.value?.open({ taskId: row.taskId, nodeName: row.taskNodeName }, 'approve')
            },
          },
          {
            text: '驳回',
            code: 'reject',
            show: hasPermission(PermissionEnum.APPROVAL_TASK_REJECT),
            props: { type: 'danger' },
            onClick({ row }) {
              actionDialogRef.value?.open({ taskId: row.taskId, nodeName: row.taskNodeName }, 'reject')
            },
          },
          {
            text: '转交',
            code: 'transfer',
            show: hasPermission(PermissionEnum.APPROVAL_TASK_TRANSFER),
            props: { type: 'warning' },
            onClick({ row }) {
              transferDialogRef.value?.open({ taskId: row.taskId, nodeName: row.taskNodeName })
            },
          },
          {
            text: '加签',
            code: 'addSigner',
            show: hasPermission(PermissionEnum.APPROVAL_TASK_ADD_SIGNER),
            props: { type: 'info' },
            onClick({ row }) {
              addSignerDialogRef.value?.open({ taskId: row.taskId, nodeName: row.taskNodeName })
            },
          },
        ],
  }),
])

const gridOptions = computed<VxeGridProps>(() => ({
  columns: gridColumns.value,
  formConfig: formConfig.value,
  proxyConfig: createGridProxyConfig({
    defaultPageInfo,
    request: async (params) => {
      const _params = normalizeApprovalListQuery(params)

      if (scope.value === 'all') {
        return await Apis.ApprovalTask.findPendingPage({
          data: toPayload({
            ..._params,
            onlyUnavailable: onlyUnavailable.value,
          }),
        })
      }

      return await Apis.ApprovalInstance.findTodoPage({
        data: toPayload(_params),
      })
    },
  }),
  pagerConfig: createGridPagerConfig(defaultPageInfo),
  checkboxConfig: { highlight: true },
  rowConfig: { keyField: 'id', isHover: true },
}))

const { gridRef, gridProps, pageInstance, handleSelectionChange, handleProxyQuery } = useGridPage({
  defaultPageInfo,
  onSelectionChange: (rows: ApprovalTaskItemDto[]) => {
    selectedTasks.value = rows
  },
  gridOptions: () => gridOptions.value,
})

function refresh() {
  pageInstance.value.getList()
}

/** 切换视图时清空已选待办，避免残留计数 */
function handleScopeChange() {
  if (batchApproving.value) {
    return
  }

  selectedTasks.value = []
  refresh()
}

/** 批量同意：逐条提交，成功刷新列表，失败弹窗保留完整失败明细 */
async function batchApprove() {
  if (batchApproving.value) {
    return
  }

  if (selectedTasks.value.length === 0) {
    ElMessage.warning('请先选择待办')

    return
  }

  let comment = ''

  try {
    const result = await ElMessageBox.prompt(
      `确定同意选中的 ${selectedTasks.value.length} 条待办吗？`,
      '批量同意',
      {
        confirmButtonText: '同意',
        cancelButtonText: '取消',
        inputPlaceholder: '审批意见（可选）',
        inputValidator: () => true,
      },
    )

    comment = typeof result.value === 'string'
      ? result.value
      : ''
  }
  catch {
    return
  }

  const tasks = [...selectedTasks.value]
  batchApproving.value = true

  try {
    const result = await Apis.ApprovalTask.batchApprove({
      data: {
        taskIds: tasks.map(task => task.taskId),
        comment: comment || undefined,
      },
    })

    if (result.fail > 0) {
      const titleMap = new Map(tasks.map(task => [task.taskId, task.title]))
      const failedItems = result.items.filter(item => !item.success)
      const content = h('div', {
        style: {
          display: 'flex',
          flexDirection: 'column',
          gap: '6px',
          maxHeight: '300px',
          overflow: 'auto',
        },
      }, [
        h('div', `成功 ${result.success} 条，失败 ${result.fail} 条，失败明细如下：`),
        ...failedItems.map((item, index) => h('div', {
          key: item.taskId,
        }, `${index + 1}. ${titleMap.get(item.taskId) ?? item.taskId}：${item.message || '审批失败'}`)),
      ])

      void ElMessageBox.alert(content, '批量同意结果', {
        type: 'warning',
        confirmButtonText: '知道了',
      }).catch(() => {})
    }
    else {
      ElMessage.success(`已同意 ${result.success} 条待办`)
    }

    selectedTasks.value = []
    refresh()
  }
  catch {}
  finally {
    batchApproving.value = false
  }
}

// 邮件深链：携带 instanceId 时直接打开详情
onMounted(() => {
  const instanceId = route.query.instanceId

  if (typeof instanceId === 'string' && instanceId) {
    detailDrawerRef.value?.open(instanceId)
  }
})
</script>

<template>
  <div class="auto-page">
    <el-card shadow="never" class="table-page-card">
      <div class="table-page__grid-wrapper">
        <vxe-grid
          ref="gridRef"
          v-bind="gridProps"
          @checkbox-change="handleSelectionChange"
          @checkbox-all="handleSelectionChange"
          @proxy-query="handleProxyQuery"
        >
          <template #toolbar>
            <div class="table-toolbar">
              <el-space>
                <el-radio-group v-if="canReassign" v-model="scope" :disabled="batchApproving" @change="handleScopeChange">
                  <el-radio-button value="mine">
                    我的待办
                  </el-radio-button>
                  <el-radio-button value="all">
                    全部待办
                  </el-radio-button>
                </el-radio-group>
                <el-switch
                  v-if="scope === 'all' && canReassign"
                  v-model="onlyUnavailable"
                  :disabled="batchApproving"
                  active-text="仅看审批人不可用"
                  @change="refresh"
                />
                <el-button
                  v-if="scope === 'mine' && canBatchApprove"
                  type="success"
                  plain
                  :loading="batchApproving"
                  :disabled="selectedTasks.length === 0 || batchApproving"
                  @click="batchApprove"
                >
                  批量同意{{ selectedTasks.length > 0 ? `（${selectedTasks.length}）` : '' }}
                </el-button>
              </el-space>
            </div>
          </template>
        </vxe-grid>
      </div>
    </el-card>
    <ApprovalActionDialog ref="actionDialogRef" @success="refresh" />
    <ApprovalTransferDialog ref="transferDialogRef" @success="refresh" />
    <ApprovalAddSignerDialog ref="addSignerDialogRef" @success="refresh" />
    <ApprovalReassignDialog ref="reassignDialogRef" @success="refresh" />
    <ApprovalDetailDrawer ref="detailDrawerRef" />
  </div>
</template>
