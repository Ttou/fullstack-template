/**
 * 仪表盘统计概览的响应 DTO。
 */
import { z } from 'zod'

/**
 * 仪表盘统计概览
 */
const DashboardTotalsDto = z.object({
  users: z.number().describe('用户数'),
  roles: z.number().describe('角色数'),
  depts: z.number().describe('部门数'),
  posts: z.number().describe('岗位数'),
  storageFiles: z.number().describe('文件数'),
  todayLogins: z.number().describe('今日登录次数'),
  todayOpers: z.number().describe('今日操作次数'),
}).meta({ id: 'DashboardTotalsDto', description: '仪表盘统计概览' })

/**
 * 最近登录记录
 */
const DashboardRecentLoginDto = z.object({
  id: z.string().describe('主键'),
  userName: z.string().describe('用户账号'),
  ip: z.string().describe('IP地址'),
  location: z.string().describe('登录地点'),
  status: z.number().describe('登录状态'),
  operateTime: z.date().describe('登录时间'),
}).meta({ id: 'DashboardRecentLoginDto', description: '最近登录记录' })

/**
 * 仪表盘统计概览
 *
 * 用户 / 角色 / 部门 / 岗位 / 文件数量与今日登录、操作次数
 */
export const FindDashboardSummaryResDto = z.object({
  totals: DashboardTotalsDto.describe('统计概览'),
  recentLogins: z.array(DashboardRecentLoginDto).describe('最近登录记录'),
}).meta({ id: 'FindDashboardSummaryResDto', description: '仪表盘统计概览' })

export type FindDashboardSummaryResDto = z.infer<typeof FindDashboardSummaryResDto>
