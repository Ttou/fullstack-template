import type { INestApplication } from '@nestjs/common'
import type { NestContainer } from '@nestjs/core'
import type { OpenAPIObject } from '@nestjs/swagger'
import { MODULE_METADATA } from '@nestjs/common/constants'
import { NestFactory, RouterModule } from '@nestjs/core'
// ROUTES 只在该文件中导出，用于取回 RouterModule.register 的注册信息
import { ROUTES } from '@nestjs/core/router/router-module.js'
import { ApisModule } from '../../server/apis/index.ts'
import { AppModule } from '../../server/app.module.ts'
import { API_GLOBAL_PREFIX } from '../../server/constants/index.ts'
import { createOpenApiDocument } from './index.ts'

/**
 * 生成 OpenAPI 文档对象，供 `scripts/gen-openapi` 写入 JSON 给 alova 消费。
 *
 * 用 `preview` 模式装配：只建模块图、不实例化 provider，因此不读 Nacos、不连 MySQL/Redis，
 * 也不需要队列等运行时依赖。文档内容全部来自装饰器元数据。
 * 仍以 AppModule 作为根：业务模块注入的 ConfigService、BullQueue_* 等 token 由它的全局模块提供，
 * preview 模式下这些 provider 只做注册、不会真正创建实例。
 * 由 Vite 的 SSR 沙箱加载，装饰器元数据与路径别名和 `pnpm dev` 同一条编译链路。
 */
export async function generateOpenApiDocument(): Promise<OpenAPIObject> {
  const ctx = await NestFactory.createApplicationContext(AppModule, {
    logger: false,
    preview: true,
    // 初始化失败时抛出真实错误；默认会 process.abort()，看不到失败原因
    abortOnError: false,
  })

  try {
    // Swagger 扫描器只读取模块树、ApplicationConfig 与 HTTP 适配器类型，
    // 这里补一个与应用外壳等价的对象，省去创建 HTTP 服务
    const container = (ctx as unknown as { container: NestContainer }).container
    const config = container.applicationConfig
    // 全局前缀必须补上，否则生成的路径会缺少 /api 段
    config?.setGlobalPrefix(API_GLOBAL_PREFIX)

    applyRouterModulePaths(container)

    // preview 不实例化控制器；Swagger 只读原型上的路由与装饰器元数据，
    // 缺实例时补一个不含依赖的空壳即可
    for (const moduleRef of container.getModules().values()) {
      for (const wrapper of moduleRef.controllers.values()) {
        if (!wrapper.instance && wrapper.metatype) {
          wrapper.instance = Object.create(wrapper.metatype.prototype)
        }
      }
    }

    const app = {
      container,
      config,
      getHttpAdapter: () => ({
        getType: () => 'express',
      }),
    } as unknown as INestApplication

    return createOpenApiDocument(app)
  }
  finally {
    await ctx.close()
  }
}

/**
 * 补回层级路由前缀。
 *
 * `RouterModule.register()` 的路径前缀是在 RouterModule 实例化时写入模块元数据的，
 * preview 模式跳过实例化，生成的接口就会丢掉 `system/user` 这类层级；这里按 ApisModule
 * 里的注册信息手动跑一遍，成本只是一次元数据写入。
 */
function applyRouterModulePaths(container: NestContainer) {
  const modulesContainer = container.getModules()
  const imports: unknown[] = Reflect.getMetadata(MODULE_METADATA.IMPORTS, ApisModule) ?? []

  for (const entry of imports as Array<{
    module?: unknown
    providers?: Array<{ provide: unknown, useValue?: unknown }>
  }>) {
    if (entry.module !== RouterModule) {
      continue
    }
    const routes = entry.providers?.find(provider => provider.provide === ROUTES)?.useValue
    if (routes) {
      // 构造函数内部只写模块路径元数据，实例本身不需要保留
      Reflect.construct(RouterModule, [modulesContainer, routes])
    }
  }
}
