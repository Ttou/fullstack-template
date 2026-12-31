import type { CallHandler, ExecutionContext, NestInterceptor } from '@nestjs/common'
import type { Queue } from 'bullmq'
import type { LoginLogQueueData } from '~server/modules/queues'
import type { IRequest } from '../interfaces'
import { InjectQueue } from '@nestjs/bullmq'
import { HttpStatus, Injectable, Logger } from '@nestjs/common'
import { throwError } from 'rxjs'
import { catchError, tap } from 'rxjs/operators'
import { QueueNameEnum } from '~server/modules/queues'

/**
 * 登录日志拦截器：把登录接口的 IP、账号、UA 与结果异步写入队列，不阻塞登录响应
 */
@Injectable()
export class LoginLogInterceptor implements NestInterceptor {
  private readonly logger = new Logger(LoginLogInterceptor.name)

  constructor(
    @InjectQueue(QueueNameEnum.LOGIN_LOG) private loginLogQueue: Queue<LoginLogQueueData>,
  ) {}

  async intercept(context: ExecutionContext, next: CallHandler) {
    const req = context.switchToHttp().getRequest<IRequest>()

    const params: Pick<LoginLogQueueData, 'ip' | 'userName' | 'userAgent' | 'operateTime'> = {
      ip: req.ip!,
      userName: req.body.userName,
      userAgent: req.headers['user-agent']!,
      operateTime: new Date(),
    }

    // 入队失败不影响登录响应，但必须消费掉 Promise，避免 unhandled rejection
    const enqueue = (data: LoginLogQueueData) => {
      this.loginLogQueue
        .add('login-log', data)
        .catch(error => this.logger.error(error))
    }

    return next.handle().pipe(
      tap((data) => {
        const { operateTime, ...rest } = params
        const accessToken = typeof data === 'string'
          ? data
          : (data as { accessToken?: string } | null)?.accessToken

        enqueue({
          ...rest,
          ...(accessToken
            ? { token: accessToken }
            : {}),
          operateTime,
          costTime: Date.now() - operateTime.getTime(),
          status: HttpStatus.OK,
        })
      }),
      catchError((err) => {
        const { operateTime, ...rest } = params

        enqueue({
          ...rest,
          operateTime,
          costTime: Date.now() - operateTime.getTime(),
          status: err.status || HttpStatus.INTERNAL_SERVER_ERROR,
          errorMsg: err.message,
        })

        return throwError(() => err)
      }),
    )
  }
}
