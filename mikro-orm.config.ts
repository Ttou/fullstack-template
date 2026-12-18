import { env } from 'node:process'
import { Migrator } from '@mikro-orm/migrations'
import { MySqlDriver } from '@mikro-orm/mysql'
import * as entities from './db/entities/index.ts'
import { resolve } from './scripts/util.ts'

/**
 * MikroORM CLI 配置：`pnpm db:*` 通过 `mikro-orm` CLI 读取本文件执行迁移与种子。
 *
 * 默认连接本地开发库；部署环境可通过 DB_HOST / DB_PORT / DB_USER / DB_PASSWORD / DB_NAME 覆盖，
 * 迁移命令据此在生产库上执行。
 */
export default {
  driver: MySqlDriver,
  host: env.DB_HOST || '127.0.0.1',
  port: Number(env.DB_PORT) || 3306,
  user: env.DB_USER || 'root',
  password: env.DB_PASSWORD ?? 'root',
  dbName: env.DB_NAME || 'fullstack_template',
  debug: true,
  entities: Object.values(entities),
  // 注册迁移扩展后 orm.migrator 才可用；迁移文件与快照统一放在 db/migrations
  extensions: [Migrator],
  migrations: {
    path: resolve('db/migrations'),
    pathTs: resolve('db/migrations'),
    glob: '!(*.d).{js,ts}',
    transactional: true,
    // 同一批次的迁移要么全部成功要么全部回滚，避免半成品结构
    allOrNothing: true,
    emit: 'ts',
    // 迁移目录下生成 schema 快照，migration:create 据此对比出增量变更；
    // 固定快照文件名，避免随 DB_NAME 变化导致快照找不到而重复生成全量建表迁移
    snapshot: true,
    snapshotName: '.snapshot-fullstack_template',
  },
  // CLI seeder:run 按类名加载种子，路径与默认入口需与 db/seeders 保持一致
  seeder: {
    path: resolve('db/seeders'),
    pathTs: resolve('db/seeders'),
    glob: '!(*.d).{js,ts}',
    defaultSeeder: 'DatabaseSeeders',
    emit: 'ts',
  },
}
