<script setup lang="ts">
/**
 * 低代码列表设计区：按需加载 vxe-design 列表设计器。
 *
 * 列由表单字段同步而来，保留同名字段的宽度 / 显隐；在此配置查询条件、列展示与操作按钮。
 */
import type { Component } from 'vue'
import type { ILowcodeFormSchema, ILowcodeListSchema } from '~shared/types'
import { markRaw, nextTick, onMounted, ref, shallowRef } from 'vue'
import { createEmptyLowcodeListSchema, syncLowcodeListSchemaWithForm } from '~shared/utils'
import { loadLowcodeListDesigner } from '../form-widgets'

interface IListDesignerInstance {
  getConfig: () => ILowcodeListSchema
  reloadConfig: (config: Partial<ILowcodeListSchema>) => Promise<unknown>
}

const designerComp = shallowRef<Component>()
const designerRef = ref<IListDesignerInstance>()

function cloneSchema(schema: ILowcodeListSchema): ILowcodeListSchema {
  return JSON.parse(JSON.stringify(schema)) as ILowcodeListSchema
}

onMounted(async () => {
  if (designerComp.value) {
    return
  }

  const comp = await loadLowcodeListDesigner()
  designerComp.value = markRaw(comp)
})

function getSchema(): ILowcodeListSchema {
  return cloneSchema(designerRef.value?.getConfig() ?? createEmptyLowcodeListSchema())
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

/** 写入列表配置，并按表单配置同步列与查询字段 */
async function setSchema(schema?: ILowcodeListSchema | null, formSchema?: ILowcodeFormSchema | null) {
  const editor = await waitDesigner()

  if (!editor) {
    return
  }

  await editor.reloadConfig(syncLowcodeListSchemaWithForm(schema, formSchema))
}

/** 表单字段变更后同步列表字段，保留已有宽度 / 显隐 / 查询 / 操作按钮 */
async function syncFormSchema(formSchema?: ILowcodeFormSchema | null) {
  const editor = await waitDesigner()

  if (!editor) {
    return
  }

  const current = editor.getConfig()
  await editor.reloadConfig(syncLowcodeListSchemaWithForm(current, formSchema))
}

defineExpose({
  getSchema,
  setSchema,
  syncFormSchema,
})
</script>

<template>
  <div class="lowcode-hint lowcode-pane__hint">
    字段来源为表单设计；在右侧配置查询条件、显示列与操作按钮，字段变更时自动同步
  </div>
  <component
    :is="designerComp"
    v-if="designerComp"
    ref="designerRef"
    height="600px"
    :show-pc="false"
    :show-mobile="false"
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
