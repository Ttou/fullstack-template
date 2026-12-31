import type { ContextCurrentUser } from '~server/interfaces'

declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: ContextCurrentUser
  }
}
