import type { INestApplication } from '@nestjs/common'
import type { OpenAPIObject, SwaggerDocumentOptions } from '@nestjs/swagger'
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'
import { z } from 'zod'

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

/**
 * zod schema 转 OpenAPI 的适配器
 *
 * zod 的 Date 无法直接生成 JSON Schema，按实体的日期语义映射为 date-time 字符串。
 */
const zodStandardSchemaConverter: NonNullable<SwaggerDocumentOptions['standardSchemaConverter']> = (schema, { schemaType }) => {
  if (!schema || typeof schema !== 'object' || !('_zod' in schema)) {
    return undefined
  }

  const converted = z.toJSONSchema(schema as z.ZodType, {
    io: schemaType,
    target: 'openapi-3.0',
    unrepresentable: ({ zodSchema }) => (zodSchema as { _zod?: { def?: { type?: string } } })._zod?.def?.type === 'date'
      ? { type: 'string', format: 'date-time' }
      : 'any',
  }) as Record<string, unknown>

  const { $defs, definitions, $schema: _schema, ...rest } = converted
  const components: Record<string, any> = {}

  for (const source of [definitions, $defs]) {
    if (source && typeof source === 'object') {
      Object.assign(components, source)
    }
  }

  return { schema: rest, components }
}

/** 扫描已注册的控制器，生成 OpenAPI 文档对象 */
export function createOpenApiDocument(app: INestApplication): OpenAPIObject {
  return SwaggerModule.createDocument(app, createOpenApiConfig(), {
    standardSchemaConverter: zodStandardSchemaConverter,
  })
}
