import type { Component } from 'vue'
import type { IApprovalFormWidget } from '~shared/types'
import { h } from 'vue'
import { VxeUI } from 'vxe-pc-ui/es/ui'
import { APPROVAL_WIDGET_NAMES } from '~shared/utils'
import { ApprovalWidgetConfigPanel } from './ApprovalWidgetConfigPanel'
import { ApprovalWidgetView } from './ApprovalWidgetView'

/** 设计器左侧控件分组：只暴露审批可用控件与布局控件 */
export const APPROVAL_DESIGNER_WIDGETS = [
  {
    customGroup: '表单控件',
    children: [
      APPROVAL_WIDGET_NAMES.INPUT,
      APPROVAL_WIDGET_NAMES.TEXTAREA,
      APPROVAL_WIDGET_NAMES.NUMBER,
      APPROVAL_WIDGET_NAMES.SELECT,
      APPROVAL_WIDGET_NAMES.RADIO,
      APPROVAL_WIDGET_NAMES.CHECKBOX,
      APPROVAL_WIDGET_NAMES.DATE,
      APPROVAL_WIDGET_NAMES.SWITCH,
      APPROVAL_WIDGET_NAMES.UPLOAD,
    ],
  },
  {
    customGroup: '布局',
    children: ['row', 'text'],
  },
]

function createDefaultOptions() {
  return [
    { label: '选项1', value: 'option1' },
    { label: '选项2', value: 'option2' },
    { label: '选项3', value: 'option3' },
  ]
}

interface IWidgetDefinition {
  title: string
  icon: string
  options: () => Record<string, unknown>
}

const WIDGET_DEFINITIONS: Record<string, IWidgetDefinition> = {
  [APPROVAL_WIDGET_NAMES.INPUT]: {
    title: '单行文本',
    icon: 'vxe-icon-input',
    options: () => ({ placeholder: '请输入', maxlength: 200 }),
  },
  [APPROVAL_WIDGET_NAMES.TEXTAREA]: {
    title: '多行文本',
    icon: 'vxe-icon-textarea',
    options: () => ({ placeholder: '请输入', maxlength: 500 }),
  },
  [APPROVAL_WIDGET_NAMES.NUMBER]: {
    title: '数字',
    icon: 'vxe-icon-number',
    options: () => ({ placeholder: '请输入', step: 1 }),
  },
  [APPROVAL_WIDGET_NAMES.SELECT]: {
    title: '下拉选择',
    icon: 'vxe-icon-select',
    options: () => ({
      placeholder: '请选择',
      multiple: false,
      options: createDefaultOptions(),
    }),
  },
  [APPROVAL_WIDGET_NAMES.RADIO]: {
    title: '单选框',
    icon: 'vxe-icon-radio-checked',
    options: () => ({
      options: createDefaultOptions(),
    }),
  },
  [APPROVAL_WIDGET_NAMES.CHECKBOX]: {
    title: '多选框',
    icon: 'vxe-icon-checkbox-checked',
    options: () => ({
      options: createDefaultOptions(),
    }),
  },
  [APPROVAL_WIDGET_NAMES.DATE]: {
    title: '日期时间',
    icon: 'vxe-icon-calendar',
    options: () => ({ placeholder: '请选择', dateType: 'date' }),
  },
  [APPROVAL_WIDGET_NAMES.SWITCH]: {
    title: '开关',
    icon: 'vxe-icon-switch',
    options: () => ({}),
  },
  [APPROVAL_WIDGET_NAMES.UPLOAD]: {
    title: '附件上传',
    icon: 'vxe-icon-file',
    options: () => ({ limit: 5 }),
  },
}

/** 表单初始化取值：优先使用设计器配置的默认值，多选类控件默认空数组 */
function createFieldValue({ widget }: { widget: IApprovalFormWidget }) {
  const defaultValue = widget.options?.defaultValue

  if (defaultValue !== undefined && defaultValue !== null && defaultValue !== '') {
    return defaultValue
  }

  if (widget.name === APPROVAL_WIDGET_NAMES.CHECKBOX
    || widget.name === APPROVAL_WIDGET_NAMES.UPLOAD
    || (widget.name === APPROVAL_WIDGET_NAMES.SELECT && widget.options?.multiple === true)) {
    return []
  }

  return null
}

let registered = false

/**
 * 把审批控件注册到 vxe-design 与 vxe-form-view：
 * 设计器属性面板与表单渲染统一通过 plugin-render-element 的 El* 渲染器输出 Element Plus 控件。
 */
export function registerApprovalFormWidgets() {
  if (registered) {
    return
  }

  registered = true

  const renderers: Record<string, Record<string, unknown>> = {}

  for (const [name, definition] of Object.entries(WIDGET_DEFINITIONS)) {
    renderers[name] = {
      createFormDesignWidgetConfig: () => ({
        title: definition.title,
        icon: definition.icon,
        options: definition.options(),
      }),
      createFormDesignWidgetFieldValue: createFieldValue,
      renderFormDesignWidgetView: (renderOpts: Record<string, unknown>, renderParams: Record<string, unknown>) =>
        h(ApprovalWidgetView, {
          renderOpts,
          renderParams: renderParams as unknown as { widget: IApprovalFormWidget },
        }),
      renderFormDesignWidgetFormView: (renderOpts: Record<string, unknown>, renderParams: Record<string, unknown>) =>
        h(ApprovalWidgetConfigPanel, {
          renderOpts,
          renderParams: renderParams as unknown as { widget: IApprovalFormWidget },
        }),
    }
  }

  VxeUI.renderer.mixin(renderers)
}

let designerPromise: Promise<Component> | null = null

/** 按需加载 vxe-design 设计器（体积较大，不进主包） */
export function loadApprovalDesigner(): Promise<Component> {
  registerApprovalFormWidgets()

  if (!designerPromise) {
    designerPromise = (async () => {
      await import('vxe-design/es/ui')
      await import('vxe-design/es/vxe-form-design/style.css')
      const mod = await import('vxe-design/es/form-design')

      return (mod.VxeFormDesign ?? mod.default) as unknown as Component
    })()
  }

  return designerPromise
}
