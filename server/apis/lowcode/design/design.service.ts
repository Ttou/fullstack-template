import type { FilterQuery } from '@mikro-orm/mysql'
import type { CreateLowcodeDesignReqDto, FindLowcodeDesignPageReqDto, RemoveReqDto, UpdateLowcodeDesignReqDto } from '~shared/dtos'
import type { ILowcodeFormSchema, ILowcodeListSchema } from '~shared/types'
import { wrap } from '@mikro-orm/core'
import { EntityManager } from '@mikro-orm/mysql'
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import { SysLowcodeDesignEntity, SysLowcodeRecordEntity } from '~db/entities'
import { ContextService } from '~server/modules/context'
import { YesOrNoEnum } from '~shared/enums'
import { createEmptyLowcodePageApiConfig } from '~shared/utils'
import { validateLowcodeSchemas } from './design.validator'

/**
 * 低代码页面设计服务：维护表单 / 列表配置，保存时版本 +1。
 *
 * 表单与列表配置原样存库，非法字段与结构由 `validateLowcodeSchemas` 兜底。
 */
@Injectable()
export class LowcodeDesignService {
  constructor(
    private readonly em: EntityManager,
    private readonly contextService: ContextService,
  ) {}

  async findPage(dto: FindLowcodeDesignPageReqDto) {
    const { page, pageSize, ...rest } = dto
    const where: FilterQuery<SysLowcodeDesignEntity> = {
      isDelete: YesOrNoEnum.NO,
      ...(rest.designName
        ? {
            designName: {
              $like: `%${rest.designName}%`,
            },
          }
        : {}),
      ...(rest.designKey
        ? {
            designKey: {
              $like: `%${rest.designKey}%`,
            },
          }
        : {}),
      ...(rest.isAvailable
        ? {
            isAvailable: rest.isAvailable,
          }
        : {}),
    }

    const [data, total] = await this.em.fork().findAndCount(SysLowcodeDesignEntity, where, {
      limit: pageSize,
      offset: (page - 1) * pageSize,
      orderBy: {
        createdAt: 'desc',
      },
    })

    return {
      page,
      pageSize,
      total,
      data: data.map(design => ({
        id: design.id,
        designKey: design.designKey,
        designName: design.designName,
        version: design.version,
        isAvailable: design.isAvailable,
        remark: design.remark ?? null,
        createdAt: design.createdAt,
        updatedAt: design.updatedAt,
      })),
    }
  }

  async findDetail(id: string) {
    const design = await this.em.fork().findOne(SysLowcodeDesignEntity, {
      id,
      isDelete: YesOrNoEnum.NO,
    })

    if (!design) {
      throw new NotFoundException('低代码页面设计不存在')
    }

    return wrap(design).toObject()
  }

  /** 运行态按页面标识加载：只返回启用中的页面 */
  async findDetailByKey(designKey: string) {
    const design = await this.em.fork().findOne(SysLowcodeDesignEntity, {
      designKey,
      isDelete: YesOrNoEnum.NO,
    })

    if (!design) {
      throw new NotFoundException('低代码页面不存在')
    }

    if (design.isAvailable !== YesOrNoEnum.YES) {
      throw new BadRequestException('低代码页面已停用')
    }

    return wrap(design).toObject()
  }

  async create(dto: CreateLowcodeDesignReqDto) {
    const apiConfig = dto.apiConfig ?? createEmptyLowcodePageApiConfig()
    const dialogConfig = dto.dialogConfig ?? null
    validateLowcodeSchemas(dto.formSchema, dto.listSchema, apiConfig, dialogConfig)

    const duplicate = await this.em.findOne(SysLowcodeDesignEntity, {
      designKey: dto.designKey,
    })

    if (duplicate) {
      throw new BadRequestException('页面标识已存在')
    }

    const design = this.em.create(SysLowcodeDesignEntity, {
      designKey: dto.designKey,
      designName: dto.designName,
      formSchema: dto.formSchema,
      listSchema: dto.listSchema,
      apiConfig,
      dialogConfig,
      remark: dto.remark ?? null,
      isAvailable: dto.isAvailable === false
        ? YesOrNoEnum.NO
        : YesOrNoEnum.YES,
    })
    this.contextService.bindCurrentUserToEntity(design, 'create')

    await this.em.persist(design).flush()

    return { id: design.id }
  }

  async update(dto: UpdateLowcodeDesignReqDto) {
    const design = await this.em.findOne(SysLowcodeDesignEntity, {
      id: dto.id,
      isDelete: YesOrNoEnum.NO,
    })

    if (!design) {
      throw new NotFoundException('低代码页面设计不存在')
    }

    const apiConfig = dto.apiConfig ?? design.apiConfig ?? createEmptyLowcodePageApiConfig()
    const dialogConfig = dto.dialogConfig ?? design.dialogConfig ?? null
    validateLowcodeSchemas(dto.formSchema, dto.listSchema, apiConfig, dialogConfig)

    const duplicate = await this.em.findOne(SysLowcodeDesignEntity, {
      designKey: dto.designKey,
      id: { $ne: dto.id },
    })

    if (duplicate) {
      throw new BadRequestException('页面标识已存在')
    }

    wrap(design).assign({
      designKey: dto.designKey,
      designName: dto.designName,
      formSchema: dto.formSchema as ILowcodeFormSchema,
      listSchema: dto.listSchema as ILowcodeListSchema,
      apiConfig,
      dialogConfig,
      remark: dto.remark ?? null,
      version: design.version + 1,
      isAvailable: dto.isAvailable === false
        ? YesOrNoEnum.NO
        : YesOrNoEnum.YES,
    })
    this.contextService.bindCurrentUserToEntity(design, 'update')

    await this.em.flush()

    return { id: design.id }
  }

  async toggleAvailable(id: string) {
    const design = await this.em.findOne(SysLowcodeDesignEntity, {
      id,
      isDelete: YesOrNoEnum.NO,
    })

    if (!design) {
      throw new NotFoundException('低代码页面设计不存在')
    }

    design.isAvailable = design.isAvailable === YesOrNoEnum.YES
      ? YesOrNoEnum.NO
      : YesOrNoEnum.YES
    this.contextService.bindCurrentUserToEntity(design, 'update')

    await this.em.flush()

    return { id: design.id, isAvailable: design.isAvailable }
  }

  /** 软删除页面设计，同时软删除其下业务数据，避免产生孤立记录 */
  async remove(dto: RemoveReqDto) {
    const designs = await this.em.find(SysLowcodeDesignEntity, {
      id: { $in: dto.ids },
      isDelete: YesOrNoEnum.NO,
    })

    if (designs.length === 0) {
      return
    }

    const designIds = designs.map(design => design.id)

    await this.em.transactional(async (em) => {
      for (const design of designs) {
        design.isDelete = YesOrNoEnum.YES
        this.contextService.bindCurrentUserToEntity(design, 'update')
      }

      await em.nativeUpdate(SysLowcodeRecordEntity, {
        designId: { $in: designIds },
        isDelete: YesOrNoEnum.NO,
      }, {
        isDelete: YesOrNoEnum.YES,
      })
      await em.flush()
    })
  }
}
