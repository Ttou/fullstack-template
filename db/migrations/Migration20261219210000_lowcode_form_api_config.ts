import { Migration } from '@mikro-orm/migrations';

export class Migration20261219210000_lowcode_form_api_config extends Migration {

  override name = 'Migration20261219210000_lowcode_form_api_config';

  override up(): void | Promise<void> {
    this.addSql(`alter table \`sys_lowcode_form\` add \`api_config\` json null;`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table \`sys_lowcode_form\` drop column \`api_config\`;`);
  }

}
