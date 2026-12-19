import type { IApprovalInstanceStatusEnum, IYesOrNoEnum } from '~shared/enums'
import type { IApprovalFormValue } from '~shared/types'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDateString, IsInt, IsNotEmpty, IsObject, IsOptional, IsString, IsUUID, MaxLength, Min, ValidateNested } from 'class-validator'
import { SysApprovalInstanceEntityDto, SysApprovalTaskEntityDto, SysApprovalTemplateEntityDto } from '~shared/dtos/for-db'
import { ApprovalInstanceStatusEnumValues, YesOrNoEnumMap, YesOrNoEnumValues } from '~shared/enums'
import { PageReqDto, PageResDto } from '../page.dto'
import { IsEnumValues } from '../validators'

/**
 * 发起人自选节点：节点序号 + 申请人选择的审批人
 */
export class ApprovalNodeApproverReqDto {
  @ApiProperty({ description: '节点序号' })
  @IsInt({ message: '节点序号必须是整数' })
  @Min(1, { message: '节点序号从 1 开始' })
  nodeOrder!: number

  @ApiProperty({
    description: '审批人用户 ID',
    type: 'array',
    items: {
      type: 'string',
    },
  })
  @IsArray({ message: '审批人必须是数组' })
  @ArrayMinSize(1, { message: '自选节点至少选择一位审批人' })
  @ArrayMaxSize(50, { message: '单节点审批人不能超过 50 个' })
  @IsUUID('7', { each: true, message: '审批人 ID 格式不正确' })
  approverIds!: string[]
}

/**
 * 发起审批请求
 */
export class SubmitApprovalInstanceReqDto {
  @ApiProperty({ description: '模板 ID' })
  @IsUUID('7', { message: '模板 ID 格式不正确' })
  templateId!: string

  @ApiPropertyOptional({ description: '标题，默认「模板名 - 发起人 - 日期」' })
  @IsOptional()
  @IsString()
  @MaxLength(128, { message: '标题不能超过 128 字' })
  title?: string

  @ApiProperty({ description: '表单值', type: Object })
  @IsObject({ message: '表单值必须是对象' })
  formData!: IApprovalFormValue

  @ApiPropertyOptional({
    description: '「发起人自选」节点的审批人，只对生效的自选节点生效',
    type: () => [ApprovalNodeApproverReqDto],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20, { message: '自选审批节点不能超过 20 个' })
  @ValidateNested({ each: true })
  @Type(() => ApprovalNodeApproverReqDto)
  nodeApprovers?: ApprovalNodeApproverReqDto[]

  @ApiPropertyOptional({ description: '驳回后重新提交的来源实例 ID' })
  @IsOptional()
  @IsUUID('7', { message: '来源实例 ID 格式不正确' })
  resubmitFromId?: string

  @ApiPropertyOptional({ description: '幂等请求 ID，用于防止重复提交' })
  @IsOptional()
  @IsUUID('7', { message: '幂等请求 ID 格式不正确' })
  requestId?: string

  @ApiPropertyOptional({ description: '模板已更新时是否确认继续重新提交' })
  @IsOptional()
  @IsBoolean()
  confirmResubmitVersionChange?: boolean
}

/**
 * 需要发起人自选审批人的节点
 */
export class ApprovalSelfSelectNodeDto {
  @ApiProperty({ description: '节点序号' })
  nodeOrder!: number

  @ApiProperty({ description: '节点名称' })
  nodeName!: string

  @ApiProperty({ description: '多人审批模式' })
  multiMode!: string
}

/**
 * 发起页可选模板：附上需要申请人选人的节点
 */
export class ApprovalAvailableTemplateDto extends SysApprovalTemplateEntityDto {
  @ApiProperty({
    description: '需要发起人自选审批人的节点',
    type: () => [ApprovalSelfSelectNodeDto],
  })
  selfSelectNodes!: ApprovalSelfSelectNodeDto[]
}

/**
 * 自选审批人候选人：申请人没有用户管理权限，这里只暴露昵称与 ID
 */
export class ApprovalApproverCandidateDto {
  @ApiProperty({ description: '用户 ID' })
  id!: string

  @ApiProperty({ description: '昵称' })
  nickName!: string
}

/**
 * 我的申请分页查询（按发起人与标题 / 状态 / 时间过滤）
 */
export class FindMyApprovalInstancePageReqDto extends PageReqDto {
  @ApiPropertyOptional({ description: '标题' })
  @IsOptional()
  @IsString()
  title?: string

  @ApiPropertyOptional({ description: '实例状态', enum: ApprovalInstanceStatusEnumValues })
  @IsOptional()
  @IsEnumValues(ApprovalInstanceStatusEnumValues, { message: '实例状态不正确' })
  status?: IApprovalInstanceStatusEnum

  @ApiPropertyOptional({ description: '申请时间（createdAt）开始，按业务时区解析' })
  @IsOptional()
  @IsDateString({}, { message: '开始时间格式不正确' })
  beginTime?: string

  @ApiPropertyOptional({ description: '申请时间（createdAt）结束，按业务时区解析' })
  @IsOptional()
  @IsDateString({}, { message: '结束时间格式不正确' })
  endTime?: string
}

/**
 * 待我审批 / 我审批的分页查询：标题与申请时间（createdAt）过滤的是实例
 */
export class FindApprovalTaskPageReqDto extends PageReqDto {
  @ApiPropertyOptional({ description: '标题' })
  @IsOptional()
  @IsString()
  title?: string

  @ApiPropertyOptional({ description: '申请时间（createdAt）开始，按业务时区解析' })
  @IsOptional()
  @IsDateString({}, { message: '开始时间格式不正确' })
  beginTime?: string

  @ApiPropertyOptional({ description: '申请时间（createdAt）结束，按业务时区解析' })
  @IsOptional()
  @IsDateString({}, { message: '结束时间格式不正确' })
  endTime?: string
}

/**
 * 审批实例列表摘要：不返回 templateSnapshot 与 formData，减少列表响应体积
 */
export class ApprovalInstanceSummaryDto {
  @ApiProperty({ description: '实例 ID' })
  id!: string

  @ApiProperty({ description: '模板 ID' })
  templateId!: string

  @ApiProperty({ description: '模板名称' })
  templateName!: string

  @ApiProperty({ description: '标题' })
  title!: string

  @ApiProperty({ description: '发起人 ID' })
  applicantId!: string

  @ApiProperty({ description: '实例状态' })
  status!: string

  @ApiProperty({ description: '当前节点序号', nullable: true })
  currentNodeOrder!: number | null

  @ApiProperty({ description: '提交时间', type: Date })
  submittedAt!: Date

  @ApiProperty({ description: '结束时间', type: Date, nullable: true })
  finishedAt!: Date | null

  @ApiProperty({ description: '工作流状态', nullable: true })
  workflowStatus!: string | null

  @ApiProperty({ description: '创建时间', type: Date })
  createdAt!: Date

  @ApiProperty({ description: '更新时间', type: Date })
  updatedAt!: Date
}

export class FindMyApprovalInstancePageResDto extends PageResDto<ApprovalInstanceSummaryDto> {
  @ApiProperty({
    description: '分页数据',
    type: () => [ApprovalInstanceSummaryDto],
  })
  override data: ApprovalInstanceSummaryDto[] = []
}

/**
 * 管理员全量审批分页查询：复用我的申请的筛选条件
 */
export class FindAllApprovalInstancePageReqDto extends FindMyApprovalInstancePageReqDto {}

/**
 * 管理员全量审批列表项：实例信息 + 发起人名称
 */
export class ApprovalAdminInstanceItemDto extends ApprovalInstanceSummaryDto {
  @ApiProperty({ description: '发起人名称' })
  applicantName!: string
}

export class FindAllApprovalInstancePageResDto extends PageResDto<ApprovalAdminInstanceItemDto> {
  @ApiProperty({
    description: '分页数据',
    type: () => [ApprovalAdminInstanceItemDto],
  })
  override data: ApprovalAdminInstanceItemDto[] = []
}

/**
 * 抄送我的分页查询：在实例筛选基础上支持按已读状态过滤
 */
export class FindMyApprovalCcPageReqDto extends FindMyApprovalInstancePageReqDto {
  @ApiPropertyOptional({ description: '是否已读', enum: YesOrNoEnumValues })
  @IsOptional()
  @IsEnumValues(YesOrNoEnumValues, { message: '已读状态不正确' })
  isRead?: IYesOrNoEnum
}

/**
 * 抄送我的列表项：实例信息 + 抄送记录
 */
export class ApprovalCcItemDto extends ApprovalInstanceSummaryDto {
  @ApiProperty({ description: '抄送记录 ID' })
  ccId!: string

  @ApiProperty({ description: '是否已读', enum: YesOrNoEnumMap })
  isRead!: IYesOrNoEnum
}

export class FindMyApprovalCcPageResDto extends PageResDto<ApprovalCcItemDto> {
  @ApiProperty({
    description: '分页数据',
    type: () => [ApprovalCcItemDto],
  })
  override data: ApprovalCcItemDto[] = []
}

/**
 * 待办 / 已办列表项：实例信息 + 我的任务
 */
export class ApprovalTaskItemDto extends ApprovalInstanceSummaryDto {
  @ApiProperty({ description: '我的任务 ID' })
  taskId!: string

  @ApiProperty({ description: '待办生成时间', type: Date })
  taskCreatedAt!: Date

  @ApiProperty({ description: '任务状态' })
  taskStatus!: string

  @ApiProperty({ description: '节点序号' })
  taskNodeOrder!: number

  @ApiProperty({ description: '节点名称' })
  taskNodeName!: string

  @ApiProperty({ description: '处理时间', type: Date, nullable: true })
  taskActedAt!: Date | null

  @ApiProperty({ description: '委托来源审批人名称，非委托任务为空', type: String, nullable: true })
  taskOriginApproverName!: string | null
}

export class FindApprovalTaskPageResDto extends PageResDto<ApprovalTaskItemDto> {
  @ApiProperty({
    description: '分页数据',
    type: () => [ApprovalTaskItemDto],
  })
  override data: ApprovalTaskItemDto[] = []
}

/**
 * 节点进度：节点定义 + 该节点下的任务
 */
export class ApprovalCcUserDto {
  @ApiProperty({ description: '用户 ID' })
  id!: string

  @ApiProperty({ description: '用户昵称' })
  nickName!: string
}

export class ApprovalLogItemDto {
  @ApiProperty({ description: '日志 ID' })
  id!: string

  @ApiProperty({ description: '操作人 ID' })
  operatorId!: string

  @ApiProperty({ description: '操作人名称' })
  operatorName!: string

  @ApiProperty({ description: '动作' })
  action!: string

  @ApiProperty({ description: '动作详情', type: Object, nullable: true })
  detail!: Record<string, unknown> | null

  @ApiProperty({ description: '发生时间', type: Date })
  createdAt!: Date
}

export class ApprovalNodeProgressDto {
  @ApiProperty({ description: '节点序号' })
  nodeOrder!: number

  @ApiProperty({ description: '节点名称' })
  nodeName!: string

  @ApiProperty({ description: '多人审批模式' })
  multiMode!: string

  @ApiProperty({
    description: '节点任务',
    type: () => [SysApprovalTaskEntityDto],
  })
  tasks!: SysApprovalTaskEntityDto[]

  @ApiProperty({
    description: '审批人名称（与任务顺序一致）',
    type: 'array',
    items: { type: 'string' },
  })
  approverNames!: string[]

  @ApiProperty({
    description: '委托来源审批人名称（与任务顺序一致，非委托任务为空字符串）',
    type: 'array',
    items: { type: 'string' },
  })
  originApproverNames!: string[]

  @ApiProperty({
    description: '转交来源审批人名称（与任务顺序一致，非转交任务为空字符串）',
    type: 'array',
    items: { type: 'string' },
  })
  transferFromNames!: string[]
}

/**
 * 实例详情：实例 + 节点进度 + 流转日志 + 当前用户可处理的待办
 */
export class ApprovalInstanceDetailResDto {
  @ApiProperty({
    description: '实例',
    type: () => SysApprovalInstanceEntityDto,
  })
  instance!: SysApprovalInstanceEntityDto

  @ApiProperty({ description: '发起人名称' })
  applicantName!: string

  @ApiProperty({ description: '发起人部门名称', nullable: true })
  applicantDeptName!: string | null

  @ApiProperty({
    description: '抄送人',
    type: () => [ApprovalCcUserDto],
  })
  ccUsers!: ApprovalCcUserDto[]

  @ApiProperty({ description: '重新提交来源标题', nullable: true })
  resubmitFromTitle!: string | null

  @ApiProperty({
    description: '节点进度',
    type: () => [ApprovalNodeProgressDto],
  })
  nodes!: ApprovalNodeProgressDto[]

  @ApiProperty({
    description: '流转日志',
    type: () => [ApprovalLogItemDto],
  })
  logs!: ApprovalLogItemDto[]

  @ApiProperty({
    description: '当前用户在该实例上的待办任务',
    type: () => SysApprovalTaskEntityDto,
    nullable: true,
  })
  myTask!: SysApprovalTaskEntityDto | null
}

/**
 * 待办数量
 */
export class ApprovalTodoCountResDto {
  @ApiProperty({ description: '待办数量' })
  count!: number

  @ApiProperty({ description: '抄送未读数量' })
  ccUnreadCount!: number
}

/**
 * 路径参数：审批相关资源 ID
 */
export class ApprovalIdParamDto {
  @ApiProperty({ description: 'ID' })
  @IsUUID('7', { message: 'ID 格式不正确' })
  id!: string
}

/**
 * 发起人撤回
 */
export class CancelApprovalInstanceReqDto {
  @ApiPropertyOptional({ description: '撤回原因' })
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: '撤回原因不能为空' })
  reason?: string
}
