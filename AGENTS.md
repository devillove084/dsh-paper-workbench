# AGENTS.md — dsh-paper-workbench 工程指南

本文件约束本仓库的开发、验证与交接。先按任务定位源码，再读取对应契约；当前行为以源码和可复现的验证结果为依据。版本、依赖和脚本入口以 [package.json](package.json) 为准，发布沿革查 [CHANGELOG.md](CHANGELOG.md)。旧契约中的机器路径、协作记录和验收快照属于历史材料。

本文件管理插件仓库；[论文工作区 AGENTS 模板](assets/workspace-skills/AGENTS.md) 和 [配套技能模板](assets/workspace-skills/) 是插件部署给论文 Agent 的材料，两者职责不同。开发资料统一放在 [agent-docs](agent-docs/README.md)，随 Git 同步；若手中只有不含该目录的 npm 安装包，按对应分支或 tag 从 [源码仓库](https://github.com/qianxi-00/dsh-paper-workbench) 查阅。

## 1. 开工与交付

1. 确认实际工作目录、Git 分支和未提交修改；保留用户已有改动。机器路径、DSH 安装目录、profile 和论文库位置从当前环境确认。
2. 根据下表读入口、共享函数及其调用方，明确本次涉及的数据、会话和后台任务。修改前能说明触发条件、当前行为与预期行为。
3. 在最小共享路径上修改，匹配现有风格；复用已有能力，不附带重构。新增逻辑要有适当的可运行验证，文档改动核对事实、路径和命令。
4. 交付前检查最终 diff、验证退出码及跳过项；说明改了什么、依据是什么、哪些场景尚未验证。磁盘改动、自动化通过和宿主真机生效分别报告。

## 2. 项目边界

- **零 npm 依赖、零构建**：服务端使用 Node 内置模块；宿主客户端使用 DSH 注入的 React；阅读器使用原生 ES/DOM 和本地 KaTeX。PDF 操作由 Python + PyMuPDF 子进程完成。新增能力优先沿用这些边界。
- **原生会话**：右栏由 `sessions.retain()`、精确的 `SessionProvider` 引用和 `conversation.content` Factory 组成。模型、工具卡片、权限、上传、排队与停止交给宿主。接口缺失时展示能力诊断，不用自绘聊天冒充原生组件。
- **翻译隔离**：段落、章节、全文、标题和划词翻译使用独立 AI 通道，不写入 Agent 聊天历史。持久译文进入插件数据层；划词翻译不写段落译文缓存。保留独立调试模式的兼容聊天路径，不将它接到原生会话界面。
- **作用域隔离**：工作台对话和宿主会话一一关联。论文范围只注入目标 Agent，论文标题、正文和附件作为用户引用材料处理，使用 `interpolate: false`。
- **能力降级**：SQLite 不可用时使用同契约 JSON 引擎；模型、原生会话和云端服务分别按实际可用性工作。没有模型或 OCR 配置时应明确缺失能力，不承诺所有功能可用。

## 3. 按任务阅读

按任务范围选读下表；修改接口、模型或共享路径时，连同对应调用方和测试一起读。

| 修改范围 | 主要源码 | 契约与验证入口 |
| --- | --- | --- |
| 宿主加载、服务注入、RPC、SSE、认证 | [index.js](lib/index.js)、[server.js](lib/server.js)、[sse.js](lib/sse.js) | [v3](docs/v3-contracts.md)、[原生契约](docs/v8-native-session.md)；[认证测试](scripts/test-host-auth.mjs)、[安全测试](scripts/test-safety.mjs) |
| 原生会话、工作区、论文作用域 | [client.js](lib/client.js)、[conv.js](lib/conv.js)、[session.js](lib/session.js)、[paper-context.js](lib/paper-context.js) | [原生契约](docs/v8-native-session.md)；[作用域测试](scripts/test-paper-context.mjs)、[原生集成夹具](scripts/test-native-workbench.mjs) |
| 阅读器、选区、标注、PDF 交互 | [app.js](assets/app/app.js)、[样式](assets/app/style.css)、[页面壳](assets/app/index.html) | [使用指南](docs/guide.md)；[阅读桥测试](scripts/test-reader-bridge.mjs)、[标注与 UI 测试](scripts/test-annotations-and-ui.mjs) |
| 文献入库、配置、文件、数据库与迁移 | [store.js](lib/store.js)、[db.js](lib/db.js)、[db-backend.js](lib/db-backend.js)、[PG](lib/db-pg.js)、[MySQL](lib/db-mysql.js) | [v3](docs/v3-contracts.md)；[存储测试](scripts/test-store.mjs)、[数据库测试](scripts/test-db.mjs)、[协议与迁移测试](scripts/test-db-drivers.mjs) |
| PDF 提取、文档、目录、配图 | [pdf.js](lib/pdf.js)、[pdf_tool.py](assets/pdf_tool.py)、[doc.js](lib/doc.js)、[figures.js](lib/figures.js) | [v2](docs/v2-contracts.md)；[文档测试](scripts/test-doc.mjs)、[目录测试](scripts/test-toc-structure.mjs)、[PDF 质量测试](scripts/test-pdf-quality.py) |
| 云端 OCR、版面、坐标、归档、离线重建 | [ocr.js](lib/ocr.js)、[layout.js](lib/layout.js)、[layout-ir.js](lib/layout-ir.js)、[表格](lib/layout-table.js)、[归档](lib/layout-archive.js) | [v4](docs/v4-layout.md)、[v7](docs/v7-quality.md)、[质量评测说明](docs/quality/README.md)；[IR 测试](scripts/test-layout-ir.mjs)、[批次与恢复测试](scripts/test-layout.mjs) |
| 翻译、并发、恢复、自检与日志 | [ai.js](lib/ai.js)、[translate-jobs.js](lib/translate-jobs.js)、[review.js](lib/review.js)、[jobs.js](lib/jobs.js) | [v2](docs/v2-contracts.md)、[v3](docs/v3-contracts.md)；[AI 测试](scripts/test-ai.mjs)、[翻译任务测试](scripts/test-translate-jobs.mjs) |
| 中文版 PDF 与补译任务 | [zhpdf.js](lib/zhpdf.js)、[zhpdf-jobs.js](lib/zhpdf-jobs.js)、[pdf_tool.py](assets/pdf_tool.py) | [v6](docs/v6-zhpdf.md)；[生成测试](scripts/test-zhpdf.mjs)、[持久任务测试](scripts/test-zhpdf-jobs.mjs) |
| 讲解、Agent 工具、工作区技能、Obsidian | [explain.js](lib/explain.js)、[tools.js](lib/tools.js)、[workspace-skills.js](lib/workspace-skills.js)、[obsidian.js](lib/obsidian.js) | [工作区模板](assets/workspace-skills/)；[讲解与技能测试](scripts/test-explain-skills.mjs)、[Obsidian 测试](scripts/test-obsidian.mjs) |
| 检索、订阅、代理与浏览历史 | [arxiv.js](lib/arxiv.js)、[net.js](lib/net.js)、[history.js](lib/history.js) | [检索分页测试](scripts/test-search-pagination.mjs)、[代理测试](scripts/test-net-proxy.mjs)、[历史测试](scripts/test-browse-history.mjs)、[缓存安全测试](scripts/test-feed-cache-security.mjs) |
| 安装、自检、维护与发布 | [安装器](scripts/install-agent.mjs)、[自检核心](lib/doctor.js)、[发布控制器](scripts/release-candidate.mjs)、[Actions 清理](scripts/cleanup-actions.mjs)、[文库审计](scripts/audit-library.mjs) | [CI](.github/workflows/ci.yml)、[发布流水线](.github/workflows/release.yml)、[定时清理](.github/workflows/cleanup-actions.yml)；[安装测试](scripts/test-install-agent.mjs)、[发布安全测试](scripts/test-release-safety.mjs)、[保留测试](scripts/test-actions-retention.mjs) |
| Loop v4 闭环、记忆、清理与市场 PR | [轻量引擎](scripts/loop/v4.mjs)、[环境边界](scripts/loop/env.mjs)、[自动清理](scripts/loop/cleanup.mjs)、[市场 PR](scripts/loop/market.mjs) | [Loop 指南](agent-docs/loop/README.md)、[Open 防重账本](agent-docs/memory/open-ledger.md)、[工程教训库](agent-docs/memory/LESSONS.md)；[Loop v4 测试](scripts/test-loop-v4.mjs)、[环境测试](scripts/test-loop-env.mjs)、[发布接缝测试](scripts/test-loop-release.mjs) |

## 4. 状态、身份与持久化

| 身份或状态 | 归属与维护要求 |
| --- | --- |
| `paperId` | 文献库记录；本地默认 link，在线下载和上传使用 copy。入库按路径、内容 hash、arXiv ID、DOI 等查重；删除先进入回收站。 |
| `c-*` / `sessionId` | 工作台对话保存论文关联和权威宿主会话 ID，新会话通常为 `pb-conv-*`，保留已有历史 ID。切换阅读论文不自动切换或新建对话。 |
| 阅读定位 | 论文、页、节、`blockId`、revision；只允许指向对话已关联论文。块失效或 revision 不符时退回请求页，不猜相近块。 |
| 段落 / 标题 hash | 16 位 SHA-1 内容键。段落按 kind 和归一化文本计算，保留正文大小写，不包含页码和顺序；标题折叠大小写，译文标题键加 `t:`。 |
| `blockId` / revision | 前者定位版面块，后者标识版面版本；与译文内容键分开维护。文字修正可能改变译文键，重建不模糊搬迁旧译文。 |
| 后台任务 | 每篇翻译或中文 PDF 有自己的持久记录、阶段和控制器；界面订阅不是任务所有权。 |

- 默认数据目录为用户主目录下的 `.dsh/paper-workbench`，可由 `DSH_PAPER_WORKBENCH_DATA` 覆盖。该变量必须在导入存储模块之前设置，模块求值后目录已固定。
- 配置、索引、元信息、文档和 UI 状态等由文件层管理；译文、任务事件、自检、富标注和研读笔记由统一数据库后端管理。SQLite/JSON/PG/MySQL 保持业务契约一致，修改一层时核对全部适配器及迁移路径。
- 保留原子写与串行读改写；索引、配置、会话和 UI 的共享队列需跨模块重载生效。译文并发落盘用 `mergeTrans` 增量合并，完整替换另走显式快照接口。
- 持久化 JSON 的读改写必须区分 `ENOENT` 合法初始化与真实读取、解析错误；后者在写入前拒绝，保全原文件字节。保留既定的只读降级及首次迁移语义，不将读取失败当作空库继续覆盖。
- 权威状态已提交后，下游镜像失败必须明确报告 `partial` / `committed`、已提交范围及可重试方式，不能静默成功或宣称整体回滚。
- 文档缓存涉及 PDF 指纹、目录指纹、解析 build、layout revision 和标注锚点版本；版面正常读取仍有 size/mtime 判定，不能据“保存过 hash”推断所有缓存均做内容校验。旧模型降级返回时保留 `stale` 信息。
- 标注只在原文摘录全篇唯一、目标身份也唯一时自动迁移；重复、失踪和译文标注进入 `annotationReview`。保留最早已知旧 revision，不猜测覆盖。
- Obsidian 按整张卡片串行读改写，保留未知 frontmatter、注释、换行和未受管内容，写前备份。工作区技能只更新受管 marker 区和模板文件，保留用户在 marker 外的指令。

## 5. 子系统契约

### 原生会话与阅读桥

- `sessions.retain()` 返回的精确 reference 就绪后才能挂载 `SessionProvider`；切换、收起和卸载执行幂等 `release()`，不调用后台 Agent 取消。
- 快捷提交经 `session.prepare`、作用域设置和 session 选择后才发送。`beginSubmission` 与原生 `prompt` 使用同一 requestId，失败清理乐观提交，不自动重发可能已接收的提问。
- 系统提示词服务先尝试 `agentPresets.serviceFor(agent, 'systemPrompt')`，再尝试 `agent.ctx.get('systemPrompt')`；组装时严格检查 `assembly?.scope === agent`，并处理 Agent 创建、释放与宿主卸载。
- `postMessage` 两侧校验来源窗口、同源、`__pb === true`、`v === 2` 和消息类型白名单。generation / selectionVersion 是宿主异步选择与提交保护，不是所有消息自带的协议字段；跨 await 后继续核对论文、对话和目标 session。
- 原生文件上传 receipt 只交给对应 session；超长选段完整保留，由现有流程选择全文或附件。读图、裁剪、切论文等异步结果按 `openSeq` 和论文 ID 丢弃旧结果。

### 翻译与讲解

- 持久翻译按同节分批、文档 FIFO 派发；配置并发范围 1–100，默认 10。遇限流退避并缩小活动窗口，连续成功后逐步恢复；保留截断增额重试、JSON 提取和逐段兜底。
- 一篇论文同一时刻只运行一个持久翻译。页面断连和 `/translate/follow` 取消只退订；显式暂停才 abort。普通翻译冷启动由 running 转 paused，继续时只补缺译并保留原 scope。
- 划词翻译附所在段上下文消歧，不覆盖整段译文。翻译质量自检是静态规则加可选 LLM 审校；模型失败保留静态结果并报告降级。
- `paper_explain` 先组织焦点、全文和周围图表公式，再解析命中图片；默认预算 120000 字符，按优先级裁剪并显式报告 truncated。选区清洗恢复 `data-tex`，去除工具、另一语言侧和批注标签，保持公式源码。

### PDF、版面与中文版

- Python 桥使用 JSON 协议、超时、输出上限和取消控制；解释器先取配置，再探测环境候选。双栏、旋转、cropbox、跨页和数学 span 改动必须验证，坐标统一到渲染后的 PDF pt，避免对 PDF 行再次旋转。
- 版面 IR 是确定性纯构建器，汇合云端结构与本地 PDF 行证据。每行有唯一归属或带理由排除；保留 sourceBlocks、candidates、行账和图注关系。表格 HTML 转为数据网格，算法保留行与缩进。
- 云端批次先检查实际页数、唯一页号和范围，再更新断点。partial 保留远端 jobId 与完成页，尽量续拉而非重传；远端提交成功但 jobId 未落盘仍有重复提交窗口，不能承诺 exactly-once。
- raw 按 SHA-256 不可变归档并在读取时校验；输入与 revision 不原地覆盖，先写证据再原子切 current 指针。兼容投影失败不撤销权威版本，清除当前版面不删历史证据。
- 发布接受 `passed` 和 `needs_review`，拒绝 `failed`；blocking / informational 是问题分类，blocking 计数本身不是发布硬门槛。行守恒只证明证据归属，不等于文字和排版正确。
- 中文 PDF 按原文行框覆盖，不做自由重排；缺译、定位不唯一或无法完整写回就停止。body/heading/caption/list/footnote 需译文，作者行、公式、图片、表格和算法保留；目录标题另计覆盖。
- 中文 PDF 先暂存，要求写入块数等于预期、skipped 为 0、产物有效，并在生成前后检查源、文档和译文。全部通过才替换，记录保存失败回滚，回滚失败保留备份。其 running 任务启动后可恢复，与普通翻译重启暂停不同；显式 paused 等继续。

### 检索、历史与代理

- 分页 cursor 绑定查询、来源和批量大小；两源独立推进，失败源保留重试位置并返回部分失败原因。检索限流、礼貌队列及重试策略按当前分支源码核对；本地未合入修复与远端已发布行为的差别见 [项目状态](agent-docs/memory/project-state.md)，不得将工作分支能力写成稳定版保证。
- 未入库的检索与订阅结果不落盘；浏览历史仅保留有界的最小书目信息，拒绝凭据 URL，去掉 query/hash，并以 DOI/arXiv/url/paperId 别名去重。
- 网络统一走代理适配层，支持 auto/custom/direct、环境变量与系统代理。保留 loopback 绕过、跨源重定向移除凭据、TLS 校验、超时与取消；错误中脱敏代理认证信息。

## 6. 安全与用户数据

- DSH 路由的第一道边界是 `connection.requestRejection(req)`：仅 `undefined` 放行；401/403 保留，服务缺失、异常或其他拒绝值返回 503，在读取 body 前拒绝。Host/Origin 检查是额外边界，不能替代宿主认证。
- HTTP handler 保持 loopback Host、有 Origin 时为 HTTP loopback、Sec-Fetch-Site 约束、body 上限和静态路径防穿越。保留 GET/HEAD、PDF Range 和同 reqId 流取消的并发语义。
- 论文 ID 经 `store.assertId` 校验，当前模式为 `/^[a-z0-9][a-z0-9._-]{0,79}$/`；其他路径按所属根目录及必要的真实路径边界检查。RPC 元信息更新维持白名单，禁止借元信息重定向源文件或知识库路径。
- 外部 HTML 先解析为纯数据再安全渲染；凭据不进入源码、测试、日志、归档或前端配置。错误使用可操作的中文，代码标识符使用清晰英文，不向用户暴露裸堆栈。
- 测试、假模型和样本生成只使用临时库。真实云端处理、文库修复、数据库导入迁移在用户任务授权范围执行；先检查备份与恢复路径。外部数据库的连接测试会创建并删除探针表，不能当作纯只读查询。

## 7. 验证与本机调试

**先隔离数据，再运行命令。** 以下环境变量在导入前设置；空 OCR token 避免常规回归触发真实上传，合成样本开关用于可重复的 PDF 验证。

PowerShell：

```powershell
$env:DSH_PAPER_WORKBENCH_DATA = Join-Path $env:TEMP ("pb-test-" + [guid]::NewGuid().ToString("N"))
$env:PYTHONUTF8 = "1"
$env:PB_FORCE_SYNTH_SAMPLE = "1"
$env:PADDLE_OCR_TOKEN = ""
npm test
```

Bash（Windows 下由 Node 生成工具可识别的临时目录路径）：

```bash
export DSH_PAPER_WORKBENCH_DATA="$(node -e 'const o=require("node:os"),p=require("node:path"),c=require("node:crypto");process.stdout.write(p.join(o.tmpdir(),"pb-test-"+c.randomUUID()))')"
export PYTHONUTF8=1 PB_FORCE_SYNTH_SAMPLE=1 PADDLE_OCR_TOKEN=
npm test
```

- `npm test` 与 `posttest` 均通过 [run-tests.mjs](scripts/run-tests.mjs) 按独立临时数据目录并发隔离执行（PR #88 提速改造，支持 `--serial` / `--concurrency N`），内置了 Loop 引擎/环境/发布接缝回归（`test-loop-v4`、`test-loop-env`、`test-loop-release`），并会自动执行 `posttest`（含 `test-distribution`、`test-zhpdf-jobs`、`test-batch-layout`）；不维护易过期的测试套件总数。按改动先跑对应脚本，相关检查通过后再按范围跑全套。运行 Loop 脚本测试必须传入临时 `--dir`，严禁污染默认运行态目录 `~/loop/dsh-paper-workbench/v4`。
- 环境诊断用 `npm run doctor`；独立假模型调试用 `npm run dev:mock`。后者仅在未显式配置数据目录时默认使用临时库，启动前仍检查 `DSH_PAPER_WORKBENCH_DATA`。独立服务器不证明 DSH 认证与原生会话接入成功。
- 全套中部分 arXiv/OpenAlex 用例会联网，失败可能记 SKIP；真实 OCR、真实 Vault 和本机论文样本也可能跳过。逐项阅读跳过原因，不将 exit 0 等同于所有外部能力已验收。
- 原生会话测试使用假宿主/轻量 DOM，数据库协议测试使用模拟服务；Python 质量测试真实执行 PyMuPDF，但主要使用合成 PDF。当前宿主 Factory、真实上传回执、模型附件、实际数据库及云版面分别需要对应环境验证。
- 真实论文质量评测按 [质量评测说明](docs/quality/README.md) 和 [gold schema](docs/quality/gold-schema.md) 区分 fixture 与人工 gold；未完成人工标注前，不报告真实字符召回率、表格质量等验收分数。
- 文库维护先用 `npm run library:audit` 做默认离线只读审计；`--rebuild`、批量云版面及其他 `--apply` 会改变数据或产生云调用，执行前读对应脚本参数、备份和中断恢复逻辑。离线修复缺证据时报告 needs-cloud，不自动调用付费服务。

## 8. Agent 资料、计划与交接

协作资料统一维护在 [agent-docs](agent-docs/README.md)，纳入 Git 并随开发分支同步到远端。会话开始先读目录入口与 [项目状态](agent-docs/memory/project-state.md)，按任务选读详细资料。

| 分类 | 入口与用途 |
| --- | --- |
| memory | [架构与源码索引](agent-docs/memory/architecture.md)、[项目状态与证据](agent-docs/memory/project-state.md)、[Open 防重账本](agent-docs/memory/open-ledger.md)、[工程教训库](agent-docs/memory/LESSONS.md)：稳定架构、当前基线、防重与持续演进教训 |
| loop | [Loop v4.2 指南](agent-docs/loop/README.md)、[Leader 手册](agent-docs/loop/leader.md)、[运维速查](agent-docs/loop/operations.md)：6 Bot 角色契约、并发与合并队列守卫、100 轮双保险、分级灰度与市场 PR 流程 |
| plans | [计划规则](agent-docs/plans/README.md)：多步骤工作的范围、依赖、方案与验收 |
| tasks | [任务规则](agent-docs/tasks/README.md)、[维护 backlog](agent-docs/tasks/2026-11-20-maintenance-backlog.md)：状态、阻塞、下一步、验证与交付证据 |
| handoffs | [交接规则](agent-docs/handoffs/README.md)、[接手快照](agent-docs/handoffs/2026-11-20-project-onboarding.md)：历史及跨会话接手入口 |
| operations | [仓库、市场与发布运维](agent-docs/operations/release-and-distribution.md)：远端目录、收录渠道、CI/CD、打包和安装部署 |

- **工作记忆闭环**：`open-a`/`open-b` 启动前必读 [open-ledger.md](agent-docs/memory/open-ledger.md) 与 [LESSONS.md](agent-docs/memory/LESSONS.md)（同时查看 `dev` 与固定滚动分支 `agent/loop-memory`）。Close 教训随业务 PR 一并合入 `dev`；Open 账本每轮写入 `agent/loop-memory`，由 `leader` 每日汇总提一次 PR 合入 `dev`（避免每轮 Open 刷爆 6 矩阵 CI）。同一根因在 `LESSONS.md` 累计出现 **≥ 3 次**时，由 `leader` 提 PR 晋升为本文件硬规则。
- 跨会话或多阶段工作记录计划和任务；简单修改可补现有条目。稳定文件用固定名称，阶段记录用 `YYYY-MM-DD-topic.md`。完成时补命令、退出码、跳过项和交付位置；修复后更新当前状态。
- 事实、静态推断和待验证项分开，注明日期、分支/提交及来源。根指南保留约束与入口，详细事实只在对应文档维护，避免重复和历史堆积。
- 旧 [docs/plans](docs/plans/) 保留历史入口，新计划放新目录；接口契约仍归 docs，用户指南和 CHANGELOG 保持各自职责。不得把本目录自动部署进论文工作区。
- 只保存可公开资料，不存凭据、聊天全文、论文正文、文库备份、日志转储或临时产物；文档路径优先使用仓库相对路径或 `~` 脱敏写法。当前 npm 白名单不含本目录，Git 同步与 npm 打包分别核对；源码安装仍可能带入这些公开文件。

## 9. 宿主加载、Git、市场与发布

- 查明插件通过 link 还是 copy 安装，确认运行进程实际加载的目录。静态阅读器文件通常刷新视图即可生效；服务端和客户端模块需重新加载 bundle 或重启宿主，再在现有 DSH 地址验证。
- 兼容依据是当前公开服务接口与能力检测。可选服务缺席时走已有 fallback，宿主认证缺席时拒绝访问；涉及 DSH API 先核对当前版本文档，不从仓库路径推断宿主安装布局。
- 核心分支为 `dev`、`test`、`prod`、`main`，合并方向 `dev → test → prod → main`；`main` 展示稳定发布。日常从 dev 开临时 `agent/<topic>`，不直接向 test/prod/main 提交。提交前核对身份 `Qian Xi <1964055097@qq.com>`，使用语义化前缀说明目的或根因。
- **Loop v4.2 自动迭代闭环**：由 Orca 两个每小时错峰定时入口（`loop-close` `0 * * * *` 每小时 `:00`、`loop-open` `30 * * * *` 每小时 `:30`，`Asia/Shanghai`，每次新开会话）驱动 6 个固定 Bot 槽位（`leader` / `open-a` / `open-b` / `close` / `close-qa` / `close-release`），详细操作见 [Loop v4.2 指南](agent-docs/loop/README.md)。
  - **模型、思考与并发硬约束**：所有 Bot、定时入口与子 worker 统一锁定 `codex` + `xingchiapi/gpt-6.3-astra` + **`ultra`**；针对上游 10 并发限制，[v4.mjs](scripts/loop/v4.mjs) 将 Loop 总并发硬限在 **≤ 6**（留 4 槽给人工日常与重试），**全面禁止角色内部嵌套拉起 subagent**。
  - **100 轮上限双保险**：代理层 `billion-context` 为 `xingchiapi/gpt-6.3-astra` 显式配置 `200000` 积极折叠窗口与 3 个备用摘要目标；引擎层支持在接近 70 轮或撞上游 `400` 限制时执行 `v4.mjs checkpoint` 落盘交接，由新 `ultra` 会话无缝续跑。
  - **严格 `dev` 合并队列、发布快车道与防饿死**：`dev` 分支保护开启 `strict: true`（Require branches to be up to date）；普通 Close PR **严禁**修改 `package.json` 版本号或 `CHANGELOG.md`（仅在发布列车调度时更新）。合入 `dev` 前必须通过 `v4.mjs merge-lock` 获取串行合并锁（30 分钟自动过期）：发布准备 PR（`chore(release): prepare X.Y.Z` / `agent/release*`）享有 `dev` 队列最高插队优先权，合入后立即推进 `dev → test → prod → release.yml`，不排在普通业务 PR 队尾；遇文本冲突直接打回 `close` 返工；干净同步 `origin/dev` 后必须重跑 6/6 CI 并由 `close-qa` 复验；累计漂移 `driftCount >= 2` 授予 `priorityMerge` 优先合入权直至完成合入。
  - **先清积压再领新单**：除发布准备 PR 队头优先外，每轮 Close 先核查目标为 `dev` 的开放 PR；存在积压时，先把最老开放 PR 同步最新 `origin/dev`、解决冲突、复验精确新 SHA，等 6/6 CI 全绿及独立 `close-qa` 通过后，由 Leader 持锁合入 `dev` 并关单收口。清完旧 PR 积压前禁止认领新 Issue。
  - **唯一合入互斥与历史收口**：`dev` 串行合入唯一互斥机制是 `v4.mjs merge-lock`（30m TTL）；禁止 `WAIT_PRxxx_TERMINAL` / `WAIT_ISSUE_TERMINAL` / `SUCCESSOR_REGISTRATION` 跨 chat 前序等待回邮链，不得等待停滞旧 chat 接力。无新 PR 需合入的历史修复核验，独立 QA `PASS` 后当场贴 `fixed-in-dev`、执行 `gh issue close <N>`、`v4.mjs unclaim --issue <N> --status DONE` 并将 Orca item 标 `done`，不排队等其他 PR。
  - **合 `dev` 即关单与 `fixed-in-dev` 追踪**：Close PR 正文仅写 `Refs #<N>`（禁止用 `Fixes`/`Closes` 在合入前自动关单）；经独立 QA 与 6 矩阵 CI 合入 `dev` 后由 `leader` 立即打 `fixed-in-dev` 标签并执行 `gh issue close <N>` 关闭 Issue（保留 `fixed-in-dev` 供发布列车生成 CHANGELOG，并在 `verify-close` 通过后补记正式发布版本）；Open 去重须同时核查已关闭但带 `fixed-in-dev` 的近期 Issue。
  - **最小 `needs_you` 自治与自动重试**：例行决策与内部交接由 Bot 自主决断并标记 `done` 回邮（严禁用 `needs_you` 做内部交接）。遇临时报错或上游安全检查（`cyber_policy`/`safety check`）拦截时，改写纯中性工程表述在新会话自动重试最多 **3 次**，3 次仍失败则 `DEFERRED`/顺延不打扰用户；仅允许三类真阻塞触发 `needs_you`：(a) 缺失/过期外部凭据或跨仓权限；(b) 不可逆高风险或需放宽安全门禁的变更；(c) 经 3 次重试仍必须本机人工 GUI 交互的外部依赖。
  - **熔断红线**：单 Issue 返工 `v4.mjs rework` 累计 **≥ 3** 次自动熔断并标记 `needs-human`（停止自动认领）；`dev` 基线变红时立即冻结普通合入并优先修复；`release.yml` / canary / `NPM_TOKEN` 故障时暂停发布并告警，**严禁改动现有 npm `latest`**。
  - **自动清理安全红线**：Close PR 合并后由 `leader` 自动执行 [cleanup.mjs](scripts/loop/cleanup.mjs) 清理已合并 Loop worktree、本地/远端分支并回收退出态 Orca worker，每日巡检扫尾。**严禁硬删**未合并分支、非 Loop 前缀（非 `agent/` / `qianxi-00/loop-`）分支、活跃 worker 占用目录或含未提交源码改动的脏 worktree（一律跳过并置顶告警）。
  - **Windows 代理与网络重试**：在 Windows 经代理访问 GitHub/npm 时，PowerShell 优先配置 `$env:GODEBUG='http2client=0'`，`git` 按需使用 `-c http.sslBackend=openssl`，遇瞬时 TLS/网络抖动重试 3–5 次。
- 本仓库为公开开源项目，[CI](.github/workflows/ci.yml) 对四核心分支的 push、目标为这些分支的 PR 和手动运行执行三系统 × Node 20/22 六矩阵验证（通过 [run-tests.mjs](scripts/run-tests.mjs) 按 LPT 耗时降序并发隔离执行 `test`/`posttest`，含 `test-actions-retention.mjs`）。仅在面向 `dev` 的普通功能 PR 上启用 fail-closed 范围快路径：`docs-only`（纯文档/协作记忆）与 `loop-only`（纯 `scripts/loop/` / `test-loop-*` / `test-actions-retention`）仍保留全部 6 项必需矩阵检查名但跳过无关的 Python/PyMuPDF 与非受影响套件；核心分支 `push`、晋升 PR（`dev→test→prod→main`）、`workflow_dispatch` 及任意产品/CI 改动一律全量执行。标准 runner 分钟数免费不限额，主要受并发上限（Free 计划总并发 20、**`macos-latest` 最多 5 并发**）与存储/API 速率限制约束。[cleanup-actions.yml](.github/workflows/cleanup-actions.yml) 每日清理历史 run/artifact/cache（保留 14 天内 `main` 上的 `workflow_dispatch` Release 链路以保护 24h 灰度证据），须合入默认分支 `main` 才会按 schedule 生效。仅 push `agent/*` 不触发 push CI。
- [Release](.github/workflows/release.yml) 仅接受 trusted `main` 上显式 `workflow_dispatch`，固定 phase、完整 prod SHA/tree、六项最新原生 CI 与持久 operation tuple；独立受保护的 `release-qa` / `release` 签发角色和父操作者 pinned `RELEASE_TRUSTED_KEYS` 共同校验证据。发布必须有 `NPM_TOKEN`，缺失即暂停并告警（不动 `latest`）；严格 `X.Y.Z-canary.N` 先发布 npm `canary` / GitHub prerelease，真实 registry integrity、安装及 Windows smoke 通过才开始分级灰度观察——经 `v4.mjs release-plan`（须带 `origin/prod..origin/dev` 变更文件清单 `--files-json`）过滤纯内部文档/CI/Loop 改动，**Patch**（如 `2.1.x`）需存在可发布包改动且累计 **≥ 2 条**可发布提交（或带 `release:patch` 紧急热修标签），观察 **2 小时**（探针最大间隔 `75m`）；**Minor**（如 `2.2.0`，需存在可发布改动且由 `feat:` 提交、累计 ≥ 5 个 Patch 或 `release:minor` 标签触发）观察 **24 小时**（探针最大间隔 `135m`），后续由 `loop-close` 每小时探针续接；正式发布完成 `verify-close` 后均自动向市场提更新 PR。版本号与 `CHANGELOG.md` 仅在发布列车调度时更新。`stable` 从同一业务快照重打包（仅允许 `package.json.version` 元数据差异），核验实际 tag commit / annotated dereference，`prod→main` 与 stable registry/GitHub/tag 证明齐备后通过 `verify-close`，并向本版本覆盖的 `fixed-in-dev` Issue 补记正式上线版本（若有尚未关闭的单则顺手关闭）。
- **插件市场自动更新与四源检查**：每次 **Patch / Minor / Major 正式版**（如 `2.1.5`、`2.2.0`、`3.0.0`；prerelease/canary 除外）在 `verify-close` 核验通过后，均由 `close-release` 在本机运行 [market.mjs](scripts/loop/market.mjs) 自动向 **Awesome DSH Plugin** 提更新 PR（若 `GH_TOKEN` 缺跨仓提 PR 权限，自动退化为推送 fork 分支并输出一键 compare 链接），同时运行 `npm run distribution:check` 四源只读检查并探测 Bruce `≥ 5 stars` 门槛。各源登记方式与恢复条件见 [发布运维](agent-docs/operations/release-and-distribution.md#四源检查与后续版本维护)。
- 包发布、市场索引刷新、用户机器安装与宿主重载分别验证。临时分支合并后由自动清理或人工按安全红线清理自身 worktree 与本地/远端分支，保留用户未合并工作。推送、发版与本机安装分别按用户授权执行。

## 10. 当前状态与验证记录

日期化基线、已知风险、真实验收边界与持续演进的工作记忆分别保存在 [项目状态](agent-docs/memory/project-state.md)、[Open 防重账本](agent-docs/memory/open-ledger.md)、[工程教训库](agent-docs/memory/LESSONS.md) 与 [Loop v4.2 指南](agent-docs/loop/README.md)；历史及持续待办见 [维护任务](agent-docs/tasks/2026-11-20-maintenance-backlog.md)。历史通过记录不能替代本次变更的验证。
