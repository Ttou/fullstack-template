import type { INacosClientHandle, NacosModuleOptions } from './nacos.interface'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { env } from 'node:process'
import { NacosConfigClient } from 'nacos'
import { NacosConfigError } from './nacos.error'

/** 未配置 `NACOS_URL` 时的地址：本地 rnacos 默认端口 */
const DEFAULT_NACOS_URL = 'http://127.0.0.1:8848'

/** 默认分组 */
const DEFAULT_GROUP = 'DEFAULT_GROUP'

/** 单次请求超时：配置中心不可达时快速失败，不拖垮启动 */
const REQUEST_TIMEOUT_MS = 5_000

/** SDK 快照目录：放到系统临时目录，避免污染运行目录与用户 home */
const CACHE_DIR = join(tmpdir(), 'fullstack-nacos-cache')

/** 登录结果 */
interface INacosLoginResult {
  accessToken: string
}

/** 未设置或空串视为未配置 */
function readEnv(name: string): string | undefined {
  const value = env[name]
  return value === undefined || value === ''
    ? undefined
    : value
}

/** 补全协议并去掉结尾斜杠：`host:8848` → `http://host:8848` */
function normalizeUrl(raw: string) {
  const withProtocol = /^https?:\/\//.test(raw)
    ? raw
    : `http://${raw}`

  return withProtocol.replace(/\/+$/, '')
}

/**
 * 解析 Nacos 连接参数。
 *
 * 这些变量属于引导配置，必须先于应用配置存在，因此只能来自环境变量；
 * 应用配置本身（数据库、Redis、邮件、存储等）全部从 Nacos 读取。
 *
 * 开发环境默认使用本地 rnacos 的初始账号，生产必须通过 `NACOS_*` 显式注入。
 */
export function resolveNacosConfigOptions(appEnv: string): NacosModuleOptions {
  const devCredentials = appEnv === 'dev'
    ? { username: 'nacos', password: 'nacos' }
    : { username: undefined, password: undefined }

  return {
    url: normalizeUrl(readEnv('NACOS_URL') ?? DEFAULT_NACOS_URL),
    dataId: readEnv('NACOS_DATA_ID') ?? `fullstack-template-${appEnv}.yaml`,
    group: readEnv('NACOS_GROUP') ?? DEFAULT_GROUP,
    namespace: readEnv('NACOS_NAMESPACE') ?? '',
    username: readEnv('NACOS_USERNAME') ?? devCredentials.username,
    password: readEnv('NACOS_PASSWORD') ?? devCredentials.password,
  }
}

/** 使用账号登录，换取访问令牌；rnacos 未开启鉴权时返回 undefined */
async function loginNacos(options: NacosModuleOptions): Promise<INacosLoginResult | undefined> {
  if (!options.username || !options.password) {
    return undefined
  }

  const response = await fetch(`${options.url}/nacos/v1/auth/login`, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      username: options.username,
      password: options.password,
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })

  if (!response.ok) {
    throw new NacosConfigError(`Nacos 登录失败：HTTP ${response.status}（${options.url}）`)
  }

  const body = await response.json() as { accessToken?: string }

  if (!body.accessToken || body.accessToken === 'AUTH_DISABLED') {
    return undefined
  }

  return {
    accessToken: body.accessToken,
  }
}

/**
 * 创建 Nacos 配置客户端。
 *
 * 长轮询、断线重连、本地快照都由 SDK 负责，业务侧不再手写监听协议。
 * 开启鉴权时先登录，把 accessToken 作为请求头注入 SDK；调用方负责在退出时 `close()`。
 */
export async function createNacosClient(options: NacosModuleOptions): Promise<INacosClientHandle> {
  const url = new URL(options.url)
  const auth = await loginNacos(options)

  const client = new NacosConfigClient({
    serverAddr: url.host,
    ssl: url.protocol === 'https:',
    namespace: options.namespace,
    requestTimeout: REQUEST_TIMEOUT_MS,
    cacheDir: CACHE_DIR,
    ...(auth
      ? {
          identityKey: 'accessToken',
          identityValue: auth.accessToken,
        }
      : {}),
  })

  return { client }
}

/** 读取 Nacos 上的配置文本，失败时抛出带 dataId / group 的错误 */
export async function fetchNacosConfig(
  client: NacosConfigClient,
  options: NacosModuleOptions,
): Promise<string> {
  try {
    const content = await client.getConfig(options.dataId, options.group)

    if (!content || !content.trim()) {
      throw new NacosConfigError(`Nacos 配置为空：dataId=${options.dataId} group=${options.group}`)
    }

    return content
  }
  catch (error) {
    if (error instanceof NacosConfigError) {
      throw error
    }

    throw new NacosConfigError(
      `读取 Nacos 配置失败（${options.url} dataId=${options.dataId}）：${(error as Error).message}`,
      { cause: error },
    )
  }
}

/** 发布配置，供 `pnpm nacos:seed` 初始化配置中心 */
export async function publishNacosConfig(options: NacosModuleOptions, content: string): Promise<void> {
  const { client } = await createNacosClient(options)

  try {
    const published = await client.publishSingle(options.dataId, options.group, content, { type: 'yaml' })

    if (!published) {
      throw new NacosConfigError(`发布 Nacos 配置失败：dataId=${options.dataId} group=${options.group}`)
    }
  }
  finally {
    client.close()
  }
}
