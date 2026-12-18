import type { Dictionary, EntityManager } from '@mikro-orm/core'
import type { SysMenuEntity } from '../entities/index.ts'
import { Seeder } from '@mikro-orm/seeder'
import { DataScopeEnum, YesOrNoEnum } from '../../shared/enums/index.ts'
import { SysRoleEntity } from '../entities/index.ts'

/** 管理端能力，普通用户角色不授予：审批模板维护、失败工作流重试、管理员改派、全部审批、低代码设计 */
const ADMIN_ONLY_MENU_KEYS = [
  'sys.menu.approval.template',
  'sys.menu.approval.instance.retry',
  'sys.menu.approval.instance.findAll',
  'sys.menu.approval.task.reassign',
  'sys.menu.lowcode',
]

/**
 * 角色种子数据：内置管理员与普通用户两个角色。
 *
 * 管理员的菜单授权取自 context.menus（依赖菜单 Seeder 先执行）；
 * 普通用户只拿审批模板与工作流重试之外的审批菜单（我的申请 / 待我审批 / 我审批的 / 抄送我的）。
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
      remark: '自助注册用户的默认角色，拥有审批的发起与处理权限',
      menus: menus.filter(menu => !ADMIN_ONLY_MENU_KEYS.some(key => menu.menuKey.startsWith(key))),
    })
  }
}
