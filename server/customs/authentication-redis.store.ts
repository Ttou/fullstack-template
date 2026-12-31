import type { EmailTokenPurpose, EmailTokenRecord, EmailTokenStore, RefreshTokenRecord, RefreshTokenStore, SessionRecord, SessionStore } from '@nestjs/authentication'
import type { RedisClient } from '~server/interfaces'
import { AuthenticationStorage } from '@nestjs/authentication'
import { Injectable } from '@nestjs/common'
import { InjectRedis } from '~nestjs-modules/redis'
import { sharedConfig } from '~server/config'

const MAX_PENDING_EMAIL_TOKENS = 10_000

const SESSION_DATES = ['createdAt', 'expiresAt', 'lastActiveAt'] as const
const REFRESH_TOKEN_DATES = [
  'createdAt',
  'expiresAt',
  'familyExpiresAt',
  'usedAt',
] as const
const EMAIL_TOKEN_DATES = ['createdAt', 'expiresAt'] as const

/** 标记刷新令牌已使用：令牌存在且未被标记时原子写入 */
const MARK_REFRESH_TOKEN_USED_SCRIPT = `
if redis.call('EXISTS', KEYS[1]) == 0 then
  return 0
end
if redis.call('EXISTS', KEYS[2]) == 1 then
  return 0
end
local ttl = redis.call('PTTL', KEYS[1])
if ttl > 0 then
  redis.call('SET', KEYS[2], ARGV[1], 'PX', ttl)
else
  redis.call('SET', KEYS[2], ARGV[1])
end
return 1
`

/** 仅当会话仍存在且活跃时间前进时更新 lastActiveAt，避免把已删除会话写回 */
const TOUCH_SESSION_SCRIPT = `
local raw = redis.call('GET', KEYS[1])
if not raw then
  return 0
end
local record = cjson.decode(raw)
if record.lastActiveAt >= ARGV[1] then
  return 0
end
record.lastActiveAt = ARGV[1]
redis.call('SET', KEYS[1], cjson.encode(record), 'KEEPTTL')
return 1
`

/** 按用途原子消费邮件令牌：用途不匹配时保持原记录不变 */
const CONSUME_EMAIL_TOKEN_SCRIPT = `
local raw = redis.call('GET', KEYS[1])
if not raw then
  return nil
end
local record = cjson.decode(raw)
if record.purpose ~= ARGV[1] then
  return nil
end
redis.call('DEL', KEYS[1])
redis.call('ZREM', KEYS[2], ARGV[2])
return raw
`

function parseRecord<T>(raw: string | null | undefined, dateFields: readonly string[]): T | undefined {
  if (raw === null || raw === undefined) {
    return undefined
  }

  const value = JSON.parse(raw) as Record<string, unknown>

  for (const field of dateFields) {
    const fieldValue = value[field]

    if (typeof fieldValue === 'string') {
      value[field] = new Date(fieldValue)
    }
  }

  return value as T
}

/**
 * 鉴权存储的 Redis 实现：统一承载服务端会话、刷新令牌与邮件验证 / 重置令牌
 *
 * 过期清理仅针对真实未来时间设置 TTL，记录本身的日期谓词由 ZSET 排序维护，
 * 以兼容外部传入的固定时间（测试/回放场景）。
 */
@Injectable()
export class RedisAuthenticationStore implements SessionStore, RefreshTokenStore, EmailTokenStore {
  private readonly prefix: string

  constructor(
    @InjectRedis() private readonly redis: RedisClient,
    storage: AuthenticationStorage,
  ) {
    this.prefix = [sharedConfig.appName || 'app', 'auth'].join(':')
    storage.registerSource({
      sessions: this,
      refreshTokens: this,
      emailTokens: this,
    })
  }

  // #region SessionStore

  async getSession(id: string) {
    return parseRecord<SessionRecord>(
      await this.redis.get(this.sessionKey(id)),
      SESSION_DATES,
    )
  }

  async createSession(record: SessionRecord) {
    const { extra: _, ...stored } = record
    const expiryKey = this.key('session', 'expiry')
    const userKey = this.sessionUserKey(stored.userId)
    const cutoff = stored.createdAt.getTime()
    const expiredIds = await this.redis.zrangebyscore(expiryKey, '-inf', cutoff)

    if (expiredIds.length > 0) {
      await this.redis.del(...expiredIds.map(id => this.sessionKey(id)))
      await this.redis.zrem(expiryKey, ...expiredIds)
    }

    await this.setRaw(this.sessionKey(stored.id), JSON.stringify(stored), stored.expiresAt)

    const expiresAt = stored.expiresAt.getTime()
    await Promise.all([
      this.redis.zadd(expiryKey, expiresAt, stored.id),
      this.redis.zadd(userKey, expiresAt, stored.id),
    ])
  }

  async touchSession(id: string, lastActiveAt: Date) {
    await this.redis.eval(
      TOUCH_SESSION_SCRIPT,
      1,
      this.sessionKey(id),
      lastActiveAt.toISOString(),
    )
  }

  async deleteSession(id: string) {
    const tokenKey = this.sessionKey(id)
    const raw = await this.redis.get(tokenKey)
    const deleted = await this.redis.del(tokenKey)

    if (raw) {
      const record = parseRecord<SessionRecord>(raw, SESSION_DATES)
      await this.redis.zrem(this.key('session', 'expiry'), id)

      if (record) {
        await this.redis.zrem(this.sessionUserKey(record.userId), id)
      }
    }

    return deleted > 0
  }

  async listUserSessions(userId: string) {
    const userKey = this.sessionUserKey(userId)
    const ids = await this.redis.zrange(userKey, 0, -1)

    if (ids.length === 0) {
      return []
    }

    const raws = await this.redis.mget(ids.map(id => this.sessionKey(id)))
    const sessions: SessionRecord[] = []
    const missingIds: string[] = []

    ids.forEach((id, index) => {
      const record = parseRecord<SessionRecord>(raws[index], SESSION_DATES)

      if (record) {
        sessions.push(record)
      }
      else {
        missingIds.push(id)
      }
    })

    if (missingIds.length > 0) {
      await this.redis.zrem(userKey, ...missingIds)
    }

    return sessions
  }

  async deleteUserSessions(userId: string) {
    const userKey = this.sessionUserKey(userId)
    const ids = await this.redis.zrange(userKey, 0, -1)

    if (ids.length > 0) {
      await this.redis.del(...ids.map(id => this.sessionKey(id)))
      await this.redis.zrem(this.key('session', 'expiry'), ...ids)
    }

    await this.redis.del(userKey)
  }

  // #endregion

  // #region RefreshTokenStore

  async getRefreshToken(id: string) {
    const [raw, usedRaw] = await this.redis.mget(
      this.refreshTokenKey(id),
      this.usedRefreshTokenKey(id),
    )
    const record = parseRecord<RefreshTokenRecord>(raw, REFRESH_TOKEN_DATES)

    if (!record) {
      return undefined
    }

    if (usedRaw) {
      record.usedAt = new Date(usedRaw)
    }

    return record
  }

  async saveRefreshToken(record: RefreshTokenRecord) {
    const tokenKey = this.refreshTokenKey(record.id)
    const userKey = this.refreshTokenUserKey(record.userId)
    const cutoff = record.createdAt.getTime()
    const expiredFamilies = await this.redis.zrangebyscore(userKey, '-inf', cutoff)

    if (expiredFamilies.length > 0) {
      await this.redis.zrem(userKey, ...expiredFamilies)
    }

    await this.setRaw(tokenKey, JSON.stringify(record), record.familyExpiresAt)

    if (record.usedAt) {
      await this.setRaw(
        this.usedRefreshTokenKey(record.id),
        record.usedAt.toISOString(),
        record.familyExpiresAt,
      )
    }

    await this.setRaw(
      this.refreshTokenFamilyKey(record.familyId),
      String(record.familyExpiresAt.getTime()),
      record.familyExpiresAt,
    )

    await this.redis.zadd(userKey, record.familyExpiresAt.getTime(), record.familyId)
  }

  async markRefreshTokenUsed(id: string, at: Date) {
    const result = await this.redis.eval(
      MARK_REFRESH_TOKEN_USED_SCRIPT,
      2,
      this.refreshTokenKey(id),
      this.usedRefreshTokenKey(id),
      at.toISOString(),
    ) as number

    return Number(result) === 1
  }

  async revokeRefreshTokenFamily(familyId: string) {
    const revokedKey = this.revokedFamilyKey(familyId)
    const familyExpiresAt = await this.redis.get(this.refreshTokenFamilyKey(familyId))
    const ttl = familyExpiresAt
      ? Number(familyExpiresAt) - Date.now()
      : 0

    if (ttl > 0) {
      await this.redis.set(revokedKey, '1', 'PX', ttl)
    }
    else {
      await this.redis.set(revokedKey, '1')
    }
  }

  async isRefreshTokenFamilyRevoked(familyId: string) {
    return (await this.redis.exists(this.revokedFamilyKey(familyId))) === 1
  }

  async revokeUserRefreshTokens(userId: string) {
    const userKey = this.refreshTokenUserKey(userId)
    const familyIds = await this.redis.zrange(userKey, 0, -1)

    for (const familyId of familyIds) {
      await this.revokeRefreshTokenFamily(familyId)
    }

    if (familyIds.length > 0) {
      await this.redis.zrem(userKey, ...familyIds)
    }
  }

  // #endregion

  // #region EmailTokenStore

  async saveEmailToken(record: EmailTokenRecord) {
    const expiryKey = this.emailTokenExpiryKey()
    const expiredIds = await this.redis.zrangebyscore(expiryKey, '-inf', record.createdAt.getTime())

    if (expiredIds.length > 0) {
      await this.redis.del(...expiredIds.map(id => this.emailTokenKey(id)))
      await this.redis.zrem(expiryKey, ...expiredIds)
    }

    await this.setRaw(this.emailTokenKey(record.id), JSON.stringify(record), record.expiresAt)
    await this.redis.zadd(expiryKey, record.expiresAt.getTime(), record.id)
    await this.redis.sadd(this.emailTokenUserKey(record.userId, record.purpose), record.id)

    while (await this.redis.zcard(expiryKey) > MAX_PENDING_EMAIL_TOKENS) {
      const popped = await this.redis.zpopmin(expiryKey, 1)
      const id = Array.isArray(popped)
        ? popped[0]
        : undefined

      if (!id) {
        break
      }

      await this.redis.del(this.emailTokenKey(id))
    }
  }

  async consumeEmailToken(id: string, purpose: EmailTokenPurpose) {
    const raw = await this.redis.eval(
      CONSUME_EMAIL_TOKEN_SCRIPT,
      2,
      this.emailTokenKey(id),
      this.emailTokenExpiryKey(),
      purpose,
      id,
    ) as string | null

    return parseRecord<EmailTokenRecord>(raw, EMAIL_TOKEN_DATES)
  }

  async deleteUserEmailTokens(userId: string, purpose: EmailTokenPurpose) {
    const indexKey = this.emailTokenUserKey(userId, purpose)
    const ids = await this.redis.smembers(indexKey)

    if (ids.length > 0) {
      await this.redis.del(...ids.map(id => this.emailTokenKey(id)))
      await this.redis.zrem(this.emailTokenExpiryKey(), ...ids)
    }

    await this.redis.del(indexKey)
  }

  // #endregion

  private key(...parts: string[]) {
    return [this.prefix, ...parts].join(':')
  }

  private sessionKey(id: string) {
    return this.key('session', id)
  }

  private sessionUserKey(userId: string) {
    return this.key('session', 'user', userId)
  }

  private refreshTokenKey(id: string) {
    return this.key('refresh', id)
  }

  private usedRefreshTokenKey(id: string) {
    return this.key('refresh', 'used', id)
  }

  private refreshTokenFamilyKey(familyId: string) {
    return this.key('refresh', 'family', familyId)
  }

  private revokedFamilyKey(familyId: string) {
    return this.key('refresh', 'revoked', familyId)
  }

  private refreshTokenUserKey(userId: string) {
    return this.key('refresh', 'user', userId)
  }

  private emailTokenKey(id: string) {
    return this.key('email-token', id)
  }

  private emailTokenExpiryKey() {
    return this.key('email-token', 'expiry')
  }

  private emailTokenUserKey(userId: string, purpose: EmailTokenPurpose) {
    return this.key('email-token', 'user', userId, purpose)
  }

  private async setRaw(key: string, value: string, expiresAt?: Date) {
    const ttl = expiresAt
      ? expiresAt.getTime() - Date.now()
      : 0

    if (ttl > 0) {
      await this.redis.set(key, value, 'PX', ttl)
    }
    else {
      await this.redis.set(key, value)
    }
  }
}
