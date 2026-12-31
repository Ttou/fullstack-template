/**
 * 仪表盘统计概览的响应 DTO。
 */
import { ApiProperty } from '@nestjs/swagger'

/**
 * 仪表盘统计概览
 */
class DashboardTotalsDto {
  @ApiProperty({ description: '用户数', type: Number })
  users!: number

  @ApiProperty({ description: '角色数', type: Number })
  roles!: number

  @ApiProperty({ description: '部门数', type: Number })
  depts!: number

  @ApiProperty({ description: '岗位数', type: Number })
  posts!: number

  @ApiProperty({ description: '文件数', type: Number })
  storageFiles!: number

  @ApiProperty({ description: '今日登录次数', type: Number })
  todayLogins!: number

  @ApiProperty({ description: '今日操作次数', type: Number })
  todayOpers!: number
}

/**
 * 最近登录记录
 */
class DashboardRecentLoginDto {
  @ApiProperty({ description: '主键' })
  id!: string

  @ApiProperty({ description: '用户账号' })
  userName!: string

  @ApiProperty({ description: 'IP地址' })
  ip!: string

  @ApiProperty({ description: '登录地点' })
  location!: string

  @ApiProperty({ description: '登录状态', type: Number })
  status!: number

  @ApiProperty({ description: '登录时间' })
  operateTime!: Date
}

/**
 * 仪表盘统计概览
 *
 * 用户 / 角色 / 部门 / 岗位 / 文件数量、在线用户数与今日登录、操作次数
 */
export class FindDashboardSummaryResDto {
  @ApiProperty({
    description: '统计概览',
    type: () => DashboardTotalsDto,
  })
  totals!: DashboardTotalsDto

  @ApiProperty({
    description: '最近登录记录',
    type: () => [DashboardRecentLoginDto],
  })
  recentLogins!: DashboardRecentLoginDto[]
}
