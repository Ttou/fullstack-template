import { Migration } from '@mikro-orm/migrations';

/**
 * 审批模块枚举修正：
 * - 恢复 sys_approval_log.action 的 SKIP_NODE（被后续加签迁移覆盖丢失）；
 * - 统一 sys_approval_task.is_added_signer 为 YesOrNoEnum 的 '0'/'1' 并回填历史 YES/NO 数据。
 */
export class Migration20261218120000 extends Migration {

  override name = 'Migration20261218120000';

  override up(): void | Promise<void> {
    this.addSql(`alter table \`sys_approval_log\` modify \`action\` enum('SUBMIT','APPROVE','REJECT','CANCEL','TRANSFER','CC','ADD_SIGNER','SKIP_NODE') not null;`);

    this.addSql(`alter table \`sys_approval_task\` modify \`is_added_signer\` enum('YES','NO','0','1') not null default 'NO';`);
    this.addSql(`update \`sys_approval_task\` set \`is_added_signer\` = case when \`is_added_signer\` in ('YES', '1') then '1' else '0' end;`);
    this.addSql(`alter table \`sys_approval_task\` modify \`is_added_signer\` enum('0','1') not null default '0';`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table \`sys_approval_task\` modify \`is_added_signer\` enum('YES','NO','0','1') not null default '0';`);
    this.addSql(`update \`sys_approval_task\` set \`is_added_signer\` = case when \`is_added_signer\` = '1' then 'YES' else 'NO' end;`);
    this.addSql(`alter table \`sys_approval_task\` modify \`is_added_signer\` enum('YES','NO') not null default 'NO';`);
    this.addSql(`alter table \`sys_approval_log\` modify \`action\` enum('SUBMIT','APPROVE','REJECT','CANCEL','TRANSFER','CC','ADD_SIGNER') not null;`);
  }

}
