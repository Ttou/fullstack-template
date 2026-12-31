/**
 * 定时任务接口：任务定义维护、启停、手动执行与处理器选项。
 */

import { Can } from '@nestjs/authorization'
import { Body, Controller, Delete, Get, Post } from '@nestjs/common'
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { OperLog } from '~server/interceptors'
import { PermissionPolicy } from '~server/policies'
import { CreateMonitorJobReqDto, FindMonitorJobPageReqDto, FindMonitorJobPageResDto, FindMonitorJobTaskOptionResDto, RemoveReqDto, RunMonitorJobReqDto, UpdateMonitorJobAvailableReqDto, UpdateMonitorJobReqDto } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'
import { MonitorJobService } from './job.service'

@ApiTags('定时任务接口')
@ApiBearerAuth()
@Controller()
/** 定时任务管理接口 */
export class MonitorJobController {
  constructor(
    private monitorJobService: MonitorJobService,
  ) {}

  @ApiOperation({ summary: '分页查询定时任务' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: FindMonitorJobPageResDto,
  })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.MONITOR_JOB_FIND_PAGE])
  @Post('findPage')
  async findPage(@Body({ schema: FindMonitorJobPageReqDto }) dto: FindMonitorJobPageReqDto,
  ) {
    return await this.monitorJobService.findPage(dto)
  }

  @ApiOperation({ summary: '查询定时任务处理器选项' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: FindMonitorJobTaskOptionResDto,

    isArray: true,
  })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.MONITOR_JOB_FIND_PAGE])
  @Get('findTaskOptions')
  async findTaskOptions() {
    return await this.monitorJobService.findTaskOptions()
  }

  @ApiOperation({ summary: '创建定时任务' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '定时任务', businessType: OperLogBusinessTypeEnum.INSERT })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.MONITOR_JOB_CREATE])
  @Post('create')
  async create(@Body({ schema: CreateMonitorJobReqDto }) dto: CreateMonitorJobReqDto,
  ) {
    return await this.monitorJobService.create(dto)
  }

  @ApiOperation({ summary: '更新定时任务' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '定时任务', businessType: OperLogBusinessTypeEnum.UPDATE })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.MONITOR_JOB_UPDATE])
  @Post('update')
  async update(@Body({ schema: UpdateMonitorJobReqDto }) dto: UpdateMonitorJobReqDto,
  ) {
    return await this.monitorJobService.update(dto)
  }

  @ApiOperation({ summary: '启用或停用定时任务' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '定时任务', businessType: OperLogBusinessTypeEnum.UPDATE })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.MONITOR_JOB_TOGGLE_AVAILABLE])
  @Post('toggleAvailable')
  async toggleAvailable(@Body({ schema: UpdateMonitorJobAvailableReqDto }) dto: UpdateMonitorJobAvailableReqDto,
  ) {
    return await this.monitorJobService.toggleAvailable(dto)
  }

  @ApiOperation({ summary: '手动执行定时任务' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '定时任务', businessType: OperLogBusinessTypeEnum.OTHER })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.MONITOR_JOB_RUN])
  @Post('run')
  async run(@Body({ schema: RunMonitorJobReqDto }) dto: RunMonitorJobReqDto,
  ) {
    return await this.monitorJobService.run(dto)
  }

  @ApiOperation({ summary: '删除定时任务' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '定时任务', businessType: OperLogBusinessTypeEnum.DELETE })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.MONITOR_JOB_REMOVE])
  @Delete('remove')
  async remove(@Body({ schema: RemoveReqDto }) dto: RemoveReqDto,
  ) {
    return await this.monitorJobService.remove(dto)
  }
}
