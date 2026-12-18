import type { ILowcodeFormSchema, ILowcodeListSchema } from '~shared/types'
import { Buffer } from 'node:buffer'
import { BadRequestException } from '@nestjs/common'
import { APPROVAL_WIDGET_NAMES, flattenLowcodeWidgets, LOWCODE_WIDGET_NAMES } from '~shared/utils'

/** 单份配置最大序列化体积：避免超大设计器 JSON 写入数据库 */
const MAX_SCHEMA_BYTES = 200_000

const SUPPORTED_WIDGET_NAMES = new Set<string>([
  ...Object.values(LOWCODE_WIDGET_NAMES),
  ...Object.values(APPROVAL_WIDGET_NAMES),
  'row',
  'text',
])

function assertSchemaSize(name: string, schema: unknown) {
  const size = Buffer.byteLength(JSON.stringify(schema ?? {}), 'utf8')

  if (size > MAX_SCHEMA_BYTES) {
    throw new BadRequestException(`${name}序列化体积不能超过 ${MAX_SCHEMA_BYTES} 字节`)
  }
}

function validateFormSchema(schema: ILowcodeFormSchema) {
  const fields = flattenLowcodeWidgets(schema)
  const seen = new Set<string>()

  for (const widget of fields) {
    if (!SUPPORTED_WIDGET_NAMES.has(widget.name)) {
      throw new BadRequestException(`不支持的表单控件类型：${widget.name}`)
    }

    if (seen.has(widget.field)) {
      throw new BadRequestException(`表单字段「${widget.field}」重复`)
    }

    seen.add(widget.field)
  }
}

function validateListSchema(schema: ILowcodeListSchema) {
  if (!schema || !Array.isArray(schema.listColumns) || !Array.isArray(schema.searchItems) || !schema.formConfig) {
    throw new BadRequestException('列表配置结构不正确')
  }

  for (const column of schema.listColumns) {
    if (!column || typeof column.field !== 'string' || !column.field) {
      throw new BadRequestException('列表列配置缺少字段名')
    }
  }

  for (const item of schema.searchItems) {
    if (!item || typeof item.field !== 'string' || !item.field) {
      throw new BadRequestException('列表查询配置缺少字段名')
    }
  }
}

/** 保存前校验表单配置：结构、体积、控件类型与字段唯一性 */
export function validateLowcodeFormSchema(formSchema: ILowcodeFormSchema) {
  assertSchemaSize('表单配置', formSchema)
  validateFormSchema(formSchema)
}

/** 保存前校验表单 / 列表配置：结构、体积、控件类型与字段唯一性 */
export function validateLowcodeSchemas(formSchema: ILowcodeFormSchema, listSchema: ILowcodeListSchema) {
  assertSchemaSize('表单配置', formSchema)
  assertSchemaSize('列表配置', listSchema)
  validateFormSchema(formSchema)
  validateListSchema(listSchema)
}
