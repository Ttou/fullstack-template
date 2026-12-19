# TODO

来源：审批与低代码模块评审（见 [REVIEW.md](./REVIEW.md)），仅列出未完成项，按优先级排列。

## P0 — 正确性与安全

### AP-04 附件记录未校验归属，归档清理可能误删跨用户 / 跨模块文件
- **位置**：`shared/utils/approval-form.ts:87-135`、`server/apis/approval/instance/instance.service.ts:154-161`、`server/apis/approval/archive/approval-archive.service.ts:199-250`
- **问题**：附件归一化只保留客户端提交的 `{ id, key, name }`，未校验 `sys_storage_file` 是否存在、是否属于当前用户；归档清理会从 `formData` 递归收集文件 `id`，只要没有其他审批实例引用就直接删除 S3 对象和文件记录，可能删除他人或其它模块使用的文件。清理也只检查 `sys_approval_instance.form_data`，未检查低代码 `sys_lowcode_record.data` 等同存储引用。
- **建议**：提交时按 id 查询文件表并校验归属 / 业务类型 / 可见性，用数据库记录重建 `{ id, key, name }`；归档删除前统一查询所有可能引用该文件的业务数据（至少审批实例 + 低代码数据），或建立独立的文件引用表由业务写入时登记。
- **预期收益**：防止跨用户越权引用和归档误删共享文件，文件生命周期可追踪。

### LC-03 低代码附件 / 图片值信任客户端，未校验文件记录归属
- **位置**：`shared/utils/lowcode-form.ts:470-508`、`server/apis/lowcode/record/record.service.ts:157-180`、`web/views/biz/lowcode/form-widgets/LowcodeUploadField.ts`
- **问题**：上传控件只校验数组元素是带 `id` 的对象，服务端直接持久化客户端提交的 `{ id, key, name }`。用户可以伪造文件 id / 存储 key / 文件名，甚至引用他人私有文件。
- **建议**：服务端按 `id` 查询 `sys_storage_file`，校验文件存在、归属当前用户（或允许的可见性 / 业务类型），再用数据库记录重建 `{ id, key, name }` 后落库；不合法 id 直接报错。
- **预期收益**：防止越权引用、伪造文件路径和脏数据。

### LC-04 缺少页面级访问控制与启停校验
- **位置**：`server/apis/lowcode/record/record.service.ts:144-155`、`:182-260`、`web/views/biz/lowcode/design/index.vue`
- **问题**：低代码数据权限只有全局 `LOWCODE_RECORD_*` 权限点，任意有权限的用户可读写所有页面和记录；`findDesign` 只检查未删除，未检查 `isAvailable`，停用页面仍可新增 / 修改数据；数据列表页也没有按设计或创建人数据范围过滤。
- **建议**：引入页面级权限或设计归属（创建人 / 部门 / 角色）与数据范围；数据接口至少校验 `isAvailable`（或明确提供管理员数据入口），并限制普通用户只能操作已授权设计的记录。
- **预期收益**：多用户、多业务场景下不越权，启停开关真正生效。

## P1 — 可靠性与可维护性

### AP-05 撤回业务提交与工作流取消不一致，失败无补偿
- **位置**：`server/apis/approval/instance/instance.service.ts:430-530`（`client.cancel()` 在 `:523`）
- **问题**：业务事务先把实例置为 `CANCELED`，提交后再调用 `client.cancel()`。失败时只记 warn 并返回成功，`workflow_status` 保持 `running`，工作流实例继续存在并可能继续挂起 / 定时提醒；目前只有 `retryWorkflow` 针对 `failed` 实例，没有取消重试或对账任务。
- **建议**：记录待补偿的取消操作（如 `workflow_cancel_pending` 或独立任务队列），失败时异步重试；在健康检查 / 运维接口暴露未取消的已撤回实例；或利用工作流派生取消信号而非业务提交后尽力调用。
- **预期收益**：撤回后业务状态与工作流状态最终一致，避免孤儿工作流和重复提醒。

### AP-07 审批模板选择表单依赖低代码表单查询权限，自定义角色易 403
- **位置**：`web/views/biz/approval/components/ApprovalTemplateDrawer.vue:102-113`、`server/apis/lowcode/form/form.controller.ts:43-48`
- **问题**：审批模板抽屉下拉直接调用 `LowcodeForm.findList`，接口要求 `LOWCODE_FORM_FIND_PAGE`；但审批模板维护只要求 `APPROVAL_TEMPLATE_UPDATE`。自定义角色只授审批模板权限时，表单加载失败被静默变成空列表，无法配置模板。
- **建议**：给审批模板提供专用表单候选接口（校验 `APPROVAL_TEMPLATE_UPDATE` 或 `APPROVAL_TEMPLATE_FIND_PAGE`，只返回 id / name / key / version / formSchema 必要字段），或把这组权限纳入审批模板角色模板；前端加载失败给出明确提示。
- **预期收益**：权限边界清晰，自定义角色下审批模板可正常维护。

### AP-09 手动催办无冷却与审批时间线记录，存在邮件骚扰风险
- **位置**：`server/apis/approval/instance/instance.service.ts:541-573`、`server/apis/approval/approval.notifier.ts:149-168`
- **问题**：发起人或管理员可任意频率调用 `remind`，每次都直接给当前节点所有审批人发提醒邮件，没有按实例 / 节点冷却或次数限制，也没有写入 `sys_approval_log`；周期提醒与手动提醒不共享计数，可能重复打扰审批人。
- **建议**：增加手动催办冷却（如同一实例 10 分钟一次）与每日上限；审批流转日志增加 `REMIND` 动作，提醒邮件带上 `instanceId` 深链（当前 `remindPending` 链接缺少 `instanceId`）。
- **预期收益**：避免误点或恶意刷邮件，催办行为可在详情时间线追溯。

### AP-10 周期性审批调度同步失败仅记日志，可能残留失效调度
- **位置**：`server/apis/approval/periodic/periodic.service.ts:79-112`、`server/apis/approval/template/template.service.ts`
- **问题**：模板保存 / 启停 / 删除后调用 `syncSchedule` / `removeSchedule`，内部捕获所有异常只记 warn，不回滚也不重试。调度器失败时模板已启用但周期任务不执行；删除模板后残留调度会持续触发 `submitOccurrence`，每次走 `skipOccurrence` 发管理员邮件。
- **建议**：把调度同步纳入可重试的 outbox / 持久化任务，或启动时对全部模板做一次全量对账；删除 / 停用模板时将残留调度在后续重试并停止重复告警。
- **预期收益**：周期模板状态与调度器最终一致，避免静默不执行或持续误报。

### AP-11 审批业务逻辑缺少自动化测试
- **位置**：`package.json:9`、`server/apis/approval/**`、`shared/utils/approval-*.ts`
- **现状**：已补 `approval-form-data.spec.ts`（表单清洗 / 归一化），审批状态机与其它纯函数仍无测试。
- **问题**：审批状态机（或签 / 会签 / 驳回 / 加签 / 转交 / 改派 / 跳过）、流程图校验、条件求值、委托改派、周期发起、归档清理均依赖手工 / SQL 脚本验证。
- **建议**：补纯函数单测（`evaluateApprovalNodeCondition`、`validateApprovalFlowGraph`、`collectApprovalPath`、`resolveAssignees`）和接口级集成测试（发起 → 审批 → 驳回 / 会签 / 加签 / 撤回）；CI 增加迁移后枚举与实体一致性检查。
- **预期收益**：改动审批状态机或迁移时可快速回归，减少线上状态不一致。

### LC-05 缺少低代码模块自动化测试
- **位置**：`package.json:9`、`server/apis/lowcode/**`、`shared/utils/lowcode-form.ts`
- **现状**：已补 `lowcode-form.spec.ts`（保留字段 / 旧控件名归一化 / 统一校验 / 上传值归一化）。
- **问题**：schema 校验、列表字段同步、数据过滤、审批表单联动等大量分支仍无测试。
- **建议**：继续补 `node:test` 单测覆盖 `syncLowcodeListSchemaWithForm`、`design.validator` 的列表 / 工具栏配置校验；加接口级测试覆盖设计 / 表单 / 数据的创建校验、软删除引用保护、审批模板 `formId` 解析。
- **预期收益**：新增控件 / 改字段规则时可回归验证，减少线上行为漂移。

## P2 — 体验、架构与细节

### AP-12 详情 GET 带写副作用，参与人范围偏窄
- **位置**：`server/apis/approval/instance/instance-query.service.ts:288-332`
- **问题**：`GET /instance/:id` 读取详情时顺手把抄送记录标记已读并发布 SSE，GET 不再幂等只读（预取、重试、缓存都会改变已读状态）；参与人判断只认当前 `task.approverId` / 抄送 / 发起人，转交或委托前的原审批人（`transferFromId`、`originApproverId`）无法查看自己曾参与的单据详情。
- **建议**：将抄送已读拆成显式 `POST /instance/:id/read` 或带参数的写接口；参与人判断按需纳入历史审批人，并返回角色标识而不是一律全量详情。
- **预期收益**：接口语义清晰、可缓存 / 可重试；历史参与人可追溯审计。

### AP-13 发起页一次下发全部模板完整表单配置
- **位置**：`server/apis/approval/instance/instance-query.service.ts:40-77`、`server/apis/approval/template/template.service.ts`
- **问题**：`availableTemplate` 为每个启用模板返回完整实体（含 `formSchema`、`flowGraph`、`ccUserIds` 等）及节点查询，随模板与表单体积增长响应持续膨胀；打开弹窗即加载全部数据。
- **建议**：发起页列表只返回模板摘要与 `selfSelectNodes`，选中模板时再调用详情接口取表单配置；表单配置做轻量缓存。
- **预期收益**：弹窗首屏更快、响应体更小，降低不必要的数据暴露。

### AP-14 自选审批节点未按条件分支过滤，提交时可能强制选择未生效节点
- **位置**：`server/apis/approval/instance/instance-query.service.ts:68-73`、`web/views/biz/approval/components/ApprovalSubmitDialog.vue`、`server/apis/approval/instance/instance.service.ts`
- **问题**：`availableTemplate` 返回模板中所有 `SELF_SELECT` 节点，未按当前表单值计算路径；前端提交前要求为所有自选节点选审批人，服务端只在生效快照节点上校验并忽略未走分支的选择。
- **建议**：提交页根据当前表单值用共享条件求值预判路径并只展示 / 校验生效的自选节点，或在服务端校验阶段明确提示未使用的选择。
- **预期收益**：条件分支体验一致，避免无效必填和用户困惑。

### AP-15 查询筛选和时间范围存在边界遗漏
- **位置**：`server/apis/approval/instance/instance-query.service.ts:572-594`
- **问题**：`titleAndTimeFilter` 只在 `beginTime` 存在时才构造 `createdAt` 条件，只传 `endTime` 会被静默忽略；时间边界默认依赖 dayjs 本地格式化，跨时区部署易产生一天偏移。
- **建议**：`beginTime` / `endTime` 任一存在都应生效；统一筛选 DTO 与时间字段语义；后端显式按配置时区或 UTC 处理并补边界测试。
- **预期收益**：筛选行为可预测，跨环境部署时统计 / 列表不偏移。

### AP-16 流程图校验与条件编辑器细节不一致
- **位置**：`shared/utils/approval-flow.ts:47`、`shared/types/approval-flow.ts:60`、`web/views/biz/approval/components/template/flow/FlowConditionEditor.vue:40-95`
- **问题**：`APPROVAL_FLOW_GRAPH_VERSION` 定义了版本但校验未检查 `graph.version`；条件字段候选项只从 `widget.options?.options` 扁平生成，树形选择（嵌套 `children`）的选项丢失；条件编辑器未按字段类型限制运算符，用户可对开关 / 文本配置数值比较，只能在保存时报错。
- **建议**：保存前校验 `graph.version === APPROVAL_FLOW_GRAPH_VERSION`；条件字段候选项复用共享的树形选项拍平 / 类型信息；按控件类型收窄运算符与比较值控件。
- **预期收益**：设计期即可发现非法配置，树形字段也能正确参与条件分支。

### AP-17 归档清理的文件引用范围只覆盖审批实例
- **位置**：`server/apis/approval/archive/approval-archive.service.ts:199-215`
- **问题**：清理附件前只查询 `sys_approval_instance` 是否仍引用文件 id；低代码记录 `sys_lowcode_record.data` 或其他业务模块可能保存同一文件记录，归档会误删仍被引用的底层存储对象与文件记录。
- **建议**：与 AP-04 一并处理：建立统一文件引用查询或在业务写入时维护引用关系，删除前同时检查审批实例、低代码记录等 JSON 数据。
- **预期收益**：跨模块共享文件不会被审批归档误清理。

### AP-18 前端列表批量 / 单条操作缺少防重复与局部 loading
- **位置**：`web/views/biz/approval/instance/index.vue:283-325`、`web/views/biz/approval/todo/index.vue:316-370`
- **问题**：列表页的撤回 / 重试 / 催办与批量同意没有统一的 loading 锁，`batchApprove` 执行期间按钮仍可重复点击；异常反馈依赖全局拦截器。
- **建议**：给列表操作增加请求级 loading / 禁用状态与 try/finally；批量接口执行时禁用按钮并保留失败明细查看。
- **预期收益**：慢网或重复点击下不会产生并发请求与误导性状态。

### LC-12 软删除与唯一索引冲突，删除审计不完整
- **位置**：`db/entities/sys-lowcode-design.entity.ts:15`、`db/entities/sys-lowcode-form.entity.ts:16`、`db/migrations/Migration20261218104213.ts:27`、`db/migrations/Migration20261218110538.ts:37`、`server/apis/lowcode/design/design.service.ts:178-198`
- **问题**：`designKey` / `formKey` 是整表唯一索引，但创建 / 修改查重不区分 `isDelete`，软删除后无法重新使用同一标识；删除设计时 `nativeUpdate` 批量标记记录 `isDelete`，未维护 `updateBy` / `updatedAt` 审计字段。
- **建议**：唯一索引改为与项目其它模块一致的 `(key, is_delete)` 组合唯一（或提供恢复功能），查重时区分未删除；批量软删记录时同步写入审计字段。
- **预期收益**：标识可复用、删除行为符合项目审计规范。
