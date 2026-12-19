import type { Dictionary, EntityManager } from '@mikro-orm/core'
import { Seeder } from '@mikro-orm/seeder'
import { YesOrNoEnum } from '../../shared/enums/index.ts'
import { generateId } from '../../shared/utils/index.ts'
import { SysLowcodeDesignEntity, SysLowcodeRecordEntity } from '../entities/index.ts'
import { createLowcodeDemoFormSchema, createLowcodeDemoListSchema, LOWCODE_DEMO_DESIGN_KEY, LOWCODE_DEMO_RECORDS } from './lowcode-demo.presets.ts'

/**
 * 低代码功能示例种子：预置一份覆盖全部控件与列表配置的页面及示例数据。
 *
 * 菜单项在 SysMenuSeeder 中挂载到「低代码」目录，运行态按 designKey 加载；
 * 已有同名设计时跳过，避免重复执行种子产生脏数据。
 */
export class SysLowcodeDemoSeeder extends Seeder {
  async run(em: EntityManager, _context: Dictionary) {
    const existing = await em.findOne(SysLowcodeDesignEntity, {
      designKey: LOWCODE_DEMO_DESIGN_KEY,
    })

    if (existing) {
      return
    }

    const formSchema = createLowcodeDemoFormSchema()
    const listSchema = createLowcodeDemoListSchema(formSchema)

    const design = em.create(SysLowcodeDesignEntity, {
      id: generateId(),
      designKey: LOWCODE_DEMO_DESIGN_KEY,
      designName: '功能示例',
      formSchema,
      listSchema,
      version: 1,
      isAvailable: YesOrNoEnum.YES,
      isDelete: YesOrNoEnum.NO,
      remark: '低代码功能示例：覆盖全部控件、列表查询、工具栏与示例数据',
    })

    em.persist(design)

    for (const data of LOWCODE_DEMO_RECORDS) {
      em.persist(em.create(SysLowcodeRecordEntity, {
        id: generateId(),
        designId: design.id,
        data,
        isDelete: YesOrNoEnum.NO,
      }))
    }
  }
}
