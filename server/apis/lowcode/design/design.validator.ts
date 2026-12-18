import type { ILowcodeFormSchema, ILowcodeListSchema } from '~shared/types'
import { Buffer } from 'node:buffer'
import { BadRequestException } from '@nestjs/common'
import { PermissionEnumValues } from '~shared/enums'
import {
  flattenLowcodeWidgets,
  getLowcodeFormSchemaErrors,
  LOWCODE_ALLOWED_WIDGET_NAMES,
  LOWCODE_LIST_ACTION_CODES,
  LOWCODE_LIST_TOOLBAR_ACTION_CODES,
  LOWCODE_LIST_TOOLBAR_BUTTON_TYPES,
  LOWCODE_WIDGET_NAMES,
} from '~shared/utils'

/** 单份配置最大序列化体积：避免超大设计器 JSON 写入数据库 */
const MAX_SCHEMA_BYTES = 200_000

const SUPPORTED_WIDGET_NAMES = new Set<string>(LOWCODE_ALLOWED_WIDGET_NAMES)
const SUPPORTED_CELL_RENDER_NAMES = new Set<string>(Object.values(LOWCODE_WIDGET_NAMES))
const SUPPORTED_ACTION_CODES = new Set<string>(Object.values(LOWCODE_LIST_ACTION_CODES))
const SUPPORTED_TOOLBAR_CODES = new Set<string>(Object.values(LOWCODE_LIST_TOOLBAR_ACTION_CODES))
const SUPPORTED_TOOLBAR_TYPES = new Set<string>(LOWCODE_LIST_TOOLBAR_BUTTON_TYPES)
const SUPPORTED_PERMISSION_CODES = new Set<string>(PermissionEnumValues)

function assertSchemaSize(name: string, schema: unknown) {
  const size = Buffer.byteLength(JSON.stringify(schema ?? {}), 'utf8')

  if (size > MAX_SCHEMA_BYTES) {
    throw new BadRequestException(`${name}序列化体积不能超过 ${MAX_SCHEMA_BYTES} 字节`)
  }
}

function validateFormSchema(schema: ILowcodeFormSchema) {
  const errors = getLowcodeFormSchemaErrors(schema, {
    allowedWidgetNames: SUPPORTED_WIDGET_NAMES,
  })

  if (errors.length > 0) {
    throw new BadRequestException(errors.join('；'))
  }
}

function validateListSchema(schema: ILowcodeListSchema, formSchema: ILowcodeFormSchema) {
  if (!schema || !Array.isArray(schema.listColumns) || !Array.isArray(schema.searchItems) || !schema.formConfig) {
    throw new BadRequestException('列表配置结构不正确')
  }

  const widgets = new Map(flattenLowcodeWidgets(formSchema).map(widget => [widget.field, widget]))

  for (const column of schema.listColumns) {
    if (!column || typeof column.field !== 'string' || !column.field) {
      throw new BadRequestException('列表列配置缺少字段名')
    }

    const widget = widgets.get(column.field)

    if (!widget) {
      throw new BadRequestException(`列表列字段「${column.field}」不在表单配置中`)
    }

    const cellRenderName = column.cellRender?.name

    if (typeof cellRenderName !== 'string' || !SUPPORTED_CELL_RENDER_NAMES.has(cellRenderName)) {
      throw new BadRequestException(`列表列「${column.field}」的渲染类型不受支持`)
    }

    if (cellRenderName !== widget.name) {
      throw new BadRequestException(`列表列「${column.field}」的渲染类型与表单控件不一致`)
    }
  }

  for (const item of schema.searchItems) {
    if (!item || typeof item.field !== 'string' || !item.field) {
      throw new BadRequestException('列表查询配置缺少字段名')
    }

    const widget = widgets.get(item.field)

    if (!widget) {
      throw new BadRequestException(`列表查询字段「${item.field}」不在表单配置中`)
    }

    const itemRenderName = item.itemRender?.name

    if (typeof itemRenderName !== 'string' || !SUPPORTED_CELL_RENDER_NAMES.has(itemRenderName)) {
      throw new BadRequestException(`列表查询「${item.field}」的渲染类型不受支持`)
    }

    if (itemRenderName !== widget.name) {
      throw new BadRequestException(`列表查询「${item.field}」的渲染类型与表单控件不一致`)
    }
  }

  const actionButtons = schema.formConfig.actionButtonList

  if (actionButtons !== undefined && !Array.isArray(actionButtons)) {
    throw new BadRequestException('列表操作按钮配置不正确')
  }

  for (const button of actionButtons ?? []) {
    if (!button || typeof button.code !== 'string' || !SUPPORTED_ACTION_CODES.has(button.code)) {
      throw new BadRequestException(`不支持的列表行操作：${button?.code ?? ''}`)
    }
  }

  const toolbarButtons = schema.toolbarButtons

  if (toolbarButtons !== undefined && !Array.isArray(toolbarButtons)) {
    throw new BadRequestException('列表工具栏配置不正确')
  }

  const toolbarCodes = new Set<string>()

  for (const button of toolbarButtons ?? []) {
    if (!button || typeof button.code !== 'string' || !SUPPORTED_TOOLBAR_CODES.has(button.code)) {
      throw new BadRequestException(`不支持的工具栏动作：${button?.code ?? ''}`)
    }

    if (toolbarCodes.has(button.code)) {
      throw new BadRequestException(`工具栏动作「${button.code}」重复`)
    }

    toolbarCodes.add(button.code)

    if (typeof button.name !== 'string' || !button.name.trim()) {
      throw new BadRequestException(`工具栏动作「${button.code}」缺少按钮名称`)
    }

    if (button.type && !SUPPORTED_TOOLBAR_TYPES.has(button.type)) {
      throw new BadRequestException(`工具栏动作「${button.code}」的按钮样式不受支持`)
    }

    if (button.permissionCode && !SUPPORTED_PERMISSION_CODES.has(button.permissionCode)) {
      throw new BadRequestException(`工具栏动作「${button.code}」的权限码不存在`)
    }

    if (button.confirmText !== undefined && typeof button.confirmText !== 'string') {
      throw new BadRequestException(`工具栏动作「${button.code}」的确认文案不正确`)
    }
  }
}

/** 保存前校验表单配置：结构、体积、控件类型、字段保留名与唯一性 */
export function validateLowcodeFormSchema(formSchema: ILowcodeFormSchema) {
  assertSchemaSize('表单配置', formSchema)
  validateFormSchema(formSchema)
}

/** 保存前校验表单 / 列表配置：结构、体积、控件类型、字段唯一性与列表字段来源 */
export function validateLowcodeSchemas(formSchema: ILowcodeFormSchema, listSchema: ILowcodeListSchema) {
  assertSchemaSize('表单配置', formSchema)
  assertSchemaSize('列表配置', listSchema)
  validateFormSchema(formSchema)
  validateListSchema(listSchema, formSchema)
}
