import { Body, Controller, Delete, Post } from '@nestjs/common'
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { XltCheckPermission } from '@xlt-token/nestjs'
import { OperLog } from '~server/interceptors'
import { CreateLowcodeRecordReqDto, FindLowcodeRecordPageReqDto, FindLowcodeRecordPageResDto, RemoveReqDto, UpdateLowcodeRecordReqDto } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'
import { LowcodeRecordService } from './record.service'

@ApiTags('低代码业务数据接口')
@ApiBearerAuth()
@Controller('record')
export class LowcodeRecordController {
  constructor(
    private readonly recordService: LowcodeRecordService,
  ) {}

  @ApiOperation({ summary: '查询低代码业务数据分页列表' })
  @ApiOkResponse({ description: '请求成功', type: FindLowcodeRecordPageResDto })
  @XltCheckPermission(PermissionEnum.LOWCODE_RECORD_FIND_PAGE)
  @Post('findPage')
  async findPage(@Body() dto: FindLowcodeRecordPageReqDto) {
    return await this.recordService.findPage(dto)
  }

  @ApiOperation({ summary: '新增低代码业务数据' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '低代码数据', businessType: OperLogBusinessTypeEnum.INSERT })
  @XltCheckPermission(PermissionEnum.LOWCODE_RECORD_CREATE)
  @Post('create')
  async create(@Body() dto: CreateLowcodeRecordReqDto) {
    return await this.recordService.create(dto)
  }

  @ApiOperation({ summary: '更新低代码业务数据' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '低代码数据', businessType: OperLogBusinessTypeEnum.UPDATE })
  @XltCheckPermission(PermissionEnum.LOWCODE_RECORD_UPDATE)
  @Post('update')
  async update(@Body() dto: UpdateLowcodeRecordReqDto) {
    return await this.recordService.update(dto)
  }

  @ApiOperation({ summary: '删除低代码业务数据' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '低代码数据', businessType: OperLogBusinessTypeEnum.DELETE })
  @XltCheckPermission(PermissionEnum.LOWCODE_RECORD_REMOVE)
  @Delete('remove')
  async remove(@Body() dto: RemoveReqDto) {
    return await this.recordService.remove(dto)
  }
}
