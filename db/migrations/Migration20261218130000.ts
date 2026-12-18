import { Migration } from '@mikro-orm/migrations';

const WIDGET_NAME_MAP: Record<string, string> = {
  ApprovalInput: 'LowcodeInput',
  ApprovalTextarea: 'LowcodeTextarea',
  ApprovalNumber: 'LowcodeNumber',
  ApprovalSelect: 'LowcodeSelect',
  ApprovalRadio: 'LowcodeRadio',
  ApprovalCheckbox: 'LowcodeCheckbox',
  ApprovalDate: 'LowcodeDate',
  ApprovalSwitch: 'LowcodeSwitch',
  ApprovalUpload: 'LowcodeUpload',
};

function sqlString(value: unknown): string {
  const text = typeof value === 'string'
    ? value
    : JSON.stringify(value ?? null);
  return `'${text.replace(/\\/g, '\\\\').replace(/'/g, "''")}'`;
}

function parseJson(value: unknown): unknown {
  if (typeof value !== 'string') {
    return value;
  }
  try {
    return JSON.parse(value);
  }
  catch {
    return value;
  }
}

function convertWidgetName(name: unknown): unknown {
  return typeof name === 'string' && WIDGET_NAME_MAP[name]
    ? WIDGET_NAME_MAP[name]
    : name;
}

function convertWidgetList(widgets: unknown): unknown {
  if (!Array.isArray(widgets)) {
    return widgets;
  }
  return widgets.map((widget) => {
    if (!widget || typeof widget !== 'object' || Array.isArray(widget)) {
      return widget;
    }
    const record = widget as Record<string, unknown>;
    const next: Record<string, unknown> = {
      ...record,
      name: convertWidgetName(record.name),
    };
    if (Array.isArray(record.children)) {
      next.children = convertWidgetList(record.children);
    }
    return next;
  });
}

function convertFormSchema(value: unknown): { schema: unknown; changed: boolean } {
  const parsed = parseJson(value);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { schema: parsed, changed: false };
  }
  const record = parsed as Record<string, unknown>;
  const nextWidgets = convertWidgetList(record.widgetData);
  const changed = JSON.stringify(nextWidgets) !== JSON.stringify(record.widgetData);
  return {
    schema: changed
      ? { ...record, widgetData: nextWidgets }
      : parsed,
    changed,
  };
}

function convertListSchema(value: unknown): { schema: unknown; changed: boolean } {
  const parsed = parseJson(value);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { schema: parsed, changed: false };
  }
  const record = parsed as Record<string, unknown>;
  const listColumns = Array.isArray(record.listColumns)
    ? record.listColumns.map((column) => {
      if (!column || typeof column !== 'object' || Array.isArray(column)) {
        return column;
      }
      const item = column as Record<string, unknown>;
      if (!item.cellRender || typeof item.cellRender !== 'object' || Array.isArray(item.cellRender)) {
        return column;
      }
      const render = item.cellRender as Record<string, unknown>;
      return {
        ...item,
        cellRender: {
          ...render,
          name: convertWidgetName(render.name),
        },
      };
    })
    : record.listColumns;
  const searchItems = Array.isArray(record.searchItems)
    ? record.searchItems.map((searchItem) => {
      if (!searchItem || typeof searchItem !== 'object' || Array.isArray(searchItem)) {
        return searchItem;
      }
      const item = searchItem as Record<string, unknown>;
      if (!item.itemRender || typeof item.itemRender !== 'object' || Array.isArray(item.itemRender)) {
        return searchItem;
      }
      const render = item.itemRender as Record<string, unknown>;
      return {
        ...item,
        itemRender: {
          ...render,
          name: convertWidgetName(render.name),
        },
      };
    })
    : record.searchItems;
  const changed = JSON.stringify(listColumns) !== JSON.stringify(record.listColumns)
    || JSON.stringify(searchItems) !== JSON.stringify(record.searchItems);
  return {
    schema: changed
      ? { ...record, listColumns, searchItems }
      : parsed,
    changed,
  };
}

/**
 * 1. 审批模板记录来源表单版本 form_version 并回填，便于提示表单版本变化；
 * 2. 将低代码表单 / 页面设计 / 审批模板 / 实例快照中的历史 Approval* 控件统一迁移为 Lowcode* 控件。
 */
export class Migration20261218130000 extends Migration {

  override name = 'Migration20261218130000';

  override async up(): Promise<void> {
    const forms = await this.execute('select `id`, `form_schema` from `sys_lowcode_form`') as unknown as Array<{ id: string; form_schema: unknown }>;
    const designs = await this.execute('select `id`, `form_schema`, `list_schema` from `sys_lowcode_design`') as unknown as Array<{ id: string; form_schema: unknown; list_schema: unknown }>;
    const templates = await this.execute('select `id`, `form_schema` from `sys_approval_template`') as unknown as Array<{ id: string; form_schema: unknown }>;
    const instances = await this.execute('select `id`, `template_snapshot` from `sys_approval_instance`') as unknown as Array<{ id: string; template_snapshot: unknown }>;

    this.addSql(`alter table \`sys_approval_template\` add \`form_version\` int null;`);
    this.addSql(`update \`sys_approval_template\` t join \`sys_lowcode_form\` f on f.\`id\` = t.\`form_id\` set t.\`form_version\` = f.\`version\` where t.\`form_id\` is not null and t.\`form_version\` is null;`);

    for (const form of forms) {
      const converted = convertFormSchema(form.form_schema);
      if (converted.changed) {
        this.addSql(`update \`sys_lowcode_form\` set \`form_schema\` = ${sqlString(converted.schema)} where \`id\` = ${sqlString(form.id)};`);
      }
    }

    for (const design of designs) {
      const convertedForm = convertFormSchema(design.form_schema);
      if (convertedForm.changed) {
        this.addSql(`update \`sys_lowcode_design\` set \`form_schema\` = ${sqlString(convertedForm.schema)} where \`id\` = ${sqlString(design.id)};`);
      }
      const convertedList = convertListSchema(design.list_schema);
      if (convertedList.changed) {
        this.addSql(`update \`sys_lowcode_design\` set \`list_schema\` = ${sqlString(convertedList.schema)} where \`id\` = ${sqlString(design.id)};`);
      }
    }

    for (const template of templates) {
      const converted = convertFormSchema(template.form_schema);
      if (converted.changed) {
        this.addSql(`update \`sys_approval_template\` set \`form_schema\` = ${sqlString(converted.schema)} where \`id\` = ${sqlString(template.id)};`);
      }
    }

    for (const instance of instances) {
      const snapshot = parseJson(instance.template_snapshot);
      if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
        continue;
      }
      const record = snapshot as Record<string, unknown>;
      const converted = convertFormSchema(record.formSchema);
      if (converted.changed) {
        this.addSql(`update \`sys_approval_instance\` set \`template_snapshot\` = ${sqlString({ ...record, formSchema: converted.schema })} where \`id\` = ${sqlString(instance.id)};`);
      }
    }
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table \`sys_approval_template\` drop column \`form_version\`;`);
  }

}
