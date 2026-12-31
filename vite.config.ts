import type { INestApplication } from '@nestjs/common'
import type { PluginOption } from 'vite'
import type { RequestAdapter } from 'vite-plugin-node'
import { resolve } from 'node:path'
import vue from '@vitejs/plugin-vue'
import { defineConfig, loadEnv } from 'vite'
import { ViteEjsPlugin } from 'vite-plugin-ejs'
import { VitePluginNode } from 'vite-plugin-node'
import { restoreViteDev } from './build-plugins/index.ts'

/**
 * 开发期 Nest 适配器：所有请求先交给 Nest 路由器，
 * 未命中路由时 NodeAdapter 会调用 next()，页面与静态资源继续由 Vite 处理。
 */
function createNestAdapter(): RequestAdapter {
  let previous: INestApplication | undefined

  return async ({ app, req, res, next }) => {
    try {
      const nestApp = await (app as () => Promise<INestApplication>)()
      if (previous && previous !== nestApp) {
        await previous.close().catch(() => {})
      }
      previous = nestApp
      await nestApp.init()
      // NodeAdapter 的请求入口：未命中路由时回调 next，交给后续中间件
      nestApp.getHttpAdapter().getInstance()(req, res, next)
    }
    catch (error) {
      // 服务端初始化失败不拖垮 Vite，只让接口返回 500，前端页面仍可调试
      res.statusCode = 500
      res.setHeader('content-type', 'application/json')
      res.end(JSON.stringify({ statusCode: 500, message: (error as Error).message }))
    }
  }
}

function createNodePlugins(): PluginOption[] {
  return [
    ...VitePluginNode({
      adapter: createNestAdapter(),
      appPath: './server/main.ts',
      exportName: 'viteNodeApp',
      tsCompiler: 'vite',
    }),
    restoreViteDev(),
  ]
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.')
  const dirname = import.meta.dirname
  const plugins: PluginOption[] = [
    vue(),
    ViteEjsPlugin({
      title: env.VITE_APP_TITLE,
    }),
  ]

  if (mode === 'development') {
    plugins.push(...createNodePlugins())
  }

  return {
    resolve: {
      alias: [
        {
          find: '~web/',
          replacement: `${resolve(dirname, 'web')}/`,
        },
        {
          find: '~shared/',
          replacement: `${resolve(dirname, 'shared')}/`,
        },
        // 以下别名只在开发期服务端模块加载时用到，前端禁止引用（见 eslint 配置）
        {
          find: '~db/',
          replacement: `${resolve(dirname, 'db')}/`,
        },
        {
          find: '~nestjs-modules/',
          replacement: `${resolve(dirname, 'nestjs-modules')}/`,
        },
        {
          find: '~server/',
          replacement: `${resolve(dirname, 'server')}/`,
        },
      ],
    },
    publicDir: false,
    plugins,
    server: {
      port: 3000,
    },
  }
})
