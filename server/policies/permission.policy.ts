import type { ContextCurrentUser } from '~server/interfaces'
import { Policy } from '@nestjs/authorization'

/**
 * 基于用户权限标识集合的授权策略，供控制器上的 @Can() 校验接口权限
 */
@Policy()
export class PermissionPolicy {
  hasPermission(user: ContextCurrentUser | null, permission: string) {
    return user?.permissions.includes(permission) ?? false
  }
}
