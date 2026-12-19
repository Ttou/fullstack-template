import type { FilterQuery } from '@mikro-orm/mysql'
import type { CreateApprovalTemplateReqDto, FindApprovalTemplatePageReqDto, RemoveReqDto, UpdateApprovalTemplateReqDto } from '~shared/dtos'
import type { IApprovalFlowGraph, IApprovalFormSchema, IApprovalNodeSnapshot, ILowcodeFormSchema, ILowcodePageApiConfig } from '~shared/types'
import { wrap } from '@mikro-orm/core'
import { EntityManager } from '@mikro-orm/mysql'
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import { SysApprovalTemplateEntity, SysApprovalTemplateNodeEntity, SysLowcodeFormEntity, SysUserEntity } from '~db/entities'
import { ContextService } from '~server/modules/context'
import { ApprovalApproverTypeEnum, YesOrNoEnum } from '~shared/enums'
import { normalizeLowcodeFormSchema } from '~shared/utils'
import { ApprovalApproverService } from '../approver.service'
import { ApprovalPeriodicService } from '../periodic/periodic.service'
import { collectFlowGraphCcUserIds, normalizeFlowGraphToNodeInputs } from './flow-graph.validator'

/** 表单规则最大序列化体积：防止超大设计器 JSON 写入数据库 */
const MAX_FORM_SCHEMA_BYTES = 200_000
/** 流程图最大序列化体积：与节点表同量级，防止脏数据撑大行记录 */
const MAX_FLOW_GRAPH_BYTES = 200_000

/**
 * 审批模板服务：模板与节点一起维护，修改即 version + 1。
 *
 * 节点是模板的一部分，保存时整组替换；在途实例使用提交时的快照，不受影响。
 */
@Injectable()
export class ApprovalTemplateService {
  constructor(
    private readonly em: EntityManager,
    private readonly contextService: ContextService,
    private readonly approverService: ApprovalApproverService,
    private readonly periodicService: ApprovalPeriodicService,
  ) {}

  /** 分页查询模板（不含节点） */
  async findPage(dto: FindApprovalTemplatePageReqDto) {
    const { page, pageSize, ...rest } = dto
    const where: FilterQuery<SysApprovalTemplateEntity> = {
      isDelete: YesOrNoEnum.NO,
      ...(rest.templateName
        ? {
            templateName: {
              $like: `%${rest.templateName}%`,
            },
          }
        : {}),
      ...(rest.templateKey
        ? {
            templateKey: {
              $like: `%${rest.templateKey}%`,
            },
          }
        : {}),
      ...(rest.category
        ? {
            category: rest.category,
          }
        : {}),
    }

    const [data, total] = await this.em.fork().findAndCount(SysApprovalTemplateEntity, where, {
      limit: pageSize,
      offset: (page - 1) * pageSize,
      orderBy: {
        createdAt: 'desc',
      },
    })

    const forms = await this.em.fork().find(SysLowcodeFormEntity, {
      id: {
        $in: data.map(template => template.formId).filter((id): id is string => Boolean(id)),
      },
    }, {
      fields: ['id', 'formKey', 'formName', 'version'],
    })
    const formMap = new Map(forms.map(form => [form.id, form]))

    return {
      page,
      pageSize,
      total,
      data: data.map((template) => {
        const form = template.formId
          ? formMap.get(template.formId)
          : undefined

        return {
          id: template.id,
          templateKey: template.templateKey,
          templateName: template.templateName,
          category: template.category,
          icon: template.icon ?? null,
          version: template.version,
          formId: template.formId ?? null,
          formName: form?.formName ?? null,
          formKey: form?.formKey ?? null,
          formVersion: template.formVersion ?? null,
          latestFormVersion: form?.version ?? null,
          formOutdated: Boolean(template.formId && form && template.formVersion !== form.version),
          isAvailable: template.isAvailable,
          remark: template.remark ?? null,
          createdAt: template.createdAt,
          updatedAt: template.updatedAt,
        }
      }),
    }
  }

  /** 发起点可选模板：只返回启用中的 */
  async findAvailableList() {
    return await this.em.fork().find(SysApprovalTemplateEntity, {
      isAvailable: YesOrNoEnum.YES,
      isDelete: YesOrNoEnum.NO,
    }, {
      orderBy: {
        createdAt: 'asc',
      },
    })
  }

  /** 模板详情：模板 + 节点 */
  async findDetail(id: string) {
    const em = this.em.fork()
    const template = await em.findOne(SysApprovalTemplateEntity, {
      id,
      isDelete: YesOrNoEnum.NO,
    })

    if (!template) {
      throw new NotFoundException('审批模板不存在')
    }

    const nodes = await em.find(SysApprovalTemplateNodeEntity, { templateId: id }, {
      orderBy: {
        nodeOrder: 'asc',
      },
    })

    return {
      ...wrap(template).toObject(),
      nodes: nodes.map(node => wrap(node).toObject()),
    }
  }

  /** 新建模板：模板与节点同一事务写入 */
  async create(dto: CreateApprovalTemplateReqDto) {
    const form = await this.resolveForm(dto)
    this.assertFormSchemaSize(form.formSchema)
    this.assertFlowGraphSize(dto.flowGraph)
    await this.assertFlowGraphCcUsers(dto.flowGraph)
    const nodes = await this.prepareNodes(this.resolveNodeInputs(dto, form.formSchema))
    const ccUserIds = await this.prepareCcUserIds(dto.ccUserIds)
    const periodic = await this.preparePeriodic(dto, nodes)

    const result = await this.em.transactional(async (em) => {
      const oldRecord = await em.findOne(SysApprovalTemplateEntity, {
        templateKey: dto.templateKey,
        isDelete: YesOrNoEnum.NO,
      })

      if (oldRecord) {
        throw new BadRequestException('模板标识已存在')
      }

      const template = em.create(SysApprovalTemplateEntity, {
        templateKey: dto.templateKey,
        templateName: dto.templateName,
        category: dto.category,
        icon: dto.icon ?? null,
        formId: form.formId,
        formVersion: form.formVersion,
        formSchema: form.formSchema,
        apiConfig: form.apiConfig,
        flowGraph: dto.flowGraph,
        ccUserIds,
        remark: dto.remark ?? null,
        ...periodic,
        isAvailable: dto.isAvailable === false
          ? YesOrNoEnum.NO
          : YesOrNoEnum.YES,
      })
      this.contextService.bindCurrentUserToEntity(template, 'create')

      em.persist(template)
      await em.flush()

      for (const node of nodes) {
        const record = em.create(SysApprovalTemplateNodeEntity, {
          templateId: template.id,
          nodeOrder: node.nodeOrder,
          nodeName: node.nodeName,
          approverType: node.approverType,
          approverValues: node.approverValues,
          multiMode: node.multiMode,
          allowTransfer: node.allowTransfer === false
            ? YesOrNoEnum.NO
            : YesOrNoEnum.YES,
        })
        this.contextService.bindCurrentUserToEntity(record, 'create')
        em.persist(record)
      }

      await em.flush()

      return { id: template.id }
    })

    await this.periodicService.syncSchedule(result.id)

    return result
  }

  /** 修改模板：字段更新、version + 1、节点整组替换 */
  async update(dto: UpdateApprovalTemplateReqDto) {
    const form = await this.resolveForm(dto)
    this.assertFormSchemaSize(form.formSchema)
    this.assertFlowGraphSize(dto.flowGraph)
    await this.assertFlowGraphCcUsers(dto.flowGraph)
    const nodes = await this.prepareNodes(this.resolveNodeInputs(dto, form.formSchema))
    const ccUserIds = await this.prepareCcUserIds(dto.ccUserIds)
    const periodic = await this.preparePeriodic(dto, nodes)

    const result = await this.em.transactional(async (em) => {
      const template = await em.findOne(SysApprovalTemplateEntity, {
        id: dto.id,
        isDelete: YesOrNoEnum.NO,
      })

      if (!template) {
        throw new NotFoundException('审批模板不存在')
      }

      const duplicate = await em.findOne(SysApprovalTemplateEntity, {
        templateKey: dto.templateKey,
        id: { $ne: dto.id },
        isDelete: YesOrNoEnum.NO,
      })

      if (duplicate) {
        throw new BadRequestException('模板标识已存在')
      }

      wrap(template).assign({
        templateKey: dto.templateKey,
        templateName: dto.templateName,
        category: dto.category,
        icon: dto.icon ?? null,
        formId: form.formId,
        formVersion: form.formVersion,
        formSchema: form.formSchema,
        apiConfig: form.apiConfig,
        flowGraph: dto.flowGraph,
        ccUserIds,
        remark: dto.remark ?? null,
        ...periodic,
        version: template.version + 1,
        isAvailable: dto.isAvailable === false
          ? YesOrNoEnum.NO
          : YesOrNoEnum.YES,
      })
      this.contextService.bindCurrentUserToEntity(template, 'update')

      await em.nativeDelete(SysApprovalTemplateNodeEntity, { templateId: template.id })

      for (const node of nodes) {
        const record = em.create(SysApprovalTemplateNodeEntity, {
          templateId: template.id,
          nodeOrder: node.nodeOrder,
          nodeName: node.nodeName,
          approverType: node.approverType,
          approverValues: node.approverValues,
          multiMode: node.multiMode,
          allowTransfer: node.allowTransfer === false
            ? YesOrNoEnum.NO
            : YesOrNoEnum.YES,
        })
        this.contextService.bindCurrentUserToEntity(record, 'create')
        em.persist(record)
      }

      await em.flush()

      return { id: template.id }
    })

    await this.periodicService.syncSchedule(result.id)

    return result
  }

  /**
   * 删除模板：软删除前把 templateKey 改名，释放原标识给后续新建模板复用。
   *
   * 在途实例使用提交时的快照，不受模板删除影响。
   */
  async remove(dto: RemoveReqDto) {
    const result = await this.em.transactional(async (em) => {
      const templates = await em.find(SysApprovalTemplateEntity, {
        id: { $in: dto.ids },
        isDelete: YesOrNoEnum.NO,
      })

      if (templates.length === 0) {
        throw new NotFoundException('审批模板不存在')
      }

      for (const template of templates) {
        template.templateKey = `del:${template.id}`.slice(0, 64)
        template.isDelete = YesOrNoEnum.YES
        this.contextService.bindCurrentUserToEntity(template, 'update')
      }

      await em.flush()

      return { count: templates.length }
    })

    await Promise.all(dto.ids.map(id => this.periodicService.removeSchedule(id)))

    return result
  }

  /** 启用 / 停用模板：停用后不能发起，在途实例不受影响 */
  async toggleAvailable(id: string) {
    const em = this.em.fork()
    const template = await em.findOne(SysApprovalTemplateEntity, {
      id,
      isDelete: YesOrNoEnum.NO,
    })

    if (!template) {
      throw new NotFoundException('审批模板不存在')
    }

    template.isAvailable = template.isAvailable === YesOrNoEnum.YES
      ? YesOrNoEnum.NO
      : YesOrNoEnum.YES
    this.contextService.bindCurrentUserToEntity(template, 'update')
    await em.persist(template).flush()

    await this.periodicService.syncSchedule(id)

    return { id, isAvailable: template.isAvailable }
  }

  /** 表单规则序列化体积校验，避免超大 JSON 写入数据库 */
  private assertFormSchemaSize(schema?: IApprovalFormSchema) {
    if (schema && JSON.stringify(schema).length > MAX_FORM_SCHEMA_BYTES) {
      throw new BadRequestException('表单规则过大，请精简后再保存')
    }
  }

  /** 流程图序列化体积校验：节点位置与配置都会写入 JSON */
  private assertFlowGraphSize(graph?: IApprovalFlowGraph) {
    if (graph && JSON.stringify(graph).length > MAX_FLOW_GRAPH_BYTES) {
      throw new BadRequestException('流程图过大，请精简节点后再保存')
    }
  }

  /** 流程图里的抄送节点同样要保证用户存在，否则发起到该节点才发现无人可抄送 */
  private async assertFlowGraphCcUsers(graph?: IApprovalFlowGraph | null) {
    const ids = collectFlowGraphCcUserIds(graph)

    if (ids.length === 0) {
      return
    }

    const users = await this.em.fork().find(SysUserEntity, {
      id: { $in: ids },
    }, {
      fields: ['id'],
    })

    if (users.length !== ids.length) {
      throw new BadRequestException('流程图中的抄送人不存在')
    }
  }

  /** 解析模板表单：优先按所选表单 ID 读取服务端配置，兼容直接传 formSchema 的旧调用 */
  private async resolveForm(
    dto: CreateApprovalTemplateReqDto | UpdateApprovalTemplateReqDto,
  ): Promise<{ formId: string | null, formVersion: number | null, formSchema: IApprovalFormSchema, apiConfig: ILowcodePageApiConfig | null }> {
    if (dto.formId) {
      const form = await this.em.fork().findOne(SysLowcodeFormEntity, {
        id: dto.formId,
        isDelete: YesOrNoEnum.NO,
      })

      if (!form) {
        throw new BadRequestException('所选表单不存在')
      }

      return {
        formId: form.id,
        formVersion: form.version,
        formSchema: normalizeLowcodeFormSchema(form.formSchema) as unknown as IApprovalFormSchema,
        apiConfig: form.apiConfig ?? null,
      }
    }

    if (dto.formSchema) {
      return {
        formId: null,
        formVersion: null,
        formSchema: normalizeLowcodeFormSchema(dto.formSchema as unknown as ILowcodeFormSchema) as unknown as IApprovalFormSchema,
        apiConfig: null,
      }
    }

    throw new BadRequestException('请选择表单')
  }

  /** 从流程图归一化出本次要保存的节点；流程图是唯一配置来源 */
  private resolveNodeInputs(
    dto: CreateApprovalTemplateReqDto | UpdateApprovalTemplateReqDto,
    formSchema: IApprovalFormSchema,
  ): IApprovalNodeSnapshot[] {
    if (!dto.flowGraph) {
      throw new BadRequestException('请使用流程设计器配置审批流程')
    }

    return normalizeFlowGraphToNodeInputs(dto.flowGraph, formSchema)
  }

  /**
   * 校验并规范化节点：审批人类型当前可用，且能解析到至少一个审批人。
   *
   * 保存时就把「解析不到人」挡掉，避免生成无人可审的实例。
   */
  private async prepareNodes(nodes: IApprovalNodeSnapshot[]): Promise<IApprovalNodeSnapshot[]> {
    for (const node of nodes) {
      // 发起人自选 / 部门主管都在提交时解析，模板上不存固定审批人
      const isAutoResolved = node.approverType === ApprovalApproverTypeEnum.SELF_SELECT
        || node.approverType === ApprovalApproverTypeEnum.DEPT_LEADER

      if (isAutoResolved) {
        node.approverValues = []
        continue
      }

      if (node.approverValues.length === 0) {
        throw new BadRequestException(`节点「${node.nodeName}」需要选择审批人`)
      }

      const approvers = await this.approverService.resolve(node)

      if (approvers.length === 0) {
        throw new BadRequestException(`节点「${node.nodeName}」没有可用的审批人`)
      }
    }

    return nodes
  }

  /**
   * 校验周期性发起配置：启用时必须有合法 cron 与可用发起人。
   *
   * 自动生成的表单值为空，发起人自选节点无法选人，保存时直接拦截。
   */
  private async preparePeriodic(dto: CreateApprovalTemplateReqDto, nodes: IApprovalNodeSnapshot[]) {
    if (!dto.periodicEnabled) {
      return {
        periodicEnabled: YesOrNoEnum.NO,
        periodicCron: null,
        periodicApplicantId: null,
      }
    }

    const cron = dto.periodicCron?.trim()

    if (!cron) {
      throw new BadRequestException('启用周期性发起时必须填写 cron 表达式')
    }

    if (!dto.periodicApplicantId) {
      throw new BadRequestException('启用周期性发起时必须选择发起人')
    }

    await this.periodicService.validateCron(cron)

    const applicant = await this.em.fork().findOne(SysUserEntity, {
      id: dto.periodicApplicantId,
      isAvailable: YesOrNoEnum.YES,
      isDelete: YesOrNoEnum.NO,
    })

    if (!applicant) {
      throw new BadRequestException('周期性发起人不存在或已停用')
    }

    if (nodes.some(node => node.approverType === ApprovalApproverTypeEnum.SELF_SELECT)) {
      throw new BadRequestException('含「发起人自选」节点的模板不支持周期性发起')
    }

    return {
      periodicEnabled: YesOrNoEnum.YES,
      periodicCron: cron,
      periodicApplicantId: dto.periodicApplicantId,
    }
  }

  /**
   * 校验抄送人：去重后逐个确认用户存在，避免发起时展开出空抄送。
   *
   * 抄送只做知会，不参与节点解析，因此不要求是审批人。
   */
  private async prepareCcUserIds(ids?: string[]): Promise<string[]> {
    const unique = [
      ...new Set((ids ?? []).filter(Boolean)),
    ]

    if (unique.length === 0) {
      return []
    }

    const users = await this.em.fork().find(SysUserEntity, {
      id: { $in: unique },
    }, {
      fields: ['id'],
    })

    if (users.length !== unique.length) {
      throw new BadRequestException('抄送人不存在')
    }

    return unique
  }
}
