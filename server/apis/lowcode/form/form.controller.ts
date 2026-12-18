import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common'
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { XltCheckPermission } from '@xlt-token/nestjs'
import { OperLog } from '~server/interceptors'
import { CreateLowcodeFormReqDto, FindLowcodeFormPageReqDto, FindLowcodeFormPageResDto, LowcodeFormDetailResDto, LowcodeIdParamDto, RemoveReqDto, UpdateLowcodeFormReqDto } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'
import { LowcodeFormService } from './form.service'

@ApiTags('低代码表单接口')
@ApiBearerAuth()
@Controller('form')
export class LowcodeFormController {
  constructor(
    private readonly formService: LowcodeFormService,
  ) {}

  @ApiOperation({ summary: '新建表单设计' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '低代码表单', businessType: OperLogBusinessTypeEnum.INSERT })
  @XltCheckPermission(PermissionEnum.LOWCODE_FORM_CREATE)
  @Post('create')
  async create(@Body() dto: CreateLowcodeFormReqDto) {
    return await this.formService.create(dto)
  }

  @ApiOperation({ summary: '查询表单设计分页列表' })
  @ApiOkResponse({ description: '请求成功', type: FindLowcodeFormPageResDto })
  @XltCheckPermission(PermissionEnum.LOWCODE_FORM_FIND_PAGE)
  @Post('findPage')
  async findPage(@Body() dto: FindLowcodeFormPageReqDto) {
    return await this.formService.findPage(dto)
  }

  @ApiOperation({ summary: '查询启用中的表单列表（下拉选择）' })
  @ApiOkResponse({
    description: '请求成功',
    type: [LowcodeFormDetailResDto],
  })
  @XltCheckPermission(PermissionEnum.LOWCODE_FORM_FIND_PAGE)
  @Get('findList')
  async findList() {
    return await this.formService.findList()
  }

  @ApiOperation({ summary: '查询表单详情（含表单配置）' })
  @ApiOkResponse({ description: '请求成功', type: LowcodeFormDetailResDto })
  @XltCheckPermission(PermissionEnum.LOWCODE_FORM_FIND_PAGE)
  @Get(':id')
  async findDetail(@Param() param: LowcodeIdParamDto) {
    return await this.formService.findDetail(param.id)
  }

  @ApiOperation({ summary: '更新表单设计' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '低代码表单', businessType: OperLogBusinessTypeEnum.UPDATE })
  @XltCheckPermission(PermissionEnum.LOWCODE_FORM_UPDATE)
  @Post('update')
  async update(@Body() dto: UpdateLowcodeFormReqDto) {
    return await this.formService.update(dto)
  }

  @ApiOperation({ summary: '删除表单设计' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '低代码表单', businessType: OperLogBusinessTypeEnum.DELETE })
  @XltCheckPermission(PermissionEnum.LOWCODE_FORM_REMOVE)
  @Delete('remove')
  async remove(@Body() dto: RemoveReqDto) {
    return await this.formService.remove(dto)
  }

  @ApiOperation({ summary: '启用 / 停用表单设计' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '低代码表单', businessType: OperLogBusinessTypeEnum.UPDATE })
  @XltCheckPermission(PermissionEnum.LOWCODE_FORM_UPDATE)
  @Patch(':id/toggleAvailable')
  async toggleAvailable(@Param() param: LowcodeIdParamDto) {
    return await this.formService.toggleAvailable(param.id)
  }
}
