/**
 * 缓存监控接口：浏览缓存键、查看键值并删除或清空缓存。
 */

import { Can } from '@nestjs/authorization'
import { Body, Controller, Delete, Get, Post, Query } from '@nestjs/common'
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { OperLog } from '~server/interceptors'
import { PermissionPolicy } from '~server/policies'
import { FindMonitorCacheByKeyReqDto, FindMonitorCachePageReqDto, FindMonitorCachePageResDto, RemoveMonitorCacheReqDto } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'
import { MonitorCacheService } from './cache.service'

@ApiTags('缓存监控接口')
@ApiBearerAuth()
@Controller()
/** 缓存监控接口 */
export class MonitorCacheController {
  constructor(
    private monitorCacheService: MonitorCacheService,
  ) {}

  @ApiOperation({ summary: '查询缓存列表' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: FindMonitorCachePageResDto,
  })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.MONITOR_CACHE_FIND_PAGE])
  @Post('findPage')
  async findPage(@Body({ schema: FindMonitorCachePageReqDto }) dto: FindMonitorCachePageReqDto,
  ) {
    return await this.monitorCacheService.findPage(dto)
  }

  @ApiOperation({ summary: '根据键名查询缓存详情' })
  @ApiOkResponse({ description: '请求成功', type: Object })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.MONITOR_CACHE_FIND_BY_KEY])
  @Get('findByKey')
  async findByKey(@Query({ schema: FindMonitorCacheByKeyReqDto }) dto: FindMonitorCacheByKeyReqDto,
  ) {
    return await this.monitorCacheService.findByKey(dto)
  }

  @ApiOperation({ summary: '删除缓存' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '缓存监控', businessType: OperLogBusinessTypeEnum.DELETE })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.MONITOR_CACHE_REMOVE])
  @Delete('remove')
  async remove(@Body({ schema: RemoveMonitorCacheReqDto }) dto: RemoveMonitorCacheReqDto,
  ) {
    return await this.monitorCacheService.remove(dto)
  }

  @ApiOperation({ summary: '清空缓存' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '缓存监控', businessType: OperLogBusinessTypeEnum.CLEAN })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.MONITOR_CACHE_CLEAR])
  @Delete('clear')
  async clear() {
    return await this.monitorCacheService.clear()
  }
}
