/**
 * 流程图创建、布局与校验。
 *
 * 流程图是模板配置与运行时推进的唯一来源；节点表由服务端按图派生，不再有双向同步。
 */
import type { IApprovalFlowGraph, IApprovalFlowNode, IApprovalFlowNodeData } from '~shared/types'
import type { ApprovalConditionFieldKind } from '~shared/utils'
import dagre from '@dagrejs/dagre'
import { ApprovalMultiModeEnum } from '~shared/enums'
import { APPROVAL_FLOW_GRAPH_VERSION } from '~shared/types'
import { generateId, validateApprovalFlowGraph } from '~shared/utils'

/** 与流程图画布上的节点卡片尺寸保持一致，供自动布局使用 */
const NODE_WIDTH = 220
const NODE_HEIGHT = 84
const HORIZONTAL_GAP = 90
const DEFAULT_Y = 140

/** 默认审批节点配置 */
export function createApprovalNodeData(index: number): IApprovalFlowNodeData {
  return {
    name: `审批节点 ${index}`,
    approverType: 'USER',
    approverValues: [],
    multiMode: ApprovalMultiModeEnum.ANY,
    allowTransfer: true,
  }
}

/** 默认抄送节点配置：必须选择抄送人后才能保存 */
export function createCcNodeData(): IApprovalFlowNodeData {
  return {
    name: '抄送',
    ccUserIds: [],
  }
}

/** 新建模板的初始图：开始 → 一个审批节点 → 结束 */
export function createEmptyFlowGraph(): IApprovalFlowGraph {
  const nodeId = generateId()
  const nodes: IApprovalFlowNode[] = [
    {
      id: 'start',
      type: 'start',
      position: { x: 40, y: DEFAULT_Y },
      data: { name: '开始' },
    },
    {
      id: nodeId,
      type: 'approval',
      position: { x: 40 + NODE_WIDTH + HORIZONTAL_GAP, y: DEFAULT_Y },
      data: createApprovalNodeData(1),
    },
    {
      id: 'end',
      type: 'end',
      position: { x: 40 + 2 * (NODE_WIDTH + HORIZONTAL_GAP), y: DEFAULT_Y },
      data: { name: '结束' },
    },
  ]

  return {
    version: APPROVAL_FLOW_GRAPH_VERSION,
    nodes,
    edges: [
      {
        id: `start->${nodeId}`,
        source: 'start',
        target: nodeId,
      },
      {
        id: `${nodeId}->end`,
        source: nodeId,
        target: 'end',
      },
    ],
  }
}

/** 新节点插入位置：排在最后一个审批 / 抄送节点右侧 */
export function nextApprovalPosition(graph: IApprovalFlowGraph) {
  const businessNodes = graph.nodes.filter(node => node.type === 'approval' || node.type === 'cc')
  const last = businessNodes[businessNodes.length - 1]

  return {
    x: (last?.position.x ?? 40) + NODE_WIDTH + HORIZONTAL_GAP,
    y: last?.position.y ?? DEFAULT_Y,
  }
}

/** 校验流程图：后端为最终权威，前端提前提示 */
export function validateFlowGraph(
  graph: IApprovalFlowGraph,
  formFields: Set<string>,
  fieldKinds?: Map<string, ApprovalConditionFieldKind>,
): string | null {
  return validateApprovalFlowGraph(graph, {
    formFields,
    formFieldKinds: fieldKinds,
  })
}

/** 自动布局：dagre 分层，从左到右 */
export function autoLayoutFlowGraph(graph: IApprovalFlowGraph): IApprovalFlowGraph {
  const layout = new dagre.graphlib.Graph()

  layout.setGraph({
    rankdir: 'LR',
    nodesep: 40,
    ranksep: HORIZONTAL_GAP,
    marginx: 20,
    marginy: 20,
  })
  layout.setDefaultEdgeLabel(() => ({}))

  for (const node of graph.nodes) {
    layout.setNode(node.id, {
      width: NODE_WIDTH,
      height: NODE_HEIGHT,
    })
  }

  for (const edge of graph.edges) {
    layout.setEdge(edge.source, edge.target)
  }

  dagre.layout(layout)

  return {
    ...graph,
    nodes: graph.nodes.map((node) => {
      const point = layout.node(node.id) as { x: number, y: number } | undefined

      return point
        ? {
            ...node,
            position: {
              x: point.x - NODE_WIDTH / 2,
              y: point.y - NODE_HEIGHT / 2,
            },
          }
        : node
    }),
  }
}

/** 脏检查签名：包含位置与配置，排除视口 */
export function flowGraphSignature(graph?: IApprovalFlowGraph | null) {
  if (!graph) {
    return ''
  }

  return JSON.stringify({
    version: graph.version,
    nodes: graph.nodes.map(node => ({
      id: node.id,
      type: node.type,
      position: node.position,
      data: node.data,
    })),
    edges: graph.edges.map(edge => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      data: edge.data,
    })),
  })
}
