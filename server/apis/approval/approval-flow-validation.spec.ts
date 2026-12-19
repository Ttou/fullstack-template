import type { IApprovalFlowGraph, IApprovalFlowNode } from '../../../shared/types/approval-flow.ts'
import type { IApprovalFormWidget, IApprovalNodeCondition } from '../../../shared/types/approval.ts'
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { ApprovalApproverTypeEnum, ApprovalConditionOperatorEnum, ApprovalMultiModeEnum } from '../../../shared/enums/approval.ts'
import { APPROVAL_FLOW_GRAPH_VERSION } from '../../../shared/types/approval-flow.ts'
import {
  createApprovalConditionFieldOptions,
  getApprovalConditionFieldKind,
  getApprovalConditionOperators,
} from '../../../shared/utils/approval-condition.ts'
import { validateApprovalFlowGraph } from '../../../shared/utils/approval-flow.ts'

function createApprovalNode(id: string, name: string): IApprovalFlowNode {
  return {
    id,
    type: 'approval',
    position: { x: 0, y: 0 },
    data: {
      name,
      approverType: ApprovalApproverTypeEnum.SELF_SELECT,
      approverValues: [],
      multiMode: ApprovalMultiModeEnum.ANY,
      allowTransfer: true,
    },
  }
}

function createGraph(condition?: IApprovalNodeCondition): IApprovalFlowGraph {
  const start: IApprovalFlowNode = {
    id: 'start',
    type: 'start',
    position: { x: 0, y: 0 },
    data: { name: '开始' },
  }
  const end: IApprovalFlowNode = {
    id: 'end',
    type: 'end',
    position: { x: 400, y: 0 },
    data: { name: '结束' },
  }

  if (!condition) {
    return {
      version: APPROVAL_FLOW_GRAPH_VERSION,
      nodes: [
        start,
        createApprovalNode('a1', '审批'),
        end,
      ],
      edges: [
        { id: 'start->a1', source: 'start', target: 'a1' },
        { id: 'a1->end', source: 'a1', target: 'end' },
      ],
    }
  }

  return {
    version: APPROVAL_FLOW_GRAPH_VERSION,
    nodes: [
      start,
      createApprovalNode('a1', '审批'),
      createApprovalNode('a2', '复核'),
      end,
    ],
    edges: [
      { id: 'start->a1', source: 'start', target: 'a1' },
      {
        id: 'a1->a2',
        source: 'a1',
        target: 'a2',
        data: { condition },
      },
      { id: 'a1->end', source: 'a1', target: 'end' },
      { id: 'a2->end', source: 'a2', target: 'end' },
    ],
  }
}

describe('approval flow validation', () => {
  it('accepts a valid graph with the current version', () => {
    assert.equal(validateApprovalFlowGraph(createGraph()), null)
  })

  it('rejects unsupported graph versions', () => {
    const graph = createGraph()
    graph.version = APPROVAL_FLOW_GRAPH_VERSION + 1

    assert.match(String(validateApprovalFlowGraph(graph)), /版本/)
  })

  it('rejects numeric operators on text fields via field kind', () => {
    const condition: IApprovalNodeCondition = {
      field: 'name',
      operator: ApprovalConditionOperatorEnum.GT,
      value: '1',
    }
    const error = validateApprovalFlowGraph(createGraph(condition), {
      formFields: new Set(['name']),
      formFieldKinds: new Map([
        ['name', 'text'],
      ]),
    })

    assert.match(String(error), /不匹配/)
  })

  it('accepts numeric comparison on number fields and rejects non-numeric values', () => {
    const condition: IApprovalNodeCondition = {
      field: 'amount',
      operator: ApprovalConditionOperatorEnum.GTE,
      value: '5000',
    }
    const validError = validateApprovalFlowGraph(createGraph(condition), {
      formFields: new Set(['amount']),
      formFieldKinds: new Map([
        ['amount', 'number'],
      ]),
    })

    assert.equal(validError, null)

    const invalidError = validateApprovalFlowGraph(createGraph({
      field: 'amount',
      operator: ApprovalConditionOperatorEnum.EQ,
      value: 'abc',
    }), {
      formFields: new Set(['amount']),
      formFieldKinds: new Map([
        ['amount', 'number'],
      ]),
    })

    assert.match(String(invalidError), /数字/)
  })

  it('narrows operators and flattens tree options for condition fields', () => {
    assert.equal(getApprovalConditionFieldKind('ApprovalNumber'), 'number')
    assert.equal(getApprovalConditionFieldKind('LowcodeTreeSelect'), 'choice')
    assert.equal(getApprovalConditionOperators('text').includes(ApprovalConditionOperatorEnum.GT), false)
    assert.equal(getApprovalConditionOperators('number').includes(ApprovalConditionOperatorEnum.GTE), true)

    const fields = createApprovalConditionFieldOptions([
      {
        id: 1,
        field: 'region',
        title: '地区',
        name: 'LowcodeTreeSelect',
        required: false,
        options: {
          options: [
            {
              label: '华东',
              value: 'east',
              children: [
                { label: '上海', value: 'shanghai' },
              ],
            },
          ],
        },
        children: [],
      },
      {
        id: 2,
        field: 'enabled',
        title: '启用',
        name: 'LowcodeSwitch',
        required: false,
        options: {},
        children: [],
      },
    ] as unknown as IApprovalFormWidget[])

    assert.deepEqual(fields[0]?.options, [
      { label: '华东', value: 'east' },
      { label: '上海', value: 'shanghai' },
    ])
    assert.deepEqual(fields[1]?.options, [
      { label: '是', value: 'true' },
      { label: '否', value: 'false' },
    ])
  })
})
