import { Can } from '@nestjs/authorization'
import { Body, Controller, Post } from '@nestjs/common'
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { OperLog } from '~server/interceptors'
import { PermissionPolicy } from '~server/policies'
import { AllocateUserForPostReqDto, FindAllocatedUserPageForPostReqDto, FindAllocatedUserPageForPostResDto, FindUnallocatedUserPageForPostReqDto, FindUnallocatedUserPageForPostResDto, UnallocateUserForPostReqDto } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'
import { SystemPostAuthService } from './auth.service'

/**
 * 系统岗位权限接口：维护岗位与用户的多对多分配关系，
 * 查询时区分已分配 / 未分配用户
 */
@ApiTags('系统岗位权限接口')
@ApiBearerAuth()
@Controller()
export class SystemPostAuthController {
  constructor(
    private systemPostAuthService: SystemPostAuthService,
  ) {}

  @ApiOperation({ summary: '为岗位分配用户' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '岗位分配用户', businessType: OperLogBusinessTypeEnum.GRANT })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_POST_AUTH_ALLOCATE_USER])
  @Post('allocateUser')
  async allocateUser(@Body({ schema: AllocateUserForPostReqDto }) dto: AllocateUserForPostReqDto,
  ) {
    return await this.systemPostAuthService.allocateUser(dto)
  }

  @ApiOperation({ summary: '查询岗位已分配用户分页' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: FindAllocatedUserPageForPostResDto,
  })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_POST_AUTH_FIND_ALLOCATED_USER_PAGE])
  @Post('findAllocatedUserPage')
  async findAllocatedUserPage(@Body({ schema: FindAllocatedUserPageForPostReqDto }) dto: FindAllocatedUserPageForPostReqDto,
  ) {
    return await this.systemPostAuthService.findAllocatedUserPage(dto)
  }

  @ApiOperation({ summary: '查询岗位未分配用户分页' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: FindUnallocatedUserPageForPostResDto,
  })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_POST_AUTH_FIND_UNALLOCATED_USER_PAGE])
  @Post('findUnallocatedUserPage')
  async findUnallocatedUserPage(@Body({ schema: FindUnallocatedUserPageForPostReqDto }) dto: FindUnallocatedUserPageForPostReqDto,
  ) {
    return await this.systemPostAuthService.findUnallocatedUserPage(dto)
  }

  @ApiOperation({ summary: '为岗位取消分配用户' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '岗位分配用户', businessType: OperLogBusinessTypeEnum.GRANT })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_POST_AUTH_UNALLOCATE_USER])
  @Post('unallocateUser')
  async unallocateUser(@Body({ schema: UnallocateUserForPostReqDto }) dto: UnallocateUserForPostReqDto,
  ) {
    return await this.systemPostAuthService.unallocateUser(dto)
  }
}
