import { Can } from '@nestjs/authorization'
import { Body, Controller, Delete, Post } from '@nestjs/common'
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { OperLog } from '~server/interceptors'
import { PermissionPolicy } from '~server/policies'
import { CreateSystemNoticeReqDto, FindSystemNoticePageReqDto, FindSystemNoticePageResDto, RemoveReqDto, UpdateSystemNoticeReqDto } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'
import { SystemNoticeService } from './notice.service'

/**
 * 系统通知公告接口：公告的增删改查，
 * 写操作会通过 SSE 广播变更信号以驱动客户端刷新
 */
@ApiTags('系统通知公告接口')
@ApiBearerAuth()
@Controller()
export class SystemNoticeController {
  constructor(
    private systemNoticeService: SystemNoticeService,
  ) {}

  @ApiOperation({ summary: '创建通知公告' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '通知公告', businessType: OperLogBusinessTypeEnum.INSERT })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_NOTICE_CREATE])
  @Post('create')
  async create(@Body({ schema: CreateSystemNoticeReqDto }) dto: CreateSystemNoticeReqDto,
  ) {
    return await this.systemNoticeService.create(dto)
  }

  @ApiOperation({ summary: '查询通知公告分页列表' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: FindSystemNoticePageResDto,
  })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_NOTICE_FIND_PAGE])
  @Post('findPage')
  async findPage(@Body({ schema: FindSystemNoticePageReqDto }) dto: FindSystemNoticePageReqDto,
  ) {
    return await this.systemNoticeService.findPage(dto)
  }

  @ApiOperation({ summary: '删除通知公告' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '通知公告', businessType: OperLogBusinessTypeEnum.DELETE })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_NOTICE_REMOVE])
  @Delete('remove')
  async remove(@Body({ schema: RemoveReqDto }) dto: RemoveReqDto,
  ) {
    return await this.systemNoticeService.remove(dto)
  }

  @ApiOperation({ summary: '更新通知公告' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '通知公告', businessType: OperLogBusinessTypeEnum.UPDATE })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_NOTICE_UPDATE])
  @Post('update')
  async update(@Body({ schema: UpdateSystemNoticeReqDto }) dto: UpdateSystemNoticeReqDto,
  ) {
    return await this.systemNoticeService.update(dto)
  }
}
