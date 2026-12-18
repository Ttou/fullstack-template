# 审批模块梳理与改进点

## 模块梳理

- **编排层**：`ApprovalInstanceWorkflow` 负责等待审批决策 / 超时提醒与推进循环；`ApprovalPeriodicWorkflow` 负责周期模板到点生成实例；`ApprovalInstanceService.applyDecision` 完成或签 / 会签、驳回、跳过、抄送展开与工作流状态回写。
- **发起与任务**：`ApprovalInstanceService.submit` 冻结模板 / 表单 / 流程图快照并启动工作流；`ApprovalTaskService` 处理同意、驳回、转交、管理员改派、加签、批量同意，所有动作先写任务并发工作流信号。
- **模板**：`ApprovalTemplateService` 选择低代码表单（`formId`）并复制 `formSchema`，校验流程图后派生节点表，维护周期 cron 调度；`ApprovalFlowCanvas` 提供可视化流程设计。
- **查询与展示**：`ApprovalInstanceQueryService` 提供我的申请 / 全部审批 / 待办 / 已办 / 抄送 / 详情；`ApprovalStatisticsService` SQL 聚合效率统计；前端按「申请 / 待办 / 已办 / 抄送 / 模板 / 统计 / 委托」分页面展示。
- **通知与运维**：`ApprovalNotifier` 邮件通知、`ApprovalStreamService` Redis Pub/Sub + SSE 待办推送、`ApprovalArchiveService` 定期归档清理、`ApprovalDelegationService` 生效期内自动改派、`ApprovalWorkflowStatusListener` 同步失败状态。
- **数据模型**：`sys_approval_template(_node)`、`sys_approval_instance`、`sys_approval_task`、`sys_approval_log`、`sys_approval_cc`、`sys_approval_delegation`；实例保存完整模板快照。

## 改进点（按优先级）

### P0 — 正确性与安全

#### AP-01 `sys_approval_log.action` 枚举缺少 `SKIP_NODE`
- **位置**：`db/migrations/Migration20261212053129.ts:13`、`db/migrations/Migration20261212110000.ts:20-23`、`db/entities/sys-approval-log.entity.ts:38-41`、`shared/enums/approval.ts:88-97`、`server/apis/approval/instance/instance.service.ts:807-822`
- **问题**：早期迁移把 `SKIP_NODE` 加进了日志动作枚举，但后续加签迁移又重新 `modify action enum(...)` 时没有包含 `SKIP_NODE`，导致实际数据库枚举缺少该值。运行态在节点无人可审自动跳过时会写入 `action: 'SKIP_NODE'`，严格模式下插入日志失败，`apply-decision` 步骤报错，实例进入 failed。
- **建议**：新增迁移把 `action` 恢复为包含 `SKIP_NODE` 的完整枚举；补充一条迁移一致性校验（或启动自检）断言实体枚举值集合是数据库枚举的子集。
- **预期收益**：自动跳过节点可正常推进，避免合法流程因日志枚举缺失而失败。

#### AP-02 `sys_approval_task.is_added_signer` 枚举值与实体约定不一致
- **位置**：`db/migrations/Migration20261212180000.ts:32`、`db/entities/sys-approval-task.entity.ts:69-74`、`server/apis/approval/task/task.service.ts:525-534`、`web/views/biz/approval/components/ApprovalDetailDrawer.vue:244`
- **问题**：迁移建列使用的是 `enum('YES','NO') default 'NO'`，而实体使用 `YesOrNoEnumValues`（`'0'/'1'`）、接口类型为 `'0'|'1'`、前端用 `=== '1'` 判断加签标记、加签代码写入 `YesOrNoEnum.YES`。真实库中要么写入报错，要么落成 `YES` 后前端永远识别不到「加签」标签。
- **建议**：新增迁移把列改为 `enum('0','1') not null default '0'`，并把已有 `YES → '1'`、`NO → '0'`；同步更新快照；补加签 + 详情标签的回归用例。
- **预期收益**：加签任务可正常落库，详情能正确展示加签标记。

#### AP-03 发起审批直接持久化客户端 `formData`，未做字段白名单清洗
- **位置**：`server/apis/approval/instance/instance.service.ts:154`、`server/apis/approval/instance/instance.service.ts:245-250`、`server/apis/approval/instance/instance-form.validator.ts:49-100`
- **问题**：服务端只校验表单字段，但 `submitInstance` 直接把原始 `dto.formData` 存入 `sys_approval_instance.form_data`；客户端可以提交表单配置之外的任意键、超大嵌套对象或任意附件结构。虽然体积限制为 200KB，但脏数据会进入列表、详情、归档扫描与统计排查。
- **建议**：按模板 `formSchema` 生成白名单并用类似 `pickLowcodeFormData` 的方式统一清洗/归一化字段（只保留控件 `field`，附件只保留规范化记录）；校验失败或未知字段直接拒绝或丢弃。
- **预期收益**：数据库中的表单值结构稳定，减少脏数据、归档误判和前端渲染异常。

#### AP-04 附件记录未校验归属，归档清理可能误删跨用户 / 跨模块文件
- **位置**：`server/apis/approval/instance/instance-form.validator.ts:82-100`、`server/apis/approval/instance/instance.service.ts:249`、`server/apis/approval/archive/approval-archive.service.ts:198-231`、`server/apis/approval/archive/approval-archive.service.ts:261-285`
- **问题**：附件控件只检查元素带 `id` 字符串，未校验 `sys_storage_file` 是否存在、是否属于当前用户；而归档清理会从 `formData` 递归收集文件 `id`，只要没有其他审批实例引用，就直接删除 S3 对象和 `sys_storage_file` 记录。恶意或误提交的文件 id 可能在归档时删除他人或其它模块使用的文件；此外清理只检查了 `sys_approval_instance.form_data`，未检查低代码 `sys_lowcode_record.data` 等同存储引用。
- **建议**：提交时按 id 查询文件表并校验归属 / 业务类型 / 可见性，用数据库记录重建 `{ id, key, name }`；归档删除前统一查询所有可能引用该文件的业务数据（至少审批实例 + 低代码数据），或建立独立的文件引用表由业务写入时登记。
- **预期收益**：防止跨用户越权引用和归档误删共享文件，文件生命周期可追踪。

### P1 — 可靠性、安全边界与可维护性

#### AP-05 撤回业务提交与工作流取消不一致，失败无补偿
- **位置**：`server/apis/approval/instance/instance.service.ts:424-531`（尤其 `516-529`）
- **问题**：业务事务先把实例置为 `CANCELED`，提交后再调用 `client.cancel()`。该调用失败时只记 warn 并返回成功，`workflow_status` 保持 `running`，工作流实例继续存在并可能继续挂起 / 定时提醒；目前只有 `retryWorkflow` 针对 `failed` 实例，没有取消重试或对账任务。
- **建议**：记录待补偿的取消操作（例如实例字段 `workflow_cancel_pending` 或独立任务队列），失败时异步重试；在健康检查/运维接口暴露未取消的已撤回实例；或利用工作流派生取消信号而非业务提交后尽力调用。
- **预期收益**：撤回后业务状态与工作流状态最终一致，避免孤儿工作流和重复提醒。

#### AP-06 审批模板复制表单快照，表单更新后无版本提示与同步入口
- **位置**：`db/entities/sys-lowcode-form.entity.ts:11-12`、`server/apis/approval/template/template.service.ts:218-233`、`server/apis/approval/template/template.service.ts:352-370`、`web/views/biz/approval/components/template/ApprovalTemplateFormPane.vue:31`、`web/views/biz/approval/components/ApprovalSubmitDialog.vue:174-183`
- **问题**：模板保存时将所选低代码表单的 `formSchema` 复制一份，之后表单设计修改不会自动更新模板；界面没有“表单已更新到 vX / 需要同步”的提示，审批模板列表也不展示引用表单。重新提交时只比较模板 `version`，无法发现引用表单单独更新。
- **建议**：模板记录来源表单版本（或保存 `formVersion` / `formUpdatedAt`），编辑页和列表展示差异并提供「同步表单」操作；重新提交版本判断同时考虑表单版本，必要时生成新的模板版本再发起。
- **预期收益**：表单与模板版本关系透明，避免审批继续使用过期表单。

#### AP-07 审批模板选择表单依赖低代码表单查询权限，自定义角色易 403
- **位置**：`web/views/biz/approval/components/ApprovalTemplateDrawer.vue:97-108`、`server/apis/lowcode/form/form.controller.ts:34-43`、`shared/enums/permission.ts:164`、`shared/enums/permission.ts:170`
- **问题**：审批模板抽屉为了下拉选项直接调用 `LowcodeForm.findList`，接口要求 `LOWCODE_FORM_FIND_PAGE`；但审批模板维护只要求 `APPROVAL_TEMPLATE_UPDATE`。给自定义角色只授审批模板权限、不授低代码菜单权限时，表单加载失败被静默变成空列表，用户无法配置模板。
- **建议**：给审批模板提供专用的表单候选接口（校验 `APPROVAL_TEMPLATE_UPDATE` 或 `APPROVAL_TEMPLATE_FIND_PAGE`，只返回 id/name/key/version/formSchema 必要字段），或把这组权限纳入审批模板角色模板；前端加载失败给出明确提示。
- **预期收益**：权限边界清晰，自定义角色下审批模板可正常维护。

#### AP-08 审批控件与低代码控件两套体系并存，校验/渲染分支重复
- **位置**：`server/apis/approval/instance/instance-form.validator.ts:5-23`、`shared/utils/lowcode-form.ts:16-32`、`server/apis/lowcode/design/design.validator.ts:9-14`、`web/views/biz/approval/components/ApprovalSubmitDialog.vue:205-215`
- **问题**：审批表单既存在 `Approval*` 预置控件，也能嵌入 `Lowcode*` 控件；控件名、类型分支、必填/数字/上传校验、前端取值归一化分散在审批与低代码多处维护。新增控件很容易只改一边，导致前后端或审批/低代码行为不一致。
- **建议**：抽出统一控件注册表/校验器（控件名、默认值、类型校验、附件归一化、格式化、条件字段选项），审批与低代码共用；逐步迁移预置审批表单到统一控件集。
- **预期收益**：控件能力一致，新增控件成本降低，减少只改一边的回归。

#### AP-09 手动催办无冷却与审批时间线记录，存在邮件骚扰风险
- **位置**：`server/apis/approval/instance/instance.service.ts:535-568`、`server/apis/approval/approval.notifier.ts:148-168`
- **问题**：发起人或管理员可以任意频率调用 `remind`，每次都直接给当前节点所有审批人发提醒邮件，没有按实例/节点冷却或次数限制，也没有写入 `sys_approval_log`（仅全局操作日志）。周期提醒与手动提醒也不共享计数，可能重复打扰审批人。
- **建议**：增加手动催办冷却（例如同一实例 10 分钟一次）与每日上限；在审批流转日志增加 `REMIND` 动作（或复用 CC 类似日志），提醒邮件带上 `instanceId` 深链（当前 `remindPending` 链接缺少 `instanceId`）。
- **预期收益**：避免误点或恶意刷邮件，催办行为可在详情时间线追溯。

#### AP-10 周期性审批调度同步失败仅记日志，可能残留失效调度
- **位置**：`server/apis/approval/periodic/periodic.service.ts:79-118`、`server/apis/approval/template/template.service.ts:259`、`server/apis/approval/template/template.service.ts:291`、`server/apis/approval/template/template.service.ts:314`
- **问题**：模板保存 / 启停 / 删除后调用 `syncSchedule` / `removeSchedule`，内部捕获所有异常只记 warn，不回滚也不重试。调度器失败时模板已启用但周期任务不执行；删除模板后残留调度会持续触发 `submitOccurrence`，每次走 `skipOccurrence` 发管理员邮件。
- **建议**：把调度同步纳入可重试的 outbox/持久化任务，或启动时对全部模板做一次全量对账；删除/停用模板时将残留调度在后续重试并停止重复告警。
- **预期收益**：周期模板状态与调度器最终一致，避免静默不执行或持续误报。

#### AP-11 审批业务逻辑缺少自动化测试
- **位置**：`package.json:9`、`server/apis/approval/**`、`shared/utils/approval-*.ts`
- **问题**：目前只有 `server/modules/workflow/mikro-orm.executor.spec.ts` 执行器契约测试，审批状态机（或签 / 会签 / 驳回 / 加签 / 转交 / 改派 / 跳过）、流程图校验、条件求值、委托改派、周期发起、归档清理均依赖手工 / SQL 脚本验证。AP-01、AP-02 这类迁移与枚举漂移也没有单测兜底。
- **建议**：补纯函数单测（`evaluateApprovalNodeCondition`、`validateApprovalFlowGraph`、`collectApprovalPath`、`resolveAssignees`）和接口级集成测试（发起 → 审批 → 驳回 / 会签 / 加签 / 撤回）；CI 增加迁移后枚举与实体一致性检查。
- **预期收益**：改动审批状态机或迁移时可快速回归，减少线上状态不一致。

### P2 — 性能、体验与细节

#### AP-12 详情 GET 带写副作用，参与人范围偏窄
- **位置**：`server/apis/approval/instance/instance-query.service.ts:288-332`、`server/apis/approval/instance/instance-query.service.ts:310-317`、`server/apis/approval/instance/instance.controller.ts:101-106`
- **问题**：`GET /instance/:id` 在读取详情时顺手把抄送记录标记已读并发布 SSE，GET 不再是幂等只读操作（预取、重试、缓存都会改变已读状态）；另外参与人判断只认当前 `task.approverId` / 抄送 / 发起人，转交或委托前的原审批人（`transferFromId`、`originApproverId`）无法查看自己曾参与的单据详情。
- **建议**：将抄送已读拆成显式 `POST /instance/:id/read` 或带参数的写接口；参与人判断按需求纳入历史审批人（或提供「我参与过」查询权限），并返回角色标识而不是一律全量详情。
- **预期收益**：接口语义清晰、可缓存/可重试；历史参与人可追溯审计。

#### AP-13 发起页一次下发全部模板完整表单配置
- **位置**：`server/apis/approval/template/template.service.ts:86-96`、`server/apis/approval/instance/instance-query.service.ts:40-73`、`web/views/biz/approval/components/ApprovalSubmitDialog.vue:63-68`
- **问题**：`availableTemplate` 为每个启用模板返回完整实体（含 `formSchema`、`flowGraph`、`ccUserIds` 等）及节点查询，随模板与表单体积增长响应会持续膨胀；打开弹窗即加载全部数据，且模板不区分是否需要自选节点/表单预填。
- **建议**：发起页列表只返回模板摘要与 `selfSelectNodes`，选中模板时再调用详情接口取表单配置；详情接口按需返回，表单配置做轻量缓存。
- **预期收益**：弹窗首屏更快、响应体更小，降低不必要的数据暴露。

#### AP-14 自选审批节点未按条件分支过滤，提交时可能强制选择未生效节点
- **位置**：`server/apis/approval/instance/instance-query.service.ts:47-73`、`web/views/biz/approval/components/ApprovalSubmitDialog.vue:231-236`、`server/apis/approval/instance/instance.service.ts:354-384`
- **问题**：`availableTemplate` 从节点表返回模板中所有 `SELF_SELECT` 节点，未按当前表单值计算路径；前端提交前要求为所有自选节点选审批人，服务端只在生效快照节点上校验并忽略未走分支的选择。条件分支含自选节点时，用户会被要求填写实际不会使用的节点。
- **建议**：提交页根据当前表单值用共享条件求值预判路径并只展示/校验生效的自选节点，或在服务端校验阶段明确提示未使用的选择；保存模板时给自选节点配置更清晰的提示。
- **预期收益**：条件分支体验一致，避免无效必填和用户困惑。

#### AP-15 查询筛选和时间范围存在边界遗漏
- **位置**：`server/apis/approval/instance/instance-query.service.ts:572-594`、`server/apis/approval/instance/instance-query.service.ts:457-465`、`server/apis/approval/instance/instance-query.service.ts:223-231`
- **问题**：`titleAndTimeFilter` 只在 `beginTime` 存在时才构造 `createdAt` 条件；只传 `endTime` 会被静默忽略。各列表筛选字段对前端是 `createdAt`，但部分 SQL 使用 `i.created_at`、部分用实例创建时间，时间边界与默认时区依赖 dayjs 本地格式化，跨时区部署易产生一天偏移。
- **建议**：统一筛选 DTO 与时间字段语义（`submittedAt` / `createdAt` 明确区分）；`beginTime` / `endTime` 任一存在都应生效；后端显式按配置时区或 UTC 处理并补边界测试。
- **预期收益**：筛选行为可预测，跨环境部署时统计/列表不偏移。

#### AP-16 流程图校验与条件编辑器细节不一致
- **位置**：`shared/utils/approval-flow.ts:47-58`、`shared/types/approval-flow.ts:3-4`、`web/views/biz/approval/components/template/ApprovalTemplateDrawer.vue:134-143`、`web/views/biz/approval/components/template/flow/FlowConditionEditor.vue:27-32`
- **问题**：`APPROVAL_FLOW_GRAPH_VERSION` 定义了版本但校验未检查 `graph.version`；条件字段候选项只从 `widget.options?.options` 扁平生成，低代码树形选择（嵌套 `children`）的选项丢失；条件编辑器也没有按字段类型限制运算符，用户可对开关/文本配置数值比较，只能在保存时报错。
- **建议**：保存前校验 `graph.version === APPROVAL_FLOW_GRAPH_VERSION`；条件字段候选项复用共享的树形选项拍平/类型信息；按控件类型收窄运算符与比较值控件。
- **预期收益**：设计期即可发现非法配置，树形字段也能正确参与条件分支。

#### AP-17 归档清理的文件引用范围只覆盖审批实例
- **位置**：`server/apis/approval/archive/approval-archive.service.ts:198-231`
- **问题**：清理附件前只查询 `sys_approval_instance` 是否仍引用文件 id；低代码记录 `sys_lowcode_record.data` 或其他业务模块可能保存同一文件记录（尤其未来共享文件选择器），归档会误删仍被引用的底层存储对象与文件记录。
- **建议**：建立统一文件引用查询或用「存储文件被引用关系」表在业务写入时维护；至少同时检查低代码记录与审批模板快照等 JSON 数据，再删除存储对象。
- **预期收益**：跨模块共享文件不会被审批归档误清理。

#### AP-18 前端列表批量/单条操作缺少防重复与局部 loading
- **位置**：`web/views/biz/approval/instance/index.vue:283-319`、`web/views/biz/approval/todo/index.vue:316-372`、`web/views/biz/approval/todo/index.vue:412-420`
- **问题**：列表页的撤回 / 重试 / 催办与批量同意没有统一的 loading 锁，`batchApprove` 批量接口执行期间按钮仍可重复点击；操作失败时没有局部反馈（依赖全局拦截器）且未在 finally 中释放状态。
- **建议**：给列表操作增加请求级 loading/禁用状态与 try/finally；批量接口执行时禁用按钮并保留失败明细查看；统一用通知/错误处理封装。
- **预期收益**：慢网或重复点击下不会产生并发请求与误导性状态，异常反馈更清晰。
