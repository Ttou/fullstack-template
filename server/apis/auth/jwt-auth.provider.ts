import type { JwtClaims } from '@nestjs/authentication'
import type { ContextCurrentUser } from '~server/interfaces'
import { AuthenticationRegistry, JwtBearerProvider } from '@nestjs/authentication'
import { Injectable } from '@nestjs/common'
import { ContextService } from '~server/modules/context'

/**
 * Bearer JWT 凭证提供者：校验令牌通过后将当前用户快照写入请求上下文
 */
@Injectable()
export class AppJwtAuthProvider extends JwtBearerProvider<ContextCurrentUser> {
  constructor(
    private readonly contextService: ContextService,
    registry: AuthenticationRegistry,
  ) {
    super({ realm: 'api' })
    registry.registerProvider(this)
  }

  protected async validate({ sub, iat }: JwtClaims) {
    return sub
      ? await this.contextService.setCurrentUser(sub, iat)
      : null
  }
}
