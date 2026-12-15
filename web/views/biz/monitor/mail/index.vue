<script setup lang="ts">
/**
 * 邮件日志页：查看系统外发邮件记录，支持按条件筛选、删除日志与发送测试邮件。
 */
import type { FormInstance } from 'element-plus'
import type { VxeFormItemProps } from 'vxe-pc-ui'
import type { VxeGridProps, VxeGridPropTypes } from 'vxe-table'
import { Icon } from '@iconify/vue'
import { ElNotification, ElTag } from 'element-plus'
import { cloneDeep } from 'es-toolkit/compat'
import { computed, h, ref } from 'vue'
import { SendTestMailReqDto } from '~shared/dtos'
import { MailStatusEnum, MailTypeEnum, PermissionEnum } from '~shared/enums'
import { formatTime } from '~shared/utils'
import { hasPermission } from '~web/directives'
import { useGridPage, useGridSearchForm } from '~web/hooks'
import { createActionColumn, createGridPagerConfig, createGridProxyConfig, gridSeqColumn, toPayload, validatorFormRules } from '~web/utils'

defineOptions({
  name: 'SystemMail',
})

const defaultPageInfo = { page: 1, pageSize: 20 }

const typeLabelMap = new Map(MailTypeEnum.items.map(item => [item.value, item.label]))
const statusLabelMap = new Map(MailStatusEnum.items.map(item => [item.value, item.label]))

const searchItems = computed<VxeFormItemProps[]>(() => [
  {
    field: 'toAddress',
    title: '收件人',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入收件人' },
    },
  },
  {
    field: 'mailType',
    title: '邮件类型',
    itemRender: {
      name: 'ElSelect',
      options: MailTypeEnum.items,
      props: { placeholder: '请选择邮件类型' },
    },
  },
  {
    field: 'subject',
    title: '主题',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入主题' },
    },
  },
  {
    field: 'status',
    title: '状态',
    itemRender: {
      name: 'ElSelect',
      options: MailStatusEnum.items,
      props: { placeholder: '请选择状态' },
    },
  },
  {
    field: 'createdAt',
    title: '创建时间',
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
    field: 'toAddress',
    title: '收件人',
    minWidth: 200,
    align: 'center',
    showOverflow: 'tooltip',
  },
  {
    field: 'mailType',
    title: '邮件类型',
    align: 'center',
    formatter: ({ cellValue }: any) => typeLabelMap.get(cellValue) ?? cellValue,
  },
  {
    field: 'subject',
    title: '主题',
    minWidth: 180,
    align: 'center',
    showOverflow: 'tooltip',
  },
  {
    field: 'status',
    title: '状态',
    align: 'center',
    slots: {
      default: ({ row }: any) => h(ElTag, {
        type: row.status === MailStatusEnum.SENT
          ? 'success'
          : row.status === MailStatusEnum.FAILED
            ? 'danger'
            : 'info',
      }, () => statusLabelMap.get(row.status) ?? row.status),
    },
  },
  {
    field: 'attempts',
    title: '尝试次数',
    align: 'center',
  },
  {
    field: 'errorMsg',
    title: '失败原因',
    minWidth: 200,
    align: 'center',
    showOverflow: 'tooltip',
  },
  {
    field: 'createdAt',
    title: '创建时间',
    align: 'center',
    formatter: ({ cellValue }: any) => cellValue
      ? formatTime(cellValue)
      : '',
  },
  createActionColumn({
    buttons: [
      {
        text: '删除',
        code: 'delete',
        show: hasPermission(PermissionEnum.MONITOR_MAIL_REMOVE),
        props: { type: 'warning' },
        confirm: {
          message: ({ row }) => `确定删除【${row.toAddress}】的邮件日志吗？`,
          options: { type: 'warning' },
        },
        onConfirm({ row }) {
          handleRemove([row.id])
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
      const _params = cloneDeep(params)

      // 日期区间转换为后端约定的 beginTime/endTime
      if (_params.createdAt) {
        Reflect.set(_params, 'beginTime', _params.createdAt[0])
        Reflect.set(_params, 'endTime', _params.createdAt[1])
      }

      Reflect.deleteProperty(_params, 'createdAt')

      return await Apis.SystemMail.findPage({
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

// 测试发送
const testVisible = ref(false)
const testLoading = ref(false)
const testFormRef = ref<FormInstance>()
const testForm = ref({ to: '' })
const testRules = validatorFormRules(SendTestMailReqDto)

/** 打开测试弹窗时清空收件人，避免上次输入残留 */
function showTest() {
  testForm.value = { to: '' }
  testVisible.value = true
}

/** 校验邮箱格式后发送测试邮件，成功后刷新日志列表以便看到最新记录 */
async function confirmTest() {
  const valid = await testFormRef.value?.validate().catch(() => false)

  if (!valid) {
    return
  }

  try {
    testLoading.value = true

    await Apis.SystemMail.test({
      data: toPayload(testForm.value),
    })

    testVisible.value = false

    ElNotification.success({
      title: '通知',
      message: '测试邮件已发送',
    })

    pageInstance.value.getList()
  }
  catch {}
  finally {
    testLoading.value = false
  }
}

// 删除
function handleRemove(ids: string[]) {
  Apis.SystemMail.remove({
    data: { ids },
  })
    .then(() => {
      ElNotification.success({
        title: '通知',
        message: '删除成功',
      })
      pageInstance.value.getList()
    })
}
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
                <el-button v-permission="PermissionEnum.MONITOR_MAIL_TEST" type="primary" @click="showTest">
                  <template #icon>
                    <Icon icon="ep:promotion" />
                  </template>
                  {{ '发送测试邮件' }}
                </el-button>
              </el-space>
            </div>
          </template>
        </vxe-grid>
      </div>
    </el-card>

    <el-dialog v-model="testVisible" title="发送测试邮件" width="420px" append-to-body>
      <el-form ref="testFormRef" :model="testForm" :rules="testRules" label-width="80px">
        <el-form-item label="收件邮箱" prop="to">
          <el-input v-model="testForm.to" placeholder="请输入收件邮箱" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="testVisible = false">
          取消
        </el-button>
        <el-button type="primary" :loading="testLoading" @click="confirmTest">
          发送
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>
