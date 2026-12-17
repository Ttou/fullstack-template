<script setup lang="ts">
/**
 * 表单设计区：按需加载体积较大的 vxe-design 设计器，并向父组件暴露表单配置读写。
 *
 * 控件渲染与属性配置统一走 @vxe-ui/plugin-render-element 的 El* 渲染器；
 * 设计器需在挂载后才能加载配置，`setSchema` 内轮询等待就绪，避免父组件处理时序。
 */
import type { Component } from 'vue'
import type { IApprovalFormSchema } from '~shared/types'
import { markRaw, nextTick, onMounted, ref, shallowRef } from 'vue'
import { createEmptyApprovalFormSchema } from '~shared/utils'
import { APPROVAL_DESIGNER_WIDGETS, loadApprovalDesigner } from '../../form-widgets'

interface IDesignerInstance {
  getConfig: () => IApprovalFormSchema
  reloadConfig: (config: Partial<IApprovalFormSchema>) => Promise<unknown>
}

const designerComp = shallowRef<Component>()
const designerRef = ref<IDesignerInstance>()

function cloneSchema(schema: IApprovalFormSchema): IApprovalFormSchema {
  return JSON.parse(JSON.stringify(schema)) as IApprovalFormSchema
}

onMounted(async () => {
  if (designerComp.value) {
    return
  }

  const comp = await loadApprovalDesigner()
  designerComp.value = markRaw(comp)
})

/** 读取设计器当前配置：formConfig 与控件树原样存储 */
function getSchema(): IApprovalFormSchema {
  return designerRef.value?.getConfig() ?? createEmptyApprovalFormSchema()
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

/** 写入配置；传空时清空设计器并恢复默认布局设置 */
async function setSchema(schema?: IApprovalFormSchema | null) {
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
  <div class="template-section__hint template-pane__hint">
    从左侧拖入组件，右侧配置标题、字段名与校验；字段名（field）即提交的键，上传附件统一存为私有文件
  </div>
  <component
    :is="designerComp"
    v-if="designerComp"
    ref="designerRef"
    height="600px"
    :widgets="APPROVAL_DESIGNER_WIDGETS"
    :show-header="false"
    :show-mobile="false"
    :show-style-setting="false"
  />
  <div v-else class="template-section__hint">
    设计器加载中…
  </div>
</template>
