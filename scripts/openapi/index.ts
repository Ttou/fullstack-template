import type { INestApplication } from '@nestjs/common'
import type { OpenAPIObject } from '@nestjs/swagger'
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'

/** 生成文档的输出位置（仓库根），alova 直接读取该文件生成前端客户端 */
export const OPENAPI_OUTPUT_PATH = 'swagger.json'

/**
 * 接口文档元信息。
 *
 * 只被 `pnpm gen:openapi` 使用：文档不由应用运行时对外提供，
 * 标题、描述、鉴权方案等改动只需修改这一处。
 */
export function createOpenApiConfig() {
  return new DocumentBuilder()
    .setTitle('Fullstack Template')
    .setDescription('Fullstack Template 接口文档')
    .setVersion('1.0')
    .addBearerAuth()
    .build()
}

/** 扫描已注册的控制器，生成 OpenAPI 文档对象 */
export function createOpenApiDocument(app: INestApplication): OpenAPIObject {
  return SwaggerModule.createDocument(app, createOpenApiConfig())
}
