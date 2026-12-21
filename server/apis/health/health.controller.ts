/**
 * 健康检查接口，基于 @nestjs/terminus，供容器探针与负载均衡判断进程存活与依赖可用性。
 */
import { Controller, Get } from '@nestjs/common'
import { ApiOperation, ApiTags } from '@nestjs/swagger'
import { HealthCheck, HealthCheckService, MikroOrmHealthIndicator } from '@nestjs/terminus'
import { SkipThrottle } from '@nestjs/throttler'
import { XltIgnore } from '@xlt-token/nestjs'
import { HEALTH_CHECK_TIMEOUT_MS } from './health.constant'
import { RedisHealthIndicator, StorageHealthIndicator } from './indicators'

@ApiTags('健康检查接口')
@Controller()
/** 探活接口一律免登录、免限流，避免高频探测触发 429 或被鉴权拦截 */
@XltIgnore()
@SkipThrottle()
export class HealthController {
  constructor(
    private health: HealthCheckService,
    private mikroOrm: MikroOrmHealthIndicator,
    private redis: RedisHealthIndicator,
    private storage: StorageHealthIndicator,
  ) {}

  @ApiOperation({ summary: '存活检查' })
  @HealthCheck()
  @Get('live')
  live() {
    // 不触达外部依赖：能返回即说明事件循环与 HTTP 层可响应
    return this.health.check([])
  }

  @ApiOperation({ summary: '就绪检查' })
  @HealthCheck()
  @Get()
  ready() {
    // 任一项 down 时 terminus 抛出 503，异常过滤器原样返回逐项结果
    return this.health.check([
      () => this.mikroOrm.pingCheck('mysql', { timeout: HEALTH_CHECK_TIMEOUT_MS }),
      () => this.redis.check('redis'),
      () => this.storage.check('storage'),
    ])
  }
}
