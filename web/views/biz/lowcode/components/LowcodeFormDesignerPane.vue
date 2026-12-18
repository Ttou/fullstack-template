<script setup lang="ts">
/**
 * 低代码表单设计区：按需加载 vxe-design 表单设计器，并向父组件暴露配置读写。
 */
import type { ILowcodeFormSchema } from '~shared/types'
import { ref } from 'vue'
import { createEmptyLowcodeFormSchema } from '~shared/utils'
import { loadLowcodeFormDesigner, LOWCODE_DESIGNER_WIDGETS } from '../form-widgets'
import { useDesignerLoader, waitForDesigner } from './designer-loader'

interface IDesignerInstance {
  getConfig: () => ILowcodeFormSchema
  reloadConfig: (config: Partial<ILowcodeFormSchema>) => Promise<unknown>
}

const designerRef = ref<IDesignerInstance>()
const { designerComp } = useDesignerLoader(loadLowcodeFormDesigner)

function cloneSchema(schema: ILowcodeFormSchema): ILowcodeFormSchema {
  return JSON.parse(JSON.stringify(schema)) as ILowcodeFormSchema
}

function getSchema(): ILowcodeFormSchema {
  return cloneSchema(designerRef.value?.getConfig() ?? createEmptyLowcodeFormSchema())
}

/** 写入配置；传空时清空设计器 */
async function setSchema(schema?: ILowcodeFormSchema | null) {
  const editor = await waitForDesigner(() => designerComp.value
    ? designerRef.value
    : undefined)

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
    从左侧拖入组件，右侧配置标题、字段名与校验；字段名（field）即数据键，审批流程条件与列表查询都按字段引用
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
