<script setup lang="ts">
/**
 * 低代码数据管理抽屉：包裹通用运行态视图，按页面设计 ID 加载。
 */
import { ref } from 'vue'
import LowcodeRuntimeView from './LowcodeRuntimeView.vue'

defineOptions({
  name: 'LowcodeRuntimeDrawer',
})

const visible = ref(false)
const designId = ref('')
const designName = ref('')

function open(id: string) {
  designId.value = id
  designName.value = ''
  visible.value = true
}

defineExpose({
  open,
})
</script>

<template>
  <el-drawer
    v-model="visible"
    :title="`数据管理${designName ? ` - ${designName}` : ''}`"
    size="90%"
    destroy-on-close
  >
    <LowcodeRuntimeView
      v-if="visible && designId"
      :design-id="designId"
      @loaded="designName = $event"
    />
  </el-drawer>
</template>
