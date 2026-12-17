import type { IApprovalFormSchema, IApprovalFormWidget, IApprovalFormWidgetOptions } from '../../shared/types/index.ts'
import type { EntityManager } from '@mikro-orm/core'
import { Migration } from '@mikro-orm/migrations'
import { SysApprovalInstanceEntity, SysApprovalTemplateEntity } from '../entities/index.ts'
import { APPROVAL_WIDGET_NAMES } from '../../shared/utils/index.ts'

/** 旧版 form-create 规则里用到的结构 */
interface ILegacyFormRule {
  type?: string
  field?: string
  title?: string
  value?: unknown
  props?: Record<string, unknown>
  options?: Array<{ label?: string, value?: string | number | boolean, [key: string]: unknown }>
  validate?: Array<{ required?: boolean, [key: string]: unknown }>
  children?: ILegacyFormRule[]
  [key: string]: unknown
}

/** vxe-design 默认布局设置，与设计器 createSettingForm 的默认值保持一致 */
function createDefaultFormConfig() {
  return {
    title: '',
    pcVisible: true,
    pcVertical: true,
    pcTitleBold: true,
    pcTitleColon: false,
    pcTitleAlign: '',
    pcTitleWidth: '',
    pcTitleAutoWidth: true,
    pcTitleWidthUnit: '',
    mobileVisible: true,
    mobileVertical: true,
    mobileTitleBold: true,
    mobileTitleColon: false,
    mobileTitleAlign: '',
    mobileTitleWidth: '',
    mobileTitleAutoWidth: true,
    mobileTitleWidthUnit: '',
  }
}

function readNumberProp(props: Record<string, unknown> | undefined, key: string): number | undefined {
  const value = props?.[key]

  return typeof value === 'number' && Number.isFinite(value)
    ? value
    : undefined
}

/** 递归展开旧规则的布局容器，只保留带字段名的录入规则 */
function flattenLegacyRules(rules: ILegacyFormRule[]): ILegacyFormRule[] {
  const result: ILegacyFormRule[] = []

  for (const rule of rules) {
    if (rule.field) {
      result.push(rule)
    }

    if (Array.isArray(rule.children) && rule.children.length > 0) {
      result.push(...flattenLegacyRules(rule.children))
    }
  }

  return result
}

/** 把单条旧 form-create 规则映射成审批控件 */
function mapLegacyRule(rule: ILegacyFormRule): Omit<IApprovalFormWidget, 'id'> {
  const props = rule.props ?? {}
  const options: IApprovalFormWidgetOptions = {}
  const legacyType = rule.type ?? 'input'
  let name: string = APPROVAL_WIDGET_NAMES.INPUT

  if (legacyType === 'input') {
    if (props.type === 'textarea') {
      name = APPROVAL_WIDGET_NAMES.TEXTAREA
    }

    if (typeof props.placeholder === 'string') {
      options.placeholder = props.placeholder
    }

    const maxlength = readNumberProp(props, 'maxlength')

    if (maxlength !== undefined) {
      options.maxlength = maxlength
    }
  }
  else if (legacyType === 'textarea') {
    name = APPROVAL_WIDGET_NAMES.TEXTAREA
  }
  else if (legacyType === 'inputNumber' || legacyType === 'number') {
    name = APPROVAL_WIDGET_NAMES.NUMBER
    options.placeholder = typeof props.placeholder === 'string'
      ? props.placeholder
      : undefined
    options.min = readNumberProp(props, 'min')
    options.max = readNumberProp(props, 'max')
    options.step = readNumberProp(props, 'step')
    options.precision = readNumberProp(props, 'precision')
  }
  else if (legacyType === 'select') {
    name = APPROVAL_WIDGET_NAMES.SELECT
    options.placeholder = typeof props.placeholder === 'string'
      ? props.placeholder
      : undefined
    options.multiple = props.multiple === true
    options.options = (rule.options ?? []).map(item => ({
      label: `${item.label ?? item.value ?? ''}`,
      value: item.value ?? item.label ?? '',
    }))
  }
  else if (legacyType === 'radio') {
    name = APPROVAL_WIDGET_NAMES.RADIO
    options.options = (rule.options ?? []).map(item => ({
      label: `${item.label ?? item.value ?? ''}`,
      value: item.value ?? item.label ?? '',
    }))
  }
  else if (legacyType === 'checkbox') {
    name = APPROVAL_WIDGET_NAMES.CHECKBOX
    options.options = (rule.options ?? []).map(item => ({
      label: `${item.label ?? item.value ?? ''}`,
      value: item.value ?? item.label ?? '',
    }))
  }
  else if (legacyType === 'datePicker' || legacyType === 'timePicker') {
    name = APPROVAL_WIDGET_NAMES.DATE
    options.placeholder = typeof props.placeholder === 'string'
      ? props.placeholder
      : undefined
    options.dateType = legacyType === 'timePicker' || props.type === 'time'
      ? 'time'
      : props.type === 'datetime'
        ? 'datetime'
        : 'date'
  }
  else if (legacyType === 'switch') {
    name = APPROVAL_WIDGET_NAMES.SWITCH
  }
  else if (legacyType === 'upload') {
    name = APPROVAL_WIDGET_NAMES.UPLOAD
    const limit = readNumberProp(props, 'limit')

    if (limit !== undefined) {
      options.limit = limit
    }
  }
  else {
    if (typeof props.placeholder === 'string') {
      options.placeholder = props.placeholder
    }
  }

  if (rule.value !== undefined && rule.value !== null) {
    options.defaultValue = rule.value
  }

  return {
    field: rule.field ?? '',
    title: rule.title ?? rule.field ?? '',
    name,
    required: (rule.validate ?? []).some(item => item.required === true),
    hidden: false,
    options,
    model: { update: false, value: null },
    children: [],
  }
}

/** 旧规则数组 → vxe-design 表单配置 */
function convertLegacyFormSchema(rules: ILegacyFormRule[]): IApprovalFormSchema {
  let nextId = 1
  const widgets = flattenLegacyRules(rules)
    .filter(rule => rule.field)
    .map(rule => ({
      id: nextId++,
      ...mapLegacyRule(rule),
    }))

  return {
    formConfig: createDefaultFormConfig(),
    widgetData: widgets,
  }
}

/**
 * 审批表单从 form-create 迁移到 vxe-design：
 * - 模板的 form_schema 由规则数组转成 `{ formConfig, widgetData }`；
 * - 实例快照里的 formSchema 同步转换，保证详情页仍能还原表单内容。
 */
export class Migration20261217000000 extends Migration {
  override name = 'Migration20261217000000'

  override async up(): Promise<void> {
    await migrateLegacyApprovalFormSchema(this.getEntityManager())
  }

  override down(): void {
    // 数据结构转换不可逆
  }
}

/** 供迁移复用：转换已有模板与实例快照中的旧规则数组 */
export async function migrateLegacyApprovalFormSchema(em: EntityManager): Promise<void> {
  let changed = false
  const templates = await em.find(SysApprovalTemplateEntity, {})

  for (const template of templates) {
    const schema = template.formSchema as unknown

    if (Array.isArray(schema)) {
      template.formSchema = convertLegacyFormSchema(schema as ILegacyFormRule[])
      changed = true
    }
  }

  const instances = await em.find(SysApprovalInstanceEntity, {})

  for (const instance of instances) {
    const snapshot = instance.templateSnapshot as unknown as Record<string, unknown> | null

    if (snapshot && Array.isArray(snapshot.formSchema)) {
      snapshot.formSchema = convertLegacyFormSchema(snapshot.formSchema as ILegacyFormRule[])
      instance.templateSnapshot = snapshot as unknown as typeof instance.templateSnapshot
      changed = true
    }
  }

  if (changed) {
    await em.flush()
  }
}
