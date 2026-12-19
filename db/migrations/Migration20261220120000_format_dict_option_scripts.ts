import { Migration } from '@mikro-orm/migrations';

const DICT_OPTION_APIS = [
  {
    apiKey: 'leaveTypeOptions',
    apiName: '请假类型选项',
    dictType: 'leave_type',
  },
  {
    apiKey: 'expenseTypeOptions',
    apiName: '费用类型选项',
    dictType: 'expense_type',
  },
  {
    apiKey: 'sealTypeOptions',
    apiName: '印章类型选项',
    dictType: 'seal_type',
  },
  {
    apiKey: 'permissionTypeOptions',
    apiName: '权限类型选项',
    dictType: 'permission_type',
  },
];

function toSqlString(value: string) {
  return value.replaceAll('\\', '\\\\').replaceAll("'", "''");
}

function buildApiConfigSql(apiKey: string, apiName: string, dictType: string, formatted: boolean) {
  const requestScript = formatted
    ? [
        'return {',
        '  url: \'/api/system/dict/type/findByKey\',',
        '  method: \'GET\',',
        '  params: {',
        `    dictType: '${dictType}',`,
        '  },',
        '}',
      ].join('\n')
    : `return { url: '/api/system/dict/type/findByKey', method: 'GET', params: { dictType: '${dictType}' } }`
  const responseScript = formatted
    ? [
        'const list = Array.isArray(res) ? res : []',
        '',
        'return list.map(item => ({',
        '  label: item.dictLabel ?? item.dictValue,',
        '  value: item.dictValue,',
        '}))',
      ].join('\n')
    : 'const list = Array.isArray(res) ? res : []; return list.map(item => ({ label: item.dictLabel ?? item.dictValue, value: item.dictValue }))'

  return toSqlString(JSON.stringify({
    apis: [
      {
        key: apiKey,
        name: apiName,
        description: `远程读取字典 ${dictType}`,
        requestScript,
        responseScript,
      },
    ],
  }));
}

/** 字典选项接口脚本改为多行格式，提升编辑器可读性 */
export class Migration20261220120000_format_dict_option_scripts extends Migration {

  override name = 'Migration20261220120000_format_dict_option_scripts';

  override up(): void | Promise<void> {
    this.updateScripts(true);
  }

  override down(): void | Promise<void> {
    this.updateScripts(false);
  }

  private updateScripts(formatted: boolean) {
    for (const item of DICT_OPTION_APIS) {
      const apiConfigSql = buildApiConfigSql(item.apiKey, item.apiName, item.dictType, formatted)

      this.addSql(
        `update \`sys_lowcode_form\` set \`api_config\` = '${apiConfigSql}'`
        + ` where json_unquote(json_extract(\`api_config\`, '$.apis[0].key')) = '${item.apiKey}';`,
      );
      this.addSql(
        `update \`sys_approval_template\` set \`api_config\` = '${apiConfigSql}'`
        + ` where json_unquote(json_extract(\`api_config\`, '$.apis[0].key')) = '${item.apiKey}';`,
      );
    }
  }

}
