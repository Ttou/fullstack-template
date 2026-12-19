import { Migration } from '@mikro-orm/migrations';

export class Migration20261220150000_lowcode_dialog_config extends Migration {

  override name = 'Migration20261220150000_lowcode_dialog_config';

  override up(): void | Promise<void> {
    this.addSql(`alter table \`sys_lowcode_design\` add \`dialog_config\` json null;`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table \`sys_lowcode_design\` drop column \`dialog_config\`;`);
  }

}
