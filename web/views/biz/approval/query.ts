/**
 * 审批列表查询参数归一化。
 *
 * 各列表页搜索区的日期区间统一用 `createdAt`（实例申请时间），后端按业务时区解析为
 * `beginTime` / `endTime` 过滤实例 `createdAt`，避免每个页面各写一遍。
 */

/** 把表格搜索参数里的日期区间拆成后端需要的开始 / 结束时间，并移除原字段 */
export function normalizeApprovalListQuery(params: Record<string, unknown>): Record<string, unknown> {
  // 只做浅拷贝：仅删除 / 新增顶层字段，不修改调用方传入的对象
  const query = {
    ...params,
  }
  const range = query.createdAt

  if (Array.isArray(range) && range.length === 2) {
    query.beginTime = range[0]
    query.endTime = range[1]
  }

  delete query.createdAt

  return query
}
