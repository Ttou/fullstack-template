import type { Dictionary, EntityManager, RequiredEntityData } from '@mikro-orm/core'
import { Seeder } from '@mikro-orm/seeder'
import { YesOrNoEnum } from '../../shared/enums/index.ts'
import { SysDictTypeEntity } from '../entities/index.ts'

/** 字典类型已存在时直接复用 */
async function ensureDictType(em: EntityManager, data: RequiredEntityData<SysDictTypeEntity>) {
  const existing = await em.findOne(SysDictTypeEntity, {
    dictType: data.dictType,
  })

  return existing ?? em.create(SysDictTypeEntity, data)
}

/**
 * 字典类型种子：初始化性别字典，并把类型实体写入 context 供字典数据 Seeder 引用。
 */
export class SysDictTypeSeeder extends Seeder {
  async run(em: EntityManager, context: Dictionary) {
    context.sexDictType = await ensureDictType(em, {
      dictName: '性别',
      dictType: 'sys.user.sex',
      isAvailable: YesOrNoEnum.YES,
    })
  }
}
