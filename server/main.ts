/**
 * 应用入口：创建 Nest 实例、挂载日志并启动。
 *
 * 同时导出 vite-plugin-node 约定的 `viteNodeApp`：开发期由 Vite 中间件在首个请求时初始化，
 * 生产产物则在模块加载后直接启动并监听端口。
 */
import type { NestNodeApplication } from '@nestjs/platform-node'
import { env } from 'node:process'
import { NestFactory } from '@nestjs/core'
import { NodeAdapter } from '@nestjs/platform-node'
import { NativeLogger } from 'nestjs-pino'
// 性能补丁：包裹校验/转换的元数据仓库
import { patchClassTransformer } from '~shared/patches/class-transformer'
import { patchClassValidator } from '~shared/patches/class-validator'
import { AppModule } from './app.module'
import { API_GLOBAL_PREFIX, APP_ENV, AppEnvEnum } from './constants'
import { startTelemetry } from './telemetry/telemetry'

/**
 * 初始化应用：装配适配器与日志，按环境决定是否监听端口
 */
export async function bootstrap(): Promise<NestNodeApplication> {
  // 遥测 SDK 必须先于 Nest 实例注册全局 provider
  startTelemetry()

  // 性能补丁必须在创建 Nest 实例前装好
  patchClassValidator()
  await patchClassTransformer()

  const adapter = new NodeAdapter()
  const app = await NestFactory.create<NestNodeApplication>(
    AppModule,
    adapter,
    {
      abortOnError: false,
      bufferLogs: true,
    },
  )

  // 关闭钩子会触发各模块的 onModuleDestroy（含 Nacos、Redis 客户端释放）
  app.enableShutdownHooks()

  // 接口统一挂在 /api 下：Nest 只接管该前缀，其余请求在开发期回落到 Vite
  app.setGlobalPrefix(API_GLOBAL_PREFIX)

  // #region 日志配置
  const logger = app.get(NativeLogger)
  app.useLogger(logger)
  app.flushLogs()
  // #endregion

  await app.init()

  // 生产产物由自身监听端口；开发期请求由 Vite 中间件转交给 Nest
  if (APP_ENV === AppEnvEnum.PROD) {
    await app.listen(Number(env.PORT ?? 3000))
  }

  return app
}

let appPromise: Promise<NestNodeApplication> | undefined

/**
 * vite-plugin-node 约定的导出：按需创建 Nest 应用。
 * 开发期由 Vite 中间件在首个请求时调用，生产产物由模块底部直接启动。
 */
export const viteNodeApp = () => (appPromise ??= bootstrap())

// 生产产物作为独立服务启动；开发期由 Vite 中间件按需调用
if (APP_ENV === AppEnvEnum.PROD) {
  await viteNodeApp()
}
