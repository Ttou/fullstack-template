import type { Dictionary, EntityManager, RequiredEntityData } from '@mikro-orm/core'
import { Seeder } from '@mikro-orm/seeder'
import { YesOrNoEnum } from '../../shared/enums/index.ts'
import { SysDictDataEntity } from '../entities/index.ts'

/** 字典项按 dictType + dictValue 判重：审批分类已由迁移写入，空库 seed 不能重复创建 */
async function ensureDictData(em: EntityManager, data: RequiredEntityData<SysDictDataEntity>) {
  const existing = await em.findOne(SysDictDataEntity, {
    dictType: data.dictType,
    dictValue: data.dictValue,
  })

  return existing ?? em.create(SysDictDataEntity, data)
}

/**
 * 字典数据种子：初始化性别与审批模板分类字典项。
 *
 * dictType 取自 context.sexDictType / context.approvalCategoryDictType，
 * 需保证字典类型 Seeder 先执行。
 */
export class SysDictDataSeeder extends Seeder {
  async run(em: EntityManager, context: Dictionary) {
    context.sexMaleDictData = await ensureDictData(em, {
      dictLabel: '男',
      dictValue: '1',
      dictType: context.sexDictType.dictType,
      isAvailable: YesOrNoEnum.YES,
    })
    await ensureDictData(em, {
      dictLabel: '女',
      dictValue: '2',
      dictType: context.sexDictType.dictType,
      isAvailable: YesOrNoEnum.YES,
    })
    await ensureDictData(em, {
      dictLabel: '未知',
      dictValue: '3',
      dictType: context.sexDictType.dictType,
      isAvailable: YesOrNoEnum.YES,
    })

    for (const item of [
      { dictLabel: '人事', dictValue: 'hr' },
      { dictLabel: '财务', dictValue: 'finance' },
      { dictLabel: 'IT', dictValue: 'it' },
      { dictLabel: '行政', dictValue: 'admin' },
      { dictLabel: '其他', dictValue: 'other' },
    ]) {
      await ensureDictData(em, {
        ...item,
        dictType: context.approvalCategoryDictType.dictType,
        isAvailable: YesOrNoEnum.YES,
      })
    }

    const optionDicts: Array<{ dictType: string, items: Array<{ dictLabel: string, dictValue: string }> }> = [
      {
        dictType: context.leaveTypeDictType.dictType,
        items: [
          { dictLabel: '事假', dictValue: 'personal' },
          { dictLabel: '病假', dictValue: 'sick' },
          { dictLabel: '年假', dictValue: 'annual' },
          { dictLabel: '调休', dictValue: 'compensatory' },
          { dictLabel: '婚假', dictValue: 'marriage' },
          { dictLabel: '产假', dictValue: 'maternity' },
        ],
      },
      {
        dictType: context.expenseTypeDictType.dictType,
        items: [
          { dictLabel: '差旅费', dictValue: 'travel' },
          { dictLabel: '办公费', dictValue: 'office' },
          { dictLabel: '招待费', dictValue: 'entertainment' },
          { dictLabel: '交通费', dictValue: 'traffic' },
          { dictLabel: '其他', dictValue: 'other' },
        ],
      },
      {
        dictType: context.sealTypeDictType.dictType,
        items: [
          { dictLabel: '公章', dictValue: 'official' },
          { dictLabel: '合同章', dictValue: 'contract' },
          { dictLabel: '财务章', dictValue: 'finance' },
          { dictLabel: '法人章', dictValue: 'legal' },
          { dictLabel: '人事章', dictValue: 'hr' },
        ],
      },
      {
        dictType: context.permissionTypeDictType.dictType,
        items: [
          { dictLabel: '账号开通', dictValue: 'account' },
          { dictLabel: '权限变更', dictValue: 'change' },
          { dictLabel: '权限回收', dictValue: 'revoke' },
        ],
      },
    ]

    for (const dict of optionDicts) {
      for (const item of dict.items) {
        await ensureDictData(em, {
          ...item,
          dictType: dict.dictType,
          isAvailable: YesOrNoEnum.YES,
        })
      }
    }
  }
}
