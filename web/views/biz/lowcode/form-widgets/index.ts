import type { Component } from 'vue'
import { registerLowcodeRuntimeWidgets } from './runtime'

export { LOWCODE_DESIGNER_WIDGETS, registerLowcodeRuntimeWidgets as registerLowcodeFormWidgets } from './runtime'

async function prepareDesignerWidgets() {
  registerLowcodeRuntimeWidgets()
  const { registerLowcodeDesignerWidgets } = await import('./designer-registration')
  registerLowcodeDesignerWidgets()
}

let formDesignerPromise: Promise<Component> | null = null

/** 按需加载表单设计器（体积较大，不进主包） */
export function loadLowcodeFormDesigner(): Promise<Component> {
  if (!formDesignerPromise) {
    formDesignerPromise = (async () => {
      await prepareDesignerWidgets()
      await import('vxe-design/es/ui')
      await import('vxe-design/es/vxe-form-design/style.css')
      const mod = await import('vxe-design/es/form-design')

      return (mod.VxeFormDesign ?? mod.default) as unknown as Component
    })()
  }

  return formDesignerPromise
}

let listDesignerPromise: Promise<Component> | null = null

/** 按需加载列表设计器 */
export function loadLowcodeListDesigner(): Promise<Component> {
  if (!listDesignerPromise) {
    listDesignerPromise = (async () => {
      await prepareDesignerWidgets()
      await import('vxe-design/es/ui')
      await import('vxe-design/es/vxe-list-design/style.css')
      await import('vxe-design/es/vxe-list-view/style.css')
      const mod = await import('vxe-design/es/list-design')

      return (mod.VxeListDesign ?? mod.default) as unknown as Component
    })()
  }

  return listDesignerPromise
}

let listViewPromise: Promise<Component> | null = null

/** 按需加载列表运行态组件：只注册轻量运行时渲染器 */
export function loadLowcodeListView(): Promise<Component> {
  registerLowcodeRuntimeWidgets()

  if (!listViewPromise) {
    listViewPromise = (async () => {
      await import('vxe-design/es/ui')
      await import('vxe-design/es/vxe-list-design/style.css')
      await import('vxe-design/es/vxe-list-view/style.css')
      const mod = await import('vxe-design/es/list-view')

      return (mod.VxeListView ?? mod.default) as unknown as Component
    })()
  }

  return listViewPromise
}
