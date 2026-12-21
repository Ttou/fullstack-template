import type { Dictionary, EntityManager, RequiredEntityData } from '@mikro-orm/core'
import { Seeder } from '@mikro-orm/seeder'
import { YesOrNoEnum } from '../../shared/enums/index.ts'
import { SysDictDataEntity } from '../entities/index.ts'

/** 字典项按 dictType + dictValue 判重 */
async function ensureDictData(em: EntityManager, data: RequiredEntityData<SysDictDataEntity>) {
  const existing = await em.findOne(SysDictDataEntity, {
    dictType: data.dictType,
    dictValue: data.dictValue,
  })

  return existing ?? em.create(SysDictDataEntity, data)
}

/**
 * 字典数据种子：初始化性别字典项。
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
  }
}
