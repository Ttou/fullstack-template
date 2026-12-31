import { z } from 'zod'
import { uuid7ArraySchema } from './validators'

/**
 * 删除请求传输对象
 */
export const RemoveReqDto = z.object({
  ids: uuid7ArraySchema('主键格式不正确', '主键数组不能为空').describe('主键数组'),
}).meta({ id: 'RemoveReqDto' })

export type RemoveReqDto = z.infer<typeof RemoveReqDto>
