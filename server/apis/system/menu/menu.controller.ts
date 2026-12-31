import { Can } from '@nestjs/authorization'
import { Body, Controller, Delete, Post } from '@nestjs/common'
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { OperLog } from '~server/interceptors'
import { PermissionPolicy } from '~server/policies'
import { CreateSystemMenuReqDto, FindSystemMenuListReqDto, RemoveReqDto, SysMenuEntityExcludeRelationDto, UpdateSystemMenuReqDto } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'
import { SystemMenuService } from './menu.service'

/**
 * 系统菜单接口：菜单/权限节点的树形维护，
 * 前端据此渲染路由与按钮级权限
 */
@ApiTags('系统菜单接口')
@ApiBearerAuth()
@Controller()
export class SystemMenuController {
  constructor(
    private systemMenuService: SystemMenuService,
  ) {}

  @ApiOperation({ summary: '创建菜单' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '菜单管理', businessType: OperLogBusinessTypeEnum.INSERT })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_MENU_CREATE])
  @Post('create')
  async create(@Body({ schema: CreateSystemMenuReqDto }) dto: CreateSystemMenuReqDto,
  ) {
    return await this.systemMenuService.create(dto)
  }

  @ApiOperation({ summary: '查询菜单列表' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: SysMenuEntityExcludeRelationDto,

    isArray: true,
  })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_MENU_FIND_LIST])
  @Post('findList')
  async findList(@Body({ schema: FindSystemMenuListReqDto }) dto: FindSystemMenuListReqDto,
  ) {
    return await this.systemMenuService.findList(dto)
  }

  @ApiOperation({ summary: '删除菜单' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '菜单管理', businessType: OperLogBusinessTypeEnum.DELETE })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_MENU_REMOVE])
  @Delete('remove')
  async remove(@Body({ schema: RemoveReqDto }) dto: RemoveReqDto,
  ) {
    return await this.systemMenuService.remove(dto)
  }

  @ApiOperation({ summary: '更新菜单' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '菜单管理', businessType: OperLogBusinessTypeEnum.UPDATE })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_MENU_UPDATE])
  @Post('update')
  async update(@Body({ schema: UpdateSystemMenuReqDto }) dto: UpdateSystemMenuReqDto,
  ) {
    return await this.systemMenuService.update(dto)
  }
}
