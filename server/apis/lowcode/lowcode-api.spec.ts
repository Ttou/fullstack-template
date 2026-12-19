import type { ILowcodeFormSchema, ILowcodeListSchema, ILowcodePageApiConfig } from '../../../shared/types/lowcode.ts'
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { LOWCODE_WIDGET_NAMES } from '../../../shared/utils/form-widget-names.ts'
import {
  compileLowcodeApiScript,
  createEmptyLowcodePageApiConfig,
  createLowcodeApiContext,
  normalizeLowcodeApiListResult,
  normalizeLowcodeApiOptions,
  validateLowcodeApiConfig,
} from '../../../shared/utils/lowcode-api.ts'
import { validateLowcodeFormData } from '../../../shared/utils/lowcode-form.ts'

function createApiConfig(overrides?: Partial<ILowcodePageApiConfig>): ILowcodePageApiConfig {
  return {
    ...createEmptyLowcodePageApiConfig(),
    apis: [
      {
        key: 'userList',
        name: '用户列表',
        requestScript: 'return { url: \'/api/user/find-page\', method: \'GET\', params: ctx.params }',
        responseScript: 'return { data: res.data, total: res.total }',
      },
    ],
    ...overrides,
  }
}

const formSchema = {
  formConfig: {},
  widgetData: [
    {
      id: 1,
      field: 'status',
      title: '状态',
      name: LOWCODE_WIDGET_NAMES.SELECT,
      required: false,
      options: {
        optionsSource: 'api',
        optionsApiKey: 'userList',
        options: [
          { label: '静态', value: 'static' },
        ],
      },
      children: [],
    },
  ],
} as unknown as ILowcodeFormSchema

const listSchema = {
  listColumns: [],
  searchItems: [],
  formConfig: {
    listView: { enabled: true },
    ganttView: { enabled: false },
    chartView: { enabled: false },
    autoFoldFilter: false,
    showCheckbox: false,
    showSeq: false,
    showStatistics: false,
    mobileDefaultView: 'list',
    pcDefaultView: 'list',
    actionButtonList: [],
  },
} as unknown as ILowcodeListSchema

describe('lowcode page api config', () => {
  it('accepts valid configs and rejects broken references or scripts', () => {
    assert.equal(validateLowcodeApiConfig(null), null)
    assert.equal(validateLowcodeApiConfig(createApiConfig({
      bindings: { listQuery: 'userList' },
    }), formSchema, listSchema), null)

    assert.match(validateLowcodeApiConfig(createApiConfig({
      apis: [
        {
          ...createApiConfig().apis[0]!,
          key: '1bad',
        },
      ],
    })) ?? '', /格式不正确/)

    assert.match(validateLowcodeApiConfig(createApiConfig({
      apis: [
        {
          ...createApiConfig().apis[0]!,
          requestScript: 'return {',
        },
      ],
    })) ?? '', /语法错误/)

    assert.match(validateLowcodeApiConfig(createApiConfig({
      apis: [
        {
          ...createApiConfig().apis[0]!,
          responseScript: '',
        },
      ],
    })) ?? '', /不能为空/)

    assert.match(validateLowcodeApiConfig(createApiConfig({
      bindings: { create: 'missing' },
    })) ?? '', /不存在/)

    const missingWidgetApi = {
      ...formSchema,
      widgetData: [
        {
          ...formSchema.widgetData[0]!,
          options: { optionsSource: 'api' },
        },
      ],
    } as unknown as ILowcodeFormSchema

    assert.match(validateLowcodeApiConfig(createApiConfig(), missingWidgetApi, listSchema) ?? '', /选项接口/)

    const toolbarSchema = {
      ...listSchema,
      toolbarButtons: [
        { code: 'api:missing', name: '同步', apiKey: 'missing' },
      ],
    } as unknown as ILowcodeListSchema

    assert.match(validateLowcodeApiConfig(createApiConfig(), formSchema, toolbarSchema) ?? '', /工具栏按钮/)
  })

  it('compiles scripts into async functions and sanitizes context', async () => {
    const fn = compileLowcodeApiScript('return { url: "/api/" + ctx.designKey + "/list", page: ctx.page }', ['ctx'])
    const context = createLowcodeApiContext({
      action: 'query',
      apiKey: 'userList',
      designId: 'd1',
      designKey: 'demo',
      page: 2,
    })

    assert.deepEqual(await fn(context), { url: '/api/demo/list', page: 2 })
  })

  it('normalizes list and option results', () => {
    assert.deepEqual(normalizeLowcodeApiListResult([
      { id: '1' },
    ]), {
      data: [
        { id: '1' },
      ],
      total: 1,
    })
    assert.deepEqual(normalizeLowcodeApiListResult({
      data: [
        { id: '1' },
      ],
      total: 8,
    }), {
      data: [
        { id: '1' },
      ],
      total: 8,
    })
    assert.throws(() => normalizeLowcodeApiListResult({ rows: [] }), /返回格式不正确/)

    assert.deepEqual(normalizeLowcodeApiOptions({
      options: [
        { label: '启用', value: 1 },
        { value: 'disabled' },
        {
          label: '父节点',
          value: 'p',
          children: [
            { label: '子节点', value: 'c' },
          ],
        },
      ],
    }), [
      { label: '启用', value: 1 },
      { label: 'disabled', value: 'disabled' },
      {
        label: '父节点',
        value: 'p',
        children: [
          { label: '子节点', value: 'c' },
        ],
      },
    ])
    assert.throws(() => normalizeLowcodeApiOptions([
      { label: '无值' },
    ]), /value/)
    assert.throws(() => normalizeLowcodeApiOptions('bad'), /选项数组/)
  })

  it('skips static option membership validation when options come from api', () => {
    assert.deepEqual(validateLowcodeFormData(formSchema, { status: 'remote-value' }), [])
  })
})
