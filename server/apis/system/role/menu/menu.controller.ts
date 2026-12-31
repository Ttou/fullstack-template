import { Can } from '@nestjs/authorization'
import { Body, Controller, Post } from '@nestjs/common'
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { OperLog } from '~server/interceptors'
import { PermissionPolicy } from '~server/policies'
import { AssignMenuForRoleReqDto, FindAssignedMenuForRoleReqDto } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'
import { SystemRoleMenuService } from './menu.service'

/**
 * 系统角色菜单接口：为角色配置可见菜单/权限项，
 * 分配时以传入的 menuIds 全量覆盖
 */
@ApiTags('系统角色菜单接口')
@ApiBearerAuth()
@Controller()
export class SystemRoleMenuController {
  constructor(
    private systemRoleMenuService: SystemRoleMenuService,
  ) {}

  @ApiOperation({ summary: '为角色分配菜单' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '角色分配菜单', businessType: OperLogBusinessTypeEnum.GRANT })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_ROLE_MENU_ASSIGN])
  @Post('assign')
  async assign(@Body({ schema: AssignMenuForRoleReqDto }) dto: AssignMenuForRoleReqDto,
  ) {
    await this.systemRoleMenuService.assign(dto)
  }

  @ApiOperation({ summary: '查询角色已分配菜单' })
  @ApiOkResponse({
    description: '请求成功',
    type: [String],
  })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_ROLE_MENU_ASSIGNED])
  @Post('assigned')
  async assigned(@Body({ schema: FindAssignedMenuForRoleReqDto }) dto: FindAssignedMenuForRoleReqDto,
  ) {
    return await this.systemRoleMenuService.assigned(dto)
  }
}
