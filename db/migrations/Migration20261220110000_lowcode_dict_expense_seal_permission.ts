import { Migration } from '@mikro-orm/migrations';

const DICTS = [
  {
    dictType: 'expense_type',
    dictName: '费用类型',
    typeId: 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c80',
    items: [
      { id: 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c81', label: '差旅费', value: 'travel' },
      { id: 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c82', label: '办公费', value: 'office' },
      { id: 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c83', label: '招待费', value: 'entertainment' },
      { id: 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c84', label: '交通费', value: 'traffic' },
      { id: 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c85', label: '其他', value: 'other' },
    ],
  },
  {
    dictType: 'seal_type',
    dictName: '印章类型',
    typeId: 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c86',
    items: [
      { id: 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c87', label: '公章', value: 'official' },
      { id: 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c88', label: '合同章', value: 'contract' },
      { id: 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c89', label: '财务章', value: 'finance' },
      { id: 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c8a', label: '法人章', value: 'legal' },
      { id: 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c8b', label: '人事章', value: 'hr' },
    ],
  },
  {
    dictType: 'permission_type',
    dictName: '权限类型',
    typeId: 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c8c',
    items: [
      { id: 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c8d', label: '账号开通', value: 'account' },
      { id: 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c8e', label: '权限变更', value: 'change' },
      { id: 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c8f', label: '权限回收', value: 'revoke' },
    ],
  },
];

const TARGETS = [
  {
    dictType: 'expense_type',
    apiKey: 'expenseTypeOptions',
    apiName: '费用类型选项',
    formKey: 'approval_expense-reimbursement',
    templateKey: 'expense-reimbursement',
    field: 'expenseType',
    widgetIndex: 0,
  },
  {
    dictType: 'seal_type',
    apiKey: 'sealTypeOptions',
    apiName: '印章类型选项',
    formKey: 'approval_seal-request',
    templateKey: 'seal-request',
    field: 'sealType',
    widgetIndex: 0,
  },
  {
    dictType: 'permission_type',
    apiKey: 'permissionTypeOptions',
    apiName: '权限类型选项',
    formKey: 'approval_it-permission',
    templateKey: 'it-permission',
    field: 'permissionType',
    widgetIndex: 1,
  },
];

function toSqlString(value: string) {
  return value.replaceAll("'", "''");
}

function buildApiConfigSql(dictType: string, apiKey: string, apiName: string) {
  return toSqlString(JSON.stringify({
    apis: [
      {
        key: apiKey,
        name: apiName,
        description: `远程读取字典 ${dictType}`,
        requestScript: `return { url: '/api/system/dict/type/findByKey', method: 'GET', params: { dictType: '${dictType}' } }`,
        responseScript: 'const list = Array.isArray(res) ? res : []; return list.map(item => ({ label: item.dictLabel ?? item.dictValue, value: item.dictValue }))',
      },
    ],
  }));
}

/** 费用类型、印章类型、权限类型改为字典数据，对应表单与审批模板下拉改为接口获取 */
export class Migration20261220110000_lowcode_dict_expense_seal_permission extends Migration {

  override name = 'Migration20261220110000_lowcode_dict_expense_seal_permission';

  override up(): void | Promise<void> {
    for (const dict of DICTS) {
      this.addSql(
        `insert into \`sys_dict_type\` (\`id\`, \`created_at\`, \`updated_at\`, \`dict_name\`, \`dict_type\`, \`is_available\`, \`is_delete\`)`
        + ` select '${dict.typeId}', now(), now(), '${dict.dictName}', '${dict.dictType}', '1', '0'`
        + ` where not exists (select 1 from \`sys_dict_type\` where \`dict_type\` = '${dict.dictType}');`,
      );

      for (const item of dict.items) {
        this.addSql(
          `insert into \`sys_dict_data\` (\`id\`, \`created_at\`, \`updated_at\`, \`dict_label\`, \`dict_value\`, \`dict_type\`, \`is_available\`, \`is_delete\`)`
          + ` select '${item.id}', now(), now(), '${item.label}', '${item.value}', '${dict.dictType}', '1', '0'`
          + ` where not exists (select 1 from \`sys_dict_data\` where \`dict_type\` = '${dict.dictType}' and \`dict_value\` = '${item.value}');`,
        );
      }
    }

    for (const target of TARGETS) {
      const apiConfigSql = buildApiConfigSql(target.dictType, target.apiKey, target.apiName)

      this.addSql(
        `update \`sys_lowcode_form\` set`
        + ` \`api_config\` = '${apiConfigSql}',`
        + ` \`form_schema\` = json_set(\`form_schema\`, '$.widgetData[${target.widgetIndex}].options.optionsSource', 'api', '$.widgetData[${target.widgetIndex}].options.optionsApiKey', '${target.apiKey}')`
        + ` where \`form_key\` = '${target.formKey}'`
        + ` and json_unquote(json_extract(\`form_schema\`, '$.widgetData[${target.widgetIndex}].field')) = '${target.field}';`,
      );

      this.addSql(
        `update \`sys_approval_template\` set`
        + ` \`api_config\` = '${apiConfigSql}',`
        + ` \`form_schema\` = json_set(\`form_schema\`, '$.widgetData[${target.widgetIndex}].options.optionsSource', 'api', '$.widgetData[${target.widgetIndex}].options.optionsApiKey', '${target.apiKey}')`
        + ` where \`template_key\` = '${target.templateKey}'`
        + ` and json_unquote(json_extract(\`form_schema\`, '$.widgetData[${target.widgetIndex}].field')) = '${target.field}';`,
      );
    }
  }

  override down(): void | Promise<void> {
    for (const target of TARGETS) {
      this.addSql(
        `update \`sys_lowcode_form\` set \`api_config\` = null,`
        + ` \`form_schema\` = json_set(\`form_schema\`, '$.widgetData[${target.widgetIndex}].options.optionsSource', 'static', '$.widgetData[${target.widgetIndex}].options.optionsApiKey', '')`
        + ` where \`form_key\` = '${target.formKey}';`,
      );
      this.addSql(
        `update \`sys_approval_template\` set \`api_config\` = null,`
        + ` \`form_schema\` = json_set(\`form_schema\`, '$.widgetData[${target.widgetIndex}].options.optionsSource', 'static', '$.widgetData[${target.widgetIndex}].options.optionsApiKey', '')`
        + ` where \`template_key\` = '${target.templateKey}';`,
      );
    }

    for (const dict of DICTS) {
      this.addSql(`delete from \`sys_dict_data\` where \`dict_type\` = '${dict.dictType}';`);
      this.addSql(`delete from \`sys_dict_type\` where \`dict_type\` = '${dict.dictType}';`);
    }
  }

}
