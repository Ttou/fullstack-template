/**
 * 缓存监控接口的 DTO：缓存分页、按键查询与批量删除。
 */
import { z } from 'zod'
import { PageReqDto, pageResSchema } from '../page.dto'
import { optionalString, requiredString } from '../validators'

export const FindMonitorCachePageReqDto = PageReqDto.extend({
  key: optionalString().describe('缓存键'),
}).meta({ id: 'FindMonitorCachePageReqDto' })

export type FindMonitorCachePageReqDto = z.infer<typeof FindMonitorCachePageReqDto>

/**
 * 缓存分页项响应传输对象
 */
const FindMonitorCachePageItemResDto = z.object({
  key: z.string().describe('缓存键'),
  ttl: z.number().describe('缓存过期时间'),
}).meta({ id: 'FindMonitorCachePageItemResDto', description: '缓存分页项响应' })

export const FindMonitorCachePageResDto = pageResSchema(FindMonitorCachePageItemResDto)
  .meta({ id: 'FindMonitorCachePageResDto', description: '缓存分页响应' })

export type FindMonitorCachePageResDto = z.infer<typeof FindMonitorCachePageResDto>

export const FindMonitorCacheByKeyReqDto = z.object({
  cacheKey: requiredString('缓存键名不能为空').describe('缓存键名'),
})

export type FindMonitorCacheByKeyReqDto = z.infer<typeof FindMonitorCacheByKeyReqDto>

export const RemoveMonitorCacheReqDto = z.object({
  keys: z.array(z.string({ error: '缓存键必须是字符串' }), { error: '缓存键数组不能为空' })
    .min(1, '缓存键数组不能为空')
    .describe('缓存键数组'),
}).meta({ id: 'RemoveMonitorCacheReqDto' })

export type RemoveMonitorCacheReqDto = z.infer<typeof RemoveMonitorCacheReqDto>
