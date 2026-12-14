# Orca Loop v4.2 轻量工程闭环指南

本目录是 `dsh-paper-workbench` 的 **Loop v4.2** 运行规范（在 Loop v4.1 基础上升级最大自治/最小 `needs_you`、合入 `dev` 直接关单与 Patch 发布快车道）。设计原则：**以 GitHub Issue / PR / CI 为业务真相源，本机工具只保留最小硬护栏**，让单角色会话控制在 20–40 轮内稳定闭环。

## 1. 固定拓扑与硬约束

- **目标仓库**：`github:qianxi-00/dsh-paper-workbench`（Orca repoId `0fb1cf81-9fa3-4b3a-b6f3-caf6af841f6f`），忽略隐藏的旧嵌套重复 repo。
- **6 个现有 Bot 槽位（职责严格分离）**：
  | 角色 | Orca Bot 名 | Bot ID | 核心职责 |
  | --- | --- | --- | --- |
  | Leader | `leader` | `a48e792a-ea6e-4e95-b1df-94d41693a724` | 并发与合并队列守卫、派发汇总、防重与熔断裁决（`open-ledger.md`/`LESSONS.md`）、Close 合并后清理与中文汇报 |
  | Open A | `open-a` | `f933d449-c7ac-4dea-9a15-13f5fa76f682` | 只读测试/可靠性视角：复现真实 Bug、并发/恢复/安全回归（拒绝空泛防御性单测建议） |
  | Open B | `open-b` | `27c9d588-01f7-4e4f-849a-60d176babe0f` | 只读需求/体验视角：用户流程、规格缺口、文档漂移、市场与安装体验 |
  | Close Dev | `close` | `cffc9f8c-1bf2-49b7-944a-3e95f91a6a47` | 在独立 worktree（`agent/...`）修根因、写可复现回归、提交 `Refs #N` PR（不改版本号/`CHANGELOG.md`）并追加 Close 教训 |
  | Close QA | `close-qa` | `a322e28f-d6c6-4f60-b2ed-ca4d9dc70b2a` | 在独立 worktree 独立验收 exact SHA/tree、6 矩阵 CI（同步 `dev` 新 SHA 须重验）与核心流程，给出明确 `PASS`/`FAIL`/`BLOCKED` |
  | Close Release | `close-release` | `9e1d7b00-520f-4b43-81c3-10fcbdd271ba` | `dev→test→prod→main` 晋升、发布列车更新版本/CHANGELOG、调用受信 `release.yml`（分级 canary→stable）、Patch/Minor/Major 正式版自动向市场提 PR |
- **统一模型与思考深度**：全部 6 Bot、Automation 及子 worker 统一锁定 `codex` + `xingchiapi/gpt-6.3-astra` + **`ultra`**。
- **并发硬顶（保护上游 10 并发上限）**：Loop 总并发会话硬限 **≤ 6**（留 4 槽给人工日常对话与重试）；**所有角色严禁嵌套拉起 subagent**。
- **每小时错峰双入口（`Asia/Shanghai`）**：
  - `loop-close`（`829dcef9-488b-4e54-95d4-63b7e03112a7`）：`0 * * * *`（每小时 `:00`）
  - `loop-open`（`fa4aaefb-1cdf-44d3-ac9a-1aecdf165e2f`）：`30 * * * *`（每小时 `:30`）
  - 每次触发新开 `leader` 会话（`--runs-in new`），绝不复用旧长会话。

## 2. 100 轮对话上限双保险

1. **代理层积极折叠**：`billion-context` 已为 `xingchiapi/gpt-6.3-astra` 显式配置 `200000` 折叠窗口与 3 个备用摘要模型（`workbuddy-ai` / `opencode-go` / `auto` 的 `deepseek-v4.1-flash`），优先在单会话内折叠早期轮次。
2. **引擎层 Checkpoint 换会话接力**：任何角色单次会话超过 **70 轮** 或遇到上游 `400` 100 轮限制时，立刻执行 `node scripts/loop/v4.mjs checkpoint ...` 把当前 `branch`/`sha`/`stage`/`summary`/`nextStep` 写入 sidecar 与 `<worktree>/.loop-checkpoint.json`，结束当前会话并由 Leader 新开 `ultra` 会话无缝续跑。

## 3. 轻量 CLI 入口

```text
node scripts/loop/v4.mjs status [--dir DIR] [--offline]
node scripts/loop/v4.mjs guard --role ROLE --round R --session ID [--worktree W] [--release]
node scripts/loop/v4.mjs claim --issue N --round R [--branch B] [--worktree W]
node scripts/loop/v4.mjs unclaim --issue N [--status DONE|RELEASED|BLOCKED] [--reason TEXT]
node scripts/loop/v4.mjs merge-lock --pr N --round R [--drift-count K] [--release] [--failed]
node scripts/loop/v4.mjs rework --issue N [--round R] [--reason TEXT] [--reset]
node scripts/loop/v4.mjs release-plan --current X.Y.Z [--commits-json FILE] [--files-json FILE] [--patches-since-minor N] [--min-patch-commits N] [--labels-json FILE]
node scripts/loop/v4.mjs checkpoint --key K --role ROLE --stage S --summary TEXT --next TEXT [--issue N] [--branch B] [--sha SHA] [--worktree W] [--turns N]
node scripts/loop/v4.mjs dedupe --fingerprint FP --title T [--issue N] [--round R]
node scripts/loop/v4.mjs env-check
node scripts/loop/v4.mjs release-verify --state FILE --phase canary|probe|stable|close

node scripts/loop/cleanup.mjs [--repo-root PATH] [--dir LOOP_STATE_DIR] [--apply] [--no-remote] [--branch B]
node scripts/loop/market.mjs --version X.Y.Z [--apply] [--skip-patch]
```

默认轻量状态目录为 `~/loop/dsh-paper-workbench/v4`（测试必须传临时 `--dir`，严禁污染真实状态目录）。`npm test` 与 `posttest` 通过 [run-tests.mjs](../../scripts/run-tests.mjs) 按 worker 独立临时目录并发执行（PR #88 提速改造）。

cleanup 的 dry-run 也会刷新 `origin` 引用；fetch 失败或缺少 `origin/dev` 时保留。清理要求 HEAD 已合入刷新后的 `origin/dev`、tracked 文件干净、匹配的 claim 全部为 `DONE`，且该工作区 checkpoint（如有）为 `DONE` / `COMPLETED` / `CLEANUP_READY`。detached 工作区还要求同一路径、精确 HEAD 的终态 Loop checkpoint。`ready-for-qa` 不表示任务完成。状态缺失、Bot chat 活跃性查询失败或 guard/chat 无法映射到工作区时保留并报告原因；无法映射的活跃专属 Bot/guard 会保守阻止本次全部 Loop 清理，不能仅凭 `leader` / `open-*` 角色名或 `botHome` 推断它们没有工作区执行能力。

独立 QA（`agent/qa-*`、`agent/qa<编号>*` 或 `close-qa` checkpoint）的同路径 checkpoint 必须全部为 `close-qa` 终态、精确匹配当前 HEAD，附着工作区还必须匹配当前分支。每条记录通过正整数 `issue` 精确关联同编号开发 claim：claim 必须 `DONE`、具有绝对工作区路径及 Loop 分支，该分支现有本地/远端引用均已合入刷新后的 `origin/dev`。缺记录、错 SHA、活动未知或未完成 claim 均保留；不能由“没有 claim/PR”推断完成。QA 分支本身若要删除，其现有本地/远端 tip 还须全部等于终态 checkpoint SHA；工作区移除后重新检查这些证据才删除分支。QA 保存 checkpoint 不覆盖开发 claim 的分支或归属，也不将 claim 状态改成 `DONE`。旧 QA 无法提供上述证据时继续保留，不自动补造终态。

同 session guard 重入仅允许原 role/round 一致的更新；提供已有绝对目录时绑定其真实路径，不增加槽位且仍检查并发上限，省略 `--worktree` 保留已有映射。非法路径、身份不一致或不合法外部并发数在写状态前拒绝。该绑定仅为显式映射，不能替未知执行角色证明全部访问路径；本轮未解决无路径 botHome 的全局保留。

guard 默认以 60 分钟 TTL 标记待核查记录，重入刷新心跳。回收还要求按精确原生 chat ID 查询得到 `done`；仍在运行、查询失败、身份不符、时间字段无效或无法映射的旧记录均继续占槽。在线 guard 将同仓工作区和专属 Bot home 中未登记的运行/未知 chat 与本地记录按 ID 去重计数，再计入外部 worker，硬顶仍为 6；活动快照不完整则拒绝新增。`status` 只读，`expiredSessionsCount` 是时间已过的数量，`reclaimableSessionsCount` 才是已确认空闲且可回收的数量。`--offline` 保留全部未知记录。cleanup 继续保护磁盘中尚未回收的 guard，并独立核查运行态和原有清理条件。

同仓库 Orca 行即使空闲，也必须具备绝对 path 映射；缺失时保留全部 Loop 清理目标。保留工作区时，同路径 checkpoint 及其按 issue 关联的开发 claim 所知 Loop 分支一并保留，未终态或陈旧 SHA 不能削弱引用保护；这些关联信息不放宽上述删除资格。未跟踪用户文件仍由普通 worktree 移除拒绝保护；不会 force 删除或清理失败后回退。

apply 在每次移除前重新核验。只对已登记工作区调用无 force 的 `orca worktree rm`，其失败后不再尝试 Git 删除或 prune。`executed.worktreeResults` 记录命令及执行前后目录、`.git`、Git 和 Orca 登记状态；查询失败或快照 path 映射不完整以 `null` 表示未知。出现部分失败即停止后续分支删除，CLI 返回非零；目录残留和 `Permission denied` 均不能证明“没有影响”。

无路径 guard 与活跃 Bot home 仍全局保留。当前未取得绑定当前进程与原生 session/Bot 的正式认证证据；session 参数、环境变量、Bot 成员关系、`self` 与 `status` 的 resolved caller 均不授予缩小保护的权限。显式 `--native-session` 请求在写状态前拒绝，既有或手工构造的 `nativeBinding` 也只会触发全局保留，不能解除保护。全局自锁与真实历史 QA 进入回收计划仍未完成，需要单独验收。

清理额外要求目录创建/修改时间均至少经过 30 分钟，无法取证或未来时间则保留；开放 PR 用 GitHub REST 全部分页核验，失败/形状不完整则保留所有候选。干净且精确 HEAD 已合入的已登记 Loop 分支工作区，只有在没有关联 claim、checkpoint、已知 Issue 提示或本地 checkpoint 文件时才按无历史记录回收；已知任务继续执行原终态、关联与精确 SHA 规则。每次工作区/分支删除前重读活动、归属、远端和开放 PR，任一删除失败停止后续分支删除。

## 4. 严格合并队列、合 dev 关单、最大自治、熔断与自动清理

- **严格 `dev` 合并队列与发布优先权**：`dev` 分支保护开启 `strict: true`；普通 Close PR **严禁**修改 `package.json` 版本号或 `CHANGELOG.md`。合入 `dev` 前必须经 `v4.mjs merge-lock` 串行拿锁（30 分钟自动过期）：发布准备 PR（`chore(release): prepare X.Y.Z` / `agent/release*`）享有 `dev` 队头最高插队优先权，合入后直接推进 `dev → test → prod → release.yml`；文本冲突打回 `close`；无冲突同步 `origin/dev` 后必须重跑 6/6 CI 并由 `close-qa` 复验新 SHA；`driftCount >= 2` 授予 `priorityMerge` 防饿死优先权直至合入。
- **先清积压再领新单**：除发布准备 PR 队头优先外，每轮 Close 先核查目标为 `dev` 的开放 PR；存在积压时，先把最老开放 PR 同步最新 `origin/dev`、解决冲突、复验精确新 SHA，等 6/6 CI 全绿及独立 `close-qa` 通过后，由 Leader 持锁合入 `dev` 并关单收口。清完旧 PR 积压前禁止认领新 Issue。
- **唯一合入互斥与历史收口**：`dev` 串行合入唯一互斥机制是 `v4.mjs merge-lock`（30m TTL）；禁止 `WAIT_PRxxx_TERMINAL` / `WAIT_ISSUE_TERMINAL` / `SUCCESSOR_REGISTRATION` 跨 chat 前序等待回邮链，不得等待停滞旧 chat 接力。无新 PR 需合入的历史修复核验，独立 QA `PASS` 后当场贴 `fixed-in-dev`、执行 `gh issue close <N>`、`v4.mjs unclaim --issue <N> --status DONE` 并将 Orca item 标 `done`，不排队等其他 PR。
- **合入 `dev` 直接关单 & `fixed-in-dev` 追踪**：PR 正文只写 `Refs #<N>`（禁止合入前用 `Fixes`/`Closes` 自动关单）；经独立 QA 与 6 矩阵 CI 合入 `dev` 后由 Leader 打 `fixed-in-dev` 标签并**立即执行 `gh issue close <N>` 关闭 Issue**（保留 `fixed-in-dev` 供发布列车生成 CHANGELOG，并在 `verify-close` 通过后补记正式发布版本）。Open 去重同时核查已关闭但带 `fixed-in-dev` 的近期 Issue。
- **最大自治 & 最小 `needs_you`**：常规决策与内部交接由 Bot 自主决断并标 `done` 回邮（禁止用 `needs_you` 做内部交接）。遇临时报错或上游安全检查误拦时，改写纯中性工程表述在新会话自动重试最多 **3 次**，仍失败记 `DEFERRED`/`INCOMPLETE` 不打扰用户；仅允许三类真阻塞触发 `needs_you`：(a) 缺失/过期外部凭据或跨仓权限；(b) 不可逆高风险或需放宽安全门禁的变更；(c) 经 3 次重试仍必须本机人工 GUI 交互的外部依赖。
- **三类熔断红线**：
  1. 单 Issue 返工 `v4.mjs rework` 累计 **≥ 3** 次自动熔断、`claims[N]` 置 `BLOCKED`，打 `needs-human` 标签交人工；
  2. `dev` 基线变红时立即冻结普通合入，优先修复 `dev`；
  3. `release.yml` / canary / `NPM_TOKEN` 故障时暂停发布并告警，**严禁改动现有 npm `latest`**。
- **工作记忆与自动清理**：Open 读写 [open-ledger.md](../memory/open-ledger.md)（写入 `agent/loop-memory` 每日汇总提 PR 合入 `dev`）；Close 教训写入 [LESSONS.md](../memory/LESSONS.md)（`Seen ≥ 3` 晋升入根 [AGENTS.md](../../AGENTS.md)）。Close PR 合并后 Leader 立即执行 `cleanup.mjs --apply`；未合并分支、非 Loop 前缀分支、活跃 worker 目录及含未提交改动的脏 worktree 绝不硬删并置顶告警。
- **Windows 代理卫生**：访问 GitHub / npm 遇 HTTP/2 或 TLS 抖动时，PowerShell 使用 `$env:GODEBUG='http2client=0'`，`git` 可用 `-c http.sslBackend=openssl`，瞬时失败重试 3–5 次。

## 5. 分级发布列车与插件市场接缝

- 发布核心门禁继续由受保护的 [release.yml](../../.github/workflows/release.yml) 与 [release-candidate-cli.mjs](../../scripts/release-candidate-cli.mjs) 守护（`release-qa` / `release` 双环境签名 + 6 矩阵 CI + canary 探针 + 不可变 tag/integrity）。
- 发布级别由 `node scripts/loop/v4.mjs release-plan`（须传入 `origin/prod..origin/dev` 变更文件清单 `--files-json`）统一判定，且**版本号与 `CHANGELOG.md` 仅在发布列车调度时更新**；纯内部文档/CI/Loop 改动不触发空版本发布：
  - **Patch（`2.1.x`）**：存在可发布包改动且累计 **≥ 2 条**可发布提交（或含 `release:patch` 紧急热修标签），无 `feat:`、自上次 Minor 累计 `< 5` 个 Patch 且无 `release:minor` 标签 → **2 小时** canary（探针最大间隔 **`75m`**），`verify-close` 通过后同样自动执行 `market.mjs --version X.Y.Z --apply` 提插件市场更新 PR；
  - **Minor（`2.2.0`）**：存在可发布包改动且满足任一条件（提交含 `feat:`、累计 `>= 5` 个 Patch、或含 `release:minor` 标签）→ **24 小时** canary（探针最大间隔 **`135m`**），`stable` + `main` + `verify-close` 同步核验通过后由 `close-release` 执行 `market.mjs --version X.Y.Z --apply` 自动向 **Awesome DSH Plugin** 提更新 PR（缺跨仓权限退化为 compare URL）并跑 `distribution:check` 与 Bruce ≥ 5 stars 探测。
