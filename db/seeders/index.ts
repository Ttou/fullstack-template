import type { Dictionary, EntityManager } from '@mikro-orm/core'

import { Seeder } from '@mikro-orm/seeder'
import { SysApprovalTemplateSeeder } from './sys-approval-template.seeder.ts'
import { SysConfigSeeder } from './sys-config.seeder.ts'
import { SysDeptSeeder } from './sys-dept.seeder.ts'
import { SysDictDataSeeder } from './sys-dict-data.seeder.ts'
import { SysDictTypeSeeder } from './sys-dict-type.seeder.ts'
import { SysJobSeeder } from './sys-job.seeder.ts'
import { SysLowcodeDemoSeeder } from './sys-lowcode-demo.seeder.ts'
import { SysMenuSeeder } from './sys-menu.seeder.ts'
import { SysPostSeeder } from './sys-post.seeder.ts'
import { SysRoleSeeder } from './sys-role.seeder.ts'
import { SysUserSeeder } from './sys-user.seeder.ts'

/**
 * 种子数据总入口：按外键依赖顺序依次执行各表 Seeder，由 `pnpm db:seed` 调用。
 *
 * 顺序不可随意调整：有外键或 context 依赖的表必须排在引用它的表之前。
 */
export class DatabaseSeeders extends Seeder {
  async run(em: EntityManager, _context: Dictionary) {
    // 有关联关系的注意顺序，先创建父表数据，再创建子表数据
    await this.call(em, [
      SysConfigSeeder,
      SysDictTypeSeeder,
      SysDictDataSeeder,
      SysJobSeeder,
      SysMenuSeeder,
      SysPostSeeder,
      SysRoleSeeder,
      SysDeptSeeder,
      SysUserSeeder,
      SysApprovalTemplateSeeder,
      SysLowcodeDemoSeeder,
    ])
  }
}
