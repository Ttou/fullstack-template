# Fullstack Template

一套开箱即用的后台管理系统模板：**Vue 3 + NestJS + Vite** 同仓开发，前后端共享类型与校验规则，构建产物为独立的前端静态资源 + 内联依赖的服务端入口。

模板内置了仪表盘首页（统计概览 / 最近登录）、完整的 RBAC 权限体系（用户 / 角色 / 岗位 / 部门 / 菜单 / 字典 / 参数配置 / 通知公告）、登录安全链路（可开关图形验证码 + RSA 加密密码 + 失败锁定 / IP 限频 + 令牌续期）、三种布局与偏好设置（暗色主题 / 多标签页 / 菜单搜索 / 锁屏 / 全屏）、系统监控（在线用户 / 登录与操作日志 / 缓存监控 / 服务监控 / 定时任务 / 调度日志）、文件上传与 Excel 导入导出，可直接作为中后台项目的起点。

---

## 技术栈

### 前端

| 领域 | 选型 |
| --- | --- |
| 框架 | Vue 3（`<script setup>` + Composition API）、Vue Router 5、Pinia 4（持久化插件） |
| UI | Element Plus、vxe-grid / vxe-form（`@vxe-ui/plugin-render-element` 渲染 Element Plus 控件，统一表格与配置式表单）；PlusProComponents 仅用于登录表单与整体布局 |
| 请求 | Alova 3 + `alova/fetch`，接口类型由 OpenAPI 自动生成 |
| 图标 | Iconify（`@iconify-json/ep`） |
| 文件预览 | `@file-viewer/vue3` + `preset-office` / `preset-lite`（浏览器端渲染 PDF / Office / 文本 / 图片 / 音视频） |
| 工具 | VueUse、vue-advanced-cropper、es-toolkit、dayjs、ufo、class-validator |
| 构建 | Vite 8 + Rolldown、EJS 模板注入、View Transition、暗色主题 |

### 服务端

| 领域 | 选型 |
| --- | --- |
| 框架 | NestJS 12（Express 之上的 `@nestjs/platform-node`） |
| 运行时 / 构建 | Vite 8 + vite-plugin-node（依赖内联，服务端打包为 `dist-ssr/index.mjs`） |
| ORM | MikroORM 7（装饰器风格实体）、MySQL 8.4 LTS |
| 数据校验 | class-validator + class-transformer + 全局 ValidationPipe，`@ApiProperty` 生成 OpenAPI |
| 鉴权 | `@xlt-token/*`（JWT HS256 多 kid 轮换、Redis 会话、注解式权限校验） |
| 缓存 / 队列 | Redis 7（ioredis）、BullMQ 6 |
| 文件存储 | `@nestjs/storage` S3 兼容磁盘（本地用 RustFS，可换 MinIO / OSS / S3） |
| 邮件 | `@nestjs/mail`（`FileTemplateEngine` 模板、SMTP / 日志传输、内置重试与幂等） |
| 流程编排 | `@nestjs/workflows` 1.0（MySQL 存储 + 自写 MikroORM 执行器，worker 与接口同进程，可切独立进程） |
| 日志 | pino + pino-http + pino-pretty，日志经 OTel `trace_id` / `span_id` 关联链路 |
| 健康检查 | `@nestjs/terminus`（liveness / readiness 探针，自带逐项耗时与 503 语义） |
| 其他 | nestjs-cls（请求上下文）、nestjs-pino、@nestjs/throttler、documonster、hash-wasm、@napi-rs/canvas |

### 工程化

pnpm + Node 24、TypeScript 6、ESLint（`@antfu/eslint-config`）、Stylelint、Alova Wormhole（接口代码生成）、Docker Compose（MySQL / Redis / RustFS / OpenObserve）、GitHub Actions（推送后自动 `lint` / `typecheck` / 前后端构建）。

---

## 整体架构

```mermaid
flowchart LR
  subgraph Browser["浏览器"]
    V["Vue 3 SPA<br/>Element Plus + vxe-table + vxe-form"]
  end

  subgraph Dev["开发期 (pnpm dev)"]
    VD["Vite Dev Server"] -->|"请求先进入 Nest，未命中回落"| NE["NestJS App<br/>(vite-plugin-node 挂载)"]
  end

  subgraph Prod["生产期"]
    WEB["dist 静态产物"] --> GW["网关 / Nginx"]
    GW -->|"/api"| SRV["dist-ssr/index.mjs<br/>NestJS（Vite 打包）"]
  end

  subgraph Infra["基础设施"]
    MYSQL[("MySQL 8.4")]
    REDIS[("Redis 7")]
    S3[("RustFS / S3")]
    OO[("OpenObserve")]
  end

  V --> VD
  V --> WEB
  NE --> MYSQL
  NE --> REDIS
  NE --> S3
  NE -->|"logs / traces / metrics"| OO
  SRV --> MYSQL
  SRV --> REDIS
  SRV --> S3
  SRV -->|"logs / traces / metrics"| OO
```

### 分层说明

- **`web/`** — 纯前端 SPA。路由由后端返回的菜单树动态生成，登录态与按钮权限存 Pinia。
- **`server/`** — NestJS 应用，按「控制器 → 服务 → ORM」组织，统一挂在 `/api` 前缀下。
- **`shared/`** — 前后端共享层：枚举（`enum-plus`）、DTO 类与工具函数。DTO 使用 class-validator / class-transformer 装饰器，同一份类既用于服务端校验与 OpenAPI 文档，也用于前端表单规则；`for-db` 的响应 DTO 通过 `EntityDtoInstance` 约束与 `~db` 实体字段保持一致。导入导出表不在这一层，见 `server/apis/**/*.excel.ts`。
- **`db/`** — MikroORM 实体（装饰器风格）、版本化迁移（`migrations/`）与 Seeder，供服务端和 `scripts/*` 共用。
- **`nestjs-modules/`** — 自研可复用模块：`cache`、`captcha`、`excel`、`hash`、`alova`、`redis`、`nacos`；除 `nacos` 外均通过 `registerAsync` 注入配置，`redis` 基于 ioredis 提供统一连接，`nacos` 在启动阶段读取配置中心并提供变更订阅，由 `ConfigService` 提供全局配置访问。
- **`scripts/`** — 开发脚本：带环境的 dev 启动、密钥生成、数据库迁移、初始化与种子数据、OpenAPI 文档生成。

### 一次请求的完整链路

以「查询用户分页」为例：

1. 页面 `web/views/biz/system/user/index.vue` 调用 `Apis.SystemUser.findPage()`。
2. Alova 拦截器注入 `Authorization: Bearer <token>`，丢弃空查询参数。
3. 请求命中 `/api/system/user/findPage`，`XltTokenGuard` 校验 token 并把当前用户写入 CLS，再校验 `@XltCheckPermission` 声明的按钮权限。
4. 全局 `ValidationPipe` 用 class-validator 校验入参（class-transformer 负责类型转换），失败抛 `BadRequestException`。
5. Service 通过 MikroORM 查询，`ContextService` 提供当前用户与审计字段填充。
6. `DefaultFilter` 统一异常结构，前端 Alova `responded` 拦截器统一弹错；401 先尝试续期并重放，失败再清空登录态。

---

## 目录结构

```
.
├── web/                        # 前端 SPA
│   ├── apis/                   # Alova 生成代码 + 实例配置（勿手改生成文件）
│   ├── components/             # 全局组件（AppTabs / 面包屑 / 头部菜单 / 菜单搜索 / 通知铃铛 / 富文本编辑器 /
│   │                           #   设置抽屉 / 验证码 / 改密 / 个人中心 / 头像裁剪 / IframeView）
│   ├── directives/             # v-permission 按钮级权限指令
│   ├── hooks/                  # useDict / usePageInstance / useIcons 等
│   ├── layouts/                # DefaultLayout（侧边栏 + 标签页 + 顶栏：全屏 / 菜单搜索 / 锁屏 / 偏好设置）
│   ├── router/                 # 静态路由 + 登录守卫 + 动态路由注入
│   ├── store/                  # Pinia（token / 用户 / 菜单 / 权限 / 偏好设置）
│   ├── utils/                  # 菜单转路由、RSA 加密、字典、表单、下载
│   └── views/
│       ├── biz/dashboard/      # 仪表盘（统计概览 / 最近登录）
│       ├── biz/profile/        # 个人中心（资料展示 / 编辑资料 / 修改密码）
│       ├── biz/inbox/          # 消息中心（全部 / 未读 / 已读、详情与全部已读）
│       ├── biz/system/         # 用户 / 角色 / 岗位 / 部门 / 菜单 / 字典 / 配置 / 通知公告 / 文件管理
│       ├── biz/approval/       # 审批：我的申请 / 待我审批 / 我审批的 / 抄送我的 / 审批模板 / 效率统计 / 审批委托
│       ├── biz/monitor/        # 在线用户 / 登录日志 / 操作日志 / 缓存监控 / 服务监控 / 定时任务 / 调度日志 / 邮件日志
│       └── sys/                # 登录 / 注册 / 激活 / 重置密码 / 过期改密 / 错误页 / redirect
├── server/                     # NestJS 服务端
│   ├── apis/                   # 业务接口（Controller + Service + Module）
│   ├── config/                 # 配置聚合 + 各模块 options
│   ├── constants/              # 对象键规则、错误码、缓存键、CLS 键、运行环境
│   ├── customs/                # ORM 日志、Redis/Token 定制
│   ├── filters/                # 全局异常过滤器
│   ├── guards/                 # XltTokenGuard（登录 + 权限 + 角色）
│   ├── interceptors/           # 登录日志拦截器
│   ├── modules/                # 自定义模块，index.ts 统一导出
│   │   ├── context/            # 基于 CLS 的请求上下文服务
│   │   ├── import-task/        # 导入任务暂存（Redis，上传与进度消费解耦）
│   │   ├── mail/               # 邮件服务（MailService / 日志 / 邮件类）
│   │   ├── password/           # 密码策略（历史复用、有效期与过期判定）
│   │   ├── queues/             # BullMQ 队列注册与消费者（登录日志 / 操作日志 / 邮件发送 / 存储对账）
│   │   └── workflow/           # 工作流基础设施（@nestjs/workflows + MySQL store + MikroORM 执行器）
│   ├── validators/             # 上传文件类型校验
│   ├── app.module.ts           # 根模块（全局模块 / 守卫 / 管道 / 过滤器）
│   └── main.ts                 # 启动入口
├── shared/                     # 前后端共享：enums / dtos / utils
├── db/                         # entities / migrations / seeders
├── nestjs-modules/             # 自研 NestJS 模块（cache/captcha/excel/hash/alova/redis/nacos）
├── scripts/                    # dev / lint / gen-secrets / nacos-seed
├── resource/                   # 部署资源（.env.deploy、nacos/、package.json、secrets/、mail/templates）
├── public/                     # 静态资源
├── docker-compose.yml          # 仅起基础设施：MySQL / Redis / RustFS / OpenObserve
├── vite.config.ts              # 前端构建与 dev 期 NestJS 挂载
├── vitedist-ssr.config.ts       # 服务端打包与部署文件复制
└── alova.config.ts             # OpenAPI → 前端接口代码生成
```

---

## 核心机制

### 1. 前后端一体开发，构建期分离

- **开发**：`pnpm dev` 启动 Vite，`vite-plugin-node` 把 NestJS 挂到同一端口；请求先进入 Nest 路由器，`/api` 前缀的接口由 Nest 处理，未命中（页面、静态资源等）通过 `next()` 回落到 Vite。因此开发期无跨域、无反向代理。
- **生产**：`build:web` 输出 `dist/`（前端独立部署）；`build:server` 用 Vite 把服务端依赖内联为 `dist-ssr/index.mjs`，并把 `resource/.env.deploy`、`resource/package.json`、`resource/secrets/`、`resource/mail/` 一并复制进产物目录；原生模块 `@napi-rs/canvas` 例外，单独复制到 `dist-ssr/node_modules`。

> 服务端打包使用 Oxc 的 legacy 装饰器 + `emitDecoratorMetadata`，保证 Nest 依赖注入元数据。产物启动由 Nest 自身监听端口，不再依赖 Nitro。

### 2. DTO 单一数据源：校验 → 文档 → 前端类型 → 表单规则

一份 DTO 类同时产出四样东西：

```
shared/dtos/for-api/*.dto.ts (class-validator + @ApiProperty)
   ├─> 运行时校验：@Body() dto + 全局 ValidationPipe
   ├─> OpenAPI 文档：@ApiProperty 元数据由 SwaggerModule 直接生成
   ├─> 前端接口类型：`pnpm gen:openapi` 写出根目录 swagger.json，alova wormhole 据此生成 web/apis/
   └─> 前端表单规则：validatorFormRules(xxxReqDto) 生成规则，toVxeFormRules 适配 vxe-form
```

响应 DTO 放在 `shared/dtos/for-db`，用 `EntityDtoInstance<Entity>` 保证字段与 MikroORM 实体一致；接口出入参放在 `shared/dtos/for-api`。

前端表单不再手写 `rules`，统一用 `web/utils/validator.ts` 的 `validatorFormRules()` 消费同一份请求 DTO：逐字段生成 blur/change 规则，空值按 `undefined` 交给 class-validator（可选字段清空不误报、必填字段仍提示「不能为空」）；传入 `model` 可执行跨字段校验（如两次密码一致），`extra` 用于追加 DTO 之外的表单字段规则。配置式表单在 vxe-form 中使用时由 `toVxeFormRules()` 将回调式校验器桥接为 vxe-form 规则。

### 3. 登录与鉴权

```
GET  /api/auth/options      → { captchaEnabled, registerEnabled }，登录页据此决定是否渲染验证码与注册入口
GET  /api/auth/public-key   → 返回 RSA 公钥（SPKI/Base64）
POST /api/auth/login        → { userName, password(密文), captchaId?, captchaValue? }
                              ↓ 锁定 / IP 限频检查 → 验证码校验（可关闭，Redis）→ RSA-OAEP-256 解密 → bcrypt 校验
                              ↓ StpLogic.login() 签发令牌（7d 固定过期，会话存 Redis）
POST /api/auth/refresh      → 携带当前令牌换取新令牌，旧令牌立即作废
后续请求                     → Authorization: Bearer <token>
                              ↓ XltTokenGuard 校验 + 写入 CLS + @XltCheckPermission 权限校验
```

- 密码在浏览器用 `crypto.subtle` 加密，明文不出网；RSA 密钥对由 `pnpm gen:secrets` 生成到 `resource/secrets/`。
- 生产环境缺少密钥文件会**直接启动失败**，避免多实例各自生成导致解密随机失败。
- 失败锁定：同账号连续 5 次密码错误锁定 10 分钟；同 IP 10 分钟内失败 20 次返回 429；验证码错误不计入失败次数。
- 验证码开关由参数 `sys.captcha.enabled` 控制（缺省开启），关闭后登录页自动隐藏验证码且登录接口不校验。
- 自助注册开关由参数 `sys.register.enabled` 控制（配置缺失时关闭，种子初始化为开启）；开启后新用户需邮箱激活，默认分配 `sys.role.user` 角色。
- 密码策略：新密码需 8–32 位，且至少包含大写字母、小写字母、数字、特殊字符中的三类；创建用户、重置密码、修改密码共用同一份 DTO 校验。
- 密码历史与有效期：`sys.password.historyCount` 控制最近 N 次密码不可复用（默认 5，0 不保留历史），`sys.password.expireDays` 控制有效期（默认 90 天，0 永不过期）；过期后登录会跳转强制改密页，服务端仅放行改密、身份、刷新与登出接口。
- 前端 Alova 拦截器收到 401 时先调用 `POST /api/auth/refresh` 续期并重放请求（并发单飞），刷新失败才清空登录态；新令牌通过 `storage` 事件同步到其他标签页。
- 权限标识统一维护在 `shared/enums/permission.ts`，服务端 `@XltCheckPermission(PermissionEnum.X)` 与前端 `v-permission="PermissionEnum.X"` 同源。
- 用户权限来自「角色 → 菜单」聚合：菜单类型为 `F`（按钮）的 `menuKey` 作为权限点，其余作为路由。

### 4. 请求上下文（CLS）

`nestjs-cls` 为每个请求建立独立上下文，`ContextService` 封装常用能力：

- `getCurrentUser()` / `setCurrentUser()`
- `bindCurrentUserToEntity(entity, 'create' | 'update')` 自动填充审计字段
- `createHttpContext()` 适配 xlt-token 的 `HttpContext`
- 不再生成请求 ID，日志与链路统一通过 OTel `trace_id` / `span_id` 关联

### 5. 异步任务与监控

- 登录成功/失败由 `LoginLogInterceptor` 投入 `login_log` 队列，不阻塞登录响应。
- `LoginLogProcessor` 消费任务：写入 `sys_login_log`（归属地暂固定为「内网IP」，待接入第三方服务）；失败重试 3 次、指数退避。
- `StorageOrphanProcessor` 定时对账存储与 `sys_storage_file`：删除「有对象无记录」的孤儿对象和「有记录无对象」的悬挂记录。需在 Nacos 的 `storage-cleanup.enabled` 显式开启，默认只统计不删除；只处理 `{visibility}/{biz}/` 前缀下、且早于保留期的数据。
- 服务端日志、traces、metrics 统一写入自建 OpenObserve（本地 `http://localhost:5080`），浏览器遥测经 `/api/telemetry` 同源代理上报；访问日志不再包含请求 ID，按 `trace_id` 关联链路。

### 6. 文件存储

上传走 S3 兼容磁盘（本地 RustFS）：

- 目标桶（默认 `fullstack-template`）需预先存在。
- 小文件走单文件直传：`direct/init` 返回预签名 PUT 地址，浏览器直接写入 S3，`direct/:id/complete` 校验大小与文件头后登记；命中秒传时直接返回已有文件。
- 秒传与去重：客户端按 4 MB 分块计算 SHA-256，服务端按「同用户 + 同哈希 + 同大小 + 同可见性 + 同业务类型」复用已有文件，不重复占用存储。
- 大文件走分片直传：`chunks/init` 在存储侧创建分片上传（MPU）并返回会话，`chunks/:id/part-url` 下发单个分片的预签名 PUT 地址，浏览器直接写入 S3，不再经过应用转发；初始化时会查询存储侧已上传分片，因此重复初始化即可断点续传，最大 1 GB。`chunks/:id/complete` 校验分片数量、大小与文件头后合并并登记，`DELETE chunks/:id` 中止 MPU 并清理会话。
- 分片直传要求存储服务允许浏览器跨域访问：开发环境的 RustFS 通过 `RUSTFS_CORS_ALLOWED_ORIGINS` 放行前端来源，生产需在对象存储侧配置 CORS。
- 图片上传可传 `compress=true`：JPEG / PNG / WebP / AVIF / HEIC 最长边压到 1920 并转 WebP，压缩后未变小或解码失败则保留原图；另提供 `POST images/:id/crop` 服务端裁剪接口，按矩形裁剪后输出 WebP 新文件；头像在浏览器端裁剪后再上传。
- 对象键为 `{visibility}/{biz}/{uuid}{ext}`，可见性决定是否匿名可读。
- 公开文件直接返回公开地址；私有文件校验归属后签发 300 秒临时地址。文件列表返回预览 / 缩略图地址，`files/:id/url?download=true` 强制以附件下载。
- 数据库写入失败会回收已落盘对象；进程崩溃等场景残留的孤儿由清理任务兜底（见「异步任务与监控」）。

### 7. 表格与导出

`nestjs-modules/excel` 基于 documonster + class-transformer：DTO 类用 `@ExcelFile` / `@ExcelColumn` 声明文件与列，导出按字段顺序流式写出（`@Transform` 处理枚举标签），导入按列顺序读取原始值交给业务校验。用户模块提供了完整的导入模板 / 导入 / 导出示例。导入接口先解析文件并返回 `{ taskId }`，实际导入按批执行并通过 SSE（`GET /api/system/import-task/stream?taskId=...`）推送进度，结束后下发 `{ success, fail, headers, items }`；失败行带 Excel 行号、原因与原始数据，前端可下载为 Excel 后修改重试。

### 8. 审批编排（工作流）

审批用 `@nestjs/workflows` 把「等待人工处理」从业务代码里剥离：接口只写业务表并发信号 / 启动工作流，节点推进只由工作流的 `apply-decision` 步骤完成（`server/apis/approval/`）。

- **状态归属**：`sys_approval_instance` / `sys_approval_task` 是查询与权限的事实来源；`nest_workflows_*` 由库自管，实例的 `workflow_id` 等于业务实例 id，便于按工作流反查排障。
- **事务联动**：`client.start()` 与 `client.signal()` 都带 `transaction`，与业务写同事务；业务回滚则工作流实例 / 信号一起消失。
- **确定性约束**：`run()` 会被重放，不能读时钟或随机数，副作用必须放在 `ctx.step()` 内；一次 run 内步骤与等待名唯一，循环里按轮次拼名（`wait-decision:0`）。
- **执行器**：MikroORM 没有官方适配，`server/modules/workflow/mikro-orm.executor.ts` 自写 `SqlExecutor<'mysql'>`，复用 MikroORM 连接与事务，并用 `@nestjs/store-kit` 的 `sqlExecutorContract()` 做契约测试。
- **配置**：Nacos `workflow` 段控制 worker 开关、并发与轮询间隔；生产关闭 store 自动迁移（`migrate: false`），建表交给部署流程。
- **状态冗余**：`workflow_status` 冗余记录 `running` / `completed` / `cancelled`，仅供列表排障，真实状态以 `client.getStatus()` 的 journal 为准。
- **表单驱动**：模板表单用 `vxe-design` 拖拽设计并原样存入 `form_schema`（json 列：布局配置 + 控件树），控件渲染统一走 `@vxe-ui/plugin-render-element` 的 `El*` 渲染器（Element Plus 组件），发起时由 `vxe-form-view` 按配置渲染与校验；服务端不信任前端，`validateApprovalFormData()` 按控件的 `name` / `required` / `options` 复核必填、数值范围、选项越界与文本长度。设计器体积较大，首次打开模板抽屉时动态加载，不进主包。
- **流程图**：审批流程由流程图统一配置（开始 / 审批 / 抄送 / 结束），模板保存必须提交 `flowGraph`，节点表由服务端按图派生，不再接受直接写入。
- **条件分支**：条件配置在连线上（表单字段 + 运算符 + 比较值，支持等于 / 不等于 / 大小比较 / 属于 / 不属于 / 为空 / 不为空）；同一节点多条出边按优先级匹配，必须保留一条无条件默认边兜底。提交时按冻结的表单值推导唯一执行路径，走不到的分支不进入快照，全部走不到时拒绝发起。字段合法性、数值比较值与多值条件在保存时校验，前后端共用 `shared/utils/approval-condition.ts` 的求值实现。
- **自选审批人**：节点审批人类型可选「发起人自选」，模板上不存固定审批人；发起页根据 `availableTemplate` 返回的 `selfSelectNodes` 渲染每个节点的候选人下拉（候选人接口只暴露 ID / 昵称，申请人无需用户管理权限）。提交时校验选择结果并冻结进快照，节点推进与详情展示复用同一套任务逻辑；未选择、选择停用 / 不存在用户或生效节点缺少选择都直接 400。
- **部门主管审批**：部门管理新增「负责人」配置（`sys_dept.leader_user_id`）；模板节点的审批人类型可选「部门主管」，提交 / 周期发起时按申请人所属部门沿 `parentId` 向上查找最近的负责人并冻结进快照。部门链上没有可用负责人时拒绝发起，周期发起则跳过本次生成。
- **驳回重提**：被驳回的申请在「我的申请」可直接「重新提交」，弹窗按原单的模板 / 标题 / 表单值预填（自选节点带回原审批人），提交时携带 `resubmitFromId` 生成新实例并保留来源；只允许原发起人、原模板、且原单为已驳回状态，原单保持不变。
- **加签**：待办人可在「待我审批」给当前节点追加审批人（`task/:id/addSigner`）；新增待办与当前节点同序号，节点快照的 `multiMode` 转为 `ALL`，所有审批人处理完才推进；加签人收到待办推送 / 邮件，流转日志记录 `ADD_SIGNER`。
- **效率统计**：「审批效率统计」页按提交时间范围汇总审批单状态、通过率与平均办结时长，并给出模板、节点两个维度的处理量与平均处理时长（`POST /api/approval/statistics/summary`）；统计直接读 `sys_approval_*` 业务表，不依赖工作流 journal。
- **周期性审批**：模板可配置周期性发起（cron + 发起人），保存 / 启停 / 删除时同步为 `WorkflowSchedules`（`approval-periodic:<templateId>`，时区 Asia/Shanghai）；到点由 `approval-periodic` 工作流在 `ctx.step()` 里生成一张表单值为空的审批实例，后续流转仍走 `approval-instance`。含「发起人自选」节点、模板停用或条件全部不满足时跳过本次生成。
- **审批委托**：用户可配置委托规则（代理人 + 生效时间段 + 启用开关），生效期内新产生的待办自动改派给代理人（提交 / 节点推进 / 周期发起的任务分配统一走委托解析），任务的 `origin_approver_id` 记录原审批人，详情与待办展示「受 XX 委托」。同一委托人的启用规则不允许时间重叠；委托只影响新任务，已有待办仍通过「转交」处理，规则停用 / 过期或代理人停用时自动回落到原审批人。
- **表单附件**：上传控件接项目现有的私有附件直传（内容哈希秒传 + 预签名 PUT，落 `attachments` 私有目录），表单值存 `{ id, key, name }` 文件记录而不是临时地址，详情页展示文件名。
- **待办推送**：提交 / 审批 / 转交 / 撤回后经 Redis Pub/Sub 广播，`GET /api/approval/stream`（SSE）把变更信号推给相关审批人，顶栏角标与待办列表随即刷新。
- **邮件通知**：待办提醒、结果通知与节点超时提醒走现有邮件队列（`approvalTodo` / `approvalResult` / `approvalReminder` 三个模板），只发有邮箱的可用用户，发送失败只记日志、不阻塞审批。
- **失败重试**：`WorkflowEvents` 把 `failed` / `retried` 同步到 `workflow_status`；管理端可在「我的申请」对失败实例一键 `client.retry()`，从 journal 继续执行；就绪检查新增 `workflow` 指示器，存在失败实例即返回 503。
- **抄送**：模板级抄送人 + 流程图抄送节点，发起或推进到该节点时展开到 `sys_approval_cc`（同一人只写一行）；抄送只知会、不参与流转，抄送人可直接查看详情，打开即标记已读（「抄送我的」页支持按已读状态筛选）。

### 9. 低代码设计

低代码模块基于 `vxe-design` 提供页面级的设计与数据运行态（`sys_lowcode_design` / `sys_lowcode_record`）：

- **独立表单设计**：低代码 → 表单设计维护可复用表单（`sys_lowcode_form`），支持单独编辑表单标识 / 名称 / 启停与表单配置；已被审批模板引用的表单不可删除。审批模板保存时通过下拉选择表单（`form_id`）并复制其最新表单配置，预置审批模板对应的表单由迁移 / 种子数据自动生成。
- **表单设计**：`VxeFormDesign` 拖拽生成表单配置，控件统一通过自定义 renderer 映射到 Element Plus（单行文本 / 多行文本 / 数字 / 金额 / 下拉 / 树形选择 / 单选 / 多选 / 日期 / 开关 / 评分 / 滑块 / 附件上传 / 图片上传 + 布局），同一套 renderer 同时承接设计器预览、`VxeFormView` 渲染、列表查询表单与表格单元格格式化。
- **列表设计**：`VxeListDesign` 根据表单字段同步列与查询条件，支持列显隐 / 宽度、查询项与操作按钮配置；表单字段变更时保留同名字段的宽度、显隐与查询配置，默认内置「编辑 / 删除」操作按钮。
- **数据运行态**：`VxeListView` 渲染列表与查询表单，`VxeFormView` 渲染新增 / 编辑表单，业务数据以 JSON 存入 `sys_lowcode_record`；前后端共用 `validateLowcodeFormData()` 做字段与必填校验，列表查询条件由服务端按表单字段过滤。
- 设计器与运行态组件均按需动态加载，不进主包；未设计表单字段的页面不可保存。

---

## 功能清单

| 模块 | 能力 |
| --- | --- |
| 仪表盘 | 用户 / 角色 / 在线用户 / 今日登录、操作 / 文件数量概览，最近登录记录，统计卡片可跳转对应模块 |
| 登录鉴权 | 图形验证码（参数开关）、RSA 加密登录、失败锁定 / IP 限频、令牌续期、登出、公钥下发、密码复杂度策略 |
| 密码策略 | 最近 N 次密码不可复用、密码有效期与过期强制改密；过期后仅放行改密、身份、刷新与登出接口 |
| 自助注册 | 参数开关；账号 / 昵称 / 邮箱 / 密码注册，RSA 加密传输 + 密码强度校验；邮箱激活后才能登录，支持重发激活邮件；默认分配普通用户角色 |
| 布局与偏好 | 侧边栏 / 顶栏 / 混合三种布局切换、暗色主题、多标签页、面包屑层级导航、菜单搜索（Ctrl / ⌘ + K 唤起居中浮层，输入即过滤、方向键切换、回车打开、Esc 关闭，命中关键字高亮）、全屏、锁屏，偏好持久化到本地 |
| 个人中心 | 独立 `/profile` 页面与资料/密码弹窗，支持查看资料、修改个人资料、修改密码、头像上传 |
| 用户管理 | 分页查询（含部门筛选、按数据权限过滤）、新增、编辑（同时维护角色 / 部门 / 岗位，邮箱唯一）、软删除、重置密码、启用/禁用快捷开关、导出、导入模板、批量导入（含角色 / 部门 / 岗位） |
| 角色管理 | 分页、增改、软删除（被用户引用时拒绝）、导出、导入、分配用户、分配菜单、数据范围配置（全部 / 自定义 / 本部门 / 本部门及以下 / 仅本人） |
| 岗位管理 | 分页、增改、软删除（被用户引用时拒绝）、导出、导入、分配用户 |
| 部门管理 | 树形列表、增改（含负责人配置）、软删除（含下级或被用户 / 角色引用时拒绝）、导入、导出 |
| 菜单管理 | 树形列表、增改、软删除（含下级或被角色引用时拒绝；目录 / 菜单 / 按钮，控制路由与权限） |
| 字典管理 | 字典类型与字典数据两级维护、按类型查询、级联软删除、导出、导入 |
| 参数配置 | 分页、增改、软删除（内置参数不可删）、按键查询、导出、导入 |
| 导入进度 | 各模块导入统一走异步任务：上传即返回任务 ID，SSE 分批推送已处理 / 总数与成功 / 失败数，完成后返回失败明细；任务仅本人可消费且只能消费一次 |
| 在线用户 | 在线会话分页、强制下线 |
| 登录日志 | 登录记录分页（IP、归属地、UA、耗时、状态），删除 / 清空 / 导出，按保留天数自动清理 |
| 操作日志 | 写操作异步落库（模块、业务类型、脱敏参数、IP 归属地、耗时、失败信息），分页筛选、详情、删除 / 清空 / 导出、按保留天数自动清理 |
| 缓存监控 | 键列表分页、按 key 查看详情、删除、清空 |
| 服务监控 | 服务器（主机 / 系统 / CPU / 负载 / 内存）、进程（内存 / 运行时长）、Redis（客户端 / 内存 / 命中率）、MySQL（连接 / 查询 / 缓冲池 / 数据量）实时指标，手动刷新 |
| 定时任务 | 任务分页、增改、启停、手动执行与处理器选项，cron 表达式校验与下次执行时间；BullMQ 调度（数据库为准、重启对齐），执行日志分页与详情 |
| 文件存储 | 小文件单文件直传与分片直传 / 断点续传（预签名地址直写 S3，最大 1 GB）、内容哈希秒传、图片压缩（JPEG / PNG / WebP / AVIF / HEIC）、服务端裁剪、头像裁剪、公开/私有访问、私有文件签名地址；业务分类（头像 / 图片 / 文档 / 附件） |
| 文件管理 | 已上传文件分页（文件名 / 业务类型 / 可见性 / 时间筛选）、文件名单元格右上角以三角形角标显示类型图标（PDF / Word / Excel / PPT / 压缩包 / 图片 / 音视频等，Iconify 按需拉取）、弹窗内在线预览（`@file-viewer/vue3`，PDF / Office / 文本 / 图片 / 音视频，含缩放与搜索）、强制下载、分片直传、删除（记录与存储对象一并清理） |
| 通知公告 | 富文本编辑、分页、新增、编辑、软删除、按标题 / 类型 / 状态 / 时间筛选，详情预览；头部铃铛展示未读数并支持单条 / 全部已读，消息中心按全部 / 未读 / 已读筛选，SSE 实时刷新 |
| 消息中心 | 面向所有用户的收件箱：公告分页、未读角标、点击自动已读、全部已读、详情预览 |
| 审批管理 | 模板（下拉选择低代码建好的表单 + 流程图配置审批 / 抄送节点与条件分支、发起人自选、部门主管、周期性发起与抄送人配置、版本 +1、启停用）、发起（按模板配置动态渲染表单、自选节点选人、可选附件直传）、我的申请 / 待我审批 / 我审批的 / 抄送我的、审批委托（代理人与生效时间段、待办自动改派）、详情（表单内容 + 节点进度 + 流转日志）、撤回、转交、加签、驳回后重新提交（按原单预填）、效率统计（总览 / 模板 / 节点维度）、待办 SSE 推送与顶栏角标、待办 / 结果 / 超时提醒邮件、失败实例一键重试；审批人为指定用户 / 指定角色 / 发起人自选 / 部门主管，多人支持或签与会签，连线支持按表单值条件分支，节点超时提醒 |
| 低代码设计 | 表单设计（可复用表单维护，供审批模板下拉选择）与页面设计（vxe-design 表单设计器：单行文本 / 多行文本 / 数字 / 金额 / 下拉 / 树形选择 / 单选 / 多选 / 日期 / 开关 / 评分 / 滑块 / 附件上传 / 图片上传 + 布局；列表设计器：字段列显隐 / 宽度、查询条件、编辑 / 删除操作按钮）、运行态数据列表与新增 / 编辑 / 删除；前后端共用表单校验，业务数据 JSON 存储 |
| 邮件服务 | 开发环境日志传输、生产 SMTP；`FileTemplateEngine` 文件模板；BullMQ 异步发送与重试；发送日志（收件人 / 模板 / 状态 / 尝试次数 / Message-ID / 失败原因）；管理端测试发送与模板预览 |
| 忘记密码 | 邮箱找回：统一提示防枚举、一次性临时令牌（15 分钟）、重置后踢出全部在线会话、接口限流 |
| 存储运维 | 孤儿文件清理（BullMQ 定时对账，默认 dryRun） |
| 健康检查 | 基于 `@nestjs/terminus` 的存活 `/api/health/live` 与就绪 `/api/health` 探针：就绪检查并行探测 MySQL / Redis / 对象存储 / 工作流（存在失败实例即 down），逐项返回 status 与耗时，任一项 down 时返回 503；免登录、免限流 |
| 系统运维 | 全局接口限流（@nestjs/throttler + Redis 存储，默认每接口 120 次 / 60 秒，登录用户按 ID、未登录按 IP 计数） |

---

## 已知缺口与规划

以下能力尚未实现或实现不完整，每条标注判定依据，便于二次开发时快速定位。定时任务管理、日志自动清理、配置热更新（部分配置）、健康检查与文件在线预览已实现（见功能清单），不再列为缺口。

### 功能缺口

| 缺口 | 现状与依据 |
| --- | --- |
| 短信通道 | 已接入邮件通道（含忘记密码），短信验证码 / 通知尚未接入，验证码仅支持图形一种 |
| 代码生成器 | 新增业务模块需手写 entity → DTO → API → 页面四层，无脚本化生成 |
| 数据备份与恢复 | 无数据库备份 / 恢复脚本或调度任务 |

### 架构与按需能力

- 安全增强：未接入 MFA / TOTP、OAuth2 / SSO；在线用户支持强制下线，但没有登录设备 / IP 白名单管理。
- 多租户（数据隔离）、i18n、WebSocket 实时通信均未涉及；通知公告已通过 SSE 推送变更信号（多实例经 Redis Pub/Sub 广播），客户端收到后重新拉取列表。
- 消息渠道目前只有邮件与站内信（公告 / 收件箱），没有短信、企业微信、钉钉、飞书等第三方通道。
- 审批已实现模板（vxe-design 设计器产出表单配置、服务端按配置兜底校验）、流程图配置（审批 / 抄送节点、连线条件分支）、发起、或签与会签、转交、加签、撤回、抄送、发起人自选审批人、部门主管审批、驳回后重新提交、效率统计、周期性审批、审批委托、待办 SSE 推送与顶栏角标、邮件通知、失败实例 retry 与 `workflow` 健康检查（见「核心机制 8」）；P1 已全部补齐，P2 六项增强、部门主管审批与审批委托均已落地。
- 部署形态只有 `Dockerfile` 与仅含基础设施的 `docker-compose.yml`，没有 Kubernetes / Helm 清单。
- 未接入 Sentry 等第三方错误上报：服务端与前端错误统一写入自建 OpenObserve，暂无外部告警通道。
- 文件能力：小文件单文件直传与分片直传均走预签名地址，应用只负责创建 / 合并 / 中止任务与登记；秒传按同用户内容哈希复用，跨用户不共享对象。AVIF / HEIC 压缩取决于运行时解码支持，失败时保留原文件；图片裁剪同时提供浏览器端（头像）与服务端接口。预览在浏览器内完成：`@file-viewer/vue3` 装配 `preset-office`（PDF / Word / Excel / PPT / OFD）与 `preset-lite`（文本 / Markdown / 代码 / 图片 / 音视频），不做服务端转码，因此不支持格式会直接提示。

### 工程化缺口

| 缺口 | 现状与依据 |
| --- | --- |
| 自动化测试 | 有 `pnpm test`（`node --test` + jiti）与工作流执行器的契约测试（7 例），其余业务模块仍无单测 |
| 提交守卫 | 提交信息遵循 emoji 规范，但没有 husky / lint-staged / commitlint 强制 |

### 建议补齐顺序

1. **业务单测 + 提交守卫**：`lint` / `typecheck` / `build` 与 CI 已就绪，执行器契约测试可作为测试基线模板，接入成本最低、收益最大。
2. **短信通道**：与现有邮件 / 验证码体系对齐，替换成本可控。
3. **代码生成器**：减少后续业务模块的重复四层代码。

---

## 快速开始

### 环境要求

- Node.js **24**（见 `.node-version`）
- pnpm
- Docker（用于本地 MySQL / Redis / rnacos / RustFS / OpenObserve）

### 启动步骤

```bash
# 1. 安装依赖
pnpm install

# 2. 启动基础设施（MySQL 3306 / Redis 6379 / rnacos 8848 / RustFS 9000、9001 / OpenObserve 5080）
docker compose up -d

# 3. 发布开发环境配置到 rnacos（resource/nacos/fullstack-template-dev.yaml）
pnpm nacos:seed

# 4. 生成登录加密与 JWT 密钥（写入 resource/secrets/）
pnpm gen:secrets

# 5. 建表 + 灌入种子数据
pnpm db:init
pnpm db:seed

# 6. 启动开发环境（前端 + API 同端口）
pnpm dev
```

> 应用配置（MySQL / Redis / 邮件 / 存储）全部从 rnacos 读取，`pnpm dev` 前需确保 rnacos 已启动且已执行过 `pnpm nacos:seed`。
>
> 配置中心已支持变更监听：`log-retention`、`storage-cleanup` 修改后即时生效（对应 BullMQ 调度器会自动重新对齐）；数据库、Redis、存储、邮件、限流等配置在模块初始化时消费，变更后需重启。

默认账号：`admin / 123456`（初始密码来自 `db/seeders/sys-config.seeder.ts` 的 `sys.user.initPassword`）。

开发地址：

| 地址 | 说明 |
| --- | --- |
| `http://localhost:3000` | 前端页面 |
| `http://localhost:3000/api/*` | 业务接口 |
| `http://localhost:3000/api/health` | 就绪检查（MySQL / Redis / 对象存储，异常返回 503）；`/api/health/live` 为存活检查 |
| `http://localhost:9001` | RustFS 控制台 |
| `http://localhost:5080` | OpenObserve 控制台（默认 `admin@example.com` / `Complexpass#123`） |

### 常用脚本

| 命令 | 作用 |
| --- | --- |
| `pnpm dev` | 以 `APP_ENV=dev` 启动 Vite + Nest |
| `pnpm nacos:seed` | 把 `resource/nacos/` 的 dev 配置发布到 rnacos（`pnpm nacos:seed prod` 发布生产配置） |
| `pnpm lint` | ESLint 检查全仓 + Stylelint 检查 `web/` 样式 |
| `pnpm lint:fix` | ESLint 与 Stylelint 自动修复 |
| `pnpm typecheck` | 按项目引用执行 TypeScript 类型检查（前端 + 服务端） |
| `pnpm test` | 运行 `server/**/*.spec.ts`（`node --test` + jiti，当前为工作流执行器契约测试，需要本地 MySQL） |
| `pnpm build:web` | 构建前端到 `dist/` |
| `pnpm build:server` | 构建服务端到 `dist-ssr/` |
| `pnpm gen:openapi` | 扫描控制器生成根目录 `swagger.json`（preview 模式建图，不依赖 Nacos / MySQL） |
| `pnpm gen:apis` | 先生成 OpenAPI，再生成前端接口代码到 `web/apis/` |
| `pnpm gen:secrets` | 生成 RSA 密钥对与 JWT keys（已存在则跳过） |
| `pnpm db:init` | 删除数据库后按迁移文件重建全部表（会清数据） |
| `pnpm db:migrate` | 应用全部待执行迁移（目标库不存在时自动创建） |
| `pnpm db:migrate:create` | 按实体变更生成新的迁移文件到 `db/migrations/` |
| `pnpm db:migrate:status` | 查看已执行 / 待执行迁移 |
| `pnpm db:migrate:down` | 回滚最近一批迁移（初始迁移没有 down，不可回滚） |
| `pnpm db:seed` | 写入种子数据 |

> 开发服务默认监听 `3000`（`vite.config.ts` 的 `server.port`），与 `alova.config.ts` 里的地址一致；改过端口时需同步修改该配置。

### 数据库迁移

结构变更以 `db/migrations/` 下的版本化迁移文件为准：`db:init` 与 `db:migrate` 都按迁移执行，不再直接对比实体建表。

```bash
# 1. 修改或新增实体后生成迁移，人工检查生成的 SQL
pnpm db:migrate:create

# 2. 应用到本地库
pnpm db:migrate

# 3. 查看状态 / 回滚最近一批
pnpm db:migrate:status
pnpm db:migrate:down
```

- 迁移文件与 schema 快照 `db/migrations/.snapshot-fullstack_template.json` 需一并提交，`db:migrate:create` 依据快照计算增量。
- 执行目标默认 `127.0.0.1:3306/fullstack_template`，可用 `DB_HOST` / `DB_PORT` / `DB_USER` / `DB_PASSWORD` / `DB_NAME` 覆盖；部署时对生产库执行 `pnpm db:migrate` 即可。
- 初始迁移只有 `up`（生成器不为初始建表提供 `down`），所以 `db:migrate:down` 无法回滚到空库；需要重置时用 `pnpm db:init`。
- 引入迁移前就存在的旧库没有迁移记录，直接执行会因表已存在而失败：本地用 `pnpm db:init` 重建，线上需先按初始迁移手工建表或补齐 `mikro_orm_migrations` 记录。
- 审批的工作流表（`nest_workflows_*`）不在上述迁移里：store 在非生产环境启动时自动检查 / 建表（`migrate: APP_ENV !== prod`），生产需部署前单独执行 `npx @nestjs/workflows migrate`，避免多实例同时建表。

---

## 构建与部署

```bash
pnpm build:web      # → dist/
pnpm build:server   # → dist-ssr/
```

`dist-ssr/` 内容：

```
dist-ssr/
├── index.mjs        # Vite 打包后的服务入口（依赖已内联）
├── node_modules/    # 仅原生模块 @napi-rs/canvas 及其平台二进制
├── secrets/         # 由 resource/secrets/ 复制而来
├── mail/            # 邮件模板
├── .env.deploy      # 部署环境变量
└── package.json     # start: node --env-file .env.deploy index.mjs
```

启动方式：

```bash
cd dist-ssr && node --env-file .env.deploy index.mjs
```

部署要点：

1. `dist/` 是纯静态资源，交给 Nginx / CDN 托管；`dist-ssr/` 只提供 `/api`，需由网关把 `/api` 转发到 Node 服务（同域部署最省事，前端 Alova `baseURL` 为空）。
2. **密钥必须随产物分发**：`resource/secrets/` 会在构建时整体复制到 `dist-ssr/secrets/`，不要提交到公开仓库，也不要让多实例各自生成。
3. 生产配置来自 Nacos（dataId 默认 `fullstack-template-prod.yaml`）：数据库 / Redis / 邮件 / 存储（含敏感项）全部由配置中心托管；`.env.deploy` 只保留 `APP_ENV`、`PORT`、`NACOS_*` 等引导变量。
4. 换存储只需改 Nacos 的 `storage.s3` 段（endpoint / bucket / 凭证 / publicUrl）并重启，代码无需改动。

### 容器镜像

`Dockerfile` 提供两个运行目标，`docker-compose.yml` 中的应用服务挂在 `app` profile 下，不影响默认只起基础设施的用法：

| 目标 | 内容 | 说明 |
| --- | --- | --- |
| `server` | `dist-ssr/` 产物 + Node 24 | 提供 `/api`；密钥运行时挂载到 `/app/secrets`，不打进镜像 |
| `web` | `dist/` 产物 + Nginx | 托管静态资源，SPA 回退，并把 `/api` 反代到 `server`（SSE 已关闭缓冲） |

```bash
# 1. 生成密钥（构建时跳过，运行时挂载进容器）
pnpm gen:secrets

# 2. 启动基础设施并初始化数据库与配置中心
docker compose up -d mysql redis rnacos rustfs openobserve
pnpm nacos:seed
pnpm db:migrate
pnpm db:seed

# 3. 构建并启动应用：前端 http://localhost:8080，接口 http://localhost:3000
docker compose --profile app up -d --build
```

- 首次使用前需在 RustFS 控制台（`http://localhost:9001`）创建 `fullstack-template` 桶，并为直传配置 CORS。
- 配置中心 rnacos 控制台在 `http://localhost:8848`（默认账号 `nacos / nacos`），`pnpm nacos:seed` 会把 `resource/nacos/` 下的 YAML 发布上去；开发环境的 storage.s3 凭据与本地 RustFS 容器一致。
- 预签名上传地址由 Nacos 的 `storage.s3.endpoint` 生成，浏览器与容器都必须能访问；本地默认 `http://host.docker.internal:9000` 仅容器可达，需要直传时请把 endpoint / publicUrl 都改成宿主机局域网地址（如 `http://192.168.1.10:9000`）。
- 数据库 / Redis / SMTP / 存储由 Nacos 中的 `mikro-orm`、`redis`、`mail`、`storage` 段配置；生产 SMTP 缺失时服务直接启动失败。
- `docker-compose.override.yml` 固定使用本机已有镜像且 `pull_policy: never`，在新机器上首次启动前请先删除该文件。

### 环境变量

| 变量 | 说明 |
| --- | --- |
| `APP_ENV` | `dev` / `prod`，决定 Nacos dataId 后缀 |
| `PORT` | 服务监听端口（默认 3000） |
| `NACOS_URL` | 配置中心地址，默认 `http://127.0.0.1:8848` |
| `NACOS_DATA_ID` | 配置 ID，默认 `fullstack-template-{dev,prod}.yaml` |
| `NACOS_GROUP` / `NACOS_NAMESPACE` | 分组（默认 `DEFAULT_GROUP`）与命名空间（默认 public） |
| `NACOS_USERNAME` / `NACOS_PASSWORD` | 配置中心账号；开发默认 `nacos / nacos`，生产必须显式注入 |
| `AUTH_RSA_PUBLIC_KEY` / `AUTH_RSA_PRIVATE_KEY` | 可选，PEM **文件路径**；不配则读 `resource/secrets/`（prod 为 `secrets/`） |
| `RUSTFS_CORS_ALLOWED_ORIGINS` | 本地 RustFS 允许直传的前端来源（逗号分隔）；生产需在对象存储侧配置等价 CORS |
| `TELEMETRY_ENABLED` | 是否上报遥测，默认 `true`；设为 `false` 时不创建 tracer / meter 与日志流 |
| `OPENOBSERVE_ENDPOINT` / `OPENOBSERVE_ORG` / `OPENOBSERVE_USER` / `OPENOBSERVE_PASSWORD` | OpenObserve 地址、组织与 Basic Auth 凭证，默认本机 `5080` / `default` / `admin@example.com`；容器内地址改为 `http://openobserve:5080` |
| `OTEL_SERVICE_NAME` / `OTEL_TRACES_SAMPLE_RATIO` | 服务名与根 span 采样比例（0~1，默认 `1`） |
| `VITE_APP_TITLE` | 前端页面标题（`.env`，构建期注入） |
| `VITE_TELEMETRY_ENABLED` | 前端是否上报遥测（`.env`，构建期注入），默认 `true`；数据经 `/api/telemetry` 同源代理写入 OpenObserve |
| `VITE_TELEMETRY_SAMPLE_RATIO` | 前端 trace 根采样比例 0~1，默认 `1` |

---

## 开发约定

### 新增一个接口

1. 在 `shared/dtos/for-api/` 定义请求/响应 DTO（`class-validator` 装饰器 + `@ApiProperty`），导出对应类型。
2. 在 `server/apis/<模块>/` 写 Controller / Service / Module，Controller 用 `@Body()` / `@Param()` 接入 DTO，用 `@XltCheckPermission(PermissionEnum.X)` 声明权限。
3. 在 `shared/enums/permission.ts` 增加权限点，并同步到菜单种子数据（按钮类型菜单）；已上线环境另需一条按 `menu_key` 判重的数据迁移。
4. 需要导入导出时，在业务模块目录建 `<模块>.excel.ts`（如 `server/apis/system/user/user.excel.ts`），用 `@ExcelFile` / `@ExcelColumn` 定义导入/导出类，由 Controller 直接相对引用；这类表格定义不进 `shared/dtos`，避免 API 契约混入表格实现。
5. 模块注册到 `server/apis/apis.module.ts` 的 `imports` 与 `RouterModule` 路由树（`/api` 前缀在此统一挂载）。
6. 启动服务后执行 `pnpm gen:apis`，前端即可获得 `Apis.Xxx.yyy()` 的类型提示。

### 新增一个页面

1. 在 `web/views/biz/<模块>/index.vue` 建页面（`import.meta.glob` 按 `views/biz/<component>/index.vue` 约定自动加载）。
2. 按现有模式拆分 `hooks/`：`useCreate`、`useUpdate`、`useRemove`、`useExport`、`useImport`，页面只负责列定义与编排。
3. 在「菜单管理」新增菜单记录，`component` 填相对 `views/biz/` 的路径，`menuKey` 决定权限标识；按钮权限用 `v-permission` 控制显隐。
4. 路由无需手写：登录后 `useUserStore.getInfo()` 拉取菜单树，`web/utils/menu.ts` 转成路由并 `addRoute`。

### 其他约定

- 数据库主键统一 UUID v7（`BaseEntity.id`），审计字段 `createBy/createdAt/updateBy/updatedAt` 由实体钩子与 `ContextService` 填充。
- 单次 `flush()` 由 MikroORM 隐式事务保证原子性；跨多次写入或混用 `nativeDelete` 的场景使用 `@nestjs-cls/transactional`：注入 `TransactionHost<TransactionalAdapterMikroOrm>`，用 `txHost.withTransaction()` 开启事务、在回调内通过 `txHost.tx` 取事务内 EntityManager。适配器位于 `server/customs/transactional-adapter-mikro-orm.ts`，在 `config/options/cls.option.ts` 注册。
- 业务唯一键（账号、邮箱、角色/岗位/部门/配置/菜单标识、字典类型、同类型下的字典值）同时依赖预检与数据库唯一索引：预检负责给出友好提示，并发写入由唯一索引兜底，`DefaultFilter` 会把唯一冲突转换成 400 业务错误。新增唯一键时需在实体声明 `unique()` / `uniques` 并生成迁移。
- 软删除统一使用 `isDelete` 枚举字段（用户 / 角色 / 岗位 / 部门 / 菜单 / 字典 / 参数），查询需显式带上条件；删除前会校验引用关系（用户、角色、下级节点）。
- 外链菜单：菜单类型选「菜单」、是否外链选「是」，「跳转地址」填完整 `http(s)://` 地址（组件路径留空），点击侧边栏菜单时在新标签页打开；直接访问对应路由时回落为 iframe 渲染。缺少有效地址时控制台告警。
- 存储业务分类维护在 `shared/enums/storage.ts`，新增分类后需修改实体并执行 `pnpm db:migrate:create` 生成迁移，再 `pnpm db:migrate` 更新 `sys_storage_file.biz` 的 enum 列。
- 枚举统一用 `enum-plus` 定义，同时导出 `XxxEnum`、`XxxEnumValues`、`XxxEnumMap`。
- 工作流（`@nestjs/workflows`）里的 `run()` 会被重放：禁止读时钟 / 随机数，副作用放进 `ctx.step()`，一次 run 内步骤与等待名唯一；需要与业务表同事务时给 `start()` / `signal()` 传 `transaction`。
- 应用配置统一从 Nacos 读取（`nestjs-modules/nacos`）：启动阶段一次性拉取 YAML 并校验必填项，不订阅变更；连接级配置（MySQL / Redis / S3）变更后需重启生效。只有 `NACOS_*` 与密钥路径等引导信息来自环境变量。
- 生成文件（`web/apis/createApis.ts`、`apiDefinitions.ts`、`globals.d.ts`）不要手改，改 schema 后重新生成。
- `web/**` 禁止 import `~db`、`~server`、`~nestjs-modules` 及服务端运行时库（`@mikro-orm/*`、`@nestjs/*`、`bullmq` 等）：dev 下 vite 配置会注入这些别名，代码能解析，但 `build:web` 只有 `~web` / `~shared`，打包必失败。该边界由 ESLint 的 `ts/no-restricted-imports` 强制。
- 提交前跑 `pnpm lint` 与 `pnpm typecheck`。
