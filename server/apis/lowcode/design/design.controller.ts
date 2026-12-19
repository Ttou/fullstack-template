import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common'
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { XltCheckPermission } from '@xlt-token/nestjs'
import { OperLog } from '~server/interceptors'
import { CreateLowcodeDesignReqDto, FindLowcodeDesignPageReqDto, FindLowcodeDesignPageResDto, LowcodeDesignDetailResDto, LowcodeIdParamDto, RemoveReqDto, UpdateLowcodeDesignReqDto } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'
import { LowcodeDesignService } from './design.service'

@ApiTags('低代码页面设计接口')
@ApiBearerAuth()
@Controller('design')
export class LowcodeDesignController {
  constructor(
    private readonly designService: LowcodeDesignService,
  ) {}

  @ApiOperation({ summary: '新建页面设计' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '低代码设计', businessType: OperLogBusinessTypeEnum.INSERT })
  @XltCheckPermission(PermissionEnum.LOWCODE_DESIGN_CREATE)
  @Post('create')
  async create(@Body() dto: CreateLowcodeDesignReqDto) {
    return await this.designService.create(dto)
  }

  @ApiOperation({ summary: '查询页面设计分页列表' })
  @ApiOkResponse({ description: '请求成功', type: FindLowcodeDesignPageResDto })
  @XltCheckPermission(PermissionEnum.LOWCODE_DESIGN_FIND_PAGE)
  @Post('findPage')
  async findPage(@Body() dto: FindLowcodeDesignPageReqDto) {
    return await this.designService.findPage(dto)
  }

  @ApiOperation({ summary: '按页面标识查询运行态配置（含表单与列表配置）' })
  @ApiOkResponse({ description: '请求成功', type: LowcodeDesignDetailResDto })
  @XltCheckPermission(PermissionEnum.LOWCODE_RECORD_FIND_PAGE)
  @Get('by-key/:designKey')
  async findDetailByKey(@Param('designKey') designKey: string) {
    return await this.designService.findDetailByKey(designKey)
  }

  @ApiOperation({ summary: '查询页面设计详情（含表单与列表配置）' })
  @ApiOkResponse({ description: '请求成功', type: LowcodeDesignDetailResDto })
  @XltCheckPermission(PermissionEnum.LOWCODE_DESIGN_FIND_PAGE)
  @Get(':id')
  async findDetail(@Param() param: LowcodeIdParamDto) {
    return await this.designService.findDetail(param.id)
  }

  @ApiOperation({ summary: '更新页面设计' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '低代码设计', businessType: OperLogBusinessTypeEnum.UPDATE })
  @XltCheckPermission(PermissionEnum.LOWCODE_DESIGN_UPDATE)
  @Post('update')
  async update(@Body() dto: UpdateLowcodeDesignReqDto) {
    return await this.designService.update(dto)
  }

  @ApiOperation({ summary: '删除页面设计' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '低代码设计', businessType: OperLogBusinessTypeEnum.DELETE })
  @XltCheckPermission(PermissionEnum.LOWCODE_DESIGN_REMOVE)
  @Delete('remove')
  async remove(@Body() dto: RemoveReqDto) {
    return await this.designService.remove(dto)
  }

  @ApiOperation({ summary: '启用 / 停用页面设计' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '低代码设计', businessType: OperLogBusinessTypeEnum.UPDATE })
  @XltCheckPermission(PermissionEnum.LOWCODE_DESIGN_UPDATE)
  @Patch(':id/toggleAvailable')
  async toggleAvailable(@Param() param: LowcodeIdParamDto) {
    return await this.designService.toggleAvailable(param.id)
  }
}
