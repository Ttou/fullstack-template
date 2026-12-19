import type { FindApprovalStatisticsReqDto } from '~shared/dtos'
import { EntityManager } from '@mikro-orm/mysql'
import { BadRequestException, Injectable } from '@nestjs/common'
import dayjs from 'dayjs'
import { approvalNow, parseApprovalTime } from '../approval-time'

/** 默认统计最近 90 天，避免无时间条件时全表扫描 */
const DEFAULT_RANGE_DAYS = 90
/** 单次统计最大范围 */
const MAX_RANGE_DAYS = 366

/** 平均值保留一位小数 */
function roundOne(value: unknown) {
  const number = Number(value)

  return Number.isFinite(number)
    ? Math.round(number * 10) / 10
    : 0
}

/**
 * 审批效率统计：所有聚合都在 SQL 内完成，不再把实例与任务全量加载到内存。
 *
 * 统计直接读业务表（`sys_approval_instance` / `sys_approval_task`），
 * 业务表才是审批状态与处理时间的事实来源。
 */
@Injectable()
export class ApprovalStatisticsService {
  constructor(private readonly em: EntityManager) {}

  async summary(dto: FindApprovalStatisticsReqDto) {
    const end = dto.endTime
      ? parseApprovalTime(dto.endTime)
      : approvalNow()
    const begin = dto.beginTime
      ? parseApprovalTime(dto.beginTime)
      : end.subtract(DEFAULT_RANGE_DAYS, 'day')

    if (!begin.isValid() || !end.isValid() || begin.isAfter(end)) {
      throw new BadRequestException('统计时间范围不正确')
    }

    if (end.diff(begin, 'day') > MAX_RANGE_DAYS) {
      throw new BadRequestException(`统计时间范围不能超过 ${MAX_RANGE_DAYS} 天`)
    }

    const em = this.em.fork()
    // 统一按业务时区格式化后的本地时间字符串比较，避免跨时区部署时与 datetime 列错位
    const params = [
      begin.format('YYYY-MM-DD HH:mm:ss'),
      end.format('YYYY-MM-DD HH:mm:ss'),
    ]
    const [summaryRows, templateRows, nodeRows, approverRows, dateRows] = await Promise.all([
      em.getConnection().execute(`
        select
          count(*) as total,
          coalesce(sum(status = 'APPROVED'), 0) as approved,
          coalesce(sum(status = 'REJECTED'), 0) as rejected,
          coalesce(sum(status = 'PENDING'), 0) as pending,
          coalesce(sum(status = 'CANCELED'), 0) as canceled,
          avg(
            case
              when status in ('APPROVED', 'REJECTED') and finished_at is not null
                then timestampdiff(second, submitted_at, finished_at) / 3600
            end
          ) as avg_hours
        from sys_approval_instance
        where is_delete = '0' and submitted_at between ? and ?
      `, params) as Promise<Array<Record<string, unknown>>>,
      em.getConnection().execute(`
        select
          template_id,
          coalesce(json_unquote(json_extract(template_snapshot, '$.templateName')), template_id) as template_name,
          count(*) as total,
          coalesce(sum(status = 'APPROVED'), 0) as approved,
          coalesce(sum(status = 'REJECTED'), 0) as rejected,
          coalesce(sum(status = 'PENDING'), 0) as pending,
          coalesce(sum(status = 'CANCELED'), 0) as canceled,
          avg(
            case
              when status in ('APPROVED', 'REJECTED') and finished_at is not null
                then timestampdiff(second, submitted_at, finished_at) / 3600
            end
          ) as avg_hours
        from sys_approval_instance
        where is_delete = '0' and submitted_at between ? and ?
        group by template_id, template_name
        order by total desc
      `, params) as Promise<Array<Record<string, unknown>>>,
      em.getConnection().execute(`
        select
          i.template_id,
          coalesce(json_unquote(json_extract(i.template_snapshot, '$.templateName')), i.template_id) as template_name,
          t.node_order,
          t.node_name,
          count(*) as handled_count,
          avg(timestampdiff(second, t.created_at, t.acted_at) / 3600) as avg_handle_hours
        from sys_approval_task t
        inner join sys_approval_instance i on i.id = t.instance_id
        where i.is_delete = '0'
          and i.submitted_at between ? and ?
          and t.status in ('APPROVED', 'REJECTED')
          and t.acted_at is not null
        group by i.template_id, template_name, t.node_order, t.node_name
        order by handled_count desc
      `, params) as Promise<Array<Record<string, unknown>>>,
      em.getConnection().execute(`
        select
          t.approver_id,
          coalesce(u.nick_name, t.approver_id) as approver_name,
          count(*) as handled_count,
          coalesce(sum(t.status = 'APPROVED'), 0) as approved_count,
          coalesce(sum(t.status = 'REJECTED'), 0) as rejected_count,
          avg(timestampdiff(second, t.created_at, t.acted_at) / 3600) as avg_handle_hours
        from sys_approval_task t
        inner join sys_approval_instance i on i.id = t.instance_id
        left join sys_user u on u.id = t.approver_id
        where i.is_delete = '0'
          and i.submitted_at between ? and ?
          and t.status in ('APPROVED', 'REJECTED')
          and t.acted_at is not null
        group by t.approver_id, approver_name
        order by handled_count desc
      `, params) as Promise<Array<Record<string, unknown>>>,
      em.getConnection().execute(`
        select
          date(submitted_at) as date,
          count(*) as total,
          coalesce(sum(status = 'APPROVED'), 0) as approved,
          coalesce(sum(status = 'REJECTED'), 0) as rejected,
          coalesce(sum(status = 'CANCELED'), 0) as canceled
        from sys_approval_instance
        where is_delete = '0' and submitted_at between ? and ?
        group by date(submitted_at)
        order by date asc
      `, params) as Promise<Array<Record<string, unknown>>>,
    ])

    const summaryRow = summaryRows[0] ?? {}
    const approved = Number(summaryRow.approved ?? 0)
    const rejected = Number(summaryRow.rejected ?? 0)
    const resolved = approved + rejected

    return {
      summary: {
        total: Number(summaryRow.total ?? 0),
        approved,
        rejected,
        pending: Number(summaryRow.pending ?? 0),
        canceled: Number(summaryRow.canceled ?? 0),
        approvalRate: resolved === 0
          ? 0
          : Math.round(approved / resolved * 1000) / 10,
        avgDurationHours: roundOne(summaryRow.avg_hours),
      },
      byTemplate: templateRows.map(row => ({
        templateId: String(row.template_id),
        templateName: String(row.template_name),
        total: Number(row.total ?? 0),
        approved: Number(row.approved ?? 0),
        rejected: Number(row.rejected ?? 0),
        pending: Number(row.pending ?? 0),
        canceled: Number(row.canceled ?? 0),
        avgDurationHours: roundOne(row.avg_hours),
      })),
      byNode: nodeRows.map(row => ({
        templateId: String(row.template_id),
        templateName: String(row.template_name),
        nodeOrder: Number(row.node_order),
        nodeName: String(row.node_name),
        handledCount: Number(row.handled_count ?? 0),
        avgHandleHours: roundOne(row.avg_handle_hours),
      })),
      byApprover: approverRows.map(row => ({
        approverId: String(row.approver_id),
        approverName: String(row.approver_name),
        handledCount: Number(row.handled_count ?? 0),
        approvedCount: Number(row.approved_count ?? 0),
        rejectedCount: Number(row.rejected_count ?? 0),
        avgHandleHours: roundOne(row.avg_handle_hours),
      })),
      byDate: dateRows.map(row => ({
        date: typeof row.date === 'string'
          ? row.date.slice(0, 10)
          : dayjs(row.date as Date).format('YYYY-MM-DD'),
        total: Number(row.total ?? 0),
        approved: Number(row.approved ?? 0),
        rejected: Number(row.rejected ?? 0),
        canceled: Number(row.canceled ?? 0),
      })),
    }
  }
}
