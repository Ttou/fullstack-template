/**
 * 仪表盘统计服务，汇总各业务实体数量与最近登录记录。
 */
import { EntityManager } from '@mikro-orm/mysql'
import { Injectable } from '@nestjs/common'
import dayjs from 'dayjs'
import { SysDeptEntity, SysLoginLogEntity, SysOperLogEntity, SysPostEntity, SysRoleEntity, SysStorageFileEntity, SysUserEntity } from '~db/entities'
import { YesOrNoEnum } from '~shared/enums'

/** 汇总运营概览数据 */
@Injectable()
export class DashboardService {
  constructor(
    private em: EntityManager,
  ) {}

  /**
   * 并行统计用户、角色、部门、岗位与文件数量，以及当日登录 / 操作次数；
   * 同时返回最近 8 条登录记录供概览列表展示。
   */
  async summary() {
    const startOfToday = dayjs().startOf('day').toDate()

    const [users, roles, depts, posts, storageFiles, todayLogins, todayOpers, recentLogins] = await Promise.all([
      this.em.count(SysUserEntity, { isDelete: YesOrNoEnum.NO }),
      this.em.count(SysRoleEntity),
      this.em.count(SysDeptEntity),
      this.em.count(SysPostEntity),
      this.em.count(SysStorageFileEntity),
      this.em.count(SysLoginLogEntity, {
        operateTime: { $gte: startOfToday },
      }),
      this.em.count(SysOperLogEntity, {
        operateTime: { $gte: startOfToday },
      }),
      this.em.find(SysLoginLogEntity, {}, {
        orderBy: { operateTime: 'desc' },
        limit: 8,
      }),
    ])

    return {
      totals: {
        users,
        roles,
        depts,
        posts,
        storageFiles,
        todayLogins,
        todayOpers,
      },
      recentLogins: recentLogins.map(({ id, userName, ip, location, status, operateTime }) => ({
        id,
        userName,
        ip,
        location,
        status,
        operateTime,
      })),
    }
  }
}
