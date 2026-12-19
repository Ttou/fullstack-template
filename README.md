# Fullstack Template

一套开箱即用的后台管理系统模板：**Vue 3 + NestJS + Vite** 同仓开发，前后端共享类型与校验规则，构建产物为独立的前端静态资源 + 内联依赖的服务端入口。

## 核心功能

### 登录与安全
- 图形验证码（参数开关）、RSA 加密传输密码、失败锁定与 IP 限频
- 令牌续期、多标签页登录态同步、密码复杂度 / 历史复用 / 有效期策略
- 自助注册 + 邮箱激活、忘记密码（邮箱找回，重置后踢出全部会话）

### 系统管理（RBAC）
- 用户、角色、岗位、部门（树形 + 负责人）、菜单、字典、参数配置
- 按钮级权限：菜单树驱动动态路由，前后端共享权限枚举
- 角色数据范围（全部 / 自定义 / 本部门 / 本部门及以下 / 仅本人）

### 布局与体验
- 侧边栏 / 顶栏 / 混合三种布局、暗色主题、多标签页、菜单搜索、全屏、锁屏
- 仪表盘、个人中心、消息中心、通知公告（富文本 + 未读角标 + SSE 刷新）

### 运维监控
- 在线用户、登录日志、操作日志、缓存监控、服务监控（主机 / 进程 / Redis / MySQL）
- 定时任务与调度日志、邮件日志、健康检查探针（MySQL / Redis / 存储 / 工作流）
- 日志经 pino + OpenTelemetry 统一写入 OpenObserve

### 文件与导入导出
- 预签名直传（单文件 / 分片断点续传，最大 1 GB）、内容哈希秒传、图片压缩与裁剪
- 公开 / 私有文件访问控制、在线预览（PDF / Office / 文本 / 图片 / 音视频）、文件管理
- Excel 导入导出：异步导入任务 + SSE 推送进度 + 失败行下载重试

### 审批工作流
- 模板配置：可视化表单（下拉选择低代码表单）+ 流程图（审批 / 抄送节点、连线条件分支）
- 审批人类型：指定用户 / 角色 / 发起人自选 / 部门主管；支持或签、会签、转交、加签
- 发起、撤回、驳回后重新提交、审批委托、周期性审批、抄送、效率统计
- 待办 SSE 推送与顶栏角标、邮件通知、失败实例一键重试

### 低代码设计
- 独立表单设计：可复用表单维护，供审批模板引用
- 页面设计：vxe-design 表单设计器 + 列表设计器（列显隐 / 宽度、查询条件、操作按钮）
- 运行态：基于表单配置的列表查询与新增 / 编辑 / 删除，业务数据 JSON 存储，前后端共用校验

## 技术栈

- **前端**：Vue 3、Vue Router、Pinia、Element Plus、vxe-table / vxe-form / vxe-design、Alova、Vite
- **服务端**：NestJS、MikroORM、MySQL 8.4、Redis、BullMQ、`@nestjs/workflows`、S3 兼容存储、Nacos
- **工程化**：pnpm、TypeScript、ESLint、Stylelint、Docker Compose、GitHub Actions

## 快速开始

```bash
pnpm install
docker compose up -d      # MySQL / Redis / rnacos / RustFS / OpenObserve
pnpm nacos:seed           # 发布开发环境配置
pnpm gen:secrets          # 生成 RSA 与 JWT 密钥
pnpm db:init && pnpm db:seed
pnpm dev                  # http://localhost:3000
```

默认账号：`admin / 123456`。部署与开发约定详见项目内文档与源码。
