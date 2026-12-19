/* eslint-disable perfectionist/sort-imports */
// 共享 DTO 使用旧版装饰器，需先加载 Reflect metadata
import 'reflect-metadata'
// 性能补丁：包裹校验/转换的元数据仓库
import { patchClassTransformer } from '~shared/patches/class-transformer'
import { patchClassValidator } from '~shared/patches/class-validator'
import 'element-plus/dist/index.css'
import 'element-plus/theme-chalk/dark/css-vars.css'
import 'vxe-pc-ui/lib/style.css'
import 'vxe-table/lib/style.css'
import '@vxe-ui/plugin-render-element/dist/style.css'
import 'vxe-design/es/vxe-form-view/style.css'
import './assets/styles/main.css'
import './assets/styles/lowcode-form.css'
import './assets/styles/vxe-table.css'
import './assets/styles/reset.css'
import './assets/styles/transition.css'
import './assets/styles/view-transition.css'
import './apis'

import ElementPlus from 'element-plus'
import VxeUIBase from 'vxe-pc-ui'
import { VxeUI } from 'vxe-pc-ui/es/ui'
import VxeUITable from 'vxe-table'
import VxeUIPluginRenderElement from '@vxe-ui/plugin-render-element'
import { createApp } from 'vue'

import App from './App.vue'
import { setupDirectives } from './directives'
import { useIcons } from './hooks/useIcons'
import { router } from './router'
import { store } from './store'
import { setupTelemetry } from './telemetry'
import { registerLowcodeRuntimeWidgets } from './views/biz/lowcode/form-widgets/runtime'

// 等待补丁就绪后再挂载，确保首个表单校验已命中缓存
patchClassValidator()
// eslint-disable-next-line antfu/no-top-level-await
await patchClassTransformer()

setupTelemetry()

const app = createApp(App)

app.use(ElementPlus)
VxeUI.use(VxeUIPluginRenderElement)
// vxe 弹层默认层级低于 Element Plus 抽屉 / 弹窗，统一抬高避免被遮挡
VxeUI.setConfig({ zIndex: 3000 })
app.use(VxeUIBase)
app.use(VxeUITable)
// 低代码表单控件：只注册运行时轻量渲染器，设计器配置面板在打开设计器时按需加载
registerLowcodeRuntimeWidgets()

app.use(store)
app.use(router)

setupDirectives(app)

useIcons()

app.mount('#app')
