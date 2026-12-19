<script setup lang="ts">
/**
 * 低代码页面运行态页面：由菜单组件路径 `lowcode/runtime/<designKey>` 进入。
 */
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { LowcodeRuntimeView } from '../components'

defineOptions({
  name: 'LowcodeRuntimePage',
})

const route = useRoute()

const designKey = computed(() => typeof route.meta.designKey === 'string'
  ? route.meta.designKey
  : '')
</script>

<template>
  <div class="auto-page">
    <el-card shadow="never" class="table-page-card">
      <LowcodeRuntimeView v-if="designKey" :design-key="designKey" />
      <el-empty v-else description="菜单未配置低代码页面标识" />
    </el-card>
  </div>
</template>
