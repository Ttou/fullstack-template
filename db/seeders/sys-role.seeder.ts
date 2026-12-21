import type { Dictionary, EntityManager } from '@mikro-orm/core'
import type { SysMenuEntity } from '../entities/index.ts'
import { Seeder } from '@mikro-orm/seeder'
import { DataScopeEnum, YesOrNoEnum } from '../../shared/enums/index.ts'
import { SysRoleEntity } from '../entities/index.ts'

/**
 * 角色种子数据：内置管理员与普通用户两个角色。
 *
 * 管理员的菜单授权取自 context.menus（依赖菜单 Seeder 先执行）；
 * 普通用户默认获得与管理员相同的基础菜单授权。
 */
export class SysRoleSeeder extends Seeder {
  run(em: EntityManager, context: Dictionary) {
    const menus = context.menus as SysMenuEntity[]

    context.adminRole = em.create(SysRoleEntity, {
      roleKey: 'sys.role.admin',
      roleName: '管理员',
      dataScope: DataScopeEnum.ALL,
      isAvailable: YesOrNoEnum.YES,
      remark: '系统管理员，拥有所有菜单权限',
      menus,
    })
    context.userRole = em.create(SysRoleEntity, {
      roleKey: 'sys.role.user',
      roleName: '普通用户',
      dataScope: DataScopeEnum.SELF,
      isAvailable: YesOrNoEnum.YES,
      remark: '自助注册用户的默认角色',
      menus,
    })
  }
}
