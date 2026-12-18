import type { MikroORM as MikroOrmInstance } from '@mikro-orm/core'
import { env } from 'node:process'
import { after, before, describe, it } from 'node:test'
import { MikroORM, MySqlDriver } from '@mikro-orm/mysql'
import { sqlExecutorContract } from '@nestjs/store-kit/testing'
import { fromMikroOrm } from './mikro-orm.executor'

/**
 * `fromMikroOrm()` 的执行器契约测试。
 *
 * 用例来自 `@nestjs/store-kit/testing` 的 `sqlExecutorContract()`：语句与参数绑定、事务提交 / 回滚、
 * 隔离级别、加入应用事务（并拒绝池 / 库 / 全局 em）、`native` 往返、事务独占连接、值类型往返。
 * 每个用例自己建一张 `sql_executor_contract_*` 临时表并在结束时删除，连接参数与 `mikro-orm.config.ts` 一致，
 * 可用 `DB_HOST` / `DB_PORT` / `DB_USER` / `DB_PASSWORD` / `DB_NAME` 覆盖。
 */
describe('fromMikroOrm', () => {
  let orm: MikroOrmInstance<MySqlDriver>

  before(async () => {
    orm = await MikroORM.init({
      driver: MySqlDriver,
      host: env.DB_HOST ?? '127.0.0.1',
      port: Number(env.DB_PORT ?? 3306),
      user: env.DB_USER ?? 'root',
      password: env.DB_PASSWORD ?? 'root',
      dbName: env.DB_NAME ?? 'fullstack_template',
      // 只借连接与事务，不加载实体；池要装下契约的并发用例（10 个事务与 10 条语句同时跑）
      entities: [],
      discovery: { warnWhenNoEntities: false },
      pool: { min: 0, max: 30 },
      debug: false,
    })
  })

  after(async () => {
    await orm.close(true)
  })

  for (const contractCase of sqlExecutorContract(() => ({
    executor: fromMikroOrm(orm.em),
    transaction: async work => await orm.em.transactional(async em => await work(em)),
    root: orm.em,
  }))) {
    it(contractCase.name, contractCase.run)
  }
})
