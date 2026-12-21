import { Migration } from '@mikro-orm/migrations';

/** 移除审批管理与低代码菜单，并将登录日志菜单恢复为内置页面 */
export class Migration20261221000000_remove_approval_lowcode_menus extends Migration {

  override name = 'Migration20261221000000_remove_approval_lowcode_menus';

  override up(): void | Promise<void> {
    this.addSql(
      `delete rm from \`rel_role_menu\` rm join \`sys_menu\` m on m.\`id\` = rm.\`menu_id\``
      + ` where m.\`menu_key\` like 'sys.menu.approval%' or m.\`menu_key\` like 'sys.menu.lowcode%';`,
    );
    this.addSql(
      `delete from \`sys_menu\` where \`menu_key\` like 'sys.menu.approval%' or \`menu_key\` like 'sys.menu.lowcode%';`,
    );
    this.addSql(
      `update \`sys_menu\` set \`component\` = 'monitor/login-log'`
      + ` where \`menu_key\` = 'sys.menu.monitor.loginLog';`,
    );
  }

  override down(): void | Promise<void> {
    // 菜单与权限随模块移除，不允许回滚恢复
  }

}
