import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { normalizeApprovalFormData, pickApprovalFormData } from '../../../../shared/utils/approval-form.ts'
import { APPROVAL_WIDGET_NAMES, LOWCODE_WIDGET_NAMES } from '../../../../shared/utils/form-widget-names.ts'

const schema = {
  formConfig: {},
  widgetData: [
    {
      id: 1,
      field: 'name',
      title: '姓名',
      name: APPROVAL_WIDGET_NAMES.INPUT,
      required: true,
      options: {},
      children: [],
    },
    {
      id: 2,
      field: 'files',
      title: '附件',
      name: APPROVAL_WIDGET_NAMES.UPLOAD,
      required: false,
      options: {},
      children: [],
    },
    {
      id: 3,
      field: 'images',
      title: '图片',
      name: LOWCODE_WIDGET_NAMES.IMAGE,
      required: false,
      options: {},
      children: [],
    },
    {
      id: 4,
      field: '',
      title: '布局',
      name: 'row',
      required: false,
      options: {},
      children: [],
    },
  ],
}

describe('approval form data', () => {
  it('pickApprovalFormData drops unknown keys and layout fields', () => {
    const picked = pickApprovalFormData(schema, {
      name: '张三',
      files: [],
      images: [],
      unknown: 'injected',
      id: 'forged',
      createdAt: '2026-01-01',
    })

    assert.deepEqual(picked, {
      name: '张三',
      files: [],
      images: [],
    })
  })

  it('pickApprovalFormData only keeps fields present in the submitted data', () => {
    assert.deepEqual(pickApprovalFormData(schema, { name: '李四' }), {
      name: '李四',
    })
  })

  it('normalizeApprovalFormData canonicalizes upload values and drops temporary fields', () => {
    const normalized = normalizeApprovalFormData(schema, pickApprovalFormData(schema, {
      name: '王五',
      files: {
        id: 'file-1',
        key: 'attachments/a.png',
        name: 'a.png',
        uid: 123,
        url: 'https://temporary',
      },
      images: [
        {
          id: 'image-1',
          key: 'attachments/b.png',
          name: 'b.png',
          uid: 456,
          status: 'success',
        },
      ],
    }))

    assert.deepEqual(normalized, {
      name: '王五',
      files: [
        {
          id: 'file-1',
          key: 'attachments/a.png',
          name: 'a.png',
        },
      ],
      images: [
        {
          id: 'image-1',
          key: 'attachments/b.png',
          name: 'b.png',
        },
      ],
    })
  })

  it('normalizeApprovalFormData leaves non-upload fields untouched', () => {
    const normalized = normalizeApprovalFormData(schema, {
      name: '赵六',
      files: [],
      images: [],
    })

    assert.deepEqual(normalized, {
      name: '赵六',
      files: [],
      images: [],
    })
  })
})
