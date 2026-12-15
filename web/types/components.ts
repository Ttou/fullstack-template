import type { FormRules } from 'element-plus'
import type { VxeFormItemProps, VxeFormPropTypes } from 'vxe-pc-ui'
import type { VxeGridInstance } from 'vxe-table'

export type IFormValues = Record<string, any>

export interface IGridPageInfo {
  page: number
  pageSize: number
}

export interface IGridPageInstance {
  getList: () => Promise<void>
  getSearchFieldsValue: (key?: string) => any
  getPageInfo: () => IGridPageInfo
  getGridApi: () => VxeGridInstance | null
}

export interface IGridActionButtonContext<T = any> {
  text: string
  row: T
  buttonRow: IGridActionButton<T>
  index: number
  e?: Event
}

export interface IGridActionButtonConfirm<T = any> {
  title?: string | ((params: IGridActionButtonContext<T>) => string)
  message?: string | ((params: IGridActionButtonContext<T>) => string)
  options?: Record<string, any>
}

export interface IGridActionButton<T = any> {
  text: string | ((row: T, index: number, button: IGridActionButton<T>) => string)
  code?: string
  show?: boolean | ((row: T, index: number, button: IGridActionButton<T>) => boolean)
  props?: Record<string, any> | ((row: T, index: number, button: IGridActionButton<T>) => Record<string, any>)
  disabled?: boolean | ((row: T, index: number, button: IGridActionButton<T>) => boolean)
  confirm?: IGridActionButtonConfirm<T>
  onClick?: (params: IGridActionButtonContext<T>) => void | Promise<void>
  onConfirm?: (params: IGridActionButtonContext<T>) => void | Promise<void>
  onCancel?: (params: IGridActionButtonContext<T>) => void
}

export interface IGridActionConfig<T = any> {
  label?: string
  width?: number
  fixed?: 'left' | 'right' | ''
  showNumber?: number
  align?: 'left' | 'center' | 'right'
  buttons?: IGridActionButton<T>[]
}

export interface IGridFormConfig {
  items: VxeFormItemProps[]
  rules?: FormRules | Record<string, any> | VxeFormPropTypes.Rules
  titleWidth?: string | number
  titleAlign?: 'left' | 'center' | 'right'
  span?: string | number
}

export interface IFormDrawerProps {
  title?: string
  size?: string
  width?: string
  confirmLoading?: boolean
  hasFooter?: boolean
  cancelText?: string
  confirmText?: string
  destroyOnClose?: boolean
  closeOnClickModal?: boolean
  closeOnPressEscape?: boolean
  appendToBody?: boolean
  form?: IGridFormConfig
  [key: string]: any
}

export interface IFormDialogProps {
  title?: string
  width?: string
  top?: string
  confirmLoading?: boolean
  hasFooter?: boolean
  cancelText?: string
  confirmText?: string
  destroyOnClose?: boolean
  closeOnClickModal?: boolean
  closeOnPressEscape?: boolean
  appendToBody?: boolean
  [key: string]: any
}
