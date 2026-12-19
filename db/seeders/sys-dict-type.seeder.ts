import type { Dictionary, EntityManager, RequiredEntityData } from '@mikro-orm/core'
import { Seeder } from '@mikro-orm/seeder'
import { YesOrNoEnum } from '../../shared/enums/index.ts'
import { SysDictTypeEntity } from '../entities/index.ts'

/** 字典类型已存在时直接复用：审批分类字典已由迁移写入，空库 seed 不能重复创建 */
async function ensureDictType(em: EntityManager, data: RequiredEntityData<SysDictTypeEntity>) {
  const existing = await em.findOne(SysDictTypeEntity, {
    dictType: data.dictType,
  })

  return existing ?? em.create(SysDictTypeEntity, data)
}

/**
 * 字典类型种子：初始化性别、审批模板分类及请假 / 费用 / 印章 / 权限类型字典，并把类型实体写入 context 供字典数据 Seeder 引用。
 */
export class SysDictTypeSeeder extends Seeder {
  async run(em: EntityManager, context: Dictionary) {
    context.sexDictType = await ensureDictType(em, {
      dictName: '性别',
      dictType: 'sys.user.sex',
      isAvailable: YesOrNoEnum.YES,
    })
    context.approvalCategoryDictType = await ensureDictType(em, {
      dictName: '审批模板分类',
      dictType: 'approval_category',
      isAvailable: YesOrNoEnum.YES,
    })
    context.leaveTypeDictType = await ensureDictType(em, {
      dictName: '请假类型',
      dictType: 'leave_type',
      isAvailable: YesOrNoEnum.YES,
    })
    context.expenseTypeDictType = await ensureDictType(em, {
      dictName: '费用类型',
      dictType: 'expense_type',
      isAvailable: YesOrNoEnum.YES,
    })
    context.sealTypeDictType = await ensureDictType(em, {
      dictName: '印章类型',
      dictType: 'seal_type',
      isAvailable: YesOrNoEnum.YES,
    })
    context.permissionTypeDictType = await ensureDictType(em, {
      dictName: '权限类型',
      dictType: 'permission_type',
      isAvailable: YesOrNoEnum.YES,
    })
  }
}
