/**
 * 当前登录用户的个人信息、通知公告与密码维护接口。
 */
import type { MessageEvent } from '@nestjs/common'
import type { Observable } from 'rxjs'
import { Can } from '@nestjs/authorization'
import { Body, Controller, Get, Post, Sse } from '@nestjs/common'
import { ApiBearerAuth, ApiExcludeEndpoint, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { OperLog } from '~server/interceptors'
import { CurrentUserFindNoticesResDto, CurrentUserGetInfoResDto, CurrentUserGetProfileResDto, FindCurrentUserNoticePageReqDto, FindCurrentUserNoticePageResDto, ReadCurrentUserNoticesReqDto, ReadCurrentUserNoticesResDto, UpdateCurrentUserPasswordReqDto, UpdateCurrentUserProfileReqDto, VerifyCurrentUserPasswordReqDto } from '~shared/dtos'
import { OperLogBusinessTypeEnum } from '~shared/enums'
import { NoticeStreamService } from '../system/notice/notice-stream.service'
import { CurrentUserService } from './current-user.service'

@ApiTags('当前用户接口')
@ApiBearerAuth()
@Controller()
@Can.Anyone()
/** 当前用户自助服务接口，用户身份一律取自登录态而非请求参数 */
export class CurrentUserController {
  constructor(
    private currentUserService: CurrentUserService,
    private noticeStreamService: NoticeStreamService,
  ) {}

  @ApiOperation({ summary: '获取当前用户信息' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: CurrentUserGetInfoResDto,
  })
  @Get('info')
  async getInfo() {
    return await this.currentUserService.getInfo()
  }

  @ApiOperation({ summary: '获取当前用户个人信息' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: CurrentUserGetProfileResDto,
  })
  @Get('profile')
  async getProfile() {
    return await this.currentUserService.getProfile()
  }

  @ApiOperation({ summary: '获取当前用户通知公告' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: CurrentUserFindNoticesResDto,
  })
  @Get('notices')
  async findNotices() {
    return await this.currentUserService.findNotices()
  }

  @ApiOperation({ summary: '分页查询当前用户通知' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: FindCurrentUserNoticePageResDto,
  })
  @Post('notices/findPage')
  async findNoticePage(@Body({ schema: FindCurrentUserNoticePageReqDto }) dto: FindCurrentUserNoticePageReqDto,
  ) {
    return await this.currentUserService.findNoticePage(dto)
  }

  @ApiOperation({ summary: '标记当前用户通知已读' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: ReadCurrentUserNoticesResDto,
  })
  @Post('notices/read')
  async readNotices(@Body({ schema: ReadCurrentUserNoticesReqDto }) dto: ReadCurrentUserNoticesReqDto,
  ) {
    return await this.currentUserService.readNotices(dto)
  }

  /** SSE 长连接，持续推送当前用户的通知事件；不参与 OpenAPI 文档生成 */
  @ApiExcludeEndpoint()
  @Sse('notice-stream')
  noticeStream(): Observable<MessageEvent> {
    return this.noticeStreamService.stream()
  }

  @ApiOperation({ summary: '更新当前用户个人信息' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '个人中心', businessType: OperLogBusinessTypeEnum.UPDATE })
  @Post('update-profile')
  async updateProfile(@Body({ schema: UpdateCurrentUserProfileReqDto }) data: UpdateCurrentUserProfileReqDto,
  ) {
    return await this.currentUserService.updateProfile(data)
  }

  @ApiOperation({ summary: '更新当前用户密码' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '个人中心', businessType: OperLogBusinessTypeEnum.UPDATE })
  @Post('update-password')
  async updatePassword(@Body({ schema: UpdateCurrentUserPasswordReqDto }) data: UpdateCurrentUserPasswordReqDto,
  ) {
    return await this.currentUserService.updatePassword(data)
  }

  @ApiOperation({ summary: '校验当前用户密码（锁屏解锁）' })
  @ApiOkResponse({ description: '请求成功' })
  @Post('verify-password')
  async verifyPassword(@Body({ schema: VerifyCurrentUserPasswordReqDto }) data: VerifyCurrentUserPasswordReqDto,
  ) {
    return await this.currentUserService.verifyPassword(data)
  }
}
