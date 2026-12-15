import type { FormItemRule, FormRules } from 'element-plus'
import { plainToInstance } from 'class-transformer'
import { validateSync } from 'class-validator'

export interface ValidatorFormRulesOptions {
  /**
   * 返回完整表单值
   *
   * 传入后会额外执行对象级校验（如「两次密码不一致」的跨字段校验），
   * 并把落到当前字段的错误挂回对应的 form-item
   */
  model?: () => object
  /** DTO 之外仍需校验的表单字段，按字段追加到生成的规则后 */
  extra?: FormRules
}

/** 表单清空后的空值：输入框是 ''、下拉框/日期是 null、未赋值是 undefined */
function isBlank(value: unknown) {
  return value === '' || value === null || value === undefined
}

/**
 * 用 class-validator DTO 生成 element-plus 表单规则
 *
 * 与后端共用同一份 DTO 类，校验失败时取该字段的第一条 class-validator 提示；
 * 未渲染 form-item 的字段不会参与校验（如隐藏的 captchaId）。
 * 空值按 undefined 校验：可选字段清空不会误报，必填字段仍给出 DTO 里的「不能为空」提示。
 *
 * @param DtoClass 请求 DTO 类
 * @param options 完整表单值与额外规则
 */
/**
 * 将 Element Plus 风格规则转换为 vxe-form 规则
 *
 * vxe-form 的校验器接收单个参数对象并返回 Error / Promise，而现有
 * `validatorFormRules` 生成的是 Element Plus 回调式校验器；这里统一做一层桥接，
 * 保留基于 DTO 的校验逻辑与错误文案，同时去掉 vxe-form 不支持的 trigger 数组。
 */
export function toVxeFormRules(rules?: FormRules | Record<string, any>): Record<string, any[]> {
  const result: Record<string, any[]> = {}

  for (const [field, fieldRules] of Object.entries(rules ?? {})) {
    const list = Array.isArray(fieldRules)
      ? fieldRules
      : fieldRules
        ? [fieldRules]
        : []

    result[field] = list.map((rule) => {
      const { validator, trigger: _trigger, message, ...rest } = rule as Record<string, any>
      const nextRule: Record<string, any> = {
        ...rest,
        content: rest.content ?? message,
      }

      if (typeof validator === 'function') {
        // Element Plus 校验器签名为 (rule, value, callback)，vxe-form 为单参数对象
        if (validator.length >= 3) {
          nextRule.validator = ({ itemValue }: { itemValue: any }) => new Promise<void>((resolve, reject) => {
            try {
              const ret = validator(rule, itemValue, (error?: string | Error) => {
                if (error) {
                  reject(error instanceof Error
                    ? error
                    : new Error(String(error)))
                  return
                }
                resolve()
              })

              if (ret && typeof ret.then === 'function') {
                ret.then(() => resolve()).catch((error: any) => reject(error instanceof Error
                  ? error
                  : new Error(error?.message ?? '校验失败')))
              }
            }
            catch (error) {
              reject(error instanceof Error
                ? error
                : new Error(String(error)))
            }
          })
        }
        else {
          nextRule.validator = validator
        }
      }

      return nextRule
    })
  }

  return result
}

/** 取 vxe-form 校验失败结果中的第一条错误提示 */
export function getFirstValidateMessage(errMap?: Record<string, any[]>): string {
  const firstRule = errMap
    ? Object.values(errMap)[0]?.[0]?.rule
    : undefined
  return firstRule?.content || firstRule?.message || '表单校验失败'
}

export function validatorFormRules<T extends object>(
  DtoClass: new () => T,
  options: ValidatorFormRulesOptions = {},
): FormRules {
  const rules: Record<string, FormItemRule[]> = {}
  // ApiProperty 会把字段名记录到 swagger 元数据里（形如 `:field`），实例枚举不到时用它兜底
  const metaKeys = (Reflect.getMetadata?.('swagger/apiModelPropertiesArray', DtoClass.prototype) as string[] | undefined)
    ?.map(key => key.replace(/^:/, ''))
  const keys = new Set([
    ...Object.keys(new DtoClass()),
    ...(metaKeys ?? []),
  ])

  for (const key of keys) {
    rules[key] = [
      {
        trigger: ['blur', 'change'],
        validator: (_rule, value, callback) => {
          const model = options.model?.() ?? {}
          const input = {
            ...model,
            [key]: isBlank(value)
              ? undefined
              : value,
          }
          const instance = plainToInstance(DtoClass, input)
          const error = validateSync(instance, {
            validationError: { target: false, value: false },
          }).find(item => item.property === key)

          if (error) {
            callback(new Error(Object.values(error.constraints ?? {})[0] ?? '格式不正确'))
            return
          }

          callback()
        },
      },
    ]
  }

  for (const [key, extra] of Object.entries(options.extra ?? {})) {
    const current = rules[key] ?? []

    if (extra) {
      if (Array.isArray(extra)) {
        current.push(...extra)
      }
      else {
        current.push(extra)
      }
    }

    rules[key] = current
  }

  return rules as FormRules
}
