import { Can } from '@nestjs/authorization'
import { Body, Controller, Post } from '@nestjs/common'
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { OperLog } from '~server/interceptors'
import { PermissionPolicy } from '~server/policies'
import { AllocateUserForRoleReqDto, FindAllocatedUserPageForRoleReqDto, FindAllocatedUserPageForRoleResDto, FindUnallocatedUserPageForRoleReqDto, FindUnallocatedUserPageForRoleResDto, UnallocateUserForRoleReqDto } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'
import { SystemRoleAuthService } from './auth.service'

/**
 * 系统角色权限接口：维护角色与用户的多对多分配关系，
 * 查询时区分已分配 / 未分配用户
 */
@ApiTags('系统角色权限接口')
@ApiBearerAuth()
@Controller()
export class SystemRoleAuthController {
  constructor(
    private systemRoleAuthService: SystemRoleAuthService,
  ) {}

  @ApiOperation({ summary: '为角色分配用户' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '角色分配用户', businessType: OperLogBusinessTypeEnum.GRANT })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_ROLE_AUTH_ALLOCATE_USER])
  @Post('allocateUser')
  async allocateUser(@Body({ schema: AllocateUserForRoleReqDto }) dto: AllocateUserForRoleReqDto,
  ) {
    await this.systemRoleAuthService.allocateUser(dto)
  }

  @ApiOperation({ summary: '查询角色已分配用户分页' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: FindAllocatedUserPageForRoleResDto,
  })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_ROLE_AUTH_FIND_ALLOCATED_USER_PAGE])
  @Post('findAllocatedUserPage')
  async findAllocatedUserPage(@Body({ schema: FindAllocatedUserPageForRoleReqDto }) dto: FindAllocatedUserPageForRoleReqDto,
  ) {
    return await this.systemRoleAuthService.findAllocatedUserPage(dto)
  }

  @ApiOperation({ summary: '查询角色未分配用户分页' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: FindUnallocatedUserPageForRoleResDto,
  })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_ROLE_AUTH_FIND_UNALLOCATED_USER_PAGE])
  @Post('findUnallocatedUserPage')
  async findUnallocatedUserPage(@Body({ schema: FindUnallocatedUserPageForRoleReqDto }) dto: FindUnallocatedUserPageForRoleReqDto,
  ) {
    return await this.systemRoleAuthService.findUnallocatedUserPage(dto)
  }

  @ApiOperation({ summary: '为角色取消分配用户' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '角色分配用户', businessType: OperLogBusinessTypeEnum.GRANT })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_ROLE_AUTH_UNALLOCATE_USER])
  @Post('unallocateUser')
  async unallocateUser(@Body({ schema: UnallocateUserForRoleReqDto }) dto: UnallocateUserForRoleReqDto,
  ) {
    await this.systemRoleAuthService.unallocateUser(dto)
  }
}
