/**
 * 调度日志接口：分页查询、批量删除与清空。
 */

import { Can } from '@nestjs/authorization'
import { Body, Controller, Delete, Post } from '@nestjs/common'
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { OperLog } from '~server/interceptors'
import { PermissionPolicy } from '~server/policies'
import { FindMonitorJobLogPageReqDto, FindMonitorJobLogPageResDto, RemoveReqDto } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'
import { MonitorJobLogService } from './job-log.service'

@ApiTags('调度日志接口')
@ApiBearerAuth()
@Controller()
/** 调度日志查询与清理接口 */
export class MonitorJobLogController {
  constructor(
    private monitorJobLogService: MonitorJobLogService,
  ) {}

  @ApiOperation({ summary: '分页查询调度日志' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: FindMonitorJobLogPageResDto,
  })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.MONITOR_JOB_LOG_FIND_PAGE])
  @Post('findPage')
  async findPage(@Body({ schema: FindMonitorJobLogPageReqDto }) dto: FindMonitorJobLogPageReqDto,
  ) {
    return await this.monitorJobLogService.findPage(dto)
  }

  @ApiOperation({ summary: '删除调度日志' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '调度日志', businessType: OperLogBusinessTypeEnum.DELETE })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.MONITOR_JOB_LOG_REMOVE])
  @Delete('remove')
  async remove(@Body({ schema: RemoveReqDto }) dto: RemoveReqDto,
  ) {
    return await this.monitorJobLogService.remove(dto)
  }

  @ApiOperation({ summary: '清空调度日志' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '调度日志', businessType: OperLogBusinessTypeEnum.CLEAN })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.MONITOR_JOB_LOG_CLEAR])
  @Delete('clear')
  async clear() {
    return await this.monitorJobLogService.clear()
  }
}
