<script setup lang="ts">
/** 侧边栏菜单的单个节点，递归渲染子菜单；无子项时渲染为可点击项 */
import type { RouteRecordRaw } from 'vue-router'
import { computed } from 'vue'

defineOptions({
  name: 'SidebarMenuItem',
})

const props = defineProps<{
  item: RouteRecordRaw
}>()

const children = computed(() => props.item.children ?? [])

const title = computed(() => {
  const metaTitle = props.item.meta?.title

  if (typeof metaTitle === 'string' && metaTitle) {
    return metaTitle
  }

  return typeof props.item.name === 'string'
    ? props.item.name
    : props.item.path
})
</script>

<template>
  <el-menu-item v-if="!children.length" :index="item.path" :disabled="item.meta?.disabled === true">
    <el-icon v-if="item.meta?.icon">
      <component :is="item.meta.icon" />
    </el-icon>
    <template #title>
      {{ title }}
    </template>
  </el-menu-item>
  <el-sub-menu v-else :index="item.path" :disabled="item.meta?.disabled === true">
    <template #title>
      <el-icon v-if="item.meta?.icon">
        <component :is="item.meta.icon" />
      </el-icon>
      <span>{{ title }}</span>
    </template>
    <SidebarMenuItem
      v-for="child in children"
      :key="child.path"
      :item="child"
    />
  </el-sub-menu>
</template>
