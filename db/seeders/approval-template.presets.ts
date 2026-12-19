import type { IApprovalFlowGraph, IApprovalFlowNode, IApprovalFormSchema, IApprovalFormWidget, IApprovalFormWidgetOptions, IApprovalNodeCondition, ILowcodePageApiConfig } from '../../shared/types/index.ts'
import {
  ApprovalApproverTypeEnum,
  ApprovalConditionOperatorEnum,
  ApprovalMultiModeEnum,
} from '../../shared/enums/index.ts'
import { LOWCODE_WIDGET_NAMES } from '../../shared/utils/index.ts'

/** 画布节点卡片尺寸与横向间距：与流程设计器保持一致，预置模板打开即可看到整齐布局 */
const NODE_WIDTH = 220
const HORIZONTAL_GAP = 90
const DEFAULT_Y = 140

/** 审批节点预置，仅声明图节点 ID 与名称，审批人统一走「发起人自选」 */
interface IApprovalNodePreset {
  id: string
  name: string
}

/** 预置模板定义 */
export interface IApprovalTemplatePreset {
  templateKey: string
  templateName: string
  category: string
  icon: string
  remark: string
  formSchema: IApprovalFormSchema
  apiConfig?: ILowcodePageApiConfig
  flowGraph: IApprovalFlowGraph
}

/** 按序号计算节点位置，从左到右排布 */
function nodePosition(order: number) {
  return {
    x: 40 + order * (NODE_WIDTH + HORIZONTAL_GAP),
    y: DEFAULT_Y,
  }
}

/**
 * 审批节点配置：全部使用「发起人自选」，避免预置模板绑定具体用户或角色。
 *
 * 使用时可结合实际组织架构改为「部门主管」「指定角色」或「指定用户」。
 */
function createApprovalFlowNode(preset: IApprovalNodePreset, order: number): IApprovalFlowNode {
  return {
    id: preset.id,
    type: 'approval',
    position: nodePosition(order),
    data: {
      name: preset.name,
      approverType: ApprovalApproverTypeEnum.SELF_SELECT,
      approverValues: [],
      multiMode: ApprovalMultiModeEnum.ANY,
      allowTransfer: true,
    },
  }
}

/** 线性流程：开始 → 审批节点… → 结束 */
function buildLinearFlowGraph(approvals: IApprovalNodePreset[]): IApprovalFlowGraph {
  const nodes: IApprovalFlowNode[] = [
    {
      id: 'start',
      type: 'start',
      position: nodePosition(0),
      data: { name: '开始' },
    },
    ...approvals.map((preset, index) => createApprovalFlowNode(preset, index + 1)),
    {
      id: 'end',
      type: 'end',
      position: nodePosition(approvals.length + 1),
      data: { name: '结束' },
    },
  ]
  const chain = [
    'start',
    ...approvals.map(preset => preset.id),
    'end',
  ]

  return {
    version: 1,
    nodes,
    edges: chain.slice(0, -1).map((source, index) => ({
      id: `${source}->${chain[index + 1]}`,
      source,
      target: chain[index + 1]!,
    })),
  }
}

/**
 * 带条件分支的流程：开始 → 首节点 → 条件命中时走追加节点，否则直接结束。
 *
 * 条件挂在首节点的出边上，未命中时走默认边，用于演示金额阈值审批。
 */
function buildBranchFlowGraph(options: {
  first: IApprovalNodePreset
  extra: IApprovalNodePreset
  condition: IApprovalNodeCondition
}): IApprovalFlowGraph {
  const { first, extra, condition } = options
  const nodes: IApprovalFlowNode[] = [
    {
      id: 'start',
      type: 'start',
      position: nodePosition(0),
      data: { name: '开始' },
    },
    createApprovalFlowNode(first, 1),
    createApprovalFlowNode(extra, 2),
    {
      id: 'end',
      type: 'end',
      position: nodePosition(3),
      data: { name: '结束' },
    },
  ]

  return {
    version: 1,
    nodes,
    edges: [
      {
        id: `start->${first.id}`,
        source: 'start',
        target: first.id,
      },
      {
        id: `${first.id}->${extra.id}`,
        source: first.id,
        target: extra.id,
        data: { priority: 1, condition },
      },
      {
        id: `${first.id}->end`,
        source: first.id,
        target: 'end',
      },
      {
        id: `${extra.id}->end`,
        source: extra.id,
        target: 'end',
      },
    ],
  }
}

/** 预置控件：id 由 createFormSchema 统一补齐 */
type PresetWidget = Omit<IApprovalFormWidget, 'id'>

/** 包装成 vxe-design 表单配置，并给每个控件分配递增且唯一的 id */
function createFormSchema(widgets: PresetWidget[]): IApprovalFormSchema {
  let nextId = 1

  const withId = (items: PresetWidget[]): IApprovalFormWidget[] => items.map(item => ({
    ...item,
    id: nextId++,
    options: { ...item.options },
    model: { update: false, value: null },
    children: item.children
      ? withId(item.children as PresetWidget[])
      : [],
  }))

  return {
    formConfig: {},
    widgetData: withId(widgets),
  }
}

/** 构造单个预置控件 */
function createWidget(
  field: string,
  title: string,
  name: string,
  options: IApprovalFormWidgetOptions,
  required = true,
): PresetWidget {
  return {
    field,
    title,
    name,
    required,
    hidden: false,
    options,
    children: [],
  }
}

/** 单行文本 / 多行文本控件 */
function textRule(
  field: string,
  title: string,
  options: { required?: boolean, maxlength?: number, textarea?: boolean } = {},
): PresetWidget {
  const { required = true, maxlength = 200, textarea = false } = options

  return createWidget(
    field,
    title,
    textarea
      ? LOWCODE_WIDGET_NAMES.TEXTAREA
      : LOWCODE_WIDGET_NAMES.INPUT,
    {
      placeholder: `请输入${title}`,
      maxlength,
    },
    required,
  )
}

/** 数字控件：服务端按 options.min / options.max 兜底校验 */
function numberRule(
  field: string,
  title: string,
  options: { min?: number, max?: number, step?: number, precision?: number, required?: boolean } = {},
): PresetWidget {
  const { min = 0, max = 1_000_000, step = 1, precision = 0, required = true } = options

  return createWidget(
    field,
    title,
    LOWCODE_WIDGET_NAMES.NUMBER,
    {
      placeholder: `请输入${title}`,
      min,
      max,
      step,
      precision,
    },
    required,
  )
}

/** 下拉控件：options 同时用于前端渲染与服务端取值合法性校验 */
function selectRule(
  field: string,
  title: string,
  options: Array<{ label: string, value: string }>,
  required = true,
  extraOptions: Partial<IApprovalFormWidgetOptions> = {},
): PresetWidget {
  return createWidget(
    field,
    title,
    LOWCODE_WIDGET_NAMES.SELECT,
    {
      placeholder: `请选择${title}`,
      multiple: false,
      options,
      ...extraOptions,
    },
    required,
  )
}

/** 日期控件 */
function dateRule(field: string, title: string): PresetWidget {
  return createWidget(field, title, LOWCODE_WIDGET_NAMES.DATE, {
    dateType: 'date',
    placeholder: `请选择${title}`,
  })
}

/** 时间控件 */
function timeRule(field: string, title: string): PresetWidget {
  return createWidget(field, title, LOWCODE_WIDGET_NAMES.DATE, {
    dateType: 'time',
    placeholder: `请选择${title}`,
  })
}

/** 附件控件：私有附件直传由前端上传控件统一处理，这里只限制数量 */
function uploadRule(field: string, title: string, limit = 5): PresetWidget {
  return createWidget(field, title, LOWCODE_WIDGET_NAMES.UPLOAD, {
    limit,
  }, false)
}

/** 字典下拉选项接口：按 dictType 读取启用中的字典项并转换为 label / value */
function createDictOptionsApiConfig(apiKey: string, name: string, dictType: string): ILowcodePageApiConfig {
  return {
    apis: [
      {
        key: apiKey,
        name,
        description: `远程读取字典 ${dictType}`,
        requestScript: [
          'return {',
          '  url: \'/api/system/dict/type/findByKey\',',
          '  method: \'GET\',',
          '  params: {',
          `    dictType: '${dictType}',`,
          '  },',
          '}',
        ].join('\n'),
        responseScript: [
          'const list = Array.isArray(res) ? res : []',
          '',
          'return list.map(item => ({',
          '  label: item.dictLabel ?? item.dictValue,',
          '  value: item.dictValue,',
          '}))',
        ].join('\n'),
      },
    ],
  }
}

const LEAVE_TYPE_API_CONFIG = createDictOptionsApiConfig('leaveTypeOptions', '请假类型选项', 'leave_type')
const EXPENSE_TYPE_API_CONFIG = createDictOptionsApiConfig('expenseTypeOptions', '费用类型选项', 'expense_type')
const SEAL_TYPE_API_CONFIG = createDictOptionsApiConfig('sealTypeOptions', '印章类型选项', 'seal_type')
const PERMISSION_TYPE_API_CONFIG = createDictOptionsApiConfig('permissionTypeOptions', '权限类型选项', 'permission_type')

/**
 * 常用审批模板预置数据。
 *
 * 审批节点统一使用「发起人自选」，不绑定具体用户或角色，保证新库初始化后
 * 登录即可发起；实际使用时可改为部门主管、指定角色或指定用户。
 */
export const APPROVAL_TEMPLATE_PRESETS: IApprovalTemplatePreset[] = [
  {
    templateKey: 'leave-request',
    templateName: '请假申请',
    category: 'hr',
    icon: 'ep:calendar',
    remark: '事假 / 病假 / 年假等请假申请，由直属主管审批',
    formSchema: createFormSchema([
      selectRule('leaveType', '请假类型', [
        { label: '事假', value: 'personal' },
        { label: '病假', value: 'sick' },
        { label: '年假', value: 'annual' },
        { label: '调休', value: 'compensatory' },
        { label: '婚假', value: 'marriage' },
        { label: '产假', value: 'maternity' },
      ], true, {
        optionsSource: 'api',
        optionsApiKey: 'leaveTypeOptions',
      }),
      dateRule('startDate', '开始日期'),
      dateRule('endDate', '结束日期'),
      numberRule('days', '请假天数', { min: 0.5, max: 365, step: 0.5 }),
      textRule('reason', '请假事由', { textarea: true, maxlength: 500 }),
    ]),
    apiConfig: LEAVE_TYPE_API_CONFIG,
    flowGraph: buildLinearFlowGraph([
      { id: 'leave-leader', name: '直属主管审批' },
    ]),
  },
  {
    templateKey: 'overtime-request',
    templateName: '加班申请',
    category: 'hr',
    icon: 'ep:clock',
    remark: '加班时长与事由登记，由直属主管审批',
    formSchema: createFormSchema([
      dateRule('overtimeDate', '加班日期'),
      timeRule('startTime', '开始时间'),
      timeRule('endTime', '结束时间'),
      numberRule('hours', '加班时长（小时）', { min: 0.5, max: 24, step: 0.5 }),
      textRule('reason', '加班事由', { textarea: true, maxlength: 500 }),
    ]),
    flowGraph: buildLinearFlowGraph([
      { id: 'overtime-leader', name: '直属主管审批' },
    ]),
  },
  {
    templateKey: 'business-trip',
    templateName: '出差申请',
    category: 'hr',
    icon: 'ep:van',
    remark: '出差行程与预算申请，由直属主管审批',
    formSchema: createFormSchema([
      textRule('destination', '出差地点', { maxlength: 100 }),
      dateRule('startDate', '开始日期'),
      dateRule('endDate', '结束日期'),
      numberRule('days', '出差天数', { min: 0.5, max: 365, step: 0.5 }),
      numberRule('budget', '费用预算（元）', {
        required: false,
        min: 0,
        max: 1_000_000,
        step: 100,
        precision: 2,
      }),
      textRule('reason', '出差事由', { textarea: true, maxlength: 500 }),
    ]),
    flowGraph: buildLinearFlowGraph([
      { id: 'trip-leader', name: '直属主管审批' },
    ]),
  },
  {
    templateKey: 'expense-reimbursement',
    templateName: '费用报销',
    category: 'finance',
    icon: 'ep:money',
    remark: '报销金额大于等于 5000 元时追加财务复核',
    formSchema: createFormSchema([
      selectRule('expenseType', '费用类型', [
        { label: '差旅费', value: 'travel' },
        { label: '办公费', value: 'office' },
        { label: '招待费', value: 'entertainment' },
        { label: '交通费', value: 'traffic' },
        { label: '其他', value: 'other' },
      ], true, {
        optionsSource: 'api',
        optionsApiKey: 'expenseTypeOptions',
      }),
      numberRule('amount', '报销金额（元）', {
        min: 0,
        max: 1_000_000,
        step: 100,
        precision: 2,
      }),
      textRule('reason', '费用说明', { textarea: true, maxlength: 500 }),
      uploadRule('attachments', '发票附件', 5),
    ]),
    apiConfig: EXPENSE_TYPE_API_CONFIG,
    flowGraph: buildBranchFlowGraph({
      first: { id: 'expense-leader', name: '部门主管审批' },
      extra: { id: 'expense-finance', name: '财务复核' },
      condition: {
        field: 'amount',
        operator: ApprovalConditionOperatorEnum.GTE,
        value: '5000',
      },
    }),
  },
  {
    templateKey: 'seal-request',
    templateName: '用印申请',
    category: 'admin',
    icon: 'ep:stamp',
    remark: '公章 / 合同章等用印申请，部门主管审批后由用印管理员复核',
    formSchema: createFormSchema([
      selectRule('sealType', '印章类型', [
        { label: '公章', value: 'official' },
        { label: '合同章', value: 'contract' },
        { label: '财务章', value: 'finance' },
        { label: '法人章', value: 'legal' },
        { label: '人事章', value: 'hr' },
      ], true, {
        optionsSource: 'api',
        optionsApiKey: 'sealTypeOptions',
      }),
      textRule('documentName', '用印文件名称', { maxlength: 100 }),
      numberRule('copies', '用印份数', { min: 1, max: 100 }),
      textRule('reason', '用印事由', { textarea: true, maxlength: 500 }),
      uploadRule('attachments', '用印文件', 3),
    ]),
    apiConfig: SEAL_TYPE_API_CONFIG,
    flowGraph: buildLinearFlowGraph([
      { id: 'seal-leader', name: '部门主管审批' },
      { id: 'seal-admin', name: '用印管理员审批' },
    ]),
  },
  {
    templateKey: 'purchase-request',
    templateName: '采购申请',
    category: 'admin',
    icon: 'ep:shopping-cart',
    remark: '采购金额大于等于 10000 元时追加采购负责人审批',
    formSchema: createFormSchema([
      textRule('itemName', '采购物品', { maxlength: 100 }),
      numberRule('quantity', '采购数量', { min: 1, max: 9_999 }),
      numberRule('amount', '采购金额（元）', {
        min: 0,
        max: 10_000_000,
        step: 100,
        precision: 2,
      }),
      textRule('supplier', '建议供应商', { required: false, maxlength: 100 }),
      textRule('reason', '采购事由', { textarea: true, maxlength: 500 }),
    ]),
    flowGraph: buildBranchFlowGraph({
      first: { id: 'purchase-leader', name: '部门主管审批' },
      extra: { id: 'purchase-owner', name: '采购负责人审批' },
      condition: {
        field: 'amount',
        operator: ApprovalConditionOperatorEnum.GTE,
        value: '10000',
      },
    }),
  },
  {
    templateKey: 'it-permission',
    templateName: 'IT 权限申请',
    category: 'it',
    icon: 'ep:key',
    remark: '账号开通 / 权限变更 / 权限回收，部门主管审批后由 IT 管理员处理',
    formSchema: createFormSchema([
      textRule('systemName', '系统 / 应用名称', { maxlength: 100 }),
      selectRule('permissionType', '权限类型', [
        { label: '账号开通', value: 'account' },
        { label: '权限变更', value: 'change' },
        { label: '权限回收', value: 'revoke' },
      ], true, {
        optionsSource: 'api',
        optionsApiKey: 'permissionTypeOptions',
      }),
      numberRule('durationDays', '有效期（天）', { required: false, min: 1, max: 3_650 }),
      textRule('reason', '申请事由', { textarea: true, maxlength: 500 }),
    ]),
    apiConfig: PERMISSION_TYPE_API_CONFIG,
    flowGraph: buildLinearFlowGraph([
      { id: 'it-leader', name: '部门主管审批' },
      { id: 'it-admin', name: 'IT 管理员审批' },
    ]),
  },
]
