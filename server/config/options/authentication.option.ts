import type { AuthenticationModuleAsyncOptions } from '@nestjs/authentication'
import type { IConfig } from '../config.interface'
import { ConfigService } from '../config.service'

/**
 * 认证模块异步注册参数：JWT、刷新令牌与邮件链接的配置统一来自配置中心的 authentication 配置块
 */
export const authenticationModuleAsyncOptions: AuthenticationModuleAsyncOptions = {
  // 由根模块统一按顺序注册全局守卫，避免与授权守卫的相对顺序受模块扫描顺序影响
  globalGuard: false,
  useFactory: (configService: ConfigService) => {
    return configService.getOrThrow<IConfig['authentication']>('authentication')
  },
  inject: [ConfigService],
}
