/**
 * 操作日志接口：分页查询、查看详情、批量删除、清空与导出 Excel。
 */

import { Can } from '@nestjs/authorization'
import { Body, Controller, Delete, Post } from '@nestjs/common'
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { ExcelService } from '~nestjs-modules/excel'
import { OperLog } from '~server/interceptors'
import { PermissionPolicy } from '~server/policies'
import { FindMonitorOperLogDetailReqDto, FindMonitorOperLogDetailResDto, FindMonitorOperLogPageReqDto, FindMonitorOperLogPageResDto, RemoveReqDto } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'
import { exportMonitorOperLogExcel } from './oper-log.excel'
import { MonitorOperLogService } from './oper-log.service'

@ApiTags('操作日志接口')
@ApiBearerAuth()
@Controller()
/** 操作日志查询与导出接口 */
export class MonitorOperLogController {
  constructor(
    private monitorOperLogService: MonitorOperLogService,
    private excelService: ExcelService,
  ) {}

  @ApiOperation({ summary: '分页查询操作日志' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: FindMonitorOperLogPageResDto,
  })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.MONITOR_OPER_LOG_FIND_PAGE])
  @Post('findPage')
  async findPage(@Body({ schema: FindMonitorOperLogPageReqDto }) dto: FindMonitorOperLogPageReqDto,
  ) {
    return this.monitorOperLogService.findPage(dto)
  }

  @ApiOperation({ summary: '查询操作日志详情' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: FindMonitorOperLogDetailResDto,
  })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.MONITOR_OPER_LOG_FIND_PAGE])
  @Post('findOne')
  async findOne(@Body({ schema: FindMonitorOperLogDetailReqDto }) dto: FindMonitorOperLogDetailReqDto,
  ) {
    return this.monitorOperLogService.findOne(dto)
  }

  @ApiOperation({ summary: '删除操作日志' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '操作日志', businessType: OperLogBusinessTypeEnum.DELETE })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.MONITOR_OPER_LOG_REMOVE])
  @Delete('remove')
  async remove(@Body({ schema: RemoveReqDto }) dto: RemoveReqDto,
  ) {
    return await this.monitorOperLogService.remove(dto)
  }

  @ApiOperation({ summary: '清空操作日志' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '操作日志', businessType: OperLogBusinessTypeEnum.CLEAN })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.MONITOR_OPER_LOG_CLEAR])
  @Delete('clear')
  async clear() {
    return await this.monitorOperLogService.clear()
  }

  @ApiOperation({ summary: '导出操作日志' })
  @ApiOkResponse({
    description: '请求成功',
    content: {
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
        schema: { type: 'string', format: 'binary' },
      },
    },
  })
  @OperLog({ title: '操作日志', businessType: OperLogBusinessTypeEnum.EXPORT })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.MONITOR_OPER_LOG_EXPORT])
  @Post('export')
  async export(@Body({ schema: FindMonitorOperLogPageReqDto }) dto: FindMonitorOperLogPageReqDto,
  ) {
    const data = await this.monitorOperLogService.findList(dto)
    return this.excelService.exportFile(exportMonitorOperLogExcel(), data)
  }
}
