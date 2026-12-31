import { MySqlDriver } from '@mikro-orm/mysql'
import { MikroOrmModule } from '@mikro-orm/nestjs'
import { AuthenticationGuard, AuthenticationModule } from '@nestjs/authentication'
import { AuthorizationGuard, AuthorizationModule } from '@nestjs/authorization'
import { BadRequestException, Module, ValidationPipe } from '@nestjs/common'
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core'
import { StorageModule } from '@nestjs/storage'
import { ThrottlerModule } from '@nestjs/throttler'
import { ClsModule } from 'nestjs-cls'
import { OpenTelemetryModule } from 'nestjs-otel'
import { LoggerModule } from 'nestjs-pino'
import { AlovaModule } from '~nestjs-modules/alova'
import { CacheModule } from '~nestjs-modules/cache'
import { CaptchaModule } from '~nestjs-modules/captcha'
import { ExcelModule } from '~nestjs-modules/excel'
import { HashModule } from '~nestjs-modules/hash'
import { REDIS_CLIENT, RedisModule } from '~nestjs-modules/redis'
import { ApisModule } from './apis'
import {
  AlovaModuleOptions,
  authenticationModuleAsyncOptions,
  CacheModuleOptions,
  CaptchaModuleOptions,
  clsModuleAsyncOptions,
  ConfigModule,
  ConfigService,
  ExcelModuleOptions,
  HashModuleOptions,
  loggerModuleAsyncOptions,
  MikroOrmModuleOptions,
  RedisModuleOptions,
  StorageModuleOptions,
  throttlerModuleAsyncOptions,
} from './config'
import { DefaultFilter } from './filters'
import { AppThrottlerGuard, PasswordExpiredGuard } from './guards'
import { OperLogInterceptor } from './interceptors'
import {
  AppMailModule,
  ContextModule,
  ImportTaskStoreModule,
  PasswordModule,
  QueuesModule,
} from './modules'
import { PermissionPolicy } from './policies'
import { HttpTelemetryInterceptor } from './telemetry/http-telemetry.interceptor'
import { TelemetryShutdown } from './telemetry/telemetry'
import { telemetryConfig } from './telemetry/telemetry.config'

/**
 * 应用根模块：装配认证与授权模块、配置、日志、Redis、ORM、存储等基础设施，
 * 并以全局提供者形式注册认证/授权/限流守卫、校验管道、操作日志拦截器与统一异常过滤器。
 */
@Module({
  imports: [
    ConfigModule,
    AuthenticationModule.forRootAsync(authenticationModuleAsyncOptions),
    AuthorizationModule.forRoot({
      policies: [PermissionPolicy],
      globalGuard: false,
    }),
    // 主机指标与 Trace/Metric 服务由 nestjs-otel 统一提供，SDK provider 在入口处初始化
    OpenTelemetryModule.forRoot({
      metrics: {
        hostMetrics: telemetryConfig.enabled,
      },
    }),
    ClsModule.forRootAsync(clsModuleAsyncOptions),
    LoggerModule.forRootAsync(loggerModuleAsyncOptions),
    RedisModule.registerAsync({
      isGlobal: true,
      useClass: RedisModuleOptions,
      inject: [ConfigService],
    }),
    ThrottlerModule.forRootAsync(throttlerModuleAsyncOptions),
    AlovaModule.registerAsync({
      isGlobal: true,
      useClass: AlovaModuleOptions,
      inject: [ConfigService],
    }),
    MikroOrmModule.forRootAsync({
      driver: MySqlDriver,
      useClass: MikroOrmModuleOptions,
      inject: [ConfigService],
    }),
    StorageModule.forRootAsync({
      isGlobal: true,
      useClass: StorageModuleOptions,
      inject: [ConfigService],
    }),
    CacheModule.registerAsync({
      isGlobal: true,
      redisToken: REDIS_CLIENT,
      useClass: CacheModuleOptions,
      inject: [ConfigService],
    }),
    CaptchaModule.registerAsync({
      isGlobal: true,
      redisToken: REDIS_CLIENT,
      useClass: CaptchaModuleOptions,
      inject: [ConfigService],
    }),
    ExcelModule.registerAsync({
      isGlobal: true,
      useClass: ExcelModuleOptions,
      inject: [ConfigService],
    }),
    HashModule.registerAsync({
      isGlobal: true,
      useClass: HashModuleOptions,
      inject: [ConfigService],
    }),
    AppMailModule,
    PasswordModule,
    ImportTaskStoreModule,
    QueuesModule,
    ContextModule,
    ApisModule,
  ],
  providers: [
    {
      // 认证先于授权：认证守卫把用户快照写入请求上下文，授权守卫再读取 request.user 校验权限
      provide: APP_GUARD,
      useExisting: AuthenticationGuard,
    },
    {
      provide: APP_GUARD,
      useExisting: AuthorizationGuard,
    },
    {
      // 密码过期后只放行改密、身份与登出相关接口
      provide: APP_GUARD,
      useClass: PasswordExpiredGuard,
    },
    {
      // 登录后按用户 ID、未登录按 IP 限流；需排在鉴权之后才能拿到当前用户
      provide: APP_GUARD,
      useClass: AppThrottlerGuard,
    },
    {
      provide: APP_PIPE,
      // 全局校验：class-transformer 负责类型转换，class-validator 负责字段校验
      useFactory: () => new ValidationPipe({
        transform: true,
        whitelist: true,
        exceptionFactory: (errors) => {
          // 同一字段可能同时触发多条校验（空值时 isNotEmpty / isString / maxLength 都会失败），
          // 约束的注册顺序随装饰器书写顺序变化，直接取第一条会出现「不能为空」被长度提示覆盖的情况。
          // 这里优先取「非空」提示，其余字段仍沿用第一条。
          const constraints = Object.entries(errors[0]?.constraints ?? {})
          const message = constraints.find(([key]) => key === 'isNotEmpty')?.[1]
            ?? constraints[0]?.[1]

          return new BadRequestException(message ?? '请求参数格式不正确')
        },
      }),
    },
    {
      provide: APP_INTERCEPTOR,
      // 最外层拦截器：建立请求 span 并记录 RED 指标
      useClass: HttpTelemetryInterceptor,
    },
    {
      provide: APP_INTERCEPTOR,
      // 仅对标注了 @OperLog 的接口记录操作日志
      useClass: OperLogInterceptor,
    },
    {
      provide: APP_FILTER,
      useClass: DefaultFilter,
    },
    // 应用关闭时 flush 未导出的 span / 指标
    TelemetryShutdown,
  ],
})
export class AppModule {}
