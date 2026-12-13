import type { Dictionary, EntityManager, RequiredEntityData } from '@mikro-orm/core'
import { Seeder } from '@mikro-orm/seeder'
import { YesOrNoEnum } from '../../shared/enums/index.ts'
import { SysConfigEntity } from '../entities/index.ts'

/**
 * 迁移可能已写入同名配置（审批提醒、归档保留天数等），已存在则复用，避免空库 seed 唯一键冲突。
 *
 * 配置种子只负责「缺失时补齐」，不覆盖管理员在页面上改过的值。
 */
async function ensureConfig(em: EntityManager, data: RequiredEntityData<SysConfigEntity>) {
  const existing = await em.findOne(SysConfigEntity, {
    configKey: data.configKey,
  })

  if (!existing) {
    em.create(SysConfigEntity, data)
  }
}

/**
 * 系统配置种子数据：初始化验证码、自助注册、密码策略等内置配置。
 *
 * 初始密码写入 context，供用户 Seeder 复用，避免两处不一致。
 */
export class SysConfigSeeder extends Seeder {
  async run(em: EntityManager, context: Dictionary) {
    // 演示环境的默认初始密码，正式部署后应通过配置修改
    const initPassword = '123456'
    context.initPassword = initPassword

    const configs: RequiredEntityData<SysConfigEntity>[] = [
      {
        configName: '登录验证码开关',
        configKey: 'sys.captcha.enabled',
        configValue: '1',
        isBuiltin: YesOrNoEnum.YES,
        isAvailable: YesOrNoEnum.YES,
        remark: '0-关闭，1-开启',
      },
      {
        configName: '验证码大小写敏感',
        configKey: 'sys.captcha.caseSensitive',
        configValue: '0',
        isBuiltin: YesOrNoEnum.YES,
        isAvailable: YesOrNoEnum.YES,
        remark: '0-不敏感，1-敏感',
      },
      {
        configName: '账号初始密码',
        configKey: 'sys.user.initPassword',
        configValue: initPassword,
        isBuiltin: YesOrNoEnum.YES,
        isAvailable: YesOrNoEnum.YES,
      },
      {
        configName: '自助注册开关',
        configKey: 'sys.register.enabled',
        configValue: '1',
        isBuiltin: YesOrNoEnum.YES,
        isAvailable: YesOrNoEnum.YES,
        remark: '0-关闭，1-开启；开启后注册需通过邮箱激活',
      },
      {
        configName: '密码历史数量',
        configKey: 'sys.password.historyCount',
        configValue: '5',
        isBuiltin: YesOrNoEnum.YES,
        isAvailable: YesOrNoEnum.YES,
        remark: '禁止复用最近 N 次使用过的密码，0-不保留历史',
      },
      {
        configName: '密码有效期（天）',
        configKey: 'sys.password.expireDays',
        configValue: '90',
        isBuiltin: YesOrNoEnum.YES,
        isAvailable: YesOrNoEnum.YES,
        remark: '超过该天数需修改密码，0-永不过期',
      },
      {
        configName: '审批超时提醒间隔（小时）',
        configKey: 'sys.approval.reminderIntervalHours',
        configValue: '24',
        isBuiltin: YesOrNoEnum.YES,
        isAvailable: YesOrNoEnum.YES,
        remark: '审批节点等待超过该小时数后提醒一次',
      },
      {
        configName: '审批超时提醒次数',
        configKey: 'sys.approval.reminderMaxCount',
        configValue: '3',
        isBuiltin: YesOrNoEnum.YES,
        isAvailable: YesOrNoEnum.YES,
        remark: '超过该次数后升级通知管理员，0-不提醒',
      },
      {
        configName: '审批数据保留天数',
        configKey: 'sys.approval.archiveRetentionDays',
        configValue: '0',
        isBuiltin: YesOrNoEnum.YES,
        isAvailable: YesOrNoEnum.YES,
        remark: '已结束审批数据的保留天数，超期后每天自动清理，0-不清理',
      },
    ]

    for (const config of configs) {
      await ensureConfig(em, config)
    }
  }
}
