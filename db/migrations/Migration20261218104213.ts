import { Migration } from '@mikro-orm/migrations';

const MENUS: { id: string; key: string; name: string; type: string; parentId?: string; orderNum: number; path?: string; component?: string; redirect?: string; icon?: string }[] = [
  { id: '01a288bf-190b-7115-9d08-4e0ded670fdd', key: 'sys.menu.lowcode', name: '低代码', type: 'M', orderNum: 3, path: '/lowcode', redirect: '/lowcode/design', icon: 'ep:magic-stick' },
  { id: '01a288bf-190b-7115-9d08-532b540f9298', key: 'sys.menu.lowcode.design', name: '页面设计', type: 'C', parentId: '01a288bf-190b-7115-9d08-4e0ded670fdd', orderNum: 1, path: 'design', component: 'lowcode/design' },
  { id: '01a288bf-190b-7115-9d08-55da7c5d7307', key: 'sys.menu.lowcode.design.findPage', name: '页面设计分页', type: 'F', parentId: '01a288bf-190b-7115-9d08-532b540f9298', orderNum: 1 },
  { id: '01a288bf-190b-7115-9d08-59151b5ed4ac', key: 'sys.menu.lowcode.design.create', name: '页面设计新增', type: 'F', parentId: '01a288bf-190b-7115-9d08-532b540f9298', orderNum: 2 },
  { id: '01a288bf-190b-7115-9d08-5f5bca9881dd', key: 'sys.menu.lowcode.design.update', name: '页面设计编辑', type: 'F', parentId: '01a288bf-190b-7115-9d08-532b540f9298', orderNum: 3 },
  { id: '01a288bf-190b-7115-9d08-61d5bf3422f7', key: 'sys.menu.lowcode.design.remove', name: '页面设计删除', type: 'F', parentId: '01a288bf-190b-7115-9d08-532b540f9298', orderNum: 4 },
  { id: '01a288bf-190b-7115-9d08-64afe3470af7', key: 'sys.menu.lowcode.design.record.findPage', name: '低代码数据分页', type: 'F', parentId: '01a288bf-190b-7115-9d08-532b540f9298', orderNum: 5 },
  { id: '01a288bf-190b-7115-9d08-69610d4593b3', key: 'sys.menu.lowcode.design.record.create', name: '低代码数据新增', type: 'F', parentId: '01a288bf-190b-7115-9d08-532b540f9298', orderNum: 6 },
  { id: '01a288bf-190b-7115-9d08-6df4bc2aa2a0', key: 'sys.menu.lowcode.design.record.update', name: '低代码数据编辑', type: 'F', parentId: '01a288bf-190b-7115-9d08-532b540f9298', orderNum: 7 },
  { id: '01a288bf-190b-7115-9d08-70e472cd5324', key: 'sys.menu.lowcode.design.record.remove', name: '低代码数据删除', type: 'F', parentId: '01a288bf-190b-7115-9d08-532b540f9298', orderNum: 8 },
];

/**
 * 低代码设计模块：建表 + 菜单权限（数据迁移）。
 *
 * 已有环境按 menu_key 判重插入，全新环境由 seeder 初始化；仅管理员角色获得全部菜单。
 */
export class Migration20261218104213 extends Migration {

  override name = 'Migration20261218104213';

  override up(): void | Promise<void> {
    this.addSql(`create table \`sys_lowcode_design\` (\`id\` varchar(36) not null, \`create_by\` varchar(255) null, \`created_at\` datetime not null, \`update_by\` varchar(255) null, \`updated_at\` datetime not null, \`design_key\` varchar(64) not null, \`design_name\` varchar(64) not null, \`form_schema\` json not null, \`list_schema\` json not null, \`version\` int not null default 1, \`is_available\` enum('0','1') not null default '1', \`is_delete\` enum('0','1') not null default '0', \`remark\` varchar(255) null, primary key (\`id\`)) default character set utf8mb4 engine = InnoDB;`);
    this.addSql(`alter table \`sys_lowcode_design\` add unique \`sys_lowcode_design_design_key_unique\` (\`design_key\`);`);

    this.addSql(`create table \`sys_lowcode_record\` (\`id\` varchar(36) not null, \`create_by\` varchar(255) null, \`created_at\` datetime not null, \`update_by\` varchar(255) null, \`updated_at\` datetime not null, \`design_id\` varchar(255) not null, \`data\` json not null, \`is_delete\` enum('0','1') not null default '0', primary key (\`id\`)) default character set utf8mb4 engine = InnoDB;`);
    this.addSql(`alter table \`sys_lowcode_record\` add index \`sys_lowcode_record_design_id_created_at_index\` (\`design_id\`, \`created_at\`);`);

    for (const menu of MENUS) {
      const isPage = menu.type === 'C';
      const columns = [
        '`id`', '`created_at`', '`updated_at`', '`menu_name`', '`menu_key`', '`menu_type`', '`order_num`',
        '`path`', '`component`', '`redirect`', '`icon`', '`parent_id`', '`is_available`', '`is_delete`', '`is_cache`', '`is_frame`', '`is_visible`',
      ].join(', ');
      const values = [
        `'${menu.id}'`, 'NOW()', 'NOW()', `'${menu.name}'`, `'${menu.key}'`, `'${menu.type}'`, String(menu.orderNum),
        menu.path ? `'${menu.path}'` : 'NULL',
        menu.component ? `'${menu.component}'` : 'NULL',
        menu.redirect ? `'${menu.redirect}'` : 'NULL',
        menu.icon ? `'${menu.icon}'` : 'NULL',
        menu.parentId ? `'${menu.parentId}'` : 'NULL',
        `'1'`, `'0'`,
        isPage ? `'0'` : 'NULL',
        isPage ? `'0'` : 'NULL',
        isPage || menu.type === 'M' ? `'1'` : 'NULL',
      ].join(', ');

      this.addSql(`insert into \`sys_menu\` (${columns}) select ${values} from dual where not exists (select 1 from \`sys_menu\` where \`menu_key\` = '${menu.key}');`);
    }

    const keys = MENUS.map(menu => `'${menu.key}'`).join(', ');
    this.addSql(`insert ignore into \`rel_role_menu\` (\`role_id\`, \`menu_id\`) select r.\`id\`, m.\`id\` from \`sys_role\` r join \`sys_menu\` m on m.\`menu_key\` in (${keys}) where r.\`role_key\` = 'sys.role.admin';`);
  }

  override down(): void | Promise<void> {
    const keys = MENUS.map(menu => `'${menu.key}'`).join(', ');
    this.addSql(`delete rm from \`rel_role_menu\` rm join \`sys_menu\` m on m.\`id\` = rm.\`menu_id\` where m.\`menu_key\` in (${keys});`);
    this.addSql(`delete from \`sys_menu\` where \`menu_key\` in (${keys});`);
    this.addSql(`drop table if exists \`sys_lowcode_record\`;`);
    this.addSql(`drop table if exists \`sys_lowcode_design\`;`);
  }

}
