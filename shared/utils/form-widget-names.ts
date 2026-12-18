/** 审批控件类型（历史控件名，保留用于兼容旧快照与旧配置） */
export const APPROVAL_WIDGET_NAMES = {
  INPUT: 'ApprovalInput',
  TEXTAREA: 'ApprovalTextarea',
  NUMBER: 'ApprovalNumber',
  SELECT: 'ApprovalSelect',
  RADIO: 'ApprovalRadio',
  CHECKBOX: 'ApprovalCheckbox',
  DATE: 'ApprovalDate',
  SWITCH: 'ApprovalSwitch',
  UPLOAD: 'ApprovalUpload',
} as const

/** 低代码控件类型：与前端注册到 vxe-design 的渲染器名称保持一致 */
export const LOWCODE_WIDGET_NAMES = {
  INPUT: 'LowcodeInput',
  TEXTAREA: 'LowcodeTextarea',
  NUMBER: 'LowcodeNumber',
  AMOUNT: 'LowcodeAmount',
  SELECT: 'LowcodeSelect',
  TREE_SELECT: 'LowcodeTreeSelect',
  RADIO: 'LowcodeRadio',
  CHECKBOX: 'LowcodeCheckbox',
  DATE: 'LowcodeDate',
  SWITCH: 'LowcodeSwitch',
  RATE: 'LowcodeRate',
  SLIDER: 'LowcodeSlider',
  UPLOAD: 'LowcodeUpload',
  IMAGE: 'LowcodeImage',
} as const

/** 历史审批控件到统一低代码控件的映射 */
export const LEGACY_APPROVAL_WIDGET_NAME_MAP: Record<string, string> = {
  [APPROVAL_WIDGET_NAMES.INPUT]: LOWCODE_WIDGET_NAMES.INPUT,
  [APPROVAL_WIDGET_NAMES.TEXTAREA]: LOWCODE_WIDGET_NAMES.TEXTAREA,
  [APPROVAL_WIDGET_NAMES.NUMBER]: LOWCODE_WIDGET_NAMES.NUMBER,
  [APPROVAL_WIDGET_NAMES.SELECT]: LOWCODE_WIDGET_NAMES.SELECT,
  [APPROVAL_WIDGET_NAMES.RADIO]: LOWCODE_WIDGET_NAMES.RADIO,
  [APPROVAL_WIDGET_NAMES.CHECKBOX]: LOWCODE_WIDGET_NAMES.CHECKBOX,
  [APPROVAL_WIDGET_NAMES.DATE]: LOWCODE_WIDGET_NAMES.DATE,
  [APPROVAL_WIDGET_NAMES.SWITCH]: LOWCODE_WIDGET_NAMES.SWITCH,
  [APPROVAL_WIDGET_NAMES.UPLOAD]: LOWCODE_WIDGET_NAMES.UPLOAD,
}

/** 统一控件名称：历史 Approval* 控件映射为 Lowcode* 等价控件 */
export function normalizeFormWidgetName(name?: string | null): string {
  if (!name) {
    return ''
  }

  return LEGACY_APPROVAL_WIDGET_NAME_MAP[name] ?? name
}
