import { Migration } from '@mikro-orm/migrations';

export class Migration20261219135226_lowcode_design_api_config extends Migration {

  override name = 'Migration20261219135226_lowcode_design_api_config';

  override up(): void | Promise<void> {
    this.addSql(`alter table \`sys_lowcode_design\` add \`api_config\` json null;`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table \`sys_lowcode_design\` drop column \`api_config\`;`);
  }

}
