import { Migration } from '@mikro-orm/migrations';

/** 清理审批与低代码模块关联的配置和字典数据 */
export class Migration20261221010000_cleanup_approval_lowcode_data extends Migration {

  override name = 'Migration20261221010000_cleanup_approval_lowcode_data';

  override up(): void | Promise<void> {
    this.addSql(`delete from \`sys_config\` where \`config_key\` like 'sys.approval.%';`);
    this.addSql(
      `delete from \`sys_dict_data\` where \`dict_type\` in ('approval_category', 'leave_type', 'expense_type', 'seal_type', 'permission_type');`,
    );
    this.addSql(
      `delete from \`sys_dict_type\` where \`dict_type\` in ('approval_category', 'leave_type', 'expense_type', 'seal_type', 'permission_type');`,
    );
  }

  override down(): void | Promise<void> {
    // 关联数据随模块移除，不恢复
  }

}
