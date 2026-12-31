import { z } from 'zod'

/**
 * 服务器信息
 */
const MonitorServerOsDto = z.object({
  hostname: z.string().describe('主机名'),
  platform: z.string().describe('操作系统'),
  release: z.string().describe('系统版本'),
  arch: z.string().describe('CPU 架构'),
  cpuCount: z.number().describe('CPU 核心数'),
  loadAvg: z.array(z.number()).describe('1 / 5 / 15 分钟平均负载'),
  uptime: z.number().describe('系统已运行秒数'),
  totalMemory: z.number().describe('物理内存总量（字节）'),
  freeMemory: z.number().describe('空闲内存（字节）'),
}).meta({ id: 'MonitorServerOsDto', description: '服务器信息' })

/**
 * 进程内存占用
 */
const MonitorServerProcessMemoryDto = z.object({
  rss: z.number().describe('常驻内存（字节）'),
  heapTotal: z.number().describe('堆内存总量（字节）'),
  heapUsed: z.number().describe('堆内存已用（字节）'),
  external: z.number().describe('外部内存（字节）'),
  arrayBuffers: z.number().describe('ArrayBuffer 内存（字节）'),
}).meta({ id: 'MonitorServerProcessMemoryDto', description: '进程内存占用' })

/**
 * 进程信息
 */
const MonitorServerProcessDto = z.object({
  pid: z.number().describe('进程号'),
  nodeVersion: z.string().describe('Node 版本'),
  uptime: z.number().describe('进程已运行秒数'),
  memoryUsage: MonitorServerProcessMemoryDto.describe('进程内存占用'),
}).meta({ id: 'MonitorServerProcessDto', description: '进程信息' })

/**
 * Redis 信息
 */
const MonitorServerRedisDto = z.object({
  version: z.string().describe('Redis 版本'),
  mode: z.string().describe('运行模式'),
  role: z.string().describe('节点角色'),
  uptime: z.number().describe('已运行秒数'),
  connectedClients: z.number().describe('已连接客户端数'),
  usedMemory: z.number().describe('已用内存（字节）'),
  usedMemoryPeak: z.number().describe('峰值内存（字节）'),
  maxMemory: z.number().describe('最大内存限制（字节），0 表示未限制'),
  keys: z.number().describe('当前库键数量'),
  opsPerSec: z.number().describe('每秒操作数'),
  totalCommands: z.number().describe('累计执行命令数'),
  hitRate: z.number().describe('键命中率（0-1）'),
}).meta({ id: 'MonitorServerRedisDto', description: 'Redis 信息' })

/**
 * MySQL 信息
 */
const MonitorServerMysqlDto = z.object({
  version: z.string().describe('MySQL 版本'),
  uptime: z.number().describe('已运行秒数'),
  threadsConnected: z.number().describe('当前连接数'),
  threadsRunning: z.number().describe('活动线程数'),
  maxConnections: z.number().describe('最大连接数'),
  queries: z.number().describe('累计查询数'),
  slowQueries: z.number().describe('慢查询数'),
  bufferPoolSize: z.number().describe('InnoDB 缓冲池大小（字节）'),
  databaseSize: z.number().describe('当前库数据大小（字节）'),
}).meta({ id: 'MonitorServerMysqlDto', description: 'MySQL 信息' })

/**
 * 服务监控指标
 *
 * 只读聚合接口：服务器 / 进程 / Redis / MySQL 四块运行状态
 */
export const FindMonitorServerInfoResDto = z.object({
  os: MonitorServerOsDto.describe('服务器信息'),
  process: MonitorServerProcessDto.describe('进程信息'),
  redis: MonitorServerRedisDto.describe('Redis 信息'),
  mysql: MonitorServerMysqlDto.describe('MySQL 信息'),
}).meta({ id: 'FindMonitorServerInfoResDto', description: '服务监控指标' })

export type FindMonitorServerInfoResDto = z.infer<typeof FindMonitorServerInfoResDto>
