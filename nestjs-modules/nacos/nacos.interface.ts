import type { NacosConfigClient } from 'nacos'

/** Nacos 模块注册参数（引导配置，来自环境变量） */
export interface NacosModuleOptions {
  /** 服务地址，如 `http://127.0.0.1:8848` */
  url: string
  /** 配置 ID，默认 `fullstack-template-{env}.yaml` */
  dataId: string
  /** 配置分组，默认 `DEFAULT_GROUP` */
  group: string
  /** 命名空间 ID，空串表示 public */
  namespace: string
  username?: string
  password?: string
}

/** 兼容旧命名，后续统一使用 NacosModuleOptions */
export type INacosConfigOptions = NacosModuleOptions

/** Nacos 客户端句柄 */
export interface INacosClientHandle {
  client: NacosConfigClient
}
