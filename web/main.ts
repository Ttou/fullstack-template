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
import { registerApprovalFormWidgets } from './views/biz/approval/form-widgets'
import { registerLowcodeFormWidgets } from './views/biz/lowcode/form-widgets'

// 等待补丁就绪后再挂载，确保首个表单校验已命中缓存
patchClassValidator()
// eslint-disable-next-line antfu/no-top-level-await
await patchClassTransformer()

setupTelemetry()

const app = createApp(App)

app.use(ElementPlus)
VxeUI.use(VxeUIPluginRenderElement)
app.use(VxeUIBase)
app.use(VxeUITable)
// 审批表单控件：设计器与发起页统一用 plugin-render-element 渲染 Element Plus 控件
registerApprovalFormWidgets()
// 低代码表单控件：低代码表单/页面与审批模板所选表单共用
registerLowcodeFormWidgets()

app.use(store)
app.use(router)

setupDirectives(app)

useIcons()

app.mount('#app')
