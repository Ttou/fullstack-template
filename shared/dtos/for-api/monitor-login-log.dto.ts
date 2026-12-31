/**
 * 登录日志接口的 DTO：分页查询请求与响应。
 */
import type { z } from 'zod'
import { SysLoginLogEntityDto } from '~shared/dtos/for-db'
import { PageReqDto, pageResSchema } from '../page.dto'
import { optionalDateStringSchema, optionalString } from '../validators'

/**
 * 分页查询登录日志请求
 */
export const FindMonitorLoginLogPageReqDto = PageReqDto.extend({
  userName: optionalString().describe('用户名'),
  nickName: optionalString().describe('昵称'),
  beginTime: optionalDateStringSchema('开始时间格式不正确').describe('开始时间'),
  endTime: optionalDateStringSchema('结束时间格式不正确').describe('结束时间'),
}).meta({ id: 'FindMonitorLoginLogPageReqDto' })

export type FindMonitorLoginLogPageReqDto = z.infer<typeof FindMonitorLoginLogPageReqDto>

export const FindMonitorLoginLogPageResDto = pageResSchema(SysLoginLogEntityDto)
  .meta({ id: 'FindMonitorLoginLogPageResDto', description: '登录日志分页响应' })

export type FindMonitorLoginLogPageResDto = z.infer<typeof FindMonitorLoginLogPageResDto>
