import type { CreateLowcodeRecordReqDto, FindLowcodeRecordPageReqDto, RemoveReqDto, UpdateLowcodeRecordReqDto } from '~shared/dtos'
import { EntityManager } from '@mikro-orm/mysql'
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import { SysLowcodeDesignEntity, SysLowcodeRecordEntity } from '~db/entities'
import { ContextService } from '~server/modules/context'
import { YesOrNoEnum } from '~shared/enums'
import { pickLowcodeFormData, validateLowcodeFormData } from '~shared/utils'

/** 列表查询条件：忽略空值；字符串按包含匹配，布尔 / 数字按精确匹配 */
function filterRecords(records: SysLowcodeRecordEntity[], filters?: Record<string, unknown>) {
  const entries = Object.entries(filters ?? {})
    .filter(([, value]) => value !== undefined && value !== null && value !== '')

  if (entries.length === 0) {
    return records
  }

  return records.filter((record) => {
    const data = record.data as Record<string, unknown>

    return entries.every(([field, filterValue]) => {
      const actual = data[field]

      if (typeof filterValue === 'boolean') {
        return Boolean(actual) === filterValue
      }

      if (typeof filterValue === 'number') {
        return Number(actual) === filterValue
      }

      if (Array.isArray(filterValue)) {
        return filterValue.some(item => String(actual ?? '').toLowerCase().includes(String(item).toLowerCase()))
      }

      return String(actual ?? '').toLowerCase().includes(String(filterValue).toLowerCase())
    })
  })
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
    const sanitized = pickLowcodeFormData(design.formSchema, data)
    const errors = validateLowcodeFormData(design.formSchema, sanitized)

    if (errors.length > 0) {
      throw new BadRequestException(errors.join('；'))
    }

    return sanitized
  }

  async findPage(dto: FindLowcodeRecordPageReqDto) {
    const em = this.em.fork()
    await this.findDesign(em, dto.designId)

    const records = await em.find(SysLowcodeRecordEntity, {
      designId: dto.designId,
      isDelete: YesOrNoEnum.NO,
    }, {
      orderBy: {
        createdAt: 'desc',
      },
    })
    const filtered = filterRecords(records, dto.filters)
    const start = (dto.page - 1) * dto.pageSize

    return {
      page: dto.page,
      pageSize: dto.pageSize,
      total: filtered.length,
      data: filtered.slice(start, start + dto.pageSize).map(record => ({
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
