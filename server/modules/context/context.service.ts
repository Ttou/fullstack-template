import type { FilterQuery } from '@mikro-orm/mysql'
import type { ContextCurrentUser, ICtxClsStore, IRequest, IResponse } from '../../interfaces'
import { EntityManager } from '@mikro-orm/mysql'
import { Inject, Injectable, UnauthorizedException } from '@nestjs/common'
import { pick, uniqBy } from 'es-toolkit'
import { CLS_REQ, CLS_RES, ClsService } from 'nestjs-cls'
import { match } from 'ts-pattern'
import { BaseEntity, SysConfigEntity, SysDeptEntity, SysUserEntity } from '~db/entities'

import { ClsKeyEnum, ErrorEnum } from '~server/constants'
import { PasswordPolicyService } from '~server/modules/password'
import { DataScopeEnum, YesOrNoEnum } from '~shared/enums'

/**
 * 请求上下文服务：基于 CLS 保存当前请求与登录用户，并提供数据权限、系统开关等查询能力。
 *
 * 用户快照在鉴权通过时写入，后续业务直接读取即可，避免每次请求重复查库。
 */
@Injectable()
export class ContextService {
  constructor(
    @Inject(CLS_REQ) private request: IRequest,
    @Inject(CLS_RES) private response: IResponse,
    private clsService: ClsService<ICtxClsStore>,
    private em: EntityManager,
    private passwordPolicyService: PasswordPolicyService,
  ) {}

  /**
   * 获取当前请求对象
   */
  getRequest() {
    return this.request
  }

  /**
   * 按登录用户 ID 加载快照并写入请求上下文
   *
   * 已删除 / 已禁用账号直接拒绝；传入令牌签发时间时，改密前签发的令牌同步失效。
   */
  async setCurrentUser(loginId: string, tokenIssuedAt?: number): Promise<ContextCurrentUser> {
    const user = await this.em.findOne(SysUserEntity, {
      id: { $eq: loginId },
      isAvailable: { $eq: YesOrNoEnum.YES },
      isDelete: { $eq: YesOrNoEnum.NO },
    }, {
      populate: ['roles.menus', 'roles.depts', 'depts'],
      exclude: ['password'],
    })

    if (!user) {
      throw new UnauthorizedException(ErrorEnum.label(ErrorEnum.USER_NOT_FOUND_ERROR))
    }

    if (
      tokenIssuedAt !== undefined
      && user.passwordUpdatedAt
      && Math.floor(user.passwordUpdatedAt.getTime() / 1000) > tokenIssuedAt
    ) {
      throw new UnauthorizedException(ErrorEnum.label(ErrorEnum.TOKEN_INVALID_ERROR))
    }

    const { roles, posts, depts, ...rest } = user
    const roleList = [...roles]
    const permissions = uniqBy(roleList.map(role => [...role.menus]).flat(1), menu => menu.id).map(menu => menu.menuKey) || []
    const _roles = roleList.map(role => role.roleKey) || []
    const currentUser = {
      ...pick(rest, ['id', 'userName']),
      permissions,
      roles: _roles,
      passwordExpired: await this.passwordPolicyService.isPasswordExpired(user),
      deptIds: [...depts].map(dept => dept.id),
      dataScopes: roleList.map(role => ({
        scope: role.dataScope,
        deptIds: [...role.depts].map(dept => dept.id),
      })),
    }

    this.clsService.set(ClsKeyEnum.CURRENT_USER, currentUser)

    return currentUser
  }

  /**
   * 获取当前用户
   */
  getCurrentUser(): ContextCurrentUser {
    return this.clsService.get(ClsKeyEnum.CURRENT_USER)
  }

  /**
   * 当前用户的数据范围过滤条件
   *
   * 任一角色为「全部数据」时返回 null（不受限）；
   * 否则取并集：本人、自定义部门、本部门、本部门及以下
   */
  async getUserDataScopeFilter(): Promise<FilterQuery<SysUserEntity> | null> {
    const user = this.getCurrentUser()

    if (user.dataScopes.some(item => item.scope === DataScopeEnum.ALL)) {
      return null
    }

    const deptIds = new Set<string>()
    let needChildrenDepts = false

    for (const item of user.dataScopes) {
      if (item.scope === DataScopeEnum.CUSTOM) {
        item.deptIds.forEach(id => deptIds.add(id))
      }
      else if (item.scope === DataScopeEnum.DEPT) {
        user.deptIds.forEach(id => deptIds.add(id))
      }
      else if (item.scope === DataScopeEnum.DEPT_AND_CHILD) {
        needChildrenDepts = true
      }
    }

    if (needChildrenDepts && user.deptIds.length > 0) {
      const allDepts = await this.em.find(SysDeptEntity, {
        isDelete: { $eq: YesOrNoEnum.NO },
      }, {
        fields: ['id', 'parentId'],
      })
      const childrenMap = new Map<string, string[]>()
      for (const dept of allDepts) {
        if (dept.parentId) {
          childrenMap.set(dept.parentId, [
            ...childrenMap.get(dept.parentId) ?? [],
            dept.id,
          ])
        }
      }

      const queue = [...user.deptIds]
      while (queue.length > 0) {
        const parentId = queue.pop()!
        deptIds.add(parentId)
        for (const childId of childrenMap.get(parentId) ?? []) {
          if (!deptIds.has(childId)) {
            queue.push(childId)
          }
        }
      }
    }

    return {
      $or: [
        {
          id: { $eq: user.id },
        },
        ...(deptIds.size > 0
          ? [
              {
                depts: {
                  id: {
                    $in: [...deptIds],
                  },
                },
              },
            ]
          : []),
      ],
    }
  }

  /**
   * 验证码大小写敏感
   */
  async isCaptchaCaseSensitive() {
    const captchaCaseSensitiveConfig = await this.em.findOne(SysConfigEntity, {
      configKey: { $eq: 'sys.captcha.caseSensitive' },
      isDelete: { $eq: YesOrNoEnum.NO },
    })

    return captchaCaseSensitiveConfig!.configValue === YesOrNoEnum.YES
  }

  /**
   * 是否启用登录验证码
   *
   * 配置缺失时保持启用，避免误关闭安全校验
   */
  async isCaptchaEnabled() {
    const captchaEnabledConfig = await this.em.findOne(SysConfigEntity, {
      configKey: { $eq: 'sys.captcha.enabled' },
      isDelete: { $eq: YesOrNoEnum.NO },
    })

    return captchaEnabledConfig
      ? captchaEnabledConfig.configValue === YesOrNoEnum.YES
      : true
  }

  /**
   * 是否开启自助注册
   *
   * 配置缺失时默认关闭，避免未配置环境被批量注册
   */
  async isRegisterEnabled() {
    const registerEnabledConfig = await this.em.findOne(SysConfigEntity, {
      configKey: { $eq: 'sys.register.enabled' },
      isDelete: { $eq: YesOrNoEnum.NO },
    })

    return registerEnabledConfig
      ? registerEnabledConfig.configValue === YesOrNoEnum.YES
      : false
  }

  /**
   * 获取用户初始密码
   */
  async getInitPassword() {
    const initPasswordConfig = await this.em.findOne(SysConfigEntity, {
      configKey: { $eq: 'sys.user.initPassword' },
      isDelete: { $eq: YesOrNoEnum.NO },
    })

    return initPasswordConfig!.configValue
  }

  /**
   * 按创建/更新场景回填审计字段（createBy / updateBy）为当前用户名
   */
  bindCurrentUserToEntity<T extends BaseEntity>(entity: T, bindType: 'create' | 'update') {
    match(bindType).with('create', () => {
      entity.createBy = this.getCurrentUser().userName
    }).with('update', () => {
      entity.updateBy = this.getCurrentUser().userName
    }).exhaustive()
  }
}
