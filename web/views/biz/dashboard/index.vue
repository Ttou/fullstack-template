<script setup lang="ts">
/**
 * 工作台首页：展示欢迎语、总览统计卡片与最近登录记录，卡片可跳转到对应管理页。
 */
import type { FindDashboardSummaryResDto } from '~web/apis/globals'
import { Icon } from '@iconify/vue'
import dayjs from 'dayjs'
import { ElTag } from 'element-plus'
import { computed, h, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useUserStore } from '~web/store'

const router = useRouter()
const userStore = useUserStore()

const loading = ref(false)
const summary = ref<FindDashboardSummaryResDto | null>(null)

/** 按当前小时切换问候语，6/12/18 点为分界 */
const greeting = computed(() => {
  const hour = dayjs().hour()

  if (hour < 6) {
    return '凌晨好'
  }
  if (hour < 12) {
    return '上午好'
  }
  if (hour < 18) {
    return '下午好'
  }
  return '晚上好'
})

const today = dayjs().format('YYYY年MM月DD日')
const userName = computed(() => userStore.user?.nickName || userStore.user?.userName || '')

// 每个统计卡片对应一个业务列表页，点击后直接跳转
const statCards = computed(() => [
  {
    key: 'users',
    label: '用户总数',
    value: summary.value?.totals.users,
    icon: 'ep:user',
    color: '#409eff',
    path: '/system/user',
  },
  {
    key: 'roles',
    label: '角色总数',
    value: summary.value?.totals.roles,
    icon: 'ep:avatar',
    color: '#67c23a',
    path: '/system/role',
  },
  {
    key: 'onlineUsers',
    label: '在线用户',
    value: summary.value?.totals.onlineUsers,
    icon: 'ep:connection',
    color: '#e6a23c',
    path: '/monitor/online',
  },
  {
    key: 'todayLogins',
    label: '今日登录',
    value: summary.value?.totals.todayLogins,
    icon: 'ep:key',
    color: '#f56c6c',
    path: '/monitor/login-log',
  },
  {
    key: 'todayOpers',
    label: '今日操作',
    value: summary.value?.totals.todayOpers,
    icon: 'ep:document',
    color: '#909399',
    path: '/monitor/oper-log',
  },
  {
    key: 'storageFiles',
    label: '文件总数',
    value: summary.value?.totals.storageFiles,
    icon: 'ep:folder',
    color: '#00a6a6',
    path: '/system/storage',
  },
])

/** 最近登录表格列配置 */
const recentLoginColumns = [
  { field: 'userName', title: '账号', minWidth: 120 },
  { field: 'ip', title: 'IP', minWidth: 140 },
  { field: 'location', title: '登录地点', minWidth: 160 },
  {
    title: '状态',
    width: 100,
    align: 'center' as const,
    slots: {
      default: ({ row }: any) => h(ElTag, {
        type: row.status === 200
          ? 'success'
          : 'danger',
      }, () => (row.status === 200
        ? '成功'
        : '失败')),
    },
  },
  {
    title: '登录时间',
    width: 180,
    align: 'center' as const,
    slots: {
      default: ({ row }: any) => dayjs(row.operateTime).format('YYYY-MM-DD HH:mm:ss'),
    },
  },
]

/** 加载总览数据，失败时不覆盖旧数据，由请求拦截器统一提示 */
async function load() {
  loading.value = true
  try {
    summary.value = await Apis.Dashboard.summary()
  }
  finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<template>
  <div v-loading="loading" class="dashboard">
    <el-card shadow="never" class="welcome-card">
      <div class="welcome">
        <div>
          <div class="greeting">
            {{ greeting }}，{{ userName }}
          </div>
          <div class="date">
            {{ today }}，欢迎回来
          </div>
        </div>
        <div class="welcome-stats">
          <div class="welcome-stat">
            <span>在线用户</span>
            <strong>{{ summary?.totals.onlineUsers ?? '-' }}</strong>
          </div>
          <div class="welcome-stat">
            <span>今日登录</span>
            <strong>{{ summary?.totals.todayLogins ?? '-' }}</strong>
          </div>
          <div class="welcome-stat">
            <span>今日操作</span>
            <strong>{{ summary?.totals.todayOpers ?? '-' }}</strong>
          </div>
        </div>
      </div>
    </el-card>
    <el-row :gutter="16" class="stat-row">
      <el-col v-for="card in statCards" :key="card.key" :xs="12" :sm="8" :lg="4">
        <el-card shadow="never" class="stat-card" @click="router.push(card.path)">
          <div class="stat-inner">
            <div class="stat-icon" :style="{ color: card.color, background: `${card.color}1a` }">
              <Icon :icon="card.icon" />
            </div>
            <div>
              <div class="stat-value">
                {{ card.value ?? '-' }}
              </div>
              <div class="stat-label">
                {{ card.label }}
              </div>
            </div>
          </div>
        </el-card>
      </el-col>
    </el-row>
    <el-card shadow="never">
      <template #header>
        <div class="card-header">
          <span>最近登录</span>
          <el-link type="primary" @click="router.push('/monitor/login-log')">
            查看全部
          </el-link>
        </div>
      </template>
      <vxe-grid :data="summary?.recentLogins ?? []" :columns="recentLoginColumns" size="small" />
    </el-card>
  </div>
</template>

<style scoped>
.dashboard {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.welcome-card {
  background: linear-gradient(135deg, var(--el-color-primary-light-9), var(--el-bg-color));
}

.welcome {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  align-items: center;
  justify-content: space-between;
}

.greeting {
  font-size: 20px;
  font-weight: 600;
}

.date {
  margin-top: 8px;
  color: var(--el-text-color-secondary);
}

.welcome-stats {
  display: flex;
  gap: 40px;
}

.welcome-stat {
  display: flex;
  flex-direction: column;
  gap: 4px;
  align-items: center;
}

.welcome-stat span {
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.welcome-stat strong {
  font-size: 22px;
}

.stat-row {
  margin-bottom: 0;
}

.stat-card {
  cursor: pointer;
  margin-bottom: 16px;
  transition: transform 0.2s;
}

.stat-card:hover {
  transform: translateY(-2px);
}

.stat-inner {
  display: flex;
  gap: 12px;
  align-items: center;
}

.stat-icon {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;

  width: 44px;
  height: 44px;
  border-radius: 8px;

  font-size: 22px;
}

.stat-value {
  font-size: 22px;
  font-weight: 600;
  line-height: 1.2;
}

.stat-label {
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
</style>
