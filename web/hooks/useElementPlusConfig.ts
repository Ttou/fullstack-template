import type { ConfigProviderProps } from 'element-plus'
import zhCN from 'element-plus/es/locale/lang/zh-cn'
import { computed } from 'vue'

/**
 * Element Plus 全局配置
 *
 * 统一设置为中文语言包与默认组件尺寸。
 * 返回 computed，便于后续接入可切换的语言设置而不改调用方。
 */
export function useElementPlusConfig() {
  const config = computed<Partial<ConfigProviderProps>>(() => ({
    locale: zhCN,
    size: 'default',
  }))

  return config
}
