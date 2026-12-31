/**
 * 图形验证码接口：生成验证码图片并返回校验标识。
 */

import { Public } from '@nestjs/authentication'
import { Controller, Get } from '@nestjs/common'
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { CaptchaService } from '~nestjs-modules/captcha'
import { CaptchaImageResDto } from '~shared/dtos'

@ApiTags('验证码接口')
@Controller()
/** 对外提供图形验证码生成接口 */
export class CaptchaController {
  constructor(
    private captchaService: CaptchaService,
  ) {}

  @ApiOperation({ summary: '图形验证码' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: CaptchaImageResDto,
  })
  @Public()
  @Get('image')
  async image() {
    return await this.captchaService.image()
  }
}
