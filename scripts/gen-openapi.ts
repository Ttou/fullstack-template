import { mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { env } from 'node:process'
import { createServer } from 'vite'
import { resolve } from './util.ts'

/**
 * 生成 OpenAPI JSON 供 alova 使用：`pnpm gen:openapi`（`pnpm gen:apis` 会先执行本脚本）。
 *
 * 服务端模块通过 Vite 的 SSR 沙箱加载，装饰器元数据与路径别名和 `pnpm dev` 完全一致；
 * 文档只在 `preview` 模式下建图，不读 Nacos、不连 MySQL/Redis，基础服务未启动也能生成。
 */
async function run() {
  // 与 `pnpm dev` 使用同一个环境标识，保证文档内容不随环境漂移
  env.APP_ENV ??= 'dev'

  const server = await createServer({
    root: resolve('.'),
    // 只作为模块加载器使用，不监听端口
    server: { middlewareMode: true },
    appType: 'custom',
  })

  try {
    const { generateOpenApiDocument } = await server.ssrLoadModule('/scripts/openapi/generate.ts') as typeof import('./openapi/generate.ts')
    const { OPENAPI_OUTPUT_PATH } = await server.ssrLoadModule('/scripts/openapi/index.ts') as typeof import('./openapi/index.ts')

    const document = await generateOpenApiDocument()
    const outputPath = resolve(OPENAPI_OUTPUT_PATH)
    await mkdir(dirname(outputPath), { recursive: true })
    await writeFile(outputPath, `${JSON.stringify(document, null, 2)}\n`, 'utf8')

    console.log(`已生成 ${OPENAPI_OUTPUT_PATH}，共 ${Object.keys(document.paths).length} 个接口`)
  }
  finally {
    await server.close()
  }
}

run()
