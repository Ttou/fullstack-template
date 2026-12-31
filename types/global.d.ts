/**
 * 全局类型声明：通用可空类型、Vue 单文件组件模块声明。
 */
declare type INullable<T> = T | null

declare module '*.vue' {
  import type { DefineComponent } from 'vue'

  const component: DefineComponent<Record<string, unknown>, Record<string, unknown>, unknown>
  export default component
}
