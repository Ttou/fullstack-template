import type { Collection } from '@mikro-orm/core'
import type { z } from 'zod'

/**
 * 实体上的关联字段
 *
 * DTO 约定「不含关联」，所以这些字段不参与约束；
 * 新增关联不会要求改 DTO，新增普通字段才会
 */
type RelationKeys<E> = {
  [K in keyof E]: E[K] extends Collection<any, any> ? K : never
}[keyof E]

/**
 * 实体上要求 DTO 覆盖的普通字段
 *
 * 用 `Extract<keyof E, string>` 过滤掉 MikroORM 的 `[PrimaryKeyProp]` 等内部符号
 */
export type EntityScalarKeys<E> = Exclude<Extract<keyof E, string>, RelationKeys<E>>

/**
 * 实体 DTO 的字段约束
 *
 * 用法：`defineEntityDtoSchema<SysXxxEntity>()(BaseEntityDto.extend({ ... }), { id: 'SysXxxEntityDto' })`
 * 实体新增/改名字段而 DTO 没跟上时，编译期直接报错。
 * 允许 DTO 比实体多字段（例如 `userAgentParsed` 这种派生字段）
 */
export type EntityDtoInstance<E> = Pick<E, EntityScalarKeys<E>>

/** 实体 DTO schema 的元信息 */
export interface EntityDtoSchemaMeta {
  /** Swagger 组件名 */
  id: string
  /** 模型说明 */
  description?: string
  [key: string]: unknown
}

type EntityDtoTarget<E, Omitted extends EntityScalarKeys<E>> = Omit<EntityDtoInstance<E>, Omitted>

type EntityDtoSchemaCheck<E, Omitted extends EntityScalarKeys<E>, S extends z.ZodRawShape>
  = z.infer<z.ZodObject<S>> extends EntityDtoTarget<E, Omitted>
    ? unknown
    : {
        __entity_dto_mismatch__: {
          inferred: z.infer<z.ZodObject<S>>
          expected: EntityDtoTarget<E, Omitted>
        }
      }

/**
 * 定义受实体类型约束的 zod DTO schema
 *
 * 通过 `z.infer<schema>` 必须兼容实体标量字段（允许省略 `Omitted` 指定的字段与额外派生字段）
 * 在编译期约束字段完整性及类型，避免实体字段变更后 DTO 脱节。
 */
export function defineEntityDtoSchema<E, const Omitted extends EntityScalarKeys<E> = never>() {
  return <const S extends z.ZodRawShape>(
    schema: z.ZodObject<S> & EntityDtoSchemaCheck<E, Omitted, S>,
    meta: EntityDtoSchemaMeta,
  ): z.ZodObject<S> => {
    return schema.meta(meta)
  }
}
