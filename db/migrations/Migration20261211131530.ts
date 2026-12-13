import { Migration } from '@mikro-orm/migrations';

/** 历史库遗留的自引用 / 业务外键：存在才删除 */
const LEGACY_FOREIGN_KEYS = [
  { table: 'sys_dept', name: 'sys_dept_parent_id_sys_dept_id_fkey' },
  { table: 'sys_job_log', name: 'sys_job_log_job_id_foreign' },
  { table: 'sys_menu', name: 'sys_menu_parent_id_sys_menu_id_fkey' },
  { table: 'sys_notice_read', name: 'sys_notice_read_notice_id_foreign' },
  { table: 'sys_notice_read', name: 'sys_notice_read_user_id_foreign' },
  { table: 'sys_password_history', name: 'sys_password_history_user_id_foreign' },
  { table: 'sys_storage_file', name: 'sys_storage_file_owner_id_foreign' },
];

/** 历史库的复合唯一索引与冗余索引：存在才删除 */
const LEGACY_INDEXES = [
  { table: 'sys_config', name: 'sys_config_config_key_is_delete_unique' },
  { table: 'sys_dept', name: 'sys_dept_dept_key_is_delete_unique' },
  { table: 'sys_dept', name: 'sys_dept_parent_id_sys_dept_id_fkey' },
  { table: 'sys_dict_data', name: 'sys_dict_data_dict_type_dict_value_is_delete_unique' },
  { table: 'sys_dict_type', name: 'sys_dict_type_dict_type_is_delete_unique' },
  { table: 'sys_job', name: 'sys_job_is_delete_created_at_index' },
  { table: 'sys_login_log', name: 'sys_login_log_operate_time_index' },
  { table: 'sys_mail_log', name: 'sys_mail_log_created_at_index' },
  { table: 'sys_menu', name: 'sys_menu_menu_key_is_delete_unique' },
  { table: 'sys_menu', name: 'sys_menu_parent_id_sys_menu_id_fkey' },
  { table: 'sys_notice', name: 'sys_notice_is_delete_status_created_at_index' },
  { table: 'sys_oper_log', name: 'sys_oper_log_operate_time_index' },
  { table: 'sys_post', name: 'sys_post_post_key_is_delete_unique' },
  { table: 'sys_role', name: 'sys_role_role_key_is_delete_unique' },
  { table: 'sys_storage_file', name: 'sys_storage_file_created_at_index' },
  { table: 'sys_user', name: 'sys_user_email_is_delete_unique' },
  { table: 'sys_user', name: 'sys_user_user_name_is_delete_unique' },
];

/** 列类型对齐：MODIFY 语句重复执行无副作用，历史库与空库都直接执行 */
const COLUMN_ALIGNMENTS = [
  `alter table \`sys_dept\` modify \`parent_id\` varchar(255) null;`,
  `alter table \`sys_job_log\` modify \`job_id\` varchar(255) not null;`,
  `alter table \`sys_menu\` modify \`parent_id\` varchar(255) null;`,
  `alter table \`sys_notice_read\` modify \`notice_id\` varchar(255) not null;`,
  `alter table \`sys_notice_read\` modify \`user_id\` varchar(255) not null;`,
  `alter table \`sys_password_history\` modify \`user_id\` varchar(255) not null;`,
  `alter table \`sys_storage_file\` modify \`owner_id\` varchar(255) not null;`,
];

/** 当前实体要求的单列唯一索引与普通索引：不存在才创建，空库已由初始迁移建好 */
const CURRENT_INDEXES = [
  { table: 'sys_config', name: 'sys_config_config_key_unique', definition: 'unique `sys_config_config_key_unique` (`config_key`)' },
  { table: 'sys_dept', name: 'sys_dept_dept_key_unique', definition: 'unique `sys_dept_dept_key_unique` (`dept_key`)' },
  { table: 'sys_dict_data', name: 'sys_dict_data_dict_type_dict_value_unique', definition: 'unique `sys_dict_data_dict_type_dict_value_unique` (`dict_type`, `dict_value`)' },
  { table: 'sys_dict_type', name: 'sys_dict_type_dict_type_unique', definition: 'unique `sys_dict_type_dict_type_unique` (`dict_type`)' },
  { table: 'sys_job', name: 'sys_job_is_delete_index', definition: 'index `sys_job_is_delete_index` (`is_delete`)' },
  { table: 'sys_menu', name: 'sys_menu_menu_key_unique', definition: 'unique `sys_menu_menu_key_unique` (`menu_key`)' },
  { table: 'sys_post', name: 'sys_post_post_key_unique', definition: 'unique `sys_post_post_key_unique` (`post_key`)' },
  { table: 'sys_role', name: 'sys_role_role_key_unique', definition: 'unique `sys_role_role_key_unique` (`role_key`)' },
  { table: 'sys_user', name: 'sys_user_user_name_unique', definition: 'unique `sys_user_user_name_unique` (`user_name`)' },
  { table: 'sys_user', name: 'sys_user_email_unique', definition: 'unique `sys_user_email_unique` (`email`)' },
];

/**
 * 对账迁移：把历史库的表结构对齐到当前实体定义。
 *
 * 早先的库由另一套数据层生成，存在复合唯一索引（`xxx + is_delete`）、自引用外键、
 * 以及多余的 `created_at` / `operate_time` 索引；实体已改成单列唯一 + 普通索引，这里一次性对齐。
 *
 * 历史对象与目标对象都先查 information_schema 再操作：空库由初始迁移直接建出当前结构，
 * 本迁移不会重复删改，保证 `pnpm db:init` 可以完整跑通；历史库仍按原逻辑对齐。
 *
 * 注意：`nest_workflows_*` 与 `__drizzle_migrations` 不在 MikroORM 的实体范围里，
 * 生成器会把它们当成「多余的表」并生成 drop，这里已显式剔除——工作流表由
 * `@nestjs/workflows` 的 store 自行迁移，删掉会丢数据。
 */
export class Migration20261211131530 extends Migration {

  override name = 'Migration20261211131530';

  override async up(): Promise<void> {
    for (const item of LEGACY_FOREIGN_KEYS) {
      if (await this.hasForeignKey(item.table, item.name)) {
        this.addSql(`alter table \`${item.table}\` drop foreign key \`${item.name}\`;`);
      }
    }

    for (const item of LEGACY_INDEXES) {
      if (await this.hasIndex(item.table, item.name)) {
        this.addSql(`alter table \`${item.table}\` drop index \`${item.name}\`;`);
      }
    }

    for (const sql of COLUMN_ALIGNMENTS) {
      this.addSql(sql);
    }

    for (const item of CURRENT_INDEXES) {
      if (!(await this.hasIndex(item.table, item.name))) {
        this.addSql(`alter table \`${item.table}\` add ${item.definition};`);
      }
    }
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table \`sys_config\` drop index \`sys_config_config_key_unique\`;`);
    this.addSql(`alter table \`sys_config\` add unique \`sys_config_config_key_is_delete_unique\` (\`config_key\`, \`is_delete\`);`);

    this.addSql(`alter table \`sys_dept\` drop index \`sys_dept_dept_key_unique\`;`);
    this.addSql(`alter table \`sys_dept\` modify \`parent_id\` varchar(36) null;`);
    this.addSql(`alter table \`sys_dept\` add constraint \`sys_dept_parent_id_sys_dept_id_fkey\` foreign key (\`parent_id\`) references \`sys_dept\` (\`id\`) on update cascade on delete restrict;`);
    this.addSql(`alter table \`sys_dept\` add unique \`sys_dept_dept_key_is_delete_unique\` (\`dept_key\`, \`is_delete\`);`);
    this.addSql(`alter table \`sys_dept\` add index \`sys_dept_parent_id_sys_dept_id_fkey\` (\`parent_id\`);`);

    this.addSql(`alter table \`sys_dict_data\` drop index \`sys_dict_data_dict_type_dict_value_unique\`;`);
    this.addSql(`alter table \`sys_dict_data\` add unique \`sys_dict_data_dict_type_dict_value_is_delete_unique\` (\`dict_type\`, \`dict_value\`, \`is_delete\`);`);

    this.addSql(`alter table \`sys_dict_type\` drop index \`sys_dict_type_dict_type_unique\`;`);
    this.addSql(`alter table \`sys_dict_type\` add unique \`sys_dict_type_dict_type_is_delete_unique\` (\`dict_type\`, \`is_delete\`);`);

    this.addSql(`alter table \`sys_job\` drop index \`sys_job_is_delete_index\`;`);
    this.addSql(`alter table \`sys_job\` add index \`sys_job_is_delete_created_at_index\` (\`is_delete\`, \`created_at\`);`);

    this.addSql(`alter table \`sys_job_log\` modify \`job_id\` varchar(36) not null;`);
    this.addSql(`alter table \`sys_job_log\` add constraint \`sys_job_log_job_id_foreign\` foreign key (\`job_id\`) references \`sys_job\` (\`id\`) on update cascade on delete cascade;`);

    this.addSql(`alter table \`sys_login_log\` add index \`sys_login_log_operate_time_index\` (\`operate_time\`);`);

    this.addSql(`alter table \`sys_mail_log\` add index \`sys_mail_log_created_at_index\` (\`created_at\`);`);

    this.addSql(`alter table \`sys_menu\` drop index \`sys_menu_menu_key_unique\`;`);
    this.addSql(`alter table \`sys_menu\` modify \`parent_id\` varchar(36) null;`);
    this.addSql(`alter table \`sys_menu\` add constraint \`sys_menu_parent_id_sys_menu_id_fkey\` foreign key (\`parent_id\`) references \`sys_menu\` (\`id\`) on update cascade on delete restrict;`);
    this.addSql(`alter table \`sys_menu\` add unique \`sys_menu_menu_key_is_delete_unique\` (\`menu_key\`, \`is_delete\`);`);
    this.addSql(`alter table \`sys_menu\` add index \`sys_menu_parent_id_sys_menu_id_fkey\` (\`parent_id\`);`);

    this.addSql(`alter table \`sys_notice\` add index \`sys_notice_is_delete_status_created_at_index\` (\`is_delete\`, \`status\`, \`created_at\`);`);

    this.addSql(`alter table \`sys_notice_read\` modify \`user_id\` varchar(36) not null;`);
    this.addSql(`alter table \`sys_notice_read\` modify \`notice_id\` varchar(36) not null;`);
    this.addSql(`alter table \`sys_notice_read\` add constraint \`sys_notice_read_notice_id_foreign\` foreign key (\`notice_id\`) references \`sys_notice\` (\`id\`) on update cascade on delete cascade;`);
    this.addSql(`alter table \`sys_notice_read\` add constraint \`sys_notice_read_user_id_foreign\` foreign key (\`user_id\`) references \`sys_user\` (\`id\`) on update cascade on delete cascade;`);

    this.addSql(`alter table \`sys_oper_log\` add index \`sys_oper_log_operate_time_index\` (\`operate_time\`);`);

    this.addSql(`alter table \`sys_password_history\` modify \`user_id\` varchar(36) not null;`);
    this.addSql(`alter table \`sys_password_history\` add constraint \`sys_password_history_user_id_foreign\` foreign key (\`user_id\`) references \`sys_user\` (\`id\`) on update cascade on delete cascade;`);

    this.addSql(`alter table \`sys_post\` drop index \`sys_post_post_key_unique\`;`);
    this.addSql(`alter table \`sys_post\` add unique \`sys_post_post_key_is_delete_unique\` (\`post_key\`, \`is_delete\`);`);

    this.addSql(`alter table \`sys_role\` drop index \`sys_role_role_key_unique\`;`);
    this.addSql(`alter table \`sys_role\` add unique \`sys_role_role_key_is_delete_unique\` (\`role_key\`, \`is_delete\`);`);

    this.addSql(`alter table \`sys_storage_file\` modify \`owner_id\` varchar(36) not null;`);
    this.addSql(`alter table \`sys_storage_file\` add constraint \`sys_storage_file_owner_id_foreign\` foreign key (\`owner_id\`) references \`sys_user\` (\`id\`) on update cascade on delete cascade;`);
    this.addSql(`alter table \`sys_storage_file\` add index \`sys_storage_file_created_at_index\` (\`created_at\`);`);

    this.addSql(`alter table \`sys_user\` drop index \`sys_user_user_name_unique\`;`);
    this.addSql(`alter table \`sys_user\` drop index \`sys_user_email_unique\`;`);
    this.addSql(`alter table \`sys_user\` add unique \`sys_user_email_is_delete_unique\` (\`email\`, \`is_delete\`);`);
    this.addSql(`alter table \`sys_user\` add unique \`sys_user_user_name_is_delete_unique\` (\`user_name\`, \`is_delete\`);`);
  }

  /** 外键是否存在：历史库有、空库没有，按实际情况决定是否删除 */
  private async hasForeignKey(tableName: string, constraintName: string): Promise<boolean> {
    const rows = await this.execute(
      `select count(*) as count from information_schema.table_constraints`
      + ` where constraint_schema = database() and table_name = ? and constraint_name = ? and constraint_type = 'FOREIGN KEY'`,
      [tableName, constraintName],
    ) as unknown as Array<{ count: number | string }>;

    return Number(rows[0]?.count ?? 0) > 0;
  }

  /** 索引是否存在：删除历史索引与创建目标索引共用 */
  private async hasIndex(tableName: string, indexName: string): Promise<boolean> {
    const rows = await this.execute(
      `select count(*) as count from information_schema.statistics`
      + ` where table_schema = database() and table_name = ? and index_name = ?`,
      [tableName, indexName],
    ) as unknown as Array<{ count: number | string }>;

    return Number(rows[0]?.count ?? 0) > 0;
  }

}
