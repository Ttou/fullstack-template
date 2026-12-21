import { UniqueConstraintViolationException } from '@mikro-orm/core'
import { ErrorEnum } from '~server/constants'

/**
 * 唯一索引冲突 → 业务提示的映射。
 *
 * 唯一性不能只靠「先查后插」：并发请求会同时通过预检，最终由数据库唯一索引兜底。
 * 索引名由 MikroORM 按「表名_字段..._unique」生成，这里按索引名匹配对应业务提示。
 */
const UNIQUE_CONSTRAINT_MESSAGES = [
  ['sys_user_user_name_unique', ErrorEnum.ACCOUNT_OR_EMAIL_EXIST_ERROR],
  ['sys_user_email_unique', ErrorEnum.ACCOUNT_OR_EMAIL_EXIST_ERROR],
  ['sys_role_role_key_unique', ErrorEnum.ROLE_EXIST_ERROR],
  ['sys_post_post_key_unique', ErrorEnum.POST_EXIST_ERROR],
  ['sys_dept_dept_key_unique', ErrorEnum.DEPT_EXIST_ERROR],
  ['sys_config_config_key_unique', ErrorEnum.CONFIG_EXIST_ERROR],
  ['sys_menu_menu_key_unique', ErrorEnum.MENU_EXIST_ERROR],
  ['sys_dict_type_dict_type_unique', ErrorEnum.DICT_TYPE_EXIST_ERROR],
  ['sys_dict_data_dict_type_dict_value_unique', ErrorEnum.DICT_VALUE_EXIST_ERROR],
  ['sys_notice_read_user_id_notice_id_unique', ErrorEnum.DATA_EXIST_ERROR],
  ['sys_storage_file_key_unique', ErrorEnum.DATA_EXIST_ERROR],
] as const

/**
 * 解析唯一约束冲突，返回可直接展示的中文提示；非唯一冲突返回 undefined。
 */
export function getUniqueConstraintMessage(error: unknown): string | undefined {
  if (!(error instanceof UniqueConstraintViolationException)) {
    return undefined
  }

  const message = error.message.toLowerCase()
  const matched = UNIQUE_CONSTRAINT_MESSAGES.find(([name]) => message.includes(name))

  return ErrorEnum.label(matched?.[1] ?? ErrorEnum.DATA_EXIST_ERROR)
}
