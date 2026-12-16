<script setup lang="ts">
/**
 * 侧边栏纵向菜单
 *
 * 接收与顶部菜单一致的路由结构，点击叶子节点时回传对应路由，由布局决定跳转或新标签打开外链。
 */
import type { RouteRecordRaw } from 'vue-router'
import SidebarMenuItem from './SidebarMenuItem.vue'

defineOptions({
  name: 'SidebarMenu',
})

const props = withDefaults(defineProps<{
  routes: RouteRecordRaw[]
  /** 当前高亮菜单的完整路径 */
  activePath: string
  collapse?: boolean
}>(), {
  collapse: false,
})

const emit = defineEmits<{
  /** 菜单被点击，回传该节点对应的路由 */
  (e: 'select', item: RouteRecordRaw): void
}>()

function findRoute(routes: RouteRecordRaw[], path: string): RouteRecordRaw | undefined {
  for (const item of routes) {
    if (item.path === path) {
      return item
    }

    if (item.children) {
      const child = findRoute(item.children, path)

      if (child) {
        return child
      }
    }
  }

  return undefined
}

function handleSelect(path: string) {
  const item = findRoute(props.routes, path)

  if (item) {
    emit('select', item)
  }
}
</script>

<template>
  <el-menu
    class="sidebar-menu"
    :default-active="activePath"
    :collapse="collapse"
    unique-opened
    @select="handleSelect"
  >
    <SidebarMenuItem v-for="item in routes" :key="item.path" :item="item" />
  </el-menu>
</template>

<style scoped>
.sidebar-menu {
  border-right: none;
}
</style>
