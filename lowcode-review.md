# 低代码模块梳理与改进点

## 模块梳理

- **共享层**：`shared/types/lowcode.ts` 定义表单 / 列表 / 数据值结构；`shared/utils/lowcode-form.ts` 提供控件展开、默认值、清洗、格式化、字段校验和列表字段同步。
- **数据库**：`sys_lowcode_design`（页面设计，含 formSchema + listSchema）、`sys_lowcode_form`（可复用表单，供审批模板下拉选择）、`sys_lowcode_record`（业务数据 JSON）；迁移 `Migration20261218104213` / `Migration20261218110538`。
- **服务端接口**：`server/apis/lowcode/design`（页面设计 CRUD）、`form`（可复用表单 CRUD + findList）、`record`（数据分页 / 增改删）；审批模板通过 `formId` 关联表单并复制配置。
- **设计器**：`LowcodeFormDesignerPane` / `LowcodeListDesignerPane` 动态加载 vxe-design；`form-widgets` 注册 14 个低代码控件 + 编辑/删除操作按钮；`LowcodeDesignDrawer` / `LowcodeFormDrawer` 管配置保存。
- **运行态**：`LowcodeRuntimeDrawer` 用 `VxeListView` 渲染列表、`VxeFormView` 渲染新增/编辑表单；审批发起页复用同一套低代码表单渲染器。
- **管理页面**：`web/views/biz/lowcode/design/index.vue` 与 `form/index.vue` 提供分页、启停、删除。

## 改进点（按优先级）

### P0 — 正确性与安全

#### LC-01 记录查询在内存中过滤和分页
- **位置**：`server/apis/lowcode/record/record.service.ts:10-38`、`server/apis/lowcode/record/record.service.ts:77-103`
- **问题**：`findPage` 一次性查出该页面下全部记录，然后在 Node 内存中用 `String.includes` 过滤并 `slice` 分页。数据量增长后内存、CPU、网络都会线性放大；字符串包含匹配也不符合数字/日期/枚举等字段语义。
- **建议**：用数据库层分页；按字段类型生成 JSON 查询条件（如 `JSON_EXTRACT` / 生成列 / 独立列），为常用查询字段建索引；分页排序补上 `id` 作为稳定 tie-breaker。
- **预期收益**：数据量上万后仍能稳定查询，查询条件和索引可控。

#### LC-02 表单字段名与运行态元字段冲突
- **位置**：`web/views/biz/lowcode/components/LowcodeRuntimeDrawer.vue:92-98`、`web/views/biz/lowcode/components/LowcodeRuntimeDrawer.vue:110-118`、`server/apis/lowcode/design/design.validator.ts:24-38`
- **问题**：运行态把 `record.data` 展开后直接覆盖 `id` / `createdAt` / `updatedAt`，再用于行主键、详情回填和编辑保存。若低代码表单字段命名为 `id`、`createdAt` 或 `updatedAt`，元字段会覆盖业务值，导致数据丢失或操作错行；当前 schema 校验只检查字段重复，没有禁止保留字段名。
- **建议**：在共享校验中维护保留字段黑名单（至少 `id`、`createdAt`、`updatedAt`、`_seq`、`__*`），保存 schema 和保存数据时统一拒绝；或把元字段放到独立命名空间（如 `_meta`）。
- **预期收益**：避免隐蔽的数据覆盖和不可预期的编辑/删除错误。

#### LC-03 附件 / 图片值信任客户端，未校验文件记录归属
- **位置**：`shared/utils/lowcode-form.ts:397-414`、`web/views/biz/lowcode/form-widgets/upload.ts:16-28`、`server/apis/lowcode/record/record.service.ts:66-75`
- **问题**：上传控件只校验数组元素是带 `id` 的对象，服务端直接持久化客户端提交的 `{ id, key, name }`。用户可以伪造文件 id / 存储 key / 文件名，甚至引用他人私有文件；列表与详情展示的 key 也来自客户端。
- **建议**：服务端按 `id` 查询 `sys_storage_file`，校验文件存在、归属当前用户（或允许的可见性/业务类型），再用数据库记录重建 `{ id, key, name }` 后落库；不合法 id 直接报错。
- **预期收益**：防止越权引用、伪造文件路径和脏数据。

#### LC-04 缺少页面级访问控制与启停校验
- **位置**：`server/apis/lowcode/record/record.service.ts:53-64`、`server/apis/lowcode/record/record.service.ts:77-103`、`server/apis/lowcode/record/record.service.ts:121-137`、`web/views/biz/lowcode/design/index.vue:121-128`
- **问题**：低代码数据权限只有全局 `LOWCODE_RECORD_*` 权限点，任意有权限的用户可读写所有页面和记录；`findDesign` 只检查未删除，未检查 `isAvailable`，停用的页面仍可新增/修改数据；数据列表页也没有按设计或创建人数据范围过滤。
- **建议**：引入页面级权限或设计归属（创建人 / 部门 / 角色）与数据范围；数据接口至少校验 `isAvailable`（或明确提供管理员数据入口），并限制普通用户只能操作已授权设计的记录。
- **预期收益**：多用户、多业务场景下不越权，启停开关真正生效。

### P1 — 可靠性与可维护性

#### LC-05 缺少低代码模块自动化测试
- **位置**：`package.json:9`（测试脚本）、`server/apis/lowcode/**`、`shared/utils/lowcode-form.ts`
- **问题**：模块约 4.7k 行代码，包含 schema 校验、列表字段同步、数据过滤、审批表单联动等大量分支，但没有任何 spec 测试；前几次改动已出现控件集合、校验分支和审批兼容靠人工回归的情况。
- **建议**：补 `node:test` 单测覆盖 `validateLowcodeFormData`、`syncLowcodeListSchemaWithForm`、`filterRecords`、schema 校验；加接口级测试覆盖设计/表单/数据的创建校验、软删除引用保护、审批模板 `formId` 解析。
- **预期收益**：新增控件/改字段规则时可回归验证，减少线上行为漂移。

#### LC-06 审批模板复制表单快照，表单后续修改无版本提示
- **位置**：`db/entities/sys-lowcode-form.entity.ts:11-12`、`server/apis/approval/template/template.service.ts:352-370`、`web/views/biz/approval/components/ApprovalTemplateFormPane.vue:31`
- **问题**：审批模板保存时把 `formSchema` 复制一份，之后在「表单设计」修改表单不会影响已保存模板，也没有展示“表单版本已变化 / 需要同步”的提示；用户可能以为审批页已经使用最新表单。除此之外，审批模板列表也没有展示所用表单名称。
- **建议**：模板记录 `formVersion` / 表单更新比较，编辑时提示并可一键同步；或在模板详情动态展示“所引用表单已更新到 vX”；审批模板列表增加表单列。
- **预期收益**：表单与模板的关联状态透明，避免用旧表单发起审批。

#### LC-07 共享校验与编辑器约束不够严格
- **位置**：`server/apis/lowcode/design/design.validator.ts:41-57`、`web/views/biz/lowcode/form-widgets/LowcodeWidgetConfigPanel.ts:42-79`、`web/views/biz/lowcode/form-widgets/LowcodeWidgetConfigPanel.ts:117-130`
- **问题**：
  - `validateListSchema` 只检查列/查询项 `field` 非空，未校验列/查询项是否来自表单字段、`cellRender` / `actionButtonList` 是否受支持；
  - 树形选项 JSON 编辑解析失败时静默吞错，界面仍显示非法文本但实际保存旧配置；
  - 选项编辑统一把 `value` 转成字符串，类型为 number/boolean 的选项值无法保留；
  - 记录数据没有总大小限制，文本字段未配置 `maxlength` 时可写入超大字符串。
- **建议**：服务端按表单字段集合校验 listSchema，并限制 actionButton/cellRender 白名单；树形编辑失败给出行内错误并禁止保存；选项值按字符串/数字/布尔做类型转换；为单条记录设置最大字节数。
- **预期收益**：配置错误在保存前暴露，避免运行态异常数据和数据库膨胀。

#### LC-08 审批控件与低代码控件两套体系并存，校验分支重复
- **位置**：`server/apis/lowcode/design/design.validator.ts:9-14`、`shared/utils/lowcode-form.ts:361-454`、`server/apis/approval/instance/instance-form.validator.ts:5-18`
- **问题**：低代码表单允许同时出现 `Lowcode*` 与 `Approval*` 控件（迁移后的预置表单就是 `Approval*`），但两套控件名称/校验逻辑在两处维护；审批提交与低代码数据保存各有一套校验，后续新增控件很容易只改一边。
- **建议**：抽出统一控件注册表（名称、默认值、校验、格式化、设计器配置），或明确区分「审批表单」和「低代码表单」两种 schema 类型并禁止混用；预置审批表单逐步迁移到统一控件集。
- **预期收益**：控件行为一致，新增控件只需要改一处。

#### LC-09 页面工具栏 / 行操作仍是硬编码
- **位置**：`web/views/biz/lowcode/components/LowcodeRuntimeDrawer.vue:180-197`、`web/views/biz/lowcode/components/LowcodeRuntimeDrawer.vue:252-256`、`shared/types/lowcode.ts:73-90`
- **问题**：运行态顶部只有写死的「新增数据」，列表设计里的 `actionButtonList` 只处理了编辑/删除两个内置 code；`toolbarButton` / `toolbarTool` 没有渲染，也不支持批量删除、刷新、导出、自定义按钮。
- **建议**：按之前讨论新增独立 `toolbarButtons` 配置（动作码白名单 + 权限码 + 确认文案），在列表设计器中提供配置 UI，运行态按配置渲染并统一映射到内置动作/注册扩展；行操作也通过白名单扩展。
- **预期收益**：不同低代码页面的常用操作可配置化，不再改代码适配每个页面。

### P2 — 体验、架构与细节

#### LC-10 运行时操作缺少异常处理与竞态保护
- **位置**：`web/views/biz/lowcode/components/LowcodeRuntimeDrawer.vue:156-178`、`web/views/biz/lowcode/components/LowcodeRuntimeDrawer.vue:194-195`、`web/views/biz/lowcode/components/LowcodeRuntimeDrawer.vue:200-237`
- **问题**：`removeRecord` 没有 try/catch 和 loading/防重复点击，`void removeRecord(row)` 失败时产生未处理拒绝；`open()` 连续打开不同设计时，较早请求晚返回可能覆盖当前设计的数据。
- **建议**：删除/保存统一 try/finally 与 loading 状态；`open()` 使用递增 requestId 或 AbortController 丢弃过期响应；表格操作按钮在请求中禁用。
- **预期收益**：弱网或重复点击时行为稳定、可观察。

#### LC-11 上传值持久化包含 UI 临时字段，失败回显处理不完整
- **位置**：`web/views/biz/lowcode/form-widgets/LowcodeUploadField.ts:55-72`、`web/views/biz/lowcode/form-widgets/LowcodeUploadField.ts:82-105`
- **问题**：`syncModel` 把 el-upload 的 `uid` 一并写入表单值并落库（展示层字段污染业务 JSON）；上传失败项只留在本地 fileList，没有明确失败态处理；`LowcodeUploadField` 的 `disabled` 没有从渲染器传入。
- **建议**：提交前统一做附件值归一化（只保留 `id/key/name`），像审批侧 `normalizeApprovalUploadValue` 一样；上传失败给出可重试反馈；把表单只读/禁用状态传递到上传控件。
- **预期收益**：业务 JSON 干净，失败场景可恢复。

#### LC-12 软删除与唯一索引冲突，删除审计不完整
- **位置**：`db/entities/sys-lowcode-design.entity.ts:15`、`db/entities/sys-lowcode-form.entity.ts:16`、`server/apis/lowcode/design/design.service.ts:90-96`、`server/apis/lowcode/design/design.service.ts:193-198`
- **问题**：`designKey` / `formKey` 是整表唯一索引，但创建/修改查重不区分 `isDelete`，软删除后无法重新使用同一标识；删除设计时 `nativeUpdate` 批量标记记录 `isDelete`，没有维护 `updateBy` / `updatedAt` 审计字段。
- **建议**：唯一索引改为与项目其它模块一致的 `(key, is_delete)` 组合唯一（或提供恢复功能），查重时区分未删除；批量软删记录时同步写入审计字段。
- **预期收益**：标识可复用、删除行为符合项目审计规范。

#### LC-13 设计器加载等待逻辑重复、首包耦合较重
- **位置**：`web/views/biz/lowcode/components/LowcodeDesignDrawer.vue:60-85`、`web/views/biz/lowcode/components/LowcodeFormDrawer.vue:50-62`、`web/views/biz/lowcode/components/LowcodeListDesignerPane.vue:39-50`、`web/main.ts:33-52`
- **问题**：多个抽屉/面板复制了 10 秒轮询等待设计器就绪的逻辑，轮询与超时处理分散；同时 `main.ts` 静态注册完整 `registerLowcodeFormWidgets`，而 `form-widgets/index.ts` 顶部静态引用了配置面板、上传字段、Element Plus 控件等设计期代码，低代码渲染器会进入首包。
- **建议**：抽出 `useDesignerLoader` / `waitDesigner` 共享逻辑；拆分「运行时轻量 renderer 注册」与「设计器重量组件/配置面板」，只在设计器打开时动态引入配置面板与上传/树编辑等代码。
- **预期收益**：减少重复代码，降低主包体积和设计器加载成本。

#### LC-14 表单设计能力重复：页面设计内嵌表单与独立表单未打通
- **位置**：`web/views/biz/lowcode/components/LowcodeDesignDrawer.vue:326-331`、`web/views/biz/lowcode/components/LowcodeFormDrawer.vue:277-279`、`db/entities/sys-lowcode-form.entity.ts`
- **问题**：页面设计仍然内嵌一套 `formSchema`，独立表单设计又是另一套可复用资源；同样一份表单要在两处分别设计，页面设计无法直接下拉复用 `sys_lowcode_form`。
- **建议**：让页面设计也能选择已有表单（复用表单设计），或明确区分两者（页面专属表单 vs 全局表单）并在 UI 上说明；后续可把页面表单也迁移到统一表单实体 + 版本。
- **预期收益**：减少重复建模，表单资产可跨页面/审批复用。
