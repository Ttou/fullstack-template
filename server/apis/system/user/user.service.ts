import type { TransactionalAdapterMikroOrm } from '~server/customs'
import type { CreateSystemUserReqDto, FindSystemUserPageReqDto, RemoveReqDto, ResetSystemUserPasswordReqDto, UpdateSystemUserAvailableReqDto, UpdateSystemUserReqDto } from '~shared/dtos'
import type { ImportFailureRow } from '~shared/utils'
import type { ImportSystemUserSerDto } from './user.excel'
import { wrap } from '@mikro-orm/core'
import { EntityManager } from '@mikro-orm/mysql'
import { TransactionHost } from '@nestjs-cls/transactional'
import { TokenService } from '@nestjs/authentication'
import { BadRequestException, Injectable, Logger } from '@nestjs/common'
import { SysDeptEntity, SysDictDataEntity, SysPostEntity, SysRoleEntity, SysUserEntity } from '~db/entities'
import { HashService } from '~nestjs-modules/hash'
import { ErrorEnum } from '~server/constants'
import { getUniqueConstraintMessage } from '~server/customs/database-error'
import { ContextService } from '~server/modules/context'
import { MailService } from '~server/modules/mail'
import { PasswordPolicyService } from '~server/modules/password'
import { YesOrNoEnum } from '~shared/enums'
import { createImportFailure } from '~shared/utils'

/** 逗号分隔的标识列表，兼容中文逗号 */
function splitKeys(value?: string) {
  return (value ?? '')
    .split(/[,，]/)
    .map(item => item.trim())
    .filter(Boolean)
}

/**
 * 系统用户服务：账号的增删改查、角色/部门/岗位关联维护、密码重置与启停用，
 * 并支持 Excel 批量导入
 */
@Injectable()
export class SystemUserService {
  private readonly logger = new Logger(SystemUserService.name)

  constructor(
    private em: EntityManager,
    private hashService: HashService,
    private contextService: ContextService,
    private tokenService: TokenService,
    private mailService: MailService,
    private passwordPolicyService: PasswordPolicyService,
    private transactionHost: TransactionHost<TransactionalAdapterMikroOrm>,
  ) {}

  /**
   * 新建用户：账号与邮箱需唯一，密码 bcrypt 后入库；
   * 有邮箱时异步投递开户通知，邮件失败仅记日志不影响创建
   */
  async create(dto: CreateSystemUserReqDto) {
    const { userName, email, roleIds, deptIds, postIds, ...rest } = dto

    const oldRecord = await this.em.findOne(
      SysUserEntity,
      {
        $or: [
          {
            userName: { $eq: userName },
          },
          ...(email
            ? [
                {
                  email: { $eq: email },
                },
              ]
            : []),
        ],
      },
    )

    if (oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.ACCOUNT_OR_EMAIL_EXIST_ERROR))
    }

    const password = await this.hashService.bcryptCrypto(dto.password)
    const newRecord = this.em.create(
      SysUserEntity,
      {
        ...rest,
        userName,
        email,
        isAvailable: dto.isAvailable ?? YesOrNoEnum.YES,
        isDelete: YesOrNoEnum.NO,
        password,
        passwordUpdatedAt: new Date(),
      },
    )

    const { roles, depts, posts } = await this.resolveRelations({ roleIds, deptIds, postIds })

    newRecord.roles.set(roles)
    newRecord.depts.set(depts)
    newRecord.posts.set(posts)
    this.contextService.bindCurrentUserToEntity(newRecord, 'create')
    await this.em.persist(newRecord).flush()

    // 通知邮件失败不影响账号创建，错误留给日志排查
    if (email) {
      this.mailService.enqueue({
        mailType: 'userCreated',
        to: email,
        bizType: 'user',
        bizId: newRecord.id,
        data: {
          userName: dto.nickName || userName,
          loginUrl: `${this.mailService.getPublicUrl()}/login`,
        },
      }).catch(error => this.logger.error(error))
    }
  }

  /** 分页查询用户，按当前登录人的数据权限过滤，并支持按部门筛选 */
  async findPage(dto: FindSystemUserPageReqDto) {
    const { page, pageSize, deptId, ...rest } = dto
    const dataScopeFilter = await this.contextService.getUserDataScopeFilter()

    const [data, total] = await this.em.findAndCount(
      SysUserEntity,
      {
        $and: [
          {
            userName: rest.userName
              ? { $like: `%${rest.userName}%` }
              : {},
          },
          {
            nickName: rest.nickName
              ? { $like: `%${rest.nickName}%` }
              : {},
          },
          {
            phone: rest.phone
              ? { $like: `%${rest.phone}%` }
              : {},
          },
          {
            email: rest.email
              ? { $like: `%${rest.email}%` }
              : {},
          },
          {
            sex: rest.sex
              ? { $eq: rest.sex }
              : {},
          },
          {
            isAvailable: rest.isAvailable
              ? { $eq: rest.isAvailable }
              : {},
          },
          { isDelete: YesOrNoEnum.NO },
          ...(dataScopeFilter
            ? [dataScopeFilter]
            : []),
          ...(deptId
            ? [
                {
                  depts: {
                    id: { $eq: deptId },
                  },
                },
              ]
            : []),
        ],
      },
      {
        limit: pageSize,
        offset: (page - 1) * pageSize,
        exclude: ['password'],
        populate: ['roles', 'depts', 'posts'],
      },
    )

    return { page, pageSize, data, total }
  }

  /** 批量软删除用户 */
  async remove(dto: RemoveReqDto) {
    const { ids } = dto

    const oldRecords = await this.em.find(
      SysUserEntity,
      {
        id: { $in: ids },
      },
    )

    oldRecords.forEach((item) => {
      item.isDelete = YesOrNoEnum.YES
      this.contextService.bindCurrentUserToEntity(item, 'update')
    })

    await this.em.persist(oldRecords).flush()
  }

  /** 更新用户基本信息；roleIds/deptIds/postIds 为全量覆盖，邮箱变更需保证唯一 */
  async update(dto: UpdateSystemUserReqDto) {
    const { id, userName, roleIds, deptIds, postIds, ...rest } = dto

    const oldRecord = await this.em.findOne(
      SysUserEntity,
      {
        $and: [
          {
            id: { $eq: id },
          },
          {
            userName: { $eq: userName },
          },
        ],
      },
      {
        populate: ['roles', 'depts', 'posts'],
      },
    )

    if (!oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.USER_NOT_FOUND_ERROR))
    }

    if (rest.email) {
      const emailConflict = await this.em.findOne(SysUserEntity, {
        id: { $ne: id },
        email: { $eq: rest.email },
      })

      if (emailConflict) {
        throw new BadRequestException(ErrorEnum.label(ErrorEnum.ACCOUNT_OR_EMAIL_EXIST_ERROR))
      }
    }

    // 编辑表单也可能携带停用状态，与启停用接口保持同一约束
    const { roles, depts, posts } = await this.resolveRelations({ roleIds, deptIds, postIds })

    wrap(oldRecord).assign(rest)
    oldRecord.roles.set(roles)
    oldRecord.depts.set(depts)
    oldRecord.posts.set(posts)
    this.contextService.bindCurrentUserToEntity(oldRecord, 'update')

    await this.em.persist(oldRecord).flush()
  }

  /** 批量解析角色/部门/岗位，自动过滤已软删除的数据 */
  private async resolveRelations(dto: { roleIds: string[], deptIds: string[], postIds: string[] }) {
    const [roles, depts, posts] = await Promise.all([
      this.em.find(SysRoleEntity, {
        id: { $in: dto.roleIds },
        isDelete: { $eq: YesOrNoEnum.NO },
      }),
      this.em.find(SysDeptEntity, {
        id: { $in: dto.deptIds },
        isDelete: { $eq: YesOrNoEnum.NO },
      }),
      this.em.find(SysPostEntity, {
        id: { $in: dto.postIds },
        isDelete: { $eq: YesOrNoEnum.NO },
      }),
    ])

    return { roles, depts, posts }
  }

  /**
   * 管理员重置用户密码
   *
   * 不需要旧密码，服务端重新 bcrypt 后写入；非本人操作时吊销该用户的刷新令牌
   */
  async resetPassword(dto: ResetSystemUserPasswordReqDto) {
    const { id, password } = dto

    const oldRecord = await this.em.findOne(SysUserEntity, {
      $and: [
        {
          id: { $eq: id },
        },
        { isDelete: YesOrNoEnum.NO },
      ],
    })

    if (!oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.USER_NOT_FOUND_ERROR))
    }

    await this.passwordPolicyService.assertNotReused(oldRecord, password)

    const oldPasswordHash = oldRecord.password
    const hashedPassword = await this.hashService.bcryptCrypto(password)

    // 历史密码裁剪、新历史写入与密码更新必须原子完成，任一步失败整体回滚
    await this.transactionHost.withTransaction(async () => {
      const em = this.transactionHost.tx
      const record = await em.findOne(SysUserEntity, {
        $and: [
          {
            id: { $eq: id },
          },
          {
            isDelete: { $eq: YesOrNoEnum.NO },
          },
        ],
      })

      if (!record) {
        throw new BadRequestException(ErrorEnum.label(ErrorEnum.USER_NOT_FOUND_ERROR))
      }

      wrap(record).assign({ password: hashedPassword })
      this.contextService.bindCurrentUserToEntity(record, 'update')
      await this.passwordPolicyService.recordPasswordChange(em, record, oldPasswordHash)

      await em.persist(record).flush()
    })

    if (this.contextService.getCurrentUser().id !== id) {
      await this.tokenService.revokeAll(id)
    }
  }

  /**
   * 启用/禁用用户
   *
   * 禁用后吊销刷新令牌，已签发的访问令牌到期后失效
   */
  async updateAvailable(dto: UpdateSystemUserAvailableReqDto) {
    const { id, isAvailable } = dto

    const oldRecord = await this.em.findOne(SysUserEntity, {
      $and: [
        {
          id: { $eq: id },
        },
        { isDelete: YesOrNoEnum.NO },
      ],
    })

    if (!oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.USER_NOT_FOUND_ERROR))
    }

    if (this.contextService.getCurrentUser().id === id && isAvailable === YesOrNoEnum.NO) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.USER_CANNOT_DISABLE_SELF_ERROR))
    }

    wrap(oldRecord).assign({ isAvailable })
    this.contextService.bindCurrentUserToEntity(oldRecord, 'update')

    await this.em.persist(oldRecord).flush()

    if (isAvailable === YesOrNoEnum.NO) {
      await this.tokenService.revokeAll(id)
    }
  }

  /**
   * 逐行导入用户：账号冲突或关联的角色/部门/岗位标识不存在时跳过该行；
   * 统一使用系统初始密码，性别按字典标签反查字典值
   *
   * @returns success 成功条数、fail 失败条数、items 失败行定位信息
   */
  async importTemplate(data: ImportSystemUserSerDto[]) {
    let fail = 0
    const items: ImportFailureRow[] = []
    const initPassword = await this.contextService.getInitPassword()
    const password = await this.hashService.bcryptCrypto(initPassword)
    const [roles, depts, posts] = await Promise.all([
      this.em.find(SysRoleEntity, {
        isDelete: { $eq: YesOrNoEnum.NO },
      }),
      this.em.find(SysDeptEntity, {
        isDelete: { $eq: YesOrNoEnum.NO },
      }),
      this.em.find(SysPostEntity, {
        isDelete: { $eq: YesOrNoEnum.NO },
      }),
    ])
    const roleMap = new Map(roles.map(item => [item.roleKey, item]))
    const deptMap = new Map(depts.map(item => [item.deptKey, item]))
    const postMap = new Map(posts.map(item => [item.postKey, item]))

    for (const [index, item] of data.entries()) {
      const oldRecord = await this.em.findOne(
        SysUserEntity,
        {
          userName: { $eq: item.userName },
        },
      )

      if (oldRecord) {
        items.push(createImportFailure(index, '账号已存在', item))
        fail++
        continue
      }

      const roleKeys = splitKeys(item.roleKeys)
      const deptKeys = splitKeys(item.deptKeys)
      const postKeys = splitKeys(item.postKeys)
      const missing = [
        ...roleKeys.filter(key => !roleMap.has(key)),
        ...deptKeys.filter(key => !deptMap.has(key)),
        ...postKeys.filter(key => !postMap.has(key)),
      ]

      if (missing.length > 0) {
        items.push(createImportFailure(index, `关联的角色/部门/岗位不存在：${missing.join('、')}`, item))
        fail++
        continue
      }

      const sexDict = await this.em.findOne(
        SysDictDataEntity,
        {
          dictType: { $eq: 'sys.user.sex' },
          dictLabel: { $eq: item.sex },
          isDelete: { $eq: YesOrNoEnum.NO },
        },
        { cache: true },
      )
      try {
        // 每行独立事务：单行约束冲突只回滚该行，不影响同批次其他行
        await this.transactionHost.withTransaction(async () => {
          const em = this.transactionHost.tx
          const newRecord = em.create(
            SysUserEntity,
            {
              userName: item.userName,
              nickName: item.nickName,
              phone: item.phone,
              email: item.email,
              sex: sexDict?.dictValue,
              remark: item.remark,
              password,
              passwordUpdatedAt: new Date(),
              isDelete: YesOrNoEnum.NO,
              isAvailable: YesOrNoEnum.YES,
              // 关联实体用事务内 EM 的引用，避免跨 EntityManager 挂载
              roles: roleKeys.map(key => em.getReference(SysRoleEntity, roleMap.get(key)!.id)),
              depts: deptKeys.map(key => em.getReference(SysDeptEntity, deptMap.get(key)!.id)),
              posts: postKeys.map(key => em.getReference(SysPostEntity, postMap.get(key)!.id)),
            },
          )
          this.contextService.bindCurrentUserToEntity(newRecord, 'create')
          await em.persist(newRecord).flush()
        })
      }
      catch (error) {
        items.push(createImportFailure(
          index,
          getUniqueConstraintMessage(error) ?? (error instanceof Error
            ? error.message
            : '写入失败'),
          item,
        ))
        fail++
      }
    }

    return {
      success: data.length - fail,
      fail,
      items,
    }
  }
}
