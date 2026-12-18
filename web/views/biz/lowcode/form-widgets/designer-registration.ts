import type { ILowcodeFormWidget } from '~shared/types'
import { h } from 'vue'
import { VxeUI } from 'vxe-pc-ui/es/ui'
import { LowcodeWidgetConfigPanel } from './LowcodeWidgetConfigPanel'
import { createLowcodeListActionRenderers, createLowcodeRuntimeRenderer, LOWCODE_WIDGET_DEFINITIONS } from './runtime'

let registered = false

/** 注册设计器渲染器（含属性配置面板），只在打开设计器时动态加载 */
export function registerLowcodeDesignerWidgets() {
  if (registered) {
    return
  }

  registered = true

  const renderers: Record<string, Record<string, unknown>> = {}

  for (const [name, definition] of Object.entries(LOWCODE_WIDGET_DEFINITIONS)) {
    renderers[name] = {
      ...createLowcodeRuntimeRenderer(name, definition),
      renderFormDesignWidgetFormView: (renderOpts: Record<string, unknown>, renderParams: Record<string, unknown>) =>
        h(LowcodeWidgetConfigPanel, {
          renderOpts,
          renderParams: renderParams as unknown as { widget: ILowcodeFormWidget },
        }),
    }
  }

  Object.assign(renderers, createLowcodeListActionRenderers())
  VxeUI.renderer.mixin(renderers)
}
