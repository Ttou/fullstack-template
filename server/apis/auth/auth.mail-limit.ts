import type { Redis } from 'ioredis'
import { sharedConfig } from '~server/config'
import { FORGOT_COOLDOWN_SECONDS, FORGOT_DAILY_MAX, FORGOT_DAILY_WINDOW_SECONDS } from './auth.constant'

/**
 * 邮件发送频率限制
 *
 * 同一邮箱在冷却期内只发一封、每天有次数上限；超限时静默返回 false，由调用方保持统一响应。
 */
export async function allowMailSend(redis: Redis, kind: 'forgot' | 'verify', email: string) {
  const keyPrefix = [sharedConfig.appName, 'login'].join(':')
  const cooldownKey = `${keyPrefix}:${kind}:cooldown:${email}`
  const dailyKey = `${keyPrefix}:${kind}:daily:${email}`
  const allowed = await redis.set(cooldownKey, '1', 'EX', FORGOT_COOLDOWN_SECONDS, 'NX')

  if (!allowed) {
    return false
  }

  const count = await redis.incr(dailyKey)

  if (count === 1) {
    await redis.expire(dailyKey, FORGOT_DAILY_WINDOW_SECONDS)
  }

  return count <= FORGOT_DAILY_MAX
}
