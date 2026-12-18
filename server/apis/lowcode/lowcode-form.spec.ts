import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { LOWCODE_WIDGET_NAMES, normalizeFormWidgetName } from '../../../shared/utils/form-widget-names.ts'
import { getLowcodeFormSchemaErrors, normalizeLowcodeFormData, validateLowcodeFormData } from '../../../shared/utils/lowcode-form.ts'

const schema = {
  formConfig: {},
  widgetData: [
    {
      id: 1,
      field: 'name',
      title: '名称',
      name: LOWCODE_WIDGET_NAMES.INPUT,
      required: true,
      options: { maxlength: 10 },
      children: [],
    },
    {
      id: 2,
      field: 'files',
      title: '附件',
      name: LOWCODE_WIDGET_NAMES.UPLOAD,
      required: false,
      options: { limit: 2 },
      children: [],
    },
  ],
}

describe('lowcode form schema and data', () => {
  it('rejects reserved fields and duplicate fields', () => {
    const errors = getLowcodeFormSchemaErrors({
      formConfig: {},
      widgetData: [
        { ...schema.widgetData[0]!, field: 'id' },
        { ...schema.widgetData[0]!, field: '__meta' },
        schema.widgetData[0]!,
        { ...schema.widgetData[0]! },
      ],
    })

    assert.ok(errors.some(error => error.includes('id')))
    assert.ok(errors.some(error => error.includes('__meta')))
    assert.ok(errors.some(error => error.includes('重复')))
  })

  it('normalizes legacy approval widget names', () => {
    assert.equal(normalizeFormWidgetName('ApprovalInput'), LOWCODE_WIDGET_NAMES.INPUT)
    assert.equal(normalizeFormWidgetName('ApprovalUpload'), LOWCODE_WIDGET_NAMES.UPLOAD)
    assert.equal(normalizeFormWidgetName(LOWCODE_WIDGET_NAMES.SELECT), LOWCODE_WIDGET_NAMES.SELECT)
  })

  it('validates data through unified widget rules including legacy names', () => {
    assert.deepEqual(validateLowcodeFormData(schema, { name: 'ok', files: [] }), [])

    const legacySchema = {
      formConfig: {},
      widgetData: [
        { ...schema.widgetData[0]!, name: 'ApprovalInput' },
      ],
    }

    assert.deepEqual(validateLowcodeFormData(legacySchema, { name: 'ok' }), [])
    assert.ok(validateLowcodeFormData(schema, { name: 'too long value' }).some(error => error.includes('10')))
    assert.ok(validateLowcodeFormData(schema, {
      name: 'ok',
      files: [
        { id: '1' },
        { id: '2' },
        { id: '3' },
      ],
    }).some(error => error.includes('2')))
  })

  it('normalizes upload records to id/key/name array', () => {
    const normalized = normalizeLowcodeFormData(schema, {
      name: 'ok',
      files: {
        id: 'file-1',
        key: 'attachments/a.png',
        name: 'a.png',
        uid: 10,
      },
    })

    assert.deepEqual(normalized.files, [
      {
        id: 'file-1',
        key: 'attachments/a.png',
        name: 'a.png',
      },
    ])
  })
})
