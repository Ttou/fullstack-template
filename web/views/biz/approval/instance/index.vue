<script setup lang="ts">
/**
 * 我的申请 / 全部审批：普通用户只看自己发起的实例，管理员可切换到全量视图。
 */

import type { VxeFormItemProps } from 'vxe-pc-ui'
import type { VxeGridProps, VxeGridPropTypes } from 'vxe-table'
import type { SysApprovalInstanceEntityDto } from '~web/apis/globals'
import { Icon } from '@iconify/vue'
import { ElNotification } from 'element-plus'
import { computed, h, onMounted, ref, useTemplateRef } from 'vue'
import { useRoute } from 'vue-router'
import { ApprovalInstanceStatusEnum, PermissionEnum } from '~shared/enums'
import { hasPermission } from '~web/directives'
import { useGridPage, useGridSearchForm } from '~web/hooks'
import { createActionColumn, createGridPagerConfig, createGridProxyConfig, gridSeqColumn, toPayload } from '~web/utils'
import { ApprovalDetailDrawer, ApprovalSubmitDialog } from '../components'
import { normalizeApprovalListQuery } from '../query'
import { formatTime, renderInstanceStatus } from '../utils'

const route = useRoute()
const detailDrawerRef = useTemplateRef<{ open: (id: string) => void }>('detailDrawerRef')
const submitDialogRef = useTemplateRef<{ open: () => void, openResubmit: (instance: SysApprovalInstanceEntityDto) => void }>('submitDialogRef')

/** 管理员可切换到全部审批视图 */
const scope = ref<'mine' | 'all'>('mine')
const canViewAll = computed(() => hasPermission(PermissionEnum.APPROVAL_INSTANCE_FIND_ALL))
const actionBusy = ref('')

function isActionBusy(id: string, code: string) {
  return actionBusy.value === `${code}:${id}`
}

function actionText(id: string, code: string, label: string) {
  return isActionBusy(id, code)
    ? `${label}中…`
    : label
}

const defaultPageInfo = {
  page: 1,
  pageSize: 20,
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
  {
    field: 'status',
    title: '状态',
    itemRender: {
      name: 'ElSelect',
      options: ApprovalInstanceStatusEnum.items,
      props: { placeholder: '请选择状态' },
    },
  },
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
])

const { formConfig } = useGridSearchForm(searchItems, { showNumber: 3 })

const gridColumns = computed<VxeGridPropTypes.Columns>(() => [
  gridSeqColumn,
  {
    field: 'title',
    title: '标题',
    minWidth: 200,
    align: 'center',
    showOverflow: 'tooltip',
  },
  ...(scope.value === 'all'
    ? [
        {
          field: 'applicantName',
          title: '发起人',
          width: 120,
          align: 'center' as const,
        },
      ]
    : []),
  {
    field: 'templateName',
    title: '模板',
    minWidth: 120,
    align: 'center',
    slots: {
      default: ({ row }: any) => h('span', row.templateName
        ? String(row.templateName)
        : '-'),
    },
  },
  {
    field: 'status',
    title: '状态',
    align: 'center',
    slots: {
      default: ({ row }: any) => renderInstanceStatus(String(row.status)),
    },
  },
  {
    field: 'currentNodeOrder',
    title: '当前节点',
    align: 'center',
    slots: {
      default: ({ row }: any) => h('span', row.status === ApprovalInstanceStatusEnum.PENDING
        ? `第 ${row.currentNodeOrder} 节点`
        : '已结束'),
    },
  },
  {
    field: 'submittedAt',
    title: '提交时间',
    width: 170,
    align: 'center',
    formatter: ({ cellValue }: any) => formatTime(cellValue),
  },
  {
    field: 'createdAt',
    title: '申请时间',
    width: 170,
    align: 'center',
    formatter: ({ cellValue }: any) => formatTime(cellValue),
  },
  createActionColumn({
    align: 'center',
    buttons: scope.value === 'all'
      ? [
          {
            text: '详情',
            code: 'detail',
            props: { type: 'primary' },
            onClick({ row }) {
              detailDrawerRef.value?.open(row.id)
            },
          },
          {
            text: row => actionText(row.id, 'remind', '催办'),
            code: 'remind',
            show: row => row.status === ApprovalInstanceStatusEnum.PENDING
              && hasPermission(PermissionEnum.APPROVAL_INSTANCE_REMIND),
            props: () => ({
              type: 'warning',
              disabled: Boolean(actionBusy.value),
            }),
            confirm: {
              message: ({ row }) => `确定催办【${row.title}】的当前审批人吗？`,
              options: {
                type: 'warning',
              },
            },
            onConfirm({ row }) {
              return handleRemind(row.id)
            },
          },
          {
            text: row => actionText(row.id, 'retry', '重试'),
            code: 'retry',
            show: row => hasPermission(PermissionEnum.APPROVAL_INSTANCE_RETRY)
              && row.workflowStatus === 'failed',
            props: () => ({
              type: 'danger',
              disabled: Boolean(actionBusy.value),
            }),
            confirm: {
              message: ({ row }) => `确定重试【${row.title}】的审批工作流吗？`,
              options: {
                type: 'warning',
              },
            },
            onConfirm({ row }) {
              return handleRetry(row.id)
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
            text: '重新提交',
            code: 'resubmit',
            // 只有被驳回的单据可以重新提交，用原模板与表单内容预填
            show: row => row.status === ApprovalInstanceStatusEnum.REJECTED
              && hasPermission(PermissionEnum.APPROVAL_INSTANCE_SUBMIT),
            props: { type: 'success' },
            async onClick({ row }) {
              // 列表只返回摘要，重新提交前再取一次详情拿表单值与模板快照
              const detail = await Apis.ApprovalInstance.findDetail({
                pathParams: { id: row.id },
              })

              submitDialogRef.value?.openResubmit(detail.instance)
            },
          },
          {
            text: row => actionText(row.id, 'remind', '催办'),
            code: 'remind',
            show: row => row.status === ApprovalInstanceStatusEnum.PENDING
              && hasPermission(PermissionEnum.APPROVAL_INSTANCE_REMIND),
            props: () => ({
              type: 'warning',
              disabled: Boolean(actionBusy.value),
            }),
            confirm: {
              message: ({ row }) => `确定催办【${row.title}】的当前审批人吗？`,
              options: {
                type: 'warning',
              },
            },
            onConfirm({ row }) {
              return handleRemind(row.id)
            },
          },
          {
            text: row => actionText(row.id, 'cancel', '撤回'),
            code: 'cancel',
            show: hasPermission(PermissionEnum.APPROVAL_INSTANCE_CANCEL),
            props: row => ({
              type: 'warning',
              disabled: Boolean(actionBusy.value) || row.status !== ApprovalInstanceStatusEnum.PENDING,
            }),
            confirm: {
              message: ({ row }) => `确定撤回【${row.title}】吗？`,
              options: {
                type: 'warning',
              },
            },
            onConfirm({ row }) {
              return handleCancel(row.id)
            },
          },
          {
            text: row => actionText(row.id, 'retry', '重试'),
            code: 'retry',
            // 只在工作流真实失败时出现，避免误导正常在途实例
            show: row => hasPermission(PermissionEnum.APPROVAL_INSTANCE_RETRY)
              && row.workflowStatus === 'failed',
            props: () => ({
              type: 'danger',
              disabled: Boolean(actionBusy.value),
            }),
            confirm: {
              message: ({ row }) => `确定重试【${row.title}】的审批工作流吗？`,
              options: {
                type: 'warning',
              },
            },
            onConfirm({ row }) {
              return handleRetry(row.id)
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
        return await Apis.ApprovalInstance.findAllPage({
          data: toPayload(_params),
        })
      }

      return await Apis.ApprovalInstance.findMinePage({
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
  gridOptions: () => gridOptions.value,
})

async function runInstanceAction(
  id: string,
  code: string,
  action: () => Promise<unknown>,
  message: string,
  refreshAfter = true,
) {
  if (actionBusy.value) {
    return
  }

  actionBusy.value = `${code}:${id}`

  try {
    await action()
    ElNotification.success({
      title: '通知',
      message,
    })

    if (refreshAfter) {
      await pageInstance.value.getList()
    }
  }
  catch {}
  finally {
    actionBusy.value = ''
  }
}

function handleCancel(id: string) {
  return runInstanceAction(id, 'cancel', () => Apis.ApprovalInstance.cancel({
    pathParams: { id },
    data: { reason: '发起人主动撤回' },
  }), '撤回成功')
}

/** 失败实例重试：由工作流从 journal 继续执行，页面刷新后看 workflowStatus 变化 */
function handleRetry(id: string) {
  return runInstanceAction(id, 'retry', () => Apis.ApprovalInstance.retryWorkflow({
    pathParams: { id },
  }), '已提交重试')
}

/** 催办：再次通知当前节点审批人，超次后由工作流升级通知管理员 */
function handleRemind(id: string) {
  return runInstanceAction(id, 'remind', () => Apis.ApprovalInstance.remind({
    pathParams: { id },
  }), '已提醒当前审批人', false)
}

function refresh() {
  pageInstance.value.getList()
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
                <el-radio-group v-if="canViewAll" v-model="scope" @change="refresh">
                  <el-radio-button value="mine">
                    我的申请
                  </el-radio-button>
                  <el-radio-button value="all">
                    全部审批
                  </el-radio-button>
                </el-radio-group>
                <el-button v-permission="PermissionEnum.APPROVAL_INSTANCE_SUBMIT" type="primary" @click="submitDialogRef?.open()">
                  <template #icon>
                    <Icon icon="ep:plus" />
                  </template>
                  发起审批
                </el-button>
              </el-space>
            </div>
          </template>
        </vxe-grid>
      </div>
    </el-card>
    <ApprovalSubmitDialog ref="submitDialogRef" @success="refresh" />
    <ApprovalDetailDrawer ref="detailDrawerRef" />
  </div>
</template>
