import { Migration } from '@mikro-orm/migrations';

function toSqlString(value: string) {
  return value.replaceAll('\\', '\\\\').replaceAll("'", "''");
}

function createDialogWidget(
  id: number,
  field: string,
  title: string,
  name: string,
  options: Record<string, unknown>,
) {
  return {
    id,
    field,
    title,
    name,
    required: false,
    hidden: false,
    options,
    model: {
      update: false,
      value: null,
    },
    children: [],
  };
}

const LOGIN_LOG_DIALOG_CONFIG = {
  type: 'dialog',
  title: '登录详情',
  width: 800,
  schema: {
    formConfig: {},
    widgetData: [
      createDialogWidget(1, 'ip', '请求IP', 'LowcodeInput', { placeholder: '请输入请求IP', maxlength: 64 }),
      createDialogWidget(2, 'location', '请求地点', 'LowcodeInput', { placeholder: '请输入请求地点', maxlength: 64 }),
      createDialogWidget(3, 'status', '请求状态', 'LowcodeInput', { placeholder: '请输入请求状态', maxlength: 16 }),
      createDialogWidget(4, 'userName', '登录人账号', 'LowcodeInput', { placeholder: '请输入登录人账号', maxlength: 64 }),
      createDialogWidget(5, 'operateTime', '操作时间', 'LowcodeDate', { placeholder: '请选择操作时间', dateType: 'datetime' }),
      createDialogWidget(6, 'costTime', '耗时(ms)', 'LowcodeNumber', { placeholder: '请输入耗时', step: 1 }),
      createDialogWidget(7, 'errorMsg', '错误信息', 'LowcodeTextarea', { placeholder: '请输入错误信息', maxlength: 500 }),
      createDialogWidget(8, 'userAgent', '用户代理', 'LowcodeTextarea', { placeholder: '请输入用户代理', maxlength: 1000 }),
      createDialogWidget(9, 'token', '登录密钥', 'LowcodeTextarea', { placeholder: '请输入登录密钥', maxlength: 2000 }),
    ],
  },
};

/** 登录日志行操作「详情」改为打开设计弹窗，并配置登录详情弹窗内容 */
export class Migration20261220160000_lowcode_login_log_dialog extends Migration {

  override name = 'Migration20261220160000_lowcode_login_log_dialog';

  override up(): void | Promise<void> {
    const dialogConfigSql = toSqlString(JSON.stringify(LOGIN_LOG_DIALOG_CONFIG));

    this.addSql(
      `update \`sys_lowcode_design\` set`
      + ` \`dialog_config\` = '${dialogConfigSql}',`
      + ` \`list_schema\` = json_set(\`list_schema\`,`
      + ` '$.formConfig.actionButtonList[0].code', 'LowcodeDialogAction',`
      + ` '$.formConfig.actionButtonList[0].name', '详情',`
      + ` '$.formConfig.actionButtonList[0].status', 'primary')`
      + ` where \`design_key\` = 'login-log';`,
    );
  }

  override down(): void | Promise<void> {
    this.addSql(
      `update \`sys_lowcode_design\` set`
      + ` \`dialog_config\` = null,`
      + ` \`list_schema\` = json_set(\`list_schema\`,`
      + ` '$.formConfig.actionButtonList[0].code', 'LowcodeDetailAction')`
      + ` where \`design_key\` = 'login-log';`,
    );
  }

}
