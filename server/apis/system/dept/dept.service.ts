import type { TransactionalAdapterMikroOrm } from '~server/customs'
import type { CreateSystemDeptReqDto, FindSystemDeptListReqDto, RemoveReqDto, UpdateSystemDeptReqDto } from '~shared/dtos'
import type { ImportFailureRow } from '~shared/utils'
import type { ImportSystemDeptSerDto } from './dept.excel'
import { wrap } from '@mikro-orm/core'
import { EntityManager } from '@mikro-orm/mysql'
import { TransactionHost } from '@nestjs-cls/transactional'
import { BadRequestException, Injectable } from '@nestjs/common'
import { SysDeptEntity, SysRoleEntity, SysUserEntity } from '~db/entities'
import { ErrorEnum } from '~server/constants'
import { getUniqueConstraintMessage } from '~server/customs/database-error'
import { ContextService } from '~server/modules/context'
import { YesOrNoEnum } from '~shared/enums'
import { createImportFailure, enumValueByLabel } from '~shared/utils'

/**
 * 系统部门数据服务：维护部门树结构，
 * 删除前校验子部门和使用情况，导入时按部门标识解析上级关系
 */
@Injectable()
export class SystemDeptService {
  constructor(
    private em: EntityManager,
    private contextService: ContextService,
    private transactionHost: TransactionHost<TransactionalAdapterMikroOrm>,
  ) {}

  /** 新建部门；deptKey 已存在（含软删除记录）时抛错 */
  async create(dto: CreateSystemDeptReqDto) {
    const { deptKey } = dto

    await this.assertLeaderAvailable(dto.leaderUserId)

    const oldRecord = await this.em.findOne(SysDeptEntity, {
      deptKey: { $eq: deptKey },
    })

    if (oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.DEPT_EXIST_ERROR))
    }

    const newRecord = this.em.create(SysDeptEntity, {
      ...dto,
      isAvailable: dto.isAvailable ?? YesOrNoEnum.YES,
    })
    this.contextService.bindCurrentUserToEntity(newRecord, 'create')

    await this.em.persist(newRecord).flush()
  }

  async findList(dto: FindSystemDeptListReqDto) {
    const { deptName, deptKey, isAvailable } = dto

    const result = await this.em.findAll(SysDeptEntity, {
      where: {
        deptName: deptName
          ? { $like: `%${deptName}%` }
          : {},
        deptKey: deptKey
          ? { $like: `%${deptKey}%` }
          : {},
        isAvailable: isAvailable
          ? { $eq: isAvailable }
          : {},
        isDelete: { $eq: YesOrNoEnum.NO },
      },
    })

    return result
  }

  /** 导出用列表：额外把 parentId 还原为上级部门标识 parentKey */
  async findExportList(dto: FindSystemDeptListReqDto) {
    const [records, all] = await Promise.all([
      this.findList(dto),
      this.em.find(SysDeptEntity, {}),
    ])
    const keyMap = new Map(all.map(item => [item.id, item.deptKey]))

    return records.map(item => ({
      ...item,
      parentKey: item.parentId
        ? keyMap.get(item.parentId) ?? ''
        : '',
    }))
  }

  /**
   * 软删除部门，存在子部门或仍被用户/角色引用时拒绝
   */
  async remove(dto: RemoveReqDto) {
    const { ids } = dto

    const oldRecords = await this.em.find(SysDeptEntity, {
      id: { $in: ids },
      isDelete: { $eq: YesOrNoEnum.NO },
    })

    if (oldRecords.length === 0) {
      return
    }

    const deptIds = oldRecords.map(item => item.id)

    const childCount = await this.em.count(SysDeptEntity, {
      parentId: { $in: deptIds },
      isDelete: { $eq: YesOrNoEnum.NO },
    })

    if (childCount > 0) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.DEPT_HAS_CHILDREN_ERROR))
    }

    const [userCount, roleCount] = await Promise.all([
      this.em.count(SysUserEntity, {
        depts: {
          id: { $in: deptIds },
        },
        isDelete: { $eq: YesOrNoEnum.NO },
      }),
      this.em.count(SysRoleEntity, {
        depts: {
          id: { $in: deptIds },
        },
        isDelete: { $eq: YesOrNoEnum.NO },
      }),
    ])

    if (userCount > 0 || roleCount > 0) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.DEPT_IN_USE_ERROR))
    }

    oldRecords.forEach((item) => {
      item.isDelete = YesOrNoEnum.YES
      this.contextService.bindCurrentUserToEntity(item, 'update')
    })

    await this.em.persist(oldRecords).flush()
  }

  async update(dto: UpdateSystemDeptReqDto) {
    const { id, deptKey, ...rest } = dto

    await this.assertLeaderAvailable(dto.leaderUserId)

    const oldRecord = await this.em.findOne(SysDeptEntity, {
      $and: [
        {
          id: { $eq: id },
        },
        {
          deptKey: { $eq: deptKey },
        },
        {
          isDelete: { $eq: YesOrNoEnum.NO },
        },
      ],
    })

    if (!oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.DEPT_NOT_FOUND_ERROR))
    }

    wrap(oldRecord).assign(rest)
    this.contextService.bindCurrentUserToEntity(oldRecord, 'update')

    await this.em.persist(oldRecord).flush()
  }

  /**
   * 部门负责人必须存在且可用，停用账号不能作为负责人。
   */
  private async assertLeaderAvailable(leaderUserId?: string | null) {
    if (!leaderUserId) {
      return
    }

    const leader = await this.em.findOne(SysUserEntity, {
      id: leaderUserId,
      isAvailable: YesOrNoEnum.YES,
      isDelete: YesOrNoEnum.NO,
    })

    if (!leader) {
      throw new BadRequestException('部门负责人不存在或已停用')
    }
  }

  /**
   * 逐行导入部门，按 deptKey 去重并按 parentKey 关联上级；
   * 同一文件内先出现的父级可被后续行直接引用
   *
   * @returns success 成功条数、fail 失败条数、items 失败行定位信息
   */
  async importTemplate(data: ImportSystemDeptSerDto[]) {
    let fail = 0
    const items: ImportFailureRow[] = []
    // 连同软删除记录一起比对，与 create 的唯一性校验保持一致
    const allDepts = await this.em.find(SysDeptEntity, {})
    // 只保留上级引用需要的字段，避免把请求 EM 的实体带进事务内的 EM
    const deptMap = new Map(allDepts.map(item => [
      item.deptKey,
      { id: item.id, isDelete: item.isDelete },
    ]))

    for (const [index, item] of data.entries()) {
      if (deptMap.has(item.deptKey)) {
        items.push(createImportFailure(index, '部门标识已存在', item))
        fail++
        continue
      }

      const parentKey = item.parentKey?.trim()
      const parent = parentKey
        ? deptMap.get(parentKey)
        : undefined

      if (parentKey && !parent) {
        items.push(createImportFailure(index, '上级部门不存在', item))
        fail++
        continue
      }

      if (parent?.isDelete === YesOrNoEnum.YES) {
        items.push(createImportFailure(index, '上级部门已删除', item))
        fail++
        continue
      }

      try {
        // 每行独立事务：单行约束冲突只回滚该行，不影响同批次其他行
        await this.transactionHost.withTransaction(async () => {
          const em = this.transactionHost.tx
          const newRecord = em.create(SysDeptEntity, {
            deptKey: item.deptKey,
            deptName: item.deptName,
            parentId: parent?.id ?? null,
            isAvailable: enumValueByLabel(YesOrNoEnum, item.isAvailable) ?? YesOrNoEnum.YES,
            remark: item.remark,
          })
          this.contextService.bindCurrentUserToEntity(newRecord, 'create')
          await em.persist(newRecord).flush()
          // 主键在 flush 时生成，写入映射后同文件内后续行才能引用该部门作为上级
          deptMap.set(newRecord.deptKey, { id: newRecord.id, isDelete: newRecord.isDelete })
        })
      }
      catch (error) {
        items.push(createImportFailure(
          index,
          getUniqueConstraintMessage(error) ?? (error instanceof Error
            ? error.message
            : '写入失败'),
          item,
        ))
        fail++
      }
    }

    return { success: data.length - fail, fail, items }
  }
}
