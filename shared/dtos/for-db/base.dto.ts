import type { BaseEntity } from '~db/entities/base.entity'
import { z } from 'zod'
import { defineEntityDtoSchema } from './entity-constraint'

/**
 * 实体公共字段
 */
export const BaseEntityDto = defineEntityDtoSchema<BaseEntity>()(z.object({
  id: z.string().describe('主键'),
  createBy: z.string().nullable().describe('创建人'),
  createdAt: z.date().describe('创建时间'),
  updateBy: z.string().nullable().describe('更新人'),
  updatedAt: z.date().describe('更新时间'),
}), { id: 'BaseEntityDto', description: '实体公共字段' })

export type BaseEntityDto = z.infer<typeof BaseEntityDto>
