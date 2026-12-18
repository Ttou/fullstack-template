import { Migration } from '@mikro-orm/migrations';
import { generateId } from '../../shared/utils/index.ts';


function sqlString(value: unknown): string {
  const text = typeof value === 'string'
    ? value
    : JSON.stringify(value ?? null);
  return `'${text.replace(/\\/g, '\\\\').replace(/'/g, "''")}'`;
}

const FORM_MENU_ID = '01a288d4-2826-72be-8f38-a49ec8d94026';
const MENUS: { id: string; key: string; name: string; type: string; parentId?: string; orderNum: number; path?: string; component?: string }[] = [
  { id: FORM_MENU_ID, key: 'sys.menu.lowcode.form', name: '表单设计', type: 'C', orderNum: 2, path: 'form', component: 'lowcode/form' },
  { id: '01a288d4-2826-72be-8f38-aa07b03c0ed6', key: 'sys.menu.lowcode.form.findPage', name: '表单设计分页', type: 'F', parentId: FORM_MENU_ID, orderNum: 1 },
  { id: '01a288d4-2826-72be-8f38-ada7255bf760', key: 'sys.menu.lowcode.form.create', name: '表单设计新增', type: 'F', parentId: FORM_MENU_ID, orderNum: 2 },
  { id: '01a288d4-2826-72be-8f38-b383c5141316', key: 'sys.menu.lowcode.form.update', name: '表单设计编辑', type: 'F', parentId: FORM_MENU_ID, orderNum: 3 },
  { id: '01a288d4-2826-72be-8f38-b6d47b2e6f20', key: 'sys.menu.lowcode.form.remove', name: '表单设计删除', type: 'F', parentId: FORM_MENU_ID, orderNum: 4 },
];

/**
 * 可复用表单设计 + 审批模板关联表单（数据迁移）。
 *
 * 已有审批模板按 form_schema 补建低代码表单并回填 form_id；
 * 菜单按 menu_key 判重插入，仅授予管理员角色。
 */
export class Migration20261218110538 extends Migration {

  override name = 'Migration20261218110538';

  override async up(): Promise<void> {
    const templates = await this.execute(
      `select \`id\`, \`template_key\`, \`template_name\`, \`form_schema\` from \`sys_approval_template\` where \`is_delete\` = '0'`,
    ) as unknown as Array<{ id: string; template_key: string; template_name: string; form_schema: string }>;

    this.addSql(`create table \`sys_lowcode_form\` (\`id\` varchar(36) not null, \`create_by\` varchar(255) null, \`created_at\` datetime not null, \`update_by\` varchar(255) null, \`updated_at\` datetime not null, \`form_key\` varchar(64) not null, \`form_name\` varchar(64) not null, \`form_schema\` json not null, \`version\` int not null default 1, \`is_available\` enum('0','1') not null default '1', \`is_delete\` enum('0','1') not null default '0', \`remark\` varchar(255) null, primary key (\`id\`)) default character set utf8mb4 engine = InnoDB;`);
    this.addSql(`alter table \`sys_lowcode_form\` add unique \`sys_lowcode_form_form_key_unique\` (\`form_key\`);`);

    this.addSql(`alter table \`sys_approval_template\` add \`form_id\` varchar(255) null;`);
    this.addSql(`alter table \`sys_approval_template\` add index \`sys_approval_template_form_id_index\` (\`form_id\`);`);

    for (const menu of MENUS) {
      const isPage = menu.type === 'C';
      const columns = [
        '`id`', '`created_at`', '`updated_at`', '`menu_name`', '`menu_key`', '`menu_type`', '`order_num`',
        '`path`', '`component`', '`parent_id`', '`is_available`', '`is_delete`', '`is_cache`', '`is_frame`', '`is_visible`',
      ].join(', ');
      const parentExpr = menu.parentId
        ? `'${menu.parentId}'`
        : `(select p.\`id\` from \`sys_menu\` p where p.\`menu_key\` = 'sys.menu.lowcode')`;
      const values = [
        `'${menu.id}'`, 'NOW()', 'NOW()', `'${menu.name}'`, `'${menu.key}'`, `'${menu.type}'`, String(menu.orderNum),
        menu.path ? `'${menu.path}'` : 'NULL',
        menu.component ? `'${menu.component}'` : 'NULL',
        parentExpr,
        `'1'`, `'0'`,
        isPage ? `'0'` : 'NULL',
        isPage ? `'0'` : 'NULL',
        isPage ? `'1'` : 'NULL',
      ].join(', ');

      this.addSql(`insert into \`sys_menu\` (${columns}) select ${values} from dual where not exists (select 1 from \`sys_menu\` where \`menu_key\` = '${menu.key}');`);
    }

    const formMenuKeys = MENUS.map(menu => `'${menu.key}'`).join(', ');
    this.addSql(`insert ignore into \`rel_role_menu\` (\`role_id\`, \`menu_id\`) select r.\`id\`, m.\`id\` from \`sys_role\` r join \`sys_menu\` m on m.\`menu_key\` in (${formMenuKeys}) where r.\`role_key\` = 'sys.role.admin';`);

    for (const template of templates) {
      const formId = generateId();
      const formKey = `approval_${template.template_key}`.slice(0, 64);
      const formName = `${template.template_name}表单`.slice(0, 64);

      this.addSql(
        `insert ignore into \`sys_lowcode_form\` (\`id\`, \`created_at\`, \`updated_at\`, \`form_key\`, \`form_name\`, \`form_schema\`, \`version\`, \`is_available\`, \`is_delete\`, \`remark\`)`
        + ` values ('${formId}', now(), now(), ${sqlString(formKey)}, ${sqlString(formName)}, ${sqlString(template.form_schema)}, 1, '1', '0', '由审批模板迁移生成');`,
      );
      this.addSql(
        `update \`sys_approval_template\` set \`form_id\` = (select \`id\` from \`sys_lowcode_form\` where \`form_key\` = ${sqlString(formKey)} limit 1)`
        + ` where \`id\` = ${sqlString(template.id)} and \`form_id\` is null;`,
      );
    }
  }

  override down(): void | Promise<void> {
    const formMenuKeys = MENUS.map(menu => `'${menu.key}'`).join(', ');
    this.addSql(`delete rm from \`rel_role_menu\` rm join \`sys_menu\` m on m.\`id\` = rm.\`menu_id\` where m.\`menu_key\` in (${formMenuKeys});`);
    this.addSql(`delete from \`sys_menu\` where \`menu_key\` in (${formMenuKeys});`);
    this.addSql(`alter table \`sys_approval_template\` drop index \`sys_approval_template_form_id_index\`;`);
    this.addSql(`alter table \`sys_approval_template\` drop column \`form_id\`;`);
    this.addSql(`drop table if exists \`sys_lowcode_form\`;`);
  }

}
