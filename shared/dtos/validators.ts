import { z } from 'zod'

/** 密码包含的字符类别数：小写、大写、数字、特殊字符 */
function countPasswordCategories(value: string) {
  let count = 0

  if (/[a-z]/.test(value)) {
    count++
  }
  if (/[A-Z]/.test(value)) {
    count++
  }
  if (/\d/.test(value)) {
    count++
  }
  if (/[^a-z0-9\s]/i.test(value)) {
    count++
  }

  return count
}

/**
 * 返回密码强度问题；通过校验时返回 undefined
 *
 * 同时供 schema 与服务端解密后的密码校验复用，保证提示文案一致。
 */
export function getPasswordStrengthMessage(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length === 0) {
    return '密码不能为空'
  }

  if (value.length < 8) {
    return '密码长度不能少于8位'
  }

  if (value.length > 32) {
    return '密码长度不能超过32位'
  }

  if (/\s/.test(value)) {
    return '密码不能包含空白字符'
  }

  if (countPasswordCategories(value) < 3) {
    return '密码需包含大写字母、小写字母、数字、特殊字符中的至少三类'
  }

  return undefined
}

/** UUID v7 校验 */
export function uuid7Schema(message = 'ID格式不正确') {
  return z.uuid({ version: 'v7', error: message })
}

/** 必填非空字符串 */
export function requiredString(message: string) {
  return z.string({ error: message }).min(1, message)
}

/** 包装为可选 schema：允许 null 并归一化为 undefined */
export function optionalSchema<T extends z.ZodType>(schema: T) {
  return schema
    .nullish()
    .transform(value => value ?? undefined)
}

/** 可选字符串，允许 null 并归一化为 undefined */
export function optionalString() {
  return optionalSchema(z.string())
}

/** 枚举 schema（无校验提示定制场景，如响应 DTO） */
export function enumSchema<T extends string>(values: readonly T[]) {
  return z.enum(values as unknown as [T, ...T[]])
}

/** 枚举值校验：按值列表校验，与前端下拉选项同源 */
export function enumValuesSchema<T extends string>(
  values: readonly T[],
  message: string,
  emptyMessage = message,
) {
  return z.enum(values as unknown as [T, ...T[]], {
    error: issue => issue.input === undefined || issue.input === null || issue.input === ''
      ? emptyMessage
      : message,
  })
}

/** 可选枚举值校验，允许 null 并归一化为 undefined */
export function optionalEnumValuesSchema<T extends string>(values: readonly T[], message: string) {
  return optionalSchema(enumValuesSchema(values, message))
}

/** 邮箱校验 */
export function emailSchema(message = '邮箱格式不正确') {
  return z.email({ error: message })
}

/** 可选邮箱校验 */
export function optionalEmailSchema(message = '邮箱格式不正确') {
  return optionalSchema(emailSchema(message))
}

/** 中国大陆手机号校验 */
export function phoneSchema(message = '手机号码格式不正确') {
  return z.string({ error: message }).regex(/^1[3-9]\d{9}$/, message)
}

/** 可选手机号校验 */
export function optionalPhoneSchema(message = '手机号码格式不正确') {
  return optionalSchema(phoneSchema(message))
}

/** ISO 日期 / 时间字符串校验 */
export function dateStringSchema(message = '时间格式不正确') {
  return z.union([
    z.iso.datetime({ offset: true }),
    z.iso.date(),
  ], { error: message })
}

/** 可选 ISO 日期 / 时间字符串校验 */
export function optionalDateStringSchema(message = '时间格式不正确') {
  return optionalSchema(dateStringSchema(message))
}

/** 密码强度校验 */
export function passwordSchema(emptyMessage = '密码不能为空') {
  return z.string({ error: emptyMessage })
    .min(1, emptyMessage)
    .min(8, '密码长度不能少于8位')
    .max(32, '密码长度不能超过32位')
    .regex(/^\S*$/, '密码不能包含空白字符')
    .refine(
      value => countPasswordCategories(value) >= 3,
      '密码需包含大写字母、小写字母、数字、特殊字符中的至少三类',
    )
}

/** 非空 UUID 数组校验 */
export function uuid7ArraySchema(itemMessage: string, emptyMessage: string) {
  return z.array(uuid7Schema(itemMessage), { error: emptyMessage }).min(1, emptyMessage)
}

/** 查询参数布尔值：兼容 boolean 与 `'true'` / `'false'` 字符串 */
export function queryBooleanSchema(defaultValue = false) {
  return z.union([
    z.boolean(),
    z.enum(['true', 'false'], { error: '布尔参数格式不正确' }).transform(value => value === 'true'),
  ], { error: '布尔参数格式不正确' }).default(defaultValue)
}
