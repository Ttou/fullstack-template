/**
 * 服务监控接口，返回主机、进程与 Redis / MySQL 运行指标。
 */

import { Can } from '@nestjs/authorization'
import { Controller, Get } from '@nestjs/common'
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { PermissionPolicy } from '~server/policies'
import { FindMonitorServerInfoResDto } from '~shared/dtos'
import { PermissionEnum } from '~shared/enums'
import { MonitorServerService } from './server.service'

@ApiTags('服务监控接口')
@ApiBearerAuth()
@Controller()
/** 服务监控接口 */
export class MonitorServerController {
  constructor(
    private monitorServerService: MonitorServerService,
  ) {}

  @ApiOperation({ summary: '查询服务器运行状态' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: FindMonitorServerInfoResDto,
  })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.MONITOR_SERVER])
  @Get('info')
  async info() {
    return await this.monitorServerService.info()
  }
}
