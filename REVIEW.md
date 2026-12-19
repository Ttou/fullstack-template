# 审批与低代码模块评审

合并自原 `approval-review.md` 与 `lowcode-review.md`。未完成项已迁移至 [TODO.md](./TODO.md)。

## 模块梳理

### 审批模块

- **编排层**：`ApprovalInstanceWorkflow` 负责等待审批决策 / 超时提醒与推进循环；`ApprovalPeriodicWorkflow` 负责周期模板到点生成实例；`ApprovalInstanceService.applyDecision` 完成或签 / 会签、驳回、跳过、抄送展开与工作流状态回写。
- **发起与任务**：`ApprovalInstanceService.submit` 冻结模板 / 表单 / 流程图快照并启动工作流；`ApprovalTaskService` 处理同意、驳回、转交、管理员改派、加签、批量同意，所有动作先写任务并发工作流信号。
- **模板**：`ApprovalTemplateService` 选择低代码表单（`formId`）并复制 `formSchema`，校验流程图后派生节点表，维护周期 cron 调度；`ApprovalFlowCanvas` 提供可视化流程设计。
- **查询与展示**：`ApprovalInstanceQueryService` 提供我的申请 / 全部审批 / 待办 / 已办 / 抄送 / 详情；`ApprovalStatisticsService` SQL 聚合效率统计；前端按「申请 / 待办 / 已办 / 抄送 / 模板 / 统计 / 委托」分页面展示。
- **通知与运维**：`ApprovalNotifier` 邮件通知、`ApprovalStreamService` Redis Pub/Sub + SSE 待办推送、`ApprovalArchiveService` 定期归档清理、`ApprovalDelegationService` 生效期内自动改派、`ApprovalWorkflowStatusListener` 同步失败状态。
- **数据模型**：`sys_approval_template(_node)`、`sys_approval_instance`、`sys_approval_task`、`sys_approval_log`、`sys_approval_cc`、`sys_approval_delegation`；实例保存完整模板快照。

### 低代码模块

- **共享层**：`shared/types/lowcode.ts` 定义表单 / 列表 / 数据值结构；`shared/utils/lowcode-form.ts` 提供控件展开、默认值、清洗、格式化、字段校验和列表字段同步。
- **数据库**：`sys_lowcode_design`（页面设计，含 formSchema + listSchema）、`sys_lowcode_form`（可复用表单，供审批模板下拉选择）、`sys_lowcode_record`（业务数据 JSON）；迁移 `Migration20261218104213` / `Migration20261218110538`。
- **服务端接口**：`server/apis/lowcode/design`（页面设计 CRUD）、`form`（可复用表单 CRUD + findList）、`record`（数据分页 / 增改删）；审批模板通过 `formId` 关联表单并复制配置。
- **设计器**：`LowcodeFormDesignerPane` / `LowcodeListDesignerPane` 动态加载 vxe-design；`form-widgets` 注册低代码控件 + 编辑 / 删除操作按钮；`LowcodeDesignDrawer` / `LowcodeFormDrawer` 管配置保存。
- **运行态**：`LowcodeRuntimeDrawer` 用 `VxeListView` 渲染列表、`VxeFormView` 渲染新增 / 编辑表单；审批发起页复用同一套低代码表单渲染器。
- **管理页面**：`web/views/biz/lowcode/design/index.vue` 与 `form/index.vue` 提供分页、启停、删除。

## 已处理项（提交 2927293）

| 编号 | 处理结果 |
| --- | --- |
| AP-01 | 新增迁移 `Migration20261218120000` 恢复 `sys_approval_log.action` 的 `SKIP_NODE` |
| AP-02 | 同一迁移将 `sys_approval_task.is_added_signer` 统一为 `'0'/'1'` 并回填历史 `YES/NO` |
| AP-03 | 发起提交按模板表单白名单 `pickApprovalFormData` 清洗并 `normalizeApprovalFormData` 归一化，同时限制表单体积 |
| AP-06 / LC-06 | 模板记录来源表单 `formVersion`，模板列表返回 `latestFormVersion` / `formOutdated`，编辑页可提示并一键同步表单 |
| AP-08 / LC-08 | 控件体系统一：新增 `Migration20261218130000` 将 `Approval*` 控件迁移为 `Lowcode*`，审批与低代码共用 `shared/utils/form-widget-names.ts` 与统一校验 |
| LC-01 | 低代码记录分页与筛选下推数据库：按字段类型生成 JSON 查询条件，排序补 `id` 稳定 tie-breaker |
| LC-02 | 共享校验增加保留字段黑名单（`id` / `createdAt` / `updatedAt` / `_seq` / `__*`） |
| LC-07 | 列表配置按表单字段与动作白名单校验；树形选项解析失败提示行内错误；选项值保留数字 / 布尔类型；限制单条记录最大体积 |
| LC-09 | 新增可配置 `toolbarButtons`（动作白名单 + 权限码 + 确认文案），列表设计器可配置，运行态按配置渲染，支持批量删除等动作 |
| LC-10 | 运行态操作补 try/finally 与 loading/禁用状态，`open()` 用递增 requestId 丢弃过期响应 |
| LC-11 | 低代码附件值保存前归一化为 `{ id, key, name }`，去除 `uid` 等临时字段 |
| LC-13 | 抽出 `designer-loader.ts` 统一等待设计器就绪；运行时 renderer 注册与设计期代码拆分为 `runtime.ts` |
| LC-14 | 页面设计可从全局表单导入配置作为起点，并在界面说明页面专属 / 全局表单的区别 |
| AP-11 / LC-05（部分） | 新增 `approval-form-data.spec.ts`、`lowcode-form.spec.ts` 覆盖表单清洗 / 归一化 / 保留字段 / 统一控件校验；其余测试缺口见 TODO |

## 待处理项

见 [TODO.md](./TODO.md)。
