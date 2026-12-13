# 审批管理

> 本文档是审批模块的唯一权威说明，与当前代码保持一致。
> 历史方案（v1 领域设计、工作流接入方案、流程设计器阶段计划）已合并到此，
> 如与代码冲突以代码为准。

## 1. 概述与边界

### 1.1 能力全景

审批以「模板 → 流程图 → 实例 → 任务」四层组织：模板定义表单与流程，发起时冻结快照，
工作流引擎负责等待人工处理并推进节点，业务表承担查询、权限与统计。

| 能力 | 实现要点 |
| --- | --- |
| 模板管理 | form-create 设计器产出表单规则；流程图（Vue Flow）是唯一流程配置来源；版本 `version` 每次修改 +1；种子数据预置 7 个常用模板 |
| 导入 | 流程图支持条件分支、抄送节点、多入口汇合；审批节点支持或签 / 会签 |
| 审批人 | 指定用户 / 指定角色 / 部门主管 / 发起人自选；提交时解析并冻结进快照 |
| 发起 | 按模板渲染表单、自选节点选人、附件直传、驳回后重新提交、周期性自动发起 |
| 处理 | 同意 / 驳回 / 转交 / 加签 / 管理员改派 / 批量同意 |
| 知会 | 模板级抄送人 + 流程图抄送节点；只知会不产生待办，打开详情即已读 |
| 查询 | 我的申请 / 待我审批 / 我审批的 / 抄送我的 / 管理员全部 |
| 统计 | 总览、模板维度、节点维度、审批人维度、按日趋势 |
| 其他 | 撤回、催办、超时提醒与升级、失败实例重试、待办 SSE 推送、邮件通知、数据归档 |

### 1.2 明确不做

- 自由脚本 / 表达式引擎：条件只支持「表单字段 + 运算符 + 比较值」；
- 流程级并行拆分与汇聚（AND-split / AND-join）：会签在节点内用 `multiMode` 表达；
- 跨模板子流程调用；
- 运行中修改流程图：在途实例只认提交时快照。

## 2. 数据模型

7 张表全部为 `sys_approval_*` 前缀，主键 `varchar(36)`，时间字段 `datetime`，
软删除用 `is_delete enum('0','1')`（`sys_approval_log` 只追加，不继承基类）。

### 2.1 `sys_approval_template`（模板）

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `template_key` | varchar(64) 唯一 | 代码内引用用的稳定标识；删除时改名 `del:<id>` 释放原值 |
| `template_name` | varchar(64) | 展示名 |
| `category` | varchar(32) | 分类，取字典 `approval_category` |
| `icon` | varchar(64) nullable | 发起页图标（Iconify 名） |
| `form_schema` | json | form-create 规则数组，见 §2.8 |
| `flow_graph` | json nullable | 流程图，见 §3；**运行时唯一配置来源** |
| `cc_user_ids` | json nullable | 模板级抄送人用户 ID |
| `version` | int | 每次保存 +1，实例快照记录该值 |
| `is_available` | enum('0','1') | 停用后不可发起，在途实例不受影响 |
| `periodic_enabled` | enum('0','1') | 是否周期性发起 |
| `periodic_cron` | varchar(64) nullable | 5 或 6 段 cron（秒可省略） |
| `periodic_applicant_id` | varchar(255) nullable | 周期发起的固定申请人 |
| `remark` | varchar(255) nullable | 备注 |
| `is_delete` | enum('0','1') | 软删除 |

### 2.2 `sys_approval_template_node`（派生节点表）

由流程图归一化写入，**不再接受外部直接提交**，用途是发起时的自选审批人选择、
详情展示与统计。唯一约束 `(template_id, node_order)`。

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `template_id` | varchar(255) | 所属模板 |
| `node_order` | int | 从 1 连续递增，仅按图遍历顺序编号 |
| `node_name` | varchar(64) | 节点名，同一模板内唯一 |
| `approver_type` | enum | `USER` / `ROLE` / `DEPT_LEADER` / `SELF_SELECT` |
| `approver_values` | json | `USER` 存用户 ID，`ROLE` 存角色 ID；后两类为空 |
| `multi_mode` | enum | `ANY` 或签 / `ALL` 会签 |
| `allow_transfer` | enum('0','1') | 是否允许转交 |
| `condition` | json nullable | **历史字段**，条件已下沉到连线，新数据不再写入 |

### 2.3 `sys_approval_instance`（实例）

一次发起一行，是审批状态的事实来源。

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `template_id` | varchar(255) | 来源模板 |
| `template_snapshot` | json | 提交时冻结的模板快照，见 §2.7 |
| `title` | varchar(128) | 默认「模板名 - 发起人 - 日期」，可在表单内覆盖 |
| `form_data` | json | 表单值，提交后不再变化，条件求值只读它 |
| `applicant_id` / `applicant_dept_id` | varchar(255) nullable | 发起人与所属部门 |
| `status` | enum | `PENDING` / `APPROVED` / `REJECTED` / `CANCELED` |
| `current_node_order` | int nullable | 当前节点的展示序号，结束后置空 |
| `current_node_id` | varchar(255) nullable | 当前节点的图节点 ID，**推进依据** |
| `submitted_at` / `finished_at` | datetime | 结束时间在终态时写入 |
| `resubmit_from_id` | varchar(255) nullable | 驳回重提时指向原实例 |
| `workflow_id` | varchar(255) nullable 唯一 | 等于实例 ID，便于按工作流反查 |
| `workflow_status` | varchar(32) nullable | 冗余展示 `running` / `completed` / `cancelled` / `failed` |
| `is_delete` | enum('0','1') | 软删除 |

索引：`(applicant_id, status)`、`(status, current_node_order)`、`(applicant_id, created_at)`、
`(status, submitted_at)`、`(status, updated_at)`（归档扫描用）。

### 2.4 `sys_approval_task`（任务）

一个实例的一个节点可有多条任务（多人或签 / 会签 / 加签）。
唯一约束 `(instance_id, node_order, approver_id)`，由数据库兜底并发加签与改派。

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `instance_id` | varchar(255) | 所属实例 |
| `node_order` / `node_id` | int / varchar(255) nullable | 节点序号与图节点 ID；序号是任务定位与唯一约束的键 |
| `node_name` | varchar(64) | 节点名快照 |
| `approver_id` | varchar(255) | 审批人；委托改派后是代理人 |
| `status` | enum | `PENDING` / `APPROVED` / `REJECTED` / `SKIPPED` / `CANCELED` |
| `comment` | varchar(500) nullable | 审批意见，驳回必填 |
| `acted_at` | datetime nullable | 处理时间，统计用 |
| `from_task_id` / `transfer_from_id` | varchar(255) nullable | 转交来源任务与转交前审批人 |
| `origin_approver_id` | varchar(255) nullable | 委托前的原审批人 |
| `is_added_signer` | enum('YES','NO') | 是否为加签产生 |
| `added_by_user_id` | varchar(255) nullable | 加签操作人 |

索引：`(approver_id, status)`、`(approver_id, status, created_at)`、`(instance_id, node_order)`。

### 2.5 `sys_approval_log`（流转日志）

只追加不改写，不继承基类（无 `updated_at` / `is_delete`）。

`instance_id`、`task_id nullable`、`operator_id`、`action`、`detail json nullable`、`created_at`。
索引 `(instance_id, created_at)`、`(task_id)`。

`action` 取值：`SUBMIT` / `APPROVE` / `REJECT` / `CANCEL` / `TRANSFER` / `CC` / `ADD_SIGNER` / `SKIP_NODE`。
`detail` 携带上下文：`nodeId`、`nodeOrder`、`nodeName`、`ccUserIds`、`skippedNodes`、`reason`、`periodic` 等。

### 2.6 `sys_approval_cc` 与 `sys_approval_delegation`

**`sys_approval_cc`（抄送）**：`instance_id`、`user_id`、`is_read enum('0','1')`。
索引 `(user_id, is_read)`、`(instance_id)`、`(instance_id, user_id)`。同一实例同一人只写一行。

**`sys_approval_delegation`（委托）**：`delegator_id`、`delegate_id`、`begin_time`、`end_time`、
`is_available enum('0','1')`、`remark varchar(200) nullable`。索引 `(delegator_id, is_available)`。
同一委托人启用中的规则不允许时间重叠；委托只影响生效后新产生的任务。

### 2.7 `template_snapshot` 结构

```ts
interface IApprovalTemplateSnapshot {
  templateId: string
  templateKey: string
  templateName: string
  version: number
  formSchema: IApprovalFormRule[]
  ccUserIds?: string[]
  /** 只含本次执行路径上的审批节点，序号按路径重新编号 */
  nodes: IApprovalNodeSnapshot[]
  /** 提交时冻结的流程图，运行时推进的唯一依据 */
  flowGraph: IApprovalFlowGraph
}

interface IApprovalNodeSnapshot {
  nodeId: string // 图节点 ID
  nodeOrder: number // 路径内连续序号，任务定位用
  nodeName: string
  approverType: IApprovalApproverTypeEnum
  approverValues: string[]
  multiMode: IApprovalMultiModeEnum
  allowTransfer?: boolean
  resolvedApproverValues?: string[] // 提交时解析出的审批人，冻结后不再随角色变化
}
```

快照一旦写入不再修改：模板改版、角色成员变动、部门负责人调整都不影响在途单据。

### 2.8 表单规则

`form_schema` 是 form-create 规则数组，服务端只依赖 `field` / `title` / `type` /
`validate` / `props` / `options`，其余字段原样透传。

```json
[
  {
    "type": "input",
    "field": "reason",
    "title": "事由",
    "validate": [{ "required": true, "message": "请填写事由" }]
  },
  {
    "type": "inputNumber",
    "field": "amount",
    "title": "金额",
    "props": { "min": 0, "max": 100000 }
  },
  {
    "type": "select",
    "field": "expenseType",
    "title": "费用类型",
    "options": [{ "label": "差旅", "value": "travel" }, { "label": "办公", "value": "office" }]
  }
]
```

发起时 `validateApprovalFormData()` 按规则复核必填、数值范围、选项越界与文本长度；
附件控件的值存 `{ id, key, name }` 文件记录，不存临时地址。

### 2.9 预置模板

`pnpm db:seed` 会写入 7 个常用模板，模板与派生节点表一起落库，初始化后即可在「我的申请」中发起：

| 模板标识 | 名称 | 分类 | 审批流程 |
| --- | --- | --- | --- |
| `leave-request` | 请假申请 | 人事 | 直属主管审批 |
| `overtime-request` | 加班申请 | 人事 | 直属主管审批 |
| `business-trip` | 出差申请 | 人事 | 直属主管审批 |
| `expense-reimbursement` | 费用报销 | 财务 | 部门主管审批 → 报销金额 ≥ 5000 时财务复核 |
| `seal-request` | 用印申请 | 行政 | 部门主管审批 → 用印管理员审批 |
| `purchase-request` | 采购申请 | 行政 | 部门主管审批 → 采购金额 ≥ 10000 时采购负责人审批 |
| `it-permission` | IT 权限申请 | IT | 部门主管审批 → IT 管理员审批 |

审批节点统一使用「发起人自选」，不绑定具体用户或角色，避免新库没有部门负责人或业务角色时无法发起；
实际使用时可改为部门主管、指定角色或指定用户。费用报销与采购申请同时用于演示金额阈值的条件分支。

## 3. 流程图模型

### 3.1 结构

```ts
interface IApprovalFlowGraph {
  version: number
  nodes: IApprovalFlowNode[]
  edges: IApprovalFlowEdge[]
  viewport?: { x: number, y: number, zoom: number }
}

type IApprovalFlowNodeType = 'start' | 'approval' | 'cc' | 'end'

interface IApprovalFlowNodeData {
  name: string
  approverType?: IApprovalApproverTypeEnum // 仅审批节点
  approverValues?: string[]
  multiMode?: IApprovalMultiModeEnum
  allowTransfer?: boolean
  ccUserIds?: string[] // 仅抄送节点
}

interface IApprovalFlowEdgeData {
  priority?: number // 条件边匹配顺序，越小越先
  condition?: IApprovalNodeCondition | null // 为空即默认边
}
```

### 3.2 边与分支

- 条件挂在**出边**上，不在节点上：`{ field, operator, value }`，运算符支持
  `eq / ne / gt / gte / lt / lte / in / notIn / empty / notEmpty`；
- 同一节点有多条出边时，按 `priority` 升序逐条匹配条件，都未命中时走**默认边**（无条件的边）；
- 多出边必须**恰好一条**默认边，否则校验失败；
- 条件边的 `priority` 在同一源节点内必须唯一；
- 只有一条出边时不允许给它配条件（否则条件不满足将无路可走）。

### 3.3 校验规则

服务端 `validateApprovalFlowGraph()` 是最终权威，前端在保存前做同样校验并提前提示。

| 校验项 | 规则 |
| --- | --- |
| 节点/边 ID | 非空且唯一；边不能自环、不能重复 |
| 节点类型 | 必须是 `start` / `approval` / `cc` / `end` |
| 数量上限 | 节点 ≤ 201、边 ≤ 200、单条件比较值 ≤ 50 |
| 开始节点 | 必须且只能一个，无入边，恰好一条出边 |
| 结束节点 | 至少一个，无出边，至少一条入边 |
| 审批 / 抄送节点 | 至少一条入边、一条出边（允许多入多出） |
| 审批节点 | 至少一个；名称非空且全局唯一；审批人配置完整（自选 / 部门主管除外） |
| 抄送节点 | 名称非空；至少选择一个抄送人 |
| 边条件 | 字段必须存在于表单；运算符合法；比较值完整，数值运算符必须是数字 |
| 默认边 | 多出边时恰好一条 |
| 无环 | 从开始节点 DFS 检测 |
| 可达性 | 所有节点从开始节点可达，且非结束节点都有后续连线 |

### 3.4 图与节点表的关系

| 环节 | 行为 |
| --- | --- |
| 保存模板 | `flowGraph` 必填；校验通过后用 `collectApprovalNodes()` 广度优先取出审批节点，写入节点表并整组替换 |
| 发起 | 按快照的 `flowGraph` 生成节点快照，用 `collectApprovalPath()` 按冻结表单值裁剪出本次路径 |
| 运行 | `applyDecision` 读 `currentNodeId`，沿出边求值选下一条边 |

节点表是**派生数据**，不参与流程判断；抄送 / 结束节点只存在于图中。

## 4. 运行时

### 4.1 状态与信号

```ts
interface IApprovalWorkflowState {
  instanceId: string
  nodeId: string // 图节点 ID，推进依据
  nodeOrder: number // 路径内序号，信号 key 与任务定位用
  nodeName: string
}
```

- 工作流名：`approval-instance`（实例流转）、`approval-periodic`（周期发起）；
- 信号：`approval.decision`，key 为 `${instanceId}:${nodeOrder}`。
  序号在同一实例内唯一，因此不同节点不会串信号；
- 步骤名是流程合同，有在途实例后不可改名：`load-instance`、`load-reminder-settings`、
  `wait-decision:{round}`、`apply-decision:{round}`、`notify-reminder:{round}`、`escalate-reminder:{round}`。

### 4.2 工作流主循环

```text
读实例当前节点（load-instance）
  └─ 实例非 PENDING 或当前节点为空 → 结束
循环：
  等待「决策信号」或「提醒定时器」
    ├─ 定时器 → 提醒待办人；次数用尽后升级通知管理员；不推进节点
    └─ 决策信号 → apply-decision 推进 → 返回下一节点状态（无则结束）
```

约束：`run()` 会被重放，不能使用 `Date.now()` / `Math.random()`，副作用必须放在 `ctx.step()` 内，
一次 run 内步骤名与等待名唯一（循环里拼轮次）。

### 4.3 推进逻辑（`applyDecision`）

1. **幂等**：实例不是 `PENDING`，或 `currentNodeOrder` 已不等于本次决策的节点序号时，
   直接返回当前状态，不重复推进；
2. **驳回**：实例置 `REJECTED`，清空当前节点，所有待办置 `CANCELED`，工作流 `completed`；
3. **节点是否完成**：会签（`ALL`）需所有待办处理完；或签（`ANY`）任一同意即完成，
   其余待办置 `SKIPPED`；
4. **选下一节点**：从 `currentNodeId` 出发沿出边推进：
   - 抄送节点：写 `sys_approval_cc` + `CC` 日志，自动继续，不产生待办；
   - 审批节点：解析审批人（优先用快照里冻结的 `resolvedApproverValues`），
     应用生效中的委托，建任务后等待下一轮决策；
   - 结束：实例置 `APPROVED`，清空当前节点，写 `finished_at`，工作流 `completed`；
5. **无人可审**：某个审批节点解析不到可用审批人时，写 `SKIP_NODE` 日志继续往后走，
   全部跳过则实例直接通过，并通知管理员；
6. **抄送去重**：同一实例同一人只写一行 `sys_approval_cc`，重复到达时不再重复写、不重复通知。

### 4.4 事务与通知

- `client.start()` / `client.signal()` 都带 `transaction`，与业务写入同事务：
  业务回滚则工作流实例与信号一起消失；
- 通知（待办、结果、抄送、跳过节点、管理员升级）在事务提交后发送，失败只记日志，不阻塞审批；
- 待办变化经 Redis Pub/Sub 广播，`GET /api/approval/stream`（SSE）推送给前端刷新角标与列表。

### 4.5 结束与终态

| 触发 | 实例状态 | 当前节点 | 待办 | 工作流 |
| --- | --- | --- | --- | --- |
| 最后节点同意 | `APPROVED` | 清空 | — | `completed` |
| 任一节点驳回 | `REJECTED` | 清空 | 其余 `CANCELED` | `completed` |
| 发起人撤回（当前节点无人处理过） | `CANCELED` | 清空 | `CANCELED` | `cancelled` |
| 工作流执行失败 | 不变 | 不变 | 不变 | `failed`，可 `retry` |

### 4.6 提醒与升级

| 配置项 | 默认 | 含义 |
| --- | --- | --- |
| `sys.approval.reminderIntervalHours` | 24 | 节点等待超过该小时数提醒一次 |
| `sys.approval.reminderMaxCount` | 3 | 提醒次数上限，用尽后升级通知管理员；0 表示关闭提醒 |

### 4.7 周期发起

- 模板保存 / 启停 / 删除时把调度同步为 `approval-periodic:<templateId>`（时区 `Asia/Shanghai`）；
- 到点由 `approval-periodic` 工作流在 `ctx.step()` 里生成一张表单值为默认值的实例，
  后续流转仍走 `approval-instance`；重放取 journal，不会重复生成；
- 以下情况跳过本次生成：模板停用、无可用审批人、当前表单值下没有审批节点、
  含「发起人自选」节点（无法自动选人）、必填字段未配置默认值。

## 5. 接口与权限

### 5.1 路由清单（38 个）

**模板 `approval/template`（7）**

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/create` | 新建（`flowGraph` 必填） |
| POST | `/findPage` | 分页 |
| GET | `/findList` | 可用模板列表（发起页） |
| GET | `/:id` | 详情（模板 + 节点 + 流程图） |
| POST | `/update` | 修改，`version` + 1 |
| DELETE | `/remove` | 软删除，`template_key` 改名释放 |
| PATCH | `/:id/toggleAvailable` | 启停用 |

**实例 `approval/instance`（13）**

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/availableTemplate` | 可发起模板，附 `selfSelectNodes` |
| GET | `/approverCandidates` | 自选节点候选人（只暴露 ID / 昵称） |
| POST | `/submit` | 发起，支持 `requestId` 幂等与 `resubmitFromId` 重提 |
| POST | `/mine/findPage` | 我的申请 |
| POST | `/todo/findPage` | 待我审批 |
| GET | `/todo/count` | 待办与抄送未读角标 |
| POST | `/done/findPage` | 我审批的 |
| POST | `/cc/findPage` | 抄送我的 |
| POST | `/all/findPage` | 管理员全部 |
| GET | `/:id` | 详情（表单 + 节点进度 + 日志） |
| POST | `/:id/cancel` | 撤回 |
| POST | `/:id/remind` | 催办 |
| POST | `/:id/retry` | 失败工作流重试 |

**任务 `approval/task`（10）**

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/:id/approve` | 同意 |
| POST | `/batchApprove` | 批量同意，逐条独立事务 |
| POST | `/:id/reject` | 驳回（意见必填） |
| POST | `/:id/transfer` | 转交（任务原地改派，不发信号） |
| GET | `/transferCandidates` | 转交候选人 |
| POST | `/:id/addSigner` | 加签（同节点追加任务并转 `ALL`） |
| GET | `/signerCandidates` | 加签候选人 |
| POST | `/:id/reassign` | 管理员改派 |
| GET | `/reassignCandidates` | 改派候选人 |
| POST | `/pending/findPage` | 管理员待办列表（含审批人不可用过滤） |

**其他（8）**

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `approval/statistics/summary` | 效率统计 |
| POST | `approval/delegation/create` | 新建委托 |
| POST | `approval/delegation/findPage` | 委托分页 |
| POST | `approval/delegation/update` | 修改委托 |
| DELETE | `approval/delegation/remove` | 删除委托 |
| PATCH | `approval/delegation/:id/toggleAvailable` | 启停委托 |
| GET | `approval/delegation/candidates` | 代理人候选 |
| GET | `approval/stream` | 待办 SSE |

### 5.2 权限点（31 个）

**菜单（8）**：`sys.menu.approval`（目录）、`.instance`、`.todo`、`.done`、`.cc`、
`.template`、`.statistics`、`.delegation`。

**按钮（23）**

| 分组 | 权限点 |
| --- | --- |
| 实例 | `instance.findPage`、`instance.detail`、`instance.submit`、`instance.cancel`、`instance.retry`、`instance.findAll`、`instance.remind` |
| 列表 | `todo.findPage`、`done.findPage`、`cc.findPage` |
| 任务 | `task.approve`、`task.reject`、`task.transfer`、`task.addSigner`、`task.reassign` |
| 模板 | `template.findPage`、`template.create`、`template.update`、`template.remove` |
| 委托 | `delegation.findPage`、`delegation.create`、`delegation.update`、`delegation.remove` |

菜单与权限通过数据迁移按 `menu_key` 判重写入（见 §10 迁移清单）：
基础 4 页在 `Migration20261211150000`，抄送在 `...180000`，统计在 `...120000`，委托在 `...150000`。

### 5.3 DTO 约定

- 模板保存只接受 `flowGraph`，`nodes` 入参已移除；
- 发起 `nodeApprovers` 只对本次生效的 `SELF_SELECT` 节点生效，写回快照；
- 列表接口统一用 `beginTime` / `endTime` 过滤提交时间，`title` 模糊匹配；
- 详情返回 `instance`、`nodes`（含 `nodeId` / 任务 / 审批人名称）、`logs`、`ccUsers`、`myTask`。

## 6. 前端

### 6.1 页面

| 路由 | 页面 | 说明 |
| --- | --- | --- |
| `/approval/instance` | 我的申请 | 发起、撤回、催办、重提、失败重试、管理员全部 |
| `/approval/todo` | 待我审批 | 同意 / 驳回 / 转交 / 加签 / 委托来源标识 |
| `/approval/done` | 我审批的 | 已处理记录 |
| `/approval/cc` | 抄送我的 | 已读状态筛选 |
| `/approval/template` | 审批模板 | 列表 + 编辑抽屉（流程设计） |
| `/approval/statistics` | 审批效率统计 | 总览 / 模板 / 节点 / 审批人 / 趋势 |
| `/approval/delegation` | 审批委托 | 本人委托规则维护 |

### 6.2 模板编辑抽屉

标签页：基本信息 / 周期性发起 / 表单设计 / 流程设计。审批流程只通过流程设计配置。

```text
components/template/
├── ApprovalTemplateBasicPane.vue      # 标识、名称、分类、抄送人、启停
├── ApprovalTemplatePeriodicPane.vue   # cron + 发起人
├── ApprovalTemplateDesignerPane.vue   # form-create 设计器（动态加载）
├── ApprovalTemplateFlowPane.vue       # 流程设计标签页（懒加载画布）
└── flow/
    ├── ApprovalFlowCanvas.vue         # VueFlow 容器、连线约束、撤销重做
    ├── ApprovalFlowPalette.vue        # 添加审批 / 抄送节点
    ├── ApprovalFlowToolbar.vue        # 撤销 / 重做 / 自动布局 / 缩放
    ├── ApprovalFlowConfigPanel.vue    # 节点或连线配置
    ├── FlowConditionEditor.vue        # 条件字段 / 运算符 / 比较值
    ├── nodes/{StartNode,ApprovalNode,CcNode,EndNode}.vue
    ├── flow-graph.ts                  # 初始图、校验、dagre 自动布局、签名
    └── flow-theme.css                 # 节点 / 边样式，跟随 Element Plus 变量
```

交互要点：

- 画布按标签页懒加载，Vue Flow 与 dagre 不进主包；
- 连线约束：开始只出不入、结束只入不出、禁止自环与成环，入边不限；
- 撤销 / 重做用快照栈（上限 50），键盘 `Ctrl/Cmd+Z`、`Shift+Ctrl/Cmd+Z`、`Delete`；
- 保存前强制 `flush()` 画布最新状态，再校验表单字段、图结构与条件完整性；
- 未保存关闭时二次确认，确认键默认是「继续编辑」。

### 6.3 其他组件

`ApprovalSubmitDialog`（发起）、`ApprovalDetailDrawer`（表单 + 节点进度 + 时间线）、
`ApprovalActionDialog`（同意 / 驳回）、`ApprovalTransferDialog`、`ApprovalAddSignerDialog`、
`ApprovalReassignDialog`、`ApprovalDelegationDialog`；
顶栏待办角标复用 `web/components/ApprovalTodoBell`。

## 7. 通知与数据归档

### 7.1 通知

| 场景 | 方法 | 模板 |
| --- | --- | --- |
| 新待办 | `notifyTodo` | `approvalTodo` |
| 审批结果（发起人） | `notifyResult` | `approvalResult` |
| 超时提醒 | `remindPending` | `approvalReminder` |
| 抄送到达 | `notifyCc` | 同待办模板 |
| 抄送结果 | `notifyCcResult` | 同结果模板 |
| 节点被跳过 | `notifySkippedNodes` | 管理员站内通知 |
| 提醒用尽升级 | `escalatePending` | 管理员站内通知 |
| 周期发起跳过 | `notifyPeriodicSkip` | 管理员站内通知 |

只发给有邮箱的可用用户；发送失败只记日志，不影响审批流转。

### 7.2 数据归档

| 项 | 值 |
| --- | --- |
| 开关与保留天数 | `sys.approval.archiveRetentionDays`（0 表示不清理，默认 0） |
| 调度 | 每日执行一次，仅已结束（`APPROVED` / `REJECTED` / `CANCELED`）且超期的实例 |
| 批量 | 实例每批 200，附件每批 1000 |
| 范围 | 实例、任务、日志、抄送、表单附件引用，以及对应工作流 journal / waits / signals |

未结束实例不会被清理；归档后附件按引用计数决定是否物理删除。

## 8. 运维与故障处理

| 场景 | 处理 |
| --- | --- |
| 生产建表 | 业务表走 MikroORM 迁移；`nest_workflows_*` 由库自管，生产关闭自动迁移，部署前执行 `npx @nestjs/workflows migrate` |
| 实例卡在 `running` | `client.getStatus(id, { journal: true })` 看停在哪一步，`POST /api/approval/instance/:id/retry` 重新驱动 |
| 实例 `failed` | journal 保留失败步骤与错误，修复后 retry；必要时清理历史 journal |
| 业务已撤回但工作流仍 `running` | `cancel()` 在业务事务外调用可能未送达，重放 `client.cancel(id)` 即可（幂等） |
| 报「审批实例缺少流程图快照」 | 历史实例未跑 `Migration20261212220000`，执行迁移补齐 `flowGraph` / `nodeId` |
| 报「审批快照与流程图不一致」 | 快照节点与该图节点对不上，多为手工改库，需按 journal 与实例详情核对 |
| journal 过大 | 默认告警 1000 条 / 1MB；出现告警通常说明误用了轮询式 `sleep` |
| 多实例部署 | 无需额外锁，worker lease 保证同一实例只被一个进程执行，注意时钟同步 |

## 9. 设计决策

### 9.1 为什么流程图取代节点表作为唯一来源

节点表只能表达线性顺序，条件分支需要「边」这一层。改为图后：
条件挂在边上、抄送作为节点类型、分支汇合天然可表达；
节点表退化为派生数据，避免两套配置互相覆盖。

### 9.2 为什么保留 `nodeOrder`

`nodeOrder` 在同一实例内唯一且稳定，适合做信号 key 与任务唯一约束
`(instance_id, node_order, approver_id)`；`nodeId` 则是图节点的稳定标识，用于沿边推进。
两者分工固定：**推进看 `nodeId`，定位与去重看 `nodeOrder`**。

### 9.3 为什么提交时就确定执行路径

条件只依赖冻结的 `form_data`，提交后不会再变。提交时用 `collectApprovalPath()`
把整条路径算出来并裁剪快照，带来三个好处：

- 进度展示与审批人选择只面对真实要走的节点；
- 运行时不需要「已执行节点集合」做去重，路径本身唯一；
- 分支汇合无需运行时判断，多个分支可以安全指向同一个后继节点。

### 9.4 为什么移除旧兼容分支

保留「按 `node_order` 顺延」的线性推进，会让两套推进语义长期并存，
一旦数据半迁移就出现难以定位的错位。改为迁移一次性补齐
`flowGraph` / `nodeId`，运行时只认图，缺失时明确报错而不是静默降级。

### 9.5 已知限制

- 统计的节点维度按 `node_name` 聚合，`node_id` 未参与：分支场景下
  `node_order` 不具跨实例可比性，节点名全局唯一因此按名称聚合是安全的；
- 不支持运行中改图，模板改版只影响新发起的实例；
- 抄送与改派不会触发工作流信号，仅在业务层变更任务归属。

## 10. 关键文件清单

```text
# 后端
server/apis/approval/
├── approval.module.ts                # 模块装配
├── approval.workflow.ts              # @Workflow('approval-instance') 主循环
├── approval.signals.ts               # 决策信号与 key
├── approval.steps.ts                 # 步骤名常量、工作流名、workflow_status
├── approval.types.ts                 # 步骤间传递的状态
├── approval.notifier.ts              # 待办 / 结果 / 提醒 / 抄送 / 跳过 / 升级
├── approval-stream.controller.ts     # SSE
├── approver.service.ts               # USER / ROLE / DEPT_LEADER / SELF_SELECT 解析
├── candidate.service.ts              # 转交 / 加签 / 改派候选人
├── template/
│   ├── template.controller.ts
│   ├── template.service.ts           # 模板 + 派生节点表
│   └── flow-graph.validator.ts       # 图校验 → 节点表
├── instance/
│   ├── instance.controller.ts
│   ├── instance.service.ts           # 发起 / 撤回 / 催办 / 重试 / 按图推进
│   ├── instance-query.service.ts     # 列表 / 详情 / 候选
│   └── instance-form.validator.ts    # 表单值二次校验
├── task/task.{controller,service}.ts # 同意 / 驳回 / 转交 / 加签 / 改派
├── statistics/statistics.service.ts  # SQL 聚合统计
├── delegation/delegation.service.ts  # 委托规则与任务改派
├── periodic/periodic.{service,workflow}.ts
└── archive/approval-archive.{service,scheduler,processor}.ts

server/modules/workflow/             # MikroORM SqlExecutor 适配与契约测试

# 共享
shared/types/approval.ts             # 表单规则、快照、表单值
shared/types/approval-flow.ts        # 图、节点、边
shared/enums/approval.ts             # 审批人类型、多人模式、条件运算符、状态、动作
shared/utils/approval-flow.ts        # 图校验、路径推导、节点收集
shared/utils/approval-condition.ts   # 条件求值（前后端共用）
shared/utils/approval-form.ts        # 表单默认值与必填判断
shared/dtos/for-api/approval-*.dto.ts
shared/dtos/for-db/sys-approval-*.dto.ts

# 数据层
db/entities/sys-approval-{template,template-node,instance,task,log,cc,delegation}.entity.ts
db/seeders/approval-template.presets.ts        # 预置模板定义（表单 + 流程图）
db/seeders/sys-approval-template.seeder.ts     # 预置模板与派生节点表写入

# 前端
web/views/biz/approval/
├── instance/ todo/ done/ cc/ template/ statistics/ delegation/
├── components/                      # 发起、详情、操作弹窗、模板抽屉
├── query.ts                         # 列表查询参数
├── upload.ts                        # 附件直传
└── utils.ts                         # 状态 / 动作文案

# 迁移（审批相关，按时间顺序）
db/migrations/Migration20261211150000.ts   # 基础表 + 4 个页面菜单
db/migrations/Migration20261211180000.ts   # 抄送表与菜单
db/migrations/Migration20261212120000.ts   # 统计菜单
db/migrations/Migration20261212150000.ts   # 委托菜单
db/migrations/Migration20261212180000.ts   # 加签字段与提醒配置
db/migrations/Migration20261212190000.ts   # 归档索引与保留天数配置
db/migrations/Migration20261212200000.ts   # 模板 flow_graph
db/migrations/Migration20261212210000.ts   # 实例 current_node_id、任务 node_id
db/migrations/Migration20261212220000.ts   # 历史数据补齐图与 ID，节点条件转边条件
```

测试环境幂等脚本：`db/scripts/20261212-approval-flow-designer-test.sql`、
`db/scripts/20261212-approval-flow-branch-test.sql`。
