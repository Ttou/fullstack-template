import type { QueryBuilder } from '@mikro-orm/mysql'
import type { CreateLowcodeRecordReqDto, FindLowcodeRecordPageReqDto, RemoveReqDto, UpdateLowcodeRecordReqDto } from '~shared/dtos'
import type { ILowcodeFormSchema, ILowcodeFormWidget } from '~shared/types'
import { Buffer } from 'node:buffer'
import { EntityManager } from '@mikro-orm/mysql'
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import { SysLowcodeDesignEntity, SysLowcodeRecordEntity } from '~db/entities'
import { ContextService } from '~server/modules/context'
import { YesOrNoEnum } from '~shared/enums'
import {
  flattenLowcodeWidgets,
  getLowcodeFormSchemaErrors,
  LOWCODE_ALLOWED_WIDGET_NAMES,
  LOWCODE_WIDGET_NAMES,
  normalizeFormWidgetName,
  normalizeLowcodeFormData,
  pickLowcodeFormData,
  validateLowcodeFormData,
} from '~shared/utils'

/** 单条业务数据最大序列化体积：防止超大 JSON 写入数据库 */
const MAX_RECORD_BYTES = 200_000
const NUMERIC_WIDGET_NAMES = new Set<string>([
  LOWCODE_WIDGET_NAMES.NUMBER,
  LOWCODE_WIDGET_NAMES.AMOUNT,
  LOWCODE_WIDGET_NAMES.RATE,
  LOWCODE_WIDGET_NAMES.SLIDER,
])

interface ISqlFilter {
  sql: string
  params: unknown[]
}

function buildJsonPath(field: string): string {
  const escaped = field.replace(/\\/g, '\\\\').replace(/"/g, '\\"')

  return `$."${escaped}"`
}

/** 按控件类型生成字段查询条件：数字 / 布尔精确匹配，其余按文本包含匹配 */
function buildFieldFilter(field: string, widget: ILowcodeFormWidget, rawValue: unknown): ISqlFilter | null {
  const items = (Array.isArray(rawValue)
    ? rawValue
    : [rawValue])
    .filter(value => value !== undefined && value !== null && value !== '')

  if (items.length === 0) {
    return null
  }

  const path = buildJsonPath(field)
  const type = normalizeFormWidgetName(widget.name) || LOWCODE_WIDGET_NAMES.INPUT
  const numeric = NUMERIC_WIDGET_NAMES.has(type) || items.every(value => typeof value === 'number')
  const booleanType = type === LOWCODE_WIDGET_NAMES.SWITCH || items.every(value => typeof value === 'boolean')

  const parts: ISqlFilter[] = items.map((item) => {
    if (booleanType) {
      const boolValue = typeof item === 'boolean'
        ? item
        : item === 'true' || item === '1' || item === 1

      return {
        sql: `JSON_UNQUOTE(JSON_EXTRACT(r.data, ?)) = ?`,
        params: [
          path,
          String(boolValue),
        ],
      }
    }

    if (numeric) {
      const numValue = typeof item === 'number'
        ? item
        : Number(item)

      if (!Number.isFinite(numValue)) {
        return {
          sql: '1 = 0',
          params: [],
        }
      }

      return {
        sql: `CAST(JSON_UNQUOTE(JSON_EXTRACT(r.data, ?)) AS DECIMAL(30,10)) = CAST(? AS DECIMAL(30,10))`,
        params: [path, numValue],
      }
    }

    return {
      sql: `LOCATE(LOWER(?), LOWER(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(r.data, ?)), ''))) > 0`,
      params: [
        String(item),
        path,
      ],
    }
  })

  if (parts.length === 1) {
    return parts[0]!
  }

  return {
    sql: `(${parts.map(part => part.sql).join(' OR ')})`,
    params: parts.flatMap(part => part.params),
  }
}

/** 在数据库层追加过滤条件，字段只允许引用当前表单配置中的字段 */
function appendRecordFilters(
  qb: QueryBuilder<SysLowcodeRecordEntity>,
  schema: ILowcodeFormSchema,
  filters?: Record<string, unknown>,
) {
  const widgetMap = new Map(flattenLowcodeWidgets(schema).map(widget => [widget.field, widget]))

  for (const [field, value] of Object.entries(filters ?? {})) {
    const widget = widgetMap.get(field)

    if (!widget) {
      continue
    }

    const filter = buildFieldFilter(field, widget, value)

    if (filter) {
      qb.andWhere(filter.sql, filter.params)
    }
  }
}

/**
 * 低代码业务数据服务：按所属页面设计的表单配置校验并落库。
 *
 * 列表展示列与查询字段来自设计的 listSchema，这里只负责通用的 JSON 数据存取。
 */
@Injectable()
export class LowcodeRecordService {
  constructor(
    private readonly em: EntityManager,
    private readonly contextService: ContextService,
  ) {}

  private async findDesign(em: EntityManager, designId: string) {
    const design = await em.findOne(SysLowcodeDesignEntity, {
      id: designId,
      isDelete: YesOrNoEnum.NO,
    })

    if (!design) {
      throw new NotFoundException('低代码页面设计不存在')
    }

    return design
  }

  private prepareData(design: SysLowcodeDesignEntity, data: Record<string, unknown>) {
    const schemaErrors = getLowcodeFormSchemaErrors(design.formSchema, {
      allowedWidgetNames: LOWCODE_ALLOWED_WIDGET_NAMES,
    })

    if (schemaErrors.length > 0) {
      throw new BadRequestException(`页面表单配置有误：${schemaErrors.join('；')}`)
    }

    const picked = pickLowcodeFormData(design.formSchema, data)
    const errors = validateLowcodeFormData(design.formSchema, picked)

    if (errors.length > 0) {
      throw new BadRequestException(errors.join('；'))
    }

    const sanitized = normalizeLowcodeFormData(design.formSchema, picked)

    if (Buffer.byteLength(JSON.stringify(sanitized), 'utf8') > MAX_RECORD_BYTES) {
      throw new BadRequestException('单条业务数据过大，请精简后重试')
    }

    return sanitized
  }

  async findPage(dto: FindLowcodeRecordPageReqDto) {
    const em = this.em.fork()
    const design = await this.findDesign(em, dto.designId)
    const qb = em.createQueryBuilder(SysLowcodeRecordEntity, 'r')
      .select('*')
      .where({
        designId: dto.designId,
        isDelete: YesOrNoEnum.NO,
      })

    appendRecordFilters(qb, design.formSchema, dto.filters)

    const total = await qb.clone().getCount()
    const records = await qb
      .orderBy({
        createdAt: 'desc',
        id: 'desc',
      })
      .limit(dto.pageSize)
      .offset((dto.page - 1) * dto.pageSize)
      .getResultList()

    return {
      page: dto.page,
      pageSize: dto.pageSize,
      total,
      data: records.map(record => ({
        id: record.id,
        designId: record.designId,
        data: record.data,
        createdAt: record.createdAt,
        updatedAt: record.updatedAt,
      })),
    }
  }

  async create(dto: CreateLowcodeRecordReqDto) {
    const design = await this.findDesign(this.em, dto.designId)
    const data = this.prepareData(design, dto.data)

    const record = this.em.create(SysLowcodeRecordEntity, {
      designId: design.id,
      data,
    })
    this.contextService.bindCurrentUserToEntity(record, 'create')

    await this.em.persist(record).flush()

    return { id: record.id }
  }

  async update(dto: UpdateLowcodeRecordReqDto) {
    const record = await this.em.findOne(SysLowcodeRecordEntity, {
      id: dto.id,
      isDelete: YesOrNoEnum.NO,
    })

    if (!record) {
      throw new NotFoundException('业务数据不存在')
    }

    const design = await this.findDesign(this.em, record.designId)
    record.data = this.prepareData(design, dto.data)
    this.contextService.bindCurrentUserToEntity(record, 'update')

    await this.em.flush()

    return { id: record.id }
  }

  async remove(dto: RemoveReqDto) {
    const records = await this.em.find(SysLowcodeRecordEntity, {
      id: { $in: dto.ids },
      isDelete: YesOrNoEnum.NO,
    })

    if (records.length === 0) {
      return
    }

    for (const record of records) {
      record.isDelete = YesOrNoEnum.YES
      this.contextService.bindCurrentUserToEntity(record, 'update')
    }

    await this.em.persist(records).flush()
  }
}
