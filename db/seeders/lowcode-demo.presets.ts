import type { ILowcodeFormSchema, ILowcodeFormValue, ILowcodeFormWidget, ILowcodeFormWidgetOptions, ILowcodeListSchema } from '../../shared/types/index.ts'
import {
  createDefaultLowcodeListFormConfig,
  createDefaultLowcodeListToolbarButtons,
  createDefaultLowcodeListToolbarTools,
  createLowcodeListColumnsFromFormSchema,
  flattenLowcodeWidgets,
  LOWCODE_WIDGET_NAMES,
} from '../../shared/utils/index.ts'

/** 功能示例页面标识：菜单组件路径 lowcode/runtime/example 与之对应 */
export const LOWCODE_DEMO_DESIGN_KEY = 'example'

const DEPARTMENT_OPTIONS = [
  { label: '研发部', value: 'rd' },
  { label: '产品部', value: 'product' },
  { label: '市场部', value: 'market' },
  { label: '人事部', value: 'hr' },
]

const REGION_OPTIONS = [
  {
    label: '华东',
    value: 'east',
    children: [
      { label: '上海', value: 'shanghai' },
      { label: '杭州', value: 'hangzhou' },
    ],
  },
  {
    label: '华南',
    value: 'south',
    children: [
      { label: '广州', value: 'guangzhou' },
      { label: '深圳', value: 'shenzhen' },
    ],
  },
]

const GENDER_OPTIONS = [
  { label: '男', value: 'male' },
  { label: '女', value: 'female' },
]

const SKILL_OPTIONS = [
  { label: '前端', value: 'frontend' },
  { label: '后端', value: 'backend' },
  { label: '数据库', value: 'database' },
  { label: '运维', value: 'ops' },
]

function createWidget(
  id: number,
  field: string,
  title: string,
  name: string,
  required: boolean,
  options: ILowcodeFormWidgetOptions = {},
): ILowcodeFormWidget {
  return {
    id,
    field,
    title,
    name,
    required,
    options,
    children: [],
  }
}

/** 示例表单：覆盖全部低代码控件类型 */
export function createLowcodeDemoFormSchema(): ILowcodeFormSchema {
  return {
    formConfig: {},
    widgetData: [
      createWidget(1, 'name', '姓名', LOWCODE_WIDGET_NAMES.INPUT, true, { placeholder: '请输入姓名', maxlength: 50 }),
      createWidget(2, 'department', '部门', LOWCODE_WIDGET_NAMES.SELECT, true, { placeholder: '请选择部门', options: DEPARTMENT_OPTIONS }),
      createWidget(3, 'region', '所在地区', LOWCODE_WIDGET_NAMES.TREE_SELECT, false, { placeholder: '请选择地区', options: REGION_OPTIONS }),
      createWidget(4, 'gender', '性别', LOWCODE_WIDGET_NAMES.RADIO, false, { options: GENDER_OPTIONS }),
      createWidget(5, 'skills', '技能标签', LOWCODE_WIDGET_NAMES.CHECKBOX, false, { options: SKILL_OPTIONS }),
      createWidget(6, 'age', '年龄', LOWCODE_WIDGET_NAMES.NUMBER, false, {
        placeholder: '请输入年龄',
        min: 18,
        max: 65,
        step: 1,
      }),
      createWidget(7, 'salary', '薪资', LOWCODE_WIDGET_NAMES.AMOUNT, false, {
        placeholder: '请输入薪资',
        min: 0,
        step: 0.01,
        precision: 2,
      }),
      createWidget(8, 'joinDate', '入职日期', LOWCODE_WIDGET_NAMES.DATE, false, { placeholder: '请选择入职日期', dateType: 'date' }),
      createWidget(9, 'enabled', '在职状态', LOWCODE_WIDGET_NAMES.SWITCH, false, { defaultValue: true }),
      createWidget(10, 'rating', '绩效评分', LOWCODE_WIDGET_NAMES.RATE, false, { max: 5, allowHalf: false }),
      createWidget(11, 'satisfaction', '满意度', LOWCODE_WIDGET_NAMES.SLIDER, false, {
        min: 0,
        max: 100,
        step: 1,
        defaultValue: 80,
      }),
      createWidget(12, 'bio', '个人简介', LOWCODE_WIDGET_NAMES.TEXTAREA, false, { placeholder: '请输入个人简介', maxlength: 500 }),
      createWidget(13, 'resume', '简历附件', LOWCODE_WIDGET_NAMES.UPLOAD, false, { limit: 3 }),
      createWidget(14, 'avatar', '个人照片', LOWCODE_WIDGET_NAMES.IMAGE, false, { limit: 1 }),
    ],
  }
}

const VISIBLE_COLUMN_FIELDS = new Set([
  'name',
  'department',
  'gender',
  'age',
  'salary',
  'joinDate',
  'enabled',
  'rating',
  'skills',
])

/** 示例列表配置：查询条件 + 可选显示列 + 左右工具栏 + 行操作 */
export function createLowcodeDemoListSchema(formSchema: ILowcodeFormSchema): ILowcodeListSchema {
  const widgetMap = new Map(flattenLowcodeWidgets(formSchema).map(widget => [widget.field, widget]))
  const searchFields = [
    'name',
    'department',
    'joinDate',
  ]

  const listColumns = createLowcodeListColumnsFromFormSchema(formSchema).map(column => ({
    ...column,
    visible: VISIBLE_COLUMN_FIELDS.has(column.field),
  }))

  const searchItems = searchFields
    .map((field) => {
      const widget = widgetMap.get(field)

      return widget
        ? {
            field: widget.field,
            title: widget.title,
            itemRender: {
              name: widget.name,
              props: {
                ...widget.options,
              },
            },
          }
        : null
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item))

  return {
    formConfig: createDefaultLowcodeListFormConfig(),
    searchItems,
    listColumns,
    toolbarButtons: createDefaultLowcodeListToolbarButtons(),
    toolbarTools: createDefaultLowcodeListToolbarTools(),
  }
}

/** 示例数据：覆盖文本 / 选项 / 数字 / 日期 / 开关 / 评分 / 滑块等类型 */
export const LOWCODE_DEMO_RECORDS: ILowcodeFormValue[] = [
  {
    name: '张三',
    department: 'rd',
    region: 'shanghai',
    gender: 'male',
    skills: ['frontend', 'backend', 'database'],
    age: 30,
    salary: 18000.5,
    joinDate: '2021-03-15',
    enabled: true,
    rating: 4,
    satisfaction: 85,
    bio: '负责核心业务系统研发，熟悉前后端技术栈。',
    resume: [],
    avatar: [],
  },
  {
    name: '李四',
    department: 'product',
    region: 'hangzhou',
    gender: 'female',
    skills: ['frontend', 'ops'],
    age: 28,
    salary: 15000,
    joinDate: '2022-07-01',
    enabled: true,
    rating: 5,
    satisfaction: 92,
    bio: '负责产品规划与需求管理，擅长跨团队协作。',
    resume: [],
    avatar: [],
  },
  {
    name: '王五',
    department: 'market',
    region: 'shenzhen',
    gender: 'male',
    skills: ['backend'],
    age: 35,
    salary: 22000,
    joinDate: '2019-01-10',
    enabled: true,
    rating: 3,
    satisfaction: 70,
    bio: '负责华南区域市场拓展与客户维护。',
    resume: [],
    avatar: [],
  },
  {
    name: '赵六',
    department: 'hr',
    region: 'guangzhou',
    gender: 'female',
    skills: ['database', 'ops'],
    age: 26,
    salary: 12000,
    joinDate: '2023-05-20',
    enabled: false,
    rating: 4,
    satisfaction: 80,
    bio: '负责招聘与员工关系管理。',
    resume: [],
    avatar: [],
  },
]
