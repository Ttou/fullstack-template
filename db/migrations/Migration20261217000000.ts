import { Migration } from '@mikro-orm/migrations';

/** 审批模块已移除，历史数据迁移保留为空操作 */
export class Migration20261217000000 extends Migration {

  override name = 'Migration20261217000000';

  override up(): void | Promise<void> {}

  override down(): void | Promise<void> {}

}
