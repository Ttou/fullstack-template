/**
 * 接口层聚合模块：注册全部业务模块，`/api` 前缀由 main.ts 的 setGlobalPrefix 统一添加。
 */
import { Module } from '@nestjs/common'
import { RouterModule } from '@nestjs/core'
import { ApprovalModule } from './approval'
import { AuthModule } from './auth'
import { CaptchaModule } from './captcha'
import { CurrentUserModule } from './current-user'
import { DashboardModule } from './dashboard'
import { HealthModule } from './health'
import { LowcodeModule } from './lowcode'
import { MonitorCacheModule, MonitorJobLogModule, MonitorJobModule, MonitorLoginLogModule, MonitorOnlineModule, MonitorOperLogModule, MonitorServerModule } from './monitor'
import { StorageModule } from './storage'
import {
  SystemConfigModule,
  SystemDeptModule,
  SystemDictDataModule,
  SystemDictTypeModule,
  SystemImportTaskModule,
  SystemMailModule,
  SystemMenuModule,
  SystemNoticeModule,
  SystemPostAuthModule,
  SystemPostModule,
  SystemRoleAuthModule,
  SystemRoleMenuModule,
  SystemRoleModule,
  SystemUserModule,
} from './system'
import { TelemetryModule } from './telemetry'

@Module({
  imports: [
    ApprovalModule,
    AuthModule,
    CaptchaModule,
    CurrentUserModule,
    DashboardModule,
    HealthModule,
    LowcodeModule,
    MonitorCacheModule,
    MonitorOnlineModule,
    MonitorLoginLogModule,
    MonitorOperLogModule,
    MonitorServerModule,
    MonitorJobModule,
    MonitorJobLogModule,
    StorageModule,
    TelemetryModule,
    SystemConfigModule,
    SystemDeptModule,
    SystemDictTypeModule,
    SystemDictDataModule,
    SystemMailModule,
    SystemMenuModule,
    SystemNoticeModule,
    SystemPostModule,
    SystemPostAuthModule,
    SystemRoleModule,
    SystemRoleAuthModule,
    SystemRoleMenuModule,
    SystemUserModule,
    // 依赖各业务模块的导入服务，放在最后避免影响接口注册顺序
    SystemImportTaskModule,
    RouterModule.register([
      {
        path: 'approval',
        module: ApprovalModule,
      },
      {
        path: 'auth',
        module: AuthModule,
      },
      {
        path: 'captcha',
        module: CaptchaModule,
      },
      {
        path: 'current-user',
        module: CurrentUserModule,
      },
      {
        path: 'dashboard',
        module: DashboardModule,
      },
      {
        path: 'health',
        module: HealthModule,
      },
      {
        path: 'lowcode',
        module: LowcodeModule,
      },
      {
        path: 'monitor',
        children: [
          {
            path: 'online',
            module: MonitorOnlineModule,
          },
          {
            path: 'login-log',
            module: MonitorLoginLogModule,
          },
          {
            path: 'oper-log',
            module: MonitorOperLogModule,
          },
          {
            path: 'cache',
            module: MonitorCacheModule,
          },
          {
            path: 'server',
            module: MonitorServerModule,
          },
          {
            path: 'job',
            module: MonitorJobModule,
          },
          {
            path: 'job-log',
            module: MonitorJobLogModule,
          },
        ],
      },
      {
        path: 'storage',
        module: StorageModule,
      },
      {
        path: 'telemetry',
        module: TelemetryModule,
      },
      {
        path: 'system',
        children: [
          {
            path: 'config',
            module: SystemConfigModule,
          },
          {
            path: 'dept',
            module: SystemDeptModule,
          },
          {
            path: 'dict',
            children: [
              {
                path: 'type',
                module: SystemDictTypeModule,
              },
              {
                path: 'data',
                module: SystemDictDataModule,
              },
            ],
          },
          {
            path: 'import-task',
            module: SystemImportTaskModule,
          },
          {
            path: 'mail',
            module: SystemMailModule,
          },
          {
            path: 'menu',
            module: SystemMenuModule,
          },
          {
            path: 'notice',
            module: SystemNoticeModule,
          },
          {
            path: 'post',
            module: SystemPostModule,
            children: [
              {
                path: 'auth',
                module: SystemPostAuthModule,
              },
            ],
          },
          {
            path: 'role',
            module: SystemRoleModule,
            children: [
              {
                path: 'auth',
                module: SystemRoleAuthModule,
              },
              {
                path: 'menu',
                module: SystemRoleMenuModule,
              },
            ],
          },
          {
            path: 'user',
            module: SystemUserModule,
          },
        ],
      },
    ]),
  ],
})
/** 汇总鉴权、系统管理、监控与存储等全部接口模块 */
export class ApisModule {}
