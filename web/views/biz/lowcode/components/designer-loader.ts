import type { Component } from 'vue'
import { markRaw, nextTick, onMounted, shallowRef } from 'vue'

const DESIGNER_READY_TIMEOUT = 10_000
const DESIGNER_READY_INTERVAL = 100

/** 等待异步组件挂载完成并返回可用的实例/句柄，超时返回 undefined */
export async function waitForDesigner<T>(
  getTarget: () => T | undefined,
  timeoutMs = DESIGNER_READY_TIMEOUT,
  intervalMs = DESIGNER_READY_INTERVAL,
): Promise<T | undefined> {
  const deadline = Date.now() + timeoutMs

  while (Date.now() <= deadline) {
    await nextTick()

    const target = getTarget()

    if (target) {
      return target
    }

    if (Date.now() >= deadline) {
      break
    }

    await new Promise(resolve => setTimeout(resolve, intervalMs))
  }

  return undefined
}

/** 按需加载设计器组件，挂载完成后写入 shallowRef */
export function useDesignerLoader(loader: () => Promise<Component>) {
  const designerComp = shallowRef<Component>()

  onMounted(async () => {
    if (designerComp.value) {
      return
    }

    const comp = await loader()
    designerComp.value = markRaw(comp)
  })

  return {
    designerComp,
  }
}
