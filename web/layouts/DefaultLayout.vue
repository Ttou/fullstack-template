<script setup lang="ts">
/**
 * 默认布局
 *
 * 基于 Element Plus 的容器与菜单组合顶栏、侧边栏、标签页与面包屑，并承载菜单搜索、锁屏、
 * 刷新/清除缓存等全局操作。keep-alive 的缓存名单在这里统一收集与同步。
 */
import type { RouteRecordRaw } from 'vue-router'
import { Icon } from '@iconify/vue'
import { useFullscreen } from '@vueuse/core'
import { ElMessage, ElMessageBox } from 'element-plus'
import { cloneDeep, pick } from 'es-toolkit/compat'
import { storeToRefs } from 'pinia'
import { match } from 'ts-pattern'
import { joinURL } from 'ufo'
import { computed, nextTick, ref, unref, useTemplateRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { AppBreadcrumb, ApprovalTodoBell, AppTabs, DarkToggle, HeaderMenu, MenuSearch, NotificationBell, SettingDrawer, SidebarMenu, UpdatePassword } from '~web/components'
import { useKeepAliveStore, useSettingStore, useUserStore } from '~web/store'
import { collectSearchMenus } from '~web/utils'

interface FocusableInstance {
  focus: () => void
}

type UserCommand = 'lock' | 'logout' | 'profile' | 'password'

defineOptions({
  name: 'DefaultLayout',
})

/** 锁屏标记存于 sessionStorage，刷新页面后仍需解锁 */
const LOCK_SCREEN_KEY = 'lock-screen'

const appTitle = import.meta.env.VITE_APP_TITLE

/** 头部搜索入口展示的快捷键前缀，macOS 用 ⌘ 更符合习惯 */
const shortcutKey = /Mac|iPhone|iPad/.test(navigator.userAgent)
  ? '⌘'
  : 'Ctrl'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()
const keepAliveStore = useKeepAliveStore()
const settingStore = useSettingStore()
const { cachedViews } = storeToRefs(keepAliveStore)
const { showBreadcrumb, showTabs, fixedHeader, layout } = storeToRefs(settingStore)
const { isFullscreen, toggle: toggleFullscreen } = useFullscreen()

const updatePasswordRef = useTemplateRef('updatePasswordRef')
const settingDrawerRef = useTemplateRef('settingDrawerRef')
const menuSearchRef = useTemplateRef<InstanceType<typeof MenuSearch>>('menuSearchRef')
const lockInputRef = useTemplateRef<FocusableInstance>('lockInputRef')

const sidebarCollapsed = ref(false)
const lockVisible = ref(sessionStorage.getItem(LOCK_SCREEN_KEY) === '1')
const lockPassword = ref('')
const lockLoading = ref(false)

/** 收集菜单中开启缓存的页面组件名，keep-alive 的 include 只认组件 name */
function collectCachedNames(routes: RouteRecordRaw[], names: string[] = []) {
  for (const item of routes) {
    if (typeof item.name === 'string' && item.meta?.noCache === false) {
      names.push(item.name)
    }

    if (item.children) {
      collectCachedNames(item.children, names)
    }
  }

  return names
}

keepAliveStore.reset()
collectCachedNames(userStore.routes).forEach(name => keepAliveStore.addCachedView(name))

// 刷新当前页会先移除缓存，返回后需要重新纳入缓存
watch(() => route.name, (name) => {
  if (typeof name === 'string' && route.meta?.noCache === false) {
    keepAliveStore.addCachedView(name)
  }
})

const filteredRoutes = computed(() => filterRoutes(cloneDeep(userStore.routes)))

const roleText = computed(() => (userStore.user?.roleNames ?? []).join(' / '))
const deptText = computed(() => (userStore.user?.depts ?? []).map(dept => dept.deptName).join(' / '))

/** 顶栏用户下拉操作（退出登录、改密、个人中心、锁屏） */
function handleUserCommand(command: UserCommand) {
  match(command)
    .with('logout', () => {
      ElMessageBox.confirm('确认退出登录？', {
        title: '提示',
        type: 'warning',
        beforeClose: (action, instance, done) => {
          match(action)
            .with('confirm', () => {
              instance.confirmButtonLoading = true

              userStore.logout().then(() => {
                done()
                instance.confirmButtonLoading = false
                router.replace('/login')
              })
            })
            .with('cancel', () => {
              done()
            })
            .with('close', () => {
              done()
            })
            .exhaustive()
        },
      })
        .then(() => {})
        .catch(() => {})
    })
    .with('lock', () => {
      lockScreen()
    })
    .with('profile', () => {
      router.push('/profile')
    })
    .with('password', () => {
      updatePasswordRef.value?.open()
    })
    .exhaustive()
}

/** 侧边栏菜单点击：外链在新标签页打开，其余走 SPA 路由 */
function handleSidebarSelect(item: RouteRecordRaw) {
  const frameUrl = item.meta?.frameUrl

  if (typeof frameUrl === 'string') {
    window.open(frameUrl, '_blank', 'noopener,noreferrer')
    return
  }

  router.push(item.path)
}

/**
 * 生成侧边栏菜单数据
 *
 * 递归过滤 `hideInSidebar` 的节点并拼接完整路径；`onlyShowChildren` 的包装路由
 * 会被替换为其唯一子节点，避免菜单里出现多一层无意义的目录。
 */
function filterRoutes(routes: RouteRecordRaw[], basePath = '/') {
  return routes
    .filter(v => v.meta?.hideInSidebar !== true)
    .map((v: any) => {
      if (v.children) {
        v.children = filterRoutes(v.children, v.path)

        if (v.meta?.onlyShowChildren) {
          return pick(v.children[0], ['path', 'meta', 'children'])
        }
      }
      v.path = joinURL(basePath, v.path)
      return pick(v, ['path', 'meta', 'children'])
    })
}

/** 混合布局下当前一级菜单路径 */
const activeTopPath = ref('')

/** 找到当前路由所属的一级菜单 */
function resolveTopPath(path: string) {
  return unref(filteredRoutes).find(item => path === item.path || path.startsWith(`${item.path}/`))?.path ?? ''
}

watch(() => route.path, (path) => {
  activeTopPath.value = resolveTopPath(path)
}, { immediate: true })

// 混合布局的侧边栏只展示当前一级菜单下的子菜单
const mixedSidebarRoutes = computed(() => {
  const top = unref(filteredRoutes).find(item => item.path === activeTopPath.value)

  return top?.children ?? []
})

const sidebarRoutes = computed(() => layout.value === 'mixed'
  ? mixedSidebarRoutes.value
  : unref(filteredRoutes))

/** 是否渲染侧边栏：顶部布局不渲染，混合布局仅在当前一级菜单存在子菜单时渲染 */
const hasSidebar = computed(() => {
  if (layout.value === 'top') {
    return false
  }

  if (layout.value === 'mixed') {
    return mixedSidebarRoutes.value.length > 0
  }

  return true
})

const headerActivePath = computed(() => layout.value === 'mixed'
  ? activeTopPath.value
  : route.path)

const searchResults = computed(() => collectSearchMenus(unref(filteredRoutes)))

function openMenu(item: SearchMenuItem) {
  if (item.frameUrl) {
    window.open(item.frameUrl, '_blank', 'noopener,noreferrer')
    return
  }

  router.push(item.path)
}

/** 顶部 / 混合布局的头部菜单点击 */
function handleHeaderMenuSelect(path: string) {
  const leaf = searchResults.value.find(item => item.path === path)

  if (leaf) {
    openMenu(leaf)
    return
  }

  if (layout.value !== 'mixed') {
    return
  }

  // 混合布局点击一级目录：切换侧边栏并进入该目录首个页面
  const top = unref(filteredRoutes).find(item => item.path === path)

  if (!top) {
    return
  }

  activeTopPath.value = path

  if (route.path === path || route.path.startsWith(`${path}/`)) {
    return
  }

  const first = collectSearchMenus([top])[0]

  if (first) {
    openMenu(first)
  }
}

/** 刷新当前页：先移除缓存，redirect 返回后由 watch 重新纳入 */
function refreshPage() {
  if (typeof route.name === 'string') {
    keepAliveStore.removeCachedView(route.name)
  }

  router.replace({ path: `/redirect${route.path}`, query: route.query })
}

/** 清除缓存：重置 keep-alive 缓存与锁屏标记后整页刷新 */
async function clearCache() {
  try {
    await ElMessageBox.confirm('确认清除页面缓存并刷新？', {
      title: '提示',
      type: 'warning',
    })
  }
  catch {
    return
  }

  keepAliveStore.reset()
  sessionStorage.removeItem(LOCK_SCREEN_KEY)
  window.location.reload()
}

function handleQuickCommand(command: 'refresh' | 'clear') {
  match(command)
    .with('refresh', () => {
      refreshPage()
    })
    .with('clear', () => {
      clearCache()
    })
    .exhaustive()
}

/**
 * 锁屏：只在 sessionStorage 打标记，刷新或切走再回来仍需输入密码；
 * 真正的鉴权在 `unlockScreen` 中由服务端校验。
 */
function lockScreen() {
  sessionStorage.setItem(LOCK_SCREEN_KEY, '1')
  lockPassword.value = ''
  lockVisible.value = true
  nextTick(() => lockInputRef.value?.focus())
}

/** 用登录密码向服务端校验以解除锁屏，失败时保持锁定 */
async function unlockScreen() {
  if (!lockPassword.value) {
    ElMessage.warning('请输入登录密码')
    return
  }

  try {
    lockLoading.value = true

    await Apis.CurrentUser.verifyPassword({
      data: { password: lockPassword.value },
    })

    sessionStorage.removeItem(LOCK_SCREEN_KEY)
    lockVisible.value = false
    lockPassword.value = ''
    ElMessage.success('解锁成功')
  }
  catch {
    // 错误提示由请求拦截器统一处理
  }
  finally {
    lockLoading.value = false
  }
}
</script>

<template>
  <el-container class="layout" direction="vertical">
    <el-header class="layout-header" :class="{ 'is-fixed': fixedHeader }">
      <div class="layout-header__left">
        <div class="header-left">
          <h2 class="header-left__title">
            {{ appTitle }}
          </h2>
          <HeaderMenu
            v-if="layout !== 'side'"
            class="header-left__menu"
            :routes="filteredRoutes"
            :active-path="headerActivePath"
            :flat="layout === 'mixed'"
            @select="handleHeaderMenuSelect"
          />
        </div>
      </div>
      <div class="layout-header__right">
        <div class="header-actions">
          <div v-if="roleText || deptText" class="header-actions__identity">
            <span v-if="roleText">{{ roleText }}</span>
            <span v-if="deptText" class="header-actions__dept">{{ deptText }}</span>
          </div>
          <button class="header-search" type="button" @click="menuSearchRef?.open()">
            <Icon icon="ep:search" class="header-search__icon" />
            <span class="header-search__text">搜索菜单</span>
            <kbd class="header-search__kbd">{{ shortcutKey }} K</kbd>
          </button>
          <el-dropdown trigger="click" @command="handleQuickCommand">
            <el-button text circle>
              <Icon icon="ep:refresh" />
            </el-button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="refresh">
                  刷新当前页
                </el-dropdown-item>
                <el-dropdown-item command="clear">
                  清除缓存并刷新
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
          <el-tooltip :content="isFullscreen ? '退出全屏' : '全屏'" placement="bottom">
            <el-button text circle @click="toggleFullscreen">
              <Icon :icon="isFullscreen ? 'ep:aim' : 'ep:full-screen'" />
            </el-button>
          </el-tooltip>
          <DarkToggle />
          <ApprovalTodoBell />
          <NotificationBell />
          <el-tooltip content="偏好设置" placement="bottom">
            <el-button text circle @click="settingDrawerRef?.open()">
              <Icon icon="ep:setting" />
            </el-button>
          </el-tooltip>
          <UpdatePassword ref="updatePasswordRef" />
        </div>
        <el-dropdown placement="bottom-end" trigger="click" @command="handleUserCommand">
          <span class="header-user">
            <el-avatar :size="24" :src="userStore.user?.avatar || undefined">
              <Icon icon="ep:user" />
            </el-avatar>
            <span class="header-user__name">
              {{ userStore.user?.nickName ?? userStore.user?.userName ?? '' }}
            </span>
            <Icon icon="ep:arrow-down" class="header-user__arrow" />
          </span>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="logout">
                退出登录
              </el-dropdown-item>
              <el-dropdown-item command="password">
                修改密码
              </el-dropdown-item>
              <el-dropdown-item command="profile">
                个人中心
              </el-dropdown-item>
              <el-dropdown-item command="lock">
                锁屏
              </el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </div>
    </el-header>
    <div v-if="fixedHeader" class="layout-header-placeholder" />
    <el-container class="layout-body">
      <el-aside v-if="hasSidebar" class="layout-sidebar" :width="sidebarCollapsed ? '64px' : '200px'">
        <el-scrollbar class="layout-sidebar__scrollbar">
          <SidebarMenu
            :routes="sidebarRoutes"
            :active-path="route.path"
            :collapse="sidebarCollapsed"
            @select="handleSidebarSelect"
          />
        </el-scrollbar>
        <div
          class="layout-sidebar__collapse"
          role="button"
          tabindex="0"
          :aria-label="sidebarCollapsed ? '展开侧边栏' : '收起侧边栏'"
          @click="sidebarCollapsed = !sidebarCollapsed"
          @keydown.enter="sidebarCollapsed = !sidebarCollapsed"
        >
          <Icon
            :icon="sidebarCollapsed ? 'ep:expand' : 'ep:fold'"
            class="layout-sidebar__collapse-icon"
          />
        </div>
      </el-aside>
      <div class="layout-main">
        <div v-if="showBreadcrumb || showTabs" class="layout-extra">
          <AppBreadcrumb v-if="showBreadcrumb" />
          <AppTabs v-if="showTabs" />
        </div>
        <el-scrollbar class="layout-main__scrollbar" :always="true">
          <el-main>
            <router-view v-slot="{ Component, route: routeItem }">
              <transition name="fade-slide" mode="out-in" appear>
                <keep-alive :include="cachedViews">
                  <component :is="Component" :key="routeItem.path" />
                </keep-alive>
              </transition>
            </router-view>
          </el-main>
        </el-scrollbar>
        <el-backtop target=".layout-main__scrollbar .el-scrollbar__wrap" />
      </div>
    </el-container>
  </el-container>

  <SettingDrawer ref="settingDrawerRef" />

  <MenuSearch
    ref="menuSearchRef"
    :items="searchResults"
    @select="openMenu"
  />

  <el-dialog
    v-model="lockVisible"
    fullscreen
    append-to-body
    :show-close="false"
    :close-on-click-modal="false"
    :close-on-press-escape="false"
    class="lock-dialog"
  >
    <div class="lock-screen">
      <div class="lock-screen__panel">
        <Icon icon="ep:lock" class="lock-screen__icon" />
        <h2 class="lock-screen__title">
          {{ userStore.user?.nickName || userStore.user?.userName }}
        </h2>
        <p class="lock-screen__tip">
          已锁定，请输入登录密码解锁
        </p>
        <el-input
          ref="lockInputRef"
          v-model="lockPassword"
          type="password"
          size="large"
          show-password
          placeholder="请输入登录密码"
          @keyup.enter="unlockScreen"
        />
        <el-button
          type="primary"
          size="large"
          class="lock-screen__button"
          :loading="lockLoading"
          @click="unlockScreen"
        >
          解锁
        </el-button>
      </div>
    </div>
  </el-dialog>
</template>

<style scoped>
.layout {
  overflow: hidden;
  height: 100vh;
  background-color: var(--el-bg-color);
}

.layout-header {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: space-between;

  border-bottom: 1px solid var(--el-border-color);

  background-color: var(--el-bg-color);
}

.layout-header.is-fixed {
  position: fixed;
  z-index: 10;
  top: 0;
  left: 0;

  width: 100%;
}

.layout-header-placeholder {
  flex-shrink: 0;
  height: 60px;
}

.layout-header__left {
  display: flex;
  flex: 1;
  align-items: center;

  min-width: 0;
  height: 100%;
}

.layout-header__right {
  display: flex;
  flex-shrink: 0;
  align-items: center;
}

.layout-body {
  overflow: hidden;
  flex: 1;
  min-height: 0;
}

.layout-sidebar {
  overflow: hidden;
  display: flex;
  flex-direction: column;

  height: 100%;
  border-right: 1px solid var(--el-border-color);

  background-color: var(--el-menu-bg-color);

  transition: width var(--el-transition-duration) ease-in-out;
}

.layout-sidebar__scrollbar {
  flex: 1;
  min-height: 0;
}

.layout-sidebar__collapse {
  cursor: pointer;

  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;

  height: 60px;
  border-top: 1px solid var(--el-border-color-lighter);

  color: var(--el-text-color-regular);

  background-color: var(--el-menu-bg-color);
}

.layout-sidebar__collapse:hover {
  color: var(--el-color-primary);
}

.layout-sidebar__collapse:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: -2px;
}

.layout-sidebar__collapse-icon {
  font-size: 20px;
}

.layout-main {
  display: flex;
  flex: 1;
  flex-direction: column;

  min-width: 0;
  height: 100%;
}

.layout-extra {
  flex-shrink: 0;
}

.layout-main__scrollbar {
  flex: 1;
  min-height: 0;
}

.header-left {
  display: flex;
  gap: 16px;
  align-items: center;

  min-width: 0;
  height: 100%;
}

.header-left__title {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  white-space: nowrap;
}

.header-left__menu {
  flex: 1;
  min-width: 0;
  height: 100%;
}

.header-actions {
  display: flex;
  gap: 4px;
  align-items: center;
  margin-right: 12px;
}

.header-actions__identity {
  display: flex;
  gap: 8px;
  align-items: center;

  margin-right: 8px;

  font-size: 12px;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}

.header-actions__dept {
  padding-left: 8px;
  border-left: 1px solid var(--el-border-color);
}

.header-user {
  cursor: pointer;
  user-select: none;

  display: flex;
  gap: 6px;
  align-items: center;
}

.header-user__name {
  overflow: hidden;

  max-width: 120px;

  font-size: 14px;
  color: var(--el-text-color-regular);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.header-user__arrow {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

/* 搜索入口：形态参考 VitePress 顶栏搜索框，窄屏只保留图标 */
.header-search {
  cursor: pointer;

  display: flex;
  gap: 6px;
  align-items: center;

  height: 32px;
  padding: 0 8px;
  border: 1px solid var(--el-border-color);
  border-radius: 6px;

  color: var(--el-text-color-secondary);

  background: var(--el-fill-color-light);

  transition: border-color 0.2s;
}

.header-search:hover {
  border-color: var(--el-color-primary);
}

.header-search__icon {
  font-size: 16px;
}

.header-search__text {
  font-size: 13px;
}

.header-search__kbd {
  padding: 1px 5px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;

  font-family: inherit;
  font-size: 11px;
  white-space: nowrap;

  background: var(--el-bg-color);
}

@media (width <= 768px) {
  .header-search__text,
  .header-search__kbd {
    display: none;
  }
}

.lock-screen {
  display: flex;
  align-items: center;
  justify-content: center;

  width: 100%;
  height: 100%;
}

.lock-screen__panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
  align-items: center;

  width: 320px;
}

.lock-screen__icon {
  font-size: 42px;
  color: var(--el-color-primary);
}

.lock-screen__title {
  margin: 0;
  font-size: 20px;
}

.lock-screen__tip {
  margin: 0 0 4px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.lock-screen__button {
  width: 100%;
}
</style>

<style>
/* 锁屏对话框通过 teleport 挂载到 body，需使用全局样式覆盖 Element Plus 默认内边距与头部 */
.lock-dialog.el-dialog,
.lock-dialog .el-dialog {
  overflow: hidden;
  padding: 0;
}

.lock-dialog .el-dialog__header {
  display: none;
}

.lock-dialog .el-dialog__body {
  display: flex;
  align-items: center;
  justify-content: center;

  height: 100vh;
  padding: 0;
}
</style>
