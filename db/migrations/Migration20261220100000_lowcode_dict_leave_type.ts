import { Migration } from '@mikro-orm/migrations';

const LEAVE_TYPE_DICT = 'leave_type';
const LEAVE_TYPE_DICT_TYPE_ID = 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c70';
const LEAVE_TYPE_DICT_ITEMS = [
  { id: 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c71', label: '事假', value: 'personal' },
  { id: 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c72', label: '病假', value: 'sick' },
  { id: 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c73', label: '年假', value: 'annual' },
  { id: 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c74', label: '调休', value: 'compensatory' },
  { id: 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c75', label: '婚假', value: 'marriage' },
  { id: 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c76', label: '产假', value: 'maternity' },
];

const LEAVE_TYPE_API_CONFIG = {
  apis: [
    {
      key: 'leaveTypeOptions',
      name: '请假类型选项',
      description: '远程读取字典 leave_type',
      requestScript: "return { url: '/api/system/dict/type/findByKey', method: 'GET', params: { dictType: 'leave_type' } }",
      responseScript: "const list = Array.isArray(res) ? res : []; return list.map(item => ({ label: item.dictLabel ?? item.dictValue, value: item.dictValue }))",
    },
  ],
};

function toSqlString(value: string) {
  return value.replaceAll("'", "''");
}

/** 请假类型改为字典数据，表单与审批模板的下拉改为接口获取 */
export class Migration20261220100000_lowcode_dict_leave_type extends Migration {

  override name = 'Migration20261220100000_lowcode_dict_leave_type';

  override up(): void | Promise<void> {
    this.addSql(`alter table \`sys_approval_template\` add \`api_config\` json null;`);

    this.addSql(
      `insert into \`sys_dict_type\` (\`id\`, \`created_at\`, \`updated_at\`, \`dict_name\`, \`dict_type\`, \`is_available\`, \`is_delete\`)`
      + ` select '${LEAVE_TYPE_DICT_TYPE_ID}', now(), now(), '请假类型', '${LEAVE_TYPE_DICT}', '1', '0'`
      + ` where not exists (select 1 from \`sys_dict_type\` where \`dict_type\` = '${LEAVE_TYPE_DICT}');`,
    );

    for (const item of LEAVE_TYPE_DICT_ITEMS) {
      this.addSql(
        `insert into \`sys_dict_data\` (\`id\`, \`created_at\`, \`updated_at\`, \`dict_label\`, \`dict_value\`, \`dict_type\`, \`is_available\`, \`is_delete\`)`
        + ` select '${item.id}', now(), now(), '${item.label}', '${item.value}', '${LEAVE_TYPE_DICT}', '1', '0'`
        + ` where not exists (select 1 from \`sys_dict_data\` where \`dict_type\` = '${LEAVE_TYPE_DICT}' and \`dict_value\` = '${item.value}');`,
      );
    }

    const apiConfigSql = toSqlString(JSON.stringify(LEAVE_TYPE_API_CONFIG));

    this.addSql(
      `update \`sys_lowcode_form\` set`
      + ` \`api_config\` = '${apiConfigSql}',`
      + ` \`form_schema\` = json_set(\`form_schema\`, '$.widgetData[0].options.optionsSource', 'api', '$.widgetData[0].options.optionsApiKey', 'leaveTypeOptions')`
      + ` where \`form_key\` = 'approval_leave-request'`
      + ` and json_unquote(json_extract(\`form_schema\`, '$.widgetData[0].field')) = 'leaveType';`,
    );

    this.addSql(
      `update \`sys_approval_template\` set`
      + ` \`api_config\` = '${apiConfigSql}',`
      + ` \`form_schema\` = json_set(\`form_schema\`, '$.widgetData[0].options.optionsSource', 'api', '$.widgetData[0].options.optionsApiKey', 'leaveTypeOptions')`
      + ` where \`template_key\` = 'leave-request'`
      + ` and json_unquote(json_extract(\`form_schema\`, '$.widgetData[0].field')) = 'leaveType';`,
    );
  }

  override down(): void | Promise<void> {
    this.addSql(
      `update \`sys_lowcode_form\` set \`api_config\` = null,`
      + ` \`form_schema\` = json_set(\`form_schema\`, '$.widgetData[0].options.optionsSource', 'static', '$.widgetData[0].options.optionsApiKey', '')`
      + ` where \`form_key\` = 'approval_leave-request';`,
    );
    this.addSql(
      `update \`sys_approval_template\` set \`api_config\` = null,`
      + ` \`form_schema\` = json_set(\`form_schema\`, '$.widgetData[0].options.optionsSource', 'static', '$.widgetData[0].options.optionsApiKey', '')`
      + ` where \`template_key\` = 'leave-request';`,
    );
    this.addSql(`delete from \`sys_dict_data\` where \`dict_type\` = '${LEAVE_TYPE_DICT}';`);
    this.addSql(`delete from \`sys_dict_type\` where \`dict_type\` = '${LEAVE_TYPE_DICT}';`);
    this.addSql(`alter table \`sys_approval_template\` drop column \`api_config\`;`);
  }

}
