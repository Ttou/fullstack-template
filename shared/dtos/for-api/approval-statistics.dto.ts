import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsDateString, IsOptional } from 'class-validator'

/**
 * 审批效率统计查询：按实例提交时间过滤
 */
export class FindApprovalStatisticsReqDto {
  @ApiPropertyOptional({ description: '提交时间（submittedAt）开始，按业务时区解析' })
  @IsOptional()
  @IsDateString({}, { message: '开始时间格式不正确' })
  beginTime?: string

  @ApiPropertyOptional({ description: '提交时间（submittedAt）结束，按业务时区解析' })
  @IsOptional()
  @IsDateString({}, { message: '结束时间格式不正确' })
  endTime?: string
}

/**
 * 审批效率总览
 */
export class ApprovalStatisticsSummaryDto {
  @ApiProperty({ description: '审批单总数' })
  total!: number

  @ApiProperty({ description: '已通过' })
  approved!: number

  @ApiProperty({ description: '已驳回' })
  rejected!: number

  @ApiProperty({ description: '审批中' })
  pending!: number

  @ApiProperty({ description: '已撤回' })
  canceled!: number

  @ApiProperty({ description: '通过率（%，已结束单中通过占比）' })
  approvalRate!: number

  @ApiProperty({ description: '平均办结时长（小时）' })
  avgDurationHours!: number
}

/**
 * 按模板统计
 */
export class ApprovalStatisticsTemplateDto {
  @ApiProperty({ description: '模板 ID' })
  templateId!: string

  @ApiProperty({ description: '模板名称' })
  templateName!: string

  @ApiProperty({ description: '审批单总数' })
  total!: number

  @ApiProperty({ description: '已通过' })
  approved!: number

  @ApiProperty({ description: '已驳回' })
  rejected!: number

  @ApiProperty({ description: '审批中' })
  pending!: number

  @ApiProperty({ description: '已撤回' })
  canceled!: number

  @ApiProperty({ description: '平均办结时长（小时）' })
  avgDurationHours!: number
}

/**
 * 按节点统计
 */
export class ApprovalStatisticsNodeDto {
  @ApiProperty({ description: '模板 ID' })
  templateId!: string

  @ApiProperty({ description: '模板名称' })
  templateName!: string

  @ApiProperty({ description: '节点序号' })
  nodeOrder!: number

  @ApiProperty({ description: '节点名称' })
  nodeName!: string

  @ApiProperty({ description: '已处理任务数（同意 + 驳回）' })
  handledCount!: number

  @ApiProperty({ description: '平均处理时长（小时）' })
  avgHandleHours!: number
}

/**
 * 按审批人统计
 */
export class ApprovalStatisticsApproverDto {
  @ApiProperty({ description: '审批人 ID' })
  approverId!: string

  @ApiProperty({ description: '审批人名称' })
  approverName!: string

  @ApiProperty({ description: '已处理任务数' })
  handledCount!: number

  @ApiProperty({ description: '同意数量' })
  approvedCount!: number

  @ApiProperty({ description: '驳回数量' })
  rejectedCount!: number

  @ApiProperty({ description: '平均处理时长（小时）' })
  avgHandleHours!: number
}

/**
 * 按提交日期趋势
 */
export class ApprovalStatisticsTrendDto {
  @ApiProperty({ description: '日期 YYYY-MM-DD' })
  date!: string

  @ApiProperty({ description: '提交数量' })
  total!: number

  @ApiProperty({ description: '通过数量' })
  approved!: number

  @ApiProperty({ description: '驳回数量' })
  rejected!: number

  @ApiProperty({ description: '撤回数量' })
  canceled!: number
}

/**
 * 审批效率统计结果
 */
export class FindApprovalStatisticsResDto {
  @ApiProperty({
    description: '总览',
    type: () => ApprovalStatisticsSummaryDto,
  })
  summary!: ApprovalStatisticsSummaryDto

  @ApiProperty({
    description: '按模板统计',
    type: () => [ApprovalStatisticsTemplateDto],
  })
  byTemplate!: ApprovalStatisticsTemplateDto[]

  @ApiProperty({
    description: '按节点统计',
    type: () => [ApprovalStatisticsNodeDto],
  })
  byNode!: ApprovalStatisticsNodeDto[]

  @ApiProperty({
    description: '按审批人统计',
    type: () => [ApprovalStatisticsApproverDto],
  })
  byApprover!: ApprovalStatisticsApproverDto[]

  @ApiProperty({
    description: '按提交日期趋势',
    type: () => [ApprovalStatisticsTrendDto],
  })
  byDate!: ApprovalStatisticsTrendDto[]
}
