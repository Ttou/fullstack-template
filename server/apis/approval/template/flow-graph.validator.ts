import type { IApprovalFlowGraph, IApprovalFormSchema, IApprovalNodeSnapshot } from '~shared/types'
import { BadRequestException } from '@nestjs/common'
import { ApprovalApproverTypeEnum, ApprovalMultiModeEnum } from '~shared/enums'
import { collectApprovalNodes, flattenApprovalWidgets, getApprovalConditionFieldKind, validateApprovalFlowGraph } from '~shared/utils'

/**
 * 校验流程图并归一化成节点表数据。
 *
 * 流程图是模板配置与运行态推进的唯一来源；节点表只是派生数据，用于
 * 发起时的自选审批人选择、详情展示与统计，不再接受外部直接写入。
 */
export function normalizeFlowGraphToNodeInputs(
  graph: IApprovalFlowGraph,
  formSchema: IApprovalFormSchema,
): IApprovalNodeSnapshot[] {
  const widgets = flattenApprovalWidgets(formSchema)
    .filter(widget => Boolean(widget.field))
  const formFields = new Set(widgets.map(widget => widget.field))
  const formFieldKinds = new Map(widgets.map(widget => [
    widget.field,
    getApprovalConditionFieldKind(widget.name),
  ]))
  const error = validateApprovalFlowGraph(graph, {
    formFields,
    formFieldKinds,
  })

  if (error) {
    throw new BadRequestException(error)
  }

  return collectApprovalNodes(graph).map((node, index) => ({
    nodeId: node.id,
    nodeOrder: index + 1,
    nodeName: node.data.name.trim(),
    approverType: node.data.approverType ?? ApprovalApproverTypeEnum.USER,
    approverValues: node.data.approverValues ?? [],
    multiMode: node.data.multiMode ?? ApprovalMultiModeEnum.ANY,
    allowTransfer: node.data.allowTransfer ?? true,
  }))
}

/** 抽出图里所有抄送人：用于保存前校验用户是否存在 */
export function collectFlowGraphCcUserIds(graph?: IApprovalFlowGraph | null): string[] {
  if (!graph) {
    return []
  }

  return [
    ...new Set(graph.nodes
      .filter(node => node.type === 'cc')
      .flatMap(node => node.data.ccUserIds ?? [])
      .filter(Boolean)),
  ]
}
