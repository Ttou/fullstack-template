import { env } from 'node:process'
import dayjs from 'dayjs'
import timezone from 'dayjs/plugin/timezone'
import utc from 'dayjs/plugin/utc'

dayjs.extend(utc)
dayjs.extend(timezone)

/** 业务时区：容器通过 APP_TIMEZONE / TZ 显式指定，默认与部署脚本一致使用 Asia/Shanghai */
export const APPROVAL_TIMEZONE = env.APP_TIMEZONE || env.TZ || 'Asia/Shanghai'

const TIMEZONE_SUFFIX_PATTERN = /(?:Z|[+-]\d{2}:?\d{2})$/i

/** 把查询时间解析到业务时区：不带时区的本地时间按业务时区解释，带偏移的时间按自身偏移解析 */
export function parseApprovalTime(value: string, timezoneName = APPROVAL_TIMEZONE) {
  const text = value.trim()

  return TIMEZONE_SUFFIX_PATTERN.test(text)
    ? dayjs(text).tz(timezoneName)
    : dayjs.tz(text, timezoneName)
}

/** 转成与 datetime 列直接比较的本地时间字符串 */
export function formatApprovalTime(value: string, timezoneName = APPROVAL_TIMEZONE) {
  return parseApprovalTime(value, timezoneName).format('YYYY-MM-DD HH:mm:ss')
}

/** 转成 Date（用于 ORM 查询条件） */
export function toApprovalDate(value: string, timezoneName = APPROVAL_TIMEZONE) {
  return parseApprovalTime(value, timezoneName).toDate()
}

/** 业务时区当前时间（用于统计默认区间） */
export function approvalNow(timezoneName = APPROVAL_TIMEZONE) {
  return dayjs().tz(timezoneName)
}

/** 构造实例申请时间（createdAt）范围条件；beginTime / endTime 任一存在都会生效 */
export function buildApprovalCreatedAtFilter(
  rest: { beginTime?: string, endTime?: string },
  timezoneName = APPROVAL_TIMEZONE,
): { $gte?: Date, $lte?: Date } | null {
  const range: { $gte?: Date, $lte?: Date } = {}

  if (rest.beginTime) {
    range.$gte = toApprovalDate(rest.beginTime, timezoneName)
  }

  if (rest.endTime) {
    range.$lte = toApprovalDate(rest.endTime, timezoneName)
  }

  return range.$gte || range.$lte
    ? range
    : null
}
