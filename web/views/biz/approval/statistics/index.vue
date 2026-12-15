<script setup lang="ts">
/**
 * 审批效率统计：按提交时间范围查看总览、模板维度与节点维度的处理量与平均耗时。
 */
import type { FindApprovalStatisticsResDto } from '~web/apis/globals'
import dayjs from 'dayjs'
import { computed, onMounted, ref } from 'vue'
import { download } from '~web/utils'

const loading = ref(false)
const range = ref<[string, string] | null>(null)
const statistics = ref<FindApprovalStatisticsResDto | null>(null)

/** 总览卡片：数量与耗时分开展示，避免表格首屏信息过密 */
const summaryCards = computed(() => {
  const summary = statistics.value?.summary

  return [
    { key: 'total', label: '审批单总数', value: summary?.total ?? 0 },
    { key: 'approved', label: '已通过', value: summary?.approved ?? 0 },
    { key: 'rejected', label: '已驳回', value: summary?.rejected ?? 0 },
    { key: 'pending', label: '审批中', value: summary?.pending ?? 0 },
    { key: 'approvalRate', label: '通过率', value: `${summary?.approvalRate ?? 0}%` },
    { key: 'avgDuration', label: '平均办结时长', value: `${summary?.avgDurationHours ?? 0} 小时` },
  ]
})

const templateColumns = [
  {
    field: 'templateName',
    title: '模板',
    minWidth: 200,
    showOverflow: 'tooltip',
  },
  {
    field: 'total',
    title: '审批单',
    width: 100,
    align: 'center' as const,
  },
  {
    field: 'approved',
    title: '已通过',
    width: 100,
    align: 'center' as const,
  },
  {
    field: 'rejected',
    title: '已驳回',
    width: 100,
    align: 'center' as const,
  },
  {
    field: 'pending',
    title: '审批中',
    width: 100,
    align: 'center' as const,
  },
  {
    field: 'canceled',
    title: '已撤回',
    width: 100,
    align: 'center' as const,
  },
  {
    title: '平均办结时长',
    width: 140,
    align: 'center' as const,
    slots: {
      default: ({ row }: any) => `${row.avgDurationHours} 小时`,
    },
  },
]

const nodeColumns = [
  {
    field: 'templateName',
    title: '模板',
    minWidth: 200,
    showOverflow: 'tooltip',
  },
  {
    title: '节点',
    minWidth: 160,
    slots: {
      default: ({ row }: any) => `${row.nodeOrder}. ${row.nodeName}`,
    },
  },
  {
    field: 'handledCount',
    title: '已处理任务',
    width: 120,
    align: 'center' as const,
  },
  {
    title: '平均处理时长',
    width: 140,
    align: 'center' as const,
    slots: {
      default: ({ row }: any) => `${row.avgHandleHours} 小时`,
    },
  },
]

const approverColumns = [
  {
    field: 'approverName',
    title: '审批人',
    minWidth: 160,
    showOverflow: 'tooltip',
  },
  {
    field: 'handledCount',
    title: '已处理任务',
    width: 120,
    align: 'center' as const,
  },
  {
    field: 'approvedCount',
    title: '同意',
    width: 100,
    align: 'center' as const,
  },
  {
    field: 'rejectedCount',
    title: '驳回',
    width: 100,
    align: 'center' as const,
  },
  {
    title: '平均处理时长',
    width: 140,
    align: 'center' as const,
    slots: {
      default: ({ row }: any) => `${row.avgHandleHours} 小时`,
    },
  },
]

const dateColumns = [
  { field: 'date', title: '日期', minWidth: 140 },
  {
    field: 'total',
    title: '提交数量',
    width: 110,
    align: 'center' as const,
  },
  {
    field: 'approved',
    title: '通过数量',
    width: 110,
    align: 'center' as const,
  },
  {
    field: 'rejected',
    title: '驳回数量',
    width: 110,
    align: 'center' as const,
  },
  {
    field: 'canceled',
    title: '撤回数量',
    width: 110,
    align: 'center' as const,
  },
]

/** 查询统计：日期区间按自然日展开，结束日取当天 23:59:59 */
async function load() {
  loading.value = true

  try {
    statistics.value = await Apis.ApprovalStatistics.summary({
      data: {
        beginTime: range.value?.[0]
          ? dayjs(range.value[0]).startOf('day').toISOString()
          : undefined,
        endTime: range.value?.[1]
          ? dayjs(range.value[1]).endOf('day').toISOString()
          : undefined,
      },
    })
  }
  finally {
    loading.value = false
  }
}

function reset() {
  range.value = null
  load()
}

/** 导出当前统计结果为 CSV：总览、模板、节点、审批人与提交趋势各一段 */
function exportCsv() {
  const data = statistics.value

  if (!data) {
    return
  }

  const lines: string[][] = []

  const pushSection = (header: string[], rows: string[][]) => {
    lines.push(header, ...rows, [])
  }

  pushSection(
    [
      '总览',
      '数值',
    ],
    summaryCards.value.map(card => [
      card.label,
      String(card.value),
    ]),
  )
  pushSection(
    [
      '模板',
      '审批单',
      '已通过',
      '已驳回',
      '审批中',
      '已撤回',
      '平均办结时长(小时)',
    ],
    data.byTemplate.map(row => [
      row.templateName,
      String(row.total),
      String(row.approved),
      String(row.rejected),
      String(row.pending),
      String(row.canceled),
      String(row.avgDurationHours),
    ]),
  )
  pushSection(
    [
      '模板',
      '节点',
      '已处理任务',
      '平均处理时长(小时)',
    ],
    data.byNode.map(row => [
      row.templateName,
      `${row.nodeOrder}. ${row.nodeName}`,
      String(row.handledCount),
      String(row.avgHandleHours),
    ]),
  )
  pushSection(
    [
      '审批人',
      '已处理任务',
      '同意',
      '驳回',
      '平均处理时长(小时)',
    ],
    data.byApprover.map(row => [
      row.approverName,
      String(row.handledCount),
      String(row.approvedCount),
      String(row.rejectedCount),
      String(row.avgHandleHours),
    ]),
  )
  pushSection(
    [
      '日期',
      '提交数量',
      '通过数量',
      '驳回数量',
      '撤回数量',
    ],
    data.byDate.map(row => [
      row.date,
      String(row.total),
      String(row.approved),
      String(row.rejected),
      String(row.canceled),
    ]),
  )

  const csv = lines
    .map(cols => cols.map(value => `"${value.replace(/"/g, '""')}"`).join(','))
    .join('\n')

  download(
    new Blob([`\ufeff${csv}`], { type: 'text/csv;charset=utf-8' }),
    `审批统计-${dayjs().format('YYYYMMDD-HHmm')}.csv`,
  )
}

onMounted(load)
</script>

<template>
  <div v-loading="loading" class="approval-statistics">
    <el-card shadow="never">
      <div class="filter-bar">
        <span class="filter-label">提交时间</span>
        <el-date-picker
          v-model="range"
          type="daterange"
          value-format="YYYY-MM-DD"
          start-placeholder="开始日期"
          end-placeholder="结束日期"
          style="width: 260px"
        />
        <el-button type="primary" @click="load">
          查询
        </el-button>
        <el-button @click="reset">
          重置
        </el-button>
        <el-button :disabled="!statistics" @click="exportCsv">
          导出 CSV
        </el-button>
      </div>
    </el-card>

    <el-row :gutter="16">
      <el-col v-for="card in summaryCards" :key="card.key" :xs="12" :sm="8" :lg="4">
        <el-card shadow="never" class="summary-card">
          <div class="summary-value">
            {{ card.value }}
          </div>
          <div class="summary-label">
            {{ card.label }}
          </div>
        </el-card>
      </el-col>
    </el-row>

    <el-card shadow="never">
      <template #header>
        <span>模板维度</span>
      </template>
      <vxe-grid :data="statistics?.byTemplate ?? []" :columns="templateColumns" size="small" />
    </el-card>

    <el-card shadow="never">
      <template #header>
        <span>节点维度</span>
      </template>
      <vxe-grid :data="statistics?.byNode ?? []" :columns="nodeColumns" size="small" />
    </el-card>

    <el-card shadow="never">
      <template #header>
        <span>审批人维度</span>
      </template>
      <vxe-grid :data="statistics?.byApprover ?? []" :columns="approverColumns" size="small" />
    </el-card>

    <el-card shadow="never">
      <template #header>
        <span>提交趋势</span>
      </template>
      <vxe-grid :data="statistics?.byDate ?? []" :columns="dateColumns" size="small" />
    </el-card>
  </div>
</template>

<style scoped>
.approval-statistics {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.filter-bar {
  display: flex;
  gap: 12px;
  align-items: center;
}

.filter-label {
  font-size: 14px;
  color: var(--el-text-color-regular);
}

.summary-card {
  margin-bottom: 16px;
  text-align: center;
}

.summary-value {
  font-size: 22px;
  font-weight: 600;
  line-height: 1.3;
}

.summary-label {
  margin-top: 4px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}
</style>
