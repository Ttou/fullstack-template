import type { FilterQuery } from '@mikro-orm/mysql'
import type { CreateLowcodeFormReqDto, FindLowcodeFormPageReqDto, RemoveReqDto, UpdateLowcodeFormReqDto } from '~shared/dtos'
import { wrap } from '@mikro-orm/core'
import { EntityManager } from '@mikro-orm/mysql'
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import { SysApprovalTemplateEntity, SysLowcodeFormEntity } from '~db/entities'
import { ContextService } from '~server/modules/context'
import { YesOrNoEnum } from '~shared/enums'
import { createEmptyLowcodePageApiConfig } from '~shared/utils'
import { validateLowcodeFormSchema } from '../design/design.validator'

/**
 * 低代码表单服务：维护可复用表单设计，保存时版本 +1。
 *
 * 已被审批模板引用的表单不允许删除，避免审批模板失去来源。
 */
@Injectable()
export class LowcodeFormService {
  constructor(
    private readonly em: EntityManager,
    private readonly contextService: ContextService,
  ) {}

  async findPage(dto: FindLowcodeFormPageReqDto) {
    const { page, pageSize, ...rest } = dto
    const where: FilterQuery<SysLowcodeFormEntity> = {
      isDelete: YesOrNoEnum.NO,
      ...(rest.formName
        ? {
            formName: {
              $like: `%${rest.formName}%`,
            },
          }
        : {}),
      ...(rest.formKey
        ? {
            formKey: {
              $like: `%${rest.formKey}%`,
            },
          }
        : {}),
      ...(rest.isAvailable
        ? {
            isAvailable: rest.isAvailable,
          }
        : {}),
    }

    const [data, total] = await this.em.fork().findAndCount(SysLowcodeFormEntity, where, {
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
      data: data.map(form => ({
        id: form.id,
        formKey: form.formKey,
        formName: form.formName,
        version: form.version,
        isAvailable: form.isAvailable,
        remark: form.remark ?? null,
        createdAt: form.createdAt,
        updatedAt: form.updatedAt,
      })),
    }
  }

  /** 下拉候选：只返回启用中的表单 */
  async findList() {
    return await this.em.fork().find(SysLowcodeFormEntity, {
      isAvailable: YesOrNoEnum.YES,
      isDelete: YesOrNoEnum.NO,
    }, {
      orderBy: {
        createdAt: 'desc',
      },
    })
  }

  async findDetail(id: string) {
    const form = await this.em.fork().findOne(SysLowcodeFormEntity, {
      id,
      isDelete: YesOrNoEnum.NO,
    })

    if (!form) {
      throw new NotFoundException('低代码表单不存在')
    }

    return wrap(form).toObject()
  }

  async create(dto: CreateLowcodeFormReqDto) {
    const apiConfig = dto.apiConfig ?? createEmptyLowcodePageApiConfig()
    validateLowcodeFormSchema(dto.formSchema, apiConfig)

    const duplicate = await this.em.findOne(SysLowcodeFormEntity, {
      formKey: dto.formKey,
    })

    if (duplicate) {
      throw new BadRequestException('表单标识已存在')
    }

    const form = this.em.create(SysLowcodeFormEntity, {
      formKey: dto.formKey,
      formName: dto.formName,
      formSchema: dto.formSchema,
      apiConfig,
      remark: dto.remark ?? null,
      isAvailable: dto.isAvailable === false
        ? YesOrNoEnum.NO
        : YesOrNoEnum.YES,
    })
    this.contextService.bindCurrentUserToEntity(form, 'create')

    await this.em.persist(form).flush()

    return { id: form.id }
  }

  async update(dto: UpdateLowcodeFormReqDto) {
    const form = await this.em.findOne(SysLowcodeFormEntity, {
      id: dto.id,
      isDelete: YesOrNoEnum.NO,
    })

    if (!form) {
      throw new NotFoundException('低代码表单不存在')
    }

    const apiConfig = dto.apiConfig ?? form.apiConfig ?? createEmptyLowcodePageApiConfig()
    validateLowcodeFormSchema(dto.formSchema, apiConfig)

    const duplicate = await this.em.findOne(SysLowcodeFormEntity, {
      formKey: dto.formKey,
      id: { $ne: dto.id },
    })

    if (duplicate) {
      throw new BadRequestException('表单标识已存在')
    }

    wrap(form).assign({
      formKey: dto.formKey,
      formName: dto.formName,
      formSchema: dto.formSchema,
      apiConfig,
      remark: dto.remark ?? null,
      version: form.version + 1,
      isAvailable: dto.isAvailable === false
        ? YesOrNoEnum.NO
        : YesOrNoEnum.YES,
    })
    this.contextService.bindCurrentUserToEntity(form, 'update')

    await this.em.flush()

    return { id: form.id }
  }

  async toggleAvailable(id: string) {
    const form = await this.em.findOne(SysLowcodeFormEntity, {
      id,
      isDelete: YesOrNoEnum.NO,
    })

    if (!form) {
      throw new NotFoundException('低代码表单不存在')
    }

    form.isAvailable = form.isAvailable === YesOrNoEnum.YES
      ? YesOrNoEnum.NO
      : YesOrNoEnum.YES
    this.contextService.bindCurrentUserToEntity(form, 'update')

    await this.em.flush()

    return { id: form.id, isAvailable: form.isAvailable }
  }

  async remove(dto: RemoveReqDto) {
    const forms = await this.em.find(SysLowcodeFormEntity, {
      id: { $in: dto.ids },
      isDelete: YesOrNoEnum.NO,
    })

    if (forms.length === 0) {
      return
    }

    const formIds = forms.map(form => form.id)
    const referenced = await this.em.count(SysApprovalTemplateEntity, {
      formId: { $in: formIds },
      isDelete: YesOrNoEnum.NO,
    })

    if (referenced > 0) {
      throw new BadRequestException('表单已被审批模板引用，无法删除')
    }

    for (const form of forms) {
      form.isDelete = YesOrNoEnum.YES
      this.contextService.bindCurrentUserToEntity(form, 'update')
    }

    await this.em.persist(forms).flush()
  }
}
