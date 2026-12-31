import { createAlova } from 'alova'
import adapterFetch from 'alova/fetch'
import { ElMessage } from 'element-plus'
import { omitBy } from 'es-toolkit/compat'
import { useUserStore } from '~web/store'
import { createApis, mountApis, withConfigType } from './createApis'

function isPlainData(data: unknown): data is Record<string, any> {
  return Object.prototype.toString.call(data) === '[object Object]'
}

function omitEmpty(data: Record<string, any>) {
  return omitBy(data, v => v === null || v === undefined || v === '')
}

function showError(message: string, status?: number) {
  ElMessage.error({
    message,
    duration: 1500,
    onClose: () => {
      if (status === 401) {
        const userStore = useUserStore()

        userStore.clear().then(() => {
          location.reload()
        })
      }
    },
  })
}

async function readBody(response: Response) {
  const text = await response.text()

  if (!text) {
    return null
  }

  try {
    return JSON.parse(text)
  }
  catch {
    return text
  }
}

async function parseErrorBody(response: Response) {
  const body = await readBody(response)

  if (typeof body === 'object' && body !== null) {
    return body
  }

  return { message: body || response.statusText }
}

/** 读取持久化的最新令牌，用于多标签页并发续期时复用其他标签页的结果 */
function readPersistedTokens() {
  try {
    const raw = localStorage.getItem('user')

    if (!raw) {
      return null
    }

    const persisted = JSON.parse(raw) as { token?: unknown, refreshToken?: unknown }

    if (typeof persisted.token === 'string' && typeof persisted.refreshToken === 'string') {
      return {
        token: persisted.token,
        refreshToken: persisted.refreshToken,
      }
    }
  }
  catch {}

  return null
}

/**
 * 单飞续期：并发请求共用同一次刷新，成功后同步写回 store
 *
 * 刷新令牌单次有效并轮换，多标签页之间通过 Web Locks 串行续期，避免并发使用同一刷新令牌触发重放吊销
 */
let refreshingToken: Promise<string | null> | null = null

async function requestRefreshToken() {
  const userStore = useUserStore()

  if (!userStore.refreshToken) {
    return null
  }

  const response = await fetch('/api/auth/refresh', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ refreshToken: userStore.refreshToken }),
  })

  if (!response.ok) {
    return null
  }

  const data = await readBody(response)

  if (
    typeof data !== 'object'
    || data === null
    || typeof (data as { accessToken?: unknown }).accessToken !== 'string'
    || typeof (data as { refreshToken?: unknown }).refreshToken !== 'string'
  ) {
    return null
  }

  const tokens = data as { accessToken: string, refreshToken: string }

  userStore.setTokens(tokens.accessToken, tokens.refreshToken)

  return tokens.accessToken
}

function refreshToken() {
  refreshingToken ??= (async () => {
    try {
      if (typeof navigator !== 'undefined' && 'locks' in navigator) {
        return await navigator.locks.request('auth-token-refresh', async () => {
          const userStore = useUserStore()
          const latest = readPersistedTokens()

          if (latest && latest.token !== userStore.token) {
            userStore.setTokens(latest.token, latest.refreshToken)

            return latest.token
          }

          return await requestRefreshToken()
        })
      }

      return await requestRefreshToken()
    }
    catch {
      return null
    }
    finally {
      refreshingToken = null
    }
  })()

  return refreshingToken
}

function isAuthUrl(method: { url?: string }) {
  return !!method.url?.includes('/api/auth/')
}

export const alovaInstance = createAlova({
  baseURL: '',
  requestAdapter: adapterFetch(),
  cacheFor: null,
  beforeRequest: (method) => {
    const userStore = useUserStore()

    if (userStore.token) {
      method.config.headers.Authorization = `Bearer ${userStore.token}`
    }

    if (!method.config.keepEmpty) {
      if (isPlainData(method.config.params)) {
        method.config.params = omitEmpty(method.config.params)
      }
      if (isPlainData(method.data)) {
        method.data = omitEmpty(method.data)
      }
    }
  },
  responded: {
    onSuccess: async (response, method) => {
      if (!response.ok) {
        const retried = (method.config as any).__retried

        if (response.status === 401 && !retried && !isAuthUrl(method) && useUserStore().token) {
          const token = await refreshToken()

          if (token) {
            (method.config as any).__retried = true
            method.config.headers.Authorization = `Bearer ${token}`

            return method.send()
          }
        }

        const data = await parseErrorBody(response)
        const message = data.message || response.statusText

        showError(message, data.status ?? response.status)
        throw new Error(message)
      }

      if (method.config.responseType === 'blob') {
        return response
      }

      return readBody(response)
    },
    onError: (error) => {
      if (error instanceof Error) {
        showError(error.message)
      }
      else {
        showError('网络错误')
      }

      throw error
    },
  },
})

export const $$userConfigMap = withConfigType({})

const Apis = createApis(alovaInstance, $$userConfigMap)

mountApis(Apis)

export default Apis
