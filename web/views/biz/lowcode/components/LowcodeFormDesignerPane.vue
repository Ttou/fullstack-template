<script setup lang="ts">
/**
 * 低代码表单设计区：按需加载 vxe-design 表单设计器，并向父组件暴露配置读写。
 */
import type { Component } from 'vue'
import type { ILowcodeFormSchema } from '~shared/types'
import { markRaw, nextTick, onMounted, ref, shallowRef } from 'vue'
import { createEmptyLowcodeFormSchema } from '~shared/utils'
import { loadLowcodeFormDesigner, LOWCODE_DESIGNER_WIDGETS } from '../form-widgets'

interface IDesignerInstance {
  getConfig: () => ILowcodeFormSchema
  reloadConfig: (config: Partial<ILowcodeFormSchema>) => Promise<unknown>
}

const designerComp = shallowRef<Component>()
const designerRef = ref<IDesignerInstance>()

function cloneSchema(schema: ILowcodeFormSchema): ILowcodeFormSchema {
  return JSON.parse(JSON.stringify(schema)) as ILowcodeFormSchema
}

onMounted(async () => {
  if (designerComp.value) {
    return
  }

  const comp = await loadLowcodeFormDesigner()
  designerComp.value = markRaw(comp)
})

function getSchema(): ILowcodeFormSchema {
  return cloneSchema(designerRef.value?.getConfig() ?? createEmptyLowcodeFormSchema())
}

/** 等待设计器实例就绪，最多等待 10 秒 */
async function waitDesigner() {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    await nextTick()

    if (designerComp.value && designerRef.value) {
      return designerRef.value
    }

    await new Promise(resolve => setTimeout(resolve, 100))
  }

  return undefined
}

/** 写入配置；传空时清空设计器 */
async function setSchema(schema?: ILowcodeFormSchema | null) {
  const editor = await waitDesigner()

  if (!editor) {
    return
  }

  if (!schema || !schema.widgetData?.length) {
    await editor.reloadConfig({ widgetData: [] })
    return
  }

  await editor.reloadConfig(cloneSchema(schema))
}

defineExpose({
  getSchema,
  setSchema,
})
</script>

<template>
  <div class="lowcode-hint lowcode-pane__hint">
    从左侧拖入组件，右侧配置标题、字段名与校验；字段名（field）即业务数据键，列表设计会按字段生成列与查询条件
  </div>
  <component
    :is="designerComp"
    v-if="designerComp"
    ref="designerRef"
    height="600px"
    :widgets="LOWCODE_DESIGNER_WIDGETS"
    :show-header="false"
    :show-mobile="false"
    :show-style-setting="false"
  />
  <div v-else class="lowcode-hint">
    设计器加载中…
  </div>
</template>

<style scoped>
.lowcode-hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.lowcode-pane__hint {
  margin-bottom: 12px;
}
</style>
