import { Migration } from '@mikro-orm/migrations';

/** 弹窗配置由单弹窗升级为弹窗列表，并为登录日志绑定登录详情弹窗 */
export class Migration20261220170000_lowcode_dialog_list extends Migration {

  override name = 'Migration20261220170000_lowcode_dialog_list';

  override up(): void | Promise<void> {
    this.addSql(
      `update \`sys_lowcode_design\` set \`dialog_config\` = json_object('dialogs', json_array(json_object(`
      + ` 'key', 'dialog1',`
      + ` 'name', coalesce(nullif(json_unquote(json_extract(\`dialog_config\`, '$.title')), ''), '弹窗1'),`
      + ` 'type', coalesce(nullif(json_unquote(json_extract(\`dialog_config\`, '$.type')), ''), 'dialog'),`
      + ` 'title', coalesce(json_unquote(json_extract(\`dialog_config\`, '$.title')), ''),`
      + ` 'width', cast(coalesce(json_unquote(json_extract(\`dialog_config\`, '$.width')), '720') as unsigned),`
      + ` 'schema', json_extract(\`dialog_config\`, '$.schema')`
      + ` )))`
      + ` where \`dialog_config\` is not null`
      + ` and json_extract(\`dialog_config\`, '$.schema') is not null`
      + ` and json_extract(\`dialog_config\`, '$.dialogs') is null;`,
    );

    this.addSql(
      `update \`sys_lowcode_design\` set`
      + ` \`dialog_config\` = json_set(\`dialog_config\`, '$.dialogs[0].key', 'loginDetail', '$.dialogs[0].name', '登录详情'),`
      + ` \`list_schema\` = case`
      + `   when json_unquote(json_extract(\`list_schema\`, '$.formConfig.actionButtonList[0].code')) = 'LowcodeDialogAction'`
      + `   then json_set(\`list_schema\`, '$.formConfig.actionButtonList[0].dialogKey', 'loginDetail')`
      + `   else \`list_schema\` end`
      + ` where \`design_key\` = 'login-log';`,
    );
  }

  override down(): void | Promise<void> {
    this.addSql(
      `update \`sys_lowcode_design\` set`
      + ` \`list_schema\` = json_remove(\`list_schema\`, '$.formConfig.actionButtonList[0].dialogKey')`
      + ` where \`design_key\` = 'login-log';`,
    );
    this.addSql(
      `update \`sys_lowcode_design\` set \`dialog_config\` = json_remove(json_extract(\`dialog_config\`, '$.dialogs[0]'), '$.key', '$.name')`
      + ` where \`dialog_config\` is not null and json_extract(\`dialog_config\`, '$.dialogs') is not null;`,
    );
  }

}
