import { nextTick } from 'vue'

const DESIGNER_READY_TIMEOUT = 10_000
const DESIGNER_READY_INTERVAL = 100

/** 等待设计器面板挂载并返回可用的实例/句柄，超时返回 undefined */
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
