import type { IApprovalFlowEdge, IApprovalFlowGraph, IApprovalFlowNode, IApprovalFormValue, IApprovalNodeCondition } from '../types/index.ts'
import type { ApprovalConditionFieldKind } from './approval-condition.ts'
import { ApprovalApproverTypeEnum, ApprovalConditionOperatorEnum, ApprovalMultiModeEnum } from '../enums/index.ts'
import { APPROVAL_FLOW_GRAPH_VERSION } from '../types/approval-flow.ts'
import { evaluateApprovalNodeCondition, getApprovalConditionOperators } from './approval-condition.ts'

/** 画布节点 / 边上限：超过说明模板拆分不合理，保存时直接拦截 */
const MAX_FLOW_NODES = 201
const MAX_FLOW_EDGES = 200
/** 单个条件最多比较值数量，与节点表校验保持一致 */
const MAX_CONDITION_VALUES = 50
/** 节点类型是否合法 */
const NODE_TYPES: string[] = ['start', 'approval', 'cc', 'end']

/** 流程图校验上下文：条件字段需要与表单设计器对齐 */
export interface IApprovalFlowValidationOptions {
  /** 当前表单里的字段名集合；不传时跳过条件字段存在性校验 */
  formFields?: Set<string>
  /** 条件字段类型映射：用于校验运算符与字段类型是否匹配 */
  formFieldKinds?: Map<string, ApprovalConditionFieldKind>
}

/** 图索引：节点表 + 按源分组的出边 */
interface IFlowIndex {
  nodeMap: Map<string, IApprovalFlowNode>
  outgoing: Map<string, IApprovalFlowEdge[]>
}

/** 从节点沿出边推进的结果 */
export interface IApprovalFlowAdvance {
  /** 途经的抄送节点，按执行顺序 */
  ccNodes: IApprovalFlowNode[]
  /** 下一个待审批节点；为空表示流程到达结束 */
  approvalNode: IApprovalFlowNode | null
}

/** 冻结表单值下的完整执行路径 */
export interface IApprovalFlowPath {
  /** 按执行顺序排列的审批节点 */
  approvalNodes: IApprovalFlowNode[]
  /** 路径上的抄送节点 */
  ccNodes: IApprovalFlowNode[]
}

/**
 * 校验流程图结构，返回第一条错误信息；通过返回 null。
 *
 * 阶段 B 规则：开始单出、结束只入、审批 / 抄送节点可多入（任一入边到达即继续）；
 * 审批节点可多出形成分支，多出边时必须恰好一条默认边（无条件）。
 */
export function validateApprovalFlowGraph(
  graph: IApprovalFlowGraph | null | undefined,
  options: IApprovalFlowValidationOptions = {},
): string | null {
  if (!graph || typeof graph !== 'object') {
    return '流程图不存在'
  }

  if (!Array.isArray(graph.nodes) || !Array.isArray(graph.edges)) {
    return '流程图结构不正确'
  }

  if (graph.version !== APPROVAL_FLOW_GRAPH_VERSION) {
    return `流程图版本不正确，请重新保存模板（当前支持版本 ${APPROVAL_FLOW_GRAPH_VERSION}）`
  }

  if (graph.nodes.length === 0) {
    return '流程图至少需要一个开始节点和一个结束节点'
  }

  if (graph.nodes.length > MAX_FLOW_NODES) {
    return `流程图节点不能超过 ${MAX_FLOW_NODES} 个，请拆分模板`
  }

  if (graph.edges.length > MAX_FLOW_EDGES) {
    return `流程图连线不能超过 ${MAX_FLOW_EDGES} 条，请拆分模板`
  }

  const nodeMap = new Map<string, IApprovalFlowNode>()
  const approvalNodes: IApprovalFlowNode[] = []
  const ccNodes: IApprovalFlowNode[] = []
  const approvalNames = new Set<string>()

  for (const node of graph.nodes) {
    if (!node || typeof node.id !== 'string' || !node.id.trim()) {
      return '流程图存在缺少 ID 的节点'
    }

    if (nodeMap.has(node.id)) {
      return `流程图节点 ID「${node.id}」重复`
    }

    if (!NODE_TYPES.includes(node.type)) {
      return `流程图节点「${node.id}」类型不正确`
    }

    if (!node.position
      || !Number.isFinite(node.position.x)
      || !Number.isFinite(node.position.y)) {
      return `流程图节点「${node.id}」缺少位置信息`
    }

    if (!node.data || typeof node.data.name !== 'string') {
      return `流程图节点「${node.id}」缺少名称`
    }

    nodeMap.set(node.id, node)

    if (node.type === 'approval') {
      approvalNodes.push(node)

      const name = node.data.name.trim()

      if (!name) {
        return '审批节点名称不能为空'
      }

      if (approvalNames.has(name)) {
        return `审批节点名称「${name}」重复`
      }

      approvalNames.add(name)
    }

    if (node.type === 'cc') {
      ccNodes.push(node)

      if (!node.data.name.trim()) {
        return '抄送节点名称不能为空'
      }

      const ccUserIds = node.data.ccUserIds ?? []

      if (!Array.isArray(ccUserIds) || !ccUserIds.some(Boolean)) {
        return `抄送节点「${node.data.name.trim()}」需要选择抄送人`
      }
    }
  }

  const startNodes = graph.nodes.filter(node => node.type === 'start')
  const endNodes = graph.nodes.filter(node => node.type === 'end')

  if (startNodes.length !== 1) {
    return '流程图必须且只能有一个开始节点'
  }

  if (endNodes.length === 0) {
    return '流程图至少需要一个结束节点'
  }

  if (approvalNodes.length === 0) {
    return '流程图至少需要一个审批节点'
  }

  const outgoing = new Map<string, IApprovalFlowEdge[]>()
  const incoming = new Map<string, string[]>()
  const edgeKeys = new Set<string>()

  for (const edge of graph.edges) {
    if (!edge || typeof edge.id !== 'string' || !edge.id.trim()) {
      return '流程图存在缺少 ID 的连线'
    }

    if (!nodeMap.has(edge.source) || !nodeMap.has(edge.target)) {
      return '流程图连线引用了不存在的节点'
    }

    if (edge.source === edge.target) {
      return '流程图不允许节点连接到自己'
    }

    const edgeKey = `${edge.source}->${edge.target}`

    if (edgeKeys.has(edgeKey)) {
      return '流程图存在重复连线'
    }

    edgeKeys.add(edgeKey)
    outgoing.set(edge.source, [
      ...outgoing.get(edge.source) ?? [],
      edge,
    ])
    incoming.set(edge.target, [
      ...incoming.get(edge.target) ?? [],
      edge.source,
    ])
  }

  const start = startNodes[0]!
  const endIds = new Set(endNodes.map(node => node.id))

  if ((incoming.get(start.id)?.length ?? 0) > 0) {
    return '开始节点不能有入边'
  }

  if ((outgoing.get(start.id)?.length ?? 0) !== 1) {
    return '开始节点必须有且只有一条出边'
  }

  for (const end of endNodes) {
    if ((outgoing.get(end.id)?.length ?? 0) > 0) {
      return '结束节点不能有出边'
    }

    if ((incoming.get(end.id)?.length ?? 0) === 0) {
      return '结束节点必须至少有一条入边'
    }
  }

  for (const node of [
    ...approvalNodes,
    ...ccNodes,
  ]) {
    if ((incoming.get(node.id)?.length ?? 0) === 0) {
      return `节点「${node.data.name.trim()}」没有入边`
    }

    if ((outgoing.get(node.id)?.length ?? 0) === 0) {
      return `节点「${node.data.name.trim()}」没有出边`
    }
  }

  // 出边：多出边必须恰好一条默认边；优先级只在条件边之间比较
  for (const node of graph.nodes) {
    if (node.type === 'end') {
      continue
    }

    const edges = outgoing.get(node.id) ?? []
    const conditionEdges = edges.filter(edge => edge.data?.condition)
    const defaultEdges = edges.filter(edge => !edge.data?.condition)
    const label = `节点「${node.data.name.trim() || node.id}」`

    if (edges.length === 1 && conditionEdges.length === 1) {
      return `${label}只有一条出边，请直接配置节点条件，或增加分支`
    }

    if (edges.length > 1 && defaultEdges.length !== 1) {
      return `${label}有多条出边，必须恰好保留一条默认边`
    }

    const priorities = new Set<number>()

    for (const edge of conditionEdges) {
      const priority = edge.data?.priority ?? 0

      if (priorities.has(priority)) {
        return `${label}的出边优先级「${priority}」重复`
      }

      priorities.add(priority)

      const target = nodeMap.get(edge.target)
      const edgeLabel = `连线「${node.data.name.trim() || node.id} → ${target?.data.name.trim() || edge.target}」`
      const condition = edge.data?.condition
      const fieldKind = condition?.field
        ? options.formFieldKinds?.get(condition.field)
        : undefined
      const conditionError = validateCondition(condition, edgeLabel, options.formFields, fieldKind)

      if (conditionError) {
        return conditionError
      }
    }
  }

  // 从开始节点遍历：既能查环，也能查不可达节点
  const visited = new Set<string>()
  const visiting = new Set<string>()

  const hasCycle = (nodeId: string): boolean => {
    if (visiting.has(nodeId)) {
      return true
    }

    if (visited.has(nodeId)) {
      return false
    }

    visiting.add(nodeId)

    for (const edge of outgoing.get(nodeId) ?? []) {
      if (hasCycle(edge.target)) {
        return true
      }
    }

    visiting.delete(nodeId)
    visited.add(nodeId)

    return false
  }

  if (hasCycle(start.id)) {
    return '流程图存在环，请检查连线'
  }

  const reachable = new Set<string>()
  const queue = [
    start.id,
  ]

  while (queue.length > 0) {
    const currentId = queue.shift()!

    if (reachable.has(currentId)) {
      continue
    }

    reachable.add(currentId)

    for (const edge of outgoing.get(currentId) ?? []) {
      queue.push(edge.target)
    }
  }

  for (const node of graph.nodes) {
    const isEnd = endIds.has(node.id)

    if (!reachable.has(node.id)) {
      return `节点「${node.data.name.trim() || node.id}」不可达，请检查连线`
    }

    if (!isEnd && (outgoing.get(node.id)?.length ?? 0) === 0) {
      return `节点「${node.data.name.trim() || node.id}」没有后续连线`
    }
  }

  for (const node of approvalNodes) {
    const name = node.data.name.trim()
    const approverType = node.data.approverType

    if (!approverType || !ApprovalApproverTypeEnum.values.includes(approverType)) {
      return `节点「${name}」的审批人类型不正确`
    }

    const isAutoResolved = approverType === ApprovalApproverTypeEnum.SELF_SELECT
      || approverType === ApprovalApproverTypeEnum.DEPT_LEADER

    if (!isAutoResolved && (node.data.approverValues?.length ?? 0) === 0) {
      return `节点「${name}」需要选择审批人`
    }

    if (node.data.multiMode && !ApprovalMultiModeEnum.values.includes(node.data.multiMode)) {
      return `节点「${name}」的多人审批模式不正确`
    }
  }

  return null
}

/** 校验条件：字段、运算符、比较值三者必须完整且合法 */
function validateCondition(
  condition: IApprovalNodeCondition | null | undefined,
  label: string,
  formFields?: Set<string>,
  fieldKind?: ApprovalConditionFieldKind,
): string | null {
  if (!condition) {
    return null
  }

  if (!condition.field) {
    return `${label}选择了条件但缺少字段`
  }

  if (formFields && !formFields.has(condition.field)) {
    return `${label}的条件字段不在表单中`
  }

  if (!condition.operator || !ApprovalConditionOperatorEnum.values.includes(condition.operator)) {
    return `${label}的条件运算符不正确`
  }

  if (fieldKind && !getApprovalConditionOperators(fieldKind).includes(condition.operator)) {
    return `${label}的条件运算符与字段类型不匹配`
  }

  const values = (Array.isArray(condition.value)
    ? condition.value
    : condition.value === undefined
      ? []
      : [condition.value])
    .filter(item => item !== undefined && item !== null && item !== '')

  if (values.length > MAX_CONDITION_VALUES) {
    return `${label}的条件比较值不能超过 ${MAX_CONDITION_VALUES} 个`
  }

  if (condition.operator === ApprovalConditionOperatorEnum.IN
    || condition.operator === ApprovalConditionOperatorEnum.NOT_IN) {
    return values.length > 0
      ? null
      : `${label}的「属于 / 不属于」条件需要填写比较值`
  }

  if (condition.operator === ApprovalConditionOperatorEnum.EMPTY
    || condition.operator === ApprovalConditionOperatorEnum.NOT_EMPTY) {
    return null
  }

  const value = values[0]

  if (value === undefined) {
    return `${label}的条件需要填写比较值`
  }

  const numericOperators: string[] = [
    ApprovalConditionOperatorEnum.GT,
    ApprovalConditionOperatorEnum.GTE,
    ApprovalConditionOperatorEnum.LT,
    ApprovalConditionOperatorEnum.LTE,
  ]

  if ((numericOperators.includes(condition.operator) || fieldKind === 'number') && !Number.isFinite(Number(value))) {
    return `${label}的条件比较值必须是数字`
  }

  return null
}

/** 建图索引：按优先级与边 ID 排序，保证遍历结果稳定 */
function buildFlowIndex(graph: IApprovalFlowGraph): IFlowIndex {
  const nodeMap = new Map<string, IApprovalFlowNode>()
  const outgoing = new Map<string, IApprovalFlowEdge[]>()

  for (const node of graph.nodes) {
    nodeMap.set(node.id, node)
  }

  const sortedEdges = [...graph.edges].sort((a, b) =>
    (a.data?.priority ?? 0) - (b.data?.priority ?? 0) || a.id.localeCompare(b.id))

  for (const edge of sortedEdges) {
    outgoing.set(edge.source, [
      ...outgoing.get(edge.source) ?? [],
      edge,
    ])
  }

  return { nodeMap, outgoing }
}

/**
 * 选择一条出边：先按优先级匹配条件边，都命中不了时走默认边。
 *
 * 条件只读冻结的表单值，纯函数；校验保证多出边时一定存在默认边。
 */
function pickFlowEdge(
  edges: IApprovalFlowEdge[],
  formData: IApprovalFormValue,
): IApprovalFlowEdge | null {
  for (const edge of edges) {
    const condition = edge.data?.condition

    if (condition && evaluateApprovalNodeCondition(condition, formData)) {
      return edge
    }
  }

  return edges.find(edge => !edge.data?.condition) ?? null
}

/**
 * 从某个节点沿出边推进到下一个审批节点，中途的抄送节点自动通过。
 *
 * `fromNodeId` 为空表示从开始节点出发；返回 `approvalNode` 为空表示到达结束。
 */
export function advanceApprovalFlow(
  graph: IApprovalFlowGraph,
  fromNodeId: string | null,
  formData: IApprovalFormValue,
): IApprovalFlowAdvance {
  const { nodeMap, outgoing } = buildFlowIndex(graph)
  const start = graph.nodes.find(node => node.type === 'start')
  const sourceId = fromNodeId ?? start?.id
  const firstEdge = sourceId
    ? pickFlowEdge(outgoing.get(sourceId) ?? [], formData)
    : null
  const ccNodes: IApprovalFlowNode[] = []
  const visited = new Set<string>()
  let currentId: string | undefined = firstEdge?.target

  while (currentId) {
    if (visited.has(currentId)) {
      break
    }

    visited.add(currentId)

    const node = nodeMap.get(currentId)

    if (!node || node.type === 'start') {
      break
    }

    if (node.type === 'end') {
      return { ccNodes, approvalNode: null }
    }

    if (node.type === 'cc') {
      ccNodes.push(node)
      currentId = pickFlowEdge(outgoing.get(node.id) ?? [], formData)?.target
      continue
    }

    return { ccNodes, approvalNode: node }
  }

  return { ccNodes, approvalNode: null }
}

/**
 * 按冻结的表单值推导完整执行路径：条件只依赖表单值，提交后路径不再变化。
 *
 * 提交时用它剔除走不到的分支，运行时按节点 ID 依次推进。
 */
export function collectApprovalPath(
  graph: IApprovalFlowGraph,
  formData: IApprovalFormValue,
): IApprovalFlowPath {
  const approvalNodes: IApprovalFlowNode[] = []
  const ccNodes: IApprovalFlowNode[] = []
  const limit = graph.nodes.length + 1
  let fromNodeId: string | null = null

  for (let step = 0; step < limit; step += 1) {
    const advanced = advanceApprovalFlow(graph, fromNodeId, formData)

    ccNodes.push(...advanced.ccNodes)

    if (!advanced.approvalNode) {
      break
    }

    approvalNodes.push(advanced.approvalNode)
    fromNodeId = advanced.approvalNode.id
  }

  return { approvalNodes, ccNodes }
}

/**
 * 收集全部审批节点：从开始节点按优先级广度优先遍历。
 *
 * 线性图的结果与链路顺序一致；分支图按层次展开，用于「图 → 节点表」归一化。
 */
export function collectApprovalNodes(graph: IApprovalFlowGraph): IApprovalFlowNode[] {
  const { nodeMap, outgoing } = buildFlowIndex(graph)
  const start = graph.nodes.find(node => node.type === 'start')
  const visited = new Set<string>()
  const result: IApprovalFlowNode[] = []
  const queue: string[] = start
    ? [
        start.id,
      ]
    : []

  while (queue.length > 0) {
    const nodeId = queue.shift()!

    if (visited.has(nodeId)) {
      continue
    }

    visited.add(nodeId)

    const node = nodeMap.get(nodeId)

    if (!node) {
      continue
    }

    if (node.type === 'approval') {
      result.push(node)
    }

    for (const edge of outgoing.get(nodeId) ?? []) {
      if (!visited.has(edge.target)) {
        queue.push(edge.target)
      }
    }
  }

  return result
}
