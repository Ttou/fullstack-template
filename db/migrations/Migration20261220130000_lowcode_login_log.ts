import { Migration } from '@mikro-orm/migrations';

const LOGIN_LOG_DESIGN_ID = 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c90';
const EXAMPLE_MENU_KEY = 'sys.menu.lowcode.example';
const LOGIN_LOG_MENU_KEY = 'sys.menu.monitor.loginLog';

function toSqlString(value: string) {
  return value.replaceAll('\\', '\\\\').replaceAll("'", "''");
}

function createWidget(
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

const LOGIN_LOG_FORM_SCHEMA = {
  formConfig: {},
  widgetData: [
    createWidget(1, 'ip', '请求IP', 'LowcodeInput', { placeholder: '请输入请求IP', maxlength: 64 }),
    createWidget(2, 'location', '请求地点', 'LowcodeInput', { placeholder: '请输入请求地点', maxlength: 64 }),
    createWidget(3, 'status', '请求状态', 'LowcodeInput', { placeholder: '请输入请求状态', maxlength: 16 }),
    createWidget(4, 'userName', '登录人账号', 'LowcodeInput', { placeholder: '请输入登录人账号', maxlength: 64 }),
    createWidget(5, 'operateTime', '操作时间', 'LowcodeDate', { placeholder: '请选择操作时间', dateType: 'datetime' }),
    createWidget(6, 'costTime', '耗时(ms)', 'LowcodeNumber', { placeholder: '请输入耗时', step: 1 }),
    createWidget(7, 'errorMsg', '错误信息', 'LowcodeTextarea', { placeholder: '请输入错误信息', maxlength: 500 }),
    createWidget(8, 'userAgent', '用户代理', 'LowcodeTextarea', { placeholder: '请输入用户代理', maxlength: 1000 }),
    createWidget(9, 'token', '登录密钥', 'LowcodeTextarea', { placeholder: '请输入登录密钥', maxlength: 2000 }),
  ],
};

const LOGIN_LOG_LIST_SCHEMA = {
  formConfig: {
    listView: { enabled: true },
    ganttView: { enabled: false },
    chartView: { enabled: false },
    autoFoldFilter: false,
    showCheckbox: true,
    showSeq: true,
    showStatistics: false,
    mobileDefaultView: 'list',
    pcDefaultView: 'list',
    actionButtonList: [
      {
        name: '详情',
        icon: '',
        type: '',
        classify: 'cellButton',
        status: '',
        code: 'LowcodeDetailAction',
        permissionCode: '',
      },
      {
        name: '删除',
        icon: '',
        type: 'custom',
        classify: 'cellButton',
        status: 'danger',
        code: 'api:loginLogRemove',
        permissionCode: 'sys.menu.monitor.loginLog.remove',
        apiKey: 'loginLogRemove',
        confirmText: '确定删除这条登录日志吗？',
      },
    ],
  },
  searchItems: [
    {
      field: 'userName',
      title: '登录人账号',
      folding: false,
      itemRender: {
        name: 'LowcodeInput',
        props: { placeholder: '请输入登录人账号' },
      },
    },
    {
      field: 'operateTime',
      title: '操作日期',
      folding: false,
      itemRender: {
        name: 'LowcodeDate',
        props: { placeholder: '请选择操作日期', dateType: 'date' },
      },
    },
  ],
  listColumns: [
    { field: 'ip', title: '请求IP', visible: true, width: 130, cellRender: { name: 'LowcodeInput' } },
    { field: 'location', title: '请求地点', visible: true, width: 130, cellRender: { name: 'LowcodeInput' } },
    { field: 'status', title: '请求状态', visible: true, width: 100, cellRender: { name: 'LowcodeInput' } },
    { field: 'userName', title: '登录人账号', visible: true, width: 140, cellRender: { name: 'LowcodeInput' } },
    { field: 'operateTime', title: '操作时间', visible: true, width: 180, cellRender: { name: 'LowcodeDate' } },
    { field: 'costTime', title: '耗时(ms)', visible: true, width: 110, cellRender: { name: 'LowcodeNumber' } },
    { field: 'errorMsg', title: '错误信息', visible: false, width: 160, cellRender: { name: 'LowcodeTextarea' } },
    { field: 'userAgent', title: '用户代理', visible: false, width: 200, cellRender: { name: 'LowcodeTextarea' } },
    { field: 'token', title: '登录密钥', visible: false, width: 200, cellRender: { name: 'LowcodeTextarea' } },
  ],
  dataApiKey: 'loginLogList',
  toolbarButtons: [
    {
      code: 'api:loginLogRemove',
      name: '批量删除',
      icon: 'ep:delete',
      type: 'danger',
      permissionCode: 'sys.menu.monitor.loginLog.remove',
      apiKey: 'loginLogRemove',
      confirmText: '确定删除选中的 {count} 条日志吗？',
    },
    {
      code: 'api:loginLogClear',
      name: '清空',
      icon: 'ep:delete-filled',
      type: 'danger',
      plain: true,
      permissionCode: 'sys.menu.monitor.loginLog.clear',
      apiKey: 'loginLogClear',
      confirmText: '确定清空全部日志吗？清空后不可恢复',
    },
    {
      code: 'api:loginLogExport',
      name: '导出',
      icon: 'ep:download',
      type: 'success',
      permissionCode: 'sys.menu.monitor.loginLog.export',
      apiKey: 'loginLogExport',
      confirmText: '确定要导出吗？',
    },
  ],
};

const LOGIN_LOG_API_CONFIG = {
  apis: [
    {
      key: 'loginLogList',
      name: '登录日志列表',
      description: '分页查询登录日志，按日期范围过滤',
      requestScript: [
        'return {',
        "  url: '/api/monitor/login-log/findPage',",
        "  method: 'POST',",
        '  data: {',
        '    page: ctx.page,',
        '    pageSize: ctx.pageSize,',
        '    userName: ctx.params?.userName,',
        "    beginTime: ctx.params?.operateTime ? ctx.params.operateTime + ' 00:00:00' : undefined,",
        "    endTime: ctx.params?.operateTime ? ctx.params.operateTime + ' 23:59:59' : undefined,",
        '  },',
        '}',
      ].join('\n'),
      responseScript: [
        'const list = Array.isArray(res?.data) ? res.data : []',
        "const pad = value => String(value).padStart(2, '0')",
        'const formatTime = value => {',
        '  const date = new Date(value)',
        '  if (Number.isNaN(date.getTime())) return value',
        "  return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes()) + ':' + pad(date.getSeconds())",
        '}',
        'return {',
        '  data: list.map(item => ({',
        '    ...item,',
        '    operateTime: formatTime(item.operateTime),',
        '  })),',
        '  total: Number(res?.total ?? list.length),',
        '}',
      ].join('\n'),
    },
    {
      key: 'loginLogRemove',
      name: '删除登录日志',
      description: '按选中记录 ID 批量删除登录日志',
      requestScript: [
        'return {',
        "  url: '/api/monitor/login-log/remove',",
        "  method: 'DELETE',",
        '  data: {',
        '    ids: ctx.ids || [],',
        '  },',
        '}',
      ].join('\n'),
      responseScript: "return '删除成功'",
    },
    {
      key: 'loginLogClear',
      name: '清空登录日志',
      description: '清空全部登录日志',
      requestScript: [
        'return {',
        "  url: '/api/monitor/login-log/clear',",
        "  method: 'DELETE',",
        '}',
      ].join('\n'),
      responseScript: "return '清空成功'",
    },
    {
      key: 'loginLogExport',
      name: '导出登录日志',
      description: '按当前查询条件导出 Excel',
      requestScript: [
        'return {',
        "  url: '/api/monitor/login-log/export',",
        "  method: 'POST',",
        "  responseType: 'blob',",
        "  fileName: '登录日志.xlsx',",
        '  data: {',
        '    page: 1,',
        '    pageSize: 20,',
        '    userName: ctx.params?.userName,',
        "    beginTime: ctx.params?.operateTime ? ctx.params.operateTime + ' 00:00:00' : undefined,",
        "    endTime: ctx.params?.operateTime ? ctx.params.operateTime + ' 23:59:59' : undefined,",
        '  },',
        '}',
      ].join('\n'),
      responseScript: "return '导出成功'",
    },
  ],
};

/** 移除功能示例菜单；登录日志页面改为低代码页面实现 */
export class Migration20261220130000_lowcode_login_log extends Migration {

  override name = 'Migration20261220130000_lowcode_login_log';

  override up(): void | Promise<void> {
    this.addSql(`delete rm from \`rel_role_menu\` rm join \`sys_menu\` m on m.\`id\` = rm.\`menu_id\` where m.\`menu_key\` = '${EXAMPLE_MENU_KEY}';`);
    this.addSql(`delete from \`sys_menu\` where \`menu_key\` = '${EXAMPLE_MENU_KEY}';`);

    this.addSql(
      `update \`sys_menu\` set \`component\` = 'lowcode/runtime/login-log'`
      + ` where \`menu_key\` = '${LOGIN_LOG_MENU_KEY}';`,
    );

    const formSchemaSql = toSqlString(JSON.stringify(LOGIN_LOG_FORM_SCHEMA));
    const listSchemaSql = toSqlString(JSON.stringify(LOGIN_LOG_LIST_SCHEMA));
    const apiConfigSql = toSqlString(JSON.stringify(LOGIN_LOG_API_CONFIG));

    this.addSql(
      `insert into \`sys_lowcode_design\` (\`id\`, \`created_at\`, \`updated_at\`, \`design_key\`, \`design_name\`, \`form_schema\`, \`list_schema\`, \`api_config\`, \`version\`, \`is_available\`, \`is_delete\`, \`remark\`)`
      + ` select '${LOGIN_LOG_DESIGN_ID}', now(), now(), 'login-log', '登录日志',`
      + ` '${formSchemaSql}', '${listSchemaSql}', '${apiConfigSql}', 1, '1', '0', '登录日志低代码页面'`
      + ` where not exists (select 1 from \`sys_lowcode_design\` where \`design_key\` = 'login-log');`,
    );
  }

  override down(): void | Promise<void> {
    this.addSql(`delete from \`sys_lowcode_design\` where \`design_key\` = 'login-log';`);
    this.addSql(
      `update \`sys_menu\` set \`component\` = 'monitor/login-log'`
      + ` where \`menu_key\` = '${LOGIN_LOG_MENU_KEY}';`,
    );
  }

}
