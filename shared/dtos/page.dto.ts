import { z } from 'zod'

/**
 * 分页请求传输对象
 */
export const PageReqDto = z.object({
  page: z.coerce.number({ error: '页码必须是正整数' })
    .int('页码必须是正整数')
    .min(1, '页码必须是正整数')
    .default(1)
    .describe('页码'),
  pageSize: z.coerce.number({ error: '页长必须是正整数' })
    .int('页长必须是正整数')
    .min(1, '页长必须是正整数')
    .default(20)
    .describe('页长'),
}).meta({ id: 'PageReqDto' })

export type PageReqDto = z.infer<typeof PageReqDto>

/**
 * 分页响应 schema 构造器
 */
export function pageResSchema<T extends z.ZodTypeAny>(itemSchema: T) {
  return z.object({
    page: z.number().describe('页码'),
    pageSize: z.number().describe('页长'),
    total: z.number().describe('总数'),
    data: z.array(itemSchema).describe('分页数据'),
  })
}
