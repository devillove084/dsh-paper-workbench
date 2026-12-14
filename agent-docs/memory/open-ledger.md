# Open 探索防重账本（Open Ledger）

本文件由 `leader` 在每轮 Open 结束时更新，供 `open-a`（测试/可靠性视角）和 `open-b`（需求/体验/文档视角）启动前必读，防止反复提交重复或已决策不修的问题。

- **同步机制**：每轮 Open 先写入固定滚动分支 `agent/loop-memory`（下一轮启动时同时读取 `dev` 与 `agent/loop-memory` 确保即时防重），由 `leader` 每日汇总提一次 PR 合入 `dev`，避免刷爆 6 矩阵 CI。
- **记录格式**：每条包含指纹（`fingerprint`）、状态（`OPEN` / `MERGED` / `WONTFIX` / `DUPLICATE`）、关联 Issue/PR、简述与复核日期。

## 活跃与近期已处理指纹

| 指纹 (`fingerprint`) | 状态 | 关联 | 摘要与边界 | 更新日期 |
| --- | --- | --- | --- | --- |
| `citations-import-discards-bibliographic-fields` | OPEN / P2 | [#222](https://github.com/qianxi-00/dsh-paper-workbench/issues/222) | BibTeX/RIS正式导入显示成功，但store字段白名单裁掉卷期页码与出版类型，冷读及引用导出无法恢复；书籍导出成期刊；暖47PASS/20FAIL、冷9PASS/18FAIL，原citation8绿；合成UI/API/store，真实宿主未验 | 2026-12-10 |
| `obsidian-managed-report-h2-blocks-serial-update` | OPEN | [#142 / A](https://github.com/qianxi-00/dsh-paper-workbench/issues/142) | 合法 Markdown 报告中的 H2 使受管区 END 搜索提前结束，既有卡片顺序修订返回 skipped 并保留旧报告；LF/CRLF 各17PASS/5FAIL，原专项25绿；区别#22首次并发创建，真DSH/Obsidian未验 | 2026-12-06 |
| `reader-page-input-fractional-page-persists-without-visible-target` | OPEN | [#142 / B](https://github.com/qianxi-00/dsh-paper-workbench/issues/142) | 页码框接受2.5，状态/请求/reader-state/lastReadPage均成小数且无对应页节点；导航115PASS/7FAIL、真实存储3PASS/5FAIL，新进程及重开确认；整数与native拒绝对照通过，真浏览器时序未验 | 2026-12-06 |
| `reader-pdf-cross-page-highlight-normalized-to-start-page` | OPEN | [#128](https://github.com/qianxi-00/dsh-paper-workbench/issues/128) | 原文跨页划选后全部rects按起始页归一化并真实持久化，第二页无标记仍提示成功；完整app+原DOM/VM+真实notes存储94PASS/4FAIL，新进程确认，同页/短选区对照通过；真浏览器/DSH未验 | 2026-12-05 |
| `browse-history-ui-read-failure-overwrites-persisted-state` | OPEN | [#126 / A](https://github.com/qianxi-00/dsh-paper-workbench/issues/126) | ui.json非ENOENT读取/解析失败被当空前态，正常ui.set及history写返回成功却覆盖旧历史/会话选择，新进程仍丢失；原API+真实合成存储18PASS/24FAIL，原history8绿；不同于#109的chats strict边界，真宿主/磁盘故障未验 | 2026-12-05 |
| `reader-session-newer-remote-preferences-shadowed-by-stale-local-keys` | OPEN | [#126 / B](https://github.com/qianxi-00/dsh-paper-workbench/issues/126) | pickSession已选较新服务端会话，旧独立AI偏好键仍遮蔽新readerAi并被启动saveSession覆盖回服务端；原app+DOM/VM及真实UI存储17PASS/3FAIL，原reader56绿，新进程确认；真浏览器/端口复用未验 | 2026-12-05 |
| `zhpdf-background-save-recreates-removed-paper-blocks-trash-restore` | OPEN | [#124](https://github.com/qianxi-00/dsh-paper-workbench/issues/124) | 中文版后台任务在移出后重建仅含状态文件的论文目录，阻塞普通及重启回收站恢复；删除/索引均成功，区别于 #39 | 2026-12-05 |
| `reader-search-stale-query-response-overwrites-newer-query-and-navigation` | OPEN | [#121 / B](https://github.com/qianxi-00/dsh-paper-workbench/issues/121) | 同篇文内搜索未区分查询代次，旧成功/失败覆盖新结果并自动跳回旧段落，清空后旧命中复现；原app+DOM/VM 28PASS/6FAIL，原reader56项通过；真宿主/后端未验 | 2026-12-05 |
| `db-import-invalid-paper-shape-coerced-empty-replace-clears-data` | OPEN | [#121 / A](https://github.com/qianxi-00/dsh-paper-workbench/issues/121) | JSON备份非法论文/集合形状被当空数据；显式replace RPC在SQLite/JSON提交清空，46PASS/28FAIL，新进程复核；UI固定merge仅证错误接受，真实用户/外置SQL未验 | 2026-12-05 |
| `standalone-chat-enter-ignores-ime-composition-sends-draft` | OPEN | [#117](https://github.com/qianxi-00/dsh-paper-workbench/issues/117) | 独立直开页local/session聊天将组词Enter当发送并清草稿，原app.js+DOM/VM复现；20PASS/6FAIL，正常对照及原reader56项通过；native宿主输入框不属已证范围，真实IME未验 | 2026-12-05 |
| `translate-retranslate-resume-drops-intent-and-skips-old-cache` | OPEN | [#114 / A](https://github.com/qianxi-00/dsh-paper-workbench/issues/114) | 重译暂停恢复丢retranslate意图，历史旧译文被当本轮完成；单段/多段/新manager复现，无缓存及不中断对照通过，真冷重启/宿主未验 | 2026-12-05 |
| `paper-markdown-export-swallows-study-note-read-error` | OPEN | [#114 / B](https://github.com/qianxi-00/dsh-paper-workbench/issues/114) | 单篇Markdown归档在笔记读取EIO后静默漏内容，UI仍成功；原API/存储+完整app DOM/VM，源笔记仍在，真浏览器/OS故障未验 | 2026-12-05 |
| `conv-create-read-error-overwrites-existing-chat-registry` | MERGED | #109 / A / PR #111 | 会话索引非ENOENT读取错误被当空库，新建成功却覆盖旧对话注册；正常/首次新建对照通过，真实宿主历史删除未证实 | 2026-12-05 |
| `reader-outline-fallback-missing-doc-updates-focus-without-navigation` | MERGED | #109 / B / PR #111 | 无doc时PDF书签在compare只改页码/宿主焦点而无可见目标；先看原文页可绕行，原版DOM/VM复现，真浏览器未验 | 2026-12-05 |
| `loop-cleanup-unregisters-active-unmerged-detached-bot-qa-worktree` | MERGED | [#107](https://github.com/qianxi-00/dsh-paper-workbench/issues/107) | 真实cleanup注销仍运行且未合入的专属Bot detached QA；Permission denied后Git/Orca登记与.git消失，具体根因待查，仅临时隔离验收，勿重跑真实目录 | 2026-12-05 |
| `layout-multi-batch-raw-replay-identity` | MERGED | #7 / PR #10 | 多批 OCR 回填页身份丢失与 ir-5 离线回放修复已合入 `dev`，待 `v1.3.0` 正式发版后关单 | 2026-12-04 |
| `config-concurrent-patch-race` | MERGED/QA | #8 | 并发配置保存互相覆盖，修复分支 `agent/fix-config-patch-race` 已收口进 `v1.3.0` 批次 | 2026-12-04 |
| `baseline-prod-vl-cancel-signal-not-forwarded` | FIXING | #11 / #12 | 启用 VL 补页时 `lib/layout.js` 未透传 `AbortSignal`，已纳入 `v1.3.0` 收口修复 | 2026-12-04 |
| `release-semver-build-metadata-hyphen` | MERGED | #55 | `scripts/release-candidate.mjs` 已按 SemVer 正确区分 prerelease 与 `+build-meta` | 2026-12-04 |
| `actions-retention-workflow-dispatch-release` | FIXED | Loop v4 | `scripts/cleanup-actions.mjs` 已增加 14 天 `workflow_dispatch` Release 保留窗口，待随 `v1.3.0` 合入 `main` 生效 | 2026-12-04 |
| `loop-open-round-8b8b14c3-7-findings` | OPEN | #78 | 2026-12-02 组合 Open 报告（7 项发现），重复发现直接补充证据至 #78，勿重复开单 | 2026-12-04 |
| `reader-annotation-mutation-stale-response-cross-paper` | MERGED | [#87](https://github.com/qianxi-00/dsh-paper-workbench/issues/87) / [PR101](https://github.com/qianxi-00/dsh-paper-workbench/pull/101) | 迟到标注回包串篇经独立QA PASS和6矩阵绿后合入dev；Issue仍OPEN/fixed-in-dev，待正式发版；新存储notes并发候选单列#103 C | 2026-12-04 |
| `doc-cache-stale-text-promoted-after-extraction-failure` | MERGED | [#98](https://github.com/qianxi-00/dsh-paper-workbench/issues/98) / A / [PR108](https://github.com/qianxi-00/dsh-paper-workbench/pull/108) | 失败恢复修复已合入 dev@eceaf9b；Issue仍OPEN/fixed-in-dev，待正式发布；原复现与后续Close验收边界分别保留 | 2026-12-05 |
| `reader-annotation-content-hash-conflates-distinct-occurrences` | MERGED | [#98](https://github.com/qianxi-00/dsh-paper-workbench/issues/98) / B / [PR108](https://github.com/qianxi-00/dsh-paper-workbench/pull/108) | 重复正文批注实例定位修复已合入 dev@eceaf9b；Issue仍OPEN/fixed-in-dev，待正式发布；译文内容键继续共享，歧义须复核 | 2026-12-05 |

| `store-update-meta-index-write-failure-splits-authority` | MERGED | [#103](https://github.com/qianxi-00/dsh-paper-workbench/issues/103) / A / [PR104](https://github.com/qianxi-00/dsh-paper-workbench/pull/104) | 单篇meta成功而索引写失败造成get/list持久分叉，新进程仍在，页码保存覆盖分类；真实API+合成文件单点ENOSPC，正常对照通过，真满盘/UI未验 | 2026-12-05 |
| `reader-review-busy-orphaned-after-paper-switch` | MERGED | [#103](https://github.com/qianxi-00/dsh-paper-workbench/issues/103) / B / [PR104](https://github.com/qianxi-00/dsh-paper-workbench/pull/104) | 自检切篇后busy无人释放，旧成功/失败/ABA均卡住，重开不恢复，新实例恢复；原版DOM/VM+真实review存储，无串篇，真宿主未验 | 2026-12-05 |
| `annotation-notes-fallback-resurrects-concurrent-delete-clear` | MERGED | [#103](https://github.com/qianxi-00/dsh-paper-workbench/issues/103) / C / [PR104](https://github.com/qianxi-00/dsh-paper-workbench/pull/104) | 独立QA原API+SQLite检出同篇并发读使delete/clear的旧notes标注复活；顺序与跨篇对照正常，真实UI重叠窗口未验 | 2026-12-05 |

| `settings-topics-custom-alias-shadowed-by-canonical-key` | OPEN | [#105](https://github.com/qianxi-00/dsh-paper-workbench/issues/105) | 设置页首次关键词保存正常，后续替换/清空被已有customKeywords屏蔽仍提示成功；原DOM/VM+真实API/配置/Feed查询，串行可复现，与#8不同；真宿主未验 | 2026-12-04 |
| `library-remove-leaves-dead-picked-ids-compare-count-mismatch` | OPEN | [#144](https://github.com/qianxi-00/dsh-paper-workbench/issues/144) | 已选A/B正常移出A后picked残留，按钮2而有效1；38PASS/7FAIL，顺序无切篇，区别#129/#137；产品未修复、真宿主未验 | 2026-12-06 |

## 已知外部限制 / 不重复开单（WONTFIX / EXTERNAL）

| 主题 | 原因 | 复核条件 |
| --- | --- | --- |
| Scout 市场未收录 | 上游缺少无 `engines.dsh` 范围 bundle 的纳入策略，且当前 token 无跨仓提 PR 权限；不得伪造 peer 依赖或 `*` | 上游维护者明确策略或在真机验证精确宿主范围后 |
| Bruce 市场缺 `packages.json` 映射 | 上游门槛为 `≥ 5 stars` + 90 天内 push；`scripts/loop/market.mjs` 会在达标时自动提醒 | 仓库 star 数达到 5 后 |
| 无真机环境时的 OCR / Obsidian / 真实 PDF SKIP | 隔离测试不含付费 OCR token、个人 Vault 与真实大体积论文 PDF，属预期 SKIP | 仅在有真实凭据/真机专项验收时评估 |

## 已深度巡检模块时间表

| 模块 / 区域 | 最近 Open 巡检日期 | 结论备注 |
| --- | --- | --- |
| `scripts/loop/` & `.github/workflows/` | 2026-12-04 | 已重构为 Loop v4 轻量引擎并修复 Actions 保留规则 |
| `lib/layout.js` / `lib/ocr.js` | 2026-12-04 | 聚焦多批 raw 回放（#7）与 VL 取消透传（QA3） |
| `lib/store.js` 配置并发 | 2026-12-04 | 聚焦 #8 配置并发保存竞态 |
| `lib/doc.js` 文本抽取失败恢复与指纹 | 2026-12-04 | 仅覆盖合成单页PDF正常替换、故障降级、恢复、重启；新发现见 #98 / A，复杂PDF/OCR/下游未验 |
| `assets/app/app.js` 重复正文批注归属 | 2026-12-04 | 原文唯一/重复实例及annotationReview消费；新发现见 #98 / B，译文侧和真宿主未验 |

| `lib/store.js` 元信息失败一致性 | 2026-12-04 | 仅meta成功/索引ENOSPC、正常并发、新进程与后续页码，见#103 A；真实满盘/断电/跨进程写未验 |
| `assets/app/app.js` 译文自检生命周期 | 2026-12-04 | 原DOM/VM下晚成功/失败/ABA与正常时序，见#103 B；真实浏览器/DSH未验 |
| `lib/store.js` 标注notes迁移/删除并发 | 2026-12-04 | 复用独立QA原API+SQLite既有证据，见#103 C；doc.get/UI重叠只静态定位 |

| `assets/app/app.js` 设置保存 / `lib/index.js` topics合并 / `lib/arxiv.js` 主题归一化 | 2026-12-04 | 关键词首次、替换、清空和canonical/无关patch对照；见#105，真实宿主和跨进程未验 |

| `lib/translate-jobs.js` / `lib/ai.js` 重译暂停恢复 | 2026-12-05 | 旧缓存单段/多段/新manager及正常对照；见#114 A，仅假transport+真实manager/ai/store，真冷重启/宿主未验 |
| `lib/index.js` / `assets/app/app.js` 研读Markdown归档 | 2026-12-05 | 修订笔记、单次读取失败、真实API/UI处理器与空库对照；见#114 B，真浏览器/OS故障未验 |

| `assets/app/app.js` 独立聊天local/session键盘发送 | 2026-12-05 | 组词Enter、普通Enter、Shift+Enter、组词字母/按钮与native无插件输入框单元对照，见#117；真实IME/浏览器及宿主输入未验 |

## Open 轮次记录

<!-- loop-open:open-20261204T055931Z -->

### 2026-12-04 05:59 UTC · open-20261204T055931Z

- **固定基线**：`9d414a96dd24c969a3fe88e45c811ce42589f81c`（本轮开始时的最新 `origin/dev`），读取两处记忆前已执行 `git fetch origin`；滚动分支此前不存在，本轮从该基线建立。
- **Open A**：INCOMPLETE。仅静态巡检 `lib/translate-jobs.js` 的启动、暂停、恢复、持久化、订阅及调用方；自动安全检查中断，未完成隔离复现，没有可提交候选。不能登记为完成巡检后的 NO_NEW_FINDING；不更新该区域的深度巡检完成日期。
- **Open B**：1 项 P2 新发现 `reader-annotation-mutation-stale-response-cross-paper`，登记于 [#87](https://github.com/qianxi-00/dsh-paper-workbench/issues/87)。正常时序保持 B 标注；延迟 A 回包则显示 A 标注，编辑错位卡片后 B 的真实本地存储新增 A 记录。Windows / Node v24.20.0 / 仓库原有 DOM/VM + 真实标注 API；使用不同正文、段落键与 revision 的合成论文，无真实 PDF/OCR/Vault。Leader 独立复跑 exit 0（表示成功检测到缺陷及正常对照成立，不是修复通过）。
- **去重**：轮末重读 GitHub 全部 38 Issues / 48 PRs、dev 账本与教训库及当前滚动分支；逐项排除 #78 的七项，与 #36 的缺失 text 校验和 #61 的 DocumentFragment 选区清理根因不同。`v4.mjs dedupe` 返回新指纹。本轮仅创建 1 张 Issue。
- **验收边界**：尚未修复；真实浏览器/DSH 宿主、远端数据库未验。迟到删除/段落清除/全部清空与 A→B→A 代次作为同根因验收范围，未宣称这些分支已动态复现。
- **每日汇总**：初始账本由 [PR #81](https://github.com/qianxi-00/dsh-paper-workbench/pull/81) 于 `2026-12-04T04:03:17Z` 合入 dev；本轮不足 24h，暂不提汇总 PR。最早在 `2026-12-05T04:03:17Z` 且有未汇总新增记录时提交一张 `agent/loop-memory → dev` PR。

<!-- loop-open:open-20261204T091305Z -->

### 2026-12-04 09:13 UTC · open-20261204T091305Z

- **固定基线**：`9ba0e812d16e5e647c45bc00e1ca6bc63c1ddaca`。本轮两个角色均新chat、codex + xingchiapi/gpt-6.1-sol + xhigh，未嵌套subagent；峰值守卫3/6，角色完成后已释放。
- **Open A**：NEW_FINDING / P2，`doc-cache-stale-text-promoted-after-extraction-failure`，见 [#98](https://github.com/qianxi-00/dsh-paper-workbench/issues/98) / A。真实有效Alpha/Beta单页PDF，抽取子进程短暂失败后旧正文被标成新PDF有效缓存；解析恢复、清内存、重启仍旧正文，显式rebuild恢复。角色三次加Leader独立复跑均exit1（13 PASS/6 FAIL，同根因），正常替换通过；原test-doc 31 PASS/0 FAIL/3预期SKIP。
- **Open B**：NEW_FINDING / P2，`reader-annotation-content-hash-conflates-distinct-occurrences`，见 [#98](https://github.com/qianxi-00/dsh-paper-workbench/issues/98) / B。第3页批注正确存储page/blockId/sectionId，渲染却落在两个同hash段落，跳转选第1页。主复现和重建ambiguous分支均检出，唯一段落对照通过，数据库记录保持一致。Leader独立复跑主用例exit1、正常对照exit0；原reader-bridge 13 PASS/0 FAIL。
- **去重与建单**：启动读取dev与滚动分支账本/LESSONS、39 Issue/56 PR完整正文；轮末在线重读39 Issue/57 PR。排除#78全部七项、#87跨篇迟到回包及关闭/fixed-in-dev/needs-human条目，两个v4 dedupe均duplicate:false。本轮只创建一张合并Issue [#98](https://github.com/qianxi-00/dsh-paper-workbench/issues/98)，保留两个独立fingerprint与验收清单；完整复现脚本和B来源校验清单随Issue内联保存。
- **隔离与边界**：仅临时合成数据，无网络、真实文库、OCR/Vault/付费云。A有效PDF+真实PyMuPDF，B完整未改app.js+原仓DOM/VM+真实API。尚未修复；真浏览器/DSH、其他OS、译文侧及下游数据影响未验。不把复现exit1当作修复失败，也不宣称整模块已完成全覆盖。两角色本轮均无INCOMPLETE，上一轮Open A中断记录继续保留。
- **每日汇总**：PR #81 最近账本合入时间为 `2026-12-04T04:03:17Z`，本轮不足24h，不创建汇总PR；最早 `2026-12-05T04:03:17Z` 且有未汇总内容时再提一张 `agent/loop-memory → dev` PR。

<!-- loop-open:open-20261204T123031Z -->

### 2026-12-04 12:30 UTC · open-20261204T123031Z

- **固定基线**：`83d4a3feaf99868bb25917b68443602cd1c76a68`，tree `1b107e36a7a6221c5ee8abab090a2be16785cdcc`。开轮 fetch 后锁定同一 SHA，轮末 fetch 确认 dev 未漂移；开轮和轮末 GitHub 均为 40 Issues / 61 PRs。读取 dev 与滚动分支的账本/LESSONS，并纳入已关闭、fixed-in-dev/needs-human 及 #78/#87/#98；开放修复 PR #101 对应 #87，本轮不重复。
- **启动参数核验**：初次 `orchestration send --chat new` 创建的两个专属 Bot chat 实际 `turn_context.effort=max`，均按参数不符记录 INCOMPLETE，未认定它与 xhigh 等价。随后在各自 Bot 的原有 folder workspace 显式 `agent launch --agent codex --model xingchiapi/gpt-6.1-sol --effort xhigh --surface chat` 创建新 chat，再向这些新 chat 发正式巡检 question；运行记录确认 xhigh。没有裸 worker 或嵌套 subagent；登记并发峰值 5/6（含同期 Close 槽），未突破硬顶。
- **Open A**：INCOMPLETE。显式 xhigh 回合被原生安全检查中断，错误原文为 `Codex stopped this response after a safety check. Review your request and send again.`；不原样重试或改写请求继续。仅保存基线、配置、只读准备及中断事实，未完成业务复现，不更新任何模块的深度巡检完成日期，不登记为 NO_NEW_FINDING。
- **Open B**：INCOMPLETE。显式 xhigh 回合结束未回传最终报告，Orca 仅给出 `open-b's turn failed with an error`，更具体的原因未确认。已保存产物的 220 文件固定快照校验无差异；原 zhpdf-jobs 6/6 通过、正常恢复对照 3/3 通过。线索 `zhpdf-paused-source-change-no-restart-path` 的隔离合成 PDF 检查 7 PASS / 2 FAIL：换源后旧任务继续被正确拒绝、不发布陈旧输出，但重新 prepare 与新 manager 仍复用原 paused 任务。保留这部分已验证事实及初步去重记录，不把缺失的最终用户入口/恢复路径验收补成已完成发现。
- **建单与边界**：本轮创建 0 张 Issue；两角色均未完成发现报告，不凑单，不把 INCOMPLETE 等同“无新问题”。B 仅临时合成数据/本地 Python，networkAttempts=0；真实 DSH、其他 UI 恢复入口、复杂 PDF/OCR/付费云/其他 OS 未验。角色产物与完整中断报告随 Leader 的本轮 Open 事项归档；未实施业务修复，不改深度巡检完成时间。
- **守卫与每日汇总**：Leader 与本轮四个角色预留槽在各自完成/中断后释放，其他 Close/QA 轮次槽不触碰。最近账本内容由 PR #81 于 `2026-12-04T04:03:17Z` 合入 dev，当前不足 24h，仅更新 `agent/loop-memory`；最早 `2026-12-05T04:03:17Z` 且有未汇总新增内容时再提一张汇总 PR。

<!-- loop-open:open-20261204T133000Z -->

### 2026-12-04 13:30 UTC · open-20261204T133000Z

- **固定基线**：`83d4a3feaf99868bb25917b68443602cd1c76a68`，tree `1b107e36a7a6221c5ee8abab090a2be16785cdcc`；先 fetch 再锁定，未随轮末 dev 推进更换 Open 测试基线。轮末 dev 为 `dc27e77c1b72f4956e9e898edd311b6e7b764497`（PR101 已合入，#87 仍 OPEN/fixed-in-dev）。
- **模型/并发**：open-a/open-b 各一个专属 Bot 新 chat，显式 `codex + xingchiapi/gpt-6.1-sol + xhigh`；实际 turn_context 核验含正式回合，未使用裸 worker/嵌套 subagent。峰值 5/6，保留同期 Close 槽；两角色完成后均已释放本轮自身预留槽。
- **Open A**：NEW_FINDING / P2，`store-update-meta-index-write-failure-splits-authority` → [#103 / A](https://github.com/qianxi-00/dsh-paper-workbench/issues/103)。原 library API 在单篇 meta 写成功、索引写 ENOSPC 后，get/list 及两份磁盘记录持续分叉；新进程仍分叉，后续页码保存覆盖新分类。精确单点注入检出 exit 1 / 9 PASS、4 FAIL；无故障对照 exit 0 / 13 PASS，原浏览历史 8/8、store 11/11。失败请求不称为已确认保存丢失；没有 PDF/笔记丢失证据，未验真实满盘/断电或 UI。
- **Open B**：NEW_FINDING / P2，`reader-review-busy-orphaned-after-paper-switch` → [#103 / B](https://github.com/qianxi-00/dsh-paper-workbench/issues/103)。完整原版 app.js + 原仓 DOM/VM + 真实 review API/存储：切篇后旧成功/失败/ABA 三组各 exit 1 / 9 PASS、3 FAIL，按钮和 reviewBusy 无人恢复；正常时序 exit 0 / 12 PASS，新实例可恢复。A 报告只存 A、B 未误写、译文不变；原 review 30/30、reader bridge 13/13。真浏览器/DSH 未验。
- **既有 QA 候选**：`annotation-notes-fallback-resurrects-concurrent-delete-clear` → [#103 / C](https://github.com/qianxi-00/dsh-paper-workbench/issues/103)，由 #87 独立 Close QA 提供，不增加 Open 角色巡检配额。原始 API + SQLite 同篇 delete/clear 与 list 并发各 40/40 复活；补充各三组20次，仅并发读 A 各20/20复活，顺序/并发读B均0，全部120次B污染0。动态基线是 QA head `30690929ae6e6108501bc4436c6ffeffdee9786a`；其 store blob 与本轮固定 base/轮末dev同为 `0dfd815bae21b7aa92c18cc6439d272b885f4d37`，不伪称在 base 又执行一次。doc.get 仅静态入口，真实 UI 重叠窗口未动态复现。
- **去重/唯一建单**：启动与轮末读取40 Issues/62 PR完整正文、状态、标签，以及两分支账本/LESSONS；Issue21变更正文已重读。排除 #78七项、#87/PR101、#98两项、#39/PR48、#41/PR47、#8/PR82及关闭/fixed-in-dev/needs-human。三个v4 dedupe均duplicate:false；本轮只建 [合并Issue #103](https://github.com/qianxi-00/dsh-paper-workbench/issues/103)，保留三个独立fingerprint/验收与四份内联原探针。Leader只审核报告、日志、脚本和身份，未跑业务测试；不能把同轮三个独立根因当同类Seen计数。
- **隔离/边界**：Open A/B导入前隔离HOME/USERPROFILE/数据与白名单无凭据环境、networkAttempts=0；A/B源快照220文件完整性无差异，C使用QA隔离合成库。没有真实文库、Vault、付费OCR/模型。仅登记，未修复；不外推线上发生率，不宣称全模块全覆盖。上一轮策略INCOMPLETE记录保留且本轮不重试原任务。
- **每日汇总**：最近账本合入PR81为 `2026-12-04T04:03:17Z`，不足24h，仅同步固定 `agent/loop-memory`，不创建汇总PR；最早 `2026-12-05T04:03:17Z` 且有未汇总内容时再提一张PR到dev。保护分支未直接推送，其他轮次槽位不触碰。

<!-- loop-open:open-20261204T143037Z -->

### 2026-12-04 14:30 UTC · open-20261204T143037Z

- **固定基线**：`dc27e77c1b72f4956e9e898edd311b6e7b764497`，tree `0292c61a87487979b0c064e2275b42be53610508`。开轮fetch后锁定同一dev SHA，收口fetch时未漂移；不将当前开发PR分支能力当基线。
- **模型/并发**：open-a/open-b分别在专属Bot folder新开chat，显式`codex + xingchiapi/gpt-6.1-sol + xhigh`；实际turn_context同时核验预检与正式回合。登记峰值4/6，结合同期Close QA实时观察最多5/6；没有裸worker或嵌套subagent。角色槽在结束/中断后释放，Leader分阶段释放再恢复收口，不动其他轮次槽位。
- **Open A**：INCOMPLETE，原生错误`Codex stopped this response after a safety check. Review your request and send again.`；rollout错误`Request blocked by cyber policy.`（`cyber_policy`）。仅保存身份、固定基线与只读准备事实，没有完整业务复现或候选报告；未重试，不记为NO_NEW_FINDING，不更新模块深度巡检完成日期。
- **Open B**：NEW_FINDING / P2，`settings-topics-custom-alias-shadowed-by-canonical-key` → [#105](https://github.com/qianxi-00/dsh-paper-workbench/issues/105)。原设置页首次保存正常，随后通过`topics.custom`替换/清空均成功提示却保留旧词；真实settings API、config.json、重开输入框及search.latest主题继续使用旧词。根因是锁内合并保留既有`customKeywords`并在归一化时压过本次`custom`，严格串行即可发生，不重复#8配置并发问题。
- **证据与对照**：完整未改app.js运行于仓库原DOM/VM夹具，原createApi/settings存储和原Feed归一化/查询构造；仅平台、doctor/目录与上游空Atom响应使用模拟。主复现exit1、15 PASS/4 FAIL（同一根因），首次UI保存、canonical customKeywords API更新、无关feedSource修改及无效源拒绝对照通过；原config-concurrency 18/18、arxiv-feed 12/12。Leader审核脚本、日志、RPC证据与220文件完整性，不运行业务测试。
- **全量去重/唯一建单**：轮首实际41张全状态Issue/62张PR，轮末41张Issue/63张PR；此前调度摘要称40张为计数错误，原始文件未漏取。Issue正文/状态/标签未变，新增PR104只处理既有#103。读取dev与滚动分支账本/LESSONS，拆分#78七项，排除关闭/fixed-in-dev/needs-human、#87/PR101、#98、#103/PR104、#64/PR102及#8/PR82；v4 dedupe为duplicate:false。本轮只创建[#105](https://github.com/qianxi-00/dsh-paper-workbench/issues/105)，原始复现和准备脚本、stdout与完整验收清单随Issue保存。
- **隔离/边界**：子进程导入前隔离HOME/USERPROFILE/APPDATA/LOCALAPPDATA/临时目录与数据目录，白名单无凭据环境，networkAttempts=0；合成空Atom，不访问真实文库/PDF/Vault/付费OCR/模型或真实外部数据库。220文件导出及复核零差异。未验真实浏览器/DSH宿主、Node20/22、其他OS、跨进程配置更新及真实上游结果；不外推线上发生率，尚未修复。
- **每日汇总**：最近账本合入仍为PR81的`2026-12-04T04:03:17Z`，本轮不足24h，仅更新`agent/loop-memory`；最早`2026-12-05T04:03:17Z`且有未汇总内容时提一张汇总PR到dev。

## Open `open-20261204T153039Z`（2026-12-04 23:30 CST，12-05跨日收口）

- **基线与全量去重**：固定 `dev@33f1cb736629896376ad4a358abf1db79db97ac4` / tree `9a09a7efd2ab406b460260ccf3ee1d21acbaa680`；滚动账本输入 `8539fb2b135364148091eeee4f5d6210be778381`。建单前读取并复查全部42张全状态Issue、64张全状态PR与两分支账本/LESSONS，包含fixed-in-dev、needs-human、已关闭条目、#78七项、#87、#98、#103/PR104、#105/PR106。本轮源快照不随随后合入的PR104切换。
- **Open A：INCOMPLETE**。专属Bot全新chat `d298dc73-3714-4a09-93d7-4e15ac4d85d9`，实际turn_context为 `xingchiapi/gpt-6.1-sol/xhigh`。已有合成Obsidian卡片专项在原生安全检查后未形成合规完整交付；Leader收件回执意外唤醒后再次明确停止，仅归档已有事实与中断错误，最终角色回传INCOMPLETE并释放自身槽。其Markdown报告线索不登记为已确认发现、不建单、不把后续复跑包装为完成，也不刷新该模块深度巡检日期。
- **Open B：INCOMPLETE**。专属Bot全新chat `2a09a4c4-f09f-4975-91b5-cb6f8998612b`，实际turn_context同为 `xingchiapi/gpt-6.1-sol/xhigh`。220/220固定源文件校验一致；固定版检索分页、浏览历史、原DOM/VM界面及正常/拒绝分页边界检查exit0，检查结果已归档。角色最终assistant文本明确INCOMPLETE，未生成正式report.md、未通过原question回邮，Leader只读核对其done状态后代为释放槽；不得改写成正式NO_NEW_FINDING或完整巡检通过。两路都不重试原任务、不启动嵌套subagent。
- **独立实际事故 → 本轮唯一新增 [#107](https://github.com/qianxi-00/dsh-paper-workbench/issues/107)，P1**：指纹 `loop-cleanup-unregisters-active-unmerged-detached-bot-qa-worktree`，v4 dedupe首次返回duplicate:false。PR104收口Leader交接及#105负责Leader独立核对均确认：cleanup计划把仍运行、PR106尚未合入的 `qa105-8b66da1`（branch:null）列入移除；虽返回Permission denied，`.git`、Git worktree登记、Orca登记均已消失。具体根因待查，未声称源码已经丢失；不作为#105产品代码失败或推翻#103已通过验收的证据。
- **事故身份/纠正**：当时活跃guard为 `close-20261204T150000Z-qa105`，PR106 head为 `8b66da194bf2ad3f2049c0ea03cf4f5fe5fe2d16`。00:06更正已纳入Issue：bot chat不支持dispatch专用的--interrupt；旧QA只收到停止/归档question `msg_8f3b2dade927`，不能将投递视为停止完成。Leader只读Git核对固定Open SHA、主checkout HEAD `dc27e77c1b72f4956e9e898edd311b6e7b764497` 与合后 `dev@00b146d6cc86a4ae742ca69629ee9cfd0d5fc83d` 的cleanup脚本blob均为 `e52bb584d02c183ef75fa3bfa31ed59f1a2f5c50`；执行瞬时HEAD未单独取证，不伪称在固定SHA重跑了事故。
- **去重与验收边界**：#81引入清理契约、#84/L-006修本地/远端合并集合与参数红线，不覆盖本次专属Bot活跃detached QA注销。新Issue给出完整事件、纠正、已知/未知边界，以及临时Git仓库/临时Loop状态/可控Orca响应的验收清单，含活跃/未合入/不确定/脏目录保留、正常放行、权限失败副作用报告；本轮没有再次对真实目录运行cleanup，也没有代跑业务测试。
- **状态刷新**：PR104已合入 `dev@00b146d6cc86a4ae742ca69629ee9cfd0d5fc83d`，#103新增fixed-in-dev但仍OPEN；其三项表格指纹改为MERGED，等待正式发布。#105/PR106仍在同步/重新验收流程，与本轮事故单分离。
- **证据**：`C:/Users/15146/loop/dsh-paper-workbench/open-20261204T153039Z/` 下 `created-issue.json`、`final-git-identity.json`、两角色INCOMPLETE归档及原始日志；事故原始交接 `C:/Users/15146/loop/dsh-paper-workbench/close-20261204T140037Z/cleanup-alert.md`。完整事实已内嵌到#107，Orca事项「Open 23:30 固定 dev 巡检、去重与滚动账本同步」保存归档附件。本轮总并发峰值6/6，没有新开额外调查Bot。
- **每日汇总**：最近账本合入仍为PR81的 `2026-12-04T04:03:17Z`；本轮不足24h，仅同步固定滚动分支 `agent/loop-memory`，不提汇总PR。最早 `2026-12-05T04:03:17Z`（CST 12:03:17）且有未汇总内容时再提一张账本PR到dev。

<!-- loop-open:open-20261204T163054Z -->

### 2026-12-04 16:30 UTC · open-20261204T163054Z（CST 12-05 00:30）

- **固定基线**：`00b146d6cc86a4ae742ca69629ee9cfd0d5fc83d` / tree `11d28b7379d8801c36811001409102589d030d6e`。两个角色使用同一固定git archive，221/221文件Git blob和SHA256校验一致，未随主checkout或远端变化切换；账本提交前最新origin/dev为`00b146d6cc86a4ae742ca69629ee9cfd0d5fc83d`。
- **运行参数/并发**：open-a新chat `221489bf-30dd-4bb6-bdb1-9e8470826a95`，open-b新chat `c798aa07-b6aa-415e-ad3b-45cf6a280d3e`；显式codex + xingchiapi/gpt-6.1-sol + xhigh，正式回合turn_context分别为rollout第62/75行，均xhigh。只经专属Bot委派，无裸worker或嵌套subagent；登记观察到总槽位最高6/6。角色结束均已释放自身预留槽，Leader分阶段释放再恢复，最终仅释放本轮槽位，不触碰Close。
- **Open A / P2**：`conv-create-read-error-overwrites-existing-chat-registry` → [#109 / A](https://github.com/qianxi-00/dsh-paper-workbench/issues/109)。真实conv.create在chats.json单次读取EIO后fulfilled，将2条旧会话覆盖为1条新会话；session.prepare与新进程都无法恢复原关联，附件文件仍在。原故障组6 PASS/5 FAIL、重启2 PASS/2 FAIL，exit1；正常9/9、重启4/4、首次ENOENT3/3通过。单点异步文件读取替身；宿主controller为假实现，不声称真实DSH消息历史被删，未制造真实磁盘故障。
- **Open B / P2**：`reader-outline-fallback-missing-doc-updates-focus-without-navigation` → [#109 / B](https://github.com/qianxi-00/dsh-paper-workbench/issues/109)。doc.get失败时默认compare仍显示PDF书签；点击/Enter目标p3只更改page/section并发reader-state，无章节锚点或原文页挂载，pdf.text只请求p1。完整原app.js+原仓DOM/VM复现7 PASS/3 FAIL/0 SKIP，exit1；正常/拒绝对照7/7、exit0，先看原文页可绕行。首轮探针将scrollTop误断言为scrollIntoView的3条测试假失败已纠正，attempt1日志保留，不计缺陷数。
- **去重与唯一建单**：启动全43实际Issue/64 PR，建单前最新全43 Issue/65 PR（新增PR108仅修#98）。读取两分支账本/LESSONS，拆分#78七项，纳入已关闭/fixed-in-dev/needs-human及#27/PR33、#87、#98/PR108、#103/PR104、#105/PR106、#107。A与#27大小写、#39回收站写失败、#41数据库内存发布、#103跨文件提交机制不同；B不涉及标注/切篇/缓存。两个v4 dedupe均duplicate:false并关联Issue109；本轮仅创建一张[合并Issue #109](https://github.com/qianxi-00/dsh-paper-workbench/issues/109)，保留两套独立fingerprint/验收与完整原始复现脚本（正文33383字符）。创建后首次REST集合未见新单，随即用gh issue list/view精确确认#109并比对完整正文；没有重发create。
- **隔离与边界**：两路业务导入前隔离HOME/USERPROFILE/APPDATA/LOCALAPPDATA/TEMP/数据根，无凭据白名单子进程，networkAttempts=0；无真实文库/个人Vault/外部DB/付费OCR或模型。A运行真实API+合成磁盘数据，B运行原前端+合成API；仅Windows/Node24，真浏览器/DSH及其他OS未验，未代跑完整测试或cleanup。复现exit1表示检出缺陷，尚未修复；不宣称模块全覆盖。上一轮INCOMPLETE记录继续保留，本轮未重试其任务，不刷新那些区域的深度巡检日期。
- **每日汇总**：最近账本合入PR81仍为`2026-12-04T04:03:17Z`，不足24h，本轮仅推送固定`agent/loop-memory`；最早`2026-12-05T04:03:17Z`（CST12:03:17）且有未汇总内容时提一张账本PR到dev。

<!-- loop-open:open-20261204T173038Z -->

### 2026-12-04 17:30 UTC · open-20261204T173038Z（CST 12-05 01:30）

- **固定基线**：开轮 fetch 后锁定 `dev@eceaf9b6e8d7a03153dc1654945066a91d1fae1b` / tree `8a78134ee2ddebc6fbe3d479faa3d92343d27d6d`；不以主 checkout 的旧 HEAD 代替远端基线。
- **并发决定：DEFERRED_CAPACITY**。Leader 取得槽位时实际总数为 6/6。收口前一次只读快照短暂显示 4 槽，但正式 `guard --role open-a` 原子申请返回 `Concurrency cap reached (6/6); deferring open-a to protect upstream 10-session limit`，未取得角色槽位。因此本轮没有启动 open-a/open-b 新 chat、裸 worker 或嵌套 subagent，也没有占用或释放其他轮次槽位。瞬时状态快照不视为调度授权，以原子守卫结果为准。
- **查重输入**：读取 dev 与固定滚动分支的 open-ledger/LESSONS；保存 GitHub 全状态 44 张 Issue（37 OPEN、7 CLOSED）与 66 张 PR（开放 #106、#110）清单及正文。纳入 fixed-in-dev/needs-human/已关闭项，单独复核 #78 七项既有指纹及 #87 的 fixed-in-dev 进展。没有产生新候选，未调用 dedupe 注册假指纹、未新建 Issue；不得把本轮记为完成巡检后的 NO_NEW_FINDING。
- **已知状态刷新**：#98 的 PR #108 已于 `2026-12-04T17:29:18Z` 合入上述 dev，Issue 仍 OPEN/fixed-in-dev；其两个指纹改为 MERGED，等待包含修复的正式发布。#105/PR106、#107/PR110 仍在各自 Close 流程，不重复派工；#109 两项保持待处理。
- **覆盖边界**：仅进行 Leader 状态排查与账本维护，未运行业务测试、未产生新复现、未刷新任何模块的深度巡检日期。上一轮及更早的 INCOMPLETE 记录继续保留，不将本轮作为重试或补完。
- **每日汇总**：实际回读 PR #81 的 mergedAt 为 `2026-12-04T04:03:17Z`，且文件清单含 open-ledger；没有已合并的 agent/loop-memory 汇总 PR。本轮不足 24h，仅同步固定滚动分支，不新提汇总 PR。最早 `2026-12-05T04:03:17Z`（CST 12:03:17）且有未汇总内容时再提一张账本 PR 到 dev。

<!-- loop-open:open-20261204T1830Z -->

### 2026-12-04 18:30 UTC · open-20261204T1830Z（CST 12-05 02:30）

- **固定基线**：开轮 fetch 后锁定 `dev@eceaf9b6e8d7a03153dc1654945066a91d1fae1b` / tree `8a78134ee2ddebc6fbe3d479faa3d92343d27d6d`。
- **并发决定：DEFERRED_CAPACITY**。Leader 正式取得守卫槽时登记为 4/6；派发前 Orca `agent list` 实际显示 5 个 working 会话（Leader、Close、Close Release、两个独立 Close QA），仅余 1 个实际执行位置，两路同时启动将达到 7，超过硬顶 6。`guard --role open-a` 虽取得第 5 个登记槽，仍未启动 chat，随后已释放该预留。本轮没有启动 open-a/open-b 新 chat；守卫登记与活跃 Bot chat 快照有差异时按更保守的实际并发控制，不以登记余量推断可派发两路。
- **全量去重输入**：读取 `origin/dev` 与 `origin/agent/loop-memory` 的 open-ledger/LESSONS；保存 GitHub 全状态 44 张 Issue（37 OPEN、7 CLOSED）和 66 张 PR 的完整正文、状态与标签，开放 PR 为 #106、#110。查重包含 fixed-in-dev、needs-human、已关闭/重复记录，特别纳入 #78 七项与 #87，以及 #98、#103、#105、#107、#109。没有新候选，不注册占位 fingerprint，不新建 Issue，不重复派发在途修复。
- **覆盖边界**：仅完成 Leader 状态排查、清单去重与账本维护，没有业务复现或业务测试，不将本轮标成完成巡检后的 NO_NEW_FINDING，也不刷新模块深度巡检日期。更早的 INCOMPLETE 原始记录保留，不重试原样任务。未运行 cleanup 或变更其他轮次槽位。
- **每日汇总**：通过 PR #81 的真实 `merged_at=2026-12-04T04:03:17Z`、文件清单及 dev 上 open-ledger 路径历史确认最近账本合入；尚不足 24h，且无其他已合并的 agent/loop-memory 汇总 PR。本轮仅推送固定滚动分支。最早 `2026-12-05T04:03:17Z`（CST 12:03:17）且存在未汇总内容时再提一张 PR 到 dev。两分支现有 LESSONS 没有 Seen ≥ 3 的条目。
- **执行证据**：`open-20261204T1830Z/` 保存固定基线、GitHub 清单、两分支记忆副本、Orca 活跃会话与 Loop 登记快照。收口释放本轮 Leader 槽，保留其他轮次的登记与工作。


<!-- loop-open:open-20261204T193300Z -->

### 2026-12-04 19:30 UTC · open-20261204T193300Z（CST 12-05 03:30）

- **固定基线**：开轮 fetch 后锁定 `dev@eceaf9b6e8d7a03153dc1654945066a91d1fae1b` / tree `8a78134ee2ddebc6fbe3d479faa3d92343d27d6d`。该 SHA 的三系统 × Node 20/22 六项 CI 均为 completed/success；主 checkout 保持干净，不以其旧 HEAD 代替远端基线。
- **并发决定：DEFERRED_CAPACITY**。Leader 取得守卫后登记为 6/6；正式申请 open-a 时返回 `Concurrency cap reached (6/6); deferring open-a to protect upstream 10-session limit`，没有取得角色槽位。同期 Orca 只读快照也显示 6 个 working 会话（3 个 Leader、3 个 Close）。本轮未启动 open-a/open-b chat，不重试抢占容量；没有裸 worker 或嵌套 subagent。
- **全量去重输入**：保存全状态 44 张 Issue（37 OPEN、7 CLOSED）和 68 张 PR 的完整正文、状态及 Issue 标签，读取 `origin/dev` 与 `origin/agent/loop-memory` 两分支的 open-ledger/LESSONS。开放 PR 为 #106、#110、#111、#112，分别对应 #105、#107、#109、#26；沿用各自 Close 负责会话，不重复派工。查重包含 fixed-in-dev、needs-human、已关闭记录，特别拆分核对 #78 的七项指纹，并纳入 #87、#98、#103 等已合入 dev 的问题。没有新候选，不注册占位 fingerprint，新增 Issue 0 张。
- **覆盖边界**：本轮仅完成 Leader 状态排查、去重输入核验和滚动账本维护，未运行业务复现或业务测试，不记为完成巡检后的 NO_NEW_FINDING，不刷新模块深度巡检日期。保留更早的 INCOMPLETE 记录及其边界。PR106 的 priorityMerge 继续保留，由原负责会话处理；未运行 cleanup 或变更其他轮次槽位。
- **每日汇总**：回读 PR #81 的 `mergedAt=2026-12-04T04:03:17Z` 并确认文件清单包含 open-ledger；dev 路径历史没有更新的账本合入，全部 PR 中也没有已合并的 agent/loop-memory 汇总。本轮不足 24h，仅同步固定滚动分支，不提汇总 PR。最早 `2026-12-05T04:03:17Z`（CST 12:03:17）且有未汇总内容时再提一张 PR 到 dev。两分支现有 LESSONS 均无 Seen ≥ 3 条目。
- **执行证据**：`open-20261204T193309Z/` 保存 GitHub 全量清单、两分支记忆副本、固定基线 CI、并发登记及 Orca 活跃会话快照；本轮跟踪事项为「Open 03:30 并发核验、去重与滚动账本同步」。收口只释放本轮 Leader 槽，open-a 申请被拒且 open-b 未申请，均无本轮 worker 槽待释放。

<!-- loop-open:open-20261204T203040Z -->

### 2026-12-04 20:30 UTC · open-20261204T203040Z（CST 12-05 04:30）

- **固定基线**：开轮 fetch 后锁定 `dev@eceaf9b6e8d7a03153dc1654945066a91d1fae1b` / tree `8a78134ee2ddebc6fbe3d479faa3d92343d27d6d`；三系统 × Node 20/22 六项 CI 均 completed/success，主 checkout 干净。
- **并发决定：DEFERRED_CAPACITY**。Leader 正式取得守卫时登记 5/6，Orca 同时显示 5 个 working 会话，只剩一个实际位置，无法并行启动两路。后续派发前快照已有 6 个 working（2 Close、2 Close QA、2 Leader），而守卫登记为 5/6；按实际并发的更保守值收口。本轮未申请 Open 角色预留槽，也未启动 open-a/open-b 新 chat、裸 worker 或嵌套 subagent。
- **全量去重输入**：保存 GitHub 全状态 44 张 Issue（37 OPEN、7 CLOSED）与 69 张 PR 的完整正文、状态和 Issue 标签，读取固定 dev 与滚动分支 `aee33e99197785654f89301283be9904129b1df0` 的 open-ledger/LESSONS。开放 PR #106/#110/#111/#112/#113 分别覆盖 #105/#107/#109/#26/#60，沿用各自负责会话；包含 fixed-in-dev、needs-human、已关闭及重复记录，特别核对 #78 七项既有指纹和 #87 的 fixed-in-dev 状态。没有新候选，不注册占位 fingerprint，新增 Issue 0 张。
- **覆盖边界**：仅进行 Leader 状态排查、去重资料核验和滚动账本维护，没有业务复现或业务测试，不记为完成巡检后的 NO_NEW_FINDING，不更新模块深度巡检日期。保留所有历史 INCOMPLETE 及其验证边界。PR106 的 priorityMerge 留给原负责会话；未执行 cleanup 或改动其他轮次守卫。
- **每日汇总**：回读 PR #81 的 `mergedAt=2026-12-04T04:03:17Z` 及 open-ledger 文件记录，全部 PR 中没有 agent/loop-memory 汇总 PR；不足 24h，本轮仅更新固定滚动分支。最早 `2026-12-05T04:03:17Z`（CST 12:03:17）且有未汇总内容时再提一张账本 PR 到 dev。两分支当前 LESSONS 均无 Seen ≥ 3 条目。
- **执行证据**：`open-20261204T203040Z/` 保存固定基线、GitHub 全量快照、两分支账本/教训、CI、Orca 活跃会话与 Loop 守卫快照。收口只释放本轮 Leader 槽；本轮未启动 worker，没有 Open 角色槽待释放。

<!-- loop-open:open-20261204T2130Z -->

### 2026-12-04 21:30 UTC · open-20261204T2130Z（CST 12-05 05:30）

- **固定基线**：`dev@6584e121006aef213827f8e16f1407b32596acbd` / tree `a7282d28430addb662549f941177e2142280f512`；收口重读该 SHA 的三系统 × Node 20/22 六项 CI，均 completed/success。收口时远端 dev 已推进至 `1c151fb92ea8691ff9baad9a112a5ec6c57778f5`，六项 CI 同样全绿；本轮动态证据仍只归属固定基线，不替换测试 SHA、不将开放 PR 能力当作基线已验行为。
- **接管与并发**：原 Leader `64aeea5f` 空闲回收后回邮唤醒遇 `agent_kept_running_unreachable`，由新 Leader `72286300-d2e2-4302-b428-49f2dcb71f6f` 仅接管收口。预检 status 确认有容量，再取得自身 leader guard，登记为 3/6，外部 worker 0；open-a/open-b 已完成并各自释放预留槽，已核对释放凭据。两路实际 turn_context 的预检及正式回合均为 `codex / xingchiapi/gpt-6.1-sol / xhigh`。没有重跑调研、启动新角色 chat、裸 worker 或嵌套 subagent。
- **Open A**：NEW_FINDING / P2，`translate-retranslate-resume-drops-intent-and-skips-old-cache` → [#114 / A](https://github.com/qianxi-00/dsh-paper-workbench/issues/114)。真实 manager → ai → store、合成段落及可取消假 transport：已有旧译文的重译在暂停后继续，恢复覆盖原 retranslate 意图，旧缓存被当成本轮已完成，零次调用即 done。单段与多段各 exit 1 / 9 PASS、2 FAIL；新 manager 从持久记录恢复 exit 1 / 10 PASS、2 FAIL；正常暂停恢复10/10、无旧缓存失败恢复7/7、不暂停重译4/4、原专项12/12。后续验收须区分本轮已完成与历史缓存、避免重复重译已完成部分，并补真实进程冷重启；本轮新 manager 不冒充冷重启。
- **Open B**：NEW_FINDING / P2，`paper-markdown-export-swallows-study-note-read-error` → [#114 / B](https://github.com/qianxi-00/dsh-paper-workbench/issues/114)。真实 API/存储与完整原版 app.js 的原仓 DOM/VM 平台夹具：studyNoteList 单次 EIO 被 paper.exportMarkdown 的 catch 转为空数组，导出漏掉已保存且修订的笔记，真实前端仍下载并提示导出成功。exit 1 / 11 PASS、3 FAIL（同一根因的 API/文件/UI 表象）；正常导出、合法空库、直接 list 拒绝、故障解除后恢复、源笔记仍在均通过。首次笔记页选择器误匹配已在夹具中更正并保留原输出，不作为产品缺陷。
- **全量去重与唯一建单**：收口读取 GitHub 全状态44张 Issue / 69张 PR完整正文、状态和标签，以及 dev / agent/loop-memory 两分支账本与 LESSONS、#87评论；创建前再次重读全状态Issue，正文/标题无变化。逐项排除 #78 七项、#45/PR50 的 explain 共享 try 丢弃另一成功读取、#87/PR101 切篇迟到标注、#98/PR108 PDF来源/批注实例、#103/PR104 元信息/忙状态/迁移，以及 #109/PR111、#26/PR112、#60/PR113、#34 和 fixed-in-dev/needs-human/已关闭记录。两指纹均无已有登记，仅创建一张合并 Issue [#114](https://github.com/qianxi-00/dsh-paper-workbench/issues/114)，正文分别保留复现、验收、正常对照和关键内联脚本；创建后回读正文逐字一致。随后两次 v4 dedupe 均 duplicate:false，分别关联114；创建后总数45张Issue，不额外顺延候选。
- **隔离与边界**：两角色固定源码导出均223/223文件一致；无凭据白名单子环境、随机数据目录，外部网络尝试0；B外部进程尝试0。Leader仅审核已有报告、脚本、日志、原始结果和身份，没有重跑业务测试。真实浏览器/DSH、真实用户文库/PDF/Vault、付费模型/OCR、远端数据库、其他OS及完整测试矩阵未验；没有观察到B源数据库笔记丢失。Issue内B复现包装器仅将本机repo路径常量改为可配置路径，该移植改动未另行执行，不记作新增实测。
- **每日汇总**：实际回读 PR #81 `mergedAt=2026-12-04T04:03:17Z`；全状态PR中无新的 agent/loop-memory 汇总PR。收口时仍早于 `2026-12-05T04:03:17Z`（CST 12:03:17），不足24h，本轮只更新固定滚动分支的 open-ledger，不提汇总PR，不向dev直接推送。两分支 LESSONS 均无 Seen ≥ 3 条目，本轮不调整其计数或晋升AGENTS规则。
- **证据与收口**：本轮目录 `~/loop/dsh-paper-workbench/open-20261204T2130Z/` 保留两路报告与原始产物；`closeout/` 保存最新GitHub清单、两分支记忆、去重裁决、53份产物SHA256索引、Issue正文及回读、基线/当前dev六CI证据和账本写入回读。checkpoint置为DONE，Orca「完成12月5日05:30 Open巡检与去重记录」闭环；结束仅释放接管Leader自身guard，不触碰任何Close/QA/Close-Release会话、claim或worktree。

## 2026-12-05 Open 06:30 — A INCOMPLETE，B 新增 #115，轮次收口

- **轮次与固定基线**：`open-20261204T223222Z`；`dev@1c151fb92ea8691ff9baad9a112a5ec6c57778f5` / tree `f05a280e19981df230647014b44be5354c8c6dad`，六项原生 CI 全部 completed/success。全部巡检使用这一固定业务快照。
- **并发与运行参数**：首次准备派发时实际活跃会话短暂达 5/6，暂缓；后续容量恢复才通过 guard 并向专属 open-a/open-b 各开新 chat。实际 turn_context 均为 `codex / xingchiapi/gpt-6.1-sol / xhigh`。未拉起裸 worker 或嵌套 subagent。
- **Open A — INCOMPLETE**：chat `1d70aab9-68f9-45ca-8964-f6c86564e1d4` 原回合报错 `Codex stopped this response after a safety check. Review your request and send again.`；未重试原任务。正式收尾报告确认候选测试 **0 次**、没有失败/正常对照、全量逐条根因排除未完成，不能记为 NO_NEW 或有效发现。仅保留 171 个固定 SHA 文件导出，最终 blob 差异 0、主仓干净等准备事实。该路预留 guard 已释放。
- **Open B — NEW_FINDING / P2**：chat `1b69f91f-7b0b-4a39-b623-f288906bf5b4`，正式 handoff `msg_0efbe6e42687`。原版 Workbench 的框选截图降级为本地 `conv.attach` 后缺少提交代次重校验；切篇或会话 A→B→A 后旧提问仍入队并返回成功，切篇时可把论文焦点写回旧篇。原生上传相同时序、直接 A→B、附件失败和正常提交对照均符合预期。最终探针 exit 1 / **29 PASS、5 FAIL、8 场景**，5 条失败属于一个根因；原有专项 exit 0 / **14 PASS**。224 个导出源码 Git blob 一致，执行后 SHA256 差异 0。
- **验证边界**：仅原仓完整客户端 + VM/React/假宿主，不代表真实浏览器或 DSH 验收；未动态验证真实后端持久化、模型消耗或跨会话串写，未触及真实文库、数据库、凭据、外网服务或付费模型，也未运行全套测试。Leader 只核对证据，没有代替 Bot 执行业务测试。
- **全量去重与建单**：建单前刷新 **45 张全状态 Issue（含正文、评论、标签）与 69 张 PR**，并核对 dev / agent/loop-memory 两分支账本与 LESSONS。相对派发快照，仅 #52 有修复进度，与本候选无关；#78 七项、#87、#98、#103、#105、#107、#109、#114、PR111/112/113、全部 fixed-in-dev/关闭项及 needs-human 清单均已核对。`v4 dedupe` 初次登记返回 `duplicate:false`。Leader 只创建 **1 张 [#115](https://github.com/qianxi-00/dsh-paper-workbench/issues/115)**，正文含完整可运行复现材料、正常对照、原始结果、去重说明、验收清单与边界；已逐字回读验证。正文 SHA256 `6ad7b1a1b37ec302ce71cc35defd89d3a7607e9ab115f8b88866cf36e3850d3c`。

| fingerprint | 状态 | Issue / 结论 |
| --- | --- | --- |
| `native-crop-local-attachment-completion-skips-context-generation-guard` | OPEN / P2 | [#115](https://github.com/qianxi-00/dsh-paper-workbench/issues/115)：本地截图附件迟到完成后遗漏提交代次保护，切篇或会话 ABA 仍发送旧请求并可回写旧焦点 |

- **汇总与教训**：最近账本汇总合并为 PR81，`mergedAt=2026-12-04T04:03:17Z`；本次收口距其不足 24 小时，只同步滚动分支，不另提 dev 汇总 PR。每日门槛最早 `2026-12-05T04:03:17Z`（北京时间 12:03:17）。两分支 LESSONS 最高 Seen=2，本轮没有 Seen≥3 晋升项。
- **证据与后续**：Leader chat `33382137-c66c-4fb2-82e4-bd8f17a9c70f`；事项“完成 12月5日06:30 Open 巡检与去重记录”。证据目录 `C:/Users/15146/loop/dsh-paper-workbench/open-20261204T223222Z/`，A 正式报告 `open-a/report.md` / `integrity-after.json`，B 正式报告 `open-b/REPORT.md` / `dedupe.md` / `probe-results.json` / `guard-release-proof.json`，Leader 收口材料在 `closeout/`。A、B 预留槽均已释放，Leader 最终收口再释放自身槽；不释放其他轮次槽。#115 留待日常 Close 按优先级原子认领，未代写修复或进入发布流程。本轮行政收口，不表示 A 完成了巡检。

<!-- loop-open:open-20261204T233041Z -->

### 2026-12-04 23:30 UTC · open-20261204T233041Z（CST 12-05 07:30）

- **固定基线**：开轮 fetch 锁定 `dev@885a28f5a94c91d12dd8d9abecad1cc8d3542788` / tree `76808b481496766753b3167ef8d258fb8b4f02b1`；收口再次 fetch 后仍一致。两个角色均以同一固定 Git archive 执行，不取在途 PR 源码；各自225/225个Git blob一致，执行前后SHA256差异0。
- **专属会话与并发**：open-a 新chat `2be9af17-e6fe-4d35-9058-2a1560e8a1ca` / question `msg_72fc646deae1`，open-b 新chat `4f0a0350-1c20-414f-9f81-c8bfb461c4e1` / question `msg_5171b9757a09`。显式 `codex / xingchiapi/gpt-6.1-sol / xhigh`，Leader回读两个rollout第6、19行，预检及正式turn_context均xhigh。guard峰值6/6，没有裸worker或嵌套subagent；A/B均已通过原question正式回邮并分别释放本轮-a/-b槽。
- **Open A：NO_NEW_FINDING**。限定日志生命周期、SSE订阅结束/取消、原生session引用和提交目标检查。原jobs55/55、session26/26、native-client6/6、native-workbench14/14，补充lifecycle10/10，5进程均exit0，共111通过。已知#30异步日志读/清失败只读排除，未重新复现；专项正常通过不表示#30已修复。首轮辅助脚本将Windows路径直接传给--import导致模块加载前ERR_UNSUPPORTED_ESM_URL_SCHEME，修正为file URL后才得到最终结果；原日志保留，不计为产品发现。A的local-only preload仅限制本地检查网络，非Close开发/QA验收证据。
- **Open B：NO_NEW_FINDING**。完整原app.js+原DOM夹具经内存RPC接真实library API/store，4篇合成论文的addedAt倒序、分类分组、标题/标签/分类/arXiv/年份过滤、搜索临时折叠、分类新增/清空/移动、100字符放行/101字符拒绝、不存在论文拒绝、标签替换/清空及磁盘/index一致性，共20 PASS/0 FAIL/0 SKIP，包装器和业务进程均exit0。首轮跨VM数组deepEqual夹具错误造成7PASS/13FAIL，仅修比较归一化后复跑；没有产品修复，不把首轮失败登记为缺陷。标签通过真实API编辑再由原UI刷新，不声称存在独立标签编辑UI。
- **全量去重与零建单**：起始46张全状态Issue/69张PR完整正文与两分支open-ledger/LESSONS均由两角色逐条读取，涵盖fixed-in-dev、needs-human、CLOSED及#78七项、#87。收口重读46张Issue/70张PR；Issue正文/状态/标签与初始相同，新增PR116仅处理已知#52。#109/PR111已合入dev；#26/PR112、#60/PR113及#49阻塞留原负责方，#114/#115不重复。两路均无新候选，不注册占位fingerprint，不调用写入dedupe，本轮新增Issue **0**；没有补造问题或续跑历史INCOMPLETE原任务。
- **隔离与证据边界**：仅Windows/Node24.20.0，本轮无凭据白名单子环境，导入前隔离data/profile/temp并设置AGENTS第7节环境，网络尝试均0。A用内存传输/EventEmitter/AsyncIterator及假宿主，B用原DOM/VM和真实隔离store；未验真实HTTP socket/背压、真实DSH/浏览器、在线检索、延迟/并发/跨进程/崩溃恢复、真实PDF/Vault/外部DB、付费模型/OCR或其他OS/Node。没有运行完整npm test或本轮CI，131个通过检查仅归属所列断言，不等于两个模块全覆盖或独立QA。Leader只审核已有产物、哈希、身份和输出，不代跑业务测试。
- **每日汇总**：最新账本合入PR81 `mergedAt=2026-12-04T04:03:17Z`，收口仍不足24h。仅同步固定滚动分支 `agent/loop-memory` 的此文件；最早 `2026-12-05T04:03:17Z`（CST 12:03:17）且有未汇总新增内容时再提1张汇总PR。两分支LESSONS最高Seen=2，无Seen≥3晋升项。
- **行政收口**：Leader chat `081ae74c-37b3-4cb9-b711-f5fe357b7e1b`，Orca事项「07:30 Open 双路巡检、去重与滚动账本收口」。证据目录 `C:/Users/15146/loop/dsh-paper-workbench/open-20261204T233041Z/`，A/B各自REPORT、脚本/原输出/身份/guard凭据已保留，Leader `closeout/`保存最终去重清单、正式turn_context和角色产物SHA256核验。账本以文件blob作CAS写入并精确读回后完成事项，Leader最终释放自身槽；不触碰其他Close/QA/Release的guard/claim/worktree。

<!-- loop-open:open-20261205T003046Z -->

### 2026-12-05 00:30 UTC · open-20261205T003046Z（CST 12-05 08:30）

- **固定基线**：开轮fetch锁定`dev@9b58d97efc98572962f7963ed05cfefa64bc2dc7` / tree `454831780d0f097e6dfd9f389ecce41ff47a9721`，已包含PR112；收口再次fetch仍同一SHA。A/B均以该版Git archive隔离导出，不切换源基线。Leader只审核产物、哈希、身份和输出，不代写业务修复或代跑业务测试。
- **专属会话与并发**：A新chat`f654fa04-c459-43b1-b687-19a48f78dee7` / question `msg_9e15dfbd344f`，B新chat`ff474835-2748-4a16-b50b-4e8560f779e0` / question `msg_6f8205483d97`。显式`codex / xingchiapi/gpt-6.1-sol / xhigh`，Leader核验预检及正式turn_context（A第6/17行，B第6/21行）均xhigh；派发前分别guard且总并发未超过6，没有裸worker或嵌套subagent。两路任务均要求防御性单元测试/边界一致性校验，隔离合成数据检查预期拒绝与正常放行，不写攻击载荷。
- **Open A：INCOMPLETE**。原rollout在`2026-12-05T00:54:42.127Z`记录`Request blocked by cyber policy.` / `cyber_policy`，Orca正式通知执行失败、未回答原question。已完成固定快照和去重载入，但没有正式报告、最终探针结果或已确认候选。Leader仅归档既有只读事实，并校验225个原始Git blob一致；不将准备中的适配器生命周期检查算作完成、不刷新该模块深巡日期、不重试本次或历史中断任务。确认agent为done后代为释放本轮-a槽。
- **Open B：NO_NEW_FINDING**。原`paper-context`模块与完整原`app.js`的仓库DOM/VM夹具检查引用页/块/章节、旧版本退页、关联与参数拒绝、拒绝后恢复及`reader-navigate`，22项上下文/引用生成+12项阅读器，共34 PASS/0 FAIL/0 SKIP，exit0。225个Git blob逐一一致，执行前后SHA256差异0；主checkout前后HEAD均`885a28f5a94c91d12dd8d9abecad1cc8d3542788`且无未提交修改，没有把主checkout当测试基线。首轮辅助探针误调用不存在的setFocus及错误要求可选blockId=null，共12PASS/15FAIL/exit1；依实际set(args)契约修正探针后复跑，原始attempt-1完整保留，属于探针错误，不登记产品缺陷。
- **全量去重与零建单**：起止均46张全状态Issue（39OPEN/7CLOSED）与70张全状态PR，完整正文/状态/标签已存档；统一受控输出脱敏后比对，Issue正文/状态/标签未变。覆盖两分支open-ledger与LESSONS、#78七项、#87、fixed-in-dev、needs-human（当前0）和关闭项。#109/PR111、#26/PR112、#107/PR110均已合入dev并标fixed-in-dev但仍OPEN；在途PR113（#60）/PR116（#52）、#114/#115及#49原负责方不变。本轮没有高置信新候选，新增Issue **0**，不注册占位fingerprint或写入dedupe，不把A的INCOMPLETE改记为无新增。
- **隔离与验证边界**：仅Windows x64/Node24.20.0。B导入前隔离随机data/profile/temp，设置AGENTS第7节标准环境并使用无凭据白名单；记录network=0、childProcess=0（本地preload计数，非OS网络沙箱证明）。上下文存储为内存替身，DOM/VM滚动只记录调用；没有真实浏览器像素、DSH Host/RPC认证、完整client生命周期、真实磁盘上下文、PDF/Python/OCR、文库/Vault/外部DB、跨进程/冷重启、其他OS/Node、完整npm test或本轮CI证据。34项通过仅覆盖列明断言，不代表整个模块或宿主验收，也不作为Close独立QA。
- **每日汇总**：最新账本合入仍为PR81 `mergedAt=2026-12-04T04:03:17Z`，本轮收口未满24h。仅CAS同步固定滚动分支`agent/loop-memory`的此文件；最早`2026-12-05T04:03:17Z`（CST12:03:17）且有未汇总内容时再提1张账本汇总PR，不额外触发dev六矩阵。
- **行政收口与证据**：Leader chat`ad7a8d8a-8fb2-4965-bbb8-01784a683c21`，Orca事项「Open 08:30 固定 dev 巡检、去重与账本同步」。证据目录`C:/Users/15146/loop/dsh-paper-workbench/open-20261205T003046Z/`，A为`open-a-INCOMPLETE.md`/`open-a-read.json`，B为`open-b/REPORT.md`、最终/首轮脚本及输出，Leader为`leader-evidence-review.json`、运行参数与final-issues/final-prs。B经原question正式回邮并释放-b；A确认done后已代释放-a；Leader账本精确读回后释放自身槽，不操作其他轮次guard/claim/worktree。本轮行政收口保留A未完成状态。

<!-- loop-open:open-20261205T013048Z -->

### 2026-12-05 01:30 UTC · open-20261205T013048Z（CST 12-05 09:30）

- **固定基线**：开轮fetch锁定`dev@9b58d97efc98572962f7963ed05cfefa64bc2dc7` / tree `454831780d0f097e6dfd9f389ecce41ff47a9721`；收口再次fetch仍为同一SHA。两个角色均获同一固定基线任务。B的225个源码blob初末一致，Leader对固定Git tree逐项独立核验225/225，差异0；主checkout没有作为业务测试基线。
- **专属会话与并发**：A新chat`20e52b02-753c-41c8-9826-b2d8d4637bce` / question `msg_74e340af4c9f`；B新chat`1765f195-fe54-4c5c-97c1-fe0eff543dc6` / question `msg_53d7140930a9`。显式`codex / xingchiapi/gpt-6.1-sol / xhigh`，Leader核验两个rollout预检及正式turn_context第6/19行均xhigh。派发前分别guard，峰值5/6，无裸worker或嵌套subagent。任务使用防御性单元测试/边界一致性校验，仅隔离合成数据验证预期拒绝与正常放行，不写攻击载荷。
- **Open A：INCOMPLETE**。已确认固定SHA/tree、建立隔离快照并进行去重载入和部分静态阅读；没有已完成动态复现、正式报告或可提交候选。原rollout于`2026-12-05T01:40:39.070Z`记录`stream disconnected before completion: 星驰一千刀: Upstream request failed`，`codex_error_info=other`。Orca通知未回答正式question，agent show确认done后Leader释放本轮-a槽。没有证据归因为cyber_policy，不把准备/静态疑点登记为无新增，不更新模块深巡日期，不重试原任务。
- **Open B：NEW_FINDING / P2**，`standalone-chat-enter-ignores-ime-composition-sends-draft`，见[#117](https://github.com/qianxi-00/dsh-paper-workbench/issues/117)。完整未改app.js+原仓DOM/VM夹具中，独立直开页local与session两种聊天的`isComposing=true` Enter都提前提交一次、清空draft并重建textarea；六项失败属于同一根因。补充探针20 PASS/6 FAIL/0 SKIP，exit1；组词字母、普通Enter、Shift+Enter、组词后按钮对照符合预期，`native=1`无插件输入框对照通过。原reader bridge 56 PASS/0 FAIL，exit0。两个进程stderr为空，业务网络尝试0；尚未修复。
- **全量去重与建单**：起止建单前均46张全状态Issue、70张全状态PR完整正文，含CLOSED/fixed-in-dev/needs-human及#78全部七项、#87。B逐项审计116条记录，Leader刷新远端并复核邻近#109/PR111导航按键与会话读取、#87/PR101及#115异步上下文、#103、#105、#114，根因不同；PR113(#60)/PR116(#52)仍在途。五张历史Issue正文有变化、状态与标签集合未变，最新正文中没有IME同根因登记。两分支open-ledger/LESSONS和`v4 dedupe`均未命中，本轮仅创建一张Issue #117并精确读回完整正文。未接续#49或其他Close任务。
- **隔离与验证边界**：仅Windows/Node24.20.0、原app.js+DOM/VM键盘单元边界；导入前隔离data/home/temp、应用AGENTS第7节标准环境及无凭据白名单子进程。local fake SSE/session.ask传输只确认payload发出，没有真实模型/费用或持久历史证据。默认`native=1`把输入交给宿主，已证影响仅文档保留的独立直开聊天；真实Windows输入法、浏览器/DSH Desktop、其他OS/Node、`isComposing=false && keyCode=229`及compositionend时序未验。未运行完整npm test；56项原专项通过不表示本缺陷已修复。Leader仅核验原有产物、哈希、身份和输出，没有代跑业务测试。
- **每日汇总与教训**：PR81最新账本初始合入`mergedAt=2026-12-04T04:03:17Z`，固定dev账本仍是该初始版本；本轮不足24h，仅CAS更新固定滚动分支`agent/loop-memory`此文件并精确读回。最早`2026-12-05T04:03:17Z`（CST12:03:17）且有未汇总新增内容时再提一张账本汇总PR。两分支LESSONS最高Seen=2，无本轮晋升项。
- **行政收口与证据**：Leader chat`e1b44a07-8eb6-43fa-8e85-7540ff53c760`，事项「09:30 Open 巡检、去重与滚动账本同步」。证据根`C:/Users/15146/loop/dsh-paper-workbench/open-20261205T013048Z/`；B为`open-b/REPORT.md`、完整probe/准备片段、原stdout/stderr及manifest/guard凭据，A为`open-a-INCOMPLETE.md`/`open-a-read.json`/snapshot.json，Leader为`leader-evidence-review.json`、final-issues/final-pulls、created-issue.json与运行参数核验。B已正式回邮并释放-b；A确认done后已代释放-a。账本远端精确读回后释放Leader槽并完成事项，不操作其他轮次guard/claim/worktree；行政收口保留A未完成状态。

<!-- loop-open:open-20261205T023048Z -->

### 2026-12-05 02:30 UTC · open-20261205T023048Z（CST 12-05 10:30）

- **固定基线**：开轮 fetch 后锁定 `dev@9b58d97efc98572962f7963ed05cfefa64bc2dc7` / tree `454831780d0f097e6dfd9f389ecce41ff47a9721`。该 SHA 的六项原生 CI 均 completed/success，run `47455050506`。主 checkout 为干净 dev；Leader 只执行状态、去重与账本维护，没有业务复现或业务测试。
- **并发决定：DEFERRED_CAPACITY**。Leader 取得 guard 后为5/6。准备期间登记曾降至4/6，但 Orca 实际 working 为5，仅余一个实际位置，无法并行启动两路。后续快照实际 working 达6（两名 Leader、三名 close-qa、一名 close-release）。open-a 的短暂预留返回activeCount=6，但在实际并发复核后未启动任何chat，并立即释放该未使用预留；open-b未申请。本轮没有专属Open新chat、裸worker或嵌套subagent，不抢占其他轮次槽位。
- **全量去重输入**：存档全部47张Issue（40 OPEN、7 CLOSED）与72张全状态PR的正文、状态和Issue标签，读取固定dev与`agent/loop-memory`两分支的`open-ledger.md`和`LESSONS.md`。开放PR #113/#116/#118/#119分别覆盖#60/#52/#115/#54；沿用原负责会话。已拆分核对#78全部七项指纹，并纳入#87、fixed-in-dev、needs-human及关闭记录。无本轮候选，不调用写入dedupe，不登记占位指纹，新增Issue **0**。
- **覆盖边界**：本轮为容量延期，不能记为完成巡检后的NO_NEW_FINDING，不更新任何模块的深度巡检日期。历史INCOMPLETE和已验证事实原样保留，不续跑原中断任务。没有运行cleanup、修改业务代码或推进发布。
- **每日汇总与教训**：实际回读PR #81的`mergedAt=2026-12-04T04:03:17Z`及文件清单；dev账本路径历史仍只有初始账本提交，全状态PR中没有新的`agent/loop-memory`汇总PR。本轮未满24h，仅同步固定滚动分支。最早`2026-12-05T04:03:17Z`（CST12:03:17）且有未汇总内容时再提一张账本PR到dev。两分支LESSONS最高Seen=2，没有Seen≥3晋升项。
- **执行证据与收口**：Leader chat `220c48e9-5c92-489d-92ae-27e48d642f22`，事项「完成10:30 Open固定基线巡检与去重账本同步」。证据目录`C:/Users/15146/loop/dsh-paper-workbench/open-20261205T023048Z/`保存GitHub全量快照、双分支记忆、CI、账本路径历史、PR81读回、实际working及守卫快照、未使用预留释放凭据。账本按文件blob做CAS追加并精确读回后完成行政收口，最终只释放本轮Leader槽；其他Close/QA/Release守卫、claim和工作区均保留。后续沿用既有半点Open定时入口重新评估容量。

<!-- loop-open:open-20261205T033000Z -->

### 2026-12-05 03:30 UTC · open-20261205T033000Z（CST 12-05 11:30）

- **固定基线**：`dev@85af98d8b0c48d2e1ea4cb3fe59fb11703113693` / tree `c9b454f6d8fb94d61097eac586dff393f66bf420`；该SHA六项原生CI均completed/success，run `47469523756`。收口刷新发现dev推进至`4599764af86d20780941f3f4a7894ee059145a3a`，六项CI绿；调研始终只绑定原固定SHA，未随dev漂移。相关导入后端两文件无变更。
- **派发与参数**：Leader初次guard计1而实际working为3，按实际数保守决策；两路预留guard分别返回5/6与6/6，显式`agent launch --agent codex --model xingchiapi/gpt-6.1-sol --effort xhigh --surface chat`启动专属open-a新chat`7592b291-6905-49d4-a0b9-bec0e1f9d715`和open-b新chat`d52108eb-a54b-4838-a358-b20b81049caa`。正式question为`msg_df2d5d89ef01`/`msg_e8a1521893ca`；两份实际rollout turn_context均为指定模型与xhigh且与question同turn，未仅依赖静态配置。无裸worker或嵌套subagent。
- **Open A：NEW_FINDING / P2**。指纹`db-import-invalid-paper-shape-coerced-empty-replace-clears-data`。真实db.import对非法论文null/数组及错误集合形状归一化为空，显式replace成功清四类内容且新进程仍为空；SQLite和JSON各21PASS/13FAIL加新进程2PASS/1FAIL，共46PASS/28FAIL。原db专项分别27PASS/0FAIL和26PASS/0FAIL。合法完整备份、merge、显式合法空内容replace、相邻论文、既有格式拒绝与失败回滚有通过对照。默认UI固定merge，未证清空旧数据；外置SQL只有共享归一化静态证据。225源码文件初末blob一致。已登记唯一新Issue [#121](https://github.com/qianxi-00/dsh-paper-workbench/issues/121)，正文已精确读回，v4 dedupe登记REPORTED。
- **Open B：NEW_FINDING / P2**。指纹`reader-search-stale-query-response-overwrites-newer-query-and-navigation`。完整原app.js+原仓DOM/VM夹具复现同篇搜索旧成功覆盖新命中并跳旧段落、旧失败抹掉新结果、清空后旧结果复现；28PASS/6FAIL/0SKIP，原reader专项56PASS/0FAIL。正常顺序/清空/失败恢复、切篇与ABA拒绝对照通过。网络/外部进程尝试均0，225源码初末一致，checkout前后干净。未验证真浏览器/DSH/PDF视觉或真实搜索后端，无数据丢失结论。最终报告通过原question回邮，结果并入同一Issue #121的B段，未另为B建单。
- **全量去重**：启动47张Issue（40OPEN/7CLOSED）和73张全状态PR，收口刷新49张Issue（41OPEN/8CLOSED）和74张PR；含fixed-in-dev、needs-human、#78七项与#87，并读32条旧Issue评论及#122新增关闭说明。核对两分支open-ledger/LESSONS。A与备份范围/Markdown读取失败/提交回滚/迁移不同；B为有效doc、同篇同openSeq不同查询，区别于批注跨篇、无doc书签、截图上下文与IME。两个指纹均登记到同一有效Issue #121。
- **建单偏差（如实保留）**：辅助脚本在一次成功写入后仍用全量列表确认，再次执行创建，实际产生#121（04:27:02 UTC）与重复#122（04:27:10 UTC），违反本轮最多一张创建的数量约束；不能把最终有效单数冒充实际创建次数。#122已于04:35:17 UTC以重复关闭并指向#121，最终只有1张有效开放业务Issue。Leader已修正本轮辅助脚本：成功后按返回URL精确GET；不确定结果停下核对，禁止列表未出现就再次POST。12:30轮Leader已协调排除此轮A/B根因并共享同一每日PR。
- **每日汇总与边界**：PR81确认`mergedAt=2026-12-04T04:03:17Z`、head=`agent/loop-v4-slim`；超过24h且有未汇总记录，已提每日PR #123（`agent/loop-memory`→`dev`）。远端compare只改`agent-docs/memory/open-ledger.md`。A/B正式报告齐备后补入同一滚动分支并将同一PR转为Ready；提交后的新head须重新取得CI/严格队列资格，不沿用草稿旧head六绿作新head证据，本轮不声称已合入dev。两分支LESSONS没有Seen≥3项，无晋升。未改业务源码、版本或发布状态，Leader未重跑业务复现/完整测试。
- **收口跟踪**：Leader chat`9c061a70-00af-46f6-8910-595ca234da27`，事项「11:30 Open 固定基线巡检与滚动账本同步」。证据根`C:/Users/15146/loop/dsh-paper-workbench/open-20261205T033000Z/`；A/B完整REPORT、probe原始结果、运行参数、源码完整性及guard凭据齐备；Leader为`closing/`最新GitHub/评论/compare、合并Issue精确读回、账本CAS/读回与PR状态。A/B均已释放自己的预留guard；最终Leader只释放本会话槽位，不动其他轮次claim/工作区。完成后按12:30轮Leader原question回邮最终指纹、分支commit和本轮槽位释放事实。


<!-- loop-open:open-20261205T043057Z -->

### 2026-12-05 04:30 UTC · open-20261205T043057Z（CST 12-05 12:30）

- **固定基线**：开轮 fetch 锁定 `dev@4599764af86d20780941f3f4a7894ee059145a3a` / tree `a52d401f36b2e4f1caa73d6de8bbdcd6afcc0068`；精确 CI run `47474253727` completed/success。两路始终使用同一固定 Git archive，分别 226/226 原文件 blob 匹配，执行前后 SHA256 差异 0，主 checkout 前后干净。
- **并发与专属派发**：初始 guard 登记 3、实际活跃 4，按实际数保守决策。A 新 chat `b63695a2-7d7c-4897-83ed-1c3a66412703` / question `msg_6472bdeb297d`，B 新 chat `48058ec6-7502-4b82-9d92-d64922aab75b` / question `msg_70c4d7158794`。均显式 codex / xingchiapi/gpt-6.1-sol / xhigh，Leader 独立回读预检和正式 turn_context。A 派发后上一轮 Leader 回邮被唤醒，实际达到 6/6，B 正式任务因此暂缓并释放未执行预留；容量恢复后补获 B guard，正式业务与 A 并行。没有突破 6 并发、裸 worker 或嵌套 subagent。
- **Open A：NEW_FINDING / P2**。指纹 `zhpdf-background-save-recreates-removed-paper-blocks-trash-restore`。中文版任务在检查或本地生成期间成功移出论文后，迟到错误的任务状态持久化重建仅含 `zhpdf.job.json` 的原目录，普通 trash.restore 与独立新进程恢复均被目标冲突保护拒绝；索引已删除，普通 library.remove 也不能处理残留。源字节仍在回收站，没有源文件丢失结论。最终小探针 23 PASS / 4 FAIL、独立新进程 5 PASS / 2 FAIL、原版 zhpdf-jobs 专项 6 PASS / 0 FAIL，共 34 PASS / 6 FAIL；六红断言属于同根因，fixtureErrors=0、stderr 空。完成后移出/恢复、源字节保留与不存在论文拒绝为通过对照。真实原版 store/SQLite/index RPC/中文版 manager，依赖 doc/PDF bridge 为本地替身；后续开发回归应同时验证生产 API 持有 manager 的协调路径。未跑完整测试、真实 DSH/浏览器/PyMuPDF 或补译阶段。已创建唯一 Issue [#124](https://github.com/qianxi-00/dsh-paper-workbench/issues/124)，含独立复现源码与验收清单，单次 POST 后按精确 URL GET，标题/正文一致；本轮实际创建 1 张。
- **Open B：NO_NEW_FINDING**。原版完整 app.js 与原仓 DOM/VM 平台夹具经真实 studyNotes API/store/db 验证笔记新建、切篇返回、新 DOM 恢复、删除/清空和冷进程读取；SQLite/JSON 暖进程各 21 PASS、冷进程各 4 PASS，合计 50 PASS / 0 FAIL / 0 SKIP，四个业务进程及包装器 exit 0。正常 Unicode/位置、取消/空正文/非法批次原子拒绝、跨篇同 ID 隔离和清空保留译文通过。前三次尝试的新页面恢复时序夹具错误单列保留，修复仓库外夹具等待已发起 RPC 完成后才得到最终结果，不算产品缺陷。不注册占位指纹。未验真实浏览器/DSH、doc.get PDF 解析、并发笔记/断电/磁盘故障及已登记问题修复。
- **全量去重**：启动 49 张全状态 Issue（42 OPEN / 7 CLOSED）与 74 张全状态 PR；建单前刷新为 49 张 Issue（41 OPEN / 8 CLOSED）与 74 张 PR。包含 fixed-in-dev、needs-human、CLOSED、#78 全部七项及 #87，读 dev 与 agent/loop-memory 两分支 open-ledger/LESSONS。#39 / PR48 是删除时索引写失败，本例索引完全成功后后台重建目录，根因不同；#78 回收站 mtime 也不同。上一轮 #121 A/B、已关闭重复 #122 与 #114/#115/#117 均排除，没有重复建单或接续历史策略中断任务。A/B 正式报告均通过原 question 回邮。
- **每日账本与后续**：沿用唯一每日 PR [#123](https://github.com/qianxi-00/dsh-paper-workbench/pull/123)，不另开每日 PR。本轮在 `agent/loop-memory@ed7055f00f351e8bf2fa532da820ea12293d16f9`（已合并 dev4599764 的同步提交）基础上仅 CAS 更新本文件，保留上一轮账本和其 dev 同步；本轮追加后新 head 须重新取得六项 CI，不沿用 ed7055f 的六绿。每日合入唯一负责人为原 11:30 Leader chat `9c061a70-00af-46f6-8910-595ca234da27`，在原事项「11:30 Open 固定基线巡检与滚动账本同步」（105）继续；12:30 临时跟踪事项 111 交回后停止，未新派重复 QA。严格排在 #118 → #119 → #120 后，精确最终 head 六 CI 与独立 close-qa 通过后才可走 merge-lock。无 GitHub 事件 connector，不虚称已建事件 watch；前序正式 question 回邮 `msg_dc4893457146` 与现有整点 Close/半点 Open checkpoint 入口负责唤醒。两分支 LESSONS 未见 Seen≥3 项，无晋升。
- **收口证据与边界**：Leader chat `1f489841-b7a9-4302-b04c-b797aeed82b8`，事项「12:30 Open 固定基线巡检与滚动账本同步」。证据根 `C:/Users/15146/loop/dsh-paper-workbench/open-20261205T043057Z/`；A/B REPORT、原始结果/退出码、源码身份、运行模型与 guard 释放凭据及 Leader issue/ledger 精确读回齐备。Leader 未写业务修复或重跑业务测试，不改版本、CHANGELOG、发布状态或真实用户数据；A/B 均已各自释放本轮槽，Leader 收口只释放本轮剩余槽，不动其他轮次 claim/guard/工作区。Open 本轮完成不等于每日 PR 已合入 dev。


## 2026-12-05 13:30 Open（open-20261205T053437Z）

- **固定基线**：`dev@ef7917729bf9dc5c6664f758d1c6c0ee7b7a8b8e` / tree `f009188b06b1ba808360aabda3ac9be942f93337`；[原生 CI 47482727712](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/47482727712) 六矩阵全部成功。本轮全部业务验证绑定该快照，不随 dev 推进切换。
- **专属 Bot 与并发**：Open A 新 chat `910db3b2-fc8f-48a9-b65d-256495178108`、Open B 新 chat `d4b127fb-1d7f-49ec-b200-8cce91bc09dd`；显式 `codex / xingchiapi/gpt-6.1-sol / xhigh`，分配前在线 guard 从 4/6 到 5/6、6/6，未启动裸 worker、额外 agent 或嵌套 subagent。A 正式回合 turn_context 第31行独立核对 xhigh；B 可取得的最新 turn_context 仅第6行、与预检相同，仍为 xhigh，不虚构另一条正式记录。
- **Open A — NEW_FINDING / P2**：`browse-history-ui-read-failure-overwrites-persisted-state`。既有 `ui.json` 的一次 EIO / JSON 解析失败被 readUiState 当空前态；真实 ui.set/page 保存返回成功却清空旧历史及会话选择，新 Node 进程仍丢失。history.record/remove 同根复现，不另计候选。11个子进程合计 **18 PASS / 24 FAIL / 0 SKIP**、fixtureErrors=0，其中原 history 专项 **8 PASS**；24红断言为同一根因。不同于 #109 A 已修的 chats.json strict reader，本例不经过该边界。
- **Open B — NEW_FINDING / P2**：`reader-session-newer-remote-preferences-shadowed-by-stale-local-keys`。旧独立 AI_KEY 只按存在性优先，遮蔽 pickSession 已选中的较新远端 readerAi；论文正确恢复为 paper-b，阅读模式回退并由启动 saveSession 自动覆盖服务端。原完整 app + DOM/VM + 真实 UI 存储专项 **17 PASS / 3 FAIL / 0 SKIP**，原 reader **56 PASS**；剥离对照的独立主复现 **8 PASS / 3 FAIL**，新进程冷读 **1 PASS**。只动态确证阅读模式，未将 layout/tree/dark 静态类推为已验发现；未实测真实端口复用概率或宿主缓存策略。
- **最终去重与唯一建单**：Leader 在线刷新 **50张全状态 Issue、75张全状态 PR、35条完整评论**，加上 dev / agent-loop-memory 两分支 ledger/LESSONS，合计 **164份材料、627275字符**；保留 CLOSED、fixed-in-dev、needs-human，逐项排除 #78 七项、#87、#109、#114、#115、#117、#121、重复关闭 #122、#124 和开放 PR119/120/123/125。两个 fingerprint 初次 v4 dedupe 均 `duplicate:false`。仅创建 **1张 [Issue #126](https://github.com/qianxi-00/dsh-paper-workbench/issues/126)**，A/B 独立根因合单，标签 bug；正文含复现、正常对照、验收标准、边界与6份原始可运行脚本，32765字符逐字回读一致（换行归一化），源正文 SHA256 `9a366b4d80d6448bdc70bc3522094b263042a3f3b5faaa0e513da5d7fef912ef`。
- **证据完整性及边界**：A 的64个原文件、B 的226个原文件测试前后 Git blob/SHA256 均无差异；主仓前后固定 HEAD、status为空。包装采集器 exit 0 仅表示采集完成，缺陷业务探针 exit 1；不作为修复通过。B 最终四业务进程 Node 平台 network/externalProcess 计数为0，不等同 OS 沙箱；A 未采集同类计数。未运行完整 npm 生命周期；未碰真实文库、Vault、外置数据库、付费模型/OCR、真实PDF；未验真实浏览器/DSH、真实磁盘故障、断电、跨进程并发、其他 OS/Node 或未测偏好字段。Leader 仅核对证据，未代跑业务测试、未实施修复。
- **滚动账本与每日汇总**：本轮仅对固定 `agent/loop-memory` 追加两条指纹及本段，保留全部前轮内容。dev 中上一笔账本提交为 `9e6a0b51cc4a0b26732b354c449dd9f0c5dad37f`（2026-12-04 11:40:17 +08:00），已超过24h；沿用唯一开放每日汇总 [PR #123](https://github.com/qianxi-00/dsh-paper-workbench/pull/123)，不重复提 PR。PR123 仍由续接 Leader chat `c02ddaba-4cf7-4588-a338-c697d92ac258` 负责，按既有 `118 → 119 → 120 → 123` 正式交接收口；本次追加改变 head，任何旧 head 的 QA/CI 都不能覆盖新 head，需最终精确 tuple、六CI及独立 QA。没有合入、发布或清理其他队列工作。
- **回邮与守卫**：两路分别通过原 question `msg_a6969015ad08` / `msg_d08aa6216270` 单次正式交付，A/B 均已仅释放各自本轮预留 guard，回执 ok/released=true。Leader 收口结束只释放本 session，其他会话槽位继续保留。证据位于 `~/loop/dsh-paper-workbench/open-20261205T053437Z/`，报告、机器退出码、去重与完整性记录已关联 Orca「13:30 Open 固定基线巡检与滚动账本同步」。

## 2026-12-05 14:30 Open（固定 dev@e7680bfa）

- **基线与派发**：唯一业务 SHA `e7680bfa7b774e6ac17b2f4d3ba938b6deaffa79`，tree `3ae25d1653f1d44192437051de564c42cdeac4d3`；采集时 dev 六项 CI 全绿。Leader chat `2445babe-71f0-4b60-9fa5-82f4bd62e1e7`，Orca「14:30 Open 固定基线巡检与滚动账本同步」。两路由专属 Bot 各自新开 chat：A `32228e9b-2c81-4b7e-8127-4743a1bce432` / question `msg_fb3b108fe989`，B `7d1963d7-f13b-44ae-89a9-02069868dd85` / question `msg_cc34a3686d7f`。启动均显式 codex + xingchiapi/gpt-6.1-sol + xhigh，正式派发 guard 为 5/6，无裸 worker、无嵌套 subagent。
- **运行参数证据**：A 正式任务实际 turn_context 为 `2026-12-05T06:56:55.05Z`、`01a244fd-d2a0-70f1-ab01-2a0b5ebc265d`，符合指定 model/xhigh。B 可读 rollout 仅一条上下文：`2026-12-05T06:54:49.759Z`，同指定 model/xhigh，日志第 6 行；不虚构另一条正式题面专属上下文。原始摘录分别为 A `runtime.json`、B `runtime-evidence.json`。
- **Open A：NO_NEW_FINDING**。原版 ai 43 项、translate-jobs 12 项及新增离线边界 33 项，最终 88 PASS / 0 FAIL / 0 SKIP / 0 fixtureErrors，三个业务进程 exit 0。覆盖段落缓存命中、独立选择翻译不写段落缓存、预取消不请求模型、最终写盘失败明确失败、退订继续后台、显式暂停 abort、无旧译文的单段 scope 恢复；不是复测 #114 retranslate。初次夹具把协议数组错写成对象，0 PASS / 2 FAIL / 1 fixtureError 后中止，仅修正仓库外夹具并对照事件协议后重跑新增探针；不是产品发现。无新候选，不注册占位 fingerprint。
- **Open B：NEW_FINDING / P2**。fingerprint `reader-pdf-cross-page-highlight-normalized-to-start-page`：完整原版 app 的原文页跨页选择经真实 mouseup/浮动菜单保存后，所有矩形按起始页归一化；第二页矩形被夹为第一页面底 `y:1,h:.002`，第二页无 `.hl` 节点，却提示「已保存高亮」。正/反向均复现；真实 notes RPC/文件及独立新进程读回逐值一致，原文字完整。同页/近页底单页/过短拒绝对照通过。最终 94 PASS / 4 FAIL / 0 SKIP / 0 fixtureErrors，其中原 reader 专项 56 PASS；两个跨页业务进程 exit 1，采集器 exit 0 仅表示收集完成。初轮缺少正常 selectionchange 的额外绘制失败已作为夹具问题保留，不计产品根因。
- **最终去重与唯一建单**：Leader 在线刷新 51 张全状态业务 Issue（43 open / 8 closed）、76 张全状态 PR（4 open）、29 条完整 Issue 评论及两支 ledger/LESSONS，共 160 份 / 660075 字符；逐项纳入 fixed-in-dev、needs-human、#78 七项、#87、重复关闭 #122 及 #121/#124/#126。排除 #36 工具缺 text、#98 实例身份、#103 并发标注迁移、#109 无 doc 书签、#115 截图 ABA 等不同根因。v4 fingerprint 首次 `duplicate:false`。仅创建 1 张 [Issue #128](https://github.com/qianxi-00/dsh-paper-workbench/issues/128)，含复现/正常对照/影响/验收与两个完整原始脚本；建单正文 SHA256 `8005b0cc326bac38d5fd46567c80212d9c862452d4e7280a2fdb0c2880a2c6ac`（17445 字符），按换行归一化独立读回一致。v4 dedupe 的既有记录不会以第二次 `--issue` 回填，Issue 映射明确记于本账本与 GitHub，不手改守卫状态。
- **完整性与验证边界**：A/B 各自 226/226 原文件 Git blob 与固定 tree 匹配，测试前后 SHA256 差异 0，主仓固定 HEAD、status 为空；Leader 只核对证据，未代跑业务测试。A 三个最终业务进程与 B 五个新增业务进程 Node network/子进程尝试均 0，不等于 OS 沙箱；B 原仓专项无该计数。未验真实 DSH/浏览器/SSE HTTP 层、真实模型/OCR/PDF/用户文库/Vault/外置数据库、真实磁盘故障/断电、跨进程竞争/冷重启 UI、其他 OS/Node、缩放/旋转/混页/大跨度多页；未运行完整 npm 生命周期，不宣称旧问题已修复。
- **滚动账本与每日 PR**：仅向固定 `agent/loop-memory` 插入本条指纹并追加本段，保留前轮所有字节和其他文件。`dev` 的账本路径最后 first-parent 变更 `7ddd0209826ad2e9c48161c8700859002ede615d`（2026-12-04 12:03:16 +08:00），已超过 24h；沿用唯一开放每日汇总 [PR #123](https://github.com/qianxi-00/dsh-paper-workbench/pull/123)，不重复提 PR。由续接 Leader chat `c02ddaba-4cf7-4588-a338-c697d92ac258` 负责既有 `118 → 119 → 120 → 123` 严格队列；本轮追加改变 head，任何旧 head QA/CI 均不能覆盖新 head，后续须最终 tuple、新六 CI 与独立 QA。没有合入、发布或清理其他队列。
- **回邮与守卫**：A/B 均通过原 question 单次正式交付，仅释放本轮各自槽位且给出其他记录/claims 不变的机器回执。Leader 等待另一专属 Bot 回邮时释放自身槽位，B 到达后重新 guard（3/6）完成建单/账本，本轮结束只释放本 session；其他会话守卫保留。原始报告、机器结果、源码清单、夹具首轮日志与去重记录位于 `~/loop/dsh-paper-workbench/open-20261205T063000Z/`，已关联上述 Orca 巡检事项。


## 2026-12-05 15:30 +08 Open

| Fingerprint | Issue | 状态 | 固定代码基线 |
| --- | --- | --- | --- |
| `reader-library-remove-completion-clears-new-current-paper` | [#129](https://github.com/qianxi-00/dsh-paper-workbench/issues/129) | REPORTED / P2 | `e7680bfa7b774e6ac17b2f4d3ba938b6deaffa79` |

- **固定基线与委派**：round `open-20261205T073126Z`，Leader chat `5540d6dd-7383-4a90-892d-91ead0f5f819`，事项「15:30 Open 固定基线巡检与滚动账本同步」。单一代码 SHA `e7680bfa7b774e6ac17b2f4d3ba938b6deaffa79`，tree `3ae25d1653f1d44192437051de564c42cdeac4d3`；基线六项 CI success。A/B 各专属 Bot 新 chat 为 `9b233879-0e17-4ef6-8d63-b99dfe49776c` / `3213625a-fe34-4659-8ed5-f21b04077a47`，正式 question `msg_7938d6cf2687` / `msg_0bca46e66c42`。显式 codex + xingchiapi/gpt-6.1-sol + xhigh 启动，Leader 又独立读取两份正式 rollout 第19行 turn_context 核验模型/effort；非静态配置推断。两路从固定 SHA 导出源码，各226文件前后哈希不变，无业务修改/提交/嵌套subagent/裸worker。派发阶段5/6，执行期间守卫回执最高6/6，未突破上限。
- **Open A / NO_NEW_FINDING**：通用日志生命周期 `lib/jobs.js → lib/db.js` 的 SQLite/JSON 两引擎临时适配器写/读/清失败恢复、终态幂等、空owner拒绝、跨论文隔离和独立新进程读回共 **165 PASS / 0 FAIL / 0 SKIP / 0 fixtureErrors**，五个业务进程均exit0，观测到网络/子进程调用尝试0/0。仅跑原 `test-jobs.mjs` 与定向探针；既有#30异步list/clear与#41失败事务不重报，无新指纹。预加载Windows路径导致的夹具启动错误已单列并修正，最终结果不含该次不完整执行。未验真实后台取消/磁盘故障/HTTP或DSH集成。
- **Open B / 唯一新P2**：移出A请求待返回时打开B，旧A成功清理回调不核对目标/打开代次，无条件增加openSeq、abortPaperWork、清空current/doc并saveSession(null)。B已打开/仍加载两种真实DOM处理器时序均复现；真实合成library.remove只将A移入回收站，B记录完整，持久ui.paperId被写null，独立新进程读回仍null。新探针 **32 PASS / 6 FAIL**，独立冷读 **2 PASS / 1 FAIL**，原reader专项 **56 PASS / 0 FAIL**，最终合计 **90 PASS / 7 FAIL / 0 SKIP / 0 fixtureErrors**；两个竞态与冷读业务进程exit1，采集器exit0仅表示收集完成。正常同篇移出/取消/失败/恢复及列表/选择对照通过。初轮两项夹具无效断言已单列修正，不计产品问题。不声称正文/译文/笔记/PDF丢失，也不将VM/临时夹具冒充真实DSH验收。
- **最终全量去重及建单**：2026-12-05T08:12:32.382Z 刷新52张全状态业务Issue（44 open/8 closed）、76张PR（3 open）、38条完整评论及dev/agent-loop-memory两支ledger/LESSONS，共170份/694284字符，机器全文扫描加相关根因复核，含fixed-in-dev/needs-human、#78七项、#87、重复关闭#122。与#87标注回包、#124后台重建目录、#126恢复偏好、#39索引失败分别排除。此时当前dev `68701a0ffd57c5772deb369011c3731e5d34fbd1` 已含PR120，其app.js增量仅IME提交键检查；本轮动态结论仍绑定唯一固定SHA。v4初次dedupe duplicate:false，随后仅创建 **1张 [Issue #129](https://github.com/qianxi-00/dsh-paper-workbench/issues/129)**，含3份完整原始脚本、逐项结果和验收清单；正文23590字符、归一化SHA256 `d7bd638db14b22e05ccbadb0ca6957399f9e9506ce3a10cb255a5ba92c2e365d`，独立GitHub读回一致。v4初次记录issue=null的既有行为不手改；指纹→Issue映射以本表/GitHub为准。
- **滚动账本与严格队列**：基于14:30最终head `48c7060e04d86be6dc27394bcf24ea4e970a7de6`，只追加本段并保留全部旧字节，常规非force push。每日账本PR #123已存在且仍开放，不另建重复PR；它的唯一同步/独立QA/合入owner继续是Leader chat `c02ddaba-4cf7-4588-a338-c697d92ac258`、原事项「11:30 Open 固定基线巡检与滚动账本同步」。其正式协调question `msg_4a6527377b27` 获本轮最终head/tree/blob/bytes/SHA256/parent及无待CAS确认后再开启最终写入窗口；本轮不代做同步/QA/合入。旧head QA不覆盖后续head。严格后继123→125→127不变。
- **证据与边界**：`C:/Users/15146/loop/dsh-paper-workbench/open-20261205T073126Z` 下两路report、runtime、源码清单、executions/process-results、原始日志、guard-release、final-dedupe-audit、leader-evidence-verification与issue-final-receipt；A/B报告前各自唯一guard均已释放，Leader完成行政交付后释放本轮剩余槽。没有完整npm测试、外部付费服务、真实用户文库/Vault/外置数据库或正式发布操作。

## Open 2026-12-05 16:30（run30 / open-20261205T083000Z）

- 固定基线：`dev@68701a0ffd57c5772deb369011c3731e5d34fbd1`，tree `6d280573999010707fc46a8116b09fadf3f7fbea`，六项 CI completed/success。源工作区 HEAD 为 `e7680bfa7b774e6ac17b2f4d3ba938b6deaffa79`，与本轮测试提交区分；两路均从固定 Git 对象导出 226/226 文件匹配的隔离快照，未改主仓或 Bot home。
- 并行角色：open-a chat `406e2196-5aed-4316-899d-2b9683c4a9ab` / question `msg_a9d57c2da2d8`；open-b chat `dbe05103-a1a1-4a30-b8d1-8a095f7ade0f` / question `msg_9a2b3aac228b`。初始与正式 question 的实际 turn_context 均为 `codex` + `xingchiapi/gpt-6.1-sol` + `xhigh`，无嵌套 subagent/裸 worker。
- 全量去重：启动 53 张实际 Issue（含关闭、fixed-in-dev、needs-human、#78 七项、#87），77 张历史 PR（4 开放）；建单前 Leader 再刷新所有状态 Issue/PR 并逐项比对。Open A 无新增，不造 fingerprint；Open B 唯一新指纹通过 `v4.mjs dedupe`（duplicate=false），本轮仅建 [Issue #131](https://github.com/qianxi-00/dsh-paper-workbench/issues/131)。与 #8 后端并发配置、#105 topics 别名、#126 UI 读取/偏好、#114 归档读取根因不同。

| fingerprint | 状态 | 关联 | 摘要与证据边界 | 更新日期 |
| --- | --- | --- | --- | --- |
| `settings-ai-save-failure-overwritten-by-success` | OPEN | [#131](https://github.com/qianxi-00/dsh-paper-workbench/issues/131) | AI 设置三种写入均被隔离 config 原子写 ENOSPC 拒绝，UI 仍发布未提交并发值、关闭弹窗并提示完整成功；完整 app/原 DOM-VM+真实 API/store 72PASS/8FAIL，原 reader78PASS；独立冷读保留旧值，真实浏览器/DSH未验 | 2026-12-05 |

### Open A：NO_NEW_FINDING（限定可靠性增量巡检）

- 实际检查 `lib/db.js` 的 1057 条交错日志在 limit=1/2/7/300/1000 下完整分页、真实末尾300条、空owner拒绝、按论文清空、冷进程读写与单调序号；SQLite 真库与 JSON 真文件均通过。
- 原公共 `zhpdf.status` 入口在 paused checkpoint 初始化单次 EIO 后可重试、保留身份和 checkpoint 字节；prepare 幂等、无任务 resume 拒绝均通过。内部 loading Promise 静态线索因公共入口可恢复而未报缺陷。
- 新增 52 PASS / 0 FAIL / 0 SKIP / 0 fixtureErrors；原 db 专项27顶层、zhpdf-jobs专项6项均 exit0；不重复累加 db 子进程包装内部断言。八个业务进程全部 exit0。限定范围不代表全产品无缺陷。

### Open B：NEW_FINDING（P2，单一设置失败控制流）

- 固定 `assets/app/app.js:6178` 的 AI 保存 catch 只提示失败，随后 `:6180` 合入未提交 patch、`:6181` 关闭设置、`:6190` 无条件成功提示。`saveAiPatch` 三种请求正确抛错，后端原子写与缓存边界正确保留旧值。
- 真实控件将并发10改23、普通storage link改copy；只对AI原子写注入ENOSPC，普通设置成功。实际 toast「设置已保存」、showSettings=false、localConcurrency=23，API/磁盘/新进程=10、storage=copy；重新开窗显示旧值。正常保存与第一步失败均为正常对照。
- 新增72PASS/8FAIL/0SKIP，原reader78PASS；合计150PASS/8FAIL。PB_DB_ENGINE=sqlite/json只作环境对照（config.json设置非DB验收）；12业务/冷读进程全部产生结果。采集器exit0仅表示收齐预期缺陷，AI故障主探针每组9PASS/4FAIL/exit1。
- 验收要求见 #131：保留失败与重试草稿、不发布未提交配置、已提交普通设置说明部分成功；解除故障可重试；保留兼容请求、合法范围与凭据边界；模型/温度和真实宿主另做动态验收。

### 证据与未验边界

- 仓外证据根：`C:/Users/15146/loop/dsh-paper-workbench/open-20261205T083000Z`。两路 `REPORT.md`、运行器、逐进程JSON及原始日志、完整性、参数和guard回执均已保存；事项134附报告。可离线运行各 `open-a/run-checks.mjs`、`open-b/run-checks.mjs`。
- 最新实际参数：A rollout `rollout-2026-12-05T16-46-17-01a24561-f72f-7352-abcb-ac6d8c0be547.jsonl:44`，B rollout `rollout-2026-12-05T16-46-18-01a24561-f9bc-7823-b93f-cc8657cd8f48.jsonl:33`；二者指定model/xhigh，CLI0.174.0。
- 未跑完整 npm test/posttest 或本轮六矩阵CI，未验真实浏览器/DSH、真实磁盘满/断电、跨进程并发写、用户文库、真实PDF质量、模型/OCR/Vault或外置SQL。A恢复仅paused checkpoint暂时读失败，B仅动态确证并发字段。合成故障不推导真实发生率。
- 两路唯一guard均已释放且其他状态保留；Leader结束时释放自身guard。PR #123 最终QA/合入期间本轮仅外部保存草稿，保持滚动分支冻结；仅在唯一合入owner正式交付写入窗口后，由专属close Bot新chat追加。每日账本 PR 已有 #123，不重复新建。

<!-- loop-open:open-20261205T093028Z -->

## 2026-12-05 17:30 +08 Open（容量延期）

- **轮次与固定基线**：`open-20261205T093028Z`，开轮 fetch 后锁定 `dev@99e856676057dd015b4204dc1c3a062907284ffa`；精确提交 CI run [47502536718](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/47502536718) 的三系统 × Node 20/22 六项 check 均 completed/success。
- **并发决定：DEFERRED_CAPACITY**。Leader 取得 guard 为5/6，Orca两次实时快照均显示5个working会话（3 close、1 close-release、1 leader），只余一个位置，无法并行启动两路。后续部分执行槽已释放而会话仍在working时，以实际并发的更保守值决定延期。本轮没有申请Open角色槽或启动open-a/open-b，不登记为NO_NEW_FINDING或策略INCOMPLETE，不更新模块巡检完成日期。
- **去重资料与零建单**：归档54张全状态Issue（46 OPEN / 8 CLOSED；14张fixed-in-dev，needs-human标签当前0）完整正文与标签、开放PR125/127/130，以及dev与滚动分支a94c15f2d32f7c070d67eb7510de03209f3bc939两支open-ledger/LESSONS；两份账本内容一致、两份LESSONS内容一致。纳入#78全部七项、#87 fixed-in-dev、重复关闭#122、最近#131和已知#49执行阻塞。没有业务巡检或新候选，不注册占位fingerprint，本轮新增Issue 0张，既有Issue不变。
- **账本与每日汇总**：PR [#123](https://github.com/qianxi-00/dsh-paper-workbench/pull/123) 已于2026-12-05T09:06:45Z（北京时间17:06:45）合入dev，merge SHA与本轮基线相同；距离最近账本汇总不足24h，不新建每日PR。下一次最早在2026-12-06T09:06:45Z（北京时间12-06 17:06:45）且有新增内容时汇总。本轮延期段落交给16:30轮既有的专属close账本写入会话串行追加，保留其先前记录与其他所有文件；Leader须读回远端后才标记账本完成。两支LESSONS最高Seen=2，无Seen≥3晋升项。
- **证据边界与接续**：本轮仅Leader状态/CI/资料核验，没有业务复现、业务修复或完整测试，不代表已检查出无问题；后续半点Open按当时容量和最新dev重新巡检。证据目录`~/loop/dsh-paper-workbench/open-20261205T093028Z/`；Leader chat b790c21c-b947-45b8-a898-dcf2b7bd29dd，Orca事项「17:30 Open 固定基线巡检与滚动账本同步」。本轮只释放本Leader槽，未创建Open worker槽；其他轮次guard/claim/worktree保留。

<!-- loop-open:open-20261205T103035Z -->

## 2026-12-05 18:30 Open（固定 dev@e94b0b24；双路 INCOMPLETE）

- **基线与上下文**：开轮 fetch 固定唯一 `dev@e94b0b2424a57061ad0a9001b51989524cca4d95`，该精确提交六项 CI 均 completed/success。读取 dev 与 agent/loop-memory 两分支 `open-ledger.md` / `LESSONS.md`；初始 GitHub 快照含54张全状态业务 Issue（46 open / 8 closed）及77张全状态 PR，收口刷新为54张 Issue及78张 PR（开放132/130/127）。保留 CLOSED、fixed-in-dev、needs-human、#78七项、#87及在途修复的去重上下文。本轮没有完成可复现候选验收，不将上下文准备写成业务验证通过。
- **专属会话与参数**：Open A 新 chat `ffa5a457-2022-419f-92eb-c580bf1d0c78` / 正式 question `msg_9031a4ba75f5`；Open B 新 chat `78fee68d-84f6-4186-a5cb-af3378dc6902` / question `msg_82ba1e2cae47`。两路显式 `codex / xingchiapi/gpt-6.1-sol / xhigh`，Leader 独立读回各自 rollout 第6行预检与第19行正式 turn_context，均符合 model/xhigh。仅通过专属 Bot 新会话执行，没有裸 worker 或嵌套 subagent。
- **Open A：INCOMPLETE**。正式回合被 Codex 安全检查中止，未通过原 question 交付正式可核证报告。复制入库的恢复行为仅停留在未完成调研，不能据此认定新缺陷或正常通过。Leader 没有代跑其业务验证，也没有重复派发原任务。
- **Open B：INCOMPLETE**。正式回合同样被 Codex 安全检查中止，未通过原 question 交付正式可核证报告。没有最终业务验证、完整性或去重报告，不据局部工具执行痕迹推断测试通过、无新增或源码未变。未重复派发原任务。
- **中断证据与建单结论**：Leader 独立执行两路 `agent show` 均读到 `state=done`，`agent read` 均含同一原文：`Codex stopped this response after a safety check. Review your request and send again.`。两路按 INCOMPLETE 温和收尾；本轮新建 Issue 为0，没有经过验收的候选，不注册占位 fingerprint，不把未完成标为 NO_NEW_FINDING。
- **账本与每日汇总**：仅向固定 `agent/loop-memory` 的本文件追加本轮行政记录，保留既有内容；最近每日汇总 [PR #123](https://github.com/qianxi-00/dsh-paper-workbench/pull/123) 于 `2026-12-05T09:06:45Z` 合入，距本轮不足24小时，不另建 dev 账本 PR。不因两路策略中断改写业务教训计数或晋升 AGENTS；无业务修复、全量测试、发布或其他队列收口。
- **事项、证据与守卫**：Leader chat `d76bd24f-c8b6-4a2e-a863-d760b0192a26`，Orca事项「18:30 Open 巡检与账本同步」。证据目录 `C:/Users/15146/loop/dsh-paper-workbench/open-20261205T103035Z/`，含双分支记忆、Issue/PR原始快照、`baseline-checks.json`、`explicit-model-verification.json`、两路 `open-a/open-b-final-show/read.json` 及行政收口记录。Leader 收口重新取得 guard 时登记总数为6/6；核实两路均done后仅释放本轮A/B预留槽，回执均ok/released=true，释放后3/6，其他轮次槽未动。Leader 自身槽在远端账本核验与最终收口时释放。上述数字为登记守卫计数，不把并发变化推断成全部任务完成。

<!-- loop-open:open-20261205T113000Z -->

## 2026-12-05 19:30 +08 Open（容量延期）

- **轮次与基线**：`open-20261205T113000Z`，Leader chat `256fa013-928e-4e8c-a4d0-e0a01ebdfa90`。fetch 后固定 `dev@e94b0b2424a57061ad0a9001b51989524cca4d95` / tree `207670e234103c8d82e82eb372474f68893b6767`；[原生 CI 47508923354](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/47508923354) 六项均 completed/success。主 checkout tracked/untracked status 为空。
- **并发决定：DEFERRED_CAPACITY**。本轮 Leader guard 成功时登记 5/6，包含既有两个 Close Dev、接管 Leader 和 Close QA；11:35:50Z 复查仍为 5/6，最多只剩一个槽位，无法同时启动两路。未抢占或释放其他轮次槽位，未申请 Open A/B 槽、未启动 Bot chat/裸 worker/subagent。本轮状态不是 NO_NEW_FINDING 或策略 INCOMPLETE，没有业务巡检，也不更新模块巡检完成日期。
- **去重上下文与零建单**：归档 GitHub 全部55张业务 Issue（47 OPEN / 8 CLOSED，15张 fixed-in-dev，needs-human 当前0）完整正文与标签、79张全状态 PR（4张 OPEN：127/130/132/133），以及 dev 与滚动分支 `68c045418245ea1c6af62034fa6d606e258225ee` 两支 open-ledger/LESSONS。包含 #78 七项、#87、重复关闭 #122、新近 #134 和既有 #49 执行阻塞；没有新候选或经过验收的结论，不调用 dedupe 登记占位 fingerprint，新 Issue 0张。上一轮双路 INCOMPLETE 维持原记录，没有重试其原任务或将局部输出当完成报告。
- **账本与每日汇总**：仅在固定 `agent/loop-memory` 追加本轮行政记录并保留原有字节与其他文件。最近每日 [PR #123](https://github.com/qianxi-00/dsh-paper-workbench/pull/123) 于 `2026-12-05T09:06:45Z`（北京时间17:06:45）合入，merge SHA `99e856676057dd015b4204dc1c3a062907284ffa`；不足24h，不提新 dev 账本 PR。下次最早 `2026-12-06T09:06:45Z` 且有新增记录时汇总。两支 LESSONS 最高 Seen=2，没有 Seen>=3 晋升项。
- **证据与后续**：原始资料、六 CI、并发决定和远端追加核验保存于 `~/loop/dsh-paper-workbench/open-20261205T113000Z/`，关联 Orca「19:30 Open 固定基线巡检与防重账本收口」。Leader 未写业务代码或跑完整测试；既有开发/QA/发布仍由原 owner 处理。本轮收口仅释放本 Leader session，A/B 未创建任何槽位；现有半点 Open 下轮按新容量和最新 dev 重新判断。行政归档完成不代表业务巡检完成。

<!-- loop-open:open-20261205T123058Z -->

## 2026-12-05 20:30 +08 Open（两项独立 P2，合并登记 #137）

- **固定基线**：开轮 fetch 后锁定 `dev@1f182e493c28f2e4e30333c9d054c7e295b6b463` / tree `824560cad7b78b619d21ed152a00711a2486f1b3`。[原生 CI 47518511773](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/47518511773) 六项 completed/success；最终远端 dev 仍为该 SHA。业务证据仅绑定固定提交。两 Bot 用仓外 git archive 副本，各自228/228跟踪源码匹配固定 Git blob；主 checkout 保持 `dev@e7680bfa7b774e6ac17b2f4d3ba938b6deaffa79`、干净，不能将主 checkout HEAD 误称测试基线。
- **容量与专属派发**：初核含 Leader 为5/6，后降至actual4才显式新开A/B预检chat；预留守卫通过后A正式question先发。B正式派发前actual重回6/6，因此暂缓；A完成且容量恢复后才发送B，最终收齐两路正式回邮。初期 DEFERRED_CAPACITY 是预检阶段判断，不是本轮最终结果；没有并行余量时未强行同时派发。A chat `e68cfe46-d2ba-4ed8-a0f1-5b361467aa80` / question `msg_5a539ff9d7d9` / reply `msg_0465fbf70314`；B chat `a0448613-b756-4731-baf1-c92a5285e4da` / question `msg_5df8fcb918b4` / reply `msg_6eed636df700`。Leader 独立回读两个 rollout 第6与19行，预检和正式 turn_context 均 `codex / xingchiapi/gpt-6.1-sol / xhigh`；无裸worker或嵌套subagent。一次并发守卫争锁只导致未发送B，串行复核成功后仍因actual6暂缓，未重复发question。
- **Open A：NEW_FINDING / P2**。指纹 `zhpdf-pause-before-child-start-return-leaves-owned-translation-running`。中文版自有补译在配置读取或首次断点写入尚未返回时暂停，父任务持久化paused但自有子任务未暂停，随后写真实译文并done。两个窗口各两次独立进程复现、两进程冷读；有效87PASS/12FAIL/0SKIP/0fixtureErrors，11个业务进程，四个复现进程exit1，其余exit0。12红断言均同一ownership交接根因，非12个问题。晚些暂停/继续、独立翻译、完整生成和原zhpdf6项/translate12项通过。初次夹具语法错误发生在业务前，原日志保留、不计有效结果。只动态执行真实manager/store，doc/AI/PDF依赖为合成；未证真实收费、文库损失、真实UI/外部服务或崩溃恢复。与#12、#114、#124及既有glossary阶段暂停不同。
- **Open B：NEW_FINDING / P2**。指纹 `feed-selected-topic-filter-survives-disable-delete`。当前订阅被停用/删除且设置正确落盘后，前端仍保留旧topicFilter，继续显示已停用主题或报“未找到主题”；剩余启用项不显示，点击全部订阅恢复。原版DOM事件+真实本地API/Feed、合成provider；专项15PASS/7FAIL/exit1，原Feed22PASS与reader94PASS/exit0，总131PASS/7FAIL，真实联网0。正常有效筛选、停用无关主题、未知ID/非法source拒绝与手工恢复通过。早期夹具接线/异步等待错误原件保留，不计产品缺陷。与#105关键词保存、#131 AI失败提示、#8并发配置不同；不改写显式主题查询的后端契约。未验真实浏览器/DSH/公网源、其他OS/Node与线上发生率。
- **全量去重与唯一建单**：初始56张Issue/79张PR，最终在线刷新56张Issue（48OPEN/8CLOSED、16张fixed-in-dev、needs-human为0）/80张PR（开放130/132/133/136）；另读近邻8/12/78/87/105/114/124/131的全部5条评论。两支open-ledger/LESSONS、#78七项、#87和重复关闭#122均纳入；两新指纹不存在，`v4.mjs dedupe`各返回duplicate=false。仅由Leader创建 **1张**合并 [Issue #137](https://github.com/qianxi-00/dsh-paper-workbench/issues/137)，分别保留A/B影响、复现、正常对照、验收条件及源码夹具；单次create成功后精确GET，标题/正文逐字一致。Issue为OPEN且尚未修复；本轮不更改其他Issue/PR状态、不执行开发/QA/发布。指纹引擎先登记、不可覆盖的记录issue字段为空，权威Issue映射以本账本及GitHub为准。

| fingerprint | 状态 | Issue | 本轮实际覆盖 |
| --- | --- | --- | --- |
| `zhpdf-pause-before-child-start-return-leaves-owned-translation-running` | OPEN / P2 | [#137 / A](https://github.com/qianxi-00/dsh-paper-workbench/issues/137) | `lib/zhpdf-jobs.js`父子启动ownership交接；`lib/translate-jobs.js`配置/首次断点暂停窗口，合成依赖+真实存储，冷读与正常对照 |
| `feed-selected-topic-filter-survives-disable-delete` | OPEN / P2 | [#137 / B](https://github.com/qianxi-00/dsh-paper-workbench/issues/137) | `assets/app/app.js`设置保存/订阅导航/Feed筛选与真实settings/search.latest API；停用、删除、正常筛选及恢复，DOM/VM未外推真宿主 |

- **账本与教训**：仅在固定 `agent/loop-memory` 的本文件追加本轮结果并保留原始字节，不覆盖LESSONS或其他文件。最近每日[PR #123](https://github.com/qianxi-00/dsh-paper-workbench/pull/123)于`2026-12-05T09:06:45Z`合入，merge `99e856676057dd015b4204dc1c3a062907284ffa`；不足24h，不提新dev账本PR。最早下一次汇总为`2026-12-06T09:06:45Z`且有新增时。两支LESSONS最高Seen=2，没有Seen>=3晋升项；本轮调研不自行增加修复教训计数。
- **证据与守卫**：Leader chat `0f2e8975-3853-4976-9e9c-4332255b2033`，Orca事项「20:30 Open 固定基线巡检与防重账本归档」。目录`C:/Users/15146/loop/dsh-paper-workbench/open-20261205T123058Z/`含完整A/B报告、原始结果/退出码、初末Issue/PR/双分支记忆、近邻评论、实际参数核验、建单逐字回读和远端账本CAS核验。A/B均经agent show确认done后释放各自预留槽；Leader槽在远端账本核验及最终事项收口时释放，其他轮次守卫/claim/worktree不动。Leader只核对资料、源调用链、去重建单和账本，不代写业务代码、不跑完整测试。本轮无策略INCOMPLETE；既有INCOMPLETE原任务未重试。


<!-- loop-open:open-20261205T133059Z -->

## 2026-12-05 21:30 +08 Open（容量延期）

- **固定基线**：本轮 fetch 后锁定 `dev@1f182e493c28f2e4e30333c9d054c7e295b6b463`；[原生 CI 47518511773](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/47518511773) 六项 completed/success。后续行政 fetch 不改变本轮固定 SHA。
- **并发决定：DEFERRED_CAPACITY**。初次守卫及两次实时复查均为 5/6，只剩一个槽位，不足以同时派发 open-a/open-b；既有 Close Dev、两路独立 QA 及其他 Leader 槽不抢占。本轮 A/B 均未启动，未创建 worker 槽或占位 fingerprint，业务巡检未执行；不能记作 NO_NEW_FINDING、策略 INCOMPLETE 或已完成模块巡检。
- **去重上下文与零建单**：归档全部 57 张业务 Issue（49 OPEN / 8 CLOSED）完整正文及标签、80 张全状态 PR（4 OPEN：130/132/133/136），以及固定 dev 与滚动分支 `23aa687058585d7efb8151d1049f701cacca00d8` 两支 open-ledger/LESSONS。包含 fixed-in-dev/needs-human、#78 七项、#87、重复关闭 #122 及上一轮新建 #137 的两项指纹；无新候选，不调用 dedupe 创建记录，新 Issue 0 张。既有 INCOMPLETE 原任务未重试。
- **账本与每日汇总**：只在固定 `agent/loop-memory` 本文件追加行政记录，保留所有原字节，不改其他文件。最近每日 [PR #123](https://github.com/qianxi-00/dsh-paper-workbench/pull/123) 于 `2026-12-05T09:06:45Z`（北京时间17:06:45）合入，不足24h；本轮不提 dev 账本 PR。下一次最早 `2026-12-06T09:06:45Z` 且有新增内容时汇总。两支教训最高 Seen=2，无 Seen>=3 晋升项。
- **证据与后续**：Leader chat `6599b5db-55b3-4627-9910-f6a8e8ee021d`，Orca「21:30 Open 固定基线巡检与防重账本收口」。证据保存在 `~/loop/dsh-paper-workbench/open-20261205T133059Z/`，含固定基线、完整Issue/PR、双分支记忆、CI、并发决定及远端账本逐字核验。Leader 未写业务代码或跑完整测试；本轮结束仅释放自己的守卫，A/B 没有槽位可释放；下一半点 Open 按当时容量与最新 dev 判断。行政归档不代表完成业务巡检。


## 2026-12-05 22:30 +08 Open（两路 INCOMPLETE）

- **轮次与固定基线**：`open-20261205T143059Z`，Leader chat `a9fe3459-5973-40aa-a550-b7ac80223c30`，父事项「22:30 Open 固定基线巡检与防重账本收口」。fetch 后固定 `dev@9eb02d2ccf39bcd2ebe6c345b517385bad35dbbd` / tree `e5598e96418b3155b008085dda4806fb4703984a`；[CI 47527346179](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/47527346179) 的六个原生 OS/Node 作业均 completed/success。最终在线复查 dev 仍为该 SHA，主 checkout 的 tracked/untracked status 为空。
- **并发与模型取证**：Leader 守卫最初 5/6，正式派发前容量降至4/6；分别登记 Open A 5/6、Open B 6/6 后，通过各专属 Bot 的 folder workspace 显式 `agent launch --agent codex --model xingchiapi/gpt-6.1-sol --effort xhigh --surface chat` 新开会话。A chat `35cb5d61-8f47-4aea-8fc3-10f3f5b6c686`、B chat `65f8aefd-c991-4465-958e-0a724501976a`；Leader 独立读回两路实际 rollout，预检第6行与正式回合分别第40/38行均为指定 model 和 effort=xhigh。正式 question 为 A `msg_fcfb84d1baf4`、B `msg_66eb2fd43863`，不凭静态配置认定实际参数。
- **Open A：INCOMPLETE**。正式任务是“防御性单元测试 / 边界一致性校验”，限定隔离合成数据与正常/预期拒绝对照，优先文献元数据保真；确认仓库没有 BibTeX/RIS 公开导出入口后，局部检查公开 `library.update` 元数据契约。会话于 `2026-12-05T14:49:10.167Z` 被 `cyber_policy` 中断，未通过正式 question 交回完整可核证报告。保留已有局部只读事实、夹具和进程记录；不据局部输出判断专项通过、缺陷成立、源码终态或完成整个模块巡检，不接受其为新增候选。
- **Open B：INCOMPLETE**。同一固定基线、同样的防御性单元测试 / 边界一致性校验范围，局部检查文库列表刷新与分类保存后的可见性/操作对象一致性；会话于 `2026-12-05T14:47:00.085Z` 被 `cyber_policy` 中断，未交回正式可核证报告。保留局部只读记录，不将中途构想或进程结果补写为可复现缺陷，不把未完成标作 NO_NEW_FINDING。
- **中断证据与零建单**：Leader 独立 `agent show` 两路均为 `done`；`agent read` 均含原文 `Codex stopped this response after a safety check. Review your request and send again.`；实际 rollout 的 task_complete 错误位于 A第162行、B第173行。本轮未重复派发或改写重试原任务，也未代写业务修复或运行完整测试。没有经过验收的候选，不调用 dedupe 注册占位 fingerprint；新 Issue 为0，不凑单，不更新模块深度巡检完成日期。
- **最终去重上下文**：归档最终在线全部57张业务 Issue（49 OPEN / 8 CLOSED，17张 fixed-in-dev，needs-human=0）完整正文与标签、81张全状态 PR（4 OPEN：138/136/133/132），以及 dev 与滚动分支 `28d2271b1cb5cd562131655622b124d68beae150` 的 open-ledger/LESSONS。上下文包含 #78 全部七项、#87、重复关闭 #122、新近 #137 两项指纹及在途修复；最终新增 PR138 已纳入资料，没有可用于建单的正式新发现。
- **滚动账本与每日汇总**：仅向固定 `agent/loop-memory` 的本文件追加本轮行政记录，保留原有字节和其他文件。最近每日 [PR #123](https://github.com/qianxi-00/dsh-paper-workbench/pull/123) 于 `2026-12-05T09:06:45Z` 合入，距本轮不足24小时，不另建 dev 账本 PR；最早 `2026-12-06T09:06:45Z`（北京时间次日17:06:45）且有新增记录时再汇总。dev与滚动分支 LESSONS 最高 Seen 均为2，没有 Seen>=3 晋升项，不因本次策略中断改写教训计数。
- **证据与守卫**：证据目录 `C:/Users/15146/loop/dsh-paper-workbench/open-20261205T143059Z/` 保存初末 GitHub 与双分支记忆、精确六CI、两路实际模型/错误取证、正式派发任务及收据、两路最终 show/read 和账本追加/远端读回凭据。两路确认停止后已释放各自本轮预留槽；Leader 槽在远端账本验证后释放。本轮以 INCOMPLETE 如实归档，其他轮次守卫、claim、PR、发布通道与工作区保持原有归属。

## 2026-12-05 23:30 Open：两条限定路径 NO_NEW_FINDING，零新增

- **轮次与固定基线**：`open-20261205T153242Z`；Leader chat `4916562f-c658-403c-9b12-7f1cc5fa1a88`，父事项173。源码固定 `dev@15fced7853370910bf301c9da97bd8c336b840a1`，tree `a20edfa29051d6bc5c712067ec48386bafbf7557`；开轮记忆固定 `agent/loop-memory@4897bf34fc0a37b318b9deb3b1b9eb13abd01ce8`。收口时远端dev仍为该SHA，精确 [CI 47536762044](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/47536762044) 已完成，macOS/Windows/Ubuntu × Node20/22六项全部success。主checkout自身HEAD与研究基线不同，实际验证仅在固定git archive副本进行，不混用工作树结果。
- **专属Bot与并发**：开轮守卫3/6，预留Open A后4/6、Open B后5/6；经各专属Bot folder workspace显式新开chat，统一codex / `xingchiapi/gpt-6.1-sol` / xhigh，无裸worker或嵌套subagent。A chat `deb2303d-2338-4725-bc8b-d486552e0460`、正式question `msg_0a11de683c9c`；B chat `a52e261a-91a2-4517-bcf3-feab8d8f7ed0`、question `msg_14a73d9da8d4`。Leader独立核验实际rollout：A正式任务在初始活跃xhigh回合内送达，仅一条turn_context；B预检与正式回合两条turn_context均为指定模型/xhigh。不靠静态配置或要求虚构第二条context。
- **Open A：NO_NEW_FINDING，限定手工研读笔记本地持久化**。真实未修改createApi→store→db-backend→db，SQLite与强制JSON两种引擎，保存/批量/删除/清空按论文隔离、无效必填项拒绝、同进程8个独立保存，以及JSON合成rename提交失败后权威字节/内存不变与恢复重试均符合预期；两种引擎分别用独立冷进程逐字段核验。四进程合计168 PASS / 0 FAIL / 0 SKIP / 0 fixtureErrors，均exit0。合成故障不代表真实满盘或SQLite底层故障；未验跨进程并发、断电、PG/MySQL、真实宿主/用户数据。报告/可运行夹具在证据目录a/，命令 `node a/run-notes.mjs`（以本轮证据目录为cwd）。
- **Open B：NO_NEW_FINDING，限定目录面板分隔条正常与边界输入**。完整未修改app.js配合原仓DOM/VM平台，16用例、70有效断言全通过，0 FAIL / 0 SKIP / 0 fixtureErrors，进程exit0；方向键/Home/End、主键拖动、双击恢复200、160–420限幅、低于120收起及按钮恢复、同源合成本地状态重开均符合限定预期，不支持输入按契约忽略。ui.set只验transport参数，不代表真实后端落盘；未验真浏览器/DSH、辅助技术播报、真实pointer capture/cancel/blur异步时序与其他平台。报告/夹具在b/，命令 `node b/run.mjs`。
- **独立证据复核**：两路正常/预期拒绝或忽略对照、原始断言与进程结果、快照前后记录齐；Leader再次逐文件对比固定Git tree，两路各228/228源文件Git blob匹配。全部合成数据位于仓外隔离目录；未跑完整npm test，未改业务源文件。未重试上一轮library.update元数据、文库刷新/分类保存两项INCOMPLETE任务，也未将未测路径标为模块完成。
- **全量去重与零建单**：最终在线归档全部57张业务Issue（49 OPEN / 8 CLOSED，fixed-in-dev18，needs-human0）完整正文/标签、82张全状态PR（4 OPEN：139/138/136/133），以及dev/滚动分支两份open-ledger和两份LESSONS。包括#78全部七项、#87、重复关闭#122→#121/A、#137两项与在途修复；两路均无新候选、fingerprint=null，不登记占位指纹、不创建Issue或重复补证据。本轮零新增只描述上述两条有限路径，不代表项目或模块无缺陷。
- **滚动账本与每日汇总**：本次只在固定`agent/loop-memory`追加本记录，保留原文件字节和其他文件。最近每日PR #123于`2026-12-05T09:06:45Z`合入，收口核验距其约6.69小时，不另提dev账本PR；最早`2026-12-06T09:06:45Z`（北京时间12月6日17:06:45）且有新增内容时再汇总。两支LESSONS最高Seen均为2，没有Seen>=3需晋升AGENTS的条目。
- **证据与守卫**：证据根`C:/Users/15146/loop/dsh-paper-workbench/open-20261205T153242Z/`；含两路完整正式任务/收据/报告、初末GitHub与双支记忆、`leader-final-audit.json`、精确CI与模型取证、滚动账本提交/远端逐字节读回凭据。A/B已分别释放本轮预留槽，原生回执及读回齐；Leader在远端账本校验后释放自己的槽并核对本轮三槽均不再存在。其他轮次的守卫、claim、PR和发布通道按原归属保留。


## 2026-12-06 00:30 +08 Open（两路限定检查无新增）

- **轮次与固定基线**：`open-20261205T163100Z`；Leader chat `58556ddc-3556-4e04-89d1-94865b278dfc`，父事项178。固定 `dev@15fced7853370910bf301c9da97bd8c336b840a1` / tree `a20edfa29051d6bc5c712067ec48386bafbf7557`；开轮滚动记忆 `823065d9cac1d5dcde195bd52d1e355d84e4a81c`。最终在线复查dev仍为固定SHA；[CI 47536762044](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/47536762044) 六个OS/Node作业均completed/success。主checkout为较新本地HEAD `e7680bfa7b774e6ac17b2f4d3ba938b6deaffa79`，前后干净；研究仅使用固定git archive仓外副本。
- **专属Bot与并发**：Leader守卫4/6，预留A后5/6、B后6/6；从各专属Bot folder workspace显式 `agent launch --agent codex --model xingchiapi/gpt-6.1-sol --effort xhigh --surface chat` 新开会话，无裸worker或嵌套subagent。A chat `ab3aa55d-5e6f-4a7b-8da4-b8f21806d4a5` / question `msg_5e36dc356445`；B chat `d6685190-40b7-4290-bd85-1206b28a7d79` / question `msg_9aa48c25c3b1`。预检与正式回合实际turn_context均已核验指定模型/xhigh及对应Bot home；Leader等待两路期间释放自身槽，收口前重新guard。
- **Open A：NO_NEW_FINDING，限定Markdown导出及读取失败恢复**。真实未修改paper.exportMarkdown→doc/store/db，SQLite和JSON各warm43/cold7断言，四进程合计100 PASS / 0 FAIL / 0 SKIP / 0 fixtureErrors，均exit0、网络/子进程尝试均0。正常正文、译文、研读/旧高亮笔记、空可选材料、includeTrans:false以及独立冷读通过；合成EIO/EACCES与非法JSON均到达故障点、拒绝返回部分归档，恢复重试内容一致且原数据不变。已排除#114/B及其已合入修复，未登记重复指纹。首次5个失败源于夹具误用引擎常量、段落键和API参数，原脚本/日志保留，只修夹具后通过。命令 `node open-a/run.mjs`；不代表真实OS权限/磁盘故障、真实DSH/浏览器下载、PG/MySQL或完整npm测试验收。
- **Open B：NO_NEW_FINDING，限定在线检索分页及状态一致性**。完整未修改app.js的DOM/VM与真实searchOnlinePage配合合成fetchImpl响应，新增9用例、62有效断言全通过，0 FAIL / 0 SKIP / 0 fixtureErrors；原Feed缓存专项7叶用例+1父测试（Node pass8）通过，两最终子进程exit0。正常25条10/10/5翻页、部分来源失败重试原page、旧成功/失败及返回Feed后迟到结果忽略、错误后重提、空白查询、合法游标绑定的预期拒绝/正常续页和不落盘符合限定预期。新增探针真实网络尝试0。首次新增探针8PASS/1FAIL为夹具未等待真实arXiv礼貌队列，只修await后9/9通过；原分页大专项60000ms运行器SIGTERM/ETIMEDOUT，仅输出5条PASS，明确INCOMPLETE、不计通过、不当作产品发现。命令 `node open-b/run-search.mjs`；未验真实DSH/浏览器、公网服务、HTTP路由、真实用户文库/Vault/外置DB或完整npm测试。
- **Leader独立复核与全量去重**：最终在线归档全部57张业务Issue（49 OPEN / 8 CLOSED，fixed-in-dev18，needs-human0）、83张全状态PR（5 OPEN：140/139/138/136/133）、40条完整Issue/PR评论及dev/agent-loop-memory两支ledger/LESSONS。覆盖#78全部7项、#87、重复关闭#122、#114、#21、#121/#137和在途修复；未恢复历史策略中断任务。Leader逐文件重新计算两路快照Git blob，各228/228匹配；核对机器结果、正式回合模型、正常对照及首次失败/超时边界。两路fingerprint=null，新候选0、新Issue0；不调用dedupe登记占位指纹、不凑单。本结论仅限两条已完成检查，不代表模块或项目无缺陷。
- **滚动账本与每日汇总**：仅向固定`agent/loop-memory`追加本段，保留全部旧字节及其他文件，经常规非force push与远端逐字节读回核验。最近每日账本PR #123于`2026-12-05T09:06:45Z`合入，收口时未满24h，不另建dev汇总PR；最早`2026-12-06T09:06:45Z`（北京时间12月6日17:06:45）且有新增内容时再汇总。双分支LESSONS最高Seen均为2，无需晋升AGENTS规则。
- **证据与守卫**：证据根 `C:/Users/15146/loop/dsh-paper-workbench/open-20261205T163100Z/`；含open-a/open-b报告、机器结果、原始日志/首次错误、身份/模型/去重证据、`leader-final-audit.json`及账本远端核验回执。A/B已分别仅释放本轮预留guard并保存回执；Leader远端核验后释放自身槽，三槽最终读回与其他轮次守卫/claim保护结果另存本轮证据目录。不操作其他轮次PR或发布通道。


## 2026-12-06 01:30 +08 Open（两项独立 P2，合并一单）

- **轮次与基线**：`open-20261205T173201Z`；Leader chat `dffb463e-78d6-4df4-87c5-13c03c47a91b`，Orca「01:30 Open 双路巡检与滚动账本归档」。fetch 后固定唯一 `dev@15fced7853370910bf301c9da97bd8c336b840a1` / tree `a20edfa29051d6bc5c712067ec48386bafbf7557`；该精确 SHA 六项 OS/Node CI 均 completed/success。收口观察到最新 dev 已为 `55d4c0d98dde8e2d123a4c1f3fb41bc60da41203`，差异仅发布候选 CLI/专项及 LESSONS，app.js、obsidian.js、index.js、store.js 均未变；没有把新 SHA 当作测试基线。
- **并发与参数**：Leader 首次 guard 4/6，Open A 5/6、Open B 6/6；各 Bot folder workspace 显式 agent launch 新 chat。A chat `9301c61c-6777-4812-a96a-1efdc9b9346d` / question `msg_dda8099f5db1`，B chat `5d4dfcf5-1227-4bb3-b6e7-7279ce6acd73` / question `msg_d29ac7a022e1`。Leader 独立读回实际 rollout 预检各第6行、正式回合 A第59/B第49行，均 codex + xingchiapi/gpt-6.1-sol + xhigh，无嵌套 agent。等待期间释放 Leader 槽，收口前重新 guard；两执行 Bot 仅释放本轮各自预留槽，Leader 最终收口后释放自身槽。
- **Open A：NEW_FINDING / P2**，`obsidian-managed-report-h2-blocks-serial-update`，并入 [#142/A](https://github.com/qianxi-00/dsh-paper-workbench/issues/142)。真实未修改 vault.upsert 先接受含 H2 的 Markdown 全文，但后续相同同步误报 skipped，仅修订报告返回 changed:false；同时补 frontmatter 虽字段成功，报告仍旧。sectionEnd 在报告内 H2 提前终止，找不到同一受管区 END。LF 与 BOM/CRLF 两个最终进程各17 PASS/5 FAIL，原 Obsidian 专项25 PASS/0 FAIL，合计59 PASS/10 FAIL/0 SKIP/0有效夹具错误；十红同一根因。普通/H3报告、人工无标记同名小节预期跳过、未知 frontmatter/注释/用户文字、串行字段与紧邻前像备份等对照通过。初次 Windows --import 盘符路径导致3进程在业务加载前失败，单列3个历史夹具错误，只修仓外运行器为file URL，原日志保留。返回值有 skipped，不声称静默删数据或真实界面必报成功；未验真DSH/Obsidian、工具完整execute、复杂任意Markdown/YAML或全npm测试。
- **Open B：NEW_FINDING / P2**，`reader-page-input-fractional-page-persists-without-visible-target`，并入 [#142/B](https://github.com/qianxi-00/dsh-paper-workbench/issues/142)。完整未改 app.js + 原仓 DOM/VM 合成六页文档，输入2.5后 state/input/状态栏、pdf.text pages、reader-state 与 library.update lastReadPage 均成小数，无对应页节点；前后页沿3.5/2.5导航。真实元信息存储写入2.5，新Node冷读与重开仍2.5；触发真实观察器后可见页修回1而保存值仍2.5，输入整数4恢复。最终导航115 PASS/7 FAIL，独立确认同值（不重复计覆盖）；真实存储3 PASS/5 FAIL，原reader专项102 PASS/0 FAIL，10个Node冷读子进程均exit0。整数3/4、既定空白/非数值降级、越界限幅、首末页禁用、native入口整数拒绝等对照通过。首次history.record夹具缺回执的warning及报告空管道缺before.txt错误均保留并分开说明；最终测试fixtureErrors0。VM几何不替代真实浏览器视口、blur/Enter或观察器时序，未验真实DSH/PDF/OCR/公网/外置DB或全npm测试。
- **Leader最终复核与去重**：在线完整57张业务Issue（49 OPEN/8 CLOSED，fixed-in-dev18、needs-human0）、84张全状态PR（5 OPEN）、40条Issue/PR评论与两分支ledger/LESSONS。#78七项、#87、#22首次并发创建、#26工作区marker、#109/B、#128、#121/B及在途PR均非同根因；两候选互相独立。Leader 重算两路固定源码各228/228 Git blob无差异；交付manifest A13项/B21项SHA256一致。仅 Leader 创建唯一合并Issue [#142](https://github.com/qianxi-00/dsh-paper-workbench/issues/142)，36513字符正文精确读回；两个fingerprint均以该issue登记v4 REPORTED，未建第二单。
- **滚动账本与每日汇总**：本次仅更新固定 `agent/loop-memory` 的本文件：活跃表新增两行并追加本段，其余原有字节保留。父提交 `eb36f6b5d3693a22357f6c79881de6dd1f91d0c5`；提交后独立读取远端逐字节校验并检查仅一文件变动。最近账本PR #123于`2026-12-05T09:06:45Z`合入，未满24h，不提dev汇总PR；最早`2026-12-06T09:06:45Z`（北京时间12月6日17:06:45）且有新增内容时再汇总。双分支LESSONS最高Seen2，不需晋升AGENTS。
- **证据与收尾**：`C:/Users/15146/loop/dsh-paper-workbench/open-20261205T173201Z/`，含双路REPORT/result/夹具/全部有效及历史日志、固定源码、manifest、正式回邮、Leader在线快照/模型与完整性审计、Issue精确读回和账本远端回执。两路有效测试网络及不允许的外部进程尝试均0（Node层拦截证据，不冒充OS沙箱）。主仓跟踪状态干净，未改业务源码、未运行完整测试、未操作其他轮次claim/merge-lock/checkpoint/发布通道；只释放本轮三槽，最终状态另存证据目录。

<!-- loop-open:open-20261205T1830Z -->

## 2026-12-06 02:30 +08 Open（容量延期）

- **固定基线与 CI**：fetch 后固定唯一 `dev@55d4c0d98dde8e2d123a4c1f3fb41bc60da41203`，精确 SHA 六项 CI 均 completed/success，run `47550115184`；后续 dev 漂移不改变本轮基线。
- **容量决定：DEFERRED_CAPACITY**。Leader 初始 guard 通过为3/6；准备资料期间其他轮次新增执行槽，Open A 预留时达到6/6，Open B guard 返回 `Concurrency cap reached (6/6); deferring open-b to protect upstream 10-session limit`。两路均未启动，已释放未使用的 A 预留槽；不将容量延期登记为 NO_NEW_FINDING 或策略 INCOMPLETE，也不更新业务模块巡检完成日期。随后专属 close Bot 以 close-dev 角色守卫通过，独立新 chat 仅追加本行政账本记录。
- **全量去重资料与建单**：已读取58张全状态业务 Issue（50 open/8 closed；19张 fixed-in-dev，needs-human 为0）完整正文/标签及全部 PR（开放136/138/139/140/141），并读取 dev 与 agent/loop-memory 两分支的 open-ledger.md / LESSONS.md。纳入 #78 七项、#87、重复关闭 #122、最近 #142 及在途修复。没有开展两路业务巡检、没有候选；新建 Issue 0，不注册占位 fingerprint。
- **账本汇总**：最近每日账本 PR #123 于 `2026-12-05T09:06:45Z` 合入，未满24h，本轮不提汇总 PR；最早 `2026-12-06T09:06:45Z`（北京时间12月6日17:06:45）且有新增内容时再汇总。双分支 LESSONS 最高 Seen=2，无需晋升 AGENTS。
- **证据与边界**：Leader chat `8d807124-7be6-42a8-8238-c3af846a68ab`，事项「02:30 Open 巡检、去重与滚动账本」。证据目录 `C:/Users/15146/loop/dsh-paper-workbench/open-20261205T1830Z/`。本轮只做状态排查、资料与行政账本同步，没有业务复现、源码修复、完整测试或发布；其他轮次的 claim、merge-lock、checkpoint 和工作区均未接管。只释放本轮守卫，后续半点按当时容量和最新 dev 重新巡检。


## 2026-12-06 03:30 +08 Open（研读笔记限定检查通过，已选论文移出后综述数量不一致）

- **轮次与固定基线**：`open-20261205T1930Z`；Leader chat `7980e500-4255-4e7d-a2b4-392f85a29f2d`，父事项197。固定 `dev@55d4c0d98dde8e2d123a4c1f3fb41bc60da41203` / tree `4a957411a8c8d9cf5ce53124eb76ee68b42ee62c`，精确SHA的六项CI均completed/success。开轮滚动分支 `a2a1bccb6778e35c170a76429a8508ab3f2a7cf9`；主checkout为 `e7680bfa7b774e6ac17b2f4d3ba938b6deaffa79`，各路仅使用固定archive仓外副本，不把主checkout当作该固定SHA。
- **专属Bot与并发**：Leader守卫4/6，预留A后5/6、B后6/6；从对应Bot folder显式launch新chat，实际turn_context均为codex / `xingchiapi/gpt-6.1-sol` / xhigh，无裸worker或嵌套subagent。A chat `5b123533-5a0c-4c65-af56-163c3e42b430` / question `msg_31ab1ddf6d11`；B chat `e49543d9-7380-4940-8b8a-4b0a38e16035` / question `msg_44722c8eadda`。两路正式结果及各自guard释放回执已收齐。
- **Open A：NO_NEW_FINDING，限定研读笔记状态一致性**。真实未修改createApi→store→db-backend→db，SQLite/JSON保存、编辑、删除、清空、跨篇隔离及独立新进程全字段读回通过；JSON冷启动合成EIO/EACCES/非法JSON各重复两次，list/save/delete/clear均拒绝且原字节不变，解除后可恢复读取和保存。四业务进程合计116 PASS / 0 FAIL / 0 SKIP / 0 fixtureErrors，均exit0，其中8项为零网络/业务子进程尝试计数。228/228源码blob前后匹配。新候选0，不注册占位指纹；不代表整个笔记模块或完整测试集无缺陷。
- **Open B：NEW_FINDING / P2**。指纹 `library-remove-leaves-dead-picked-ids-compare-count-mismatch`。A/B已选后正常顺序移出A，真实API和页面均仅剩B，但picked仍含A/B、按钮仍显示“对比综述 (2)”，点击被正常最少数量校验拒绝；A/B/C减A显示3但实际仅提交B/C。两个完整运行均38 PASS / 7 FAIL / 0 fixtureErrors、业务与包装器exit1，每次包含三组全新夹具顺序重复，不累加重复覆盖。七失败均为同根因；取消/失败/未选项移出/有效ID校验对照通过。原版DOM/VM+真实library API与临时合成数据，源码前后228/228 blob匹配。产品尚未修复，无论文数据丢失或已移出ID发往模型证据。
- **Leader独立去重与唯一建单**：创建 [#144](https://github.com/qianxi-00/dsh-paper-workbench/issues/144)，正文20931字符，含三个原始可运行检查脚本，创建成功URL直接解析后精确点读一致；`v4.mjs dedupe`回执duplicate=false并绑定issue144。建单前刷新58张全状态业务Issue、85张PR、40条评论及两支四份记忆，共187份/902638字符；含fixed-in-dev/needs-human/关闭项。#129为移出等待时切篇回包清空当前论文，本项无延迟和切篇、只涉及picked失效清理；#137/B为订阅topicFilter；#124/PR139为后台重建目录，均不同根因。#78七项、#87、#131、#142及重复关闭#122均逐项排除，既有PR归属不变。历史INCOMPLETE保持原状态。
- **边界与后续**：Windows x64/Node v24.20.0，隔离合成库、DOM/VM和原版API；未验真实DSH/浏览器事件传播、真实模型/PDF/OCR/用户库、PG/MySQL、其他OS或完整npm测试。#144待Close在独立worktree修复、全新独立QA及六矩阵验收；保留跨筛选仍有效的选择，不以全部清空替代失效ID裁剪。
- **账本与教训决策**：账本仅追加至 `agent/loop-memory`，不改业务源码、版本或CHANGELOG。上次汇总 [PR123](https://github.com/qianxi-00/dsh-paper-workbench/pull/123) 于 `2026-12-05T09:06:45Z` 合入，尚不足24h，本轮不新开汇总PR；最早 `2026-12-06T09:06:45Z` 再判断新增内容。两支LESSONS最高Seen=2，无Seen≥3晋升。A/B各自守卫已释放；账本执行者与Leader仅在自身收尾时释放各自守卫，其他进行中通道不受本轮清理。


## 2026-12-06 04:30 +08 Open（分类限定检查无新增，末条对话移除后订阅未结束）

- **轮次与固定基线**：`open-20261205T203138Z`；Leader chat `22913734-c4eb-4ba2-a4b2-d5d23b213c3a`，父事项204。固定 `dev@f0fb65a00631e15499ee19ea9e4ad451369f292e` / tree `d4eeecd17cabb5e57b1ac9f4c527d2f4f0cfb6a5`；开轮滚动分支 `22c27488f293ea5ed90de4b2cee4526a476a89c1`。开轮精确CI四成功、两Windows进行中；收口在线重查dev仍为固定SHA，[CI 47564882460](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/47564882460) 的macOS/Windows/Ubuntu × Node20/22已全部completed/success，不将初始进行中写成当时已绿。
- **专属Bot与实际运行参数**：A chat `ff271309-6b5b-45a0-bfc2-7cec0d27b18e`，B chat `5b3f5c00-835c-4b7b-abfb-c714af6da0cd`，各自在对应专属Bot原生folder workspace新开。实际rollout中A第6/19行、B第6/21行的turn_context均为 `xingchiapi/gpt-6.1-sol` / `xhigh`；agent show证实codex。正式question分别为 `msg_d119c9c9c980` / `msg_d5eefbfb4270`，以“防御性单元测试 / 边界一致性校验”限定隔离合成数据、预期拒绝和正常放行，不写攻击载荷、不嵌套subagent。
- **Open A：NO_NEW_FINDING（贡献事项205）**。限定于真实API/store的普通串行分类/标签变更、准备日志write EACCES与rename EIO后拒绝、队列继续与重试、独立进程全字段冷读。六组合成场景、12业务进程均exit0，1242PASS/0FAIL/0fixtureErrors（重复步骤断言，不是1242种独立功能）；正常/故障/相邻论文保护均保留。Leader核对101份manifest文件哈希和字节一致，源副本前后228/228 blob一致；网络/额外进程尝试0。没有重测#103索引提交阶段、历史INCOMPLETE的UI可见性实验或整个文库模块，不登记占位fingerprint。
- **Open B：NEW_FINDING，独立P2（贡献事项206）**。独立直开`/app`内置会话页普通移除最后一条本地对话后，真实注册表已空、标题成为“新建对话”，但旧follow未中止且seq未失效，下一条普通消息重新显示。两次全新场景复现；删一留一、新建、改名/重开、取消/失败对照正常。最终定向40PASS/4FAIL、probe和runner均exit1；独立冷读1PASS/exit0。Leader核对53份manifest文件并直接重算原源副本全部228个Git blob，无差异。仅证当前页面错显，未见注册表复活、宿主历史删除、论文丢失或错误模型调用；不推广到原生React会话栏。
- **首次失败与验收边界**：B首次菜单保持展开与重开空会话未挂载造成的夹具错误，连同所有原始目录保留；附加原阅读桥专项93PASS/9FAIL（冷读spawnSync被本轮阻断器拒绝）不计通过。最终定向未放宽网络/额外进程阻断，两个业务进程尝试0。两路均只用原版源文件、仓外合成存储；未运行完整npm生命周期、真实浏览器/DSH、真实HTTP/宿主follow、模型/PDF/OCR、真实用户库、PG/MySQL或其他OS。API/DOM/VM检查不代替真机验收。
- **最终全量去重与唯一建单**：创建前分页刷新59张全状态业务Issue（51OPEN/8CLOSED、19张fixed-in-dev、needs-human为0）、85张PR（4OPEN）、40条评论，连同dev/滚动分支四份记忆全文比对。纳入#78全部七项、#87、重复关闭#122和所有在途PR；与#109索引读失败、#117输入法、#115附件代次、#129论文移出回包、#144多选残留及#126分别排除。仅由Leader创建[Issue #145](https://github.com/qianxi-00/dsh-paper-workbench/issues/145)，正文24403字符，包含原报告、三个原始可运行脚本和完整验收清单，创建后精确点读一致。v4 dedupe初次返回duplicate=false；CLI再次传--issue只返回既有entry（issue仍null），不手改本地状态，关联以Issue marker与本账本为准。
- **后续与同步决策**：#145待Close独立worktree修复、全新独立QA和六矩阵验收；重点退订并作废旧代次，覆盖已排队snapshot/message/delta/error/done，保留宿主后台任务及历史。最近账本汇总PR123于`2026-12-05T09:06:45Z`合入，未满24h，本轮只更新固定`agent/loop-memory`，不新建dev汇总PR；最早`2026-12-06T09:06:45Z`（北京时间17:06:45）再判断新增记录。两支LESSONS最高Seen均2，无晋升项。
- **证据与守卫**：证据目录 `C:/Users/15146/loop/dsh-paper-workbench/open-20261205T203138Z/` 保存全部在线快照、实际模型取证、两路报告/原始结果/manifest、Leader独立核验、唯一Issue读回与滚动账本凭据。A/B均经agent show确认done后仅释放本轮各自预留槽；Leader在远端账本逐字节核验后释放自身槽。其他轮次的guard、claim、PR、发布与工作区归属不变；未运行真实cleanup、未改业务源码/版本/CHANGELOG。

| 指纹 (`fingerprint`) | 状态 | 关联 | 摘要与边界 | 更新日期 |
| --- | --- | --- | --- | --- |
| `standalone-last-conversation-remove-keeps-live-stream` | OPEN | [#145](https://github.com/qianxi-00/dsh-paper-workbench/issues/145) | 独立/app移除末条对话后旧follow/seq未失效，空注册表下仍显示下一条消息；原DOM/VM+真实conv存储40PASS/4FAIL，cold1PASS，真实宿主未验 | 2026-12-06 |


<!-- loop-open:open-20261205T213000Z -->

## 2026-12-06 05:30 +08 Open（容量延期）

- **轮次与固定基线**：`open-20261205T213000Z`，Leader chat `d1e468ce-3fed-4a56-ae1c-4daea8f136fd`，Orca「05:30 Open 巡检、去重与滚动账本」。本轮 fetch 后固定 `dev@f0fb65a00631e15499ee19ea9e4ad451369f292e`；[CI 47564882460](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/47564882460) 的 macOS/Windows/Ubuntu × Node 20/22 六个原生 github-actions 作业均在精确 SHA 上 completed/success。主 checkout 的 tracked/untracked status 为空；开轮滚动分支为 `aff799cc52bff4ec903a676774a70e4dda9211a0`。
- **并发决定：DEFERRED_CAPACITY**。Leader 入场守卫返回 `Concurrency cap reached (6/6); deferring leader to protect upstream 10-session limit`，随后状态快照仍有六个既有会话。本轮不启动 open-a/open-b，不创建 worker 守卫或占位 fingerprint，不抢占既有发布、开发及其他 Leader 槽。两路业务巡检均未执行，不记作 NO_NEW_FINDING、策略 INCOMPLETE 或已完成模块巡检；新增 Issue 为 0。
- **去重上下文**：完整分页归档 145 条 GitHub Issue/PR 条目中的全部 60 张业务 Issue（52 OPEN / 8 CLOSED，19 张 fixed-in-dev，needs-human 为 0），另取 4 张开放 PR（#138/#139/#140/#141）的完整正文与 head/base；同时读取固定 dev 与开轮 agent/loop-memory 两分支的 open-ledger.md 和 LESSONS.md。上下文包含 #78 七项、#87、重复关闭 #122、在途 #134 与最新 #144/#145；没有新候选，未调用 dedupe 注册新指纹。既有 INCOMPLETE 原任务未重试，既有 Issue、PR、claim 与 checkpoint 归属不变。
- **账本与教训**：仅在固定 `agent/loop-memory` 的本文件追加本轮行政记录并保留已有字节，不改业务源码、LESSONS、版本或 CHANGELOG。最近每日汇总 [PR #123](https://github.com/qianxi-00/dsh-paper-workbench/pull/123) 于 `2026-12-05T09:06:45Z` 合入，尚不足 24 小时，本轮不提 dev 汇总 PR；最早 `2026-12-06T09:06:45Z`（北京时间 17:06:45）且有新增内容时再评估。两支 LESSONS 最高 Seen 均为 2，没有 Seen ≥ 3 晋升项。
- **证据与后续**：本轮证据位于 `~/loop/dsh-paper-workbench/open-20261205T213000Z/`，保存固定基线、完整分页事实、双分支四份记忆、精确 CI、容量决定与远端账本逐字节核验。本轮未创建任何执行 Bot 会话；收口仅按本 session ID 释放自身守卫（入场被拒绝，预期无槽可释放），不释放其他轮次守卫。下一次既有每小时半点 Open 按实时容量重新决定，行政归档不代表业务巡检完成。


<!-- loop-open:open-20261205T223004Z -->

## 2026-12-06 06:30 +08 Open（容量延期）

- **轮次与固定基线**：`open-20261205T223004Z`，Leader chat `985153a4-636e-4df7-bcf9-65e32f17973a`，Orca「06:30 Open 容量延期与账本归档」。fetch 后固定 `dev@f0fb65a00631e15499ee19ea9e4ad451369f292e`；[CI 47564882460](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/47564882460) 的 macOS/Windows/Ubuntu × Node 20/22 六项 github-actions 检查均绑定精确 SHA、completed/success。主 checkout 为干净的 dev；开轮滚动分支 `e4e65d72b8c7057ba9fae05e9bc861cc1e3abd83`。
- **并发决定：DEFERRED_CAPACITY**。Leader 入场 guard 返回 `Concurrency cap reached (6/6); deferring leader to protect upstream 10-session limit`，离线状态快照仍为六个既有 activeSessions。本轮未启动 open-a/open-b，未预留 worker 槽位或注册占位 fingerprint；两路业务巡检均未执行，不能记为 NO_NEW_FINDING 或策略 INCOMPLETE。新建 Issue 为 0，不据此判断没有新问题，也不接管其他轮次的发布、修单、QA 或锁。
- **去重上下文**：完整分页归档 145 条 GitHub Issue/PR 条目，其中业务 Issue 60 张（52 OPEN / 8 CLOSED），19 张 fixed-in-dev，needs-human 为 0；另归档全部 85 张 PR，其中 #138/#139/#140/#141 为开放 PR，保留完整正文和 head/base。核对 #78 七项既有指纹、#87、重复关闭 #122、在途 #134 及 #144/#145；读取固定 dev 和开轮 agent/loop-memory 两分支的 open-ledger.md、LESSONS.md。没有新候选，不调用 dedupe 登记新指纹，既有 INCOMPLETE 原任务不重试。
- **账本与教训**：仅向固定 `agent/loop-memory` 本文件追加本轮行政记录并保留全部旧字节。最近每日汇总 [PR #123](https://github.com/qianxi-00/dsh-paper-workbench/pull/123) 于 `2026-12-05T09:06:45Z` 合入，距今不足 24 小时，不新增 dev 汇总 PR；最早 `2026-12-06T09:06:45Z`（北京时间 17:06:45）且有新增内容时再判断。两支 LESSONS 的明确 Seen 字段最高均为 2，无 Seen ≥ 3 晋升项。
- **证据与后续**：本轮证据保存在 `~/loop/dsh-paper-workbench/open-20261205T223004Z/`，包含完整分页、双分支四份记忆、精确 CI、容量快照、账本追加内容和远端逐字节核验。本轮没有执行 Bot 或 worker 守卫，收口仅按本 chat ID 释放自身 guard；入场被拒，预计没有槽位可释放，不释放其他轮次守卫。业务巡检按容量延期收口，下一次既有半点 Open 按实时容量重新判断，不创建额外恢复调度。

<!-- loop-open:open-20261205T233000Z -->

## 2026-12-06 07:30 +08 Open（容量延期）

- **轮次与固定基线**：`open-20261205T233000Z`，Leader chat `729cfe45-ac9f-474e-9789-f911af91803b`，Orca「07:30 Open 容量延期、去重快照与滚动账本归档」。fetch 后固定 `dev@21210b42bdfb70e0ff3d59925b6029bc41235ec9`；[CI 47577986279](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/47577986279) 的 macOS/Windows/Ubuntu × Node 20/22 六项原生 github-actions 检查均在精确 SHA 上 completed/success。主 checkout 为干净 dev，开轮滚动分支 `ec906c02e55041726309c5b16b415b36e2adb36c`。
- **并发决定：DEFERRED_CAPACITY**。本 Leader 入场 guard 成功后 activeCount=6/maxConcurrency=6，状态快照为6个守卫、0个裸worker；没有两路执行容量，按硬顶延后。不启动 open-a/open-b，不预留执行守卫、不注册占位 fingerprint；两路均 NOT_STARTED，不记作 NO_NEW_FINDING 或策略 INCOMPLETE。新增 Issue=0，不据此断言没有新问题。
- **去重上下文**：完整两页归档146条Issue/PR条目中的60张业务Issue（52 OPEN/8 CLOSED、20张fixed-in-dev、needs-human为0），另归档86张全状态PR，开放4张为#139/#140/#141/#146。已读取固定dev与开轮agent/loop-memory两分支的open-ledger.md及LESSONS.md；包含#78七项、fixed-in-dev的#87、重复关闭#122、在途#134及最新#144/#145。没有新候选，不调用dedupe注册新指纹，也不重试既有策略中断任务。
- **账本与教训**：仅向固定agent/loop-memory本文件追加本轮行政记录，保留全部旧字节及其他文件；最近每日汇总[PR #123](https://github.com/qianxi-00/dsh-paper-workbench/pull/123)于2026-12-05T09:06:45Z合入，未满24h，不新提dev汇总PR；最早2026-12-06T09:06:45Z（北京时间17:06:45）且有新增内容时再判断。两支LESSONS明确Seen字段最高均为2，无Seen>=3晋升项。
- **证据与收口**：完整分页、精确CI、两支四份记忆、入场status与账本远端逐字节核验保存于~/loop/dsh-paper-workbench/open-20261205T233000Z/。仅释放本Leader自身守卫，本轮没有执行Bot守卫；释放后按已登记question msg_5030aca4e982实际reply唤醒Issue124/PR139协调owner，由其重新核验容量，不释放他人guard。下一次既有半点Open按实时容量重新决定。


<!-- loop-open:open-20261206T003119Z -->

## 2026-12-06 08:30 +08 Open · DEFERRED_CAPACITY

- **轮次与容量**：round `open-20261206T003119Z`，Leader chat `ea17c0a9-770a-4270-b73c-8367f11c5a26`，Orca「08:30 Open 巡检与容量收口」。Leader 入场 guard 成功后为 **6/6**，实时状态再次确认 6 个登记槽、0 活跃裸 worker；依仓库规则直接延期，两路 open-a/open-b 均未启动。派发 0、新 Issue 0、新 fingerprint 0；本轮没有巡检结论，不能记作 NO_NEW_FINDING。
- **固定基线与去重材料**：fetch 后锁定 `dev@21210b42bdfb70e0ff3d59925b6029bc41235ec9`，原生 CI [47577986279](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/47577986279) 同 SHA 六矩阵 completed/success。已完整分页归档 60 张业务 Issue（52 OPEN / 8 CLOSED）、86 张 PR（4 OPEN），含 fixed-in-dev、needs-human、#78/#87 与重复/关闭项；读取 dev 与 agent/loop-memory 两分支的账本和 LESSONS。没有候选可进行指纹登记。
- **运行参数与日汇总**：本会话实际 rollout turn_context 独立核对 codex / xingchiapi/gpt-6.1-sol / xhigh。最近每日账本 PR #123 于 2026-12-05T09:06:45Z 合入，24h 阈值为 2026-12-06T09:06:45.000Z（北京时间 2026-12-06 17:06:45）；本轮未到期，不另建每日 PR。两分支精确 Seen 记录最高分别为 2/2，没有 Seen≥3 晋升项。仅向固定滚动分支追加本条，保留此前内容。
- **收口与边界**：证据根 `~/loop/dsh-paper-workbench/open-20261206T003119Z/`。未跑业务测试，未改业务代码、版本、CHANGELOG 或发布状态；不认领现有 Close 任务、不操作他人 claim/guard/merge-lock。结束仅释放本 Leader session；本轮没有 worker 槽需要释放。后续既有半点 Open 入口按实时容量重新决定是否巡检。


<!-- loop-open:open-20261206T013344Z -->

## 2026-12-06 09:30 +08 Open · DEFERRED_CAPACITY

- **轮次与容量**：round `open-20261206T013344Z`，Leader chat `7829dce0-1a5f-482f-ba6d-6bce15011304`，Orca「09:30 Open 固定基线巡检与防重账本归档」。Leader 入场 guard 为 5/6，只有一个剩余槽，不能同时并行启动两路；完成资料核验后复查为 6/6、0 活跃裸 worker。本轮 open-a/open-b 均 NOT_STARTED，派发、新 Issue、新 fingerprint 均为 0，不调用 dedupe 登记占位指纹。容量延期不等同于 NO_NEW_FINDING，也不是策略 INCOMPLETE；没有两路业务巡检结论。
- **固定基线与 CI 边界**：fetch 后锁定 `dev@2d9b74e7c9c53f0e148685061d2b62ac68f09630` / tree `33da6fc142db7d2033c277ac721d29b7695aec8a`；[精确 CI 47592749023](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/47592749023) 两次读取均为 Ubuntu/macOS × Node 20/22 四项 completed/success、Windows × Node 20/22 两项 in_progress，不能声称六矩阵全绿。该事实仅为本轮状态快照，后续收口仍由原 Close 协调负责。
- **去重输入**：完整分页归档 147 条 Issue/PR 条目，其中业务 Issue 60 张（52 OPEN / 8 CLOSED），另归档全部 87 张 PR，开放 PR 为 #140/#141/#146/#147。资料覆盖 fixed-in-dev、needs-human、#78 七项既有指纹、#87、重复关闭 #122 及最新 #144/#145；读取固定 dev 和开轮 `agent/loop-memory@3e025d693f6155fe675dd5fe51bf2c4a90e6d948` 两分支的 open-ledger.md 与 LESSONS.md。没有新候选，不续跑旧 INCOMPLETE 任务，不更新模块深巡日期。
- **模型与每日汇总**：本会话 Orca 原生归属为 leader/codex，实际 rollout 的 session_meta 与 turn_context 确认为 `xingchiapi/gpt-6.1-sol / xhigh`。最近每日账本 [PR #123](https://github.com/qianxi-00/dsh-paper-workbench/pull/123) 于 `2026-12-05T09:06:45Z` 合入，本轮尚未满 24h；最早 `2026-12-06T09:06:45Z`（北京时间 17:06:45）且有未汇总新增内容时再评估，不另建汇总 PR。两分支明确 Seen 字段最高均为 2，无 Seen≥3 晋升项。
- **账本与收口范围**：仅向固定 `agent/loop-memory` 的本文件追加本轮行政记录，按文件 blob SHA 比较后更新，保留此前全部字节。证据根 `~/loop/dsh-paper-workbench/open-20261206T013344Z/` 保存完整分页、双分支四份记忆、精确 CI、守卫与 Orca 状态、实际模型字段及远端逐字节核验。Leader 未跑业务测试；没有业务代码、版本、发布或现有修单调度变更。远端核验后仅释放本轮 Leader session；本轮没有执行 Bot 或 worker 守卫，其他轮次的 guard、claim、merge-lock 和工作区保持原有归属。后续既有半点 Open 按实时容量重新评估。


<!-- loop-open:open-20261206T023129Z -->

## 2026-12-06 10:30 +08 Open · DEFERRED_CAPACITY

- **轮次与容量**：round `open-20261206T023129Z`，Leader chat `d4033b71-f0cd-409d-b647-3e896b048c9c`，Orca「10:30 Open 固定基线巡检与账本记录」。Leader 入场与派发前复查均为 5/6 个登记守卫、0 活跃裸 worker，仅余一个槽，不能同时启动两路专属 Bot。open-a/open-b 均 NOT_STARTED，派发 0、新 Issue 0、新 fingerprint 0；容量延期不等同于 NO_NEW_FINDING，也不是策略 INCOMPLETE，本轮没有业务巡检结论。
- **固定基线与 CI**：fetch 后固定 `dev@2d9b74e7c9c53f0e148685061d2b62ac68f09630`；精确原生 CI [47592749023](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/47592749023) 的 macOS/Windows/Ubuntu × Node 20/22 六项均 completed/success。主 checkout 为干净 dev。开轮滚动分支为 `27e6e1cca504e5955dd8c5504fb29bf5494649f2`。
- **全量去重输入**：完整分页归档 149 条 Issue/PR 条目中的 60 张业务 Issue（52 OPEN / 8 CLOSED、21 张 fixed-in-dev、0 张 needs-human），另归档 89 张全状态 PR，开放 6 张为 #140/#141/#146/#147/#148/#149。覆盖 #78 七项既有发现、#87、重复关闭 #122 和在途 #56/#57/#134/#145；读取固定 dev 与开轮 agent/loop-memory 两分支的 open-ledger.md 和 LESSONS.md。没有新候选，不注册占位指纹、不续跑旧 INCOMPLETE、不刷新模块深巡日期。
- **模型与每日汇总**：Orca 原生会话为 leader/codex；本轮实际 rollout 的 session_meta.cwd 和 turn_context 核对为 leader bot home、`xingchiapi/gpt-6.1-sol / xhigh`。最近每日账本 [PR #123](https://github.com/qianxi-00/dsh-paper-workbench/pull/123) 于 `2026-12-05T09:06:45Z` 合入，未满 24h；最早 `2026-12-06T09:06:45Z`（北京时间 17:06:45）且有新增未汇总内容时再评估，不新提每日 PR。两分支明确 Seen 字段最高均为 2，无 Seen≥3 晋升项。
- **账本与收口**：本轮仅在固定滚动分支追加本条，按文件 blob SHA 比较后更新并核对远端全部字节与旧内容前缀。证据根 `~/loop/dsh-paper-workbench/open-20261206T023129Z/` 保存完整分页、精确 CI、双分支四份记忆、容量判定及实际模型字段。未运行完整或业务测试；结束只释放本 Leader session，本轮没有执行 Bot/worker 守卫。既有 Close 的 claim/guard/merge-lock/工作区继续由其原协调负责，下一次既有半点 Open 按实时容量重新判断。


<!-- loop-open:open-20261206T033028Z -->

## 2026-12-06 11:30 +08 Open · 1 NEW_FINDING / Open A INCOMPLETE

- **轮次与固定基线**：round `open-20261206T033028Z`；Leader chat `979cbdf1-5ba0-4126-b161-af2804e30bb9`，父事项「11:30 Open 双路巡检与滚动账本同步」。固定 `dev@7ae7b7c9a25d5981752efe60c7cb63a36a1e8f54`，tree `1685561da6e20f121de10402f44a8e7e4a0cc825`；没有随随后远端变化移动调研基线。开轮滚动分支为 `1714bdf43bc7811732034b75924af69a9c2fb3c1`。开轮精确 CI 为 5 success / 1 in_progress，非 6/6 全绿结论；本轮只读调研及记忆记录，不执行普通合入或发布。
- **容量、原生身份与执行参数**：Leader 入场守卫 3/6；资料准备期间其他轮次加入后，派发前两路依次预留至 6/6，未突破硬顶。分别在专属 open-a/open-b Bot 的原生 folder 新开 `0a1576e5-5f04-4c9b-8e72-c426aab950fa` / `d6a8aed0-d9c4-45f2-835a-ca21d70357a5`，显式 `codex / xingchiapi/gpt-6.1-sol / xhigh`。Leader 独立核对原生 Bot/agent 归属及真实 rollout，Open A 第 6/151 行与 Open B 第 6 行 turn_context 均匹配；没有 worker-start、嵌套 subagent 或角色替代。Leader 派发后先释放自身槽位，回邮收口时重新取得守卫。两路各自槽位均在其终态释放，只保留他轮原有守卫。
- **Open A：INCOMPLETE，不作缺陷结论**。仅完成部分只读调研和固定源码快照，完整去重与动态验证均未完成。末次执行调用在参数解析阶段报 `failed to parse function arguments: EOF while parsing a string at line 1 column 529`，未进入 shell；Leader 的原生 agent read 另独立记录 `Codex stopped this response after a safety check. Review your request and send again.`。三个草稿均 UNEXECUTED，没有语法检查、正常放行/预期拒绝对照或确认缺陷。不重试原请求、不换模型规避；只下达行政封存和释放自身 guard 的后续 question `msg_85c19e9ddf2e`。报告、JSON、错误及释放原件均保存。该支路不能记成 NO_NEW_FINDING，不能刷新该模块为完成深巡。
- **Open B：NEW_FINDING / P2**。固定源码原 `attachTables` 在 PDF 格线提取无结果、正常回退 HTML 表格时，忽略 `buildTableModelFromHtml` 已给出的 `quality.ok=false`；第二次质量检查只检查截断后的模型，因而仍发布缺少末行/末列的结构，且 `warnings=[]`。401×2 被截为 400 行，2×41 被截为 40 列，均 `attached=1`；400×2、2×40 和普通表、合并单元格为正常对照。原后端 → 原文档投影 → 原完整阅读器 DOM 路径可见截断后的可选结构。原 HTML/PDF 和数据库未被此路径修改，界面通用识别提示仍存在；不声称原文数据丢失、真实系统剪贴板复制或像素验收。

| Fingerprint | 状态 | Issue | 核证范围 |
| --- | --- | --- | --- |
| `reader-table-attachment-ignores-builder-truncation-quality` | REPORTED / P2 | [#151](https://github.com/qianxi-00/dsh-paper-workbench/issues/151) | 单一根因；构建器已确认的行列截断未阻止附加与阅读器结构发布 |

- **原始证据与独立核证**：Open B 两次全新定向进程各 11 场景、96 PASS / 8 FAIL / 0 fixtureErrors、exit 1；8 个失败断言是两个超限边界下同根因的四个表象，不是 8 个问题，不累计重复执行为新覆盖。原表格模型专项 160 PASS / 0 FAIL、exit 0，实际 16 项重复 10 轮。Leader 独立读取全部原始进程结果，核对 43 份交付文件 SHA-256 和固定 Git 树的 229 个源码 blob，均零不匹配。没有由 Leader 重跑业务测试或改业务实现。
- **全量去重与唯一建单**：开轮及建单前完整分页归档、比对 60 张业务 Issue（52 OPEN / 8 CLOSED）、90 张全状态 PR，及 dev / agent/loop-memory 两分支四份 open-ledger.md / LESSONS.md；包含 fixed-in-dev、needs-human、#78 七项、#87 与开放 PR #141/#146/#147/#148/#149/#150。分别排除 #5 数字实体解码、#38 跨度属性误读、#7 多批 OCR 后续页、#19 归档输入冲突，均非本项根因。轻量引擎 `dedupe` 返回 duplicate=false、仅注册上述 1 个 fingerprint；Leader 仅新建 #151，远端正文、bug 标签与 OPEN 状态逐字读回一致。Open A 不注册占位 fingerprint。
- **每日汇总门槛**：最近账本 [PR #123](https://github.com/qianxi-00/dsh-paper-workbench/pull/123) 于 `2026-12-05T09:06:45Z` 合并，当前未满 24h。本轮不另提每日 PR；最早 `2026-12-06T09:06:45Z`（北京时间 17:06:45）且仍有未汇总内容时再评估。LESSONS 原件只读，不覆盖 dev 中较新的教训。
- **验证边界与收口**：只有 Windows / Node v24.20.0、正常合成数据、原业务函数与仓库 DOM/VM 夹具；未验证真实 DSH、真实浏览器/剪贴板/图像像素、真实 PDF/Python、云 OCR、真实文库、外部数据库、跨平台或完整 npm 生命周期。证据根 `~/loop/dsh-paper-workbench/open-20261206T033028Z/`。账本仅向固定滚动分支的本文件追加，采用文件 blob SHA 比较后更新，保留旧内容全部字节，并独立核对远端新内容与提交仅触及该路径；随后仅释放本轮 Leader 槽位。他轮 claim、guard、merge-lock、PR 与工作区保持原有归属。


<!-- loop-open:open-20261206T053200Z -->

## 2026-12-06 13:30 +08 Open · DEFERRED_CAPACITY

- **轮次与容量**：round `open-20261206T053200Z`，Leader chat `94c52562-46c3-457b-8cf4-c69e34b5e51b`，Orca「13:30 Open 巡检与防重账本同步」。入场及派发前守卫均为 5/6，仅余一个槽，不能并行启动两路专属 Bot；未释放其他轮次的守卫来腾出容量。open-a/open-b 均 NOT_STARTED，派发 0、新 Issue 0、新 fingerprint 0；不登记占位指纹。容量延期不是 NO_NEW_FINDING 或策略 INCOMPLETE，本轮没有业务巡检结论。
- **固定基线与 CI**：fetch 后固定 `dev@7ae7b7c9a25d5981752efe60c7cb63a36a1e8f54`，主 checkout 为干净 dev；该 SHA 的 [CI 47602100456](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/47602100456) 六项 macOS/Windows/Ubuntu × Node 20/22 均 completed/success。开轮滚动分支为 `8e41904f601f86a112125da1c28c8c329f6c187f`。
- **去重输入与边界**：归档全部 61 张业务 Issue（53 OPEN / 8 CLOSED，22 张 fixed-in-dev，0 张 needs-human）、91 张全状态 PR（开放 #152/#150/#149/#148/#147/#146/#141），另归档 43 条 Issue/PR 评论。纳入 #78 的七项既有指纹、#87、重复关闭 #122 与最新表格截断 #151；读取固定 dev 和开轮 agent/loop-memory 两分支的 open-ledger.md、LESSONS.md。没有新候选，不重试历史 INCOMPLETE，不刷新模块深巡日期；归档和状态核对不替代业务复现。
- **模型与每日汇总**：本会话原生 agent 为 codex；实际 rollout turn_context 已核对 `xingchiapi/gpt-6.1-sol / xhigh`。最近每日账本 [PR #123](https://github.com/qianxi-00/dsh-paper-workbench/pull/123) 于 `2026-12-05T09:06:45Z` 合入，24h 阈值为 `2026-12-06T09:06:45.000Z`（北京时间 17:06:45），本轮未到期，不另提每日 PR。两分支明确 Seen 字段最高分别为 2/2，无 Seen≥3 晋升项。
- **账本与收口**：本轮只向固定 agent/loop-memory 的本文件追加行政记录，按远端文件 blob SHA 更新并核对完整内容和旧字节前缀；提交仅触及本路径。证据根 `~/loop/dsh-paper-workbench/open-20261206T053200Z/` 保存快照、守卫、实际参数和远端核验。未运行业务或完整测试；远端核验后仅释放本轮 Leader 槽位，本轮没有执行 Bot/worker 守卫。既有 Close 的 claim、守卫、合并锁、PR 和工作区由原负责人继续；后续既有半点 Open 按实时容量评估。


<!-- loop-open:open-20261206T063019Z -->

## 2026-12-06 14:30 +08 Open · DEFERRED_CAPACITY

- **轮次与容量**：round `open-20261206T063019Z`，Leader chat `3290f694-1a50-47ae-b5d0-ca8e720dfc03`，Orca「14:30 Open 巡检与去重账本收口（2026-12-06）」。入场守卫 5/6，派发前复核为 6/6，无法并行启动两路专属 Bot。open-a/open-b 均 NOT_STARTED；派发 0、新 Issue 0、新 fingerprint 0，不登记占位指纹。本轮没有业务巡检结论，容量延期不等于 NO_NEW_FINDING 或策略 INCOMPLETE。
- **固定基线与 CI**：经带重试的 openssl fetch 后固定 `dev@7ae7b7c9a25d5981752efe60c7cb63a36a1e8f54`；该 SHA 的 [CI 47602100456](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/47602100456) 六项 macOS/Windows/Ubuntu × Node 20/22 均 completed/success。开轮滚动分支为 `ebd7a208bed50c7cd96b514e10cabe1f087bb482`。主 checkout HEAD `e7680bfa7b774e6ac17b2f4d3ba938b6deaffa79`，采集时 tracked/untracked status 为空；未切换或修改工作区。
- **去重资料与边界**：完整分页归档全部 61 张业务 Issue（53 OPEN / 8 CLOSED，22 张 fixed-in-dev，0 张 needs-human），以及 7 个开放 PR #154/#150/#149/#148/#147/#146/#141。纳入 #78 的既有七项、#87、重复关闭 #122 和新近 #151；读取固定 dev 与开轮 agent/loop-memory 两分支的 open-ledger.md、LESSONS.md。未派发业务调研、未运行业务或完整测试，没有新候选，不重试历史 INCOMPLETE，不刷新模块完成深巡日期。此轮仅归档 Issue 正文与列表元数据、开放 PR 元数据，未将归档冒充完整动态去重/复现。
- **每日汇总与教训**：最近每日账本 [PR #123](https://github.com/qianxi-00/dsh-paper-workbench/pull/123) 于 `2026-12-05T09:06:45Z` 合入，24h 阈值为 `2026-12-06T09:06:45Z`（北京时间 17:06:45），本轮未到期，不另提 PR。两分支明确 Seen 字段最高分别为 2/2，无 Seen≥3 晋升项。
- **账本与守卫收口**：只向固定 agent/loop-memory 的本文件追加本段，以远端文件 blob SHA 做比较后更新，并独立核对远端完整内容、旧字节前缀及提交仅触及本路径。证据根 `~/loop/dsh-paper-workbench/open-20261206T063019Z/`。远端核验后仅释放本轮 Leader session；本轮无执行 Bot/worker 守卫，其他轮次的 claim、守卫、merge-lock、PR 与工作区仍由原负责人管理。后续既有半点 Open 按实时容量评估。


<!-- loop-open:open-20261206T073043Z -->

## 2026-12-06 15:30 +08 Open · 双路 NO_NEW_FINDING（限定范围）

- **轮次与固定基线**：round `open-20261206T073043Z`，Leader chat `1f53d1c6-5b88-4d76-94ec-9871328631db`，Orca「15:30 Open 双路巡检与滚动账本同步」。固定 `dev@1c5d5160c7caee3a270914ed029f08b48924dbc6`，tree `0728a4c9a8a67df595440ca9ec282b87ab97ea86`。该精确 SHA 的 [CI 47619842685](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/47619842685) 六项 macOS/Windows/Ubuntu × Node 20/22 均 completed/success。主 checkout HEAD 为 `e7680bfa7b774e6ac17b2f4d3ba938b6deaffa79`，状态干净；两路只从固定 Git 对象提取源码，不以主 checkout 代码替代基线。
- **容量与实际运行参数**：Leader 入场及派发前守卫 4/6，两路分别预留唯一 session `open-20261206T073043Z-a` / `open-20261206T073043Z-b` 后达 6/6。专属 open-a/open-b Bot 原生 folder 分别新开 chat `181c9ad4-6405-4af4-99c2-67018597ab5e` / `1043bf03-8905-464d-ba3f-75ead719e2bb`；Leader 独立核对真实 rollout 的 cwd 和 turn_context，均为 `codex / xingchiapi/gpt-6.1-sol / xhigh`。正式 question 根为 `msg_1682da61d19e` / `msg_1bf21d6593c1`；没有 worker-start、嵌套 subagent 或专属角色替代。Leader 在等回邮时释放自身守卫，处理回邮前重新取得。
- **Open A：NO_NEW_FINDING，限定合法本地数据库快照回导**。原 API/store/backend 的实际 SQLite 与 JSON 引擎覆盖保存、全量/单篇导出、merge/replace、合法空库清空再恢复、重复导出 ID、无效头/版本/模式的预期拒绝、双向跨引擎回导和独立新进程读回。最终 58 PASS / 0 FAIL / 0 SKIP / 0 fixtureErrors，8 个业务进程及包装器 exit 0，业务网络尝试 0；首次同组 58/0 的复跑不累计为 116 项独立覆盖。语义比较保留 createdAt、正文、定位和嵌套 payload，忽略导入合法重写的 updatedAt、导出时间和 driver。只验证四类数据库记录，不把该快照称为 PDF、索引、meta、任务日志和设置的一揽子文库备份。贡献事项已 Done。
- **Open B：NO_NEW_FINDING，限定订阅 Feed 批次与来源失败恢复**。原函数、真实 RPC 和完整 app.js 的 DOM/VM 夹具，配合正常合成来源响应，覆盖 0/1/100/107 条、奇数预算、单源/双源 HTTP 400 失败的可见提示及下一批重试、分类/来源/预算/时间变化后旧游标拒绝，以及未入库结果不落盘。最终 34 PASS / 0 FAIL / 0 fixtureErrors、真实网络尝试 0、exit 0；原缓存专项 7 个叶子子测试通过（含父测试汇总 8 pass），0 FAIL/0 SKIP。首轮 Windows file URL 夹具 ENOENT 发生在产品加载前；第二轮 31/0 后更正未参与断言的卡片诊断选择器，补齐可见卡片断言得到最终 34/0。保留全部尝试，不将夹具问题计作产品缺陷，不合并重复计数。贡献事项已 Done。
- **Leader 核证与全量去重**：独立核对 A 的 330 份证据、B 的 271 份证据 SHA-256，均零不匹配；两路固定源码各 229 个文件的 Git blob 对照均通过。归档并刷新全部 61 张业务 Issue（52 OPEN / 9 CLOSED、23 张 fixed-in-dev、0 张 needs-human）及 6 个开放 PR #141/#146/#147/#148/#149/#150，读取固定 dev 和滚动分支的 open-ledger.md / LESSONS.md 四份原件。纳入 #78 七项、#87、重复关闭 #122 及最新 #151；没有新候选、未调用 dedupe 注册占位指纹，新增 Issue 0、新 fingerprint 0。没有重试历史 INCOMPLETE。
- **每日汇总与教训**：最近每日账本 [PR #123](https://github.com/qianxi-00/dsh-paper-workbench/pull/123) 于 `2026-12-05T09:06:45Z` 合入，24h 阈值为 `2026-12-06T09:06:45Z`（北京时间 17:06:45），本轮未到期，不另提 PR。两分支明确 Seen 字段最高均为 2，没有 Seen ≥ 3 的晋升候选；不覆盖 dev 中更新的 LESSONS。
- **验证边界与收口**：Windows / Node v24.20.0、隔离合成数据；真实 DSH、浏览器下载/交互、HTTP 认证、外部 PG/MySQL、真实论文库/PDF/Vault、云 OCR、HTTP 429/5xx 退避、线上发生率、跨进程并发和崩溃/真实磁盘故障均未验。本轮未运行完整 npm 生命周期，Leader 未重跑业务测试或改业务代码。证据根 `~/loop/dsh-paper-workbench/open-20261206T073043Z/`。两路已分别释放其唯一 guard，释放后总数依次 4/3，原始回执归档；本轮账本仅向固定 agent/loop-memory 追加本段，以远端文件 blob SHA 做并发比较并核对旧字节前缀、完整新内容和提交仅触及本路径，远端核验后释放本 Leader 守卫。其他轮次的 claim、guard、merge-lock、PR 和工作区保持原有归属。


<!-- loop-open:open-20261206T083143Z -->

## 2026-12-06 16:30 +08 Open · 1 NEW_FINDING（阅读进度定时保存）

- **轮次与固定基线**：`open-20261206T083143Z`；Leader chat `9f75500e-58ba-4dca-8391-0b4e877b42fe`，父事项256。固定 `dev@1c5d5160c7caee3a270914ed029f08b48924dbc6` / tree `0728a4c9a8a67df595440ca9ec282b87ab97ea86`；开轮滚动记忆 `d6a254c906839ee45acd73d60f2ecab46c047ce5`。开轮与最终在线快照dev未漂移，精确 [CI 47619842685](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/47619842685) 已completed/success，Windows/macOS/Ubuntu × Node20/22六个作业全部success。主checkout为另一历史HEAD，两路仅在固定git archive导出的仓外副本执行，不混用主工作树测试结果。
- **专属Bot与并发**：Leader入场4/6，预留Open A后5/6、Open B后6/6。分别在专属Bot folder显式 `agent launch --agent codex --model xingchiapi/gpt-6.1-sol --effort xhigh --surface chat` 新开会话：A `1e91f647-31f5-441b-9724-0747a7477965` / 正式question `msg_e6aff8eff61c`；B `2717894a-cb7a-4878-96e8-3d636708ccd6` / question `msg_5f5246f059ac`。实际rollout预检/正式任务turn_context均独立核对指定模型/xhigh，agent为codex；没有裸worker或嵌套subagent。派发表述采用“防御性单元测试 / 边界一致性校验”，仅正常合成数据、预期拒绝及正常放行；没有恢复历史INCOMPLETE或原样重试策略中断任务。
- **Open A：NO_NEW_FINDING，限定正常search.import最终一致性**。完整原API→下载→真实PDF元信息桥→原store，缺失PDF URL、正常404/非PDF响应按预期拒绝；普通检索入库、同结果/外部ID/DOI大小写/内容查重、同标题不同论文与无外部编号、同ID和不同论文普通并发、请求全部结束后的副本/索引/元信息/暂存目录检查及独立新Node冷读通过。暖59 + 冷16 = **75 PASS / 0 FAIL / 0 SKIP / 0 fixtureErrors**，暖/冷及包装器exit0。15次本机回环HTTP，外网尝试0；真实uv Python3.13/PyMuPDF读取合成单页PDF。未验单请求提前返回时的并发可见状态、磁盘故障/崩溃、真实公网检索/DSH/UI、其他平台或全套npm。指纹null，不注册占位。归档脚本首次语法错误及读取空status文件错误为已修正行政错误，未执行产品模块、不计业务失败。
- **Open B：NEW_FINDING / P2，单一根因**。合法整数2→4或2→下一页3在一个400ms保存窗口完成，可见页/reader-state/元信息先为最新页，但 `saveSessionSoon` 持有首次extra.page；回调 `saveSession(extra)` 把旧page叠到当前会话，真实localStorage/ui.json保存为2，新实例恢复到2。A有待保存页码时切到B/5，也会把B会话写成B/2。最终9场景 **82 PASS / 11 FAIL / 0最终fixtureErrors**，runner exit1；两独立冷读exit1。真实setTimeout独立确认11PASS/3FAIL，导航约13.9237ms、等待430ms复现，重复确认不叠加覆盖。单次/间隔、无显式page的scroll保存、较早文本和切篇旧回包及native既定拒绝对照通过；首轮2条默认视图断言错误已单列，不计产品失败。11条失败只计1个问题，不声称正文/标注/文件被删除。

| Fingerprint | 状态 | Issue | 核证范围 |
| --- | --- | --- | --- |
| `reader-session-throttle-replays-first-page-patch` | REPORTED / P2 | [#156](https://github.com/qianxi-00/dsh-paper-workbench/issues/156) | 首次定时页码补丁覆盖后续合法定位和切篇恢复页；完整原app + DOM/VM + 真实JSON UI/元信息存储、独立冷读及真实定时器确认 |

- **独立核证与全量去重**：Leader逐文件计算A的294份、B的559份证据SHA256/字节，各零不匹配；两路各229个源码Git blob独立与固定树核对零差异，并核对原始断言/机器汇总/进程退出码/正常对照及夹具分类。Leader未改业务源码或重跑业务测试。建单前完整分页归档61张业务Issue（52OPEN/9CLOSED）、94张全状态PR（7OPEN：155/150/149/148/147/146/141）、46条完整评论、dev/滚动分支四份ledger/LESSONS，含23个fixed-in-dev、needs-human清单0、#78全部七项、#87、关闭重复#122。#142/B是小数输入，#126/B是历史偏好来源，#109/B是缺失锚点，#87/#128是标注，#129/#115是移出/截图，#151/PR155是表格截断；均非此根因。v4 dedupe首次返回duplicate=false，Leader仅新建1张#156。正文含4份完整可运行原脚本，远端标题/正文逐字一致、bug标签与OPEN均已核验；正文SHA256 `143c5986d0348b714d2af0ad43733ca10797121ff20d3c055cda4d3e0f7c778f`。
- **每日汇总与教训**：最近每日账本 [PR #123](https://github.com/qianxi-00/dsh-paper-workbench/pull/123) 于 `2026-12-05T09:06:45Z` 合并。本轮写入时未满24h，不新提dev汇总PR；最早 `2026-12-06T09:06:45Z`（北京时间17:06:45）且仍有新增内容时下轮再核查。两分支LESSONS最高Seen均为2，不触发Seen>=3晋升AGENTS；保留dev较新的31条与滚动分支21条原文，不相互覆盖。
- **验证边界与收口**：B的真实API/JSON磁盘写入经原业务实现，DOM/PDF信息文本/消息平台为合成夹具；未验真实DSH/浏览器像素、真实观察器交付顺序、操作系统退出、真实用户文库/PDF/OCR、SQLite/PG/MySQL、跨平台或完整npm生命周期。A/B已各自释放本轮reservation且回执exit0/released=true，贡献事项258/257归档。Leader等待时释放自身槽、核证时重入；远端账本校验后仅释放自己剩余槽并确认本轮三槽均消失，不触及他轮守卫/claim/合并锁/工作区。账本以文件blob SHA比较后仅追加本文件，保留全部旧字节，独立核验远端逐字节内容与提交仅触及该路径。证据根 `C:/Users/15146/loop/dsh-paper-workbench/open-20261206T083143Z/`，含两路原件、leader-a-audit.json、leader-b-audit.json、最终GitHub快照、Issue读回与滚动账本更新/远端核验收据。


<!-- loop-open:open-20261206T093143Z -->

## 2026-12-06 17:30 +08 Open · DEFERRED_CAPACITY

- **轮次与容量**：round `open-20261206T093143Z`，Leader chat `c29d6b88-81f6-4672-b551-bf5b0a7627df`，Orca「17:30 Open 固定基线巡检、去重与账本归档」。入场守卫与派发前复核均为 5/6（liveOrcaWorkers=0），只余一个槽位，无法并行启动两路专属 Bot。open-a/open-b 均 NOT_STARTED；派发 0、新 Issue 0、新 fingerprint 0，不登记占位指纹。本轮没有业务巡检结论，容量延期不等于 NO_NEW_FINDING 或策略 INCOMPLETE。
- **固定基线与 CI**：经带重试的 openssl fetch 后固定 `dev@1c5d5160c7caee3a270914ed029f08b48924dbc6`；该精确 SHA 的 [CI 47619842685](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/47619842685) 六项 macOS/Windows/Ubuntu × Node 20/22 均 completed/success。开轮滚动分支为 `e134bf7bc1300b9ca668a6201561ec39798947ab`。Leader 实际 rollout `rollout-2026-12-06T17-30-08-01a24ab0-776d-7741-b10f-42ea3a24023d.jsonl` 的 cwd 为专属 leader folder，turn_context 为 `xingchiapi/gpt-6.1-sol / xhigh`，原生 agent 为 codex；本轮没有裸 worker 或嵌套 subagent。
- **去重资料与边界**：完整分页归档全部 62 张业务 Issue（53 OPEN / 9 CLOSED，23 张 fixed-in-dev，0 张 needs-human），以及 8 个开放 PR #157/#155/#150/#149/#148/#147/#146/#141。纳入 #78 七项、#87、重复关闭 #122 和最新 #156；读取固定 dev 与开轮 agent/loop-memory 两分支的 open-ledger.md、LESSONS.md。未派发业务调研、未运行业务或完整测试，没有新候选，不调用 dedupe 注册占位指纹，不刷新模块深巡日期，不重试历史 INCOMPLETE。此次 Issue 正文与开放 PR 元数据归档不等于完整动态去重或复现。
- **每日汇总与教训**：最近每日账本 [PR #123](https://github.com/qianxi-00/dsh-paper-workbench/pull/123) 于 `2026-12-05T09:06:45Z` 合入，24h 阈值 `2026-12-06T09:06:45Z`（北京时间 17:06:45）已到，且滚动分支有新增内容、无开放的同 head PR。本轮创建固定 `agent/loop-memory → dev` 的每日汇总 PR，后续同步 dev、独立 QA、精确 6/6 CI 与 merge-lock 合入作为 Orca「汇总2026-12-06 Open滚动账本至dev」独立交付跟进；创建 PR 不表示已合入。创建前比较为 ahead 24 / behind 37，差异仅本文件，不以旧基线 CI 代替该 PR 验收。两分支 LESSONS 明确 Seen 字段分别 31/21 条、最高均为 2，无 Seen≥3 晋升项；不覆盖 dev 较新的 LESSONS。
- **账本与守卫收口**：本轮只向固定 agent/loop-memory 的本文件追加本段，以远端文件 blob SHA 做比较后更新，独立核对远端完整内容、旧字节前缀与提交仅触及本路径；结果与每日 PR 链接以本轮证据和 Orca 事项为准。证据根 `C:/Users/15146/loop/dsh-paper-workbench/open-20261206T093143Z/`。远端核验后仅释放本轮 Leader session；本轮无执行 Bot/worker 守卫。其他轮次的 claim、守卫、merge-lock、PR 与工作区保留原有归属。后续既有半点 Open 按实时容量评估。

## 2026-12-06 18:30 +08 Open · A INCOMPLETE / B NO_NEW_FINDING

- **轮次与固定基线**：round `open-20261206T103010Z`，Leader chat `1c98e789-0ac5-4c43-aa42-3f1497c4d109`，Orca「18:30 Open 双路巡检、去重与滚动账本同步」。固定 `dev@6d7c4dda7eb64ed4cf9ec41ea8489d3d9c902be4` / tree `b2f9b8e038d4d06565de8e59822c8a3d8ce9b21d`。主 checkout 保持 `e7680bfa7b774e6ac17b2f4d3ba938b6deaffa79` 且干净，业务验证使用指定 Git 对象提取的快照，不将本地旧 HEAD 当作测试基线。
- **专属 Bot 与并发**：Leader 入场 4/6，分别预留 A 后 5/6、B 后 6/6。两路均在专属 Bot folder 显式 `agent launch --agent codex --model xingchiapi/gpt-6.1-sol --effort xhigh --surface chat` 新开 chat：A `2e525e4b-0d77-4d57-ad62-ceeef846435a` / question `msg_f5ad7edfec5f`，B `edd2448d-0960-4b7f-8fff-ebf9729bc9c1` / question `msg_cf9694cf4ebd`。Leader 与两路实际 turn_context 均核对指定模型 / xhigh；未拉裸 worker，未嵌套 subagent。派发采用“防御性单元测试 / 边界一致性校验”，仅仓外临时合成数据，预期拒绝和正常放行对照。
- **Open A — INCOMPLETE**：范围为普通持久翻译完成覆盖与状态一致性。回邮前遭上游 `cyber_policy` 中止，Orca 原文 `Codex stopped this response after a safety check. Review your request and send again.`，未收到正式最终报告；不原样重试、不转交 Leader 续跑。仅保留中止前的只读事实：229 个固定源码 blob 初始校验记录、`translate.start → manager → ai.translate → mergeTrans` 调用链，以及已有临时 JSON / SQLite 输出中 401 段请求终态统计 400 段的待核线索。该线索缺最终完整性、根因去重与验收闭环，不计已确认新增，不登记 fingerprint、不建 Issue，也不记作 NO_NEW_FINDING。原始记录与未完成边界在 `open-a-INCOMPLETE.json`、`open-a/latest-results.json`；Leader 确认 chat 已 done 后仅释放本轮 A 遗留 guard。
- **Open B — NO_NEW_FINDING**：文库普通搜索、默认 addedAt 降序、主分类分组、分类移动/清空、100/101 字符边界、点击/Enter 身份与冷进程持久状态，最终主进程 107 PASS + 新 Node 冷读 8 PASS = **115 PASS / 0 FAIL / 0 fixtureErrors / 0 SKIP**，四验证进程均 exit 0。两次早期夹具问题（按钮定位文字、把正常 lastReadPage 写入误算分类写入）保留原日志，不作为产品缺陷。Leader 独立核对 manifest 283 份证据 SHA-256 / 长度零差异，并把 229 份源码重新对照固定 Git tree，零不匹配。manifest SHA-256 `9ac6159d4b32eda676307f87aa4dba3455a7614c61f9f4b337e7e94efbb0b57c`；结构化结果 SHA-256 `1ec877d2d1fd71370acc64f944dae8429a88c713c7f5803bb2cefa3f50d72c0f`。边界：Windows / Node v24.20.0 / DOM-VM 与真实临时 JSON store/API；非真实 DSH、浏览器像素、HTTP、真实 PDF 或其他数据库验收，本版没有独立排序/标签筛选控件。
- **去重与建单**：开轮归档并于收口刷新全部 62 张业务 Issue（53 OPEN / 9 CLOSED，23 张 fixed-in-dev、0 张 needs-human）、96 张全状态 PR（8 个开放：#157/#155/#150/#149/#148/#147/#146/#141）及 47 条完整分页评论；纳入 #78 七项、#87、重复关闭 #122、#114/#137/#124/#144/#129/#156/#126 等既有根因。读取固定 dev 与滚动分支的 open-ledger.md、LESSONS.md 四份原件；两账本均 183715 B / SHA-256 `69fbbde7b48f469b494000d338576c12ad5eb8f9128ce3b513cef8d60e7a2e3b`，两 LESSONS 均 34165 B / SHA-256 `e596dccfaa37425ba9345ab813a240acc142e6f9311f57ff1ee160500bcd522f`。本轮无已接纳新候选，新增 Issue 0、新 fingerprint 0，不调用 dedupe 登记占位指纹；不将未完成线索或既有正常路径重复建单。
- **滚动分支与每日汇总**：[PR #158](https://github.com/qianxi-00/dsh-paper-workbench/pull/158) 已于 `2026-12-06T10:28:00Z` 合入 dev，合并 SHA 为本轮固定基线。其后固定滚动分支被删除，Leader 在独立核对 PR merged、183715 B 账本与 34165 B LESSONS 字节一致后，将 `agent/loop-memory` 恢复指向该合并 SHA；本轮仅在其后追加本段。下次 24h 阈值为 `2026-12-07T10:28:00Z`（北京时间 12 月 7 日 18:28），本轮不另提每日 PR。两分支 31 个明确 Seen 字段最高均为 2，无 Seen >= 3 晋升项。
- **账本与守卫收口**：以远端文件 blob SHA 比较后仅更新固定滚动分支的本文件，核对原始字节前缀、完整新内容和提交仅触及本路径。B 已自行释放 guard；A 已结束且由 Leader 释放遗留 guard；账本远端核验后 Leader 释放自身 guard，本轮所有槽位终态及提交 SHA 以证据回执和 Orca 事项为准。证据根 `C:/Users/15146/loop/dsh-paper-workbench/open-20261206T103010Z/`，含 `leader-open-b-verification.json`、`leader-dedupe-final.json`、`open-a-INCOMPLETE.json`。后续既有半点 Open 按实时容量与去重材料重新评估，不自动重试本轮 INCOMPLETE。


<!-- loop-open:open-20261206T113000Z -->

## 2026-12-06 19:30 +08 Open · 2 NEW_FINDING / 1 合并 Issue

- **固定身份与容量**：round `open-20261206T113000Z`；Leader chat `95a8cb7d-daa9-4d3e-8b15-5b2e917e486a`，父事项「19:30 Open 固定基线双路巡检与滚动账本」。fetch 后固定 `dev@6d7c4dda7eb64ed4cf9ec41ea8489d3d9c902be4`，tree `b2f9b8e038d4d06565de8e59822c8a3d8ce9b21d`；开轮滚动分支 `c3c35d0db1bbf117f60cd5ac68176ad8ef8f8ad1`。Leader 入场4/6，预留两角色后峰值6/6；显式新开专属 A chat `882c902e-02f1-4a62-a4cf-b26d351e1996` / 正式根 `msg_3f0d805658be`，B chat `d2b303be-68a3-42ae-9bb3-6d108e9c9356` / 根 `msg_07c248e425b3`。实际 rollout 两轮 turn_context 都核验为各自 bot home、`codex / xingchiapi/gpt-6.1-sol / xhigh`；未嵌套 Agent。等待期间 Leader 已释放自身槽，核证时重新取得；A/B 已各自释放唯一 `open-20261206T113000Z-a/-b` 守卫且原生状态均 done，结束再释放本 Leader，其他轮守卫保持原归属。
- **Open A — NEW_FINDING / P2**：首次 copy 批量导入 A/B 正常合成 PDF 时，对 A 的 copyFile 单次 ENOSPC 或 rename 单次 EACCES，API 回新入库1/跳过1，但真实 meta/index 同时持有两条普通 copy 记录，A 无库内 paper.pdf；无故障独立新进程重试仍0/2、A副本不补齐，rename另留tmp。原源文件字节不变且仍可读外部源，不能说已丢 PDF。固定原 API/JSON store/PyMuPDF，最终8进程 **79 PASS / 9 FAIL / 0 SKIP / 0运行期fixtureErrors**，正常44/0；确认故障批次35/9不累加覆盖。根因 `lib/index.js:808-820` 先 addPaper 后复制，`:1324-1335` 重试按已在库跳过。完整归入 [#160 / A](https://github.com/qianxi-00/dsh-paper-workbench/issues/160)。暖故障恢复、最终metadata提交失败、真满盘/崩溃/跨进程并发及真实UI未验，保留为后续验收条件。
- **Open B — NEW_FINDING / P2**：健康完整 Markdown/JSON RPC payload，经原版 app.js boot/render/真实可见导出按钮，在平台夹具中令下载 API 不可用且 clipboard 缺失，下载意图0/复制0仍先提示已复制再提示已导出；writeText 未决也提前宣告成功，同一交付未等待根因。完整12场景 **45 PASS / 5 FAIL / 0 SKIP / 0fixtureErrors**，业务exit1、stderr0；其中纯函数4绿，完整DOM/VM41绿5红。正常Unicode/空白、最小meta、重复下载/普通复制、RPC拒绝、剪贴板权限拒绝、恢复重试均有对照；权限拒绝最终确实提示失败，不夸大为最终虚假成功。源状态保留，网络/额外子进程0；真实系统剪贴板/下载、DSH、设置全库导出与原生草稿复制未验。根因 `assets/app/app.js:430-435,4676-4720`，归入 [#160 / B](https://github.com/qianxi-00/dsh-paper-workbench/issues/160)。

| 指纹 (fingerprint) | 状态 | 关联 | 区分与验收边界 | 复核日期 |
| --- | --- | --- | --- | --- |
| `library-copy-import-publishes-record-before-pdf-copy-failure-blocks-retry` | OPEN | [#160 / A](https://github.com/qianxi-00/dsh-paper-workbench/issues/160) | 首次copy失败仍发布普通记录，冷重试跳过；与#78成功link后移源重定位、#103 meta/index分叉不同；须修首次提交完整性及暖冷恢复，不可只取消去重 | 2026-12-06 |
| `reader-export-download-fallback-unconfirmed-delivery-success` | OPEN | [#160 / B](https://github.com/qianxi-00/dsh-paper-workbench/issues/160) | 健康完整payload的下载/复制交付未确认；与#114后端漏笔记、#131设置提交不同；须分缺失/同步异常/拒绝/未决并等待真实复制结果 | 2026-12-06 |

- **全量去重与建单**：开轮归档并于 `2026-12-06T11:48:35Z` 刷新全部62张业务Issue（53 OPEN / 9 CLOSED、23 fixed-in-dev、0 needs-human）、97张全状态PR（开放9张：#159/#157/#155/#150/#149/#148/#147/#146/#141）、40条完整分页评论；读取固定dev及开轮滚动分支两套 open-ledger.md/LESSONS.md，包含#78七项、#87、重复关闭#122和近期已处理项。两个候选各有独立复现/正常对照/去重边界，`v4.mjs dedupe` 均 `duplicate=false`；按每轮最多一单，仅由Leader创建合并 [Issue #160](https://github.com/qianxi-00/dsh-paper-workbench/issues/160)，独立A/B验收和5份实际运行原件均完整附正文。正文42421字符，远端读回与预期逐字一致；新增Issue **1**、新fingerprint **2**，不代表修复完成。
- **Leader独立核证**：A的445份封存证据、B的277份本体+6份行政回执均独立核对SHA256/字节零差异；两路各229份源码按固定Git tree/blob重新核验零差异。A由临时目录复制到持久证据根并再次逐文件验哈希；未由Leader代跑业务测试。A manifest SHA256 `67c6e60b3fdc4ed96791e1a4a9c08ac46704321b6de6916cea0d8ea839f25c07`；B `3023b4abde8b49180f210d4bdadb9f50d7b8465dfee77fd3397d510a13fcbd6f`。证据根 `C:/Users/15146/loop/dsh-paper-workbench/open-20261206T113000Z/`，含两路原件、`leader-a-audit.json`、`leader-b-audit.json`、`leader-dedupe-review.json`、原始回邮根、模型实证、GitHub快照、Issue读回及滚动同步收据。
- **CI、教训及每日汇总**：固定SHA的原生CI run [47638586390](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/47638586390) 6/6 success；未运行新完整生命周期，既有CI不表示新发现已修复。双分支LESSONS的31项明确Seen字段最高2，无Seen≥3晋升项。最近每日账本 [PR #158](https://github.com/qianxi-00/dsh-paper-workbench/pull/158) 于 `2026-12-06T10:28:00Z` 合入，距本轮不足24h，不新提每日PR；最早 `2026-12-07T10:28:00Z`（北京时间12月7日18:28）且仍有未汇总新增内容时再评估。
- **滚动与边界**：仅向固定 `agent/loop-memory` 分支本文件追加本条，以文件blob SHA比较后更新，保留全部旧字节，随后独立读回全文件、旧前缀及提交单一路径；不更改主仓工作区、业务代码、版本、CHANGELOG或核心分支。只认本轮两个新候选的实际覆盖，不续跑历史INCOMPLETE，也不将夹具错误、正常对照和重复确认当作新问题。


<!-- loop-open:open-20261206T123011Z -->

## 2026-12-06 20:30 +08 Open · DEFERRED_CAPACITY

- **轮次与容量裁决**：round `open-20261206T123011Z`；Leader chat `ae5e89de-ba04-4e11-8ad1-a7454fdd35ce`，Orca「20:30 Open 巡检与滚动账本同步」。Leader 入场守卫返回 5/6（包含本会话），仅余一个槽，无法同时启动两路专属 Bot；本轮按 DEFERRED_CAPACITY 收口。open-a/open-b 均 NOT_STARTED，派发 0、新 Issue 0、新 fingerprint 0；无占位指纹。此状态不等于 NO_NEW_FINDING 或策略 INCOMPLETE，本轮没有业务巡检结论，不刷新模块深巡日期，不重试历史 INCOMPLETE。
- **固定基线与远端验证**：受控环境 fetch 后锁定 `dev@6d7c4dda7eb64ed4cf9ec41ea8489d3d9c902be4`，主 checkout 为干净 dev。该精确 SHA 的 [CI 47638586390](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/47638586390) macOS/Windows/Ubuntu × Node 20/22 六项均 completed/success。开轮滚动分支为 `6c77f723cb91b07b6fbe99bdbf699943121de840`；两路未启动，故无执行 Bot 的新模型/测试记录，不以历史验证冒充本轮业务验收。
- **全量去重材料与边界**：完整分页归档 63 张业务 Issue（54 OPEN / 9 CLOSED，22 张 OPEN/fixed-in-dev、0 张 needs-human）、97 张全状态 PR（开放 #159/#157/#155/#150/#149/#148/#147/#146/#141）及 40 条业务 Issue 评论；纳入 #78 的七项、#87、重复关闭 #122 和最新 #160。固定 dev 与开轮滚动分支的 open-ledger.md 分别为 183715 / 194911 B，两份 LESSONS.md 均 34165 B 且 SHA-256 相同。读取并核对四份原件；31 个明确 Seen 字段最高 2，无 Seen >= 3 晋升项。没有新候选，不运行占位 dedupe，不建新单或改动既有 Issue 状态。
- **每日汇总门槛**：[PR #158](https://github.com/qianxi-00/dsh-paper-workbench/pull/158) 已于 `2026-12-06T10:28:00Z`（北京时间 12 月 6 日 18:28）合入 dev；本轮距其约 2 小时，未满 24 小时，不另提每日 PR。下次最早在 `2026-12-07T10:28:00Z`（北京时间 12 月 7 日 18:28）且存在未汇总内容时再评估。
- **账本与守卫收口**：仅向固定滚动分支 agent/loop-memory 的本文件追加本段，采用远端文件 blob SHA 比较后更新，核对原有全部字节前缀、新内容逐字节一致及提交仅触及此路径。证据根 `~/loop/dsh-paper-workbench/open-20261206T123011Z/`；最终提交、验证及守卫释放以该目录机器回执和本轮 Orca 事项为准。无本轮 worker 槽位；账本核验后仅释放本轮 Leader session。他轮 guard、claim、checkpoint、merge-lock 与工作区不作释放或清理。后续既有半点 Open 按实时容量与远端事实重新评估。


<!-- loop-open:open-20261206T133011Z -->

## 2026-12-06 21:30 +08 Open · DEFERRED_CAPACITY

- **轮次与容量裁决**：round `open-20261206T133011Z`；Leader chat `829b93cb-85c6-4d65-81a6-0dbf0083a93c`，Orca「21:30 Open 容量延期与滚动账本同步」。Leader 入场守卫返回 6/6（包含本会话），已满载；后续离线状态读回 5/6，仍仅余一个槽，无法同时启动两路专属 Bot；本轮按 DEFERRED_CAPACITY 收口。open-a/open-b 均 NOT_STARTED，派发 0、新 Issue 0、新 fingerprint 0；无占位指纹。此状态不等于 NO_NEW_FINDING 或策略 INCOMPLETE，本轮没有业务巡检结论，不刷新模块深巡日期，不重试历史 INCOMPLETE。
- **固定基线与远端验证**：受控环境 fetch 后锁定 `dev@6d7c4dda7eb64ed4cf9ec41ea8489d3d9c902be4`，主 checkout 干净且 HEAD 为 e7680bfa7b774e6ac17b2f4d3ba938b6deaffa79；固定基线以远端 Git 对象为准。该精确 SHA 的 [CI 47638586390](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/47638586390) macOS/Windows/Ubuntu × Node 20/22 六项均 completed/success。开轮滚动分支为 `b4b4b590b47c027dbc2220aad5dc68ba33ecc182`；两路未启动，故无执行 Bot 的新模型/测试记录，不以历史验证冒充本轮业务验收。
- **全量去重材料与边界**：完整分页归档 63 张业务 Issue（54 OPEN / 9 CLOSED，22 张 OPEN/fixed-in-dev、0 张 needs-human）、97 张全状态 PR（开放 #159/#157/#155/#150/#149/#148/#147/#146/#141）及 40 条业务 Issue 评论；纳入 #78 的七项、#87、重复关闭 #122 和最新 #160。固定 dev 与开轮滚动分支的 open-ledger.md 分别为 183715 / 197655 B，两份 LESSONS.md 均 34165 B 且 SHA-256 相同。读取并核对四份原件；31 个明确 Seen 字段最高 2，无 Seen >= 3 晋升项。没有新候选，不运行占位 dedupe，不建新单或改动既有 Issue 状态。
- **每日汇总门槛**：[PR #158](https://github.com/qianxi-00/dsh-paper-workbench/pull/158) 已于 `2026-12-06T10:28:00Z`（北京时间 12 月 6 日 18:28）合入 dev；本轮距其约 3 小时，未满 24 小时，不另提每日 PR。下次最早在 `2026-12-07T10:28:00Z`（北京时间 12 月 7 日 18:28）且存在未汇总内容时再评估。
- **账本与守卫收口**：仅向固定滚动分支 agent/loop-memory 的本文件追加本段，采用远端文件 blob SHA 比较后更新，核对原有全部字节前缀、新内容逐字节一致及提交仅触及此路径。证据根 `~/loop/dsh-paper-workbench/open-20261206T133011Z/`；最终提交、验证及守卫释放以该目录机器回执和本轮 Orca 事项为准。无本轮 worker 槽位；账本核验后仅释放本轮 Leader session。他轮 guard、claim、checkpoint、merge-lock 与工作区不作释放或清理。后续既有半点 Open 按实时容量与远端事实重新评估。


## 2026-12-06 22:30 +08 Open · 1 NEW_FINDING / A INCOMPLETE

<!-- loop-open-ledger round=open-20261206T143012Z issue=161 -->

- **轮次与并发**：round `open-20261206T143012Z`；Leader chat `b17e5828-517b-4031-b20f-47c69b364487`，Orca「22:30 Open 固定基线巡检与账本归档」。Leader入场5/6，基线与去重资料准备后复查降至4/6，遂为open-a/open-b分别预留到5/6、6/6并行启动专属新chat，峰值6/6。不是DEFERRED_CAPACITY。两路均显式codex + xingchiapi/gpt-6.1-sol + xhigh，Leader读取实际rollout turn_context核对，严禁嵌套subagent，未拉裸worker。

- **固定基线与精确CI**：`dev@6d7c4dda7eb64ed4cf9ec41ea8489d3d9c902be4`（tree `b2f9b8e038d4d06565de8e59822c8a3d8ce9b21d`）；[CI 47638586390](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/47638586390) 的macOS/Windows/Ubuntu × Node20/22六项completed/success。建单前再次fetch，origin/dev仍为该SHA；主checkout干净，仅从Git对象读取，不切换/重置主checkout。开轮滚动分支为`ec98fd3425fe04f787d0718cb2db2757a389fee2`。

- **A路终态INCOMPLETE**：专属新chat `afd2f238-6382-4369-a547-92822b162277`；上游原文“Codex stopped this response after a safety check. Review your request and send again.”，无完整业务结论，不按NO_NEW_FINDING登记，不原样重试。仅保留固定归档PAX基线身份、四份记忆读取哈希、模型运行取证和中断前只读线索；没有完整复现/正常对照，不建立A路fingerprint，不刷新其后台模块深巡日期。贡献事项「22:30 Open A 配置持久化与恢复一致性核验」仍未交付完整报告；Leader未替另一Bot关闭其事项。

- **B路唯一新发现**：[Issue #161](https://github.com/qianxi-00/dsh-paper-workbench/issues/161)（P2），fingerprint `settings-ocr-cancelled-draft-survives-reopen-and-unrelated-save`。设置OCR清除/替换草稿后取消或关闭，同页重开空框仍承诺“留空不修改”，之后只改无关存储选项却提交残留clear/replace意图。四场景同一前端草稿生命周期根因，不拆成多项；与#131的AI失败重试、#8并发读改写、#12的在途OCR任务取消均不同。Issue已创建并全文读回，内嵌四份完整可移植复现文件与验收条件；未修复，不加fixed-in-dev。共享v4 dedupe原子登记duplicate=false，映射#161。

- **执行证据与独立核证**：open-b专属chat `b9f2f2aa-aadd-49b7-8f82-f7527227c929`；完整原app齿轮/表单事件→真实settings/AI API→隔离原子配置文件→独立Node进程冷读，候选专项60PASS/8FAIL/0SKIP，8个失败仅为四场景各两条磁盘/冷读不变量；原阅读桥专项110PASS/0FAIL，exit0。明确清除/替换保存、空白无编辑、取消后新页面、普通校验拒绝对照通过；网络尝试0。Leader只读审计293份证据SHA256全部一致，独立计算固定tree全部229个Git blob/SHA256匹配，fixture只改原平台片段的app路径和export，未代跑业务测试。

- **最终在线去重与边界**：建单前`2026-12-06T14:54:15.156Z`完整分页归档63张全状态业务Issue（54OPEN/9CLOSED，fixed-in-dev共23、其中OPEN 22，needs-human 0）、97张全状态PR（9OPEN）、40条业务Issue评论（全部Issue/PR评论48条另存）；两分支最新ledger/LESSONS均读取，包含#78七项、#87、重复关闭#122和最新#160。精确指纹零命中后逐项比较近邻根因。本轮仅1个新Issue/1个新指纹。证据边界是合成DOM/VM加真实相关API/磁盘/冷读；真浏览器/DSH、HTTP认证、真实OCR/外部DB及整套npm生命周期未验，不推断已发布版本受影响率。设置表单取消/重开路径的深巡日期记2026-12-06，限定为上述路径。

- **每日汇总门槛**：[PR #158](https://github.com/qianxi-00/dsh-paper-workbench/pull/158) 于`2026-12-06T10:28:00Z`（北京时间12月6日18:28）合入dev；本轮仅约4.5小时，未满24小时，不另提每日账本PR。最早`2026-12-07T10:28:00Z`（北京时间12月7日18:28）且有未汇总内容时再评估。两份LESSONS原件相同，31个明确Seen字段最高2，无Seen>=3晋升项。

- **账本与守卫收口**：仅向固定滚动分支`agent/loop-memory`的本文件追加本段，按最新远端文件blob SHA乐观比较更新；核对全部旧字节前缀、新段逐字节、提交只触及本路径。A reservation `open-a-2230-b17e5828`已在确认chat失败结束后由Leader释放，B reservation `open-b-2230-b17e5828`已由本Bot仅释放自身并回读不存在；Leader在账本远端核验后释放自己。本轮最终提交、验证和三槽释放以证据根`~/loop/dsh-paper-workbench/open-20261206T143012Z/`的机器回执及Orca父事项为准，他轮guards/claims/checkpoints/merge-lock和工作区不作清理。

### 本轮新增活跃指纹

| 指纹 (`fingerprint`) | 状态 | 关联 | 摘要与边界 | 更新日期 |
| --- | --- | --- | --- | --- |
| `settings-ocr-cancelled-draft-survives-reopen-and-unrelated-save` | OPEN | [#161](https://github.com/qianxi-00/dsh-paper-workbench/issues/161) | 设置OCR清除/替换后Cancel或X未结束页面级草稿；同页重开空框后无关保存会意外清除/替换。完整app合成DOM/VM+真实设置API/隔离磁盘/冷读60PASS/8FAIL，原reader110绿；真浏览器/DSH未验。区别#131失败重试、#8并发和#12 OCR任务取消 | 2026-12-06 |


<!-- loop-open:open-20261206T153013Z -->

## 2026-12-06 23:30 +08 Open · DEFERRED_CAPACITY

- **轮次与容量**：round `open-20261206T153013Z`，Leader chat `777c238e-54fc-44cc-960d-8abdaa414ca7`，Orca「23:30 Open 双路巡检、去重与账本归档」。入场和基线资料准备后的多次复核均为 **5/6**，只剩一个槽位，无法并行启动两路专属 Bot。open-a/open-b 均 **NOT_STARTED**；派发 0、新 Issue 0、新 fingerprint 0，不登记占位指纹、不刷新模块深巡日期。本轮未开展业务巡检，容量延期没有业务发现结论；历史 INCOMPLETE 未重试。
- **固定基线与 CI**：通过带重试的 openssl fetch 固定 `dev@6d7c4dda7eb64ed4cf9ec41ea8489d3d9c902be4`；该精确 SHA 的 [原生 CI 47638586390](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/47638586390) 六项 macOS/Windows/Ubuntu × Node 20/22 均 completed/success，check appId 15368、全部 head SHA 一致。开轮滚动分支 `97a3e10b9dfd02c80ab2f1dcefc50d846dc6956b`。两路没有新执行 chat 或业务测试记录，Leader 未代跑业务或完整测试。
- **全量去重资料与边界**：完整分页归档 **64 张业务 Issue（55 OPEN / 9 CLOSED）**，fixed-in-dev 共 23 张、其中 OPEN 22 张，needs-human 0；**97 张全状态 PR（9 OPEN：#159/#157/#155/#150/#149/#148/#147/#146/#141）**；全部 Issue/PR 评论 48 条，其中业务 Issue 评论 40 条。纳入 #78 七项、#87、重复关闭 #122 以及最新 #160/#161。读取固定 dev 与开轮 agent/loop-memory 两分支 open-ledger.md 和 LESSONS.md 四份原件；账本分别 183715 / 205974 B，LESSONS 均 34165 B 且 SHA-256 相同。没有候选，未调用 dedupe 注册占位，未建单或改动既有 Issue 状态；资料归档不代表动态复现完成。
- **每日汇总与教训**：最近每日账本 [PR #158](https://github.com/qianxi-00/dsh-paper-workbench/pull/158) 于 `2026-12-06T10:28:00Z`（北京时间 12 月 6 日 18:28）合入 dev；本轮仅约 5 小时，未满 24 小时，不另提每日 PR。最早 `2026-12-07T10:28:00Z`（北京时间 12 月 7 日 18:28）且仍有未汇总内容时再评估。两份 LESSONS 的 31 个明确 Seen 字段最高均为 2，无 Seen >= 3 晋升项。
- **账本与守卫收口**：本轮仅向固定滚动分支 `agent/loop-memory` 的本文件追加本段，以远端文件 blob SHA 比较后更新，独立核对全部旧字节前缀、新内容逐字节以及提交只触及本路径。证据根 `~/loop/dsh-paper-workbench/open-20261206T153013Z/`，含容量快照、全分页 GitHub 原件、双分支记忆、精确 CI 核验与同步回执。远端核验后仅释放本轮 Leader session；本轮无执行 Bot/worker 守卫，其他轮的 guards、claims、checkpoints、merge-lock 和工作区保持原有归属。最终提交、验证与槽位释放以机器回执和 Orca 事项为准；后续既有半点 Open 按实时容量重新评估。


<!-- loop-open:open-20261206T163045Z -->

## 2026-12-07 00:30 +08 Open · DEFERRED_CAPACITY

- **轮次与容量**：round `open-20261206T163045Z`，Leader chat `8a6f41a6-ff06-4d28-92e7-626d2e1cfac6`。入场与基线资料准备后复核均为 **5/6**，仅余一个槽位，无法同时启动两路专属 Bot。open-a/open-b 均 **NOT_STARTED**；派发 0、新 Issue 0、新 fingerprint 0。未开展业务巡检，无业务发现结论，不登记占位指纹，不刷新模块深巡日期，不重试历史 INCOMPLETE。
- **固定基线与 CI**：通过带重试的 openssl fetch 固定 `dev@6d7c4dda7eb64ed4cf9ec41ea8489d3d9c902be4`；精确 SHA 的 [CI 47638586390](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/47638586390) 六项 macOS/Windows/Ubuntu × Node 20/22 均 completed/success，check appId 15368、全部 head SHA 一致。Leader 未代跑业务或完整测试。
- **全量去重资料**：完整分页归档 **64 张业务 Issue（55 OPEN / 9 CLOSED）**，fixed-in-dev 23 张（OPEN 22），needs-human 0；**97 张全状态 PR（9 OPEN：#159/#157/#155/#150/#149/#148/#147/#146/#141）**，全部 Issue/PR 评论 48 条（业务 Issue 评论 40 条）。涵盖 #78 七项、#87、重复关闭 #122、最新 #160/#161。读取固定 dev 与开轮 agent/loop-memory 的 open-ledger.md 和 LESSONS.md 四份原件。两份 LESSONS 均 34165 B、SHA-256 一致，31 个明确 Seen 字段最高 2，无 Seen >= 3 晋升项。没有候选，未调用 dedupe 注册占位、未创建或改动业务 Issue；资料归档不代表动态复现完成。
- **每日汇总门槛**：[PR #158](https://github.com/qianxi-00/dsh-paper-workbench/pull/158) 于 `2026-12-06T10:28:00Z`（北京时间12月6日18:28）合入 dev；本轮约6小时，未满24小时，不另提每日账本 PR。最早 `2026-12-07T10:28:00Z`（北京时间12月7日18:28）且有未汇总内容时再评估。
- **账本与守卫收口**：本轮仅向固定滚动分支 `agent/loop-memory` 的本文件追加此段，使用独立临时 Git index，按最新远端父提交创建仅含本路径变更的提交；普通快进 push，遇并发更新则从最新内容重建追加，禁止强推。逐字节核对完整旧前缀和新增段、远端提交 blob 与变更路径，主 checkout index 与工作区保持原样。证据根 `~/loop/dsh-paper-workbench/open-20261206T163045Z/`。核验远端后仅释放本轮 Leader session；未启动执行 Bot，无本轮 worker 守卫。其他轮 guards/claims/checkpoints/merge-lock 和工作区不作清理。最终提交、验证与释放以机器回执及 Orca 父事项为准；既有每小时半点 Open 按实时容量重评。

<!-- loop-open:open-20261206T173238Z -->

## 2026-12-07 01:30 +08 Open · DEFERRED_CAPACITY

- **容量与派发**：round `open-20261206T173238Z`，Leader chat `045b6703-2cd4-4d07-addd-5ca134526ac4`。入场为 **4/6**，资料准备期间另一轮增加会话；预留 open-a 时已为 **6/6**，open-b 被守卫以 `Concurrency cap reached (6/6); deferring open-b to protect upstream 10-session limit` 拒绝。立即释放本轮 A 预留，复核为 **5/6**。A/B 新 chat 均 **NOT_STARTED**，实际派发 0。本轮未开展业务巡检，新增 Issue 0、fingerprint 0；不登记占位指纹，不刷新模块深巡日期，不重试历史 INCOMPLETE。其他轮次的槽位不作回收。
- **固定基线与最新 CI**：通过 openssl fetch 锁定 `dev@6d7c4dda7eb64ed4cf9ec41ea8489d3d9c902be4`。初取精确 SHA 六项 check-runs 均 success；随后点读 [CI 47638586390](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/47638586390/attempts/3) 确认已进入 **attempt 3 / in_progress**，该次六矩阵均在执行。因此第 2 次运行的全绿仅为历史证据，不能称最新 CI 全绿；本轮不等待或另行触发 CI，也不承担原负责人正在推进的 CI 接续。Leader 未运行产品测试。
- **去重资料**：完整分页归档 **64 张业务 Issue（55 OPEN / 9 CLOSED；fixed-in-dev 23，needs-human 0）**、**97 张全状态 PR（9 OPEN）**，以及 31 个有评论的 Issue/PR 的全部 48 条评论。纳入 #78、#87、重复关闭 #122 及最新 #160/#161；读取固定 dev 与开轮滚动分支 `ddf89687c48b101b40ab25b3e2567a97d0c87800` 的 open-ledger.md 和 LESSONS.md。四份原件均作 UTF-8 完整性检查；双账本分别 183715 / 211619 字节，双 LESSONS 均 34165 字节。没有候选，未创建或修改业务 Issue，资料归档不代表动态复现。
- **每日汇总与教训**：最近账本 [PR #158](https://github.com/qianxi-00/dsh-paper-workbench/pull/158) 于 `2026-12-06T10:28:00Z` 合入 dev，本轮约 7 小时，未满 24 小时，不另提汇总 PR；最早 `2026-12-07T10:28:00Z`（北京时间 12 月 7 日 18:28）且有未汇总内容时重评。两份 LESSONS 的 31 个明确 Seen 字段最高均为 2，无晋升项。
- **账本与收口**：仅向 `agent/loop-memory` 本文件追加本段；以远端最新父提交和独立临时 Git index 构建单文件提交，普通快进 push，冲突时从最新父提交重建，禁止强推。核验旧字节完整前缀、远端新增内容和单文件提交范围，保持主 checkout 工作区及 index 原样。证据根 `~/loop/dsh-paper-workbench/open-20261206T173238Z/`，跟踪于 Orca「12月7日01:30 Open 双路巡检、去重与账本归档」。核验后释放 Leader 及本轮全部预留槽位；无执行 Bot 或 worker 遗留。最终提交与释放以机器回执为准。


<!-- loop-open:open-20261206T183000Z -->

## 2026-12-07 02:30 +08 Open · NO_NEW

- **轮次、基线与委派**：round `open-20261206T183000Z`，Leader chat `1a66c019-b40f-40d5-ae65-5188af0e3eaa`，Orca「02:30 Open 巡检去重与滚动账本归档」。openssl fetch 固定 `dev@6d7c4dda7eb64ed4cf9ec41ea8489d3d9c902be4`，开轮滚动分支 `92af2a2fef7a81ef04590a7d1d316f0910d8876e`。入场4/6，两路预留依次5/6、6/6，批准后并行新开 open-a `8b8552c1-3976-45a8-baa9-d02e5c773fa6` 与 open-b `a4c89e9e-1acd-4d11-b2bb-8af11ef1b0e1`；预检及正式回合 turn_context 均为 codex / `xingchiapi/gpt-6.1-sol` / `xhigh`。无嵌套 subagent、裸 worker 或额外执行会话。两路均 **NO_NEW**，新增 Issue 0、fingerprint 0；没有候选，不调用 dedupe 写占位，不把历史 INCOMPLETE 重试或改写为通过。
- **A 路：引用定位边界**：经真实 `paper.context.set/get`、会话存储及完整原客户端解析器验证首末页、当前块、Unicode章节、旧版本/缺失块/错页块/缺失章节降级、13组普通类型/数值拒绝时原文件字节不变与合法请求恢复、另一会话保护、URL往返和冷读。主进程 **58 PASS / 0 FAIL / 0 SKIP / 0 fixtureErrors**，独立新进程 **5 PASS / 0 FAIL / 0 SKIP**，均 exit0；计数单位为检查组，不累加重复轮次。229个导出文件全部匹配固定Git blob。已知基础引用NO_NEW仅补证，不包装为新增；没有继续历史中断的元信息持久化方向。stat-only合成来源文件不代表真实PDF解析；未验宿主导航、浏览器视口、网络、SQL、进程崩溃或跨进程并发。详见证据根 `a/REPORT.md` 及实际进程输出。
- **B 路：文库可见集合与有效选择**：运行完整原app.js、原DOM/VM事件回调、真实隔离文库API/store，验证addedAt默认顺序、文本搜索/分组折叠隐藏有效已选论文时综述目标仍正确、分类移动后筛选/选择/元信息一致、不足两篇拒绝、分类RPC拒绝保留草稿和原数据后重试、101字符拒绝、移至未分类和新进程冷读。最终主进程 **60 PASS / 0 FAIL / 0 fixtureErrors**，冷读 **6 PASS / 0 FAIL / 0 fixtureErrors**，均 exit0。早期主进程2PASS/4FAIL/1fixtureError为未等文件RPC完成；其后58PASS/2FAIL为DOM替身缺checkbox属性反射，均已记录为夹具问题，无产品代码变更，早期脚本版本未单独留档、不累加覆盖。229个源码文件匹配固定Git blob。区别#144移出已选项、#137订阅筛选，不执行这些路径；综述只核对桥接请求，不执行模型/宿主Agent。未验真实浏览器焦点/冒泡、DSH、HTTP认证、真实PDF/文库、OCR/Vault/外部DB、其他OS或完整npm生命周期。详见 `b/REPORT.md`。
- **全量去重与证据界限**：完整归档并由两路索引 **64张全状态业务Issue（55 OPEN / 9 CLOSED；fixed-in-dev 23，needs-human 0）**、**97张全状态PR（9 OPEN）**、全部 **48条Issue/PR评论**；纳入#78七子项、#87、重复关闭#122、最新#160/#161及所有在途修复。读取dev和滚动分支两份ledger、两份LESSONS。没有新候选或需补充的重复缺陷证据，不创建或评论业务Issue/PR。Windows / Node v24.20.0下仅执行合成临时目录定向验证，隔离环境在导入前设置、经项目env白名单，不操作真实DSH profile/文库或外部能力；Leader不代跑业务或全套测试。两路NO_NEW只适用于本段明确的检查范围，不表示整个模块或既有Issue已验收。
- **CI、每日汇总与教训**：入场采集精确SHA的[CI47638586390 attempt4](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/47638586390/attempts/4)六矩阵completed/success，收口前复读仍为attempt4 completed/success，仅作采样时基线证据；后续attempt状态以GitHub实时记录为准，本轮不触发CI。最终GitHub复读仍为64张Issue/55开放、97张PR/9开放，fixed-in-dev 23、needs-human 0。最近每日账本[PR#158](https://github.com/qianxi-00/dsh-paper-workbench/pull/158)于`2026-12-06T10:28:00Z`合入，距本轮约8小时，未满24小时，不另提汇总PR；最早`2026-12-07T10:28:00Z`（北京时间12月7日18:28）且有新增内容时重评。双LESSONS的31个明确Seen字段最高2，无Seen>=3晋升项。
- **账本与守卫收口**：仅向固定滚动分支`agent/loop-memory`本文件追加此段，保留旧文件全部原字节；使用远端当前文件blob SHA乐观比较更新，禁止强推或修改核心分支，回读核对全文字节、唯一轮次标记和提交单一路径。证据根`~/loop/dsh-paper-workbench/open-20261206T183000Z/`，含两路报告/脚本/原始输出、源码及参数证据、全量去重快照、同步与守卫机器回执。两路仅释放自己的预留并回读不存在；Leader在最终远端核验后释放自身，复核本轮三项session全部不存在。其他轮guards/claims/checkpoints/merge-lock和worktree保持原有归属；最终提交与终态以同步回执和Orca事项为准。


<!-- loop-open:open-20261206T193000Z -->

## 2026-12-07 03:30 +08 Open · DEFERRED_CAPACITY

- **轮次与容量**：round `open-20261206T193000Z`，Leader chat `c49f274c-4d61-4727-a8eb-b3d40929ebb9`，Orca「03:30 Open 双路巡检、去重与滚动账本归档」。Leader 入场 **4/6**；资料准备期间另一轮 `close-20261206T160000Z-issue8-ci-tick` 新增自身执行槽。预留 open-a 后为 **6/6**，open-b 被守卫以 `Concurrency cap reached (6/6); deferring open-b to protect upstream 10-session limit` 拒绝，立即撤回 A 预留并复核为 **5/6**。两路新 chat 均 **NOT_STARTED**，实际派发 0、新 Issue 0、新 fingerprint 0。本轮未开展业务巡检，没有业务发现结论，不登记占位指纹，不刷新模块深巡日期，不重试历史 INCOMPLETE。
- **固定基线与 CI**：openssl fetch 固定 `dev@6d7c4dda7eb64ed4cf9ec41ea8489d3d9c902be4`；开轮滚动分支为 `265648eabf4f283f1ffc621453cd4ee5c90d9d9c`。精确 SHA 的 [CI 47638586390 attempt 6](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/47638586390/attempts/6) 采样时 **in_progress**：macOS/Ubuntu × Node 20/22 四项 success，两项 Windows 仍 in_progress。历史 attempt 全绿不作为最新全绿；本轮不触发或等待 CI，原 CI 接续归属不变。Leader 未代跑业务或完整测试。
- **全量去重资料**：完整分页归档 **64 张业务 Issue（55 OPEN / 9 CLOSED；fixed-in-dev 23，needs-human 0）**、**97 张全状态 PR（9 OPEN：#159/#157/#155/#150/#149/#148/#147/#146/#141）**，以及全部 **48 条 Issue/PR 评论（业务 Issue 评论 40）**。纳入 #78 七项、#87、重复关闭 #122 和最新 #160/#161；读取固定 dev 与开轮滚动分支的两份 open-ledger.md 和两份 LESSONS.md。双账本分别 183715 / 219542 字节，双 LESSONS 均 34165 字节且 SHA-256 相同；均以 Git 对象原字节导出并通过 UTF-8 完整性检查。没有候选，未调用 dedupe 注册占位或创建、修改业务 Issue；资料归档不代表动态复现。
- **每日汇总与教训**：GitHub 实时核 [PR #158](https://github.com/qianxi-00/dsh-paper-workbench/pull/158) 已于 `2026-12-06T10:28:00Z` 合入 dev，距本轮约 9 小时，未满 24 小时，不另提每日账本 PR；最早 `2026-12-07T10:28:00Z`（北京时间 12 月 7 日 18:28）且仍有未汇总内容时重评。双 LESSONS 的 31 个明确 Seen 字段最高均为 2，无 Seen >= 3 晋升项。
- **账本与守卫收口**：仅向固定滚动分支 `agent/loop-memory` 本文件追加此段，按最新远端文件 blob SHA 乐观比较更新；保留全部旧字节，回读核对全文字节、唯一轮次标记及提交单一路径。证据根 `~/loop/dsh-paper-workbench/open-20261206T193000Z/`，跟踪于上述 Orca 事项。A 预留已撤回，B 从未取得槽位；Leader 在远端核验后释放本轮自身槽，复核本轮三项 session 全部不存在。其他轮 guards、claims、checkpoints、merge-lock 和工作区保留原有归属。最终提交、验证及释放以机器回执和事项终态为准；后续半点 Open 按实时容量重新评估。


<!-- loop-open:open-20261206T203015Z -->

## 2026-12-07 04:30 +08 Open · DEFERRED_CAPACITY

- **轮次与容量裁决**：round `open-20261206T203015Z`，Leader chat `12a3535f-b30d-4379-a77b-a1c7d9f1a2f2`，Orca「04:30 Open 固定基线双路巡检与账本归档」。Leader 入场守卫通过为 4/6；资料准备期间其他轮次登记新会话，open-a 预留后达到 6/6，open-b 被守卫以 `Concurrency cap reached (6/6); deferring open-b to protect upstream 10-session limit` 拒绝。A 预留已撤回，读回 5/6；两路专属新 chat 均 NOT_STARTED，派发 0、新 Issue 0、新 fingerprint 0。本轮没有业务巡检结论，不登记占位指纹，不刷新模块深巡日期，不重试历史 INCOMPLETE。
- **固定基线与精确 CI 快照**：带重试的 openssl fetch 后固定 `dev@6d7c4dda7eb64ed4cf9ec41ea8489d3d9c902be4`；主 checkout 干净且 HEAD 为 `e7680bfa7b774e6ac17b2f4d3ba938b6deaffa79`，固定基线取远端 Git 对象。开轮滚动分支为 `97847f194d1ac7d1c6d69f1768ed1a871d75f9b6`。于 `2026-12-06T20:33:17Z` 核验 [CI 47638586390 第 8 次运行](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/47638586390/attempts/8) 仍 in_progress；随后该精确 SHA 的六 job 快照为 macOS/Ubuntu × Node20/22 四项 success，Windows × Node20/22 两项 in_progress，不能称当前六项全绿。两路未执行，未产生新业务测试或执行 Bot 模型取证。
- **全量去重资料与记忆**：完整逐页归档 64 张业务 Issue（55 OPEN / 9 CLOSED，OPEN/fixed-in-dev 22 张、needs-human 0）、97 张全状态 PR（9 OPEN：#159/#157/#155/#150/#149/#148/#147/#146/#141），48 条 Issue/PR 评论，其中业务 Issue 评论 40 条；包含 #78 七项、#87、重复关闭 #122 以及最新 #160/#161。固定 dev 与开轮滚动分支 open-ledger.md 分别 183715 / 222688 B；两份 LESSONS.md 均 34165 B，SHA-256 相同。已保存完整原件与去重索引；本轮没有候选，不调用 dedupe 或创建 Issue。资料归档不代表完成业务动态复现。
- **每日汇总与教训晋升**：实时核对最近每日账本 [PR #158](https://github.com/qianxi-00/dsh-paper-workbench/pull/158) 于 `2026-12-06T10:28:00Z` 合入 dev；本轮约 10 小时，未满 24 小时，不另提每日账本 PR。最早 `2026-12-07T10:28:00Z`（北京时间 12 月 7 日 18:28）且有未汇总内容时再评估。两份 LESSONS 的 31 个明确 Seen 字段最高均为 2，无 Seen >= 3 晋升项。
- **账本与守卫收口**：仅向固定滚动分支 `agent/loop-memory` 本文件追加本段，按远端文件 blob SHA 乐观比较更新，核对全部旧字节前缀、追加内容逐字节一致及提交只触及本路径。证据根 `~/loop/dsh-paper-workbench/open-20261206T203015Z/`；最终提交、远端核验和释放回执以该目录机器记录及本轮 Orca 事项为准。A 预留 `open-a-0430-12a3535f` 已释放，B 预留未取得；远端核验后释放本 Leader session。他轮 guards、claims、checkpoints、merge-lock 与工作区不作释放或清理；下轮既有半点 Open 按实时容量重新评估。


## 2026-12-07 05:30 +08 Open：两路限定一致性检查无新增

<!-- round: open-20261206T213000Z -->

- **固定基线与运行参数**：dev `6d7c4dda7eb64ed4cf9ec41ea8489d3d9c902be4`；开轮滚动分支 `9e656530c52243f3ae178ebbf5caa94707f6eb6a`。Leader chat `e2cc00e5-9793-4168-96d4-2f4a671937ac`，事项311；A新chat `feb19005-61c8-48fa-a7df-e739c8d4bc1e`（事项312），B新chat `cc76acfa-b3c7-4b25-b15e-6af379e04779`（事项313）。三者实际turn_context均为codex / xingchiapi/gpt-6.1-sol / xhigh，A/B预检和正式回合均已取证。无嵌套代理或裸worker。Leader入场4/6，两路预留至6/6；派发后等待期间释放Leader自身guard，正式回邮后重新核验并取得5/6。
- **A：普通持久翻译范围与恢复**：仅核验非相邻多章节s1/s3，范围外s2含已缓存与未译段落；真实SQLite/JSON，正常完成、部分完成后显式暂停或假模型失败，在正常终止后的独立Node进程按job ID/paper ID继续。任务ID、章节范围、模型及并发保持，只补缺译、不覆盖s1旧结果或s2，正常冷读不启动模型，缺失任务及不支持的持久范围按预期拒绝。12个业务进程均exit0，200 PASS / 0 FAIL / 0 SKIP / 0 fixtureErrors，其中24项是零网络/业务子进程尝试计数；这是实际断言数，不是200个独立场景。首轮6个进程在产品导入前因仓外夹具同步回调误写await报SyntaxError、exit1、0业务断言；原件保留，仅修夹具后用全新隔离目录验证。结果NO_NEW_FINDING、fingerprint=null。不把正常终态冷读称作运行中崩溃恢复；#114重译与#137中文版父子ownership均排除。
- **B：阅读器两列列宽关闭重开**：目录/文献库列宽的键盘上下限、拖动、取消/失捕获/失焦、收起、双击默认、400ms保存前关闭、同存储与空缓存重挂载，真实共享UI队列及ui.json落盘保持一致；缺失/非对象state预期拒绝且文件字节不变，独立Node冷读得到预期列宽。41 PASS / 0 FAIL / 0 SKIP / 0 fixtureErrors，exit0；计数单位为检查组，组内断言/重挂载/重跑不累加。首轮4 PASS / 37 FAIL / exit1，其中10个非断言夹具错误，根因是八次setImmediate不足以等待真实磁盘boot；仅补显式就绪屏障，原脚本及失败输出保留。NO_NEW_FINDING、fingerprint=null；#126偏好、#142小数页码、#109书签和#156首次extra重放均去重跳过。空缓存Map重挂载不等于真实宿主端口切换；本轮未验PDF缩放持久化。
- **Leader独立复核与验证边界**：按固定Git树重新计算A 229/229、B 71/71源码blob及长度，核对原始PASS行、机器统计、12个退出码、四份记忆原件哈希、实际正式turn_context和两路guard回执；未代跑业务测试。证据 `~/loop/dsh-paper-workbench/open-20261206T213000Z/leader-verification.json`，两路REPORT.md、机器结果、首次失败、夹具和原始日志分别在a/、b/。未验真实浏览器/DSH、真实pointer capture/关闭时序、RPC动态集成、真实模型/OCR/外部数据库、用户文库/profile、磁盘故障、运行中崩溃、跨进程竞争、其他平台或完整npm生命周期。仅上述小路径无新增，不代表模块或项目无缺陷；未续跑历史INCOMPLETE。
- **全量去重与CI事实**：最终在线归档64张业务Issue（55 OPEN / 9 CLOSED；全部标签fixed-in-dev 23，其中OPEN 22；needs-human 0）、97张全状态PR（9 OPEN：#159/#157/#155/#150/#149/#148/#147/#146/#141），并读取48条完整Issue/PR评论和dev/agent-loop-memory四份记忆原件。包含#78全部七项、#87、重复关闭#122、全部关闭/fixed-in-dev和在途修复；无新候选、不调用dedupe登记空指纹、不新建Issue/PR或重复补证据。固定dev的[CI 47638586390 attempt10](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/47638586390/attempts/10)收口查询为completed/success，六矩阵均completed/success；这是GitHub CI事实，不替代上述未验能力或Close队列独立验收。
- **每日汇总与教训晋升**：最新每日账本[PR #158](https://github.com/qianxi-00/dsh-paper-workbench/pull/158)于`2026-12-06T10:28:00Z`合入，本轮距此约11小时，未满24小时，不提每日PR。最早北京时间12月7日18:28且有新增内容时再评估。两份LESSONS各31个明确Seen字段最高2，无Seen >= 3晋升项；不为本轮单独重复计数。
- **账本与守卫收口**：仅向固定滚动分支agent/loop-memory的本文件追加本段，按远端文件blob SHA乐观比较更新，保留全部旧字节，核验提交只触及本路径且无删除。A/B各自guard均released=true并读回不存在；远端账本核验后释放本Leader，最终提交与释放回执以本轮证据目录及事项311为准。不释放或清理其他轮次guards/claims/checkpoints/merge-lock或工作区。


<!-- loop-open:open-20261206T223017Z -->

## 2026-12-07 06:30 +08 Open · DEFERRED_CAPACITY

- **容量与派发**：round `open-20261206T223017Z`，Leader chat `d27f66e9-0588-48ba-990a-41372040f5c9`，Orca「完成 12 月 7 日 06:30 Open 巡检与防重账本归档」。Leader 入场 **5/6**；open-a 预留后为 **6/6**，open-b 被守卫以 `Concurrency cap reached (6/6); deferring open-b to protect upstream 10-session limit` 拒绝。立即撤回 A 预留；B 未获得槽位，释放核验为不存在。两路新 chat 均 **NOT_STARTED**，派发 0、新 Issue 0、新 fingerprint 0。本轮没有业务巡检结论，不登记占位指纹、不刷新深巡日期、不重试历史 INCOMPLETE。
- **固定基线与 CI**：经 openssl fetch 固定 `dev@6d7c4dda7eb64ed4cf9ec41ea8489d3d9c902be4`，开轮滚动分支 `1045443529fc64232db79f09e1cb36524da8e1a9`。采样 `2026-12-06T22:33:59.666Z`：[CI 47638586390](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/47638586390) attempt 10，状态 completed/success；6/6 项成功。状态仅代表采样时刻，本轮不触发或接管 CI。Leader 未代跑产品或完整测试。
- **全量去重资料与边界**：完整分页归档 **64 张业务 Issue（55 OPEN / 9 CLOSED；fixed-in-dev 23，needs-human 0）**、**97 张全状态 PR（9 OPEN：#159/#157/#155/#150/#149/#148/#147/#146/#141）**，全部 49 条 Issue/PR 评论（业务 Issue 评论 41 条）。纳入 #78、#87、重复关闭 #122 及 #160/#161；读取 dev 与滚动分支的两份 open-ledger.md、两份 LESSONS.md 并严格核验 UTF-8。资料归档不表示动态复现；无候选，不调用 dedupe 占位或创建/修改业务 Issue。
- **每日汇总与教训**：最近每日账本 [PR #158](https://github.com/qianxi-00/dsh-paper-workbench/pull/158) 于 `2026-12-06T10:28:00Z` 合入，距采样约 12.1 小时，未满 24 小时，无开放账本 PR，不另提汇总 PR。最早 `2026-12-07T10:28:00Z`（北京时间 12 月 7 日 18:28）且有未汇总内容时重评。双 LESSONS 均 34165 字节、SHA-256 一致，明确 Seen 字段最高 2，无 Seen >= 3 晋升项。
- **账本与守卫收口**：仅向固定滚动分支 `agent/loop-memory` 的本文件追加本段，通过远端当前文件 blob SHA 乐观比较更新，回读核对旧字节完整前缀、唯一轮次标记、全文新增内容与提交单一路径。证据根 `~/loop/dsh-paper-workbench/open-20261206T223017Z/`。远端核验后释放本轮 Leader 与全部预留槽位；无执行 Bot/worker，其他轮 guards、claims、checkpoints、merge-lock 与 worktree 保留原归属。最终提交与释放以同步回执和 Orca 事项为准；既有每小时半点 Open 按实时容量重评。


<!-- loop-open:open-20261206T2330Z -->

## 2026-12-07 07:30 +08 Open · DEFERRED_CAPACITY

- **容量与派发**：round `open-20261206T2330Z`，Leader chat `b040c8e2-1477-44cf-9bee-615572a08feb`，Orca「12月7日07:30 Open 巡检与去重账本归档」。Leader 入场与派发前复核均为 **5/6**，仅余 1 槽，不足同时启动两路。open-a/open-b 均 **NOT_STARTED**，未预留执行槽；派发 0、新 Issue 0、新 fingerprint 0。本轮没有业务巡检结论，不登记占位指纹、不刷新深巡日期、不重试历史 INCOMPLETE。
- **固定基线与 CI**：经 openssl fetch 固定 `dev@6d7c4dda7eb64ed4cf9ec41ea8489d3d9c902be4`，开轮滚动分支 `a2d5cddaf40c472b5d7bac4541f79953479a54db`。采样 `2026-12-06T23:33:47.288Z`：[CI 47638586390](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/47638586390) attempt 10，状态 completed/success；6/6 项成功。状态仅代表采样时刻；本轮未触发 CI，Leader 未代跑产品或完整测试。
- **全量去重资料与边界**：完整分页归档 **64 张业务 Issue（55 OPEN / 9 CLOSED；fixed-in-dev 23，needs-human 0）**、**97 张全状态 PR（9 OPEN：#159/#157/#155/#150/#149/#148/#147/#146/#141）**、全部 51 条 Issue/PR 评论。纳入 #78、#87、重复关闭 #122 及 #160/#161；读取 dev 与滚动分支的两份 open-ledger.md、两份 LESSONS.md，严格核验 UTF-8 并归档 SHA-256。资料归档不表示动态复现；无候选，不调用 dedupe 占位或创建/修改业务 Issue。
- **每日汇总与教训**：最近每日账本 [PR #158](https://github.com/qianxi-00/dsh-paper-workbench/pull/158) 于 `2026-12-06T10:28:00Z` 合入，距采样约 13.1 小时，未满 24 小时，无开放账本 PR，不另提汇总 PR。最早 `2026-12-07T10:28:00.000Z`（北京时间 12 月 7 日 18:28）且有未汇总内容时重评。双 LESSONS 最高明确 Seen 为 2，无 Seen >= 3 晋升项。
- **账本与守卫收口**：仅向固定滚动分支 `agent/loop-memory` 的本文件追加本段，以当前文件 blob SHA 乐观比较更新；回读核对旧字节完整前缀、唯一轮次标记、全文新增内容及提交单一路径。证据根 `~/loop/dsh-paper-workbench/open-20261206T2330Z/`。远端核验后释放本轮 Leader 守卫；无执行 Bot/worker 槽位，其他轮 guards、claims、checkpoints、merge-lock 与 worktree 保留原归属。最终提交与释放以同步回执和 Orca 事项为准；既有每小时半点 Open 按实时容量重评。


<!-- loop-open:open-20261207T003017Z -->

## 2026-12-07 08:30 +08 Open · DEFERRED_CAPACITY

- **容量与派发**：round `open-20261207T003017Z`，Leader chat `1b3861ad-0592-42d9-85b9-9c3e866cfbd3`，Orca「12月7日08:30 Open 巡检与去重账本」。Leader 入场与派发前复核均为 **5/6**，仅余 1 槽，不足同时启动两路。open-a/open-b 均 **NOT_STARTED**，未预留执行槽；派发 0、新 Issue 0、新 fingerprint 0。本轮没有业务巡检结论，不登记占位指纹、不刷新深巡日期、不重试历史 INCOMPLETE。
- **固定基线与 CI**：经 openssl fetch 固定 `dev@6d7c4dda7eb64ed4cf9ec41ea8489d3d9c902be4`，开轮滚动分支 `65e8bb05b628e7e5fae32808bbecff957682c985`。采样 `2026-12-07T00:32:49.076Z`：[CI 47638586390](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/47638586390) attempt 10，状态 completed/success；6/6 项成功。状态仅代表采样时刻；本轮未触发 CI，Leader 未代跑产品或完整测试。
- **全量去重资料与边界**：完整分页归档 **64 张业务 Issue（55 OPEN / 9 CLOSED；fixed-in-dev 23，needs-human 0）**、**97 张全状态 PR（9 OPEN：#159/#157/#155/#150/#149/#148/#147/#146/#141）**、全部 51 条 Issue/PR 评论。纳入 #78、#87、重复关闭 #122 及 #160/#161；读取 dev 与滚动分支的两份 open-ledger.md、两份 LESSONS.md，严格核验 UTF-8 并归档 SHA-256。资料归档不表示动态复现；无候选，不调用 dedupe 占位或创建/修改业务 Issue。
- **每日汇总与教训**：最近每日账本 [PR #158](https://github.com/qianxi-00/dsh-paper-workbench/pull/158) 于 `2026-12-06T10:28:00Z` 合入，距采样约 14.1 小时，未满 24 小时，无开放账本 PR，不另提汇总 PR。最早 `2026-12-07T10:28:00.000Z`（北京时间 12 月 7 日 18:28）且有未汇总内容时重评。双 LESSONS 最高明确 Seen 为 2，无 Seen >= 3 晋升项。
- **账本与守卫收口**：仅向固定滚动分支 `agent/loop-memory` 的本文件追加本段，以当前文件 blob SHA 乐观比较更新；回读核对旧字节完整前缀、唯一轮次标记、全文新增内容及提交单一路径。证据根 `~/loop/dsh-paper-workbench/open-20261207T003017Z/`。远端核验后释放本轮 Leader 守卫；无执行 Bot/worker 槽位，其他轮 guards、claims、checkpoints、merge-lock 与 worktree 保留原归属。最终提交与释放以同步回执和 Orca 事项为准；既有每小时半点 Open 按实时容量重评。


<!-- loop-open:open-20261207T023019Z -->

## 2026-12-07 10:30 +08 Open · DEFERRED_CAPACITY

- **容量与派发**：round `open-20261207T023019Z`，Leader chat `6038c5ea-3b5a-4d65-9008-6f0e704a0561`，Orca「完成 12月7日 10:30 Open 巡检与滚动账本归档」。Leader 入场与派发前复核均为 **5/6**，仅余 1 槽，不足同时启动两路。open-a/open-b 均 **NOT_STARTED**，未预留执行槽；派发 0、新 Issue 0、新 fingerprint 0。本轮没有业务巡检结论，不登记占位指纹、不刷新深巡日期、不重试历史 INCOMPLETE。
- **固定基线与 CI**：经 openssl fetch 固定 `6d7c4dda7eb64ed4cf9ec41ea8489d3d9c902be4`，开轮滚动分支 `c36fc1a64077579223a0aed15a7040b1892e02e2`。采样 `2026-12-07T02:34:25.393Z`：[CI 47638586390 attempt 10](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/47638586390/attempts/10) 为 completed/success，六矩阵均 completed/success。状态只代表采样时刻；本轮未触发 CI，Leader 未代跑产品或完整测试。
- **全量去重资料与边界**：完整逐页归档 **64 张业务 Issue（55 OPEN / 9 CLOSED；fixed-in-dev 23，needs-human 0）**、**99 张全状态 PR（11 OPEN）**和 **51 条 Issue/PR 评论**。纳入 #78、#87、重复关闭 #122 及最新 #160/#161、PR #162/#163；读取 dev 与滚动分支两份 open-ledger.md、两份 LESSONS.md，严格 UTF-8 解码并归档 SHA-256。无候选，不调用 dedupe 占位或创建、修改业务 Issue；资料归档不代表动态复现。
- **每日汇总与教训**：最近每日账本 [PR #158](https://github.com/qianxi-00/dsh-paper-workbench/pull/158) 于 `2026-12-06T10:28:00Z` 合入，距本轮约 16.1 小时，未满 24 小时且无开放账本 PR，不另提每日汇总 PR。最早 `2026-12-07T10:28:00Z`（北京时间 12 月 7 日 18:28）且有未汇总内容时重评。双 LESSONS 各 31 个明确 Seen 字段，最高 2，无 Seen >= 3 晋升项。
- **账本与守卫收口**：只向固定滚动分支 `agent/loop-memory` 本文件追加本段，以最新文件 blob SHA 乐观比较更新，回读核对旧字节完整前缀、唯一轮次标记、全文新增内容及提交单一路径。证据根 `~/loop/dsh-paper-workbench/open-20261207T023019Z/`，Orca 事项335。远端核验后释放本轮 Leader 守卫；本轮无执行 Bot/worker 槽位。其他轮 guards、claims、checkpoints、merge-lock 与 worktree 保留原归属。最终提交及释放以机器回执和事项终态为准；既有每小时半点 Open 按实时容量重评。


<!-- loop-open:open-20261207T033038Z -->

## 2026-12-07 11:30 +08 Open · DEFERRED_CAPACITY

- **容量与派发**：round `open-20261207T033038Z`，Leader chat `44871bd5-45ba-454e-a9f7-75fbd4bc6e69`，Orca「完成12月7日11:30 Open容量核验与滚动账本归档」。入场守卫 **5/6**、派发前复核 **6/6**，不足同时启动两路；open-a/open-b 均 **NOT_STARTED**。执行派发 0、新 Issue 0、新 fingerprint 0，无业务巡检结论，不登记占位指纹或刷新深巡日期。
- **固定基线与 CI**：经 openssl fetch 固定 `ad883f12b2ac44e1d8401614994010c016ecb85b`；开轮滚动分支 `334d8a162c7278d0c1e729d425950475b9bd44fb`。原生 [CI 47739837349 attempt 1](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/47739837349/attempts/1) 及其三系统 × Node20/22 六矩阵全部 completed/success。仅记录查询时状态，本轮未触发或代跑业务测试。
- **全量去重与最新状态**：完整分页归档 **64 张业务 Issue（33 OPEN / 31 CLOSED）**、**100 张全状态 PR（11 OPEN）**；归档 #78/#87 的 4 条评论；读取 dev 与滚动分支的 open-ledger.md 和 LESSONS.md 共四份。已关闭且保留 fixed-in-dev 共 **23** 张：#135、#131、#128、#124、#117、#115、#114、#109、#107、#105、#103、#98、#87、#64、#60、#54、#53、#52、#39、#34、#31、#26、#21，均纳入防重；needs-human 为 0。#78 继续作为组合发现的去重依据；#87 当前为 CLOSED/fixed-in-dev，不沿用历史账本中 OPEN 的状态。新 PR #164 为规则文档，已有在途业务 PR 保留原归属。资料核对不代表动态复现；本轮无候选，不调用 dedupe 占位或新建业务 Issue。
- **每日汇总与教训**：最近每日账本 [PR #158](https://github.com/qianxi-00/dsh-paper-workbench/pull/158) 于 `2026-12-06T10:28:00Z` 合入，距采样约 17.1 小时，未满 24 小时且无开放滚动账本 PR，不另提汇总 PR。最早 `2026-12-07T10:28:00Z`（北京时间 12 月 7 日 18:28）且有未汇总内容时重评。双 LESSONS 各 31 个明确 Seen 字段，最高 2，无 Seen >= 3 晋升项。
- **同步与收口**：仅向固定滚动分支 `agent/loop-memory` 的本文件追加本段，用最新文件 blob SHA 乐观比较更新，回读核对旧字节完整前缀、唯一标记、全文和单文件变更。主 checkout 不切换、不写入；证据归档 `~/loop/dsh-paper-workbench/open-20261207T033038Z/`，Orca 事项337。核验后保存本轮 checkpoint 并仅释放本轮 Leader guard；本轮没有执行 Bot/worker 槽位。既有每小时半点 Open 按实时容量重评。


<!-- loop-open:open-20261207T043037Z -->

## 2026-12-07 12:30 +08 Open · DEFERRED_CAPACITY

- **容量与派发**：round `open-20261207T043037Z`，Leader chat `9128cb02-1594-4852-8f1f-e4321b234585`。入场与派发前守卫均 **5/6**，仅余 1 槽，无法同时容纳两个专属巡检会话；open-a / open-b 均 **NOT_STARTED**。执行派发 0、新 Issue 0、新 fingerprint 0，无业务巡检结论；不刷新模块深巡日期，不登记占位指纹。
- **固定基线**：openssl fetch 后固定 `origin/dev=ad883f12b2ac44e1d8401614994010c016ecb85b`；开轮滚动分支 `c15ca3d2df21b9f0586f4f8ef2e6afc498ce68df`。本轮没有触发或代跑业务测试，也没有动态复现证据。
- **全量去重资料**：GitHub 业务 Issue 共 **64 张（33 OPEN / 31 CLOSED）**，开放 PR **13**；近期关闭范围覆盖全部 31 张关闭 Issue，其中 **23 张 CLOSED/fixed-in-dev**，含 #87，均纳入防重。needs-human 为 **0**；#78 与 #87 的正文及全部评论另行归档。读取固定 dev 与滚动分支两份 open-ledger.md、两份 LESSONS.md，严格 UTF-8 解码并保留原始字节与 SHA-256。资料归档不等于完成业务巡检；没有候选，不调用 dedupe 或创建业务 Issue。
- **每日汇总与教训**：最近每日账本 [PR #158](https://github.com/qianxi-00/dsh-paper-workbench/pull/158) 于 `2026-12-06T10:28:00Z` 合入，距本轮采样约 **18.1 小时**，未满 24 小时，无开放账本 PR，不另提每日汇总。最早 `2026-12-07T10:28:00Z`（北京时间 18:28）且有未汇总内容时，由既有定时轮次重评。两份 LESSONS 的明确 Seen 字段各 **31**，最高 **2**，无 Seen >= 3 晋升项。
- **账本与收口**：仅向固定 `agent/loop-memory` 的本文件追加本段，以文件 blob SHA 乐观比较更新，回读验证旧字节完整前缀、唯一 marker、全文 SHA-256 和单文件零删除。主 checkout 不切换、不写入。证据归档 `~/loop/dsh-paper-workbench/open-20261207T043037Z/`，Orca「2026-12-07 12:30 Open 巡检与账本归档」。核验后保存本轮 checkpoint 并仅释放本轮 Leader guard；本轮无执行 Bot/worker 槽位。其他轮 guards、claims、checkpoints、merge-lock、worktree 保留原归属；既有半点 Open 按实时容量重新固定基线并重评。


<!-- loop-open:open-20261207T053038Z -->

## 2026-12-07 13:30 +08 Open · 1 NEW / 1 NO_NEW_FINDING

- **调度与基线**：round `open-20261207T053038Z`，Leader chat `aa43f278-1b3d-4182-a6c2-ece07dc9bb2c`，Orca「完成12月7日13:30 Open双路巡检与防重账本归档」。openssl fetch 后唯一业务基线 `ad883f12b2ac44e1d8401614994010c016ecb85b`；[CI 47744810742](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/47744810742) 与六个 jobs 查询均 completed/success。本轮不触发 CI，Leader 未运行产品或完整测试。
- **并发与参数**：入场 4/6，A/B 预留后依次 5/6、6/6；分别在专属 Bot 的新 chat 显式固定 codex / xingchiapi/gpt-6.1-sol / xhigh，预检及正式任务两个 turn_context 均核验一致。A `30d5b841-6a65-48c0-8c61-713270191e22`、question `msg_4e5fda7f6d53`；B `e40bfd2f-0cd3-4f3d-a57f-c927dde14c7c`、question `msg_31c8d284d002`。两路并行只读巡检，无裸 worker、嵌套代理或自动重试；预留守卫已迁移至真实 chat，Leader 在回邮前释放自身，收口时重新拿槽且未突破 6。
- **全量去重**：开轮和建单前均归档 64 张全状态业务 Issue（33 OPEN / 31 CLOSED）、102 张全状态 PR（12 OPEN）、73 条 Issue/PR 评论及 dev / agent/loop-memory 两分支四份账本和 LESSONS。全部 23 张 CLOSED/fixed-in-dev、#87、#78 七项及重复 #122 均纳入；needs-human 0。缩放全文仅命中 #128 的未验边界，没有同根因登记；v4 dedupe 返回 duplicate=false。本轮仅 Leader 创建并按返回 URL 点读核验 [Issue #167](https://github.com/qianxi-00/dsh-paper-workbench/issues/167)，新增 Issue 1、新 fingerprint 1、重复新增 0；建单后业务 Issue 总数 65。旧账本历史 OPEN 状态不作为当前事实。
- **A：后台版面任务有限状态边界**：原 API 与真实隔离存储覆盖八次并发单飞、缺 OCR 配置失败回收/再次启动、准备阶段取消、他篇隔离和独立进程持久终态；主/冷读进程 54+13=67 PASS / 0 FAIL / 0 SKIP / 0 fixtureErrors，两个业务进程 exit 0，fetch 调用各 0。NO_NEW_FINDING、fingerprint=null。229 个固定源文件与 Git 对象一致，验证后 0 差异。源码导出首次参数错误保留为准备错误，未当产品失败；未验真实 OCR/宿主、运行中冷崩溃、磁盘故障、最终发布窗口取消或跨进程竞争，不外推为全部版面可靠性验收。
- **B：原文页显示缩放**：[Issue #167](https://github.com/qianxi-00/dsh-paper-workbench/issues/167)，P2，`reader-pdf-zoom-changes-raster-resolution-without-display-scale`。完整原版 JS/CSS 在真实 Chromium/WebView 合成三页中从 100% 调到 40%–300%，标签及页图自然像素从 600 到 3600 改变，但 1440×900 视口页面始终 921×1228，1100×800 视口始终 581×774.65625，文字和高亮均未缩放。倍率只用于栅格请求，容器仍固定 width:100% / max-width:980px；两个视口合计 24 PASS / 16 FAIL，原 reader 专项 110 PASS / 0 FAIL，总计 134 PASS / 16 FAIL / 0 SKIP / 0 fixtureErrors，业务汇总 exit 1。断言数不等于独立场景数；首轮 RPC 漏配/等待超时原件保留，未计产品失败；仅修正仓外夹具。229 个固定源文件前后无变化。区别 #128 跨页高亮、#142 小数页码、#156 页码保存和 #126 偏好；未修复产品，未验真实 DSH/PDF、拖选/框选、阅读锚点、持久化/冷启动或完整 npm 生命周期。

| 指纹 (`fingerprint`) | 状态 | 关联 | 摘要与边界 | 更新日期 |
| --- | --- | --- | --- | --- |
| `reader-pdf-zoom-changes-raster-resolution-without-display-scale` | OPEN | [#167](https://github.com/qianxi-00/dsh-paper-workbench/issues/167) | 原文页40%–300%只改变页图栅格分辨率，可见页图/文字/高亮尺寸不变；两视口真实DOM/CSS复现，24PASS/16FAIL、原reader110绿；真实DSH/PDF/框选及持久化未验 | 2026-12-07 |

- **本轮有限巡检覆盖**：`lib/index.js` layout.start/status/cancel 与原版面/隔离存储的准备、失败、取消和终态；`assets/app/app.js` / `style.css` 原文页显示缩放。仅记录上述具体范围，不刷新无关模块深巡日期；A 无占位指纹。
- **Leader 取证与公开边界**：独立核验 A 15 份、B 23 份封存文件哈希，全部匹配；复查两份原始计数及 B 的 100%/300% 截图，未代跑产品测试。A 报告 SHA256 `a81f5baf0e73ec15f733f6b6164e212b12692af63772a5ab373d07610393d562`，B 报告 `127909c904cbc2c1ba3414fa88971d661b3ad7e946b0acad71c6990e243fbc57`。原件与脚本存于 `~/loop/dsh-paper-workbench/open-20261207T053038Z/`，不将文库、凭据或日志转储写入仓库；只发布本轮精简结论和复现边界。
- **每日汇总与教训**：最近每日账本 [PR #158](https://github.com/qianxi-00/dsh-paper-workbench/pull/158) 于 `2026-12-06T10:28:00Z` 合入，距本轮不足 24h，且没有开放账本 PR，不另提汇总 PR。最早 `2026-12-07T10:28:00Z`（北京时间 18:28）且仍有未汇总内容时，由既有半点 Open 重评。双 LESSONS 的明确 Seen 各 31 条、最高 2，无 Seen >= 3 晋升项，不重复计数。
- **账本与守卫收口**：仅以当前文件 blob SHA 乐观比较更新固定 `agent/loop-memory` 本文件，完整保留更新前 246004 字节前缀，回读核验唯一轮次 marker、完整字节/SHA256 和提交单文件零删除。A/B 已分别释放真实 chat guard 并读回消失，原预留均已释放；核验后保存本轮 DONE checkpoint 并释放 Leader。最终同步提交及本轮五个 session/预留标识的消失，以机器回执和父事项终态为准。其他轮 guards、claims、checkpoints、merge-lock 和 worktree 保留原归属。


<!-- loop-open:open-20261207T063039Z -->

## 2026-12-07 14:30 +08 Open · DEFERRED_CAPACITY

- **轮次与容量**：round `open-20261207T063039Z`，Leader chat `024f8a6d-049d-4539-aa1c-fa65a27fd18e`。入场及派发前守卫均为 **5/6**，只余一个槽位，不足以并行启动两路专属 Bot。open-a/open-b 均 **NOT_STARTED**；派发 0、新 Issue 0、新 fingerprint 0，不登记占位指纹。本轮没有业务巡检结论，容量延期不等于 NO_NEW_FINDING 或 INCOMPLETE。
- **固定基线与去重快照**：openssl fetch 后锁定唯一业务基线 `ad883f12b2ac44e1d8401614994010c016ecb85b`；开轮滚动分支 `2909adf9581dd112aa163416fb2cee4dea63c3f0`。完整分页保存 **65 张业务 Issue（34 OPEN / 31 CLOSED）**，其中 **23 张已关闭且带 fixed-in-dev**，needs-human 为 0；开放 PR **13**。纳入 #78/#87 的完整正文与评论、已关闭重复 #122、最新 #167，并读取 dev 与 agent/loop-memory 两分支的 open-ledger.md 和 LESSONS.md。无新候选，未执行业务测试，不调用 dedupe 注册新指纹，不更新模块深巡日期。快照不表示已完成动态复现或双路调研。
- **每日汇总与教训**：最近账本 [PR #158](https://github.com/qianxi-00/dsh-paper-workbench/pull/158) 于 `2026-12-06T10:28:00Z` 合入，采样距今约 **20.1 小时**，未满 24h，且无开放同 head 账本 PR，本轮不另提每日汇总。最早 `2026-12-07T10:28:00Z`（北京时间 18:28）且存在未汇总内容时，由既有半点轮次重评。两分支 LESSONS 明确 Seen 字段各 31/31 条，最高各 2/2，无 Seen>=3 晋升项。
- **账本与收口**：仅向固定 agent/loop-memory 的本文件追加本段，以远端 blob SHA 乐观比较更新，独立核对远端全文 SHA-256、旧字节前缀、唯一 marker 和单文件零删除。主 checkout 不切换、不写业务源码。本轮证据根 `C:/Users/15146/loop/dsh-paper-workbench/open-20261207T063039Z`；Orca「14:30 Open：核验容量并完成双路巡检去重与账本同步」。远端核验后仅释放本轮 Leader guard；本轮无执行 Bot/worker 槽位。其他轮 guard、claim、checkpoint、merge-lock、PR 和工作区保留原归属。后续既有半点 Open 按实时容量重新固定基线。

## 2026-12-07 15:30 +08 Open · 1 NEW / 1 NO_NEW_FINDING

- **固定基线与执行身份**：round `open-20261207T073039Z`，固定 `dev@564da282fe66aec80776846fece5e7f898900dc3`；开轮滚动分支 `244047672c51b5b300651be9750cc101411884f4`。两路均使用专属 Bot 的全新 chat，实际预检与正式执行 `turn_context` 均为 `codex / xingchiapi/gpt-6.1-sol / xhigh`；没有裸 worker、嵌套 subagent 或业务源码改动。Leader 入场 4/6，双路预留与正式派发复核为 5/6，未突破 6 并发。两路均正常完成，无中断重试、无 needs_you。
- **A：普通后台翻译进程中止后的恢复一致性**：原始 `createApi → translate-jobs → ai → store → db-backend/db`，只替换合成模型传输。SQLite / JSON 各覆盖正常、已提交六段后实际中止、六段仍在内存后实际中止；独立新进程恢复，第三进程冷读终态。六场景、16 个业务进程，176 PASS / 0 FAIL / 0 SKIP / 0 fixtureErrors，外层 exit 0；四个 seed 按夹具要求 SIGKILL（exitCode=null），其余十二进程 exit 0。最终18段逐键逐文本一致，他篇不变；未提交内容重算不视为持久化数据丢失。229个固定Git blob前后均一致，fetch调用计数0。限定范围 NO_NEW_FINDING，fingerprint=null；不登记占位，不将结果外推至真实模型/宿主、断电、磁盘故障、并发写入、重译或完整模块。
- **B：原文页连续滚动后的翻页按钮状态**：运行完整原始 app.js 与同SHA原有DOM/VM夹具前缀，直接交付合法 page-spy IntersectionObserver 条目。当前页、页码框和 reader-state 已变化，两个翻页按钮仍保留上次整页渲染时的首末页禁用属性；完整重绘或页签往返恢复。正常按钮1→2→1、真实页码输入1→6及初次边界对照通过。最终20 PASS / 7 FAIL / 0 SKIP / 0 fixtureErrors、检查exit 1，七个失败属一个根因。首次缩小检查17/6；追加对照时一处临时页签定位产生1个fixtureError，修正至真实data-tab=compare后取得最终结果，早期输出保留且不累计。2/2原始Git blob一致；Leader核对23个证据文件共566872字节，大小和SHA-256零差异。未验证真实浏览器几何/调度、disabled点击或DSH；没有数据丢失证据。
- **全量去重与唯一建单**：建单前刷新65张全状态业务Issue（24 OPEN / 41 CLOSED，其中33 CLOSED/fixed-in-dev、0 needs-human）、12张开放PR及83条完整分页评论；同时读取dev与滚动分支四份账本/LESSONS，纳入#78七项、#87和重复#122。相关旧项#142/B为小数页码，#156为节流保存旧页码，#167为显示缩放；本项仅用合法整数、无需定时器，根因不同。v4 dedupe原子登记duplicate=false，仅Leader创建[Issue #170](https://github.com/qianxi-00/dsh-paper-workbench/issues/170)。正文含完整可移植prepare/run脚本、固定源身份、实际检查与命令原件，远端22775字符逐字读回一致；新增Issue 1、新fingerprint 1，未修复，不加fixed-in-dev。

| 指纹 (`fingerprint`) | 状态 | 关联 | 摘要与边界 | 更新日期 |
| --- | --- | --- | --- | --- |
| `reader-page-scroll-leaves-pager-boundary-buttons-stale` | OPEN | [#170](https://github.com/qianxi-00/dsh-paper-workbench/issues/170) | 原文页滚动更新当前页却未同步上一页/下一页禁用属性；完整DOM/VM原源码复现与正常导航对照，真实浏览器另验。 | 2026-12-07 |

- **每日汇总与教训**：最近账本[PR #158](https://github.com/qianxi-00/dsh-paper-workbench/pull/158)于`2026-12-06T10:28:00Z`合入；本轮收口距此约21.5小时，未满24h，无开放同head账本PR，不另提每日汇总。最早`2026-12-07T10:28:00Z`（北京时间18:28）且仍有未汇总内容时，由既有半点Open重评。两分支LESSONS最高明确Seen均为2，无Seen≥3晋升项；保留dev较新的LESSONS，不以滚动分支旧文件覆盖。
- **交付与守卫**：A/B各自贡献已Done，两路唯一预留guard均已释放并有回执。Leader完成本段滚动分支写回后释放自己的收尾guard；其他轮次槽位不动。总交付以唯一Issue、远端账本提交和本轮最终守卫核验收口，不把已建单称为已修复。


<!-- loop-open:open-20261207T083000Z -->

## 2026-12-07 16:30 +08 Open · 2 NO_NEW_FINDING

- **固定基线与调度**：round `open-20261207T083000Z`，Leader chat `3ed36ad4-c951-4014-b66f-4c6b432533dd`；唯一业务基线 `dev@564da282fe66aec80776846fece5e7f898900dc3`、tree `455a0592153b5c91e6650fed15932527485dc7c3`，开轮滚动分支 `ac1f8418de7a8fb0d86124b9d855f5e357994327`。其原生 CI run 47767828840 为 success；该信息不替代两路限定检查。两路通过专属 Bot folder 原生 agent launch 各开新 chat，再用 question 正式派发；预检及正式 turn_context 均独立核验 `codex / xingchiapi/gpt-6.1-sol / xhigh`，没有裸 worker、嵌套 subagent 或业务源码改动。Leader入场3/6，依次预留A/B后核验峰值5/6，派发回合释放Leader自身槽位，回邮后重新取槽收口，未突破6并发。
- **A：目录标题整批失败、单标题重试及冷读**：原始 createStreams/API → translate-jobs → ai → store → db-backend/db，只替换合成模型传输。SQLite/JSON各7组覆盖正常整批、部分缓存、指定单标题、回复缺项、不可用格式、截断、明确暂停后重试；批次失败不残留新标题碎片，恢复只填缺项，正文与他篇译文保留。4个业务进程（各引擎main+cold）全部exit0，最终 **202 PASS / 0 FAIL / 0 SKIP / 0 fixtureErrors**；网络及额外进程尝试0，229/229固定Git blob前后相同。首轮142 PASS/6 FAIL、两个main exit1，均为夹具误把持久流chunk当done；原脚本/日志保留，仅修仓外夹具后在新隔离目录通过。正常结束后冷读不等于运行中崩溃恢复；未验真实模型/宿主、磁盘失败、断电或跨进程竞争。限定结论NO_NEW_FINDING，fingerprint=null。
- **B：对照页段落阅读操作与单段译文流**：完整原app.js和原DOM/VM夹具前缀，四模式radio/内容类、独立key段落原文/译文/整段收起展开、未操作第二段对照、切篇折叠重置、四模式讲解的原文与paper/page/section/block/revision，以及正常SSE流期间原文→双语→只看译文投影，最终 **60 PASS / 0 FAIL / 0 SKIP / 0 fixtureErrors，exit0**，网络/外部进程尝试0；229/229固定Git blob前后相同。早期预加载有1次Windows URL夹具错误、exit1；第二次56 PASS/4 FAIL、exit1，系误要求上行paper-ask携带仅属下行native-state的conversationId，按固定契约修仓外断言后通过；原记录保留。附带原仓阅读桥 **93 PASS / 17 FAIL / 0 SKIP、exit1**，17组均因子进程禁用边界被拦截，共31次阻止；该suite不完整，不计通过、不扩大边界复跑。DOM/VM不是浏览器CSS或DSH宿主验收；未验冷启动模式持久化、重复hash实例独立性或后台恢复。限定结论NO_NEW_FINDING，fingerprint=null。
- **全量去重与建单决策**：Leader收口再刷新 **66张全状态Issue（25 OPEN / 41 CLOSED，其中33张CLOSED/fixed-in-dev、needs-human=0）**、**12张开放PR**；与开轮状态/标签集合一致。两路完整扫描Issue/PR正文与指纹、dev与滚动分支四份Git原件、#78七项及零评论、#87全部四条评论、重复关闭#122和既有在途修复；不以旧账本OPEN文字代替GitHub当前状态。不重复#114重译恢复及近期后台运行中恢复、#126模式缓存、#151/#156/#160/#161/#167/#170既有问题。两个限定巡检均无新候选，**新增Issue 0、新fingerprint 0**，不调用dedupe登记占位，不补无新增证据的评论，不刷新无关模块深巡日期。
- **证据核验与贡献归档**：A chat `adee940d-40d0-48d7-9d09-e3511493b5c2`、贡献359，B chat `941035d6-3c77-4e63-8a99-16a3d79819b7`、贡献361；两项均Done。Leader逐项回验A manifest 387项、B manifest 268项，共 **655项、0差异**；A报告SHA256 `0d89c3058a9a4b5d805debb767af378752e61aef5421cb89d1e6a0b239d9796c`，B manifest SHA256 `14870c7c015d70417cddef676009d77806427484cfc5f4d5c2aede3a013f6580`。完整prepare/run、正常对照、早期错误、执行日志与机器报告保留于本机 `~/loop/dsh-paper-workbench/open-20261207T083000Z/a/`、`b/` 并附父协调事项；不把本机证据、日志或真实文库写入仓库。Leader只审阅证据及哈希，未代跑产品测试。
- **每日汇总与教训**：最近每日账本[PR #158](https://github.com/qianxi-00/dsh-paper-workbench/pull/158)于 `2026-12-06T10:28:00Z` 合入，当前不足24h且无开放同head账本PR，本轮不新建汇总PR。最早 `2026-12-07T10:28:00Z`（北京时间18:28）且仍有未汇总内容时，由既有半点Open重评，不新增自动化。最新dev/滚动LESSONS明确Seen各32/31条、最高均2，无Seen>=3晋升项；不以滚动分支旧LESSONS覆盖dev新增教训。
- **账本与守卫收口**：仅对固定 `agent/loop-memory` 的本文件执行原blob SHA乐观比较更新，旧字节前缀完整保留，核验远端完整字节/SHA256、唯一轮次marker及单文件零删除。A/B各自唯一预留guard `open-20261207T083000Z-a` / `-b` 已released=true并读回消失；Leader写回核验后释放自身收口guard，以最终机器回执及父事项Done为准。其他轮guards、claims、checkpoint、merge-lock、PR和worktree保留原归属。

<!-- loop-open:open-20261207T093041Z -->

## 2026-12-07 17:30 +08 Open · 1 NEW / 1 NO_NEW_FINDING

| 指纹 (`fingerprint`) | 状态 | 关联 | 摘要与边界 | 更新日期 |
| --- | --- | --- | --- | --- |
| `trash-restore-index-commit-failure-orphans-restored-paper` | OPEN | [#171](https://github.com/qianxi-00/dsh-paper-workbench/issues/171) | 正常移出成功后，restoreTrash搬回目录再遇索引一次性write ENOSPC / rename EACCES；原API报错且library/trash均不可发现，新进程仍不一致且普通恢复重试失败；文件、译文、研读笔记均保留。SQLite/JSON共122PASS/20FAIL，原存储33绿。区别#39移出补偿、#103元信息patch、#124后台目录冲突；合成文件操作错误，不代表真实满盘/DSH验收。 | 2026-12-07 |

- **固定基线与执行身份**：round `open-20261207T093041Z`，Leader chat `01a0d753-bcd7-4e5a-ae08-28376accecc7`，Orca「17:30 Open 固定基线巡检与滚动账本归档」。唯一业务基线 `dev@564da282fe66aec80776846fece5e7f898900dc3`，tree `455a0592153b5c91e6650fed15932527485dc7c3`；开轮滚动分支 `14cf1c3ecd2ef1f4cd719b8e557a15103bf6e11f`。专属Bot folder原生agent launch各开全新chat，A `06652dd1-94c8-45b9-8f57-e2a999578f49`、B `799c9ae6-1c58-478a-9e99-dbce1cfe70b6`；两路预检和正式question的实际turn_context各2条，均为 `codex / xingchiapi/gpt-6.1-sol / xhigh`。没有裸worker、嵌套subagent或业务源码改动。
- **容量与回邮**：Leader入场守卫4/6，A/B均先预留，正式派发重入复核5/6；B正式重入一次遇 `Loop state locked by live PID 20912; retry after it exits`，后顺序重试通过，未重复派发/未超6并发。A根 `msg_26d912240cbe`、B根 `msg_aa4112bce214`，均已正式回邮并将各自贡献事项标done。派发后释放Leader，收齐时重新入场2/6。没有角色INCOMPLETE、无新会话重试、无needs_you、无跨chat前序等待链；临时锁竞争不计产品问题。
- **A：回收站恢复索引提交边界，NEW/P2**：原 `createApi → trash.restore → store.restoreTrash → writeIndex/writeFileAtomic`；SQLite/JSON × 正常/单次tmp write ENOSPC/单次最终rename EACCES × 暖/独立冷进程，最终 **122 PASS / 20 FAIL / 0 SKIP / 0 fixtureErrors**，12个业务进程。正常对照50PASS、4进程exit0；8个故障进程exit1，20条红断言为同一根因。lib/store.js:966先搬回目录，:969才写索引，失败无补偿或恢复日志；论文在papers有完整目录，library/trash均不可发现，独立冷读及故障解除后的普通恢复重试仍失败。目标文件SHA256、译文、笔记及邻居均保留，未观察到数据删除。原存储专项 **33 PASS / 0 FAIL / 0 SKIP、exit0**。业务探针网络/额外进程尝试0，专项自身冷读进程单独计。首轮30PASS/0FAIL/12fixtureErrors，源于夹具笔记参数text应为markdown及后继缺seed，原脚本/日志保留，修仓外夹具后复现，不计产品问题。真实满盘、权限切换、断电/强杀、多进程竞争、DSH/浏览器及真实PDF未验。
- **B：论文分类弹窗生命周期，NO_NEW_FINDING**：完整原app.js与原仓DOM/VM夹具，经真实handler/rpc及生产createApi/library.update/store/隔离磁盘；关闭/重开、长度校验修正、请求拒绝重试/关闭、pending遮罩、保存/清空目标归属，主进程 **25 PASS**、独立新Node冷读 **2 PASS**，合计 **27 PASS / 0 FAIL / 0 SKIP / 0 fixtureErrors**，两个进程及包装器exit0；主进程网络/外部进程尝试0。首轮未展开文库分组，1PASS/0FAIL/1fixtureError、exit1，原件保留，不计产品缺陷。transport合成拒绝不代表实际磁盘错误，真实浏览器/DSH、焦点和disabled实际行为未验。fingerprint=null，不登记占位指纹。
- **去重与建单**：开轮、两路全文扫描及Leader建单前刷新均为 **66张全状态Issue、104张全状态PR、83条评论**；25OPEN/41CLOSED，33张CLOSED/fixed-in-dev、needs-human0、12张开放PR。完整核查dev与滚动分支四份记忆、#78七项、#87及重复关闭#122。已关闭#39/PR48仅修removePaper移出方向；本候选在普通移出完全成功后的相反restoreTrash方向，未走该补偿。#103/PR104为metadata patch日志，#124/PR139为后台重建目标冲突；本例无这些调用。无开放PR覆盖本恢复提交路径。v4 dedupe首次返回duplicate=false，Leader唯一新建 **[#171](https://github.com/qianxi-00/dsh-paper-workbench/issues/171)**，bug/P2，正文包含原probe脚本、正常/错误/冷读结果、根因和验收清单，建单后读回正文逐字匹配。引擎首次登记的issue=null在重复调用时不回填，GitHub与本账本的#171关联为真相，round-state亦保存此关联；不为此修改v4状态文件或重报指纹。
- **封存与审计**：证据根 `C:/Users/15146/loop/dsh-paper-workbench/open-20261207T093041Z/`。两路各229/229源码Git blob前后相同，主checkout仍固定dev且clean。Leader独立逐项核验A **472文件 / 11,503,398字节**、B **290文件 / 7,019,122字节**，缺失/长度/哈希差异均0。A manifest SHA256 `794399e6aef116e8996c5ba9dc68e86581d6fe00784feb51536c19c834819cbe`，B manifest SHA256 `b93a7193975a0384c63c2188c5b8a7ba0bc9c2055ad73652ec8c0b56679712b9`，与各自交付一致；Leader未代跑业务或完整测试。贡献事项365/366均done，报告与脚本已挂各贡献事项，父事项保存独立审计、正式模型参数与建单证据。
- **每日汇总与教训**：最新账本汇总 [PR #158](https://github.com/qianxi-00/dsh-paper-workbench/pull/158) 于 `2026-12-06T10:28:00Z` 合入，本轮收口尚未满24h，无开放同head账本PR，不重复提每日PR。最早 `2026-12-07T10:28:00Z`（北京时间18:28）且有未汇总内容时由既有半点Open重评。dev与滚动分支LESSONS分别32/31条明确Seen，最高均2，无Seen>=3晋升项；不为本轮虚增Seen。
- **滚动同步与守卫收口**：只向固定 `agent/loop-memory` 的本文件追加本段，保留此前原始字节，以远端blob SHA乐观比较更新，独立读回全文SHA256/唯一marker/旧字节前缀并核验单文件零删除。A/B各自唯一守卫open79-a-01a0/open79-b-01a0均已released=true且读回不存在；Leader待远端核验后释放自身并记录最终回执。其他轮次guards、claim、checkpoint、merge-lock、PR与工作区保持原归属。最终账本提交和Leader释放证据见父事项及本轮目录。

## 2026-12-07 18:30 +08 Open · 1 NEW_FINDING（浏览历史强身份合并）

- **轮次与固定基线**：`open-20261207T103042Z`；`dev@6ecd43dc2484e0b430bb5224475c35b2aaf8e63d`。Leader `113be246-26a8-4646-85f2-aac000e3d56e`；两路专属 Bot 全新原生 chat A=`f978712a-5b72-40ad-824b-cfc7af477f4a`、B=`2c329f1a-03ae-4dc5-94ed-1889578b392f`，预检及正式 question 的实际 turn_context 均为 `codex / xingchiapi/gpt-6.1-sol / xhigh`，无嵌套 subagent/裸 worker；守卫全程 <=6。父事项371，贡献事项A373/B372均已done。
- **A：译文自检报告降级与持久恢复，NO_NEW_FINDING**：固定原版 `review.run/get → review.js → store → SQLite/JSON`；两引擎共15组暖进程场景及独立冷读/重试/再次冷读，六个业务进程 **283 PASS / 0 FAIL / 0 SKIP / 0 fixtureErrors**、全部exit0（SQLite133、JSON150；含12项零网络/额外进程检查）；原review专项另30PASS/0FAIL/exit0。九个已译正文按8+1分批，正常、静态、无服务、部分批次失败、不可解析回复及token上限均限定核验；JSON候选报告单次ENOSPC/EACCES与SQLite合成约束拒绝均保留旧报告、冷读和解除后重试一致。SQLite约束拒绝不称底层磁盘故障。首轮 **215PASS/4FAIL/0SKIP/0fixtureErrors、wrapper exit1** 原件保留：JSON两故障谓词误匹配邻居任务日志，四红来自两个夹具定位错误；仅修仓外谓词并在新隔离目录复验，不计产品缺陷。fingerprint=null，不登记占位指纹。
- **B：浏览历史身份合并，NEW_FINDING / P2**：`browse-history-query-stripped-url-merges-distinct-dois` → [#172](https://github.com/qianxi-00/dsh-paper-workbench/issues/172)。两个明确不同DOI的原文URL仅query不同，真实搜索/打开原文/历史与筛选handler执行后，只留较新论文；原始window.open地址正确，正常I/O串行落盘与独立Node冷读均缺前篇。`history.js:34` 隐私裁剪为origin+pathname，`:60–63` 将有损URL与强身份并列作为任一相同即可合并的别名，未排除明确DOI冲突。不同pathname对照暖14/冷13PASS；同pathname问题暖11PASS/3FAIL、冷11PASS/2FAIL；四进程 **49PASS/5FAIL/0SKIP/0fixtureErrors、runner exit1**，原history专项另8PASS/0FAIL/exit0，共57PASS/5FAIL。五红为一个根因，非五问题；首轮即复现，无夹具错误。验收必须保留两篇强身份、冷读与题名筛选，同时继续不持久化query/签名/片段，保留同DOI升级、删除/清空和无关UI状态。
- **全量去重与唯一建单**：两路完整读取开轮67张全状态Issue、11开放PR、85评论与dev/滚动分支四份记忆；Leader建单前刷新为 **67张Issue（24OPEN、35CLOSED/fixed-in-dev）、104张全状态PR（11OPEN）、85评论**，needs-human0。核对#78七项、#87、重复关闭#122、#171及已关闭fixed-in-dev；与#126 A的ui.json读取故障、B的旧偏好回写区分：本轮I/O均成功，根因在有损别名跨强身份合并。未见现有Issue/PR覆盖。v4原子dedupe首次duplicate=false，Leader仅新建#172（bug/P2），公开正文包含完整原run/probe脚本、对照与冷读计数、验收和边界；读回正文逐字匹配。v4先占指纹的issue=null不会回填，正式#172关联以GitHub/本表/round-state为准，不改写引擎状态或再次建单。

| 指纹 (`fingerprint`) | 状态 | 关联 | 摘要与边界 | 更新日期 |
| --- | --- | --- | --- | --- |
| `browse-history-query-stripped-url-merges-distinct-dois` | OPEN | [#172](https://github.com/qianxi-00/dsh-paper-workbench/issues/172) | 不同显式DOI的原文URL仅query不同，有损URL别名合并导致旧历史冷读仍缺失；原完整app/真实API与ui.json 49PASS/5FAIL，原history8绿；签名不落盘边界须保留，真实站点/DSH未验 | 2026-12-07 |

- **封存独立复核**：证据根 `C:/Users/15146/loop/dsh-paper-workbench/open-20261207T103042Z/`。Leader逐项核验A **383文件 / 15,053,441字节**、B **267文件 / 7,845,656字节**，缺失/大小/SHA256差异均0；两路各229/229源码由Leader独立计算Git blob，与固定Git树均一致。A manifest SHA256=`0a969592c96301a0363e6544d50b17443a7bf7068e17d6e56683bde7c296ad13`；B=`8c705c15749fc41f31bf86e2eb3619a664d5fd89fbe8441d0ce463810954bb14`。Leader只查证据与去重，未代跑业务/完整测试。
- **有限覆盖与未验边界**：本轮只记录译文自检报告与浏览历史两个有限模块，不刷新无关模块深巡日期。合成文档/搜索/模型传输，原DOM/VM平台替身与真实本地API/SQLite/JSON；window.open仅记录调用。真实浏览器/DSH、OpenAlex/出版商站点实际发生频率、PDF/OCR/付费模型、真实满盘/权限切换/断电或运行中强杀、多进程竞争、PG/MySQL及完整npm test未验。
- **每日汇总与守卫**：最近账本汇总#158于`2026-12-06T10:28:00Z`合入，已>=24h且滚动账本有新增，本轮须从固定`agent/loop-memory`创建唯一每日汇总PR→dev；仅包含账本，保护dev现有业务/LESSONS，不绕过dev合并锁、独立QA或旧PR队列。A/B各自唯一guard已released=true并读回消失；Leader收口后只释放自身。提交/汇总PR及最终释放回执见父事项与本轮目录。

- **教训复核**：dev与滚动分支LESSONS分别32/31条明确Seen，最高均2，无Seen>=3晋升项；本轮不重复累计。

## Open81 · 2026-12-07 19:30 Asia/Shanghai · 有限巡检无新增，已知保存问题不重复建单

- **轮次与固定身份**：`open-20261207T113041Z`，父协调事项379，Leader chat `f378903d-fc13-46a7-974c-50d818c4199b`。两路统一固定 `dev@6ecd43dc2484e0b430bb5224475c35b2aaf8e63d`、tree `e42f44f79fe651fcdb604826984a8f65adb339bc`，使用仓外只读 Git archive 快照；A/B 各229/229个受跟踪 blob 由Leader按固定Git树独立复算一致。本地主checkout可能由其他轮次推进，不能把它的HEAD当本次执行基线。
- **专属会话、参数与并发**：A=`b95b5e04-cee6-4f4b-9db4-3edf7d7db142`（贡献事项381、原question `msg_3f4fe0c65909`），B=`ce9d2069-d80f-4d74-bcb1-8224ce2c7713`（贡献事项380、原question `msg_787961490ba2`）。均通过所属Bot的folder workspace显式launch新chat，预检及正式question两条实际 `turn_context` 都是 `codex / xingchiapi/gpt-6.1-sol / xhigh`，不依据静态配置推断。唯一role guard为`open81-a-f3789`/`open81-b-f3789`，预留峰值6/6；两路已各自释放并读回消失，贡献事项均Done。Leader仅在核证与写账时持自身槽，最终释放回执另存父事项，不释放他轮guard或claim。无嵌套subagent、裸worker、业务修复或发布。
- **A · NO_NEW_FINDING，fingerprint=null**：选择“公开研读笔记工具/API成功完成并读回之后，不调用closeDb即终止进程”的有限恢复边界。原`registerTools/createTools → paper_notes.execute → createApi → studyNotes.save/list/delete/clear → store → db-backend/本地SQLite或JSON`，轻量宿主注册服务不替换工具逻辑；合成两篇论文保护非目标篇。SQLite与强制JSON分别执行新增、同ID编辑、删除、清空的正常关闭与确认后终止对照；32个进程退出控制、其中8次确认后SIGKILL及16个独立冷读，逐进程实际引擎断言。**448 PASS / 0 FAIL / 0 SKIP / 0 fixtureErrors，wrapper exit0，0网络与0业务额外子进程尝试**。确认信号发出时数据库仍打开；强制退出只证明成功确认后的进程恢复，不能外推写入中、OS掉电或多写进程。`a/latest-run.json`、`a/run-7SZZ28/`、`a/run-exit.json`及完整prepare/run/notes-child脚本保留原始结果。
- **A探索与交付修正**：准备期曾查不存在的`lib/rpc.js`、根`index.js`和`scripts/test-study-notes.mjs`，报“系统找不到指定的文件。 (os error 2)”，后定位真实`lib/index.js`；首次业务执行前修正IPC结果嵌套字段、删空检查，未产生失败业务运行。交付首次11附件被CLI十件上限拒绝（Nothing was posted），减为10后成功。上述均单独留证，不计产品问题或业务失败，不重跑以隐藏错误。
- **B · NO_NEW_FINDING，fingerprint=null；保留已知重复 #156**：完整未修改`assets/app/app.js`，原DOM/VM平台夹具加跨VM localStorage与受控timer，接原`library.list/get`、`ui.get/set`及真实隔离`ui.json`。合成四篇论文核验addedAt倒序、按首专题分组及组内原序、六种关键词、普通/搜索期折叠、无结果、点击/Enter/Space精确打开、隐藏当前篇不误切、pagehide、两种localStorage重挂载及新进程冷读；未把不存在的独立排序控件或临时搜索持久化当缺陷。最终主流程**31组PASS/1组FAIL，显式断言71PASS/1FAIL，exit1**；冷读**8组PASS/0FAIL（8/0断言），exit0**；合计**39组PASS/1组FAIL，79PASS/1FAIL断言，0 SKIP/0 fixtureErrors，wrapper exit1**。0网络/额外子进程尝试。
- **唯一红组归并既有根因**：全部展开后400ms保存未交付即折叠Vision，界面和独立tree localStorage正确，真实`ui.set`的expanded却被第一次extra补丁恢复旧Vision。`assets/app/app.js:751 saveSessionSoon(extra)`已有timer时直接return，回调继续持首次extra；与[#156](https://github.com/qianxi-00/dsh-paper-workbench/issues/156)的`reader-session-throttle-replays-first-page-patch`为同一根因，只是换成普通展开偏好，不分裂新fingerprint。间隔保存对照通过；这个瞬时旧expanded未单独冷读，不外推永久丢失。已知失败保持原exit1，没有伪记全绿；本轮仅在账本补充适用字段，跳过额外Issue评论和新建单。
- **B首轮错误与纠正原件**：准备期PowerShell未引用`^{tree}`的ScriptBlock解释错误单列；首次Node `--import C:\...`报`ERR_UNSUPPORTED_ESM_URL_SCHEME`，未执行产品断言，改为file URL。第二次主14PASS/15FAIL、冷8PASS/0FAIL，15红中14项为VM/宿主Array原型比较夹具问题，1项为#156；当轮机器fixtureErrors原记录0，报告已解释分类。纠正为宿主普通JSON值，未改源码或降低已知失败期待。第三次得到上述最终39/1组，三次原件、stdout/stderr与退出状态全部保留。
- **Leader全量去重与核证**：开轮68张业务Issue（25OPEN、35CLOSED/fixed-in-dev）、105张全状态PR（12OPEN）、85评论；收口刷新仍68张业务Issue、25OPEN、35CLOSED/fixed-in-dev，106张全状态PR/13OPEN（12个→dev、另1个发布→main），85评论、needs-human0。完整扫描两分支四份记忆、#78七项、已关闭#87、重复关闭#122、在途PR和相关#126/#144/#156/#170/#172。**本轮0个新候选、0个新Issue、0个占位指纹；无需v4 dedupe占位**。有限无新增不等于全应用无问题。
- **独立封存复核**：证据根`C:/Users/15146/loop/dsh-paper-workbench/open-20261207T113041Z/`；A manifest **380文件/15,448,320字节**，SHA256=`18c476b61673b82471c9f7ce251784358cc9cd4a16ee235706ea4d90fb4ba417`；B **319文件/12,729,418字节**，SHA256=`298f7a147790500600f039f30b1c22375e568424afd40767fe9ce7b483506da0`。Leader独立逐项SHA256/bytes与固定Git树blob核对，缺失/差异均0，并逐进程复算A448条和B真实红组归因；原生正式turn_context分别位于rollout第38/52行，实际均xhigh。完整可移植prepare/run脚本和原件附贡献事项，`leader-independent-audit.json`附父事项；Leader未代跑业务检查或完整测试。
- **边界与教训**：只刷新上述笔记确认后进程恢复、文库排序筛选/重开两个有限模块的探索记录。未验SQLite写入中断、整机掉电、真实磁盘满/权限/硬件故障、并发写进程、PG/MySQL、真实DSH/浏览器UI及timer/pagehide交付、真实PDF/OCR/模型/文库、付费云或完整npm test。两分支LESSONS明确Seen分别32/31条，最高均2，无Seen>=3晋升项，不重复累计。
- **每日汇总**：最近合入账本#158=`2026-12-06T10:28:00Z`，已满24h；已有唯一每日PR[#173](https://github.com/qianxi-00/dsh-paper-workbench/pull/173)（协调事项374），不重复建PR。本轮追加固定`agent/loop-memory`将改变该PR head；旧`0b06a353`上的独立QA与6/6 CI仅对旧提交有效，必须在新head重新验收。仍按旧业务PR优先、merge-lock和独立QA收口，不由Open越权合入dev。

## Open83 · 2026-12-07 21:30 Asia/Shanghai · 1 NEW_FINDING / 1 NO_NEW_FINDING

- **轮次与固定基线**：round `open-20261207T1330Z`，Leader chat `55673c32-81d6-475f-b60e-fd0da8ce2d35`；两路共用唯一业务基线 `dev@f364970bdb51aa5ca221816791bdb1dc9b7b7dd7`、tree `9d3a3e96df61413f63ce4d0c9cb054289501b9de`。固定源码通过 Git 对象读取，主 checkout 当时为其他轮次推进的 `dev@564da282fe66aec80776846fece5e7f898900dc3`，不作为本轮源码基线。
- **专属会话、身份与并发（运行参数纠正）**：open-a 新 chat `acc27d08-12df-474e-9a33-0f59ee8ff653`，正式 question `msg_da0609c00f0e`；open-b 新 chat `d5c232d3-8fb8-4fa1-8933-0301ca86310a`，正式 question `msg_24fde41dbd18`。两路由专属 Bot 经 `orchestration send --chat new` 建立；Leader 最终读取实际 rollout 的 `turn_context`，确认均为 `codex / xingchiapi/gpt-6.1-sol / max`，未满足本轮要求的 `xhigh`，不能按静态配置认定合规。先前提交 `2df4e551` 将实际 effort 写为 xhigh 有误，本次据实纠正；两路原始结果保留，本轮不记为运行参数合规。证据为 `C:/Users/15146/.codex/sessions/2026/12/07/rollout-2026-12-07T21-38-29-01a250ba-30b4-7ec2-bb6d-487a8753050c.jsonl:7` 与 `rollout-2026-12-07T21-38-29-01a250ba-30b3-7561-ad16-061a11117ea1.jsonl:7`，摘要保存于 `C:/Users/15146/loop/dsh-paper-workbench/open83-leader-final-audit/runtime-verification.json`。后续须在专属 Bot folder 显式 `agent launch --agent codex --model xingchiapi/gpt-6.1-sol --effort xhigh --surface chat` 并核验实际 turn_context 后再派正式任务。没有裸 worker、嵌套 subagent 或业务源码改动。Leader 入场守卫核验 `activeCount=3`，预留两路后仍在6以内；派发后释放 Leader，回邮收齐时重新取得 Leader 守卫，最终按本段收口释放。
- **A · NEW_FINDING / P2**：fingerprint `standalone-conversation-remove-refresh-failure-reselects-deleted-id`，已由 Leader 创建 [#176](https://github.com/qianxi-00/dsh-paper-workbench/issues/176)。在独立 `/app` 会话页中，`conv.remove` 已成功提交并从持久注册表移除，但紧随其后的单次 `conv.list` 传输失败时，`loadConversations()` 保留旧 `items/activeId` 并设置 `available=false`；`removeConversation()` 随后从旧行重新取 `activeConv()`，对已删除 ID 建立新 follow。末条场景磁盘 `activeId=null` 而 UI 仍选中旧 ID；删一留一场景磁盘已切到剩余对话而 UI 仍选中旧 ID；重连不重新请求列表，继续跟随已删除 ID。固定调用链为 `assets/app/app.js:8193/8275/8183/8239/8077` 与 `lib/store.js:1083`。
- **A验证与边界**：原有 `test-reader-bridge` **123 PASS / 0 FAIL**、`test-native-workbench` **75/0**、`test-session` **26/0**、`test-conv` **69/0**，均 exit 0；定向探针每次 **34 PASS / 12 FAIL / 0 fixtureErrors**、exit 1，两种删除场景的12个红断言均归于同一刷新边界；独立冷读每次 **1 PASS / 0 FAIL**、exit 0，持久注册表字段正确。未运行完整 `npm test`/CI，未完成真实 DSH Desktop/Web 页面验收。A证据根为 `C:/Users/15146/loop/dsh-paper-workbench/open-20261207T2149Z-f364970b-open-a/`；`report.md` SHA256=`52a210eecaadad535072ad23f62539e330dd6badc317f030ec4d1351635bec26`，`evidence-manifest.json` SHA256=`ba103c8926968a6a6f0d89d8bec032e2f64ff2768da910d3c070194e2d98db9b`，固定源码完整性 **229/229 Git blob、0 mismatch**。
- **A去重与验收**：建单前快照含68张全状态Issue（24 OPEN、36 CLOSED 且带 `fixed-in-dev`、`needs-human=0`）及12张开放PR；指纹首次 `v4 dedupe` 返回 `duplicate=false`，随后 GitHub 读回 #176 正文与标签匹配。与 #145 的成功刷新后旧 follow 未退订、#109 的索引读失败覆盖持久历史、#126 的 UI 状态读改写、#129 的论文移出迟到回包、#115 的截图附件代次及 #78 既有主题均已核对为不同触发边界。验收需保留 #145 现有回归，新增 `conv.remove` 成功后下一次 `conv.list` 失败的一条/两条对话场景：不能保留或 follow 已删除 ID，健康重试可恢复空态或剩余有效对话；取消或删除 RPC 失败仍保留原选择与订阅。
- **B · NO_NEW_FINDING**：限定安装入口、版本示例、README、`docs/guide.md`、`docs/v8-native-session.md` 与安装技能的静态事实核对；固定 npm `1.2.0` 示例仍是有效固定正式版本，不能仅因当前 `latest=1.3.1` 就判为缺陷。最终 **10 PASS / 0 FAIL / 0 SKIP / 0 fixtureErrors**、exit 0；未运行真实 DSH Desktop/Web、浏览器 DOM/CSS、插件安装/重载、模型、OCR、PDF 或完整 `npm test`。B证据根为 `C:/Users/15146/.orca/bots/open-b/reports/Open83-B-20261207/`；`REPORT.md` SHA256=`8dd17633378ba3b90ef822ac6bef9356da519c05619e1297f269d69b4af62aff`，`results.json` SHA256=`761120d5da7efc3261cb1d6b0c08617f9acf6703f1b131096a71b3d240946aa7`。fingerprint=null，不建单、不登记占位指纹。
- **账本、PR与守卫收口**：固定滚动分支远端原 head `100a73d8b292db1554492b82d6f7c9019a4fbf26`，本地账本工作区先快进到该 head后仅追加本段；既有每日账本 PR [#173](https://github.com/qianxi-00/dsh-paper-workbench/pull/173) 保持唯一汇总 PR，不另建 PR。追加后该 PR head 将改变，旧 head 的独立 QA/6项 CI不再适用于新 head，须由 Close 队列按既有规则重新验收。Issue 建立后 GitHub 快照为25 OPEN、36 CLOSED/fixed-in-dev、0 needs-human。A/B唯一本轮守卫均已 `released=true` 且读回消失；其他轮次 guards、claims、checkpoint、merge-lock、PR 和 worktree 保持原归属。

<!-- loop-open:open-20261207T153100Z -->
## 2026-12-07 23:30 Open（Open85 / dev f364970b）

- **固定基线与查重**：业务 SHA `f364970bdb51aa5ca221816791bdb1dc9b7b7dd7`、tree `9d3a3e96df61413f63ce4d0c9cb054289501b9de`。开轮与 Leader 建单前收口均完整取得69张全状态业务Issue（25 OPEN、44 CLOSED，其中36 CLOSED 且有 `fixed-in-dev`、`needs-human=0`）、12张开放PR、85条Issue/PR评论，以及 `dev` / `agent/loop-memory` 的两份账本与两份 `LESSONS.md`；明确核对 #78 七项、已关闭 #87、重复关闭 #122 和最新 #176。收口远端 `dev` 仍为本固定SHA、滚动分支为 `f47bcf584510c9d831175be25fb26ff0c8a21df7`。两份教训库最高 `Seen=2`，未触发晋升。原件及机器事实保存于 `C:/Users/15146/loop/dsh-paper-workbench/open-20261207T153100Z/`。
- **专属会话与真实参数**：Leader chat `7074d71a-3370-4522-9f54-17fac4e47606`；A新chat `5f91c27a-1a0f-4ffa-aa48-832f8ca7a5ca`、正式question `msg_33e7cc0c4bff`；B新chat `ff51187b-b914-4b71-b83d-e5d18d263ba9`、正式question `msg_62d4237c0533`。两路在各自专属Bot folder显式 `agent launch --agent codex --model xingchiapi/gpt-6.1-sol --effort xhigh --surface chat`；Leader独立核验原生 `session_meta` 与预检/正式任务两条 `turn_context` 均为 `codex / xingchiapi/gpt-6.1-sol / xhigh`，证据为 `native-formal-verification.json`。没有裸worker或任何嵌套subagent；guard采样峰值4/6。两路完成后贡献事项405、406均Done，父协调事项404负责本轮最终归档。
- **A · NO_NEW_FINDING / fingerprint=null**：限定公开 `createApi conv.detach → paperContext.mutate → store.detachFromConversation` 的附件清单提交、失败、普通重试和独立冷读。正常、临时清单写 `ENOSPC`、最终清单rename `EACCES` 各4个业务进程，12进程合计 **191 PASS / 0 FAIL / 0 SKIP / 0 fixtureErrors**，业务及wrapper均exit0；原 `test-conv` 另 **69 PASS / 0 FAIL**、exit0。失败保留原清单字节与目标附件，文件rm尝试0；解除故障后的原API重试及冷读终态一致，邻居与保留附件不变。定向进程网络/额外进程尝试0，原专项保留自身冷读子进程，不把父计数当子网络证明。没有候选、占位指纹或额外Issue；准备报错与报告纠正原件保留。
- **A证据与边界**：证据根 `C:/Users/15146/loop/dsh-paper-workbench/open-20261207T153100Z/a/`；可运行 `node <该根>/run.mjs`。Leader逐项复核 **352文件 / 18,787,230 bytes** 零差异，manifest SHA256=`09038f582d3a3674ab4d1b930074dfd259edb40ef50005076d4353be457039e7`，REPORT SHA256=`610207b1f4cf727116c111be6346f0e86f47ffd226d200abcf182347471123c0`，results SHA256=`af18fe650a66842562c6fa252c6d37cdeded783973731245fe541bb8bdc3baba`。229/229源码Git blob与固定基线一致。未验真实宿主、用户PDF/文库/Vault、真实磁盘故障/掉电/并发多写、提交后物理删除失败、附件上传提交及后台恢复；未跑完整 `npm test`/CI。
- **B · NEW_FINDING / P2 / OPEN**：fingerprint `reader-page-outline-jump-keeps-previous-section-context`，已由Leader创建 [#177](https://github.com/qianxi-00/dsh-paper-workbench/issues/177)。普通用户先在对照选择Introduction（s1/p1），再切原文页通过目录选Methods（s2/p3）：目标第3页已请求挂载，但 `state.sectionId`、目录高亮与 `reader-state` 仍为s1；随后工具栏“讲解本节”发出旧Introduction/p1/s1的 `paper-ask`。正反向与click/Enter/Space共6个原文页场景均复现；对照视图与目录行内讲解对照正常。不依赖快速操作、异常ID、跨篇、请求失败或保存计时器。固定调用链为 `assets/app/app.js:2816/2837/2853/2859/2045/148/2622/2864/2907`。
- **B验证、去重与验收**：完整未修改 `app.js` 的原仓DOM/VM平台夹具与合成RPC/父窗口边界共 **142 PASS / 30 FAIL / 0 SKIP / 0 fixtureErrors**，业务与wrapper均exit1；Leader复算原始 `checks` 和六场景观测，30红断言均属同一章节身份根因。229/229源码blob一致。区别 #109 缺文档目录降级、#156 保存节流、#170 滚动后按钮状态及其他已知项，不重复Open84回收站或布局取消路径。首次 `v4 dedupe` 返回 `duplicate=false`；GitHub #177 正文、标签和OPEN状态已读回匹配，本轮最多1单已满足。验收需原文页6场景章节/高亮/reader-state与目标一致，随后工具栏讲解标题/起始页/sectionId正确，保留对照和行内讲解行为，并跑相关回归、独立QA及CI。尚未验真实浏览器/DSH/PDF或真实模型入队，未运行完整 `npm test`/CI。
- **B证据**：证据根 `C:/Users/15146/loop/dsh-paper-workbench/open-20261207T153100Z/b/`；可运行 `node <该根>/run.mjs`。Leader逐项复核 **262文件 / 12,492,313 bytes** 零差异，manifest SHA256=`8b05dbb4af36a564317697e46db3517ab886c436870f58585faf4874eaa5d212`，REPORT SHA256=`7ed5ff03abba6056dfb3f8193f189d964b85e4d8b1b81289cd6c00596f4a8471`，results SHA256=`852620500a0a34d2243697af3b74c10b2ac8a9bf526d351eb7e39a61e93bc251`。两路共614份原件与458个源码blob的Leader独立校验保存于 `leader-evidence-audit.json`，未修改已封存原件。
- **滚动账本、每日PR与守卫**：仅在固定 `agent/loop-memory` 追加本段，不修改业务源码、版本、CHANGELOG或发布状态。上次每日账本PR #158合入dev为 `2026-12-06T10:28:00Z`，距今已超过24h；已有唯一每日汇总PR [#173](https://github.com/qianxi-00/dsh-paper-workbench/pull/173)，继续复用，不另建PR。本次滚动分支提交将改变其head，旧 `f47bcf58` 的限定QA/6项CI不适用于新head，须按Close队列重新验收。A唯一guard `open85-a-20261207T153100Z`、B唯一guard `open85-b-20261207T153100Z` 均已release并读回自身消失；Leader完成远端核对后释放本chat守卫，其余轮次guards、claims、checkpoint、merge-lock与worktree保留。

<!-- loop-open:open-20261207T143100Z -->
## Open84 · 2026-12-07 22:30 Asia/Shanghai · 1 NEW_FINDING / 1 NO_NEW_FINDING（含一次自动续接）

- **轮次与基线**：round `open-20261207T143100Z`，父事项398，Leader chat `ea6b98d9-97ff-4bdf-8d17-d14b8d1d7339`。两路共用 `dev@f364970bdb51aa5ca221816791bdb1dc9b7b7dd7`、tree `9d3a3e96df61413f63ce4d0c9cb054289501b9de` 的仓外 Git archive 只读快照；A/B 各229个受跟踪源码 blob 由Leader独立复算，全部匹配。主checkout当前HEAD不代替固定基线。
- **专属会话、参数与并发**：A原chat `d61fc4f2-5e32-4f30-ae8b-5d258efb6592`，question `msg_592abfffe96d`；B chat `bf5e01aa-61f6-4cee-8070-180e136bfaf4`，question `msg_872073e847eb`。均在所属Bot folder显式agent launch固定codex/xingchiapi/gpt-6.1-sol/xhigh。A原会话结束未回邮，保存INCOMPLETE后自动新开一次续接chat `248f6975-3f0e-41de-aa7a-197e42afff20`，question `msg_ed49e8fb382a`，沿用贡献事项400及同一快照；原生session_meta、预检/正式turn_context已独立核验xhigh。B贡献399及A贡献400均Done。开轮含Leader4/6，预留双路峰值6/6；续接前先释放旧A槽，未叠加旧执行者。没有裸worker、嵌套subagent或needs_you。
- **A · NEW_FINDING / P2**：唯一fingerprint `layout-last-page-text-cancel-publishes-new-revision`，已登记 [#178](https://github.com/qianxi-00/dsh-paper-workbench/issues/178)。原始 `createLayout().runLayout()`、真实隔离store和归档发布器，PDF/OCR为进程内确定性合成依赖。已有有效版面时重跑，最后一页page_lines等待期间abort后再正常返回：runner无错误resolve，current切到新revision、当前文字及兼容投影更新、完成页partial被清除。五个失败断言归于一个发布前取消边界；未证明历史不可变revision丢失，不报告原PDF或历史正文永久删除。
- **A有效复验与根因**：修正环境后的normal **8PASS/0FAIL、exit0**，cancel **4PASS/5FAIL、exit1**，合计2场景17断言12PASS/5FAIL、0fixtureErrors/0SKIP，采集runner亦exit1。取消时signalAborted=true/error=null；OCR submit/poll/fetch均已收到signal。`lib/layout.js:1119`只在每页调用前检查，`:1122`未向PDF文本桥传signal，最后页返回后无再检查；`:1137/1164`继续异步阶段，`:1169`发布、`:1177`清partial、`:1178`成功返回。真实PDF桥依赖options.signal；`docs/v4-layout.md:174–176`承诺取消保留已完成批次以续跑。公共layout.start/cancel/status仅静态调用链，未动态证明RPC终态。现有OCR取消专项历史16PASS/0FAIL/exit0未重跑，不替代本窗口。
- **A历史事实与自动纠偏**：原chat业务结果已落盘但报告/封存/收口未完成，最终INCOMPLETE；第1次新会话续接完成交付，没有用未交付原件冒称完成。旧run.mjs继承整个process.env，不符合受控环境要求，原脚本与所有结果保留；retry1仅改仓外runner/prepare，经主仓env.mjs的loadLibrary/childEnvironment白名单构造子进程环境后有限复验得到同样结论，不累加重复覆盖。原networkCalls=0无实测依据，统一纠正为网络尝试未测。早期8PASS观察型检查、缺exit元数据和报告补丁上下文不匹配错误均原样索引，不当作产品取消通过。
- **A证据与验收**：证据根 `C:/Users/15146/loop/dsh-paper-workbench/open-20261207T143100Z/a/`，`retry1/{run,repro,prepare,collect}.mjs`可运行，REPORT.md与原始日志/退出记录已封存。Leader逐项复算 **298文件/12,204,430字节**，bytes/SHA256差异0；manifest SHA256=`df52c60ba1217da2970a1529b07e242f4c4f95c6cda50a6b558efd7a1d8ba24d`，REPORT SHA256=`0274e18acb3b5235be1670bb2963e9308f363da2ed51cb78c3fecfd7099e41f6`。验收为发布前取消明确结束、旧current/内容/投影与partial保留、PDF信号及异步阶段边界正确；正常重跑/续跑、OCR/VL原专项保持，另补公共RPC终态验证。未验真实PDF/Python/OCR/模型、真实宿主、并发/崩溃/磁盘故障、提交原子切换中才来的取消或完整npm test/CI。
- **B · NO_NEW_FINDING / fingerprint=null**：完整未修改app.js、原DOM/VM平台夹具，通过原回收站按钮/恢复处理器接生产createApi及store，分别使用真实JSON和SQLite合成数据。正常有分类恢复、未分类恢复与邻居保护、恢复提交前传输拒绝后原按钮重试、列表503后关闭重开、遮罩关闭重开，随后各引擎独立新进程冷读：每引擎暖29PASS+冷19PASS，合计 **96PASS/0FAIL/0SKIP/0最终fixtureErrors**，四业务进程和wrapper均exit0。是6类场景、两引擎12次场景执行，不是96场景；核对分类、PDF字节、译文、笔记和回收站。没有候选、占位指纹或额外Issue。
- **B历史及边界**：准备时Windows盘符ESM导入错误、后续快照ENOENT单列原件，修正后成功，不冒称当时有独立重定向日志。Leader独立复算 **352文件/12,268,986字节** 零差异，manifest SHA256=`e1dc4e9b6934b1b213c357406cc0ec9366522c0a7d6c7dcbaf2d9de7a6e92d32`，REPORT SHA256=`6ff02b7d30e1b4c035ad9ee6327caf7932554395d4677ac6bfe6b1b163f29681`；原生正式turn_context第21行xhigh。证据同根b/，`prepare.mjs/run.mjs/repro.mjs`可运行。未验恢复提交后刷新失败、真实DSH/浏览器布局焦点/事件、真实PDF/OCR/模型/Vault、PG/MySQL、写竞争/崩溃/断电/真实磁盘错误及完整npm生命周期；无OS级网络尝试计数。
- **全量去重与建单恢复**：开轮69张Issue/25OPEN/36CLOSED fixed-in-dev、107张全状态PR/12OPEN、85评论。Leader建单前刷新为 **70张Issue/26OPEN/36CLOSED fixed-in-dev、107张PR/12OPEN、85评论、needs-human0**，纳入已完成Open85的#177及最新滚动账本。逐项核#78七项、已关闭#87、重复关闭#122和在途PR。A区别于#12/PR14及PR82的OCR等待阶段信号、#16归档等价重试冲突、#19派生input收缩、#151表格质量；既有版面NO_NEW_FINDING明确未覆盖发布窗口。本轮原子v4 dedupe首次duplicate=false。第一次create带不存在的P2标签而失败；等待12秒后按唯一指纹/marker复查远端为0条，再仅用现有bug标签创建#178，stdout URL按号读回正文逐字匹配，OPEN状态正确。P2保留在标题/正文；未新建标签或重复Issue。v4预占记录issue=null不伪造回填，正式关联以GitHub、本表及round-state为准。

| 指纹 | 状态 | 关联 | 有限根因 |
| --- | --- | --- | --- |
| `layout-last-page-text-cancel-publishes-new-revision` | OPEN | [#178](https://github.com/qianxi-00/dsh-paper-workbench/issues/178) | 最后页文本等待中取消，发布前未再次检查，仍切换current并清partial；直接runner复现，公共RPC动态终态未验 |

- **滚动账本、每日PR与最终守卫**：本段晚于Open85收齐，按实际归档顺序仅追加；保留原滚动账本 `83e2ca368c3f8c815a3c03bd980c8260c6463238` 的完整前缀，不改旧记录。开轮LESSONS明确Seen分别34/31条、最高均2，无>=3晋升项。上次每日汇总#158于2026-12-06T10:28:00Z合入，已超过24h；已有唯一每日PR[#173](https://github.com/qianxi-00/dsh-paper-workbench/pull/173)，继续复用，不重复提PR。追加会改变PR head，旧QA/六CI不能用于新head，仍由Close队列按旧业务PR优先与merge-lock收口。A原guard及retry1、B均已release并独立读回消失；Leader完成远端核对后释放本人guard，终态回执存父事项。其余guards、claims、checkpoint、merge-lock及工作区不动；未改业务源码/版本/CHANGELOG/发布状态。


<!-- loop-open:open-20261207T163046Z -->

## 2026-12-08 00:30 +08 Open · 2 NEW_FINDING / 1 合并 Issue

- **轮次与执行**：round `open-20261207T163046Z`，Leader chat `2658565f-6007-4916-90ea-42221a2719f6`，父事项408。专属 open-a 新chat `ff73a1c5-08c8-43be-9b57-996887752b5e`（question `msg_12f112494fd8`、贡献409）与 open-b 新chat `4dee75c3-01ae-4257-b77d-a2a2ab5c9f27`（question `msg_943a92ec839d`、贡献410）同基线并行直接执行，贡献事项均Done。两路预检/正式实际 session_meta 与 turn_context 独立核为对应Bot home、codex / xingchiapi/gpt-6.1-sol / xhigh，无worker/subagent。并发峰值4/6；两路已精确释放自身guard，Leader核证阶段重入本轮guard，收口后仅释放自身槽，不触及他轮守卫/claim/merge-lock/工作区。
- **固定基线**：`dev@f364970bdb51aa5ca221816791bdb1dc9b7b7dd7`，tree `9d3a3e96df61413f63ce4d0c9cb054289501b9de`；开轮与建单前dev未漂移，精确原生CI [47830463881](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/47830463881) 六项均completed/success。开轮滚动分支 `af6daf5dd1971d7484f9bcd48346c2f018a2c734`。

| Fingerprint | 状态 | Issue | 直接核证范围 |
| --- | --- | --- | --- |
| `obsidian-title-fallback-merges-distinct-source-cards` | REPORTED / P2 | [#179 / A](https://github.com/qianxi-00/dsh-paper-workbench/issues/179) | 不同来源/DOI/分类同题名或清洗同文件名，完整paper_obsidian工具→vault.upsert串行均成功，却共用卡片并覆盖A来源/分类/报告，B后续状态修改串入A，冷读仍错；不同题名对照及原Obsidian专项通过 |
| `library-list-stale-response-reverts-committed-classification` | REPORTED / P2 | [#179 / B](https://github.com/qianxi-00/dsh-paper-workbench/issues/179) | 打开未读论文触发的早期list正常生成旧快照，分类提交及新list先成功，旧list迟到后覆盖分组/搜索/草稿/当前meta；API/文件/冷进程仍为新分类，无永久分类丢失证据；串行及原reader专项通过 |

- **原始证据与校验**：A最终专项182PASS/52FAIL、原Obsidian25PASS/0FAIL，合计207/52；B新增66PASS/9FAIL、原reader123PASS/0FAIL，合计189/9；各路红断言各属一个根因，wrapper exit1，最终fixtureErrors均0。Leader未重跑业务/完整测试；逐文件独立重算A737份17,596,949bytes、B420份7,361,509bytes，SHA256/长度零差异；各229源码Git blob与固定树零差异。A历史1次ESM准备错误及两轮12条夹具误判、B历史补充断言/封装脚本错误全部单列保留，不把重复运行累加覆盖。完整REPORT/原脚本/原stdout/stderr/exit/暖冷进程/固定源码和父级开轮输入ZIP已附父事项，ZIP `be0ebcb05bf0bab6a3e7864d41d771119a6f2e762f11fbbce57be1d3171ca084`、1175条目，逐条长度/哈希复读零差异。
- **全量去重与建单**：建单前完整分页71张业务Issue（27OPEN/44CLOSED、36CLOSED+fixed-in-dev、0needs-human）、107张全状态PR（12OPEN）与85条评论，双支四份ledger/LESSONS均纳入；#78七项、已关闭#87、重复#122及#22/#103/#105/#114/#121/#129/#137/#142/#144/#172/#176/#177/#178逐根因比较。A不是#22同身份首次并发或#142报告H2，B不是#103提交失败/元信息权威分叉、#144移出后选择残留或#121文内查询竞态。v4两指纹首次duplicate=false，仅Leader新建1张[#179](https://github.com/qianxi-00/dsh-paper-workbench/issues/179)含两项独立验收，标题/完整正文/bug标签/OPEN已读回相同，正文SHA256 `96aa4e952ebc3cb13148cdf744c5b1c576ae09d90b15615a96d46756ae7488af`。
- **每日汇总与教训**：最近每日账本PR #158于2026-12-06T10:28:00Z合入，已满24h且有新内容；复用既有[PR #173](https://github.com/qianxi-00/dsh-paper-workbench/pull/173)，不重复建PR。原事项374与每小时Close负责现有队列；本轮不跨chat制造前序回邮依赖，不同步/合入其他业务PR。两支LESSONS最高Seen2，无Seen≥3晋升项。
- **验证边界与写入方式**：Windows/Node24、合成资料；A真实原工具/API/JSON元数据和Markdown Vault，B完整原app+DOM/VM+真实隔离API/store。未验真实DSH/Obsidian/浏览器/HTTP调度、真实PDF/OCR/模型/用户Vault、外部数据库/跨平台/跨进程并发、整套npm生命周期或CI。A的json/sqlite仅重复环境设置，不等于两后端事务验收；A最终12探针进程网络/子进程入口计数0，原专项未计；B只测新增global fetch计数0，不推称全程HTTP/子进程0。账本仅在固定滚动分支按内容blob SHA比较后追加本条，保留全部旧字节及其他文件；远端内容/提交路径/PR head另有收口回执。证据根 `C:/Users/15146/loop/dsh-paper-workbench/open-20261207T163046Z/`。


<!-- loop-open:open-20261207T173046Z -->

## 2026-12-08 01:30 +08 Open87 · 2 NEW_FINDING / 1 合并 Issue

- **固定基线与调度**：round `open-20261207T173046Z`，Leader chat `a9d84fa1-7bf1-49c8-91f1-416a449146f1`，父事项413。固定 `dev@7ce8fdd2c443d769e3b86a684ce82ef0b06ee6a3`；开轮和建单前远端dev未漂移，精确push原生[CI 47874535504](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/47874535504)六个Windows/macOS/Ubuntu×Node20/22 jobs均completed/success。开轮滚动分支 `12bd00b704cc2bb154db4aff27a179e70470f7af`。Leader入场4/6，专属A/B启动时回执分别4/6与5/6，本轮已采样峰值5/6；等待正式回邮时释放本人guard，核证时重入，未占用或释放其他轮次槽。没有裸worker、嵌套subagent或needs_you。
- **专属会话与参数**：A原chat `1bf555ad-3f8e-4e47-9730-7e799876c8ec`（question `msg_0577acbfc732`）在源码阅读阶段因安全检查中断，保留INCOMPLETE及原转录；自动新开retry1 chat `36291ee9-295e-4f9d-9f3d-bc14e22ca72d`（question `msg_859494800848`），复用贡献415并完成。B chat `e0b0e90f-d3e1-4ac4-9ed0-186d7a96fc1d`（question `msg_8ac25f7261ff`），贡献414完成。均在对应Bot folder显式agent launch；Leader独立核实际session_meta及正式turn_context，A retry1第45行、B第38行均为codex / xingchiapi/gpt-6.1-sol / xhigh。业务描述为正常功能边界/状态一致性，仅离线合成数据与受控环境。

| Fingerprint | 状态 | 关联 | 有限根因与直接证据 |
| --- | --- | --- | --- |
| `translate-section-selection-truncation-reports-done` | REPORTED / P2 | [#182 / A](https://github.com/qianxi-00/dsh-paper-workbench/issues/182) | 章节/整篇sectionIds合计401段仅前400进入模型并落库，任务API、断点和持久流仍done=400/400，遗漏p400；普通再次启动/新进程冷读不补齐。AI原end.truncated=true被任务层丢弃。399/400段章节与401段无sectionIds/keys对照完整通过。 |
| `standalone-conversation-switch-rejection-clears-draft-and-selects-target` | REPORTED / P2 | [#182 / B](https://github.com/qianxi-00/dsh-paper-workbench/issues/182) | conv.active明确拒绝或真实隔离CHATS_FILE提交EIO后仍执行成功收尾，清空A草稿/消息、退订A并followB；注册表逐字节未变、仍activeA，失败后新页面读回A。未证明宿主历史删除或提问发错会话。 |

- **A实测、旧线索与核证**：原createApi/createStreams→translate-jobs→ai→store及真实SQLite/JSON，确定性本地llm transport。双引擎暖/冷与SQLite原持久流共186PASS/33FAIL/0SKIP/0fixtureErrors，5业务进程及wrapper exit1；33条红断言归同一完整性问题，不称修复或全绿。各业务进程网络/额外child入口尝试0。独立审计99份清单证据/4,466,037bytes，SHA256/长度零差异，另源码229/229 Git blob匹配；manifest `c9fe84978978f59c4217807376506ec5df13b1d00b95c56df7ebf911eff4892b`，REPORT `4efea48eedd9ee76386d6c7b9798d75d914d60db7e03bb4658d397315b5c233f`。2026-12-06 18:30账本401/400仅INCOMPLETE待核，本次补齐独立对照/持久流/冷读后确认，不改写旧记录或重复计数。原会话失败及retry1行政身份字段遗漏、探针准备错误均保留原件。
- **B实测与核证**：完整未改app.js、原仓DOM/VM平台helper与原UI事件/RPC/API/paper-context/真实临时JSON会话索引，SSE传输为替身。最终84PASS/10FAIL/0SKIP/0fixtureErrors，正常组26/26；两失败边界各5条红断言同根因，暖exit1、冷exit0、wrapper1。失败时刻新页面回读A；独立Node冷读是在解除故障、正常重试B及返回A之后，不冒称失败时刻冷读。独立审计444份/12,273,754bytes零差异，源码229/229 Git blob；manifest `fde53ba6fc4d9347cd1163e615c86d3e7f16001ebffaacc6f728568c91655d0e`，REPORT `a442843b7aa18ad8f4578892ddb4155bd1002fadc140b7577ee76adee16ab1bd`。6进程额外网络/child入口计数0；早期80/14中6条夹具相关红断言及下一轮SSE未结束exit13均保留，不合并最终覆盖。
- **全量去重及建单**：Leader建单前刷新完整72张业务Issue（28OPEN/44CLOSED、36CLOSED+fixed-in-dev、needs-human0）、108张全状态PR（12OPEN）和85条评论，双支四份ledger/LESSONS。核对#78七项、已关闭#87、重复#122及新近#176–179。A不同于#28/PR35的explain字符预算、#114/#137的暂停重译及#151/PR155表格质量；B不同于#145/#176删除/旧订阅/列表刷新、#109读取恢复及#27大小写归一化。两个v4 dedupe首次均duplicate=false，仅Leader新建1张[#182](https://github.com/qianxi-00/dsh-paper-workbench/issues/182)，含独立验收及完整可运行原脚本附录；标题/正文/bug标签/OPEN已读回一致，正文SHA256 `504b24881189461a334ecbfb6031c669073dd0d9c13e529891448c49a8079c81`。v4预占issue=null不手改状态，正式关联以GitHub、本表及round-state为准。
- **每日汇总与教训**：最近每日账本#158于2026-12-06T10:28:00Z合入，已满24h且有新内容；复用唯一开放[PR #173](https://github.com/qianxi-00/dsh-paper-workbench/pull/173)，不重复提PR。只向固定agent/loop-memory的本文件追加，按远端内容blob SHA比较更新，保留全部旧字节前缀；远端内容、提交仅触及本路径及PR head另存收口回执。此追加会改变#173 head，旧QA/六CI不适用于新head，继续由日常Close严格队列及merge-lock处理。两支LESSONS最高Seen2，无>=3晋升项，dev更新的LESSONS不覆写。
- **验证边界与守卫收口**：未验真实DSH/浏览器DOM焦点与SSE时序、真实PDF/模型/OCR/用户库、外部PG/MySQL、跨平台或完整npm生命周期；A未覆盖I/O失败、暂停/重译，B只测明确未提交的切换失败，不外推回包丢失的未知提交。Leader只独立核证与编排，没有改业务/版本/CHANGELOG、代跑测试或操作发布。A原guard已释放，retry1与B各自精确释放并留独立读回；完成远端账本核验后Leader释放本人的最后槽，终态确认本轮三执行槽及Leader均不存在，不触及他轮guard/claim/merge-lock/workspace。证据根 `C:/Users/15146/loop/dsh-paper-workbench/open-20261207T173046Z/`，完整封存包及审计原件附父事项413。


## 2026-12-08 02:30 +08 Open88 · 1 NEW_FINDING / 1 NO_NEW_FINDING / Issue #183

| Fingerprint | 状态 | 关联 | 有限根因与直接证据 |
| --- | --- | --- | --- |
| `reader-study-note-mutation-stale-response-cross-paper` | REPORTED / P2 | [#183](https://github.com/qianxi-00/dsh-paper-workbench/issues/183) | 新建/删除A研读笔记已提交，成功回包晚于打开B，`renderNotesPane`两处await后无论文id/openSeq校验，直接覆盖`state.studyNotes`，使B显示A列表或空态；A→B→A也覆盖新打开代次。SQLite/JSON共118PASS/10FAIL，16暖冷进程；B数据始终保留，重开恢复，不外推跨篇持久化污染。 |

- **固定基线与身份**：round `open-20261207T1830Z`，父事项418「Open88 固定 dev 双路巡检与去重账本」，Leader chat `c3406528-48cb-451d-b74c-6c779860e029`。唯一动态基线 `dev@7ce8fdd2c443d769e3b86a684ce82ef0b06ee6a3`，tree `472ce3703e094319b4cddbca9546030f653973cc`。主checkout实际HEAD为564da282，未切换或修改；两路使用固定Git对象的独立archive快照，各自源码前后229/229匹配。专属Bot原生新chat A=`b7b45d35-47fe-4758-b479-e709235ca6c3`、B=`5daada39-4de7-425b-aef4-0e02954b91ae`；显式codex / xingchiapi/gpt-6.1-sol / xhigh，实际turn_context及Orca agent原件均已封存。无裸worker、嵌套subagent或业务代码改动。
- **并发与交付**：Leader初次守卫3/6；A/B逐一预留后最高6/6，均通过后派发。A question=`msg_fe4d2c20dde8`，B question=`msg_0a50201c3a63`，正式结果已收齐；贡献事项421/A和419/B均done。Leader派发后释放、收齐复核时重入3/6。本路唯一保留槽`open88-a-c340`和`open88-b-c340`均已各自释放并读回缺席，不释放他人槽；Leader收口释放单列回执。无角色INCOMPLETE、无新会话重试、无needs_you、无跨chat前序回邮等待链。
- **A：NO_NEW_FINDING / fingerprint=null**：原公开`conv.create/list/attach/detach/remove`及真实paperContext/store，覆盖同名顺序/8并发、两个store模块共享队列、40附件计数、明确读写失败恢复、对话移除后迟到上传及scope提示。暖110PASS、独立冷61PASS、原版conv专项69PASS，共**240PASS/0FAIL/0SKIP/0最终fixtureErrors**；冷PID32544核对54个附件字节和registry。没有候选、不记录占位指纹。初次Windows绝对路径ESM导入错误及封存空输出文件读取问题均作为证据工具错误保留，不计产品失败。未验真实DSH/浏览器上传、原生模型/OCR/Vault/外部DB、跨进程同时写、真实满盘/断电、unlink权限、40MB字节边界、文件落盘后registry提交失败补偿及临时文件清理，未运行完整npm test。
- **A证据复核**：`C:/Users/15146/loop/dsh-paper-workbench/open-20261207T1830Z/a/`，REPORT/result/prepare/run/probe/seal/原始日志与压缩包挂贡献事项421。Leader逐项核对manifest内**331文件/15,139,708 bytes**和ZIP内**334条目**，路径/字节数/SHA256零差异；manifest SHA256=`f92276481364221e21a5a940a562c2378fe74052cf3689eda7f8063aee849ac9`。另独立用固定Git对象重算快照229个blob，229匹配。
- **B：NEW_FINDING / P2**：原完整app与仓库DOM/VM夹具执行真实新建/删除按钮，经真实studyNotes RPC/store，SQLite和JSON各正常、迟到保存、迟到删除、A→B→A四类。合计**118PASS/10FAIL/0SKIP/0fixtureErrors**，16业务进程含8独立冷读；6异常暖进程exit1，2正常暖进程及8冷进程exit0，wrapper exit1仅表示检测到未修复问题。迟到成功响应覆盖`state.studyNotes`和可见卡片，B真实记录及A原操作正确，重开恢复。ABA较新笔记经真实API创建，限定用于代次验证，不称第二浏览器点击流程。未验真实浏览器/DSH、PG/MySQL、其他OS/Node、真实PDF/OCR/模型、迟到失败响应或同打开代次并发。源码位置固定`assets/app/app.js:4816–4822、4854–4856`。
- **B证据复核**：同根`b/`，REPORT/result/prepare/run-notes/notes-flow/原始run-ql1lYn/和压缩包挂贡献事项419。Leader逐项核对**210文件/13,856,057 bytes**及ZIP内**208条目**，路径/字节数/SHA256零差异；manifest SHA256=`7e91bbe7180d817ea67fc04d351cff830426ec72e6cdeff4fdaa5498fc3b32a4`。固定Git对象独立比对快照229/229匹配，运行前后源码身份材料保留。没有将未修复探针当作修复验收PASS。
- **全量去重与建单**：起始与轮末Leader全分页均73业务Issue/109PR/85评论；初始29OPEN/44CLOSED，其中36CLOSED+fixed-in-dev，needs-human=0。显式核对#78全部七项、#87、重复关闭#122、最新#182以及双分支四份记忆，轮末开放PR由13变12。最近#87/PR101已修富标注annotations与浮窗，本次独立studyNotes按钮未接入其保护；#103C是存储迁移并发、#114B是导出读取错误，均不重报。先前串行笔记测试明确未覆盖本回包时序。`v4 dedupe`返回duplicate:false后登记指纹；远端完整Issue再次查marker/指纹无匹配，仅Leader创建一次[#183](https://github.com/qianxi-00/dsh-paper-workbench/issues/183)，直接解析成功stdout URL并按183点读核验，未凭列表延迟重复create。Issue含实际复现/正对照/源码链接/SQLite与JSON断言表/差异说明/完整验收清单及未验范围。
- **轮末漂移检查**：最新`origin/dev@cd05a45212f142196fdffc1dd2aa6b166605461d`已合入独立修复；相对固定基线仅arxiv、其专项及LESSONS变化，app.js、store.js、db.js、db-backend.js、index.js、test-reader-bridge.mjs六条本次路径diff为空。所有动态结果仍绑定固定7ce8fdd2，不宣称在新SHA重跑。原始差异与GitHub终态回执归档。
- **账本/每日汇总**：最近每日账本#158于2026-12-06T10:28:00Z合入，已满24h且本轮有新内容；复用唯一开放[#173](https://github.com/qianxi-00/dsh-paper-workbench/pull/173)，不重复建PR。仅向固定agent/loop-memory的本文件追加，按最新远端内容blob SHA比较更新并逐字节保留历史前缀；由既有每日汇总事项374和日常Close队列负责合入，串行互斥仅merge-lock，不制造跨chat依赖。本轮推进PR173 head后旧QA/旧CI不适用，需新head独立QA及六项CI。两分支既有LESSONS最高Seen2，无Seen≥3晋升项；本轮不覆写LESSONS。


## 2026-12-08 03:30 +08 Open89 · 1 NEW_FINDING / 1 NO_NEW_FINDING / Issue #184

| Fingerprint | 状态 | 关联 | 有限根因与直接证据 |
| --- | --- | --- | --- |
| `paper-read-mixed-native-pages-suppress-cached-ocr-fallback` | REPORTED / P2 | [#184](https://github.com/qianxi-00/dsh-paper-workbench/issues/184) | `paper_read`批量中任一页有原生文本就不再读取其他页已有的OCR；混合PDF各单页可读而range/all/default漏扫描页且返回成功。两种混合页序共74PASS/6FAIL/0SKIP/0夹具错误，真实工具/API/store/Python桥；源PDF/OCR字节未变。 |

- **基线与编排**：round `open-20261207T193047Z`，父事项424「Open89：双路巡检、全量去重与滚动账本同步」，Leader chat `ebb61219-667e-4e5d-adf7-07bf6d022090`。唯一动态基线 `dev@cd05a45212f142196fdffc1dd2aa6b166605461d`，tree `e6ff651e173f29d1a5499ebbb1b4b09f8bd01c57`，轮末dev未漂移。输入滚动分支 `eced4fe43687bf7dbdb89022510332d2fa7e39af`；双分支账本/LESSONS均封存。Leader只编排、核证和记账，没有业务改动、代跑测试或操作发布。
- **专属新chat与自动恢复**：A原chat `8535b6c7-8c84-4d01-8c8a-2da0ec82da96`中断，原错误 `Codex stopped this response after a safety check. Review your request and send again.`；其回收站静态假设未复现、不计发现。释放原A槽后新开retry1 chat `7301aac2-b9b7-40c6-86c6-5491e5b3763a`，独立从普通读取路径完成本单；未弹needs-you。B新chat `b4bad8ac-28a1-4d67-bb0a-d80aba9395a0`并行完成。原A、retry1、B的实际原生turn_context均为`codex / xingchiapi/gpt-6.1-sol / xhigh`，正式question回合亦核验；无子agent/裸worker。每次启动先guard，采样峰值6/6；其他轮次的交接槽由所属Leader核实释放，本轮未擅动。
- **A发现与原始结果**：贡献事项425已done。固定`lib/tools.js:203–206`按整批body决定是否回退OCR，`:214`仍列出全请求页；各单页、纯文本、纯扫描正对照通过。两种混合页序×range/all/default六条缺页断言属于同一根因。真实createTools/createApi/store/Python桥，四份有效合成PDF，OCR内容由合成的已完成缓存预置；最终80业务断言74PASS/6FAIL/0SKIP/0fixtureErrors，业务与wrapper均exit1。原版test-tools自报27PASS/0FAIL/exit0，其中1PASS实际为外网跳过，另有Obsidian SKIP，不记作真实外网/Vault通过。前次同74/6仅作重确认，不累计覆盖；封存工具的早期错误单列、不计产品失败。
- **A独立核证**：证据根`C:/Users/15146/loop/dsh-paper-workbench/open-20261207T193047Z/a-retry1/`。Leader核对manifest **373文件/19,812,080 bytes**、ZIP **374条目**，路径/长度/SHA256零差异；manifest SHA256=`682c7aa4ea45cc9f590b49566e1b172f8446df80398d544d16efe424903defa5`，ZIP SHA256=`0c6f1ffacabd39a13b8f377ea49025998ee7ca36468d67b2b0e675a2c170be58`。脚本、原stdout/stderr/exit、合成PDF/OCR和报告附事项425。运行前后源码各229/229一致，Leader另对固定Git对象独立核对229/229；原生session `01a25204-3273-7aa3-8554-b1417f4f941d`预检与正式上下文均xhigh。
- **B限定无新增**：贡献事项426已done，fingerprint=null；原版完整app在原DOM/VM夹具检查在线检索/订阅分页、跨批去重、cursor查询绑定、追加失败重试、旧成功/错误/清空回包归属、部分失败提示和视图内存隔离，最终62PASS/0FAIL/0SKIP/0fixtureErrors。早期数组展开错误与9条夹具误判单列，未计产品失败或最终覆盖。真实浏览器/后端/上游未验。Leader核对 **289文件/11,082,273 bytes**、ZIP **291条目**零差异；manifest SHA256=`f04754c115f985a652414c47addc3516e8314fe5dea0ccd81b96b05716609e66`，源码前后及Leader独立Git核对各229/229一致。原件在同根`b/`及事项426。
- **全量去重与唯一建单**：起始与建单前均全分页74业务Issue/109全状态PR/85评论，其中37张CLOSED+fixed-in-dev、needs-human=0；含#78全部七项、#87、#182/#183及双分支四份记忆。#58/PR63是paper_doc限额前提取，#7是多批归档身份，#98是换源缓存身份，#114是归档读取错误，均非本次普通批量paper_read的来源选择。指纹/同根因检索0匹配，v4 dedupe首次返回duplicate:false。仅Leader单次创建[#184](https://github.com/qianxi-00/dsh-paper-workbench/issues/184)，从create stdout直接解析URL并点读全文核验；Issue含固定源码/文档、实际脚本原文、正对照、断言表、验收清单和未验范围，未因列表延迟重复建单。旧单与在途PR不重复派工。
- **滚动账本与日更**：仅向固定`agent/loop-memory`本文件追加，按最新远端blob SHA更新并逐字节保留历史前缀。最近每日账本#158于2026-12-06T10:28:00Z合入，已满24h；复用唯一开放[#173](https://github.com/qianxi-00/dsh-paper-workbench/pull/173)（`agent/loop-memory → dev`），不另建日更PR，合入归每日汇总事项374和Close队列。新head需独立QA及六项CI，旧结论不替代；串行互斥仅merge-lock，不建立跨chat回邮等待链。双分支LESSONS最高Seen2，无Seen≥3晋升项，本轮不覆写LESSONS。
- **未验与守卫**：未验真实DSH/浏览器/模型、真实OCR质量、复杂大型PDF、外部DB、跨平台、OCR换源及无OCR混合页，不外推paper_doc/explain或整应用；未跑完整npm生命周期。所有运行数据隔离，Node网络接口观测0次仅限已监测接口。A原槽、retry1槽及B槽已分别释放且精确读回不存在；Leader在远端账本核验后释放本人的最后槽，终态以父事项424所附读回为准，不触及其他轮次的槽/claim/merge-lock/workspace。

<!-- loop-open:open-20261207T2030Z -->

## 2026-12-08 04:30 +08 Open90 · 2 NO_NEW_FINDING

- **固定基线与调度**：round `open-20261207T2030Z`，Leader chat `c48dcd7d-9cca-4c48-b284-bed9a97aa29e`，父事项430。唯一业务基线为 `dev@aa598701d3e64d70f4986a40cec6f7749cb4fdd4`，tree `2a741736c2fec43970806347b41a3ffcf1618e53`；轮末 `origin/dev` 仍为该SHA，主checkout仍为 `564da282fe66aec80776846fece5e7f898900dc3` 且干净。全分页轮末快照为75张业务Issue（38张CLOSED+fixed-in-dev、0 needs-human）、109张全状态PR（11张OPEN）。完整读取 `#78` 七项、`#87`、近期关闭的 `fixed-in-dev`、`#182/#183/#184` 及双分支 `open-ledger.md`/`LESSONS.md`，未发现可新报指纹。
- **专属会话与并发**：open-a 新chat `d53c5164-cd4c-4261-b6bd-1376477a5f72`、open-b 新chat `49f5d309-fc39-444f-8b8b-92701462bc2a`，均在对应专属Bot folder显式启动；Leader独立核验正式 `turn_context` 均为 `codex / xingchiapi/gpt-6.1-sol / xhigh`，没有裸worker、嵌套subagent或 `needs_you`。本轮Leader及两路预留峰值4/6；A/B的 `open90-a-reserved` / `open90-b-reserved` 均由所属Bot精确释放并读回消失。Leader仅重入自己的收口guard，其他轮次guard、claim、checkpoint、merge-lock和worktree未触碰。
- **A · NO_NEW_FINDING / fingerprint=null**：限定目录元数据变化、文档缓存、`paper_doc` 按节/按页读取及保存失败重试；SQLite与JSON各执行main17+cold4，合计 **42 PASS / 0 FAIL / 0 SKIP / 0 fixtureErrors**，业务进程与包装器均exit0。真实 `createApi/doc/store/tools` 调用链未改写；合成ENOSPC提交失败保留旧文档并返回stale，解除条件后普通读取恢复，新进程读回一致。证据根 `C:/Users/15146/loop/dsh-paper-workbench/open90-20261207T2030Z/a/`，报告 `a/REPORT.md`、结果 `a/result.json`，可运行 `node C:/Users/15146/loop/dsh-paper-workbench/open90-20261207T2030Z/a/run.mjs`，原始输出在 `a/run-hB53dU/`。230/230固定Git源码文件前后匹配，原主仓HEAD/status保持不变；未验实际PDF提取、outline刷新、浏览器/DSH、真实模型/OCR/Vault/外部DB、OS容量故障、崩溃恢复、跨进程竞争及完整npm/CI。
- **B · NO_NEW_FINDING / fingerprint=null**：限定标签/次级分类搜索、搜索临时分组与普通展开状态隔离、分类移动/清空及多选身份；最终暖进程50 + 独立Node冷读10，合计 **60 PASS / 0 FAIL / 0 SKIP / 0最终fixtureErrors**，业务与runner均exit0。完整未修改 `app.js` 与原DOM/VM夹具接真实隔离API/store；中间两次夹具错误、一条错误预期（移动分类会展开目标分组）及准备期工具错误单列，不计产品结论。证据根 `C:/Users/15146/loop/dsh-paper-workbench/open90-20261207T2030Z/b/`，报告 `b/REPORT.md`、结果 `b/result.json`，可运行 `node C:/Users/15146/loop/dsh-paper-workbench/open90-20261207T2030Z/b/run.mjs`，原始最终运行在 `b/run-NGMjSW/`；manifest 330条目独立校验零差异，230/230固定Git源码匹配。未验真实浏览器/DSH焦点与事件、普通PDF阅读、真实OCR/模型/Vault/外部DB、传输/磁盘故障、并发/ABA及完整npm/CI。
- **去重与建单**：A/B均为 `NO_NEW_FINDING`，`fingerprint=null`，本轮新增Issue 0、新fingerprint 0；不创建Issue、不写 `LESSONS.md`，两支LESSONS最高明确 `Seen=2`，无晋升项。已核对既有修复、在途PR、`needs-human`、不可复现与重复范围，不把限制范围外推为全应用通过。动态结果均绑定固定 `aa598701`，不以轮末任何潜在漂移替代。
- **滚动账本与每日PR**：仅向固定 `agent/loop-memory` 的本文件追加，保留全部旧字节前缀；上次每日账本PR #158已于 `2026-12-06T10:28:00Z` 合入，已有唯一开放每日汇总 [PR #173](https://github.com/qianxi-00/dsh-paper-workbench/pull/173)，本轮复用、不另建PR。新提交会改变PR #173 head，旧head的QA/六项CI不适用于新head，后续由Close队列按独立QA、六项CI与 `merge-lock` 收口；本轮不修改业务源码、版本号或CHANGELOG。证据与原始日志保存在 `C:/Users/15146/loop/dsh-paper-workbench/open90-20261207T2030Z/`。

<!-- loop-open:open-20261207T213049Z -->

## 2026-12-08 05:30 +08 Open91 · 1 NEW_FINDING / 1 NO_NEW_FINDING / Issue #185

| Fingerprint | 状态 | 关联 | 有限根因与直接证据 |
| --- | --- | --- | --- |
| `trash-purge-db-cleanup-failure-reports-success-and-retains-exportable-data` | REPORTED / P2 | [#185](https://github.com/qianxi-00/dsh-paper-workbench/issues/185) | 回收站彻底删除先移除文件目录，再吞掉数据库清理失败，仍提示完整成功；独立冷读与全库备份残留译文/研读笔记，重试已无法取得原条目ID。JSON/SQLite正常及故障对照共90PASS/12FAIL/0SKIP/0最终fixtureErrors。 |

- **固定基线与调度**：round `open-20261207T213049Z`，Leader chat `e0001fa3-6a9f-44cd-b700-cc4db75dbb9d`，父事项434；唯一业务基线 `dev@aa598701d3e64d70f4986a40cec6f7749cb4fdd4`，tree `2a741736c2fec43970806347b41a3ffcf1618e53`。A新chat `911977b2-86ea-4463-b63b-b151a0d0607c`，B新chat `7dee4ddf-7c6c-46d8-9f4a-951e1d80608d`；预检及正式turn_context均指定 `codex / xingchiapi/gpt-6.1-sol / xhigh`，无subagent/裸worker；采样峰值6/6。贡献事项A435/B437均done，正式question结果已收齐，无INCOMPLETE重试或needs-you。
- **A限定无新增**：`conv.create/list/attach → paperContext.mutate → store.attachToConversation → writeJsonAtomic`，正常上传、清单临时写ENOSPC、最终rename EACCES各执行首次/独立冷读/普通重试/再次冷读；12进程144PASS，原版test-conv另69PASS，合计213PASS/0FAIL/0SKIP/0最终fixtureErrors。API失败如实拒绝，原清单与已有/邻居字节保持；恢复重试登记boundary (2).txt且冷读一致。失败留下42字节未登记文件，rename失败另有临时清单残留；仅记录清理限制，未验证持续阻塞、虚假成功或已登记数据损失，不升候选，fingerprint=null。首轮ESM路径错误原件及未采集准确退出码的限制保留，不计产品断言。
- **A证据复核**：230个固定blob前后匹配；Leader独立复算361份清单文件及362 ZIP条目，路径/bytes/SHA256零差异。manifest SHA256=`5de0af610e6d6b2ee7fca4351b00727fa544d986964c9e34ee77db117c238880`，ZIP SHA256=`d482c69fa8b07b4093e4d287117c539969630c1e1c9aeea5ba006c3327af83df`。报告、可运行run.mjs、原stdout/stderr/exit、机器结果与完整去重材料挂贡献事项435，Leader复核挂父事项434。
- **B新发现与范围**：原完整app在原DOM/VM平台执行真实彻底删除按钮，经createApi/store及本地引擎。SQLite独立连接BEGIN IMMEDIATE写锁、JSON临时写目标被空目录占用，均在目录删除后触发实际数据库提交失败；接口仍removed:true、UI已彻底删除。解除条件后的独立Node进程仍读取合成译文/研读笔记，db.export({})包含目标；原name重试id为空且残留不清。8业务进程90PASS/12FAIL/0SKIP/0最终fixtureErrors，4正常exit0、4故障exit1、runner exit1表示检出未修复行为。首轮ESM错误与第二轮structuredClone夹具缺失均保留，未计最终覆盖。根因固定store.js:992–1004，RPC index.js:2516，UI app.js:7884；区别于移入、恢复及导出读取失败旧单。
- **B证据复核**：Leader独立复算171份证据清单文件零差异，manifest SHA256=`ecdd094ae915be5d1a01eef718fb357895ab6c41440bf23ef4b36a7443d2fd48`；另按固定Git树独立重算230/230源码blob、SHA256与bytes全部一致。报告、可运行run.mjs、逐进程原件、断言与结果及source-manifest挂贡献事项437，Leader审计挂父事项434。动态残留范围仅译文和研读笔记，不外推批注/日志/自检。
- **全量去重与唯一建单**：开轮75业务Issue/109全状态PR/86评论，38CLOSED+fixed-in-dev、0 needs-human、11开放PR；建单前再次全分页为75业务Issue、39CLOSED+fixed-in-dev、10开放PR（#46/#150已由所属Close收口），且双分支ledger/LESSONS仍无本指纹。完整核对#78七项、关闭#87、#39/#48、#124/#139、#171、#129、#114及#32/#159，不拆旧单。Leader仅创建一次[#185](https://github.com/qianxi-00/dsh-paper-workbench/issues/185)，从stdout解析URL并点读全文核对，v4 dedupe登记duplicate:false且绑定185；Issue含完整步骤、正常对照、源码、断言表、验收清单和未验范围。
- **漂移、教训与未验**：轮末origin/dev=`0527b97832f0be8dada6d0cf6f657f5900371625`，相对固定基线仅native slot修复及LESSONS等四路径变化，本次store/index/db-backend/app/DOM夹具无差异；所有动态结论仍绑定旧固定SHA。两支LESSONS明确38/31条、最高Seen2，无Seen>=3晋升项，不改LESSONS。未验真实DSH/浏览器下载、真实磁盘/权限/崩溃恢复、多宿主竞争、40MB上传、模型/OCR/真实文库/Vault/外部DB、跨平台或完整npm生命周期。
- **滚动账本与守卫收口**：仅追加本文件至固定agent/loop-memory，使用最新blob SHA比较更新，历史前缀与远端全文读回核验；上次每日账本#158于2026-12-06T10:28:00Z合入，已满24h，复用唯一开放每日汇总[PR #173](https://github.com/qianxi-00/dsh-paper-workbench/pull/173)，不另建PR。新head仍需Close队列独立QA、六项CI与merge-lock，旧head验证不适用，不建立跨chat回邮等待链。两路唯一守卫已各自释放且回读不存在，Leader远端核验后仅释放自身；不触碰其他轮次的guard、claim、checkpoint、merge-lock或工作区。最终账本提交与释放读回见父事项434。

<!-- loop-open:open-20261207T223049Z -->

## 2026-12-08 06:30 +08 Open92 · 2 NEW_FINDING / 合并 Issue #186

| Fingerprint | 状态 | 关联 | 有限根因与直接证据 |
| --- | --- | --- | --- |
| `settings-config-read-failure-caches-defaults-and-overwrites-saved-config` | REPORTED / P2 | [#186 A](https://github.com/qianxi-00/dsh-paper-workbench/issues/186) | 既存 config.json 首次读取 EIO/EACCES 被当作合法默认值并发布共享缓存，恢复读取条件后仍返回默认值；无关缩放保存将既有配置持久覆盖。正常/故障独立 seed/main/cold 共38PASS/16FAIL/0SKIP/0fixtureErrors。 |
| `standalone-online-study-entry-reports-draft-insert-without-writing` | REPORTED / P2 | [#186 B](https://github.com/qianxi-00/dsh-paper-workbench/issues/186) | 独立直开 /app 在线检索“让 agent 读/问文献库”仅向自身发 insert-prompt 且显示成功，内置草稿及输入框不变；本地/会话两模式含已有/空草稿共72PASS/6FAIL/0SKIP/0最终fixtureErrors。 |

- **固定基线与调度**：round `open-20261207T223049Z`，Leader chat `a1adc23a-74a2-4cb5-8a34-c5e0d15bb2e0`，父事项439；唯一业务基线 `dev@aa598701d3e64d70f4986a40cec6f7749cb4fdd4`、tree `2a741736c2fec43970806347b41a3ffcf1618e53`，基线CI 47907326575六项成功。A新chat `bd1798f5-bc3b-45c1-ae58-d7d73e1ee7e8`，B新chat `473b8b1e-78ad-43f2-9184-d70c030bed4c`；Leader核验预检及正式turn_context均为 `codex / xingchiapi/gpt-6.1-sol / xhigh`，无subagent/裸worker，采样并发未超过6。开轮临时容量顺延判断在账本变更前被重新核验的双路派发取代；贡献事项440/441均done，无INCOMPLETE重试或needs-you。
- **A已证范围**：真实createApi→settings→store，仅首次配置读取合成一次EIO/EACCES；缓存从storage=copy、concurrency=23、Vault启用变为link/10/禁用，doctor据错误缓存报“用户已关闭”；仅保存ui.zoom后新进程读回仍被覆盖。9业务进程38PASS/16FAIL，16失败仅属本根因；原doctor73、config-concurrency18专项另全通过，不代表本项已修复。固定定位store.js:180/183/191/202/207、doctor.js:121/125。原始运行a/run-GsVIaj、result与run/probe封存；未修改源码或为失败放宽断言。
- **B已证范围**：完整未改app.js配原仓DOM/VM平台；直接页parent=self，手工输入对照更新draft，但两个快捷入口的insertGeneralPrompt仅发送旧消息并toast成功，无接收更新草稿；本地/会话模式共6失败属同根因。原生paper-ask/general及宿主确认对照、25项10/10/5分页、cursor/重复合并/清空/切查询/迟到回包均通过，最终72PASS/6FAIL。首轮两处夹具错误保留在run-BicBny和run-first原件，最终run-OxUCQ5无fixtureErrors；问笔记库共享路径仅列修复验收，未声称动态覆盖。定位app.js:6415/6455/7046–7049及275–293、5001–5068；docs/v8-native-session.md说明直开保留内置会话。
- **Leader证据核证**：A清单377文件/25,919,743bytes，原件及ZIP逐项零差异；ZIP440条目为379文件+61目录，仅多两份清单/自验。A manifest SHA256=bb5efd1075c6f401a15b169950a7af50ee02de78619814f814c8d819af9cb9c8。B清单321文件/12,354,580bytes含最终REPORT，逐项零差异；manifest SHA256=10e0e639bc9f4dc4d643e0d3b5c6bfc623d46abba73208b2221afe550ffbdb62，另独立按Git对象重算230/230源码blob无差异。报告、原始stdout/stderr/exit、首轮原件、清单、固定源码及复核挂贡献事项与父事项；Leader未代跑业务/完整测试。
- **全量去重与唯一建单**：开轮75业务Issue、109全状态PR、86评论，38CLOSED+fixed-in-dev/0needs-human/11开放PR；收口完整分页为76业务Issue、109全状态PR、86评论，39CLOSED+fixed-in-dev/0needs-human/10开放PR，已纳入Open91新增#185及#46/#150收口。双分支ledger/LESSONS、#78七项、关闭#87和全部开放PR均核对；A区别#8/#109/#126/#131/#161，B区别#117/#145/#176/#182，开放#163仅OCR草稿。两指纹v4首次duplicate:false，仅Leader新建一次[#186](https://github.com/qianxi-00/dsh-paper-workbench/issues/186)，正文读回逐字一致并用v4锁把两记录绑定186；正文内联四份原始脚本、固定源码准备步骤、完整独立验收和未验边界。
- **漂移与边界**：收口dev=`0527b97832f0be8dada6d0cf6f657f5900371625`仅新增原生槽位修复/夹具测试/教训，两项业务路径未变；动态结论仍绑定旧固定SHA。两支LESSONS最高明确Seen2，无Seen≥3晋升。未验真实OS权限/设备故障、崩溃恢复、多进程竞争、真实浏览器/DSH消息与焦点、真实模型/OCR/文库/Vault/外部DB、跨平台及完整npm/CI；A仅合成普通配置覆盖，B仅合成直开平台消息/DOM，不外推真实论文或凭据损失。
- **滚动账本与守卫收口**：仅向固定agent/loop-memory的本文件追加，取最新blob SHA比较更新并核对历史字节前缀、全文和唯一轮次标记，保留Open91及其他历史原文。上次每日账本#158于2026-12-06T10:28:00Z合入，已满24h，复用唯一开放每日汇总[PR #173](https://github.com/qianxi-00/dsh-paper-workbench/pull/173)，不另建PR。当前新head须由Close队列独立QA、六项CI、merge-lock，不沿用旧head检查。A/B守卫已由所属Bot精确释放读回不存在；Leader在同步后仅释放自身并读回，不触碰其他轮次guard/claim/checkpoint/merge-lock/worktree。最终提交与释放记录见父事项439及证据根 `C:/Users/15146/loop/dsh-paper-workbench/open-20261207T223049Z/`。

<!-- loop-open:open-20261207T233000Z -->

## 2026-12-08 07:30 +08 Open93 · 2 NO_NEW_FINDING

- **固定基线与调度**：round `open-20261207T233000Z`，Leader chat `b0bb3d84-2c4a-4ba7-859d-1f42286f1d40`，父事项443；唯一业务基线为 `dev@0527b97832f0be8dada6d0cf6f657f5900371625`，tree `2b0ee8e035c5282fca5dfaca8c14b0d25e557d34`。两路专属新chat为 A `26a22f38-bc30-4235-948b-86681debb6aa`、B `e1a905f8-567f-4aec-afc6-2b3e82f54c20`；正式 turn_context 均核为 `codex / xingchiapi/gpt-6.1-sol / xhigh`，无子agent/worker。Leader 与两路 guard 均按固定 round 预检，采样峰值6/6；没有业务源码、版本号或 CHANGELOG 修改。
- **A · NO_NEW_FINDING / fingerprint=null**：阅读排版四种模式保存后 A→B→A、同源重开及新 Node 空缓存恢复，固定完整 app 与真实隔离 ui RPC/文件队列执行 **132 PASS / 0 FAIL / 0 SKIP / 0 fixtureErrors**；8个业务进程和 runner 均 exit0，固定源码231/231文件前后匹配。报告和可复跑入口在 `open-20261207T233000Z/a/REPORT.md`、`a/run.mjs`，原始结果在 `a/result.json` 及 `a/run-SyJwzv/`。
- **B · NO_NEW_FINDING / fingerprint=null**：阅读状态圆点经标签搜索、折叠/展开、分类移动、重开和重新挂载后的显示一致性，固定完整 app 与真实隔离 library/ui RPC/store 执行暖35 + 冷4，合计 **39 PASS / 0 FAIL / 0 SKIP / 0最终fixtureErrors**；两业务进程和 runner 均 exit0，固定源码231/231文件前后匹配。两次早期夹具问题（含错误预期）及初始空状态文件缺失已单列，未计入产品结论；报告和可复跑入口在 `open-20261207T233000Z/b/REPORT.md`、`b/run.mjs`，原始结果在 `b/result.json` 及 `b/run-wTMm5T/`。
- **全量去重与教训**：冻结快照为76张全状态Issue、109张全状态PR，其中39张CLOSED/fixed-in-dev、0 needs-human、10张开放PR；双支 ledger/LESSONS、#78七项、关闭#87、近期修复和开放PR均已核对。两路均无可登记候选，不创建Issue、PR或占位指纹；本轮不改 `LESSONS.md`，既有最高Seen仍未达到晋升阈值。
- **账本与守卫收口**：仅向固定 `agent/loop-memory` 追加本轮记录，保留历史前缀；最近每日账本为已开放的 [PR #173](https://github.com/qianxi-00/dsh-paper-workbench/pull/173)，复用该PR，不另建日更PR，新增head需由Close队列按独立QA、六项CI和 `merge-lock` 重新核验。A/B 的 `open93-a-0527b978` / `open93-b-0527b978` 均已精确释放并读回不存在；Leader在远端账本核验后释放自身guard，不触碰其他轮次的guard、claim、checkpoint、merge-lock或worktree。证据根为 `C:/Users/15146/loop/dsh-paper-workbench/open-20261207T233000Z/`。
- **覆盖边界**：仅Windows/Node24合成目录及DOM/VM语义；A使用确定性400ms保存回调，B未验CSS颜色像素。未验真实浏览器/DSH、PDF/用户库、模型/OCR/Vault、外部数据库、快速连续保存、故障/崩溃或完整npm/CI。本轮结论不代表整个应用通过验收。
- **轮末复核**：最新全状态快照77张Issue、39张CLOSED/fixed-in-dev、0 needs-human、109张PR/10张开放；含Open92新单#186。Leader独立逐文件复算A317份与B289份清单的长度/SHA256零差异，从原始断言复算132+39=171 PASS、0 FAIL、0 SKIP，10业务进程均exit0。两路贡献事项444/445均Done。

<!-- loop-open:open-20261208T023018Z -->

## 2026-12-08 10:30 +08 Open96 · DEFERRED_CAPACITY

- **固定基线**：round open-20261208T023018Z，Leader chat 60b6ed2a-e0cb-460e-a26d-7233d429b85f，父事项457。固定 origin/dev@0527b97832f0be8dada6d0cf6f657f5900371625，tree 2b0ee8e035c5282fca5dfaca8c14b0d25e557d34；2026-12-08T02:37:15Z 完成远端事实快照。四份记忆文件来自该 dev 与 agent/loop-memory@8984e1ccedb13b639e04fbf94374d4eb2d9609a5。
- **容量裁决**：Leader 入场及 02:40Z 复核均为5/6，仅余1槽，不足同时预留两路。本轮 open-a、open-b 均为 DEFERRED_CAPACITY，未启动新巡检、未提交候选或占位 fingerprint，新增 Issue 0；此结论不等于巡检无新增。Open94 B、Open95 A/B 与 Close97 QA 属既有任务，保留原槽和原协调者；不重复派工，不释放其他轮次槽位。
- **全量去重范围**：全分页77张业务 Issue，其中30张OPEN、39张CLOSED且带fixed-in-dev、0 needs-human；10张开放PR，其中9张指向dev。已纳入开放 #78 七项、关闭 #87、近期修复及双分支 open-ledger.md / LESSONS.md。无本轮候选，不调用占位去重或凑单。两支 LESSONS 分别38/31条明确Seen记录，最高均为2，无Seen>=3晋升项。
- **滚动账本**：仅向固定agent/loop-memory追加本轮记录，按最新远端文件blob SHA比较更新，保留全部历史字节并读回核验。最近每日账本 #158 于2026-12-06T10:28:00Z合入，已超过24h；已有唯一开放每日汇总 PR #173（https://github.com/qianxi-00/dsh-paper-workbench/pull/173），继续复用，不另建PR。新head需要由Close队列重新完成独立QA、六项CI与merge-lock；旧head结论不适用。
- **边界与收口**：本轮只做状态、去重材料与账本管理，未执行产品测试，不作功能通过断言；没有业务源码、版本号或CHANGELOG修改。远端核验后仅释放本轮Leader guard，本轮未创建worker guard；其他claims/checkpoints/locks/workspaces不动。原始快照、容量证据及最终读回保存在 C:/Users/15146/loop/dsh-paper-workbench/open-20261208T023018Z/，最终回执挂父事项457。


<!-- loop-open:open-20261208T0030Z -->

## 2026-12-08 11:15 +08 Open94 · 1 NEW_FINDING / 1 NO_NEW_FINDING / Issue #187

| Fingerprint | 状态 | 关联 | 有限根因与直接证据 |
| --- | --- | --- | --- |
| `standalone-first-send-conversation-create-rejection-clears-draft` | REPORTED / P2 | [#187](https://github.com/qianxi-00/dsh-paper-workbench/issues/187) | 独立会话页首次发送时，按钮与Enter均先清空未提交草稿；首次 `conv.create` 写入提交前失败后没有用户气泡，隔离文件原字节不变且冷进程仍无会话，用户必须重输。正常创建两输入路径及已有会话 `session.ask` 失败对照均可恢复。完整应用+HTTP/API/store隔离存储，`58 PASS / 4 FAIL / 0 SKIP / 0 fixtureErrors`，独立重复一致。 |

- **轮次与固定身份**：round `open-20261208T0030Z`，Leader chat `6a160fea-f4f5-4584-b850-005bc5223e65`，父事项447。固定业务基线 `dev@0527b97832f0be8dada6d0cf6f657f5900371625`，tree `2b0ee8e035c5282fca5dfaca8c14b0d25e557d34`。A/B各231/231源码blob经Leader独立复算一致。两路最终正式turn_context均核为 `codex / xingchiapi/gpt-6.1-sol / xhigh`，无子agent、裸worker或 `needs-you`。首轮两chat实为 `effort=max`，因此停止并仅作线索；A路另一次会话安全检查中断后显式xhigh重试。参数取证以turn_context为准，不以guard静态spec替代。
- **A · NO_NEW_FINDING / fingerprint=null**：固定网络正文取消/超时及PDF下载恢复有限范围中，原版网络专项5 PASS；正文与下载补充20 PASS / 0 FAIL / 1 SKIP / 0夹具错误。SOCKS5 TCP建连失败分支仍为INCOMPLETE，未扩大成缺陷。报告位于 `C:/Users/15146/AppData/Local/Temp/open94-a-retry1-0527b978/REPORT.md`；A归档286/286项字节与哈希验证通过。
- **B · NEW_FINDING**：固定 `assets/app/app.js` 的 `sendSessionMessage` / `ensureConversation` 调用真实本机HTTP handler、createApi、paperContext、store.createConversation及writeJsonAtomic；只在隔离 `chats.json` rename提交点注入合成ENOSPC。故障时错误可见、0次 `session.ask`、0用户气泡，但textarea和 `state.chat.draft` 均为空；原索引字节不变，独立冷读无会话。解除故障直接空输入不重试，用户重输后可成功创建唯一对话。已有对话 `session.ask` 失败保留气泡。按钮/Enter故障路径每路各14 PASS/2 FAIL；正常每路8 PASS；ask失败对照每路7 PASS；重复结果一致，fixtureErrors=0。Leader重算231/231固定blob。报告：`C:/Users/15146/AppData/Local/Temp/open94-b-xhigh-821a62d2/REPORT.md`。精确锚点：`app.js:8160-8163`首次创建失败返回；`:8219`创建调用；`:8684-8688` Enter清空；`:8707-8710`按钮清空。
- **全量去重与唯一建单**：Leader独立刷新为77张全状态Issue（30 open、39 closed+fixed-in-dev、0 needs-human）、109张全状态PR/10 open、86条Issue评论；双支open-ledger/LESSONS及#78全部7项、关闭#87均纳入。近邻#182/B是已有会话切换 `conv.active` 失败后的清草稿；#117是IME确认误发送；#186/B是不写入快捷研读指令，均与首次创建提交失败不同。仅建[#187](https://github.com/qianxi-00/dsh-paper-workbench/issues/187)，无其它候选建单。
- **账本与教训**：只追加本滚动账本，保留本轮开始后Open95/96已有内容；不改LESSONS.md。最近合入的日更账本PR #158为2026-12-06T10:28Z，已超过24h，复用唯一开放[#173](https://github.com/qianxi-00/dsh-paper-workbench/pull/173)，不新建PR。Open94追加会推进PR173 head，需Close队列对最新head重新执行独立QA、六项CI与merge-lock；现有旧head验证不适用。
- **证据、失败记录与边界**：A完整报告和B报告均列明可复跑入口、原始输出、去重和未验范围。B证据484个文件逐项字节/SHA256归档通过，ZIP SHA256 `8338f46a9e787e702405e50814832242ecb981804312d5c44e810b987ba2ceaa`；A ZIP SHA256 `c9d34ff362493f95f1fcee13f738287b7233bccacf1b0e801b1154bd30b807db`。未验真实浏览器/DSH宿主、真实模型、外部服务、真实磁盘故障、跨平台及完整npm/CI。证据总览与复核在 `C:/Users/15146/loop/dsh-paper-workbench/open94-leader-6a160fea/`。
- **工作区与守卫**：主checkout在轮末检查干净，HEAD `564da282fe66aec80776846fece5e7f898900dc3`；本轮不修改业务源码、版本号或CHANGELOG。A/B贡献事项450/453完成且专属guard精确释放。Leader仅在全部工作完成后释放自己的本轮guard；不触碰Open95/Close97及其它轮次槽位。


<!-- loop-open:open-20261208T0130Z -->

## 2026-12-08 09:30 +08 Open95 · 1 NEW_FINDING / 1 NO_NEW_FINDING / Issue #188

| Fingerprint | 状态 | 关联 | 直接证据与范围 |
| --- | --- | --- | --- |
| `reader-search-next-hit-leaves-overlay-active-row-stale` | REPORTED / P2 | [#188](https://github.com/qianxi-00/dsh-paper-workbench/issues/188) | 对照阅读视图点击文内搜索“下一处”后，内存 active=1、第二段已滚动定位，浮层仍高亮索引0并显示1/2。原 app.js + DOM/VM，2 PASS / 1 FAIL / 0 SKIP / 0最终fixtureErrors，exit1；唯一失败为产品行为。失败用合成命中列表进入原按钮链路，首次真实搜索响应、上一处和标题/原文页分支未动态验证。 |

- **固定基线与身份**：round `open-20261208T0130Z`，Leader chat `86edc53f-8006-4283-a71c-cfae955cac62`，父事项452；两路使用唯一 `dev@0527b97832f0be8dada6d0cf6f657f5900371625`、tree `2b0ee8e035c5282fca5dfaca8c14b0d25e557d34` 的仓外归档。A chat `d016009c-a200-4a6c-8a12-c5d6f7ab9f0e`、正式 question `msg_142cf6558279`；B chat `7be7e7ad-bb1f-45ef-abd5-1688d45465ea`、正式 question `msg_4a7a5c8c06b7`。实际预检/正式 turn_context 为指定 `codex / xingchiapi/gpt-6.1-sol / xhigh`，A第6/23行、B第6/21行，取证在本轮 launch-proof.json 与 dispatch-proof.json。
- **容量与恢复记录**：Leader初入5/6，快照期间其他轮次释放后复核3/6，A/B各预留一槽成功，派发5/6；因此初始容量延期判断被实时容量取代，两路实际均执行。Orca曾短暂 runtime_unavailable，并发出未回邮通知；运行时恢复后原生agent list/read仍确认原会话working，保留原执行者，在同chat补发完成交卷指令，不创建重复会话、不增加槽位或嵌套subagent。没有因此把未完成片段记为发现或通过。
- **A · NO_NEW_FINDING / fingerprint=null**：真实固定 createApi→library.update/list→store.updateMeta/listPapers，对合成论文分类新增、并发移入/改名、单篇改名、清空派生计数及新Node进程冷读做有限核验。分类5 PASS，加原test-store 33 PASS，规范复跑合计38 PASS / 0 FAIL / 0 SKIP / 0 fixtureErrors；runner、暖进程、store进程与冷读均exit0。重跑只补齐stdout/stderr，不重复累计。没有验证独立分类实体CRUD，不将既有#103提交一致性或#179/B迟到列表回包换名再报。
- **B · NEW_FINDING**：原 `assets/app/app.js:7303-7308` 按钮调用 `gotoSearchHit`，`:7230-7233` 更新active，`:7252-7257`仅滚动并flash正文节点；浮层active行和计数依赖renderSearchOverlay，导航未同步可见状态。`search-check.final.stdout` 直接观测stateActive=1、visibleActiveIndex=0、meta=1/2、secondParagraphScrolled=true；关闭、清空、重开、Ctrl+F/Escape对照通过。早期路径、跨VM数组比较和自动关闭预期错误均单列保留，不计为产品失败。动态失败只运行下一处；上一处共享代码是静态依据，真实search.doc响应链和其他分支在Issue中列为独立验收要求，未冒充完整验收。
- **源码与证据核证**：Leader独立复算A的379份文件bytes/SHA256及231个固定blob，零差异；A清单SHA256为`90f4e1e9de9a4e9016ebbd06fc0d22da4482924ed122d493db26b6cbefb2cf6d`。B全部231个blob与固定Git树一致，8份Orca交付附件与原件逐字节一致；Bot的evidence-manifest.json是交付索引，Leader另封836份文件/24,267,047字节的SHA256清单，其SHA256为`5d57f78223ca4e3e42dfdbd001ed761de0a9e9314b9c2aecac44fb9cdaa4dfc0`。未由Leader代跑业务或完整测试。
- **全量去重与唯一建单**：Leader刷新78张全状态业务Issue（30OPEN、40CLOSED/fixed-in-dev、0needs-human）、9张开放PR（8张指向dev）、87条Issue评论，读取开放PR正文和文件、固定/最新dev及最新agent/loop-memory账本与LESSONS，含#78七项、关闭#87、#121/#122、#126/#156/#170/#177及新增#187。#121/B是同篇查询旧回包覆盖，本项为顺序导航可见反馈，不同根因；唯一改app.js的开放PR163只改OCR设置草稿。仅建Issue188，正文含完整原探针、直接观测、去重边界与验收要求；精确URL、全文及bug标签读回一致，v4指纹已原子绑定188，不登记A的占位指纹。
- **最新dev与教训**：收口远端dev已为`3276d4bb731405e1d21c5125a8d8df931af15019`，新增表格质量修复、相关夹具与LESSONS；app.js相对固定基线无差异，不将动态结论改绑新SHA。两分支LESSONS明确Seen记录分别39/31条，最高2，无Seen>=3晋升项；本轮不修改LESSONS、业务代码、版本号或CHANGELOG。主checkout始终干净，实际HEAD前移不作为本轮测试源码。
- **账本、每日汇总与收口**：仅向固定`agent/loop-memory`追加本轮记录，以最新远端文件blob SHA比较更新并核验历史完整前缀和远端全文，保留Open94/Open96等并发追加。最近合入每日账本PR158为2026-12-06T10:28:00Z，超过24h；复用唯一开放每日PR173，不新建PR。新head须由Close按实时队列重新同步dev、独立QA、六项CI和merge-lock，旧head验证不适用，不建立跨chat前序等待链。A/B贡献455/454均Done，唯一A/B守卫各自精确释放；Leader在远端账本核验后仅释放本轮自身槽并完成父事项，不触碰其他guard/claim/checkpoint/锁或工作区。
- **证据与未验范围**：完整报告/原脚本/原始结果分别位于`C:/Users/15146/loop/dsh-paper-workbench/open-20261208T0130Z/a/REPORT.md`、`b/REPORT.md`；Leader审计、Issue读回及账本同步证据在同轮根目录并附父事项452。A可复跑`a/run.mjs`，B完整`b/search-check.mjs`同时已放入Issue188。仅Windows/Node24与合成存储/DOM/VM；未验真实浏览器/DSH、真实用户库/PDF、实际视觉滚动、外部数据库、真实OS故障、强杀或跨进程同时写入、跨平台及完整npm/CI。Open95调研结束不代表Issue188已修复。


<!-- loop-open:open-20261208T033018Z -->

## 2026-12-08 11:30 +08 Open97 · 1 NEW_FINDING / 1 NO_NEW_FINDING / Issue #189

| Fingerprint | 状态 | 关联 | 直接证据与范围 |
| --- | --- | --- | --- |
| `standalone-local-chat-clear-stale-success-empties-other-paper` | REPORTED / P2 | [#189](https://github.com/qianxi-00/dsh-paper-workbench/issues/189) | 本地兼容聊天清空 A 已提交、成功回包延迟期间打开 B；A 成功回包无目标/打开代次校验，清空 B 当前消息数组和 DOM。B 持久历史完整，重开恢复。完整未改 app + 原 API/store，44 PASS / 2 FAIL / 0 fixtureErrors，exit1；两个失败是同根因的 state/DOM 观测。 |

- **固定身份与调度**：round `open-20261208T033018Z`，Leader chat `d1ba5f24-8180-4cb1-8f2f-5251bb12eec4`，父事项458。唯一业务基线 `dev@3276d4bb731405e1d21c5125a8d8df931af15019`，tree `5f42feb8a11b0b4ce7dc3f0e775423fec2f76acb`；收口 fetch 后 dev 仍为该 SHA。固定 tar SHA256=`e8bd315289d0e9d2c1fe9302430af1b8995b53f95812093752ec5b96d553aa33`。最终专属 Bot 新 chat 为 A `8d564994-cfd6-4849-a002-6927430ace4a`、B `b1cf2bd2-24a3-4656-8652-ccf4fb250a7e`；预检及正式 turn_context 均独立核为 `codex / xingchiapi/gpt-6.1-sol / xhigh`，无裸 worker、嵌套 subagent 或 needs-you。A/B 贡献事项463/462均 Done。
- **中断与自动重试**：最初两 chat 实际 effort=max，停止且不采纳为业务结论。显式 xhigh 首次正式任务遇 Orca runtime_unavailable，旧 A/B 仅 INCOMPLETE 封存、精确释放各自 guard；旧 B 使用隐藏嵌套项目的路径错误已纠正。恢复后在对应 Bot folder 新开 Retry1，各用同一固定源码 tar 与去重快照，不修改旧项目、不重复累计未完成测试。并发预留、转移和回读均未超过6；本轮仅发生一次执行重试，无须 Owner 决策。旧会话和未完成片段不计为 NO_NEW_FINDING。
- **A · NO_NEW_FINDING / fingerprint=null**：限定原 `createSessionBridge.ensure/ask/forget` 与公开 `createApi session.prepare/session.ask`。8并发正常创建单飞、失败批次全部拒绝后普通重试恢复；公开创建失败保留 registry 字节，prompt 失败不自动重发，普通重试保留 native session alias 和邻居记录。主探针12组/63断言、独立冷进程3组、原 `test-session` 26项全部通过，合计41个检查、各进程及 wrapper exit0；检查组与断言数分开计。首轮1条错误预期依固定ID契约纠正，红日志保留且不计产品失败。运行前后 tree 一致；公开 API 同时首次建立 bridge 的竞争、workspace 失败缓存恢复和取消时序未验。
- **B · NEW_FINDING / P2**：未修改完整 app 的真实清空按钮经原 `createApi.chat.clear → store.writeChat → writeJsonAtomic` 提交 A 后，只在传输边界延迟成功回包；原 `openPaper/loadChat/chat.get` 已正确加载 B 后，`assets/app/app.js:1845–1847` 无 id/openSeq 守卫而重置当前 messages 并 render。取消、同篇成功、明确拒绝、延迟同篇成功、切 B 后拒绝、B 磁盘记录保留及重开恢复对照均通过。44 PASS/2 FAIL 仅证明本地兼容聊天可见状态错显，不证明 B 持久历史被删除；ABA、迟到错误提示归属另列修复验收要求。准备期一次仓外 file URL 路径错误单列，不计最终 fixtureErrors。
- **证据复核**：A 报告/复跑入口为本轮 `open-a-retry1-8d564994/REPORT.md`、`run.mjs`，原件在 `run-gsmRyj/`；Leader 独立核对292份、5,120,944字节清单，bytes/SHA256零差异，业务/冷读/原专项退出与固定 tree 读回一致。B 报告/原始脚本为 `b-retry1-b1cf2bd2/REPORT.md`、`probe-chat-clear.mjs`，原件为 `raw-run-1.log`、`result-run-1.json`；Leader 独立核对254份、5,207,058字节与260 ZIP条目，零差异，ZIP SHA256=`62c75b50de1e7740480a8352eee21cabb430516542a212d91a71df476d1e0e7c`。B 原tar232文件逐字节一致且重建 tree 匹配。Leader只核对证据，不代跑业务或全套测试。
- **全量去重与唯一建单**：开轮及建单前全分页79张业务 Issue（31 OPEN、40 CLOSED+fixed-in-dev、0 needs-human）、87评论、8开放到dev的PR，纳入 #78 全部七项、关闭 #87、双支 open-ledger/LESSONS 及 #129/#145/#176/#182/#183/#187/#188。#87标注、#183研读笔记和 #145/#176/#182 原生会话操作的入口、目标状态不同；未把同根因两条失败拆单。v4 首次登记 duplicate=false，随后在原锁内将指纹绑定189；Leader仅创建一次 [Issue #189](https://github.com/qianxi-00/dsh-paper-workbench/issues/189)。最终全分页80张业务 Issue/32 OPEN、40 CLOSED+fixed-in-dev、0 needs-human、87评论、8开放dev PR，本指纹唯一匹配为189，相关评论/PR零匹配。Issue已内联完整原脚本、固定源码准备命令、对照、验收及限制，全文和bug标签读回一致；A不登记占位指纹。
- **账本与教训**：本轮只向固定 `agent/loop-memory` 的本文件追加，用最新远端 blob SHA 比较更新并核验完整历史前缀和唯一轮次标记，保留并发 Open94/95/96 等原文。上次日更账本 PR158 合入时间为 `2026-12-06T10:28:00Z`，已超过24h；复用唯一开放 [PR #173](https://github.com/qianxi-00/dsh-paper-workbench/pull/173)，不再新建 PR、不在本轮合入 dev。新head须由Close队列重新同步dev、独立QA、六项CI和merge-lock，旧head验证不适用。dev/滚动分支 LESSONS 分别39/31条明确Seen记录，最高均2，无Seen>=3晋升项；不修改LESSONS、业务源码、版本或CHANGELOG。
- **边界与收口**：仅Windows/Node24合成目录、隔离DOM/VM；未验真实浏览器/DSH、原生React会话栏、真实模型/OCR/PDF/Vault、外部DB、OS磁盘故障、跨进程竞争、ABA、SSE/发送并发及完整npm/CI。B持久历史保留依据同进程原store和重开API，未做独立冷进程验收。A/B已各自精确释放本round唯一guard并读回不存在；Leader在远端账本和Issue读回后仅释放自己的槽位，不触碰其他轮次guard/claim/checkpoint/merge-lock或工作区。完整证据、API回执及最终释放读回在 `C:/Users/15146/loop/dsh-paper-workbench/open-20261208T033018Z/`，挂父事项458；本轮完成不代表Issue189已修复。

## Open99 — open-20261208T053040Z（2026-12-08 13:30 +08:00）

- **固定业务基线**：`origin/dev@3276d4bb731405e1d21c5125a8d8df931af15019`，tree `5f42feb8a11b0b4ce7dc3f0e775423fec2f76acb`；源码归档 SHA256 `e8bd315289d0e9d2c1fe9302430af1b8995b53f95812093752ec5b96d553aa33`。收口时 dev 已前进至 `8764a0bc4468442559ea9c53dc79d5e97af01df4`，未移动本轮基线；候选所涉 `lib/client.js`、`assets/app/app.js` 和两个原生/阅读器测试夹具相对固定基线无差异。
- **专属执行与并发**：A 为 open-a 新 chat `e52b7308-eda4-4e96-a4ec-1df6300cc2ca`，B 为 open-b 新 chat `3d30b060-a770-422f-92a8-63c69732ae0f`；实际 rollout 第6行均为 `xingchiapi/gpt-6.1-sol / xhigh`，原生 agent=codex。并发守卫派发最高 6/6，无裸 worker 或嵌套代理。Leader 父事项466，A贡献468、B贡献467均已Done。Orca短暂 `runtime_unavailable` 已恢复；05:39自动“未回邮”通知与实时working/新证据不一致，经原生状态核实后续用原执行者，未重复派发。该通知不当作业务INCOMPLETE或无新增结论。
- **Open A — DONE / NO_NEW_FINDING**：`fingerprint=null`。真实完整 `library.update → updateMeta → 原子替换/恢复日志 → 冷读` 路径的书目信息、分类、Unicode标签、重复及同/跨论文并发、单次写失败重试、持续回滚失败、提交前后进程中断和恢复均通过：**15 PASS / 0 FAIL / 0 SKIP**，wrapper exit0。12个子进程中2个预设中断exit77，冷进程恢复通过；其余10个exit0。#103/A及L-009已有修复仅作回归，不重复建单。未证明真实宿主、跨独立写进程竞争、物理断电或内容数据库事务。
- **Open B — NEW_FINDING / P2**：原生阅读器“引用追问”生成的原文及定位链接正确，但 `lib/client.js:740,765-769,781-784` 在缺少原生输入框时不等待剪贴板交付，立即回执“已填入”，并在剪贴板/方法缺失、同步异常、异步拒绝或未决时无条件提示“已复制”；异步拒绝产生未处理NotAllowedError。原完整阅读器→原Workbench→原回执消费路径，8个平台场景 **47 PASS / 17 FAIL / 0 SKIP / 0 fixtureErrors**，业务exit1、stderr0。正常立即/延时输入框、成功复制、能力恢复显式重试均有对照；17红断言均为同一交付回执根因。Markdown真实API及原页面导出处理对照 **19 PASS / 0 FAIL**、exit0，限定 `includeTrans:false`。中间夹具/协议预期错误原件保留且不计产品发现。
- **唯一新增 Issue**：[ #190：原生引用追问未交付引用仍提示已填入和已复制](https://github.com/qianxi-00/dsh-paper-workbench/issues/190)，fingerprint=`native-citation-draft-fallback-acknowledges-undelivered-reference`。Leader全状态刷新80张Issue、87条评论、开放PR及dev/滚动分支ledger+LESSONS；收口快照含41张CLOSED/fixed-in-dev、needs-human为0，#78七项及关闭#87均纳入。本候选独立于#160/B的`assets/app/app.js copyText/triggerDownload`及#186/B独立页快捷研读自消息；既有导出路径修复不改变原生`insertComposerDraft/paper-draft`。本地v4指纹登记duplicate=false（该API不回填已登记entry的issue，GitHub与本账本维护#190关联）。未新增其他Issue、不凑单。
- **证据核验**：两路各232个源码blob与固定tree一致，产品修改0。A清单276份文件大小/哈希差异0，报告SHA256 `199b1419cf4ec3d7cc95ff154f110bc0f9e050d079bc3510df9532b82d56fbcf`；B正式清单287份文件大小/哈希差异0，报告SHA256 `56e2d558a2247d85ca62162eec1ca695abd7abe3543c16d6aacd59590e9906f1`、清单SHA256 `b0a0381337016fbd780e5eb99f2bce803ea67cd1497c9f0cbc42eaa29bf05523`。封存中间读取B尚在生成的清单曾见2项差异，正式交付后重新独立核对最终清单为0，不采信中间快照。证据根 `C:/Users/15146/loop/dsh-paper-workbench/open-20261208T053040Z/`，A入口 `node a/metadata-probe.mjs <新运行名>`；B入口 `node b/prepare.mjs` → `node b/probe-native-citation.mjs`（预期exit1）及`node b/probe-markdown.mjs`（预期exit0）。原始记录、脚本、报告、命令退出、清单及两个证据ZIP已关联父事项。
- **验证边界与账本收口**：Windows/Node合成数据和仓库DOM/VM平台夹具，未跑完整npm生命周期或CI；不声称真实DSH/OS剪贴板/下载、真实用户文库/PDF、付费服务、外部数据库、跨平台或切会话竞态已验收。只向固定`agent/loop-memory`分支本文件按最新blob SHA比较追加并核对远端字节/提交文件。每日汇总PR [#173](https://github.com/qianxi-00/dsh-paper-workbench/pull/173) 已开放，复用而不另建PR；Open不代替Close合并。A/B各自预留guard释放且独立读回不存在，Leader收口后仅释放自身，本轮不处理其他轮守卫。#190仍为待修复问题，本轮完成不代表已修复。

<!-- loop-open:open-20261208T161157Z -->

## Open100 — open-20261208T161157Z（2026-12-09 00:30 +08:00 收口）

- **固定基线与专属执行**：`dev@b9197f68d0d59afae7e9e0be3c90e6de1a65517f`，tree `c1248e19067422ed214710242e1d6749194c4694`，源码 tar SHA256 `2f952189bd858a370c427dcd4b90afff8b106e9a6ead4e803bf77669ee62e230`。Leader 父事项470，A贡献473、B贡献472；A新chat `fcca02ce-56e3-4ed1-b093-ffd41b58920b`，B新chat `eb61bf78-0ba9-4501-9a9e-4dd5c01e4ce2`，预检及正式任务实际 `turn_context` 均 `codex / xingchiapi/gpt-6.1-sol / xhigh`。守卫预留最高6/6，无裸worker或嵌套代理。
- **Open A — NO_NEW_FINDING**：`fingerprint=null`。原 `createApi/createStreams → translate-jobs → ai → store/db` 与本地合成模型验证同篇8次并发只建一个任务、运行中清日志不取消、完成后两段译文及done落盘、失败后普通resume、显式pause/resume保留任务身份、观察者断连不取消后台任务、终态重放与单篇清理隔离。既有 `scripts/test-jobs.mjs` **93 PASS / 0 FAIL**，`scripts/test-translate-jobs.mjs` **12组PASS / 0 FAIL**；补充公开API探针在实际SQLite和JSON下分别 **31 PASS / 0 FAIL**，四个受控子进程exit0，各计数不重复累加。早先直接测试同样通过；一次末尾rg未匹配返回1仅为查询退出码，不是产品失败。
- **Open B — NO_NEW_FINDING**：`fingerprint=null`。完整未改 `assets/app/app.js`、原DOM/VM平台夹具与真实 `library.list/store` 检查标题/标签/年份/arXiv/分类搜索、分组展开及Enter/Space、清空检索恢复展开状态、跨筛选保留有效多选、对比请求精确论文集合、单篇及会话未连接拒绝、取消选择：**35 PASS / 0 FAIL / 0 SKIP / 0 fixtureErrors**，exit0，零文库mutation RPC。排序只核对已有addedAt倒序API及分组内保序；侧栏没有独立排序控件，不外推其他排序需求。调查副本及主仓各232个跟踪文件blob与固定SHA一致，差异0。
- **Leader去重与建单**：开工和收口均核验81张全状态Issue，31 OPEN、42 CLOSED且带`fixed-in-dev`、0 `needs-human`，以及两分支ledger/LESSONS和开放PR。保留#78七项、关闭#87、#30、#114、#124、#137、#144、#178、#179/B、#182、#129既有归属；本轮没有候选，不补占位指纹、不为覆盖检查凑单，**新增Issue 0 / 新fingerprint 0**。收口出现的发布准备PR #191不改变本轮基线。两份LESSONS的Seen最大值均2，本轮不触发晋升。
- **证据与验证边界**：报告A34行、B27行，原始输出由Leader复核；复跑分别为 `node C:/Users/15146/loop/dsh-paper-workbench/open-20261208T161157Z/open-a/run.mjs` 与 `node C:/Users/15146/loop/dsh-paper-workbench/open-20261208T161157Z/b/run.mjs`，所需固定源码tar在轮次根。仅Windows/Node v24.20.0、隔离合成数据、仓库平台夹具与本地合成模型；经原env.mjs构造白名单子环境并设置标准测试隔离。未验证真实DSH/浏览器/原生接收端、用户文库/PDF、付费模型/OCR、外部数据库、跨进程竞争或崩溃、磁盘故障、跨平台、完整npm生命周期/CI，也不表示既有竞态已修复。仅保留必要探针和stdout/stderr，无MANIFEST、ZIP或逐源码审计清单。
- **账本与守卫收口**：仅向固定`agent/loop-memory`的本文件按最新blob SHA比较追加，保留全部历史字节；复用每日汇总PR [#173](https://github.com/qianxi-00/dsh-paper-workbench/pull/173)，不另建PR、不由Open代合入dev。A/B各自预留guard已释放并独立读回不存在，Leader核对无遗留后释放自己的guard，不触及他轮claim/锁/工作区。与Open101即时共享覆盖范围，双方各自按最新blob追加，无跨chat前后序等待链。

<!-- loop-open:open-20261208T163004Z -->

## Open101 — open-20261208T163004Z（2026-12-09 00:30 +08:00 轮次）

- **固定基线与专属执行**：`dev@b9197f68d0d59afae7e9e0be3c90e6de1a65517f`，tree `c1248e19067422ed214710242e1d6749194c4694`。Leader父事项475，A贡献477、B贡献476均Done；A新chat `72a2cfb8-e7cf-4594-a3e5-ffef1b220305`，B新chat `cb349cc8-2b03-45a7-877d-361333343545`。Leader实读预检及正式任务 `turn_context`，两路均 `codex / xingchiapi/gpt-6.1-sol / xhigh`；本轮预留守卫最高5/6，无裸worker或嵌套代理。先与Open100核对范围，本轮避开其日志/翻译任务与文库筛选专项。
- **Open A — NO_NEW_FINDING**：`fingerprint=null`。真实 `scripts/install-agent.mjs:600 runInstall`，合成desktop/web profile、配置工作区和自定义数据目录；旧包0.0.1→固定快照当前包，验证link→link、copy→copy、link→copy、copy→link，各有dry-run、正常更新与重复安装。68组业务检查及原专项汇总/源码完整性2组，共 **70 PASS / 0 FAIL / 0 SKIP**，exit0；原 `scripts/test-install-agent.mjs` **37 PASS / 0 FAIL**，exit0，两类计数分开。保留profile自定义字段、其他插件、数据/缓存/UI、禁用状态、工作区用户指令；重复安装保留不变profile字节/mtime。无关包名写前拒绝。原专项仅在进程边界屏蔽2次PowerShell 5候选探测，使用pwsh7，未修改产品或原测试。
- **Open B — NO_NEW_FINDING**：`fingerprint=null`。产品无公开BibTeX/RIS入口，检查现有笔记页“导出Markdown”→`paper.exportMarkdown(includeTrans:true)`→真实store/doc/SQLite；完整未改app运行于原DOM/VM。6组合成书目覆盖普通信息、多语言/组合音标/团体作者、旧式及带版本arXiv、单DOI、缺省字段、长标题及32名作者。warm **40 PASS**、独立cold **31 PASS**，合计 **71 PASS / 0 FAIL / 0 SKIP / 0 fixtureErrors**，两进程exit0；原 `scripts/test-reader-bridge.mjs` 在 `PB_FORCE_SYNTH_SAMPLE=1` 下 **123 PASS / 0 FAIL**，exit0，独立报告而不累计覆盖。元信息顺序/原值、正文与译文保留，页面文件字节/MIME/文件名及提示一致，RPC拒绝零下载且显式重试恢复，meta.json字节不变。
- **Leader去重与建单**：开工与收口刷新均为81张全状态业务Issue，31 OPEN、42 CLOSED且带 `fixed-in-dev`、0 `needs-human`；开放PR、dev与滚动分支ledger/LESSONS、#78七项及关闭#87纳入。A排除#15/#26/#54既有根因；B排除#78数据库包范围、#114归档读取、#160/B交付降级、#190原生引用草稿及Open99不含译文专项。本轮无候选，**新增Issue 0 / 新fingerprint 0**，不补占位指纹；两份LESSONS的Seen最大值均2，不触发晋升。
- **证据与复跑**：两路各232个源码blob匹配固定tree，未改产品文件、未切主仓分支。证据根 `C:/Users/15146/loop/dsh-paper-workbench/open-20261208T163004Z/`；A为 `node a/probe.mjs`，原始 `a/run.stdout.log` / `a/run.stderr.log` / `a/run.exit.txt`，机器结果 `a/run-sa3sz7/result.json`；B为 `node b/probe-bibliography.mjs warm <新运行名>`，原始 `b/probe-run-1.log` / `b/run-1/cold.log` / `b/original-reader-bridge.log`，机器结果 `b/run-1/warm-summary.json` / `cold-summary.json`。Leader核对原始计数、进程结果、两路源码及guard记录；只保留可复用探针、固定源码和必要原件，无ZIP/MANIFEST/CORRECTION封卷。
- **验证边界**：Windows/Node v24.20.0、合成安装和书目数据、仓库DOM/VM及SQLite；未测真实DSH/用户安装和文库、真实发行包下载、操作系统下载落盘、外部Markdown/书目软件解析、PG/MySQL、跨平台、磁盘/权限故障、安装中断/强杀、多进程竞争、完整npm生命周期或CI。B准备阶段的一次archive参数错误及不存在契约文件检索已纠正，正式检查无夹具错误；无新增发现不代表已验收或修复上述边界。
- **账本与守卫收口**：仅按最新内容blob SHA向固定 `agent/loop-memory` 本文件追加本条，保留Open100及全部旧字节和其他文件，远端回读核对；上次每日账本合并PR158为2026-12-06T10:28:00Z，超过24h，复用已开放的每日汇总 [PR #173](https://github.com/qianxi-00/dsh-paper-workbench/pull/173)，不重复创建或由Open代合入dev。A/B各自唯一预留guard已释放并独立读回不存在；Leader核对本轮无worker遗留后释放自身，不处理他轮guard/claim/锁/工作区，不建立跨chat前后序等待链。

<!-- loop-open:open-20261208T1730Z -->

## Open102 — open-20261208T1730Z（2026-12-09 01:30 +08:00 轮次）

- **固定基线与执行**：`dev@006f0416f30cbd1d8ea524f547b479129325c77f`，tree `a6b835d6be24ba76aa2971cedfd4485c6ce90e1e`。Leader父事项481；A贡献484、B贡献482均Done。A新chat `3e0d16ff-8eec-416e-a46a-499816284cba`、B新chat `a2d82aab-e006-451e-bc8b-01cb478b75f6`；实际预检及正式任务turn_context均为 `codex / xingchiapi/gpt-6.1-sol / xhigh`。本轮守卫最高4/6；无裸worker或嵌套代理，未改产品文件、未切主仓分支、未操作发布。
- **A — NEW_FINDING / 唯一新增 [P2 #193](https://github.com/qianxi-00/dsh-paper-workbench/issues/193)**：`fingerprint=search-online-tool-drops-provider-errors`。真实工具注册→`paper_search_online`→真实API/searchOnlinePage→原output.render，API已保留两源HTTP400的partialErrors/warnings，`lib/tools.js:506-518`只投影items，输出 `[]` 且isError=false，与正常空命中相同；单源故障保留成功论文但丢缺失来源。HTTP503实际三次重试耗尽、精确DOI也复现。10场景 **18 PASS / 6 FAIL / 0 SKIP / 0 fixtureErrors**，退出1；最小场景 **3 PASS / 1 FAIL**，退出1，六项失败同根因；正常双源/合法空源/limit1/恢复通过。原分页专项9组PASS、退出0，单独计数。最终networkAttempts=0、未入库候选无持久文件；早期模块URL匹配与空目录判断的夹具错误已修正，保留原件且不计入产品失败。
- **B — NO_NEW_FINDING**：`fingerprint=null`。核对真实契约为“选择两篇→综述提示→原生会话”，没有另一个独立对比结果页；完整未改app/client及原DOM/VM/hooks/SlotCore/Session夹具，真实本地HTTP API交叉验证27次调用。提交失败提示/pending清理、同ID不重投、显式重试新ID且保留原会话/完整提示/草稿附件、带论文ID与revision的A/B来源落点、旧revision回退、旧式歧义引用提示、外链和未选择C对照：**33 PASS / 0 FAIL / 0 SKIP / 0 fixtureErrors**，父/子退出0。原native77 PASS、reader123 PASS，均退出0，单独计数。前两版仓外夹具的HTTP等待、事件/排序及回执形状预期已修正并保留，不算产品缺陷。
- **Leader去重与建单**：开轮/收口建单前核对81张全状态Issue（31 OPEN、42 CLOSED带fixed-in-dev、0 needs-human）、90条评论、6开放PR及两分支四份记忆，包含#78七项和关闭#87。排除#21游标预算推进、#28讲解预算声明、#45数据库讲解材料读取、#57字段类型；B排除#144/#179。v4 dedupe返回duplicate=false，仅登记一个新指纹、仅建#193；正文/bug标签/OPEN状态逐字回读。建单后为82张Issue、32 OPEN。两份LESSONS的Seen最大值均2，无需晋升。
- **证据与复跑**：根 `C:/Users/15146/loop/dsh-paper-workbench/open-20261208T1730Z/`；A `node a-run.mjs --probe-only`，最小增加 `--case=both-unavailable`，原件 `a-run-lOuKq9/probe.stdout.log`、`a-run-f7lRda/probe.stdout.log`及各exit.json，摘要a-REPORT.md；B `node b-probe.mjs probe run3`，原件b-probe.stdout/stderr.log、b-results.json、b/REPORT.md及两份原专项日志。Leader独立按git原始blob核对两路各232文件，差异0（hash-object须--no-filters，避免换行过滤产生假差异），核读原始计数和进程结果。只留可复用探针、固定源码及必要原件，无ZIP/MANIFEST/CORRECTION封卷。
- **边界**：Windows/Node v24.20.0、隔离合成数据、原平台DOM/VM及本地HTTP；模型提交/scope准备为夹具。未测真实DSH/浏览器/模型回答及生成质量、公网来源实际故障率、用户论文/PDF/文库、付费模型/OCR、外部数据库、并发取消/超时、跨进程竞争/崩溃、磁盘故障、跨平台、完整npm生命周期/CI；不据此判定既有问题已修复。
- **账本与守卫收口**：仅按最新内容blob SHA比较追加到固定agent/loop-memory本文件，保留Open101及全部历史字节/其他文件，远端全文回读。上次每日汇总合并为PR158（2026-12-06T10:28:00Z），已超过24h；复用开放 [PR #173](https://github.com/qianxi-00/dsh-paper-workbench/pull/173)，更新描述，不重复建PR或由Open合入dev。A/B唯一预留guard均released=true且独立回读不存在；Leader收口完成后精确释放自身，不触及他轮guard/claim/锁/工作区，无跨chat前后序等待链。

| 指纹 (`fingerprint`) | 状态 | 关联 | 摘要与边界 | 更新日期 |
| --- | --- | --- | --- | --- |
| `search-online-tool-drops-provider-errors` | OPEN | [#193](https://github.com/qianxi-00/dsh-paper-workbench/issues/193) | 工具丢弃API来源诊断；全源不可用仍成功空数组，部分失败无提示；真实注册/API/渲染复现，真实DSH/公网未验 | 2026-12-09 |

<!-- loop-open:open-20261209T0230Z -->

## Open103 — open-20261209T0230Z（2026-12-09 02:30 +08:00）

- **固定基线与专属执行**：`origin/dev@29e70b982cf63cf46f757c8ec183fe6c6d940950`，tree `fb421fbedca350e58f8949b1b2ed7e5dbd626c5d`。Leader chat `5ff4238d-5a37-4943-9105-cc4ff1cc634c`，父事项486；A新chat `799d70bd-be93-43cf-ab7c-6b64e8c32845`，B新chat `d1e54911-01c1-46c1-8104-39435b2e7422`。两路均按 `codex / xingchiapi/gpt-6.1-sol / xhigh` 启动，守卫峰值4/6，无嵌套代理；A/B guard均已释放并读回不存在。
- **Open A — NO_NEW_FINDING**：`fingerprint=null`。核验检索分页及 arXiv Feed 的取消/超时边界：慢速合成 fetch 在 abort 后收到信号，聚合结果保留 cursor 并标记取消，但 HTTP 断连时服务端抑制该响应，前端按 AbortError 处理取消并丢弃旧响应，未发现用户可见的新问题。`node scripts/test-search-pagination.mjs` exit0；`node scripts/test-arxiv-feed.mjs` 35 PASS / 0 FAIL，exit0。固定源码副本232/232 Git blob与基线一致。未验证真实 DSH/浏览器、公网中断或其他子系统。
- **Open B — NO_NEW_FINDING**：`fingerprint=null`。固定README仍将安装示例钉在 `dsh-paper-workbench@1.2.0`；精确查询解析为1.2.0，而当时 npm latest/GitHub正式版为1.3.1、源码package版本为1.3.2。按Open83既有结论，该示例是刻意固定版本，排除为重复。AI缺省模型提示与错误分支在固定副本验证，`node scripts/test-ai.mjs` 43 PASS / 0 FAIL，exit0。未调用真实模型或安装器。
- **Leader去重与唯一建单**：全状态Issue 82张（31 OPEN、43 CLOSED带 `fixed-in-dev`、0 `needs-human`）；近期关闭修复、#78七项、#87、双分支ledger/LESSONS及指向dev的4个开放PR（#164/#166/#169/#173）均已核对。两路无独立候选，新增Issue 0、新fingerprint 0；LESSONS不变。
- **滚动账本与边界**：仅向固定 `agent/loop-memory` 的本文件追加，保留原有内容；复用开放每日汇总PR [#173](https://github.com/qianxi-00/dsh-paper-workbench/pull/173)，不另建PR、不由Open合入dev。PR追加前head `5135e7a796804ac4f7040b2712a64e1eb92d0892` 的六项CI均成功；本轮新head须由Close队列重新核验QA/CI及merge-lock。结论仅覆盖Windows/Node24固定副本与隔离合成数据，不代表真实DSH、浏览器、模型或公网故障验收。

| `reader-page-load-stale-response-overwrites-current-page-context` | OPEN | [#195](https://github.com/qianxi-00/dsh-paper-workbench/issues/195) | 第2页 `pdf.text` 迟到覆盖当前第3页 `pageInfo/pageDims/blocks`；DOM/VM探针3 PASS/3 FAIL；真实浏览器与标注落盘未验 | 2026-12-09 |
| `translate-job-checkpoint-write-failure-still-starts-and-loses-resume-state` | OPEN | [#195](https://github.com/qianxi-00/dsh-paper-workbench/issues/195) | 任务checkpoint EACCES被吞且仍启动；冷进程无法恢复，缓存译文仍在；18断言通过，真实宿主/权限故障未验 | 2026-12-09 |

<!-- loop-open:open-20261209T0330Z -->

## Open104 — open-20261209T0330Z

- **固定基线与专属执行**：`origin/dev@29e70b982cf63cf46f757c8ec183fe6c6d940950`，tree `fb421fbedca350e58f8949b1b2ed7e5dbd626c5d`。父事项492。A新chat `596141ad-188d-48bb-bd5c-ef90b4e70c15`，B新chat `7ffc5af3-46e1-4cf3-a3bb-bc028179b3fa`；启动参数显式为 `codex / xingchiapi/gpt-6.1-sol / xhigh`。两路只读，无代码/Issue操作、无嵌套代理；入场并发4/6，预留两槽后6/6，峰值未越限。
- **Open A — NEW_FINDING / P2**：fingerprint `translate-job-checkpoint-write-failure-still-starts-and-loses-resume-state`。`lib/translate-jobs.js:267-276` 吞掉断点写入错误，`:817-820` 仍启动并返回running，冷进程无法恢复失败组；合成 EACCES 探针18断言通过，正常组可恢复，SQLite已有译文保留。最终完整报告从该会话 transcript 核读；问答回邮未到达，故未将早先中断状态记作无新增，也未重复派发。
- **Open B — NEW_FINDING / P2**：fingerprint `reader-page-load-stale-response-overwrites-current-page-context`。`assets/app/app.js:2049,2053,2057-2059` 未隔离单页请求代次，迟到页回包按可变 `state.page` 覆盖当前页块/尺寸；固定DOM/VM探针正常2/0、迟到1/3，合计3 PASS/3 FAIL，真实浏览器时序及标注落盘未验。Leader回读临时探针stdout并确认源码blob与基线一致。
- **去重与唯一建单**：建单前收口全状态Issue 82张（31 OPEN、51 CLOSED；43带 `fixed-in-dev`、0 `needs-human`），开放 `-> dev` PR #164/#166/#169/#173；#78 OPEN、#87 CLOSED/fixed-in-dev。排除#170按钮边界、#128跨页标注、#177目录章节身份、#114重译缓存、#137父子暂停和#182章节漏译等近邻。两候选各自 `v4 dedupe` 首次 `duplicate=false`，Leader创建唯一合并Issue [#195](https://github.com/qianxi-00/dsh-paper-workbench/issues/195)，标签 `bug`，正文含双fingerprint、复现、验收和边界；建单后回读为83张（32 OPEN、51 CLOSED；43 `fixed-in-dev`、0 `needs-human`）。随后 `dedupe --issue 195` 对既有记录返回 `duplicate=true`，未更新其 `issue:null` 字段；Issue/账本保留正确关联。
- **滚动账本与收口**：未修改 `LESSONS.md`；固定 `origin/dev` 与 `origin/agent/loop-memory` 两支内容有差异（rolling 分支相对 dev 少72行），分别核对 Seen 后最高均为2，未触发晋升；本轮只读且未据此声称一致。只追加本文件，复用每日PR #173（原head `6a4e94e14d8cfacf2accef4422b21522629a5fbb`），不新建PR、不合入dev。A/B预留槽已释放；Open104 Leader槽于本次终态收口时释放。其他Close轮次守卫保留。此次验证仅Windows/Node v24.20.0、固定源码及隔离合成/DOM-VM；未运行完整npm测试或CI，PR173继续等待既有Close队列按最新head验收。

<!-- loop-open:open-2026-12-09T04:30Z -->

## Open105 — open-2026-12-09T04:30Z

| 指纹 (`fingerprint`) | 状态 | 关联 | 摘要与边界 | 更新日期 |
| --- | --- | --- | --- | --- |
| `legacy-translation-migration-source-not-retired-resurrects-cleared-entries` | OPEN | [#196](https://github.com/qianxi-00/dsh-paper-workbench/issues/196) | 旧译文迁移提交后未退役源，清空成功后再次导入；SQLite/JSON确定性故障与中断复现，真实权限/宿主未验 | 2026-12-09 |

- **固定基线与委派**：`origin/dev@29e70b982cf63cf46f757c8ec183fe6c6d940950`，tree `fb421fbedca350e58f8949b1b2ed7e5dbd626c5d`。Leader chat `c8fef2aa-c1e2-4213-99bb-905036868b50`，事项496；A新chat `accd64a8-a9f1-42e8-bc83-31a0b14004e3`，B新chat `88d1263e-4527-445c-9433-4362bfeb8594`，显式按 `codex / xingchiapi/gpt-6.1-sol / xhigh` 启动，无嵌套代理。A/B预留槽均经guard；本轮记录到峰值5/6，未越限。Open104遗留账本已先提交 `e17a3ddfda94182400c39f139c0174d3ae91947a` 并关闭事项492。
- **A — NEW_FINDING / P2**：上述唯一指纹。`lib/store.js:662,666,670-674` 将空DB当未迁移，先提交旧译文，再退役trans.json，双重退役错误仅警告；`:728-740` 删除/清空缺少迁移完成身份，`lib/index.js:1787-1798` 的trans.clear成功后，顺序读取或冷进程重新导入旧键a/b。故障探针每引擎37 PASS/9 FAIL，中断探针每引擎31/6，SQLite/JSON共18组136 PASS/30 FAIL/0 SKIP/0 fixtureErrors，四组exit1；中断子进程精确exit73且提交行/源字节核对成立。正常迁移、仅改名失败兜底成功、全部或指定键清空和邻篇对照均保留。既有store33/0、db27/0均exit0；30红断言为同一根因，非线上频率。
- **B — NO_NEW_FINDING**：`fingerprint=null`。固定临时副本内reader bridge139/0、native workbench77/0、doctor73/0、install-agent37/0均exit0；文档/安装/会话和阅读用户路径未见区别于已有登记的新复现。主checkout曾停在b9197f68，动态检查使用固定导出副本；未把工作树状态作为固定基线证据。
- **Leader核验与去重**：独立重算A原始源码232/232 Git blob一致，回读4份summary与原始日志并核对0 fixtureErrors；未重跑业务探针。建单前83张全状态Issue/80评论（32 OPEN、51 CLOSED、43 fixed-in-dev、0 needs-human），纳入#78七项、#87、#195、两支ledger/LESSONS与开放PR #164/#166/#169/#173。#103 C/L-011为notes标注迁移并发删除，本项为独立trans.json迁移的顺序中断恢复；#114/#41/#185/#195各有原归属。唯一创建[#196](https://github.com/qianxi-00/dsh-paper-workbench/issues/196)后回读84张（33 OPEN、51 CLOSED、43 fixed-in-dev、0 needs-human），仅该Issue含新指纹；v4 dedupe首次`duplicate=false,issue=196`。
- **基线漂移与教训**：收尾fetch时dev推进至 `acf98a5186cff68cf161cd7fed078109394e6bf6`（PR164文档合入），相关store/db/db-backend/index源码与固定SHA零差异；未把新dev冒充动态已测。当前开放dev PR余#166/#169/#173。两支LESSONS分别43/31条Seen记录，最高均2，本轮不改LESSONS、不触发晋升。
- **账本与终态**：仅向固定`agent/loop-memory`追加本段，历史字节前缀保留，复用每日汇总PR[#173](https://github.com/qianxi-00/dsh-paper-workbench/pull/173)；新head的QA/6矩阵CI由Close队列重新核验。本轮A/B guard已分别释放，Leader guard在终态核验后释放，其他轮次槽位保留。事项仅附4个复跑脚本及31行报告/计数汇总，未复制大批中间文件或打包封卷。
- **范围限制**：Windows/Node24.20.0、合成数据、本地SQLite/JSON API及DOM/VM；未验真实DSH/浏览器、真实权限或掉电频率、PG/MySQL、跨进程竞争、用户文库/PDF/模型/OCR、其他平台或完整npm/CI；不声称现有UI有译文清空按钮。原证据目录`C:/Users/15146/AppData/Local/Temp/open105-a-f961fd15605f46cda26d11255bd342d8`，关键脚本与摘要已附Orca事项496。

<!-- loop-open:open-2026-12-08T2130Z -->

## Open106 — open-2026-12-08T2130Z（2026-12-09 05:30 +08:00）

| 指纹 (`fingerprint`) | 状态 | 关联 | 摘要与边界 | 更新日期 |
| --- | --- | --- | --- | --- |
| `reader-study-note-markdown-citations-render-as-plain-text` | OPEN / P2 | [#197](https://github.com/qianxi-00/dsh-paper-workbench/issues/197) | 研读笔记完整保存及导出，但正文同源引用仍显示原始Markdown，无法点击回看证据；完整应用DOM/VM、SQLite/JSON暖读与冷读复现，真实浏览器未验 | 2026-12-09 |

- **固定基线与专属执行**：唯一业务SHA `acf98a5186cff68cf161cd7fed078109394e6bf6`，tree `2d0bf4b48508e61c804d0dc7733d197175f88525`；Leader chat `8a370def-2fca-43dd-a82c-1895d11c4202`，父事项498。A初始chat `8114a874-e685-41ed-a6c2-4610fe2e1565`中断，无可采纳结论；按中性功能描述新开Retry1 `fc07fec1-93ba-4308-8594-5c0520d62931`。B chat `fbdecf58-268f-485d-bb70-51f3a299b190`。各路预检与正式turn_context均核验为 `codex / xingchiapi/gpt-6.1-sol / xhigh`，无嵌套代理或裸worker，守卫记录峰值5/6。
- **A Retry1 — NO_NEW_FINDING**：`fingerprint=null`。原 `figureImage / figures.list / doc.get` 对两份有效合成PDF执行Alpha初读及重复、同路径Beta更新及重复、Beta新进程冷读、恢复Alpha及冷读。图片像素、图框/图注、源hash及描述符、assetId、正文来源、图片字节/mtime复用均一致。`node a-retry1/probe.mjs` 为 **91 PASS / 0 FAIL / 0 SKIP / 0 fixtureErrors / 0 productErrors**，runner及三个业务进程exit0；两冷进程各11检查已包含在91内。运行前后232/232源码blob一致。首轮73/18是裁剪框留白预期错误，按原Python横向12pt/纵向4pt规则修正仓外探针并保留红日志，不计为产品发现；未继续旧A尚未验证的时序候选。
- **B — NEW_FINDING / P2**：`assets/workspace-skills/AGENTS.md:26`要求笔记内同源可点击精确引用；`assets/app/app.js:4866`使用 `renderMarkdown`，其`:419-423 inline`仅转义与处理代码/粗体。完整未改应用经真实手写保存及注册 `paper_notes` 保存同ID笔记，SQLite/JSON暖读和独立冷读均无链接元素；持久化、导出及邻篇完整。原笔记级跳页及原reader-navigate精确段落定位正常。专项 **60 PASS / 10 FAIL / 0 SKIP / 0 fixtureErrors**，四业务进程及wrapper exit1；10红断言为同一根因。既有 `node scripts/test-reader-bridge.mjs` **139 PASS / 0 FAIL**、exit0。首轮boot等待夹具问题单独保留，最终新临时库复验；运行前后232/232源码blob一致。
- **Leader去重与建单**：建单前全分页84张Issue（33 OPEN、43 CLOSED+fixed-in-dev、0 needs-human）、90条评论、开放dev PR #166/#169/#173，纳入#78全部七项、#87及dev/agent-loop-memory双支ledger/LESSONS。#183笔记迟到回包、#114B归档读取、#160B下载反馈、#190引用草稿/剪贴板交付均不同根因，本例同篇串行保存且数据完整。独立重算B的232/232源码blob、回读原始HTML/进程计数并核对契约；Leader未跑业务或完整测试。`v4 dedupe`返回duplicate=false后登记指纹；两次GraphQL建单EOF均先按指纹全量复查确认未落地，随后REST唯一创建[#197](https://github.com/qianxi-00/dsh-paper-workbench/issues/197)，按197点读核验指纹，未重复建单。
- **账本与收口**：仅向固定 `agent/loop-memory` 追加本段，历史字节前缀保留；复用每日汇总PR [#173](https://github.com/qianxi-00/dsh-paper-workbench/pull/173)，不另建PR，不由Open合入dev。双支LESSONS最高Seen均2，本轮不修改、不触发晋升。旧A贡献500以INCOMPLETE关闭，Retry1贡献502与B贡献501均Done，各自守卫已释放；Leader守卫在最终远端核验后释放，保留其他轮次槽位。新head须经Close重新核验QA/六矩阵CI及merge-lock。
- **证据与范围**：根 `C:/Users/15146/loop/dsh-paper-workbench/open106-20261208T2130Z`，复跑 `node a-retry1/probe.mjs`、`node b/probe.mjs`；报告与必要日志分别在a-retry1和b目录。限Windows/Node24.20.0、uv Python3.13.15、合成PDF及SQLite/JSON、完整应用DOM/VM；未验真实DSH/浏览器/用户文库/模型/OCR/Obsidian、同size保留mtime换源、在途并发/取消/故障恢复、外部DB、其他平台或完整npm/CI；不以本轮通过外推未测场景。

<!-- loop-open:open-20261208T223007Z -->

## Open107 — open-20261208T223007Z（2026-12-09 06:30 +08:00）

| 指纹 (`fingerprint`) | 状态 | 关联 | 摘要与边界 | 更新日期 |
| --- | --- | --- | --- | --- |
| `reader-search-escape-handler-bound-only-to-input` | OPEN / P2 | [#198](https://github.com/qianxi-00/dsh-paper-workbench/issues/198) | 文内搜索提示Esc关闭，但焦点到搜索/关闭按钮后Escape无效；完整原版应用DOM/VM复现，真实浏览器焦点与Tab顺序未验 | 2026-12-09 |

- **固定基线与专属执行**：dev `acf98a5186cff68cf161cd7fed078109394e6bf6`，tree `2d0bf4b48508e61c804d0dc7733d197175f88525`，源码tar SHA256 `69e92d9d393d261376df58af929cba39bed28b58af56e96219089ee69d2f4989`。Leader chat `f1bdd3d8-a2d6-4bab-927f-00328be282ed`、父事项505；A新chat `bbf0c17b-7ba6-4073-a866-971fb8988b69`、贡献506；B新chat `bbe94b85-a58c-4718-a37f-b2762b12b970`、贡献507。两路预检及正式turn_context均独立读取为 `codex / xingchiapi/gpt-6.1-sol / xhigh`，无裸worker或嵌套代理，Leader观测的守卫峰值5/6。
- **A — NO_NEW_FINDING**：`fingerprint=null`。原注册paper_library→createApi/store校验多语言书目、标签/分类增删和清空、后续页码补丁、重复同补丁、同篇独立补丁并发、跨篇更新和独立进程冷读；工具回包、详情/列表、meta/index文件及派生计数一致，串行阶段邻篇字节保持。`node a/probe.mjs run` 暖110 PASS/0 FAIL、冷18 PASS/0 FAIL，合计128 PASS/0 FAIL/0 SKIP/0 fixtureErrors；两业务进程与wrapper均exit0。近期Open99元信息故障恢复及Open90/96/100分类覆盖未重复计数。
- **B — NEW_FINDING / P2**：原 `assets/app/app.js:7303` 明示“点条目跳转，Esc关闭”；`:7288-7294`只给输入框绑定Escape，`:7264-7276`浮层及`:8756-8771`document入口未提供搜索关闭兜底。完整未改应用从真实Ctrl+F入口→普通文本Enter搜索→按钮Escape，事件沿目标父链送达document而浮层仍开；输入框Escape、显式关闭、遮罩关闭及编辑控件默认快捷键正常。首个受守卫有效探针 `attempt2-run.log` 为11 PASS/3 FAIL/0 fixtureErrors、exit1，原 `node scripts/test-reader-bridge.mjs` 为139 PASS/0 FAIL、exit0。
- **B附加证据与边界**：最终 `node b/probe.mjs --probe-only` 增补两按钮命中后检查及focus调用观测，为13 PASS/5 FAIL/0 SKIP/0 fixtureErrors、子进程及wrapper exit1；均为同一根因，不累加覆盖。最终日志明确 `replayAfterRelease=true`，该附加复跑未重新登记guard，是执行纪律偏差，不能宣称其受守卫；原受守卫记录已足以支持本项按钮Escape结论。Enter后旧输入节点移除、旧focus1/新focus0仅为DOM和调用观测；body合成Escape不证明真实浏览器落焦。首轮按钮文案预期错误保留日志，未计产品失败。
- **Leader核验与去重**：独立重算A/B各232/232源码blob，均与固定SHA匹配、差异0；回读探针/原始输出/退出码，不重跑业务或完整测试。建单前85张全状态Issue（34 OPEN、43 CLOSED+fixed-in-dev、0 needs-human）、90条评论、开放dev PR #166/#169/#173及双支ledger/LESSONS，纳入#78七项/#87/#117/#121/#188/#197；#188为下一处active/计数不同根因，#121为回包时序，本项同篇串行且不调用下一处。`v4 dedupe`为duplicate=false后唯一创建并按号回读[#198](https://github.com/qianxi-00/dsh-paper-workbench/issues/198)、核指纹及bug标签；两支LESSONS最高Seen均2，未改教训。
- **账本与事项收口**：仅追加固定`agent/loop-memory`的本文件，按旧Git blob保留全部历史字节前缀；复用每日汇总PR[#173](https://github.com/qianxi-00/dsh-paper-workbench/pull/173)，不另建PR或合入dev。A/B贡献506/507均Done，预留guard各自已释放并读回；Leader在推送及远端字节核验后释放自身，保留其他轮次。Close合入前须以新head重核独立QA/六矩阵CI及merge-lock，历史QA不可沿用。
- **证据与未验范围**：根 `C:/Users/15146/loop/dsh-paper-workbench/open107-20261208T223007Z`，A/B各一个`probe.mjs`、≤40行`REPORT.md`和必要原始日志附各贡献事项；Leader身份回执`leader-source-check.json`。所有业务子进程经主仓env.mjs白名单环境，临时数据与正常合成样本；限Windows/Node24.20.0、真实工具/API/store与DOM/VM。未验真实DSH/浏览器焦点与Tab顺序、真实PDF/用户文库/模型/OCR/Obsidian、跨平台、外部DB、跨进程写竞争、崩溃/磁盘故障及完整npm/CI；本轮完成不表示#198已修复。

<!-- loop-open:open-20261208T2330Z -->

## Open108 — open-20261208T2330Z（2026-12-09 07:30 +08:00）

- **结果**：A/B 均为限定范围 `NO_NEW_FINDING`、`fingerprint=null`；新增 Issue 0，不登记占位指纹，不将局部通过外推既有问题已修复。
- **固定基线与专属执行**：唯一业务 SHA `145180d10f2f1ce713512d578f46b738e5187c6f`、tree `774b5c69ddc3228804060f4ea9057d2a0172df82`。Leader chat `8021c734-0cd1-4e1a-a3d4-4eab6768c0fa`、父事项510；A chat `f3b555ca-766a-4423-8e0a-db3a2147b017`、贡献511；B chat `4b1db4e9-c134-42f0-9333-b8c70d492539`、贡献512。显式新开专属 Bot chat，独立读取 rollout 的 `turn_context` 为 `codex / xingchiapi/gpt-6.1-sol / xhigh`，无嵌套代理或裸 worker；复用预留 `open108-a/open108-b` 守卫，Leader 观测峰值5/6。
- **A — 译文缓存与 API 状态一致性**：原 `createApi/createStreams → ai → store/db` 对 Unicode 正文、独立标题键、模型身份、重复缓存命中、选区翻译不落段落缓存、按键/全量清除、只补缺段、十路并发增量并集、同内容键跨篇隔离及暖冷读校验通过。`node a/probe.mjs run`：SQLite warm27/cold8、JSON warm27/cold8，合计 **70 PASS / 0 FAIL / 0 SKIP**；四业务进程和 wrapper 均 exit0。原 `scripts/test-ai.mjs` **43 PASS / 0 FAIL**、`scripts/test-store.mjs` **33 PASS / 0 FAIL**，均 exit0，与专项分列不累加。
- **B — 书目修订与 Markdown 归档一致性**：现有 README/guide/入口只承诺 Markdown，未将 BibTeX/RIS 格式缺失当作缺陷。经 `library.update → 原笔记导出按钮 → paper.exportMarkdown(includeTrans:true) → store/doc/本地DB`，普通、多语言/团体作者、缺省字段、32作者、题名/作者/笔记修订、原文/译文、文件名/MIME/字节、错误反馈与重试均符合契约。`node b/probe.mjs run`：SQLite warm21/cold17、JSON warm21/cold17，合计 **76 PASS / 0 FAIL / 0 SKIP / 0最终fixtureErrors**；四业务进程及 wrapper 均 exit0。原 `scripts/test-reader-bridge.mjs` **139 PASS / 0 FAIL**、exit0，与专项分列。
- **准备偏差与边界**：A 可选 native 绑定在业务前被拒，改用文档支持的目录映射后复用原守卫；B 检索工作目录与首轮夹具路径字符串错误已修正，保留原始失败日志，不计产品失败。两路业务完成后各自释放原守卫，B 探针会拒绝无守卫直接复跑。Leader 未重跑业务或完整测试。
- **源码与去重核验**：两路均以固定提交的 `git archive` 仓外副本执行；运行前后各232/232 Git blob匹配。Leader 独立重算各232/232、差异0并回读原始计数/退出码；主 checkout 保持历史 HEAD `b9197f68d0d59afae7e9e0be3c90e6de1a65517f`，不使用其源码冒充固定基线。最新快照86张全状态 Issue（35 OPEN、43 CLOSED+fixed-in-dev、0 needs-human）、90条完整评论、开放 PR #169/#173及两支 ledger/LESSONS；纳入#78七项/#87和#114/#160/#182/#195/#196/#197/#198。没有可登记候选，未调用 dedupe 注册空指纹；两支 LESSONS 最高 Seen 均2，不改教训文件。
- **账本与收口**：只向固定 `agent/loop-memory` 追加本段，保留全部既有字节前缀；复用每日汇总 PR [#173](https://github.com/qianxi-00/dsh-paper-workbench/pull/173)，不另建 PR 或在 Open 合入 dev。A/B 贡献511/512均Done；远端推送与字节回读核验后，Leader仅释放本轮余下守卫并将父事项510标Done。后续 Close 以当时新 head 重新核验独立 QA、六矩阵CI及 merge-lock，旧快照验收不沿用。
- **证据与未验范围**：根 `C:/Users/15146/loop/dsh-paper-workbench/open-20261208T2330Z`；A `probe.mjs/raw.log/REPORT.md`，B `probe.mjs/identity.log/REPORT.md`与必要暖冷读及 reader-bridge 日志，Leader `leader-source-check.json`。限 Windows/Node24.20.0、正常合成模型/书目与临时 SQLite/JSON、原 API/工具及完整应用 DOM/VM，业务环境经主仓 env.mjs 白名单。未验真实 DSH/浏览器、HTTP认证、操作系统下载落盘、外部 Markdown/书目软件解析、用户文库/PDF/真实模型/OCR、PG/MySQL、跨平台、跨进程写竞争、崩溃/磁盘故障或完整 npm/CI。

<!-- loop-open:open-20261209T003008Z -->

## Open109 — open-20261209T003008Z（2026-12-09 08:30 +08:00 轮次，12月10日恢复收口）

| 指纹 (`fingerprint`) | 状态 | 关联 | 摘要与边界 | 更新日期 |
| --- | --- | --- | --- | --- |
| `library-importdir-depth-limit-silently-omits-subtrees` | OPEN / P2 | [#199](https://github.com/qianxi-00/dsh-paper-workbench/issues/199) | 正常第五层PDF未扫描，界面仍显示无跳过的完成统计；可改选扫描根补导；Windows/合成PDF/原界面DOM与真实API验证，真实DSH/浏览器未验 | 2026-12-10 |

- **固定基线与执行**：唯一业务SHA `145180d10f2f1ce713512d578f46b738e5187c6f`、tree `774b5c69ddc3228804060f4ea9057d2a0172df82`；原生CI `48187163553` completed/success。Leader chat `dab95e8f-0580-44b2-badb-5acacd13e997`、事项518；A初始chat `d3db93c2-04d1-4c99-bbd8-970e0c3ff167`、续接1 `4eb14df0-be8f-42b7-aaf1-f22ec6bdba7c`、续接2 `38dd176a-c80d-4c75-89cc-5d810f36d0f8`、贡献519；B chat `6e8bda52-67e4-490f-b835-4d96b0efff90`、贡献520。新开会话的真实rollout turn_context独立核为 `codex / xingchiapi/gpt-6.1-sol / xhigh`，无裸worker或嵌套代理。
- **A — INCOMPLETE / guard deferred**：普通页面暂停/继续专项没有有效产品验证结果，fingerprint为空，不报NO_NEW_FINDING。初始平台中止、续接1报 `stream disconnected before completion: Upstream HTTP/2 stream failed`；续接2准备探针曾SyntaxError，修正后 `node --check` exit0仅证明语法。重启恢复独立核算232/232源码blob一致；恢复原a-retry2守卫先遇6/6容量，后报 `Orca terminal identity unknown; guard deferred`（exit1），未执行恢复后的产品流程，不用offline/改id绕过，不清他人槽位。旧任务ID线索未验证、不建单；Leader采纳INCOMPLETE并停止本路，贡献519终态Done。
- **B — NEW_FINDING / P2**：原 `library.importDir` 固定maxDepth=4，在depth=4不再进入子目录，返回统计未披露未扫描子树；原按钮承诺子文件夹全部PDF。正常两份一页文本PDF分别位于 `root/A/B/C/D/shallow-control.pdf` 与 `root/A/B/C/D/E/deep-target.pdf`：选root得到 scanned/imported/skipped=1/1/0，同根重试1/0/1；仅改选root/A得到2/1/1并成功补导深层文件。未观察原PDF或已有记录损失。
- **B证据与夹具纠偏**：完整未改app.js及仓库DOM/VM夹具，原按钮→fetch→真实createApi/importOne/store/PyMuPDF。`node open-b/probe.mjs` 的run/confirm两次各8 PASS / 2 FAIL / 0 SKIP / 0 fixtureErrors / 0网络尝试，业务与wrapper均exit1；两条失败同根因，不累加为两个发现。初轮6/4含两条合成正文不足50非空白字符的夹具失败，补足测试正文后两次有效运行均8/2，原日志保留。A/B均未修改业务源码；B每次运行前后232/232源码blob一致，Leader再次独立核算无差异。
- **去重与建单**：最终刷新86张全状态Issue、112条全状态PR、90条评论，含43张CLOSED+fixed-in-dev、0 needs-human、#78七项/#87及dev/agent-loop-memory两支ledger/LESSONS；未发现目录深度根因。与#78移动link重导入、#160/A copy故障、#144/#179选择及列表状态分别追踪。仅Leader创建本轮唯一Issue #199，v4 dedupe记录duplicate=false；明确Seen最高2，无晋升条目。
- **滚动与每日汇总**：本条仅追加固定agent/loop-memory的open-ledger.md，保留旧内容完整字节前缀。已存在每日汇总PR #173，不重复建PR；追加前head `6594b813363d83076b665c4a3a40201fea0193a0` 已包含最新dev `13bcb75d70977e47817459d955c52b3e95653dfd`（PR169合入），相对dev仅账本差异。推送后独立读回字节/树/单文件差异及精确head，交Close114 chat `575381f3-6cf0-4c61-9261-5f74b87507f1` 新开close-qa、复验新head六矩阵CI及merge-lock；旧head CI/QA不沿用。本Open不合入dev或宣称新CI通过。
- **守卫与证据边界**：本轮观测峰值6/6；Leader等待时释放自有槽位，A/B只释放自己的预留，重启后的未知原生terminal不作空闲推断。A贡献519、B贡献520均Done；Leader远端核验后收口，不留无执行的In progress。证据根 `C:/Users/15146/AppData/Roaming/orca/chat-scratch/3998e098cfcf5f2510e9748e1fd8578d`，A仓外准备根 `C:/Users/15146/AppData/Roaming/orca/chat-scratch/open109-a-d3db93c2`；原probe/日志附各贡献事项。未验真实DSH/浏览器、真实用户文库/PDF/云OCR/模型、外部DB、500文件上限、隐藏目录/符号链接、权限故障、跨平台/长路径、并发/崩溃/磁盘故障及完整npm/CI；本轮Issue仍未修复。

<!-- loop-open:open-20261210T023218Z -->

## Open112 — open-20261210T023218Z（2026-12-10 10:32 +08:00）

- **结果**：A/B 均为限定范围 `NO_NEW_FINDING`、`fingerprint=null`；新增 Issue 0，不登记占位指纹，不以局部通过推断既有问题已修复。
- **固定基线与专属执行**：唯一业务 SHA `13bcb75d70977e47817459d955c52b3e95653dfd`、tree `706baa03eb69dbaeddff8cfc4b2d6207684fc942`。Leader chat `ae026ce5-aeae-4cb1-ba43-98bcbafd838a`、父事项527；A 新 chat `6f083aab-8cc1-4072-ad8c-e003e85e59bc`、贡献528；B 新 chat `aecc4b7a-598d-4ecf-bb24-ed9b8ac8af9b`、贡献530。初始化及正式巡检的实际 rollout `turn_context` 均独立核为 `codex / xingchiapi/gpt-6.1-sol / xhigh`；在线守卫观测峰值5/6，无裸 worker 或嵌套代理。
- **A — 普通章节翻译生命周期**：原 `createApi/createStreams → translate-jobs → createAi → store/db`，每种 SQLite/JSON 引擎分别执行 warm23、暖态冷读8、重启seed9、cold17、终态冷读8，合计 **130 PASS / 0 FAIL / 0 SKIP / 0 fixtureErrors**；10个业务进程和 wrapper 均 exit0。验证同篇并发 start/resume 单任务身份、观察流断开不取消后台、按论文 ID 暂停贯通信号、继续只补缺段、独立 PID 将 running 断点恢复为 paused，以及12个选中段落的断点/缓存/进度一致；范围外第13段无缓存。复跑入口 `node <A-evidence-root>/run.mjs`，使用仓外合成传输及临时数据。
- **A 夹具纠偏与边界**：首次76 PASS/4 FAIL 把不足1000ms的内存进度当作缓存已提交；仅将合成首批响应等待调整为1100ms，遵循原 `lib/ai.js` 刷新门槛，红日志保留，不计产品发现。受控 `process.exit(0)` 后独立 PID 恢复不等于真实 OS 崩溃/断电；未验证旧任务 ID 恢复。#114重译、#137中文版父子早暂停、#182超过400段及#195断点写入故障仍归原单。
- **B — 安装预览与 CLI 契约**：原 PowerShell 7 `scripts/install.ps1` 三次 `-DryRun -SkipPyInstall` 分别验证自动 desktop、显式 web 的 `v1.3.2` 发布包及显式 desktop 的 main 源码，另测 `-Help`；原 Node `scripts/install-agent.mjs --help --json` 正常、`--mode unknown --dry-run --json` 按预期 exit1。专项 **23 PASS / 0 FAIL / 0 SKIP / 0 fixtureErrors**、wrapper exit0；复跑 `node <B-evidence-root>/run.mjs`。临时 desktop/web profile 与数据哨兵 SHA-256 均保持；预览目标/版本及帮助参数符合契约。
- **B 夹具纠偏与边界**：首两轮准备问题涉及 PowerShell 输出编码、合成 HOME 下的启动缓存和带引号 switch 绑定，保留原始日志，不计产品失败。文件清单明确排除合成 HOME 的 AppData 启动缓存，因此不宣称整个 HOME 零写入；已核 profile/数据哨兵保持。未实际安装、下载或运行 Bash，不将本次通过外推 #54/#119 或真实 DSH 宿主安装能力。
- **Leader 证据核验**：两路均以固定 Git 对象的 `git archive` 仓外副本执行，业务前后各232/232源码 blob 一致；Leader 另用固定提交的 `git ls-tree` 重算 A/B 各232/232、差异0，并回读原始计数、命令退出码、探针与守卫释放证据，不重跑业务或完整测试。业务子进程环境均来自主仓 `env.mjs` 白名单；不操作真实用户文库、模型或 OCR。
- **全状态去重**：最终全分页刷新87张 Issue（36 OPEN、43 CLOSED+fixed-in-dev、0 needs-human）、112条 PR（开放0）和90条评论；纳入 #78七项、#87及双支 ledger/LESSONS。两路均无可登记候选，未创建 Issue 或调用 dedupe 注册空指纹。两支 LESSONS 内容一致，SHA-256 `1ccc1fc0f5b9c8a77e1d61af78ddaa5d3703ad95ad5b72ec765f9ab856071e64`、最高 Seen=2，本轮不修改或晋升。
- **滚动账本与每日汇总**：巡检期间 [PR #173](https://github.com/qianxi-00/dsh-paper-workbench/pull/173) 已于 `2026-12-10T02:44:21Z` 合入 `dev@74ff3389cca94772286ceec43464675d757cdaf0`，原远端滚动分支随后删除。本轮从该最新 dev 干净快进恢复固定 `agent/loop-memory`，仅在本文件追加本段，保留全部历史字节前缀；距上次汇总合入不足24h，不重复创建日报 PR。业务证据继续只绑定先前固定 SHA，不宣称其已验证新 dev。
- **收口与未验范围**：A/B贡献528/530均 Done，各自真实 session guard 已释放；Leader 在推送、远端字节及单文件差异核验后仅释放本轮剩余槽位并完成父事项527，保留其他轮次。报告、可运行探针和必要原始输出附各贡献事项；未验真实 DSH/浏览器、用户 PDF/文库、真实模型/OCR、外部 DB、跨平台、真实安装/下载、Bash、OS 崩溃/断电、写入故障或完整 npm/CI。

<!-- loop-open:open-20261210T033059Z -->

## Open113 — open-20261210T033059Z（2026-12-10 11:30 +08:00）

- **结果与固定基线**：A/B 均 `NO_NEW_FINDING`、`fingerprint=null`；新增 Issue 0，不登记空指纹。唯一业务 SHA `74ff3389cca94772286ceec43464675d757cdaf0`、tree `cffde7e92ac7bc31e067940eef32c7453aa7068c`；局部专项通过不代表既有 Issue 已修复。
- **专属执行与守卫**：Leader chat `3b8da84f-bc54-4bab-bb0b-5a7a3dd8f455`、父事项532；A 新 chat `413a1f90-bedd-4c8c-ae6b-98cb76f538f3`、贡献533；B 新 chat `97a22cc6-1216-4bdf-903d-b3c0598ae5d0`、贡献534。启动参数固定 `codex / xingchiapi/gpt-6.1-sol / xhigh`，Leader 回读 A/B 实际 rollout turn_context 核为同一 model/effort 与各自 Bot cwd。在线守卫观测峰值6/6，无 subagent 或裸 worker；贡献均 Done，各自已释放真实 session 槽位。
- **A — 限流退避暂停与继续**：原 `createApi translate.start/pause/resume/status → translate-jobs → createAi → store/db`；SQLite/JSON 各以18段合成正文、并发1/3验证首次本地429后的真实2000ms退避、暂停、继续与独立进程冷读。四组暂停2/4/4/5ms，信号 aborted、50ms内无新请求；继续保留 jobId 且跳过已完成段落，8组最终 done、completed=18、failed=0。每引擎 warm33＋paused冷读3×2＋完成冷读17，合计 **112 PASS / 0 FAIL / 0 fixtureErrors**，8个子进程及 wrapper exit0。复跑 `node <A-root>/probe.mjs run`；源码 `lib/index.js:2302/2307/2314`、`lib/translate-jobs.js:557/661/826/844`、`lib/ai.js:774/885/907/1508/1539`。Open112普通生命周期与本轮退避时序分别保留。
- **B — 独立页附件生命周期**：原附件按钮→文件选择→同名Unicode文件上传→“总结全文”→移除附件→再提问→新进程重挂完整应用；原 API、文件存储及宿主 prompt 接缝。验证分配独立路径、字节及精确路径进入 prompt，移除后UI/清单/磁盘/后续prompt一致，空文件、合成FileReader失败及40MB+1边界有可见反馈且正常重试恢复。暖 **16 PASS**、冷 **6 PASS**，合计 **22 PASS / 0 FAIL / 0 SKIP / 0 fixtureErrors**，两个业务进程及 wrapper exit0。复跑 `node <B-root>/probe.mjs`；原入口 `assets/app/app.js:8183/8342/8373/8385/8504/8534`、`lib/index.js:2568/2580/2585`。
- **原件与夹具纠偏**：A-root `C:/Users/15146/AppData/Local/Temp/open113-a-74ff3389`，B-root `C:/Users/15146/AppData/Local/Temp/open113-b-74ff3389`；探针、必要原日志和报告附各贡献事项。A早期等待缓存落盘才暂停，已错过退避，准备运行88 PASS/24 FAIL、exit1及无效sleepImpl尝试不计产品证据；B首次file URL字符串路径导致0业务断言/1 fixtureError，修正URL对象后正式22/0，不与中间20/0重复累计。Leader回读两路原始计数/退出码，并独立按固定Git对象重算A 163/163、B 187/187源码blob，均0差异；未重跑业务或完整测试。
- **全状态去重与教训**：收口刷新87张全状态Issue（36 OPEN、43 CLOSED+fixed-in-dev、0 needs-human）及0开放PR，纳入#78七项/#87、#199/#198/#197及双支ledger/LESSONS；A比较#114/#137/#182/#195，B比较#115/#187/#176和既有附件清单写失败根因。无新候选、不建单。两支LESSONS blob均 `8470bdd7433c84b91894f7ff6a2ae8ba1593519f`，44条Seen最高2，无晋升。
- **滚动同步与收口**：保留Open112及全部既有字节，以 `c04e874bb49787081fb8df6c3bbe7105e8eb39ad` 为账本前态，仅追加本段到固定 `agent/loop-memory`。PR #173于 `2026-12-10T02:44:21Z` 已合入dev，距上次每日汇总不足24h，本轮不另提PR。推送后核远端精确head、字节前缀与单文件树差异；只释放本轮槽位，保留其他Close/Release执行。
- **未验边界**：Windows/Node v24.20.0、合成模型与临时文库限定专项；未验真实DSH/浏览器/文件选择与下载、真实用户PDF/文库/模型/公网限流/OCR、第二/三次退避、拖放/40附件上限、并发ABA/跨进程竞争/刷新失败、进程崩溃/磁盘故障、外部DB、其他OS或完整npm/CI。不外推真实宿主附件读取能力或既有缺陷修复状态。

<!-- loop-open:open-20261210T043058Z -->

## Open114 — open-20261210T043058Z（2026-12-10 13:30 +08:00）

| 指纹 (`fingerprint`) | 状态 | 关联 | 摘要与边界 | 更新日期 |
| --- | --- | --- | --- | --- |
| `translate-resume-historical-job-id-overwrites-current-task-checkpoint` | OPEN / P2 | [#203](https://github.com/qianxi-00/dsh-paper-workbench/issues/203) | 继续旧翻译jobId会重启已替换范围，与当前同篇任务并行并覆盖paper级断点；SQLite/JSON暖态+独立冷进程验证，真实DSH/模型未验 | 2026-12-10 |
| `study-note-markdown-silent-truncation-at-120000` | OPEN / P2 | [#203](https://github.com/qianxi-00/dsh-paper-workbench/issues/203) | 新建研读笔记超过120000 UTF-16字符被存储层裁剪，界面仍报成功；SQLite/JSON暖态与冷读复现，PG/MySQL/真实浏览器未验 | 2026-12-10 |

- **固定基线与专属执行**：唯一业务SHA `74ff3389cca94772286ceec43464675d757cdaf0`、tree `cffde7e92ac7bc31e067940eef32c7453aa7068c`。Leader chat `d4032a1c-0551-47b6-a086-0ecea31191ea`、父事项538；A新chat `75e9ebb4-c71f-4501-afa4-be22facca5cf`、贡献539；B新chat `0423ae64-e509-4e4f-b9d5-261b9b6e4017`、贡献541。实际巡检turn_context均为 `codex / xingchiapi/gpt-6.1-sol / xhigh`，无subagent或裸worker。守卫高水位6/6，等待期间Leader释放自身槽位，A/B各自完成并仅释放本chat槽位。
- **A — NEW_FINDING / P2**：`translate-resume-historical-job-id-overwrites-current-task-checkpoint`。同篇启动并暂停A(s1)，启动B(s2)，再用旧A.jobId调用公开 `translate.resume`；A可恢复并与B并行，A完成后纸本文库断点写成A done/s1，独立冷进程找不到B的续传范围。以当前B.jobId或paper ID继续则只运行B且冷读恢复B。SQLite/JSON两引擎暖/冷共12进程，136 PASS / 40 FAIL / 0 fixtureErrors；40红断言均指向同一候选，不计多项，正常组exit0，旧ID组及wrapper exit1。代码 `lib/translate-jobs.js:247,249,334,466,522,844,850,898`、`lib/index.js:2302,2307,2314,2321`。证据 `C:/Users/15146/loop/dsh-paper-workbench/open114/open-a/run-NghiIT/`。未验真实页面点击、真实模型计费、外部数据库及崩溃/断电。
- **B — NEW_FINDING / P2**：`study-note-markdown-silent-truncation-at-120000`。通过笔记新建按钮提交120002 UTF-16字符，数据库与API仅保留120000，末尾被裁且页面报“已保存研读笔记”；SQLite/JSON独立冷进程确认。119999及120000字符对照完整。28 PASS / 8 FAIL / 0 fixtureErrors；四业务进程及wrapper exit1，失败为同一截断根因。位置 `lib/db.js:1141,1159`、`lib/db-backend.js:277,294`、`assets/app/app.js:4813,4816,4821`、`lib/store.js:826-831`、`lib/tools.js:549`。未动态测PG/MySQL、真实DSH/浏览器、模型或完整npm/CI。验收需长度边界完整保存，或写前明确拒绝并保留可重试内容，不能静默成功丢字。
- **去重、建单与教训**：收口刷新87张Issue（36 OPEN、43 CLOSED+fixed-in-dev、0 needs-human）、开放PR仅#202；检查#78、#87、#114、#137、#182、#195、#196、#197、#198、#199及相关评论和两支ledger/LESSONS。两指纹均 `v4 dedupe duplicate=false`，A/B根因彼此独立；A区别既有翻译意图、早暂停和断点故障，B区别笔记迟到回包、引用渲染、归档读取。唯一创建[#203](https://github.com/qianxi-00/dsh-paper-workbench/issues/203)，OPEN + bug，点读确认正文完整，两项合并且验收条件已列。该账本行未引入第三方Issue引用。LESSONS最高Seen=2，无需晋升。
- **滚动账本与每日汇总**：从最新dev `74ff3389cca94772286ceec43464675d757cdaf0`及此前Open113滚动head `9ba6b72f33e9b19ff9811cd69552538e24cf3dde`续写，仅追加本轮记录并保留历史字节；每日PR #173于2026-12-10T02:44:21Z合入，24小时未到，不另提PR。推送后核对远端head、文件字节和tree。Open不合入dev；新滚动head的CI/QA由后续Close独立核验。
- **证据、边界与收口**：A报告与探针/代表暖冷日志在贡献539；B报告、`b-probe.mjs`、`b-results.json`、暖冷日志及源码完整性记录在贡献541。仓外根 `C:/Users/15146/loop/dsh-paper-workbench/open114/`。两路固定源码导出前后232/232 blob匹配，主仓和产品文件未改。限Windows/Node v24.20.0、SQLite/JSON及合成数据；未验真实用户库、浏览器/DSH、模型计费、PG/MySQL、跨平台、并发崩溃/磁盘故障和全套CI。Issue待开发修复；父事项只在issue和滚动账本验证后关闭，本轮无代码修复。

<!-- loop-open:open-20261210T053059Z -->

## Open115 — open-20261210T053059Z（2026-12-10 13:30 +08:00）

| 指纹 (`fingerprint`) | 状态 | 关联 | 摘要与边界 | 更新日期 |
| --- | --- | --- | --- | --- |
| `subscription-editor-stale-index-after-preceding-delete-overwrites-unrelated-topic` | OPEN / P2 | [#204](https://github.com/qianxi-00/dsh-paper-workbench/issues/204) | 编辑B时删除前项A，沿用旧索引覆盖C并保存两条B；原完整应用DOM/VM、真实设置API/磁盘/新进程验证，真实DSH/浏览器未验 | 2026-12-10 |

- **固定基线与专属执行**：业务SHA `74ff3389cca94772286ceec43464675d757cdaf0`、tree `cffde7e92ac7bc31e067940eef32c7453aa7068c`。Leader chat `3bfdf628-2251-48d5-a7b7-cb46eb9260ab`、父事项543；A新chat `6cf51fb2-5f00-49bc-bab6-f64421536aa0`、贡献544；B新chat `e8a57fb4-b061-419a-bde9-3922c987d8da`、贡献545。启动与正式巡检turn_context均为 `codex / xingchiapi/gpt-6.1-sol / xhigh`；无嵌套subagent或裸worker，守卫观测峰值6/6，等待期间Leader释放自有槽位，收齐后重新登记收口。两贡献均Done。
- **A — NO_NEW_FINDING（限定范围）**：合法多论文备份的merge/replace，SQLite第二篇笔记写入中止及JSON最终提交write/rename失败，检查四类数据整体回滚、后续无关提交、正常重试、幂等及独立冷读。6暖态和12冷读进程，204 PASS / 0 FAIL / 0 SKIP / 0 fixtureErrors，含48项冷读断言不重复累计；业务进程、wrapper和语法检查exit0。原 `createApi → store → db-backend.importSnapshot/exportSnapshot`，位置 `lib/index.js:2492,2498`、`lib/db-backend.js:1771,1795,1820`、`lib/db.js:226,471,493`。既有正常回导覆盖与本轮失败恢复证据分别保留，不包装为#41新问题。
- **B — NEW_FINDING / P2**：编辑三个启用订阅A/B/C中的B，未关闭编辑器即删除A，再更新B并保存；旧 `ed.idx` 将C替换为B新，草稿/请求为[B旧,B新]，持久规范化为[topic-b旧,topic-b-2新]，界面仍报保存成功。重开设置、冷读API/文件和订阅解析器均确认C消失且原B沿用旧关键词。暖30 PASS/5 FAIL、冷2 PASS/4 FAIL，最终合计32 PASS / 9 FAIL / 0 SKIP / 0 fixtureErrors；两业务进程exit1，外层PowerShell exit0。9个FAIL对应同一根因，不累计初跑26/8。普通编辑、删除后项、先更新再删前项和删除编辑对象对照通过。
- **B根因与验收**：`assets/app/app.js:5848–5855,5868–5869` 保存索引后删除前项未重定位；`:5598–5601` 按旧索引更新，`:6176` 提交整表；`lib/index.js:972,1023–1049`、`lib/arxiv.js:1165–1182,1245,1355` 正常规范化/解析但不能恢复前端丢失项。修复按稳定ID定位；原目标不存在时取消或明确拒绝；回归删除前项/多前项/后项/自身、末项、普通编辑、取消重开，并核对DOM、真实请求、磁盘、冷读及订阅描述，无关方向逐字段保留。
- **去重与建单**：Leader终态刷新88张全状态Issue（37 OPEN、43 CLOSED+fixed-in-dev、0 needs-human）、开放PR仅#202，以及两分支ledger/LESSONS，包含#78七项/#87、#199/PR202、Open114 #203。核对#137失效Feed筛选、#105关键词别名、#8并发配置、#161取消OCR草稿，均不同根因。首次 `v4 dedupe duplicate=false`，仅创建[#204](https://github.com/qianxi-00/dsh-paper-workbench/issues/204)，OPEN+bug，点读正文与本地原稿一致。两支LESSONS各44条，Seen最高2，无晋升。
- **原件与范围**：仓外根 `C:/Users/15146/loop/dsh-paper-workbench/open-20261210T053059Z/`；A `a/probe.mjs run`、`a/results.json`、`a/integrity.json`及代表日志，B `b/probe.mjs`、`b/fixture.mjs`、`b/result-warm.json`、`b/result-cold.json`、`b/run.log`，均附贡献事项。Leader回读原始结果，A固定导出232/232 blob、B报告41/41 blob匹配；业务网络/模型/云调用均0。未验真实用户库、真实浏览器/DSH、外置SQL/其他OS/Node、完整npm/CI、界面取消备份、进程强杀/断电或跨进程并发写；不外推既有缺陷修复状态。
- **滚动账本与收口**：保留Open114及全部历史字节，仅追加本段至固定 `agent/loop-memory`；每日汇总PR #173于 `2026-12-10T02:44:21Z` 合入dev，24h未到不另提PR。提交后核验单文件树差异、远端head与字节前缀；Open只登记，不实施业务修复或合入dev。A/B已结束且释放自有守卫，Leader远端核验后释放本轮剩余槽位，保留其他轮次守卫并关闭父事项。

## Open116 — open-20261210T063100Z（2026-12-10 14:30 +08:00）

- **固定基线**：dev `261fd681078a32bef783e6591b1060ebe257e6e8`，tree `186dcc1e08342de800c073d5e7af48f62bbe7456`；启动记忆 `9aa1f47bf9faad6a63d2ecb4b3b8b2d8c95396d6`。两路独立专属 Bot chat 均由显式 codex / xingchiapi/gpt-6.1-sol / xhigh 启动，并核对正式 turn_context；无 subagent/裸 worker。各轮 guard 均未超过 6，交接临时双槽计数最高 4/6。
- **A · 有界 NO_NEW_FINDING / fingerprint=null**：初始 chat `4eb6b82c-3dfa-451e-8ecc-beb8297f051a` 和第1次新 chat `749664c9-caf8-4e02-ae11-6717b5419fee` 均在安全检查后停止，未形成有效结论；第2次新 chat `fdd0f559-3746-42d1-80d3-b27781a498c6` 完成普通论文库排序/过滤检查，贡献事项549 Done。原 createApi→store、205条隔离合成元数据、完整未修改 app.js 与原仓 DOM/VM、独立 Node 冷读：`29 PASS / 0 FAIL / 1 SKIP`，主脚本/冷读/语法检查均 exit0；前后232/232源码blob匹配，业务网络尝试0。本地列表无分页入口，明确SKIP，不以在线或对话选择器数量边界代替。未测真实宿主、真实文库/外部服务、并发与存储故障。
- **B · NEW_FINDING / P2**：`conversation-paper-capacity-truncation-claims-add-success` → 唯一新单 [#205](https://github.com/qianxi-00/dsh-paper-workbench/issues/205)。chat `9f78742d-f03c-4977-89cb-8a1fdd28c910`，贡献事项548 Done。`assets/app/app.js:8323` 先截前30个ID，`:8327`无条件提示已加入；`:8560/:8576/:8595`满额入口/候选仍可点。已有30篇选择第31篇后，请求、真实conv.list、chats.json、可见标签及派生范围均不含目标；原30篇保留，29→30和移除一篇后再加入正常。保持lib/conv.js既有30篇上限，修复成功提示与实际状态一致性。
- **B证据与边界**：完整原app经真实API/store写合成chats.json；SQLite/JSON环境各warm `24 PASS / 5 FAIL`、独立cold `5 PASS / 1 FAIL`，合计 `58 PASS / 12 FAIL / 0 SKIP / 0 fixtureErrors`，四业务进程均exit1且失败同指纹。两环境的会话权威文件都为chats.json，不称两种独立会话存储。原test-conv `69 PASS / 0 FAIL / exit0`；Leader另核对39/39导出源码与固定Git blob一致，未代跑业务测试。未验真实浏览器/DSH原生会话、模型/OCR、用户文库或远端DB，范围提示词仅原纯函数验证。
- **最终去重与建单**：2026-12-10T06:58:26.896Z重新完整读取89业务Issue（37 OPEN、44 CLOSED+fixed-in-dev、0 needs-human）、115全状态PR、101评论及`dev` / `agent/loop-memory`四份当前记忆，含#78全部七项、已关闭#87；开放PR0。指纹与容量上限同根因无匹配；v4 dedupe首次返回duplicate:false。仅Leader单次创建#205并逐字节核验Issue正文，包含完整离线复现脚本；#109/#144/#145/#182/#186等不重复报单。
- **滚动同步与日更门槛**：仅追加固定分支`agent/loop-memory`本文件，保留历史字节前缀，写后读回核验。最近日更PR#173于2026-12-10T02:44:21Z合入，距离本轮不足24h，因此不新建日更PR。两个固定LESSONS最高Seen2，无Seen≥3晋升项，不覆写LESSONS。
- **精简原件与收口**：研究目录`~/loop/dsh-paper-workbench/open-20261210T063100Z/a/`的list-check.mjs/list-result.json、`b/`的probe.mjs/四份业务JSON/integrity.json；完整B脚本已随#205内联留存。收口顺序为读回滚动账本、按精确session释放Leader/A各重试/B/预留guard槽位，再将父事项547关闭；最终写入与释放结果记录于父事项。


## Open117 — open-20261210T073252Z（2026-12-10 15:30 +08:00）

| 指纹 (`fingerprint`) | 状态 | 关联 | 摘要与边界 | 更新日期 |
| --- | --- | --- | --- | --- |
| `feed-merge-stale-title-slot-after-identity-bridge` | OPEN / P2 | [#208](https://github.com/qianxi-00/dsh-paper-workbench/issues/208) | 普通跨订阅书目合并后旧题名索引指向空槽，第四条正常观察使整批search.latest拒绝；直接合并与两独立进程同错，真实来源/宿主未验 | 2026-12-10 |

- **固定基线与执行**：dev `261fd681078a32bef783e6591b1060ebe257e6e8` / tree `186dcc1e08342de800c073d5e7af48f62bbe7456`；启动滚动记忆 `11136dd73921f254387c9ae7a6af39a942a1f85d`。Leader `ea2da654-80d5-48ac-aa45-6f20b7b54148`、父事项554；专属Bot均以显式codex / xingchiapi/gpt-6.1-sol / xhigh新开chat，正式turn_context已核；无子代理/裸worker。守卫观测最高5/6，未知快照按上限重试，无放宽门禁。
- **A恢复与终态**：原chat `50280d7c-9567-46c9-ba7d-f2bab7a316ae` 在形成候选后中断；第1次新chat `94333674-8c38-4f00-af3b-aeed4a9d31b5` 完成既有普通书目合并复核，贡献555 Done，NEW_FINDING/P2。四条响应依次为A/arXiv长题名+ID、A/OpenAlex短题名+DOI、B/arXiv同ID短题名、B/OpenAlex同短题名无DOI；原解析器及公开API接收合法可选字段，均HTTP200。
- **A证据**：直接合并8 PASS/1 FAIL，正常公开检索5 PASS/0 FAIL，两独立候选进程各4 PASS/1 FAIL，最终21 PASS/3 FAIL/0 fixtureErrors；外层exit1，三次异常均为`Cannot read properties of null (reading 'authors')`。删除任一记录不抛错，反序得到一条，正常同题名/完整DOI对照保留两来源/两订阅；配置/文库索引字节不变，控制论文保留，无结果缓存、业务网络0。不将早期`2 !== 1`数量断言计独立缺陷；首轮误用不存在的store.getPaper已纠正并单独保留原件。
- **A根因与验收**：`lib/arxiv.js:1785`清空额外槽，`:1748/:1791`未重定向旧题名，`:1767/:1782`把空槽交给`:1702`的合并函数；原`search.latest`经`lib/index.js:1593`→原Feed收集/合并/错误包装拒绝。修复须保留全部合法观察，并让旧arXiv/DOI/题名别名继续指向有效记录；直接与公开入口均返回一条且保留DOI/两来源/两订阅，继续验证移除/反序及配置文库不变。没有观察到文库数据丢失。
- **B恢复与终态**：初始chat `20be5de7-7559-4e7f-ab72-5ff78d397635`仅参数预检，正式guard连续未知后未执行业务；第1次新chat `7088f351-c4f4-4aaa-9c60-a0210b454608`恢复完整核验，贡献556 Done，NO_NEW_FINDING/fingerprint=null。原完整app/同SHA DOM/VM验证对照页目录点击/Enter/空格、同页异节/重复标题/中文及三级标题、活动项/章节消息、目录重开/无目录、脚注选区的page/sectionId/blockId/revision；专项107 PASS/0 FAIL/0 SKIP/0 fixtureErrors，业务/包装exit0；原reader专项139 PASS/0 FAIL/exit0另列，业务网络0。两次平台夹具观察偏差已纠正，不计产品失败。
- **终态去重与建单**：Leader重新读取90张全状态Issue、117张全状态PR、101评论及dev/agent-loop-memory两份ledger与LESSONS；包含44 CLOSED+fixed-in-dev、0 needs-human、#78七项/#87，开放PR206/207不改。A与#21分页预算、#193来源错误投影、#57字段类型、#105关键词、#137筛选、#204编辑索引根因不同；B与#109/#177边界不混报。v4首次dedupe返回duplicate=false，仅创建[#208](https://github.com/qianxi-00/dsh-paper-workbench/issues/208)，回读OPEN+bug、正文规范化后与原稿完全一致。
- **完整性与原件**：两侧完整固定副本各232/232跟踪文件；Leader独立逐文件Git blob核验两侧均232/232、差异0，主仓clean。根`C:/Users/15146/loop/dsh-paper-workbench/open-20261210T0730Z/`；A的REPORT.md/recheck.mjs/recheck-results.json/recheck.log/dedupe-audit.json，B的REPORT.md/probe.mjs/results.json/reader-regression原日志/integrity.json/dedupe.json，及leader-source-check.json；报告≤40行，证据已附贡献项，不打包封卷。
- **未验与日更**：均为临时合成数据与离线响应，未验真实来源发生率、真实浏览器/DSH/PDF/模型/OCR/Vault/用户库、外置DB/其他平台、并发/故障、全套npm/CI；不外推真实用户损失。两支LESSONS最高Seen2，无晋升。上次日更PR173于2026-12-10T02:44:21Z合入，未满24h，本轮仅推滚动分支，不新提日更PR。两贡献已Done并释放自有guard，Leader读回远端账本后释放本轮余槽并关闭父事项。

## Open118 · 2026-12-10T08:31Z · 日志满窗刷新边界与焦点提交一致性

- **固定基线与调度**：dev `d07ae10f0e08782faef96a7ae857c421253ad05a`，tree `559a1ecaaf8dc29d7e9a3e1c4541c56bd3ac1ed2`；启动记忆 `2123b8b1927aae2b1a64d66629bd0d08b7fe6b6a`。open-a/open-b专属新chat均显式codex/xingchiapi/gpt-6.1-sol/xhigh，正式turn_context核验；无subagent/裸worker，guard各次均≤6。
- **A · 限定NO_NEW_FINDING / fingerprint=null**：原chat `b147ada8-e320-44f9-a724-3fbfa8aa5a14`、贡献562 Done。真实paper.context.set/get、conv.create/list及原provider/store，在临时合成两篇三页论文/两会话下，对提交严格读EIO、临时写ENOSPC、最终rename EACCES分别检查失败不发布、目标不变、邻会话队列继续、健康重试/幂等/清除/冷读。定向3暖各24+3冷各7，共93 PASS/0 FAIL/0 SKIP/0最终fixtureErrors；原test-paper-context另19 PASS/0 FAIL，全部最终进程exit0，0业务网络，36/36固定blob前后相符。
- **A复核与夹具**：第1次新chat `6ff37c70-ee1b-4743-ae63-ececc9a6ed7b`只读核验原日志/JSON、独立PID及36个实际source blob，贡献564 Done；保留限定NO_NEW_FINDING。初轮92 PASS/1 FAIL是故障落在前置getConversation而非严格提交读的夹具预期错误；改到第二次registry读后全绿，原件保留、不累加。未重跑产品流程。
- **B · NEW_FINDING / P2**：`reader-log-drawer-fixed-window-length-suppresses-live-refresh` → 本轮唯一新单[#210](https://github.com/qianxi-00/dsh-paper-workbench/issues/210)。原chat `468347be-091b-4824-b466-5edaf0105876`、贡献563 Done；第1次新chat `1bac8614-d391-40eb-acc1-5c52cca57a81`只读复核既有证据。原完整app按钮/2500ms轮询经真实createApi→logs.list→logger→SQLite或JSON；199→200正常，第201完成/202失败已入API/state且lastSeq前进，抽屉仍旧第200条，收起重开恢复。
- **B证据与根因**：每引擎16 PASS/3 FAIL，共32 PASS/6 FAIL/0 SKIP/0最终fixtureErrors；业务/包装exit1，六红断言均同根因。39/39源码blob前后相符，业务网络0。assets/app/app.js:7817仅比较events.length，7818–7819虽更新state，7820–7821满200条时跳过render；lib/index.js:2298和lib/db.js:28,946–952说明默认窗口200。仅报前端显示陈旧，不主张任务失败或日志丢失；保留200行限额。初轮窗口300/关闭等待、driver选择、db.engine()夹具错误分列，不计产品缺陷。
- **去重与建单**：Leader于2026-12-10T08:44:26.767Z全读91业务Issue（44 CLOSED+fixed-in-dev、0 needs-human）、118 PR、101评论及双支账本/LESSONS，含#78七项/#87；日志抽屉满窗刷新无同根因。#30/PR141为logger异步故障隔离，本次顺序成功读后DOM刷新不同；开放PR207/209范围不同。08:49本地v4首次dedupe duplicate=false，创建前再读全状态Issue无指纹匹配；仅单次创建#210，回读OPEN+bug、正文规范化一致，含完整可运行探针。
- **历史收尾事实**：两路原status=INCOMPLETE均仅因生成目录删除被自动审批拒绝（A `blocked by policy`；B `rejected: blocked by policy`）；被拒删除未执行，源副本/合成目录原样留存。两路各新会话重试1只读验收现有证据，保留历史状态与拒绝事实；未重试删除、未改审批/安全门禁，未使用needs_you。精简原件根 `C:/Users/15146/loop/dsh-paper-workbench/open118-0f79023d/`，各路REPORT/probe/results/原日志/review及Leader快照，已附贡献项，不打包。
- **边界与滚动同步**：仅离线合成数据、DOM/VM与本地真实存储；未验真实DSH/浏览器/真实PDF解析/用户库/模型/OCR、真实长任务、OS存储故障/掉电、跨进程多写、外置DB、其他平台及全套npm/CI。两支LESSONS最高Seen2，无晋升。最近日更PR173于2026-12-10T02:44:21Z合入，未满24h，本轮只追加agent/loop-memory本文件，不新提日更PR。两路原chat与复核chat均已报告精确guard释放，Leader在远端账本核验后释放本轮剩余槽并完成父事项。


## Open119 — 2026-12-10T09:31Z · 高亮保存错误反馈

- **固定基线与并发**：`origin/dev@b267522248768ef9942d3b9e853f550e9c454ef6`，tree `86bcdc76c61a848992d6610a5d56257ba6f751d5`。A/B正式turn_context均为`codex / xingchiapi/gpt-6.1-sol / xhigh`；峰值6/6，无嵌套代理。
- **Open A · INCOMPLETE**：原chat与3次新chat重试均未交付完整产品复现；最终chat `c3b86294-2d6d-4cae-bc2d-00b40b5f2327`明确INCOMPLETE。OCR写入时序线索未完成验证，未采纳、未建单。
- **Open B · NEW_FINDING / P2**：指纹`reader-highlight-save-failure-overwritten-by-success-toast`，贡献事项569 Done。原app探针`node C:\Users\15146\loop\dsh-paper-workbench\open119\b-retry1\fixed-2\scripts\test-reader-bridge.mjs`：152 PASS/1 FAIL/0 SKIP，exit1；唯一FAIL为`notes.save`失败后仍toast“已保存高亮”。正常高亮几何/持久化对照9 PASS/0 FAIL。
- **唯一新Issue**：[#218](https://github.com/qianxi-00/dsh-paper-workbench/issues/218)，OPEN+bug；仅证明用户可见保存状态误报，不推断存储丢失。源码`assets/app/app.js:2185-2193,7041-7065`。
- **去重**：最终97业务Issue、121 PR；44 OPEN、45 CLOSED+`fixed-in-dev`、0 `needs-human`。候选不同于#128跨页坐标存错、#36空内容高亮、#183笔记迟到回包串页；相关评论无同根因。唯一当前`→ dev`开放PR #217为1.4.0发布准备。
- **滚动同步**：日更PR #173于2026-12-10T02:44:21Z合入，距本轮不足24h；仅更新`agent/loop-memory`，不提日更PR。双支LESSONS最高Seen 2，无晋升；本轮各自guard已释放。
- **验证边界**：离线原版应用DOM/VM与合成失败响应；未验真实DSH/浏览器/OS权限、外部数据库与网络链路；Leader未改业务代码或跑全套测试。
- **证据**：`C:/Users/15146/loop/dsh-paper-workbench/open119/b-retry1/report.md`；Issue正文含复现、对照、指纹和验收标准。

## Open121 — open-20261210T143000Z（2026-12-10 22:30 +08:00）

- **固定基线与并发**：`origin/dev@9c8dc72535e1701d257caa1b7c1539f9b19d7f17`，tree `e907db8f96094d784d2703af938fc2859d37b4b3`。open-a `04c5c0cd-e55f-42cb-b4f0-4a1c66edf231`、open-b `90fa7c21-f1a8-43b3-bd30-043195073ed9` 均为专属Bot新chat，显式 `codex / xingchiapi/gpt-6.1-sol / xhigh`；Leader核得守卫峰值 **6/6**，无嵌套subagent或裸worker；三方最终均报告精确释放。本轮最大并发含Leader时为6。
- **A · NO_NEW_FINDING**：贡献事项581 Done。固定SHA临时导出248/248 blob一致、共享checkout未改。文档缓存/OCR恢复 `node scripts/test-doc-recovery.mjs` **29 PASS/0 FAIL**；OCR/版面取消 `node scripts/test-ocr-cancel.mjs` **16 PASS/0 FAIL**，均exit 0、业务网络0。源码 `lib/doc.js:1259-1266,1334-1360,1385-1388`、`lib/layout.js:985-1000,1029-1063` 的旧正文stale标记、文件身份和取消断点对照均符合；未检出新指纹。未验真实DSH/浏览器/用户PDF/云OCR、外部DB、OS权限/断电并发。
- **B · NEW_FINDING / P2**：`citations-import-discards-bibliographic-fields` → 本轮唯一新单 [#222](https://github.com/qianxi-00/dsh-paper-workbench/issues/222)，OPEN+`bug`，正文已回读；贡献事项579 Done。BibTeX/RIS完整记录经真实导入API和store进入合成库时丢卷期页码及出版类型，冷读不能恢复，界面仍报成功；书籍导出成`@article`且publisher消失。`lib/citations.js:2067-2083,2126` 输入映射未传字段，`lib/store.js:590-615` record白名单再裁剪，导出见 `lib/citations.js:1128-1185,1254-1281,1574-1609`。暖进程47 PASS/20 FAIL，独立冷进程9 PASS/18 FAIL，两者最终复现一致；原 `node scripts/test-citations.mjs` 8 PASS/0 FAIL；UI预览零写入及解析器/格式化直接往返对照通过。固定源码248/248 blob一致，网络0。验收须贯通导入映射、store持久化、冷读和五种格式导出，同时保持去重、缺PDF确认和预览零写入；未验Zotero真库、DSH/浏览器/用户库、其他OS/Node、外置DB与完整CI。
- **去重与证据**：开轮快照及建单前刷新均读全量97业务Issue、124 PR、105评论，含49张CLOSED+`fixed-in-dev`、0 `needs-human`，并核对dev/`agent/loop-memory`账本和LESSONS、#78七项及#87正文。候选在Issue、PR正文和评论均无精确指纹；相似#208订阅题名索引、#172历史URL别名、#126 UI状态读写根因不同。开放dev PR #220/#221保持Close归属。精简证据在B贡献项579附件及 `C:/Users/15146/loop/dsh-paper-workbench/open-20261210T143000Z/`；建单草稿保留为复核参考。
- **日更与守卫收尾**：日更PR #173于 `2026-12-10T02:44:21Z` 合入，未满24小时，本轮仅滚动更新，不提日更PR。A释放时报告Loop守卫同步prune已过期且Orca状态`done`的Close session `6c0356cf-2d48-41dc-a45e-09b981be685e`（近期完成PR221）；未重建或操作该会话。其余Close/Release工作与守卫未更动。

<!-- loop-v4-open:open-20261210T143000Z fingerprint:citations-import-discards-bibliographic-fields -->

## 2026-12-10 Open122 · open-20261210T153005Z

- **固定基线**：`dev@9c8dc72535e1701d257caa1b7c1539f9b19d7f17`，tree `e907db8f96094d784d2703af938fc2859d37b4b3`；两路使用 codex / xingchiapi/gpt-6.1-sol / xhigh 新 chat，无嵌套 subagent，守卫观测峰值 6/6。
- **本轮唯一新单**：[#223](https://github.com/qianxi-00/dsh-paper-workbench/issues/223)，OPEN + `bug`，Leader 已回读正文与原稿一致；合并下列两项独立 P2，均尚未修复。
- **Open A · NEW_FINDING / done**：`rag-annotation-mutations-not-synchronized` → #223 / A。`annotations.delete/clear` 成功提交后未同步已有 RAG 索引，权威列表和 notes 镜像为空，但 SQLite/JSON、FTS5/BM25、Agent 全库检索及独立冷进程仍返回已删除备注；手动重建恢复。根因 `lib/index.js:2657,2663` 缺少已有 `syncRagBestEffort`，`lib/rag.js:836` 仅在索引缺失时重建。
- **A 证据与验收**：最终 `node open122-a-probe.mjs` 72 PASS / 20 FAIL / 0 fixtureErrors，exit1；失败全部为同一旧命中未清除根因。SQLite 暖19/6、冷7/6、重建13/0；JSON 暖15/4、冷7/4、重建11/0（PASS/FAIL）；studyNotes 保存/删除正常对照通过，原 `node scripts/test-rag-and-graph.mjs` 10 PASS/0 FAIL、exit0，业务网络0；源码248/248原blob一致。验收覆盖两种删除、两后端/两搜索引擎、同次/冷进程/Agent结果以及保存编辑同步；保留其他论文及材料。
- **Open B · NEW_FINDING / done**：`citation-graph-unmatched-title-fallback-publishes-unrelated-root` → #223 / B。目标没有 DOI 或 DOI 查询404，题名不精确匹配时 `lib/graph.js:312` 的 `exact || results[0]` 把 W910 其他论文当作当前论文图谱中心并缓存24h；暖读零fetch及独立冷进程均复用错误图谱。`lib/index.js:2815` 与 `assets/app/app.js:11327-11328` 将结果绑定当前论文并自动选中错误根节点。
- **B 证据与验收**：`node open122-b-repro.mjs` 修正夹具隔离后两次独立运行各19 PASS/11 FAIL、exit1；失败是同一根因的多个观测。精确题名在第二条、精确DOI、空结果明确报错、强制刷新恢复及文库不变等对照通过，导出83/83原blob一致。未确认候选不得发布为已确认根节点或写入该缓存；诊断应可重试或明确选择，覆盖正确匹配、缓存及独立冷读。
- **终态全量去重**：Leader 刷新98张业务Issue、124张全状态PR，含49张CLOSED+fixed-in-dev、0 needs-human；读取dev和agent/loop-memory四份ledger/LESSONS。两指纹首次v4登记均duplicate=false。#216/PR219为功能需求/实现；#78、#87、#103C、#183、#196、#218、#222均不同根因；开放PR220/221未覆盖。本轮仅建1张Issue，不另建重复单。
- **边界**：真实API/store/RAG/tools与临时合成文档、离线OpenAlex；B仅轻量执行源码UI函数。未验真实DSH/浏览器、实时OpenAlex、真实PDF/用户库、外置DB、其他OS/Node与完整npm test。Leader仅审阅证据、去重/建单及同步账本，未跑业务测试、未改业务代码。
- **调度与日更**：A chat `9530f1fb-3357-4b30-80ff-16b0414cb0d4`、B chat `e9bdac57-40c8-44f4-87e2-65c5d17314d7` 明确终态并分别释放精确guard；Leader末尾释放本chat guard并读回。最近账本PR173于`2026-12-10T02:44:21Z`合入，未满24h，本轮仅追加滚动分支，无日更PR；LESSONS最高Seen=2，无须晋升AGENTS。
- **证据索引**：Orca父事项582；A贡献事项583。原始探针/JSON/完整性和去重记录位于本轮chat scratch的`open122-a-probe.mjs`、`open122-a-evidence/`、`open122-b-repro.mjs`、`open122-b-result.json`与`open122-b-source-verify.json`；GitHub单内保留不依赖本机路径的复现步骤、永久源码链接和验收标准。

<!-- loop-v4-open:open-20261210T153005Z fingerprint:rag-annotation-mutations-not-synchronized -->
<!-- loop-v4-open:open-20261210T153005Z fingerprint:citation-graph-unmatched-title-fallback-publishes-unrelated-root -->

## 2026-12-11 Open123 · open-20261210T163005Z

- **固定基线**：`dev@4922f6a6ddfd2020912422a75e6c887cc1bfe8d6`，tree `4d73e0e19edac6c2e471d2fe367fdf8fc158216e`。两专属角色均显式新开 codex / xingchiapi/gpt-6.1-sol / xhigh chat，无嵌套 Agent；本轮并发观测最高 4/6。
- **本轮唯一新单**：[#224](https://github.com/qianxi-00/dsh-paper-workbench/issues/224)，OPEN + `bug`；Leader 已回读确认正文与原稿一致。指纹 `citations-export-output-not-bound-to-format-and-scope`，P2，尚未修复。
- **Open B · NEW_FINDING / done**：引用导出切换 RIS 后仍可下载旧 BibTeX；新 RIS 回包先成功、旧 BibTeX 后返回时，旧文本覆盖新选择；全库两篇结果也会被旧单篇结果覆盖，下载 `library.bib` 仅含 A。根因 `assets/app/app.js:10498,10504,10506,10509,10511` 未绑定请求及结果身份，`:10700,10704-10708` 按旧文本启用交付、按当前选择决定文件名/MIME。
- **B 证据**：完整原 app DOM/VM + 真实 createApi/citations.export/store，两篇隔离合成书目；`node b/probe.mjs` 42 PASS / 7 FAIL / 0 fixtureErrors、exit1，失败均为需求断言。五格式串行文本与下载、单篇/全库顺序切换及文库保留正常。Open-B 与 Leader 分别核对导出源码 68/68 Git blob 一致。
- **B 验收**：生成期间不得交付与当前格式/范围不符的旧内容；新旧成功、旧失败及 finally 只影响所属请求；覆盖单篇/全库、五格式、关闭重开与选择 ABA；保留正常对照。真实浏览器/DSH 的慢回包及实际下载需补验，关闭重开尚未动态验证。
- **Open A · retry1 NO_NEW_FINDING / done**：限定书目只读检索；真实 API/store/paper_library 与完整 app 原 DOM/VM，题名、字面标点、Unicode/CJK、标签、主/次专题、年份、arXiv、同名独立条目、无命中和清空恢复均一致。暖25/25、独立冷8/8，0 FAIL/0 SKIP，两进程及 wrapper exit0；合成文件字节不变、真实网络0，源码248/248原blob前后相符。
- **A 首次中断与重试边界**：首轮 chat `8d1761e7-3b02-4261-9aaf-f6613621d18a` 以 `Codex stopped this response after a safety check. Review your request and send again.` 结束；回收站并发线索未完成、未计为发现。新 chat `682e0a1d-96f3-4996-a80e-437a5ac6ebd2` 改做独立只读检索，未续原探针。首次重试夹具 URL ENOENT 已修正并保留日志，非产品失败；不改变安全门禁。
- **终态全量去重**：刷新99张业务Issue、124张全状态PR、105条评论，含49张CLOSED+fixed-in-dev、0 needs-human；读取 dev 与 agent/loop-memory 两支 ledger/LESSONS。指纹首次v4登记 `duplicate:false`；建单后再次登记返回本轮同指纹，未新建第二张Issue。#213/PR219为功能实现，#222为导入字段丢失，#160/B为降级交付反馈，#121/B为文内搜索结果身份；#78七项、关闭#87及开放#221均不同入口或根因。
- **边界**：无真实DSH/浏览器/用户库/PDF/Vault、真实网络响应、系统剪贴板、第三方文献管理器导入、外置DB、其他OS/Node与完整npm/CI验收；Leader仅核证据/源码身份、去重建单与写账本，未代跑业务测试或改业务代码。
- **调度与日更**：父事项586；A贡献587、B贡献588均Done且分别释放自身guard。B chat `4aa47c78-9ce4-4a52-96a5-56652569a0f4`；Leader末尾精确释放本chat guard并回读，不触碰Close/Release守卫。最近账本PR173于 `2026-12-10T02:44:21Z` 合入，距本轮未满24h，仅更新滚动分支，无日更PR；两支LESSONS严格Seen字段最高2，无晋升AGENTS条目。
- **证据索引**：本轮 `a-retry1/REPORT.txt`、`b/REPORT.txt`、`leader-b-source-check.json`、`created-issue.json`，精简原始探针/结果随对应贡献事项与本轮临时目录保留；GitHub #224 含不依赖本机路径的复现步骤、实际下载证据、永久源码链接和验收清单。

<!-- loop-v4-open:open-20261210T163005Z fingerprint:citations-export-output-not-bound-to-format-and-scope -->

## 2026-12-11 Open124 · open-20261210T1730Z

- **固定基线与结论**：`dev@4922f6a6ddfd2020912422a75e6c887cc1bfe8d6`，tree `4d73e0e19edac6c2e471d2fe367fdf8fc158216e`。A retry1、B 均为 `NO_NEW_FINDING`、fingerprint=null；本轮新增 Issue **0**，不将既有修复回归计为新问题。最终刷新时 `origin/dev` 已前移至 `381c5179019c34a0590f7124e5627f46d8ac27ad`，本轮验证基线未变。
- **Open A · retry1 / done**：专属新 chat `be479e4f-2e4e-4b8d-9533-02675af6532b`；`node scripts/test-doc-recovery.mjs` **29 PASS / 0 FAIL**，exit0、runnerError=null、networkAttempts=0，44/44 固定源码 blob 前后相符。覆盖同路径 PDF 替换、短暂抽取失败保留旧身份与 stale、普通读取及独立进程恢复、既有离线文本降级；#98 已关闭且有 fixed-in-dev，PR108 已合并，不重复建单。调用链 `lib/index.js:1898` → `lib/doc.js:1167,1226,1322,1357` → `lib/pdf.js:485,530` → `lib/store.js:744,813,849`；API 入口仅静态核对。两条 PyMuPDF FutureWarning 不计产品失败。
- **A 首轮历史与安全边界**：chat `76ee2bc8-1b24-4055-ad1b-a5bfefd2a171` 以 `Codex stopped this response after a safety check. Review your request and send again.` 结束，贡献事项594记录 `INCOMPLETE` 后 Done；未完成的 OCR 清除时序线索未采纳。一次新会话重试限定既有普通文档恢复测试，未续被中断动作、未删除生成目录、未改变门禁；重试贡献事项595 Done。
- **Open B · done**：专属新 chat `0d31a005-7d1f-4537-a6cb-89ba4aaa2fef`，完整未改 app + 原 DOM/VM 平台夹具，四篇合成 library.list 记录；`node probe.mjs` **30 PASS / 0 FAIL / 1 SKIP / 0 fixtureErrors**，exit0。跨组勾选、筛选隐藏、无命中、收起展开及取消选择后，数量/勾选/对比提交论文集合一致；未连接原生会话或少于两篇时不提交。5/5 导出 blob 前后相符，业务网络0，贡献事项593 Done。
- **B 范围与对照**：`assets/app/app.js:203,2520,2646,2752,2764,2773,8029,8496`；唯一 SKIP 为本地文库无分页控件，`docs/guide.md:13` 的分页说明属于在线检索。未将 #144 已选论文移出、#179 旧回包、#137 订阅筛选等既有根因重报；准备期技能参考命令 `Unknown reference "commands" for orchestration.` 不属于产品失败。
- **最终去重事实**：Leader 读取 **100** 张全状态业务 Issue、**124** 张全状态 PR、**105** 条评论，含 **50** 张 CLOSED + fixed-in-dev、**0** needs-human、**0** 开放 PR；已读 dev 和 agent/loop-memory 两支 ledger/LESSONS，覆盖 #78 七项、#87、#98、已关闭 #218 及 #222/#223/#224。无新候选，不调用空指纹 dedupe、不创建 Issue 或重复补证据。
- **调度与运行参数**：两角色均显式 `codex / xingchiapi/gpt-6.1-sol / xhigh` 新 chat，实际参数已从各自 turn_context 核对；无嵌套 subagent 或裸 worker。Leader 实际 session guard 核验为4/6，预留槽位均按精确 ID 释放；A/B 最终分别确认自身 guard 已释放。父事项591在远端账本验证及本 chat guard 释放后收口，不触碰 Close/Release 的锁或守卫。
- **日更与教训**：最近账本汇总 PR173 于 `2026-12-10T02:44:21Z` 合入；最终快照距其约15.05小时，未满24小时，仅追加固定滚动分支，不提日更 PR。双支 LESSONS 的严格 Seen 字段最高2，无晋升 AGENTS 条目。
- **证据与验证边界**：精简原件在 `~/loop/dsh-paper-workbench/open-20261210T1730Z/` 的 `open-a-retry1-be479e4f/`、`open124-b/` 和 `final-facts.json`，报告/探针附在贡献事项。两路使用 Windows / Node v24.20.0、离线合成数据；未验真实 DSH/浏览器/用户库、云 OCR/模型、外部数据库、其他平台、断电/并发清除及完整 npm test/CI。B 未导入后端持久化模块；本轮结论仅限上述链路。Leader 仅核证据、去重和写账本，未代跑业务测试或改业务代码。

<!-- loop-v4-open:open-20261210T1730Z outcome:NO_NEW_FINDING -->


## Open125 — open-20261210T183006Z（2026-12-11 02:30 +08:00）

| 指纹 (`fingerprint`) | 状态 | 关联 | 摘要与边界 | 更新日期 |
| --- | --- | --- | --- | --- |
| `reader-formula-debounce-survives-paper-switch` | OPEN / P2 | [#225](https://github.com/qianxi-00/dsh-paper-workbench/issues/225) | A输入后180ms内切B，旧timer将A查询作为B的新请求，重填输入并隐藏B公式；原完整app/事件、真实API/合成存储及真实timer三次复现；真实宿主与侧栏入口未验 | 2026-12-11 |

- **固定基线与调度**：dev `381c5179019c34a0590f7124e5627f46d8ac27ad` / tree `bbcabdface9f775c43fa19c95278271de6e4b408`；初始滚动记忆 `900e390ee7da6ed46c158e29039a4f0eeeadd33b`。Leader `52ad5bd6-6d7f-4fc1-9f72-f26ca3c01e1e`，父事项600；A `fd4842b7-5b6a-4abe-8068-4e38c82877b4`，B `dc356d98-7506-44c2-abd7-84abdd2e701a`。均为专属Bot新chat、显式codex / xingchiapi/gpt-6.1-sol / xhigh，正式turn_context分别18:34:11.015Z、18:34:12.904Z；无subagent或裸worker，守卫未突破6。
- **A · NO_NEW_FINDING**：公开prompts.get/set/reset/preview/export/import → 原createApi / 真实store及临时config.json，暖46 PASS / 冷7 PASS / 0 FAIL，两个业务进程和wrapper均exit0、runnerError=null、网络尝试0。覆盖全量保存、只预览不写、replace往返、merge兄弟字段/术语、分层重置、两个API实例与settings并发修改、一次提交EACCES拒绝后磁盘/缓存保留、后续无关保存不夹带失败草稿、普通重试及独立冷读；43个导出Git blob前后无差异。贡献602 Done，fingerprint=null。
- **B · NEW_FINDING / P2**：`reader-formula-debounce-survives-paper-switch` → 唯一新单#225，贡献601 Done。原完整app输入事件捕获查询后180ms到期，在切篇后调用loadFormulas；该函数到执行时才捕获当前paperId/openSeq，旧输入因此成为合法新请求并通过回包保护。定位app.js:10361/10364-10365、2055/2106、10310/10320。最小方向为切篇废弃待发查询并校验调度时身份，保留requestSeq保护；与#121/B同篇已发请求乱序、#115附件提交及#214/PR219功能规格不同。
- **B证据与边界**：`node ~/loop/dsh-paper-workbench/open125/b/probe.mjs` 为20 PASS / 14 FAIL / 0 fixtureErrors、exit1；14 FAIL仅同一根因（A→B五项、ABA三项、真实timer三轮各两项）。三次实际切篇至B面板就绪10.58/19.93/11.68ms；B由空查询/1卡变成x_A/0卡。原API/磁盘正常对照、同篇检索、完成后切篇、B新输入及清空恢复通过；verify.mjs exit0、69个导出Git blob一致，Leader另独立计算69个Git对象哈希全匹配。未验真实浏览器/DSH、compact侧栏入口、真实论文提取质量、模型/付费服务或完整npm/CI，不宣称持久内容变化。
- **最终去重与建单**：2026-12-10T18:45:50.436Z完整刷新100张业务Issue、124张全状态PR、105评论及dev/agent-loop-memory四份记忆；51 CLOSED+fixed-in-dev、0 needs-human，含#78七项和已关闭#87，无开放PR。候选根因与指纹无匹配，v4 dedupe duplicate:false。Leader单次创建#225并读回核验正文、OPEN及bug标签；Issue内含完整probe.mjs及固定Git archive复现准备步骤，无个人绝对路径依赖。未修业务代码。
- **滚动同步与日更门槛**：本轮仅追加agent/loop-memory的本文件，保留旧账本字节前缀和其余tree条目；远端精确提交/blob/字节核验结果记父事项。最近日更PR#173于2026-12-10T02:44:21Z合入，未达24h，不创建日更PR；两份LESSONS最高Seen2，无须晋升，不修改LESSONS。
- **精简原件与收口**：A证据在`~/loop/dsh-paper-workbench/open125/open-a/`，B在同轮`b/`；报告均≤40行，无封卷。两路已各自释放精确guard；Leader最终释放本轮所有剩余及预留槽位，回读无本轮残留后关闭父事项600。远端账本提交与守卫结果以父事项最终记录为准。


## Open126 — open-20261210T193007Z（2026-12-11 03:30 +08:00）

| 指纹 (`fingerprint`) | 状态 | 关联 | 摘要与边界 | 更新日期 |
| --- | --- | --- | --- | --- |
| `clip-markdown-export-keeps-host-only-image-url` | OPEN / P2 | [#227](https://github.com/qianxi-00/dsh-paper-workbench/issues/227) | 截图笔记导出仅交付 Markdown，附图保留插件服务地址，独立目录无法解析而仍报归档成功；原 app 按钮、真实 API/PyMuPDF/HTTP 及合成库复现，真实浏览器/Obsidian 未验 | 2026-12-11 |

- **固定基线与调度**：dev `381c5179019c34a0590f7124e5627f46d8ac27ad` / tree `bbcabdface9f775c43fa19c95278271de6e4b408`；初始滚动记忆 `a679a5fc1574c7f1582d6371d2f4c736a98abbff`。父事项607，Leader chat `3bbfabae-8002-4bc9-a3d8-b192529d63da`；A chat `ea1b3bb1-469e-4dca-ab38-c9ee21f74b17`，B chat `6912b955-e370-49bb-9feb-67f984f79d7c`。两个专属 Bot 均显式新 chat，实际 turn_context 为 codex / xingchiapi/gpt-6.1-sol / xhigh，无裸 worker/subagent；本轮 Leader 派发时守卫峰值4/6。
- **A · NO_NEW_FINDING**：真实 library.list/update → store 的文库索引恢复；首次空库、完整索引、列表/详情/专题统计、索引缺失与写入前缀恢复、DOI 去重、标题/专题/标签更新、不同论文并发修改及独立冷进程保持一致。`node open-a/probe.mjs` 为 **69 PASS / 0 FAIL / 0 fixtureErrors / 0 SKIP**：暖21项、六次冷读42项、退出码检查6项，全部进程exit0，真实网络0，40个导出源码文件运行前后与固定 blob 相符。未将 #103 元信息提交、#171 回收站提交或 #223 批注索引重报，贡献609 Done。
- **B · NEW_FINDING / P2**：`clip-markdown-export-keeps-host-only-image-url` → 本轮唯一新单 #227。clips.save 生成 `/paper-workbench/api/clip?...` 并存入笔记，paper.exportMarkdown 原样拼接，原笔记按钮下载单一文本 Blob，没有携带图片/改写引用。独立目录解析为不存在的 file URL，仍提示“已导出研读归档”。定位 `lib/clips.js:4,81-82,151`、`lib/index.js:2858,2901`、`assets/app/app.js:5066,5148`。区别 #78/G 全库备份范围、#114/B 读取失败、#160/B 下载降级、#197 引用渲染及 #214/PR219 功能交付。
- **B 证据与对照**：`node open-b/probe.mjs <仓库路径>` 为 **12 PASS / 3 FAIL / 0 fixtureErrors**，exit1；三红仅为同一附图资源/路径/反馈根因。完整未改 app 与原 DOM/VM、真实 createApi/store/PyMuPDF 合成 PDF；图片 HTTP 正常对照返回200 image/png并与原PNG相符，纯文本完整，源图前后保留。准备期路由夹具漏prefix/appDir已纠正，不计产品失败。43个源码blob运行前后相符，Leader另独立核对43/43、零差异，贡献608 Done。
- **最终去重与建单**：Leader于 `2026-12-10T19:41:32.984Z` 刷新101张全状态业务Issue、125张全状态PR、106条完整分页评论，含52张CLOSED+fixed-in-dev、0 needs-human；1个开放PR #226 属发布main同步，不与本候选重叠。读取dev与agent/loop-memory四份记忆，核对#78七项、已关闭#87、#218及#222–#225；v4 dedupe duplicate:false。仅创建 #227，按返回URL精确点读确认OPEN/bug，11953字符正文换行归一化相符；正文内含可直接保存的完整复现探针与验收清单，不依赖个人目录。
- **账本与日更**：本轮只追加固定滚动分支agent/loop-memory的本文件，保留旧字节前缀及其他tree条目；远端提交/blob/字节身份以父事项最终核验记录为准。最近日更PR #173 于 `2026-12-10T02:44:21Z` 合入，本轮约17小时，未满24小时，不创建日更PR；两分支LESSONS严格Seen最高2，无晋升项。
- **精简证据与边界**：原件在 `~/loop/dsh-paper-workbench/open-20261210T193007Z/` 的open-a、open-b及leader-source-check.json，报告/探针附各贡献事项，未封卷。限Windows/Node24、离线合成库及本地HTTP；未验真实DSH/浏览器下载/图片绘制、Obsidian/Vault、真实用户库/PDF、外部DB、其他OS、真实系统故障/多进程写或完整npm/CI；不推断源图丢失。Leader仅核证据、去重建单与记忆同步，未写业务代码或代跑测试。
- **收口**：A/B分别精确释放各自guard并Done；Leader最终释放本轮自身guard、回读本轮无残留后关闭父事项607，不触碰其他Close/Release会话槽位。

<!-- loop-v4-open:open-20261210T193007Z fingerprint:clip-markdown-export-keeps-host-only-image-url -->

<!-- loop-open:open-20261210T203115Z -->

## Open127 — open-20261210T203115Z（2026-12-11 04:30 +08:00）

| 指纹 (`fingerprint`) | 状态 | 关联 | 摘要与边界 | 更新日期 |
| --- | --- | --- | --- | --- |
| `citation-graph-local-title-fallback-conflicts-with-explicit-doi` | OPEN / P2 | [#229](https://github.com/qianxi-00/dsh-paper-workbench/issues/229) | 中心精确DOI正确，但参考节点将DOI冲突的同题名本地记录标为已入库，原节点点击打开错误论文；暖缓存与独立冷读复现，真实DSH/实时书目服务未验 | 2026-12-11 |

- **固定基线与调度**：dev `381c5179019c34a0590f7124e5627f46d8ac27ad` / tree `bbcabdface9f775c43fa19c95278271de6e4b408`；初始滚动分支 `36a28428ba82d79c90702fc1ad329dd07a7fa2eb`。Leader chat `106199f8-8bb8-42db-b42f-2a5ddfb41415`、父事项614；A chat `f985650e-175b-43f1-9654-4021787bd02f`、贡献616；B chat `1a3e495d-9ef9-4346-809a-d8cf15aafd15`、贡献615。两专属Bot显式新chat，原生rollout实际turn_context均为codex/xingchiapi/gpt-6.1-sol/xhigh，无裸worker及嵌套代理；正式guard观测峰值4/6，预检预留亦经guard。
- **A · NEW_FINDING / P2**：图谱`matchPaper`在DOI未命中后按题名返回本地id，未排除明确DOI冲突。精确中心W720引用W721（Editorial、2025、DOI remote），仅本地同名2020年/DOI local时，节点被写入`inLibrary=true,paperId=local-same-title`，原app点击实际打开错误论文。加入精确DOI记录后优先正确关联，移出后重现，恢复后纠正；不同题名、远端不自动入库、中心元数据保留等对照通过。定位`lib/graph.js:234,252`、`lib/index.js:2815`、`assets/app/app.js:11461`。
- **A 验证**：`node open-a/control.mjs test open-a/probe.mjs`：暖17 PASS/5 FAIL、冷4 PASS/1 FAIL、0 fixtureErrors；两个业务进程及wrapper exit1，六红同根因。原`test-rag-and-graph.mjs`10 PASS/0 FAIL/0 SKIP、exit0，分列不累计覆盖。初次UI观测过早，仅修正仓外等待并换新临时库，初次统计不计最终结论。43/43导出源码运行前后与固定blob一致，Leader另独立重算43/43、差异0。
- **B · NO_NEW_FINDING**：原引用入口/预览/确认按钮→真实API/citations.importBib/store及独立冷读，核对缺PDF默认跳过/显式元数据确认、预览零写、跨格式DOI防重、同题名不同DOI、Unicode分类标签及作者、重复导入字节不变、五格式引用。`node b/run.mjs --final`暖41 PASS/0 FAIL、冷9 PASS/0 FAIL，合计50 PASS/0 FAIL/0 SKIP/0最终fixtureErrors，业务与wrapper exit0；原`test-citations.mjs`8 PASS/0 FAIL/0 SKIP另列。一次cwd及ESM路径准备错误已纠正；首跑作者规范化预期错误40P/1F保留原日志，纠正仓外断言后41P/0F。69/69源码运行前后相符，Leader另重算69/69、差异0；不登记空fingerprint。
- **去重与建单**：建单前刷新102张业务Issue、126张全状态PR、109条完整分页评论，含52张CLOSED+fixed-in-dev、0 needs-human；读取dev/agent-loop-memory四份记忆，覆盖#78七项、关闭#87、#223及其余既有指纹。#223/B是resolveRootWork的错误中心回退，本项中心精确且问题在参考节点的本地归属；#208订阅题名索引、#179同名Obsidian卡片、#172浏览历史归并均不同根因。开放PR228修#49，与本候选无关。v4 dedupe为duplicate:false后仅创建本轮唯一Issue #229，按创建返回URL精确回读确认OPEN/bug，正文15029字符含完整原探针、包装器、验收标准，换行归一化相符。
- **账本与日更**：最终净差异仅向固定agent/loop-memory的本文件追加本段，保留旧文件完整字节前缀及其他tree条目，远端提交/blob/字节身份见父事项最终核验。Leader首轮读取大文件时按Buffer分块转字符串导致UTF-8边界偏差，推后核验拒绝；改为连续UTF-8解码，并以普通补正提交恢复原父版完整字节与新增段，不改写远端历史。最近日更PR173于2026-12-10T02:44:21Z合入，本轮约18小时，未满24h，不创建日更PR；两支LESSONS严格Seen最高2，无晋升项。
- **收口**：A/B贡献616/615均Done且各自释放精确guard；Leader只在调度与核证时持自身guard，等待回邮时释放。完整交付后再次精确释放本轮全部session并回读无残留，再将父事项614标Done，不触碰其他Close/Release守卫。Orca仅按dispatch判断父事项活跃的提醒已核对：A当时原生chat确为working，故未重复派工或误置needs-you。
- **证据与未验边界**：根`C:/Users/15146/loop/dsh-paper-workbench/open-20261210T203115Z/`；open-a与b保留必要probe/原日志/≤40行报告，Leader保留launch-proof.json、leader-source-check.json、全分页快照及交付回执。白名单子进程、随机临时库、四项隔离变量；限Windows/Node24.20.0、合成书目、真实本地API/store/缓存与完整应用DOM/VM。未验真实DSH/浏览器/HTTP认证、实时OpenAlex、真实用户库/PDF/Zotero、OCR/模型、外部DB、其他OS/Node、跨进程写竞争/崩溃/磁盘故障及完整npm/CI；不外推数据覆盖或丢失，本轮不表示新单已修复。

<!-- loop-v4-open:open-20261210T213009Z fingerprint:zhpdf-status-stale-response-resurrects-cleared-download -->

## Open128 — open-20261210T213009Z（2026-12-11 05:30 +08:00）

| 指纹 (`fingerprint`) | 状态 | 关联 | 摘要与边界 | 更新日期 |
| --- | --- | --- | --- | --- |
| `zhpdf-status-stale-response-resurrects-cleared-download` | OPEN / P2 | [#231](https://github.com/qianxi-00/dsh-paper-workbench/issues/231) | 双语PDF缓存清除成功后，同论文同模式迟到的状态回包恢复“已生成”及HTTP404下载入口；前端状态未绑定清除/请求代次，后端缓存未复活。zh-only/side-by-side已动态复现，interleaved及真实宿主列验收。 | 2026-12-11 |

- **固定基线**：`dev@9b5780d5a3667c957853fe4485359dab5c73ac10`，tree `a1594b57ce9bbfce78151a7fbbf2cc95a3b833d8`；原生CI `48644803854` completed/success。本轮只创建一张P2单，未修业务代码。
- **专属执行与追踪**：Leader chat `e804645c-53b9-42e2-968d-2188ea6f5954` / 父事项620；A chat `2f7771da-3ea6-404c-92d0-613bf5bac0b8` / 贡献622 Done；B chat `e87a6f41-0145-415c-b743-18810df7e2c0` / 贡献621 Done。两Bot home均显式新开chat，launch及初始化/正式回合turn_context均核验`codex / xingchiapi/gpt-6.1-sol / xhigh`，证据`launch-proof.json`，无嵌套代理或裸worker。实测guard峰值4/6，含并行close-release；等待期间Leader释放，收齐后重入，最终只释放本轮三个精确身份。
- **A · NO_NEW_FINDING / fingerprint=null**：原完整app框选/保存按钮→真实`clips.save`→PyMuPDF cropRegion→PNG原子写入→真实studyNoteUpsert/store/db，覆盖顺序/连续截图、同篇两阅读器并发、一次PNG rename ENOSPC与一次笔记提交EIO、明确失败/选区保留/重试、跨篇隔离与独立PID冷读。SQLite暖40/冷15、JSON暖40/冷15，合计110 PASS/0 FAIL/0最终fixtureErrors/0 SKIP，四业务进程及runner exit0；43/43导出Git blob前后相符，业务网络尝试0。笔记提交失败可留下已落盘且可列出的PNG，明确失败、原笔记不变、重试可用，不宣称跨文件原子事务。两类早期夹具偏差已修正并保留原日志，不计产品失败。不覆盖#227截图导出、#218高亮反馈、#115 Agent附件代次、#223检索同步；不登记空指纹。
- **B · NEW_FINDING**：原完整app“双语版PDF”→刷新状态→真实`zhpdf.status`已读取exists=true但暂缓交付→可见“清除缓存”→真实clear及新状态exists=false→交付旧状态。zh-only与side-by-side均恢复已生成/下载，原HTTP handler返回404；正常缓存下载200、串行清除、手动刷新恢复、模式隔离及原PDF字节保留通过。最终两次独立进程各21 PASS/6 FAIL/0 fixtureErrors/exit1，6红断言为同一根因，不合计覆盖。42/42导出Git blob前后吻合。早期固定settle等待不足夹具错误、中间19P/4F结果保留，不混入最终计数。
- **根因与验收**：`assets/app/app.js:10910–10933`只检查openSeq/论文/模式，`:11127`清除成功仅刷新而不废弃旧状态，`:11065,11103–11104`按旧exists显示结果。验收使清除前旧成功/错误/finally失效，并检查同模式逆序刷新、关闭重开、模式ABA、失败重试、三模式下载及其他模式/原文保留；真实宿主慢回包需补验。
- **全量防重**：Leader最终全分页刷新103业务Issue、127 PR、110评论，含53 CLOSED/fixed-in-dev、0 needs-human、#78七项与#87；两分支ledger/LESSONS均核验。指纹不在GitHub、四份记忆或本地openDedupe；建单后`v4.mjs dedupe --issue 231`返回duplicate=false。PR219为后端clear/idle修正，本项后端清除正常而前端在途状态可回写；不同于#224引用格式/范围、#160B降级交付、#126偏好来源与#98正文缓存身份。
- **账本日更**：只追加固定`agent/loop-memory`，保留原Git blob全部字节前缀；最近每日汇总PR173 mergedAt=`2026-12-10T02:44:21Z`，当前未满24h，不新开账本PR。无待合入的旧账本PR，后续轮次达门槛再汇总。
- **证据与边界**：根`C:/Users/15146/loop/dsh-paper-workbench/open-20261210T213009Z/`；A `open-a/probe.mjs run`及必要暖冷日志，B `b/probe.mjs`/`probe.log`，≤40行终报附贡献事项。使用白名单子进程、隔离随机数据、正常合成PDF，未读写用户文库或调用真实模型/外置DB。未测真实DSH/浏览器/PDF视觉、真实网络延迟、PDF生成排版、interleaved生成、其他OS、跨进程写竞争/断电/真实满盘及完整npm/CI；本轮不表示#231已修复。B收尾清理命令审查拒绝后已改为保留临时目录并单独成功完成事项和释放守卫，不构成交付阻塞。

| `rag-rebuild-source-read-failure-publishes-incomplete-index` | OPEN | [#233](https://github.com/qianxi-00/dsh-paper-workbench/issues/233) | 显式重建把已有正文读取失败当空内容发布完整成功，SQLite/JSON及新PID持续漏检；不是#223删除后缺同步 | 2026-12-11 |
| `academic-export-study-notes-unconditionally-labelled-r0` | OPEN | [#233](https://github.com/qianxi-00/dsh-paper-workbench/issues/233) | 原新建R2笔记在审稿/Rebuttal/PPT中无条件加R0；页码定位被当证据认证；双后端暖冷读复现 | 2026-12-11 |

<!-- loop-open:open-20261210T223009Z -->

## Open129 — open-20261210T223009Z（2026-12-11 06:30 +08:00）

- **固定基线与执行**：唯一SHA `f7d9c25a58dd5977f291fb3b8a4a5708b26a8b80`，tree `6294908285d9a2973852861360fb9e9ede776816`。Leader chat `35129631-5e74-44bf-88ad-816b9ef37fed`、事项626；A新chat `1aca5d66-3c88-4e08-b005-4eacc7d8406d`、贡献627；B新chat `0ce30a0e-949e-4123-90ba-fa14a5340dd1`、贡献628。均显式启动 `codex / xingchiapi/gpt-6.1-sol / xhigh`，预检与正式turn_context已核，无嵌套代理/裸worker；守卫观测峰值4/6。A/B已done并释放本chat守卫。
- **唯一建单**：两项独立P2合并为 [#233](https://github.com/qianxi-00/dsh-paper-workbench/issues/233)；指纹如上。仅登记问题，未改业务代码或修复。Leader逐一重算A 41/41、B 248/248 Git blob，均匹配固定SHA、差异0；未运行完整测试或重跑业务探针。
- **A证据**：正常两篇正文加一条笔记，重建2篇/3段；已有doc.json的fsp.stat一次EIO后，原library.reindex与按钮仍成功提示2篇/2段，正文查询total 1→0，错误解除及新PID仍漏检；无故障手动重建才恢复。SQLite FTS5/BM25与JSON BM25、暖/冷/恢复后冷读共58 PASS / 8 FAIL / 0 fixtureErrors / 0 SKIP；六业务PID退出1/1/0、1/1/0，wrapper exit1。8红为同一根因；源文件/笔记哈希不变，邻篇及笔记检索正常；首跑52P/8F不与最终计数累计。命令 `node a/probe.mjs run`。
- **A根因与验收**：`lib/store.js:813,823–827`普通readDoc吞非ENOENT读取错误，`lib/rag.js:282,297`非strict收集并吞错，`:774,787,802`覆盖完整索引，`:836`只在索引缺失时自动重建；UI `assets/app/app.js:11177–11184`发布完成。验收传播实际来源错误、保护旧完整索引或明确不完整，覆盖EIO/EACCES/解析失败、全库/单篇、首次/已有索引、双后端及失败重试/新PID，保持正常缺失与摘要回退、他篇和所有其他来源。
- **B证据**：原“＋ 新建笔记”存入page=1、正文明确[R2]的外推；原审稿/Rebuttal/PPT预览及下载均额外附[R0 p.1]，同条笔记等级冲突。SQLite/JSON暖各17P/3F、冷各5P/3F，共44 PASS / 12 FAIL / 0 fixtureErrors，四业务PID与wrapper exit1；12红为同根因。原正文摘录R0、笔记排除开关、保存/冷读及下载预览字节对照通过。命令 `node b/probe.mjs run <固定源码导出目录>`；相关原专项 `node scripts/test-rag-and-graph.mjs` 10 PASS / 0 FAIL / 0 SKIP、exit0，分列不累加。
- **B根因与验收**：`lib/explain.js:1811–1816`按page无条件生成R0，`:1870,1921,1969,2024`三模板共享；原笔记保存/导出入口 `app.js:5180–5198`、`lib/index.js:2676,2719`、`app.js:11598,11680,11691`。`lib/prompts.js:23–27`明确R0/R1/R2。应区分页码引用与证据认证，R1/R2/无分级笔记不可自动升级R0，真实正文引用保留R0；覆盖三模板、混合等级/无anchorQuote、下载预览、笔记开关与双后端冷读。首轮夹具sourcePath/srcPath偏差已修正，历史失败单列不算产品问题。
- **全量防重**：最终核对104业务Issue（43 OPEN/61 CLOSED，53 CLOSED fixed-in-dev、0 needs-human）、128PR、110条Issue/PR评论、#78七项/#87、两分支ledger/LESSONS和本地openDedupe。建单前两指纹均不存在，建单后各 `v4.mjs dedupe --issue 233` 返回duplicate=false。A不同于#223删除后未触发索引同步、#98正文身份、#114导出完整性及#45讲解材料；B的#216/PR219是功能交付，不同于#197链接渲染、#222/#224书目输入与引用旧结果及#227附图归档。
- **滚动账本**：仅追加固定 `agent/loop-memory` 本文件，保持原Git blob所有字节前缀。上次日更PR173 mergedAt=`2026-12-10T02:44:21Z`，本轮距其约20h，未满24h，不另开账本PR；无开放旧账本PR，未合入dev。两支LESSONS最高Seen均2，本轮无晋升条目。
- **证据与边界**：证据按轮次 `open-20261210T223009Z/` 最小保留：A probe.mjs/source-blobs.txt/final.log；B probe.mjs/probe.log/probe-initial.log/suite.log/REPORT.md/dedupe.json。白名单子进程、随机合成数据、真实本地SQLite/JSON、原完整app的DOM/VM平台夹具及真实API，A无公网调用，B networkAttempts/subprocessAttempts均0；未触真实用户库/模型/付费服务。未测真实DSH/浏览器视觉、真实系统I/O故障、外置数据库、其他OS、跨进程竞争/断电或完整npm/CI。

<!-- loop-open:open-20261210T2330Z -->

## Open130 — open-20261210T2330Z（2026-12-11 07:30 +08:00）

- **基线与专属执行**：固定 `dev@f7d9c25a58dd5977f291fb3b8a4a5708b26a8b80` / tree `6294908285d9a2973852861360fb9e9ede776816`。Leader chat `0db1afe7-4b46-4a86-a99e-a1a939a3994b` / 父事项632；A chat `05c45e42-c207-4fcb-97a5-45c9734ec476` / 贡献633；B chat `0b92ef7e-d811-4038-8b5a-3fc8f9e75403` / 贡献634。两专属 Bot 正式回合原生 `turn_context` 均核验 `codex / xingchiapi/gpt-6.1-sol / xhigh`；无子代理，Leader观测峰值5/6。
- **唯一建单**：A/B各复现一项独立 P2，合并至 [#235](https://github.com/qianxi-00/dsh-paper-workbench/issues/235)。固定SHA仓外归档，Leader独立核对248/248 Git blob、0差异。两贡献项均 Done，各Bot仅释放自身guard；未改产品源码。
- **A · `citations-metadata-title-dedup-outside-index-lock`**：原双页面书目导入同一无标识同题名/年份BibTeX时，两次`citations.importBib`并发均报新增，产生不同paperId并持久化两条；BibTeX/RIS交叉并发相同。根因：`lib/citations.js:2028,2113,2126`使用调用开始时旧快照查重后调用`addPaper`；`lib/store.js:619,622–628`锁内未复核导入语义的题名/年份。探针`a/probe.mjs prepare`及`run`；暖SQLite/JSON各15P/4F、冷各7P/2F，共44 PASS/12 FAIL/0 SKIP/0 fixtureErrors，四业务进程与wrapper exit1。失败均为该重复身份/统计/冷读根因；串行、批内、DOI、不同DOI同题名、预览零写与重试对照通过。
- **A验收**：并发BibTeX/BibTeX及BibTeX/RIS在共同临界区最终查重，只存一ID且1新增/1重复、暖冷读一致；保留不同DOI同题名、多年份、合法缺年、预览零写与普通`addPaper`原语义；覆盖Zotero共享路径及失败重试。未验证真实浏览器双页调度；曾有的“普通重试自动合并旧重复”夹具预期无效，已排除。
- **B · `citation-graph-query-failure-caches-incomplete-graph-without-disclosure`**：原图谱先得到root/reference/citing三节点，再分别令reference或citing OpenAlex mock请求503；任一失败后静默返回2节点/1边，错误为空且无不完整提示；关闭重开、新页面与独立冷进程仍命中持久缺边缓存，手动刷新才恢复。根因：`lib/graph.js:348–369,495–529,573–580`吞请求失败、继续构图并正常缓存；`assets/app/app.js:11321–11329,11527–11533`按完整图渲染且无不完整状态。缓存TTL 24h。
- **B验证与验收**：`b/probe.mjs run <固定源码导出目录>` warm18P/8F、cold6P/2F、恢复/空图14P/0F，共38 PASS/10 FAIL/0 SKIP/0 fixtureErrors；warm/cold exit1、recovery exit0。原`node scripts/test-rag-and-graph.mjs` 10P/0F/0SKIP、exit0但未覆盖该失败路径。验收使任一方向失败明确提示且不存完整缓存，网络恢复普通重开可取全图，并保留合法空图、节点上限与截断语义。
- **全量去重**：最终刷新105张业务Issue（44 OPEN、53 CLOSED+`fixed-in-dev`、0`needs-human`）、129 PR及110评论；唯一开放`→dev` PR #234。两个指纹在Issue/PR/评论、dev与`agent/loop-memory` ledger/LESSONS均无匹配；核对#78七项、closed #87。近似项#229/#223是身份匹配、#193是在线检索来源失败、#233是重建读取/导出等级、#126/#234是UI读取状态，均非本轮根因。
- **滚动账本及边界**：仅向固定`agent/loop-memory`追加本段；PR #173于`2026-12-10T02:44:21Z`合入，距本轮不足24h，不提日更PR；两支LESSONS最高Seen 2。证据根`C:/Users/15146/loop/dsh-paper-workbench/open-20261210T2330Z/`，A/B保留probe与raw日志、Leader核验`leader-evidence-check.json`及Issue正文。未测真实DSH/浏览器视觉与双页调度、实时OpenAlex、用户文库/PDF、跨进程或崩溃故障、外置DB、其他OS/Node及完整npm/CI；本轮不表示新Issue已修复。

## Open131 — open-20261211T0030Z（2026-12-11 08:30 +08:00）

- **固定基线与调度**：`dev@f7d9c25a58dd5977f291fb3b8a4a5708b26a8b80`，实际 tree `6294908285d9a2973852861360fb9e9ede776816`。首次委派误传第一父提交 `9b5780d5a3667c957853fe4485359dab5c73ac10` 作为 tree；两路均在业务复现前确认映射错误并返回 `INCOMPLETE`，未计产品发现。修正为真实 tree 后，A 新 chat `e03e66fe-5c31-4672-a4a6-47fce5d3c179`、B retry2 新 chat `1e24df9b-36fd-4630-8b41-b1d10bd19b0e` 完成只读核验；显式 `codex / xingchiapi/gpt-6.1-sol / xhigh`，无嵌套代理。Leader guard 起始4/6，B中断后重试前5/6，未突破6。
- **首次元数据错误与重试**：A/B 首次错误基线均只完成 commit/tree 对象核对，均为 `INCOMPLETE`，不登记 Issue。B 修正基线首个 chat 无报告，按临时失败改写为短功能核验说明后 retry2 完成；未弹 `needs_you`，未修改安全门禁或产品文件。
- **A · NEW_FINDING / P2**：`obsidian-upsert-read-error-duplicates-source-card` → [#238](https://github.com/qianxi-00/dsh-paper-workbench/issues/238) / A。既有 Obsidian 来源卡片读取定向 `EIO` 时，`lib/obsidian.js:listCards`（约288–294）吞错，`locateCard`（约311）在不完整列表中查找失败，`upsertCard`（约563–571）回退新路径并返回 `created=true`；恢复读取后同一 source 有2张卡，原卡字节保留。固定SHA仓外探针7 PASS/0 FAIL/0 fixtureErrors；原 `node scripts/test-obsidian.mjs` 25 PASS/0 FAIL 未覆盖该故障。入口为 `lib/index.js:'vault.upsert'`（约1835、1856）；未动态经真实RPC注入，未验真实Windows锁/权限/Obsidian/DSH。
- **B · NEW_FINDING / P3**：`npm-readme-links-unshipped-agent-docs` → [#238](https://github.com/qianxi-00/dsh-paper-workbench/issues/238) / B。`README.md:57` 链接 `agent-docs/operations/release-and-distribution.md`，但 `package.json:46–73` allowlist 不含 `agent-docs`；固定SHA执行 `npm pack --dry-run --json` 得99条且README存在，`agent-docs/*`及目标文件为0。未验真实npm发布、npm网站渲染或实际安装点击。
- **去重与建单**：建单前刷新全状态Issue，包含当前开放、近期`CLOSED+fixed-in-dev`、#78与#87；两指纹的 `v4.mjs dedupe --title ... --fingerprint ...` 均返回 `duplicate:false`。#22是首次空卡并发整卡覆盖；#179/A是首次创建并发覆盖、#179/B是旧列表回包分类回退；#54是安装参数解析，#199是扫描深度，均不同根因。本轮仅创建合并单[#238](https://github.com/qianxi-00/dsh-paper-workbench/issues/238)，回读确认OPEN+bug，正文含两项独立验收。
- **账本与边界**：本段写入固定`agent/loop-memory`工作树，保留历史前缀；最近账本汇总PR #173于`2026-12-10T02:44:21Z`合入，仍未满24h，不提日更PR；LESSONS最高Seen 2，无晋升。未验真实DSH/浏览器视觉、跨进程并发、外置DB、其他OS/Node、真实npm registry生命周期及完整CI；本轮未修业务代码。

<!-- loop-v4-open:open-20261211T0030Z fingerprint:obsidian-upsert-read-error-duplicates-source-card fingerprint:npm-readme-links-unshipped-agent-docs -->


<!-- loop-open:open-20261211T023036Z -->

## Open133 — open-20261211T023036Z（2026-12-11 10:30 +08:00）

- **固定基线**：`origin/dev@1c15d0a127fa257c526b9104b5b856fd49cafe53`，tree `c27076adb1764ffcc7654f8245358ba77d836c58`；Leader chat `7903e81a-90b9-49eb-8c55-977ceb92797c`，事项647。主仓库 fetch 成功，未把主工作树 HEAD 当作巡检证据。
- **调度结果 — DEFERRED**：三次正式在线 guard 均未通过：前两次为 `Orca session activity unknown; guard deferred`，第三次为 `Orca worker activity unknown; guard deferred`；在线 status 也曾返回 worker 活动未知。直接只读 worker-list 有30条且全为 exited，但这不能替代在线完整活动快照；未使用离线 guard 或放宽并发门禁。A/B 均未派发，无业务测试、无候选指纹、无新 Issue；未检查出的产品状态仍未知，不记为 NO_NEW_FINDING，不弹 needs_you。
- **去重资料核对**：GitHub 全状态 Issue 107张（46 OPEN、61 CLOSED；53带 fixed-in-dev、0 needs-human），已纳入 #78 七项及 CLOSED/fixed-in-dev 的 #87；开放 PR #234 指向 dev、#240 指向 test。读取 dev 与 agent/loop-memory 的 ledger/LESSONS，两支最高 Seen 均为2；本轮没有候选可执行指纹去重。
- **账本日更与边界**：只向固定 agent/loop-memory 追加本段并保留历史字节；最近日更 PR #173 于 `2026-12-10T02:44:21Z` 合入，收口时已满24h且有新增账本，提交一个仅含 open-ledger.md 的汇总 PR 到 dev，由后续 Close 按独立 QA、六矩阵 CI、merge-lock 门禁收口。Open132 仍归其原 Leader，本轮未释放其他轮次守卫、未改业务源码或运行完整测试。

<!-- loop-open:open-20261211T0130Z -->

## Open132 — open-20261211T0130Z（2026-12-11 09:30 +08:00，延后收口）

- **固定基线**：`dev@da956c16ec2351894194df1b134178e4f64dd696`，tree `e0ee5a6eb3ab50273bde3510f4109eb6db7cfc49`。Leader chat `b22ef805-9a9f-47a5-a9a8-b0f12a8c3808`，事项643；后续 dev 前移不改变该快照。本段晚于 Open133 追加，按轮次而非文件位置判断先后。
- **结论 — INCOMPLETE / DEFERRED**：首轮 A/B 因未提供专用源码工作区，在身份预检处返回 INCOMPLETE，未执行业务复现。retry1 分别使用独立 Orca 工作区 `open132-a-retry1`、`open132-b-retry1-da956c16`；模型虽为 `xingchiapi/gpt-6.1-sol`，实际 rollout `turn_context.effort` 均为 `max`，不符合要求 `xhigh`。保留证据但不宣称完成合规双路巡检；未建产品 Issue，不记为 NO_NEW_FINDING。
- **A · INCOMPLETE**：retry1 chat `5e591791-fc32-4380-9bab-e9285c0b45d1`，核对固定 commit/tree、工作区和契约/去重资料，未完成业务复现。Zotero WAL 读取错误线索仅为静态候选，没有已验证产品结论；Leader已要求结束探索并交付边界，禁止记成无新增。
- **B · 待合规复核候选 / P2**：retry1 chat `2c4f5e44-73db-4781-8cc7-0f1d6d621163`，fingerprint `zotero-first-missing-attachment-shadows-valid-pdf`。同一 Zotero 条目首个 PDF 附件缺失、后续附件存在时，预览/正式导入仍跳过；勾选仅题录后持久化空 srcPath，新 PID 仍不能打开后续有效 PDF。`lib/citations.js:1691,1703,1920–1924,2084,2099,2122` 的先返回非空路径、后校验流程阻止继续尝试附件。
- **B 证据与复核入口**：`node C:/Users/15146/.orca/bots/open-b/scratch/open132-r1/probe.mjs C:/Users/15146/orca/workspaces/dsh-paper-workbench/open132-b-retry1-da956c16`；暖43 PASS/10 FAIL、独立冷读4 PASS/2 FAIL，共47 PASS/12 FAIL/0 SKIP/0 fixtureErrors，两进程exit1，同一附件选择根因的需求断言失败。完整原app的DOM/VM按钮→真实createApi/importZotero/store与合成SQLite/PDF；原citations专项8 PASS。Leader回读`probe-final.log`；B报告源码248/248 blob前后一致、工作区干净、源库/附件字节不变、外网0。
- **B 验收及边界**：按实际可用性继续遍历附件并保留路径/PDF校验；覆盖storage/绝对路径/file URL、预览零写、正式导入、持久srcPath、resolvePdf、冷读，以及单附件/有效在前/全部缺失/删除附件/去重对照。仅实测合成库、Windows/Node24、DOM/VM；真实Zotero/DSH/用户库、WAL竞争、权限、其他平台、外置DB及完整CI未验；file URL和不可读首附件待动态验证。候选应先由显式xhigh的open-b新chat复核，不应因本地REPORTED记录而永久跳过。
- **去重状态**：Leader刷新107个全状态Issue（46 OPEN、61 CLOSED、53 CLOSED+fixed-in-dev、0 needs-human），纳入#78七项及CLOSED/fixed-in-dev的#87；开放PR含#234、#241、账本#242。B指纹首次`v4 dedupe`为duplicate=false，条目issue=null；当前只作待复核候选，尚未成为正式Issue。#213功能交付、#222字段保真、#224导出旧回包、#235并发身份查重均非该附件选择根因。
- **guard 与重试边界**：Leader最初误写session中的字符，已释放错误`b22ef805-9a4f-47a5-a9a8-b0f12a8c3808`，按真实ID重登，成功核验4/6。A/B工作区首终端核实仅闲置PowerShell提示符后正常关闭，未删除工作区。发现effort不符后，在线guard连续三次返回`Orca worker activity unknown; guard deferred`，未启动补核会话、未使用离线guard或放宽门禁；仅保留证据并顺延，未弹needs_you。正式补核前必须重新核验完整活动与≤6并发，显式启动codex/model/xhigh并核对实际turn_context。
- **账本日更**：同步并保留Open133追加的远端`09ff96e3ceb3b5292a2d05ed7fb57cf3861e5870`后，仅追加本段；复用已开放日更PR #242，不另提重复PR，新的head须重新核验。业务源码、版本号和CHANGELOG未改，Leader未跑业务探针或完整测试。

<!-- loop-v4-open:open-20261211T0130Z candidate:zotero-first-missing-attachment-shadows-valid-pdf status:DEFERRED -->

<!-- loop-open:open-20261211T033014Z -->

## Open134 — open-20261211T033014Z（2026-12-11 11:30 +08:00）

- **固定基线**：`origin/dev@1c15d0a127fa257c526b9104b5b856fd49cafe53`，tree `c27076adb1764ffcc7654f8245358ba77d836c58`；Leader chat `8d56bf93-06be-4a4b-ac5a-7c78c45c247f`，事项650。主仓库 fetch 成功且工作树干净。
- **调度结果 — DEFERRED**：Leader guard 前两次返回 `Orca worker activity unknown; guard deferred`，第三次成功核验2/6；随后 open-a 派工预留 guard 三次分别返回 `Orca session activity unknown; guard deferred`、`Orca worker activity unknown; guard deferred`、`Orca worker activity unknown; guard deferred`。完整活动快照未能持续核验，A/B 均未启动，未创建实际 worker 或预留槽位；未使用 offline guard 或放宽门禁，未触发 needs_you。
- **诊断边界**：直接只读 worker-list 返回30条且均exited；一次同参数spawnSync诊断exit0、stdout10356字节、4257ms。这些局部成功不能代替派工时的完整在线守卫，也不足以判定故障根因。业务巡检与测试均未执行、无候选指纹、无新Issue，不记为NO_NEW_FINDING；Open132 Zotero附件候选继续保留DEFERRED待合规复核。
- **去重资料**：刷新107张全状态Issue（46 OPEN、61 CLOSED、53 CLOSED+fixed-in-dev、0 needs-human），核对#78七项、CLOSED/fixed-in-dev的#87及开放PR #234/#242；读取dev与agent/loop-memory的ledger/LESSONS，两支最高Seen均2，无晋升项。本轮无候选，不作产品去重完成或已修复声明。
- **滚动账本与日更**：仅追加本段并保留历史字节前缀；上次日更PR #173于`2026-12-10T02:44:21Z`合入，已超过24h，复用现有每日汇总PR #242，不重复建PR。追加前head `6ce0a9746bf54a984755404b5387cd535d31620d`的CI `48702880649`六矩阵全绿；追加后必须绑定新head重新验收，不沿用旧QA/CI。已通知正在续核的Leader chat `100fe19e-cf8f-4b0f-a604-25069e541bb7`刷新head；正式合入仍需独立close-qa、6/6 CI与merge-lock。
- **未测边界**：无业务复现、完整npm/CI、真实DSH/浏览器、Zotero/用户文库或其他外部能力验收；未改业务源码、版本号或CHANGELOG，未释放其他轮次守卫。

<!-- loop-open:open-20261211T043014Z -->

## Open135 — open-20261211T043014Z（2026-12-11 12:30 +08:00）

- **固定基线与合规**：`dev@1c15d0a127fa257c526b9104b5b856fd49cafe53`，tree `c27076adb1764ffcc7654f8245358ba77d836c58`；Leader chat `00e8fa47-cc22-43ff-9ef7-9861c41b1498`，事项652。专属A chat `344ad565-58a2-411a-a157-7b5486057ac3` / B chat `e04c36b5-e1de-46cd-916f-f8ae82cfef2e` 显式新开codex/model/xhigh，正式question回合原生turn_context再核均为`xingchiapi/gpt-6.1-sol/xhigh`；无嵌套subagent。Leader独立检查两路源码各248/248 blob与固定对象完全一致。
- **A · NEW_FINDING / P2**：fingerprint `store-addpaper-index-commit-failure-leaves-orphan-retry-duplicates`。普通BibTeX/RIS仅题录首次入库先写meta后写index，index单次ENOSPC或替换EACCES时API拒绝但遗留未索引meta；独立冷读不可见、重试生成同DOI第二ID，显式缺失索引恢复后两身份均出现。24业务进程专项140P/32F/0SKIP/0fixtureErrors，正常对照56P/0F、原citations8P/0F；没有已有题录/PDF/笔记删除证据，恢复是另行显式检查，不推断索引会自动丢失。
- **B · NEW_FINDING / P2**：fingerprint `zotero-first-missing-attachment-shadows-valid-pdf`，承接Open132的DEFERRED候选，在本轮固定源码合规独立重验。storage/绝对路径/file URL首附件缺失或非PDF时不选后续有效PDF，预览/正式导入跳过，确认仅题录后持久空srcPath且独立冷读不能打开。暖57P/18F、冷14P/2F、原citations8P/0F、真实PDF桥7P/0F，合计86P/20F/0SKIP/0fixtureErrors；正常在前/单有效/全缺失/删除标记/重复导入及11次预览零写均过。
- **去重与唯一建单**：刷新242条全状态Issue/PR（107业务Issue，46OPEN、61CLOSED、53CLOSED+fixed-in-dev、0needs-human）和111评论，核对两支ledger/LESSONS、#78七项/#87及#103/#160/#171/#213/#222/#224/#235/#238。A本地dedupe=false；B=true仅指Open132的issue=null/REPORTED待验记录，非正式单重复；两枚指纹GitHub精确搜索均空。本轮仅Leader创建合并Issue [#243](https://github.com/qianxi-00/dsh-paper-workbench/issues/243)，含独立复现/验收，回读OPEN+bug。两支LESSONS最高Seen=2，无晋升条目。
- **滚动账本与日更**：仅追加本段并保留完整历史字节前缀，追加前`agent/loop-memory@c524d711b42fd9c6531e97f296b50de15a016725`；最近日更PR#173于`2026-12-10T02:44:21Z`合入，已超24h，复用开放日更[#242](https://github.com/qianxi-00/dsh-paper-workbench/pull/242)，不重复建PR。新head须重跑六矩阵CI并独立close-qa，通过后Leader持merge-lock合dev；日更收口仍由事项648协调，先清旧业务PR#234，本轮不合入dev。
- **证据、守卫与未测**：证据根`C:/Users/15146/loop/dsh-paper-workbench/open-20261211T043014Z`；A `a/probe.mjs/raw.log/results.json`，B `b/run.mjs/probe.log/citations.log/pdf-validation.log/run-cdlOGR/result.json`。A贡献653、B654均Done且真实chat守卫均已释放；观测峰值6/6，Leader收口再释放自有槽，不动其他轮次。白名单子进程、随机合成库、业务网络尝试0；未验真实DSH/浏览器/Zotero/用户库、真实磁盘/权限/崩溃与跨进程写竞争、外置DB、其他OS/Node或完整npm/CI；未改业务源码、版本号、CHANGELOG。

<!-- loop-v4-open:open-20261211T043014Z fingerprint:store-addpaper-index-commit-failure-leaves-orphan-retry-duplicates fingerprint:zotero-first-missing-attachment-shadows-valid-pdf issue:243 -->

<!-- loop-open:open-20261211T053000Z -->

## Open136 · 2026-12-11 13:30 +08 · 两项独立 P2 / 一张合并单

- **固定基线**：`origin/dev@b9b29b072a250104f58c155bb77cd8165e89ba73`，tree `52c01b7a76d163131a3b52881dd6e9ba2ce40cf2`；Leader chat `a70e0c31-8fa4-43f8-9fc2-aa2c9b1a3a58`，父事项659。收口刷新后dev未漂移。
- **双路专属派工**：open-a新chat `f66aad25-d22f-4be0-b227-c39277cb678d`、open-b新chat `5ad26075-4189-4286-a2c3-7b5f69dc1dc9`；显式codex/xingchiapi/gpt-6.1-sol/xhigh启动，原生turn_context核验；无嵌套subagent/worker。在线guard观测最高5/6；预留槽均释放，仅按本轮实际chat收口。Leader独立核验两路源码各248/248 blob匹配固定SHA。
- **A · NEW_FINDING / P2**：fingerprint `zhpdf-clear-file-removal-failure-reports-success-retains-download`。三模式清除吞掉PDF/元数据删除错误仍返回`{ok:true,exists:false}`；真实Windows只读句柄触发EBUSY时PDF原字节保留、元数据已删，原status exists=true/stale=true，真实HTTP仍200，独立冷读仍存在。JSON/SQLite共238P/68F，22冷进程，0SKIP/0fixtureErrors；无故障对照84P/0F，原zhpdf专项34P/0F另计。单次EACCES/EPERM及all=true补充覆盖，解除错误可重试；未观察源PDF/笔记/邻篇丢失。区别#231的清除已完成后旧UI回包及HTTP404、#185的回收站DB清理。
- **B · NEW_FINDING / P2**：fingerprint `prompts-single-slot-reset-discards-unrelated-unsaved-draft`。三个局部恢复默认入口以服务端持久配置替换整份promptsDraft、清除dirty，丢弃其他组未保存文本；后续保存成功、导出、原快捷讲解请求与三独立冷进程均仍用旧值。完整原app+DOM/VM+真实隔离API/store/config.json：warm24P/21F、cold9P/3F，总33P/24F/0SKIP/0fixtureErrors；原prompts专项12P/0F另计。直接保存及重置失败保草稿对照通过；只证未保存草稿丢失，非已存兄弟配置删除。区别#8/#105/#131/#161/#182/#186。
- **全量去重与唯一建单**：Leader在`2026-12-11T05:45:26Z`刷新108业务Issue（46OPEN、62CLOSED、54CLOSED+fixed-in-dev、0needs-human）、136全状态PR及111评论；核对#78七项、closed/fixed-in-dev #87、近期#243/#238/#235/#233、开放PR#242/#244以及两支ledger/LESSONS。精确指纹GitHub/账本/本地状态均无命中；仅创建合并Issue [#245](https://github.com/qianxi-00/dsh-paper-workbench/issues/245)，读回OPEN+bug且含两独立验收。红断言表示发现检出，不表示修复通过。两支LESSONS最高Seen=2，无晋升项。
- **滚动账本与日更**：仅追加本段、保留完整历史字节前缀；追加前滚动head `bd997183b3b7f22448d07eec181730b7e6648c6d`。上次日更PR#173于`2026-12-10T02:44:21Z`合入，已超24h；复用既有日更[#242](https://github.com/qianxi-00/dsh-paper-workbench/pull/242)，不再提PR。每日汇总事项648原定14:00 loop-close新Leader续核；本次追加产生新head，旧head的CI/QA不作为新head合入依据，须独立close-qa+6/6 CI+merge-lock后合dev；本轮不合入dev。
- **证据与未测**：根`C:/Users/15146/loop/dsh-paper-workbench/open-20261211T053000Z`；A `open-a/probe-clear.mjs/run-isolated.mjs/evidence-summary.json`，B `open-b/probe.mjs/run.mjs/run.json`，Leader `final-dedupe.json/source-verification.json/created-issue.json`。贡献661/A、660/B均交付Done。未验真实DSH/浏览器、真实PDF排版、模型输出、用户库/付费服务、其他OS/Node、PG/MySQL、断电/强杀、多窗口及B重置在途编辑；业务网络0、未跑完整npm/CI、未改业务源码/版本/CHANGELOG。

<!-- loop-v4-open:open-20261211T053000Z fingerprint:zhpdf-clear-file-removal-failure-reports-success-retains-download fingerprint:prompts-single-slot-reset-discards-unrelated-unsaved-draft issue:245 -->

<!-- loop-open:open-20261211T0730Z -->

## Open138 — open-20261211T0730Z（2026-12-11 15:30 +08:00）

- **固定基线**：`origin/dev@31bc1a182ead078507929920b21a8e7d2871595d`，tree `d0f941c7c4120fc796d7dcd5bbd932080cdc2d81`。Leader chat `6798d539-24a7-474b-a82f-306b569effa7`，事项673；主仓库 fetch 成功且工作树干净。
- **调度结果 — DEFERRED**：Leader 在线 guard 通过5/6；open-a 预留 `open138-a-reservation` 通过6/6，随后 open-b 预留被 `Concurrency cap reached (7/6); deferring open-b to protect upstream 10-session limit` 拒绝。两路均未启动，本轮未运行产品测试、无候选指纹、无新Issue，不记为NO_NEW_FINDING。该计数包含保守保留的守卫，不等同于实跑代理数；未放宽并发门禁。
- **预留撤回**：仅释放本轮未用A预留，命令返回 `released=true`、`activeCount=5`；B未取得槽位。未释放其他轮次的守卫，未启动裸worker或嵌套subagent；未触发needs_you。
- **去重资料**：完整分页刷新109张业务Issue（47 OPEN、62 CLOSED，其中54 CLOSED+fixed-in-dev、0 needs-human）及138张全状态PR；纳入#78/#87。快照开放PR为每日账本#242与晋升#247。读取dev/agent/loop-memory两支完整ledger及LESSONS，最高Seen均2；仅完成资料刷新，无产品候选，不宣称产品去重或验收完成。
- **滚动账本与日更**：追加本段并保留最新远端历史前缀；上次日更#173于`2026-12-10T02:44:21Z`合入，已超过24h，复用开放PR#242。当前独立QA续核Leader `604d3eb5-bed3-4816-8bb5-0daa4ee12f0b`已获知撤回预留；追加后将事项648记录新head/tree/base，旧head的6/6 CI不沿用于新head。
- **未测边界**：未执行业务复现、完整npm/CI、真实DSH/浏览器或外部能力验收；本轮产品巡检顺延至后续容量允许的Open轮次。

## Open137 · 2026-12-11T06:30:15Z · 双路固定基线巡检

- **固定测试基线**：`dev@9db5b9e91a5871c4b4b4b321ff2617a49e4f7345`，tree `2d9a8130638621128db47d86ad94846d6ff6a7e7`。收口时 dev 已推进 `31bc1a182ead078507929920b21a8e7d2871595d`；该段新增提交未改两候选的 citations/arxiv/store/app 源文件，但本轮动态证据仅绑定固定测试 SHA。
- **派工与守卫**：专属 open-a chat `005635a4-603d-4fc6-bf00-b3b7815a4d54`、open-b chat `6c11d662-3df7-4564-a803-079f593d9a13`；显式 `codex/xingchiapi/gpt-6.1-sol/xhigh`，初始化和正式回合原生 turn_context 均已核。两实际 chat guard 通过，最终总并发 6/6；禁止嵌套 agent。初始活动快照/终端身份错误重试，确认 QA 自动空终端屏幕仅 PS 提示符后正常关闭，保留工作区；未放宽守卫。
- **A · NEW_FINDING / P2**：fingerprint `zotero-wal-stat-error-imports-checkpointed-stale-metadata` → [#250 / A](https://github.com/qianxi-00/dsh-paper-workbench/issues/250)。`lib/citations.js:1728/1730` 将 WAL lstat 的 EIO/EACCES 转 null，缺 WAL 临时副本成功导入旧题名且遗漏已提交新记录；解除故障重试补第二条但 DOI 去重保留首条旧题名，独立冷读一致。原 createApi+真实合成 SQLite/WAL；249/249 Git blob 一致。warm51P/8F+cold7P/2F=58P/10F/0SKIP/0fixtureErrors，原 citations 专项8P/0F另计；重复执行一致只计最终一次，业务网络0。
- **A 对照与验收**：正常 WAL/无 WAL、预览零写、重复导入、邻篇/源 DB-WAL-SHM 字节与 mtime、WAL copyFile 同错显式拒绝及19副本清理通过。须在写入前传播非 ENOENT 的 WAL 检查错误，保留 SHM 兼容和只读副本/路径校验；覆盖恢复、两条当前记录、同/新进程及零写。不证明原 Zotero/PDF 丢失；区别 #243/A目标索引、#243/B附件回退、#235/A并发去重、#222字段映射。Open132 仅未完成静态 WAL 线索，本轮为首次动态确认并建单。
- **B · NEW_FINDING / P2**：fingerprint `search-exact-doi-overrides-selected-provider-and-all-source-fallback` → [#250 / B](https://github.com/qianxi-00/dsh-paper-workbench/issues/250)。`lib/arxiv.js:1089/1090` DOI 优先分支使仅 PubMed/Semantic Scholar 请求都改为 OpenAlex，绕过 all 来源集合；合成 OpenAlex404/Crossref同 DOI 有记录时，全源 DOI/DOI URL 零命中，Crossref单源可命中。完整原app+DOM/VM→原API/searchOnlinePage/proxyFetch，仅 https.request 合成响应；8关键blob一致。两冷进程各34P/7F/0fixtureErrors，原 search-sources6P/0F另计；网络0、导入0，原来源错误提示完整。
- **B 对照与验收**：单源关键词、Crossref DOI/重试、UI参数、OpenAlex404诊断通过。须尊重显式来源或明确能力限制，全源 DOI/URL 覆盖可用 Crossref，保留旧 both、分页限额/去重及来源错误契约。区别 #21旧双源分页与 #193工具层丢诊断；早期探针语法错误在产品执行前，修正后不计产品失败。
- **最终去重与建单**：Leader `2026-12-11T07:40:24Z` 全页读取109业务Issue（47OPEN/62CLOSED/54CLOSED+fixed-in-dev/0needs-human）、138全状态PR、111评论及两支ledger/LESSONS，核对 #78七项、closed/fixed #87和相关 #21/#193/#213/#222/#235/#243，精确两指纹在Issue/PR/评论/账本无命中；建单前再次全页核对，仅创建 [#250](https://github.com/qianxi-00/dsh-paper-workbench/issues/250)，读回OPEN+bug和两独立验收。A本地同轮预登记仍为REPORTED/issue=null，不把它当其他Issue重复；最终关联以本账本及GitHub为准。B本地dedupe已关联250。
- **日更与同步**：上次日更PR#173于`2026-12-10T02:44:21Z`合入，已超24h；复用现有 [PR#242](https://github.com/qianxi-00/dsh-paper-workbench/pull/242)，不新增日更PR。用独立Git索引只追加本段，保留远端全部既有字节、普通快进push并读回；不改主checkout或其用户未提交源码。新head的CI/QA须重新绑定；结果记入每日汇总648，并正式答复其负责Leader，不跨chat等待前序PR。
- **教训及边界**：双支LESSONS共50条、最高Seen=2，无晋升项。贡献668/A与669/B均Done、各自guard已释放；Leader收口后释放本轮guard。未验真实DSH/浏览器/Zotero、真实DOI公网、权限/磁盘、WAL竞争、断电、外置DB、其他OS/Node及并发取消；未跑完整npm/CI、未改业务代码/版本/CHANGELOG。红断言表示复现发现，不表示修复通过。
- **轻量证据**：`C:/Users/15146/loop/dsh-paper-workbench/open-20261211T063015Z`；A `probe-wal.mjs/probe.log/REPORT.txt`，B `probe.mjs/probe.log/results.json/baseline.log/SUMMARY.txt` 位于各角色子目录；Leader `final-dedupe.json/created-issue.json/ledger-result.json`，未打包或生成批量审计文件。

<!-- loop-v4-open:open-20261211T063015Z fingerprint:zotero-wal-stat-error-imports-checkpointed-stale-metadata fingerprint:search-exact-doi-overrides-selected-provider-and-all-source-fallback issue:250 -->

<!-- loop-open:open-20261211T0930Z -->

## Open140 — open-20261211T0930Z（2026-12-11 17:30 +08:00）

- **终态：DEFERRED_CAPACITY**。Leader chat `8a3d7410-bf46-40b5-b931-94a7b5b4f166`；事项675。原生guard两次返回6/6；status可回收槽位0。没有新建open-a/open-b会话、没有裸worker或嵌套代理；不以TTL届满推断会话已静止，不释放他人槽位。
- **固定基线**：fetch锁定`origin/dev@ea5f5e6205a2bb65fa04929767ac131d820876e1`，tree `ee84ed573b9070ef928472cb150cda02635df6ae`；本轮未执行产品探针、完整测试或新QA，不能据此声明NO_NEW_FINDING。
- **去重快照**：全分页读取110张业务Issue（48 OPEN、62 CLOSED，其中54 CLOSED+fixed-in-dev）；纳入#78 OPEN、#87 CLOSED/fixed-in-dev。开放PR为#242（每日账本）和#248（PubMed恢复），均指向dev。两支open-ledger/LESSONS已读取；LESSONS为相同blob `925d8c6d2a4f5b020dbf93919c564ebf683cd5ae`，50条Seen记录、最高2，无晋升项。没有候选fingerprint，不写空指纹、不创建新Issue。
- **滚动账本**：仅追加本段并保留远端旧账本全部字节，使用仓外独立Git索引及普通快进push；不改现有工作区。上次每日PR#173于`2026-12-10T02:44:21Z`合入，已超过24h；复用开放PR[#242](https://github.com/qianxi-00/dsh-paper-workbench/pull/242)，不重复建PR。追加前head `e9ed7dedfc288d04e84b0473179d922f8a33037d`的6项CI成功仅属于旧head；新head/base必须重新绑定CI和独立QA，本Open不合入dev。
- **收口边界**：本轮两路巡检延期，不代表产品无问题；仅释放本Leader自己的guard，其他会话保留。后续沿现有Open调度重新核容量，不创建重复提醒、不要求Owner决策。

<!-- loop-open:open-20261211T103201Z -->

## Open141 — open-20261211T103201Z（2026-12-11 18:30 +08:00）

- **固定基线与合规**：`dev@070bc0b4d7868a387fdee6389c15734c19d9d1ef`，tree `132a26c13b82c8a1e0fa5f9d40dbdc42e4d6d65d`；Leader chat `19f140ac-70d5-4529-b9c2-cf03db86ebb9`、事项680。A chat `f21036c6-252f-498b-b418-50f91da2b44d`、B chat `bfca6689-4f0e-4aeb-b786-df4756786b86` 均专属Bot显式新开codex/model/xhigh；Leader独立核初始化与正式question的原生turn_context，均为`xingchiapi/gpt-6.1-sol/xhigh`；无嵌套subagent。在线guard观测最高4/6，临时预留均释放。
- **A — NO_NEW_FINDING**：原`clips.save → clips/store`路径同noteTitle截图追加，在SQLite/JSON分别验证顺序3次、6组每组8并发后再顺序追加；每引擎63PNG/7笔记，暖态40/0、独立冷读10/0，原专项7/0；报告合计107 PASS/0 FAIL/0 SKIP。命令`node a-clip-probe.mjs sqlite`、`node a-clip-probe.mjs json`、`node a-clip-verify.mjs`；后者包含独立冷进程及原`node scripts/test-clips-and-formulas.mjs`。未发现可建单候选，不推断所有写入时序安全。
- **B — NO_NEW_FINDING**：原library.search/reindex、studyNotes.save/delete、library.remove、paper_search_library及完整原app DOM/VM界面，验证原文/译文/笔记隔离、中英文/专题查询、页节引用、笔记修订删除、移出邻篇与重开恢复；SQLite暖33/冷5、JSON暖24/冷4，专项66/0/0；原`test-rag-and-graph`另11/0/0。命令`node open-b/run.mjs`。首跑file URL路径及JSON显式fts5夹具假设已更正、红日志保留，不计产品失败；与#223相近的元信息索引同步线索排除，不作为新发现。
- **证据核验**：两路用固定Git对象archive至仓外副本，Leader再次逐项Git blob比对各251/251一致，0差异；暖态JSON与原专项日志回读符合报告，未重跑完整测试。证据根`C:/Users/15146/loop/dsh-paper-workbench/open-20261211T103201Z`，A为a-report/probe/verify及结果JSON，B为open-b/REPORT.txt、run/probe、results.json与原日志；贡献681/682均Done并正式答复Leader。正常业务子进程经env.mjs收窄，B所测网络尝试0。
- **最终去重与建单**：Leader刷新110张全状态Issue（48 OPEN、62 CLOSED、54 CLOSED+fixed-in-dev、0 needs-human），开放PR #242/#248；纳入#78七项、#87及dev/agent-loop-memory完整ledger/LESSONS，Seen最高2。无新候选、fingerprint=null，不登记占位指纹，不创建Issue；NO_NEW_FINDING仅适用于所测子集，既有单不作已修复声明。
- **滚动与日更**：仅追加本段到`agent/loop-memory`，保全追加前511949字节历史前缀；上次日更PR #173于`2026-12-10T02:44:21Z`合入、已逾24h，继续复用PR #242/事项648，不重复建PR。追加前head `b400a8178832f7cbbed89ad04cce1d486c353de2`已6/6成功，但本条产生新head后必须重核精确CI、独立QA与merge-lock，旧head结果不得继承；本Open不合入dev。
- **未测边界**：真实DSH/浏览器视觉交互、用户文库/PDF、真实外部PG/MySQL、OS物理I/O故障、崩溃与跨写进程竞争、其他OS/Node、模型/付费服务及完整npm/CI均未验。未改业务源码、版本号或CHANGELOG；两路自有guard已释放，Leader收口后仅释放本轮身份，不触碰其他轮次。

## Open142 — open-20261211T113019Z（2026-12-11 19:30 +08:00）

- **固定基线与调度**：`dev@10a21fd61dd5da656a408b6bc6fb143895c3296a`，tree `84ec7f5d1b1147f7f438ab42a0d22d67e9d3ff82`；Leader chat `787c5dd4-2d73-482a-8f61-28fec7861070`、事项684。专属 open-a 新chat `df405fac-698d-4fa4-b46b-4479ba48b4a2`、open-b 新chat `f8d08fe0-8413-4757-bdad-3158d8591a63`，显式 codex/xingchiapi/gpt-6.1-sol/xhigh；初始化与正式question原生turn_context均核验，无嵌套subagent/worker。在线guard观测最高3/6，临时预留已换绑精确chat。
- **A — NEW_FINDING / P2**：fingerprint `classify-apply-failed-items-reports-success-and-closes-preview` → [#255](https://github.com/qianxi-00/dsh-paper-workbench/issues/255)。原智能分类按钮→原API/classifier/store，对两篇meta.json首次rename定向合成ENOSPC，真实恢复及冷读正确；全部失败API `updatedCount=0/failed=2`，UI仍“已完成2篇”并关闭预览；部分失败 `updatedCount=1/failed=1`，UI不披露失败且丢失重试上下文。`app.js:2861,2868,2870–2871`忽略failed，并用`Number(updatedCount)||changes.length`把0改成总数；`classify.js:791,794,811`已返回真实逐篇结果。区别#103存储分叉、#131设置、#218高亮、#179旧列表；#254为功能PR，无该失败验收。
- **A证据与验收**：最终71 PASS/5 FAIL/0 SKIP/0 fixtureErrors；正常25/0、全失败23/3、部分失败23/2，3暖+3独立冷进程；原`test-v2-ui.mjs`另8/0。失败是当前缺陷检出，未修复。须准确显示成功/失败/跳过及0计数，披露失败ID/原因并可仅重试失败项，保留成功篇及邻篇。首轮未等boot及缺同SHA CSS的准备错误已更正、未计产品失败；无已保存数据删除证据。
- **B — NO_NEW_FINDING（仅设置备份往返）**：原齿轮/导出/导入事件→真实db.export/import→SQLite/JSON；导出四类内容一致，`studyNotes:null`输入被拒绝且零写入，合法merge更新目标内容并保留邻篇，原按钮再下载与独立冷读一致。每引擎暖19/0、冷11/0，合计60 PASS/0 FAIL/0 SKIP/0 fixtureErrors，四进程及wrapper exit0，业务网络0。初跑file URL路径/清理名及把合法updatedAt变更当内容差异的夹具错误已更正，不计产品失败；不外推其他备份与宿主场景均安全。
- **独立来源与回邮**：Leader对实际执行归档逐项重算Git blob：A180/180、B251/251与固定SHA相符，0差异；回读原始结果、暖/冷日志和正式回合参数证据。贡献686/A、685/B均Done且正式答复问题，均释放自有guard；Leader未代跑业务探针或完整测试。证据根`C:/Users/15146/loop/dsh-paper-workbench/open-20261211T113019Z`，A `open-a/probe.mjs/results.json/run-f4bb948e66/`，B `open-b/run.mjs/results.json/runs/verified/`，独立来源核验`leader-source-verification.json`。
- **最终全状态去重与建单**：`2026-12-11T11:48:58Z`刷新110业务Issue（48 OPEN/62 CLOSED/54 CLOSED+fixed-in-dev/0 needs-human）、144全状态PR及111评论，开放dev PR仅#248；核#78七项、closed/fixed #87及相关单，双分支完整ledger/LESSONS。精确指纹均无命中，`v4 dedupe`首登记duplicate=false，仅创建#255并读回OPEN+bug与完整验收。建单后再次dedupe只返回同轮既有REPORTED/issue=null，不覆盖原登记；唯一Issue关联以GitHub#255及本账本为准，不再建单。两支LESSONS最高Seen=2，无晋升项。
- **滚动与日更**：追加前远端`agent/loop-memory@10a21fd61dd5da656a408b6bc6fb143895c3296a`；以原始Buffer保留515289字节历史前缀，仅追加本段并普通快进push，再远端逐字节核验。上次每日汇总PR#242于`2026-12-11T11:17:41Z`合入dev，未满24h，本轮不提汇总PR；下一日更门槛`2026-12-12T11:17:41Z`。不改主checkout、业务源码、版本或CHANGELOG。
- **未测边界**：Windows/Node24.20.0合成数据、DOM/VM与文件接缝；未验真实DSH/浏览器文件选择及下载、真实PDF/用户文库、物理满盘/系统权限、模型/OCR、外置SQL、崩溃或跨写进程、其他OS/Node及完整npm/CI。检测失败不充作修复验收；收口仅释放本轮三个精确chat守卫，不触碰其他轮次。

<!-- loop-v4-open:open-20261211T113019Z fingerprint:classify-apply-failed-items-reports-success-and-closes-preview issue:255 -->


## Open143 — open-20261211T123020Z（2026-12-11 20:30 +08:00）

- **固定基线与调度**：`dev@10a21fd61dd5da656a408b6bc6fb143895c3296a`，tree `84ec7f5d1b1147f7f438ab42a0d22d67e9d3ff82`；Leader chat `a6e6860f-a097-428e-9be0-a9ef0fa0d87c`、事项689。专属open-a新chat `12e0d33e-7c63-4242-bc5a-c5d128a66178`、open-b新chat `ff7c61c5-14cd-4966-94a7-c6c08063a2e8`；显式codex/指定model/xhigh，初始化与正式question的原生turn_context均已核，无嵌套subagent或裸worker。在线guard观测最高4/6；QA新工作区空闲首终端曾使角色guard暂缓，已交所属QA核实处理后正常通过，未放宽守卫。
- **A — NO_NEW_FINDING（普通订阅刷新与重开）**：原`search.latest → fetchTopicFeedPage`及完整原app DOM/VM，覆盖每次刷新重新请求/删除旧缓存、双来源limit=1交替、各来源HTTP400恢复续页、订阅/来源/每页量改变后的旧cursor拒绝、缓存清理EBUSY阻止来源请求与解除后重试、新进程重读，以及旧成功/旧失败不覆盖当前结果、当前错误可见与手动恢复。暖7组/冷2组/UI4组，原缓存专项8项、原分页专项9组，合计30 PASS/0 FAIL/0 SKIP；5个最终验证进程exit0。前期夹具导出错误及探针限时已修正，不计产品失败；未执行双引擎故障矩阵。
- **B — NO_NEW_FINDING（学术报告预览/复制/下载）**：原三模板按钮→真实`explain.export → generateAcademicExport → store/doc/db`，核逐字预览、剪贴板交付文本、下载Blob/MIME/文件名、模板切换、一次响应不可用与重试、旧模板迟到、同篇关闭重开、切篇及笔记/高亮开关。SQLite暖41/冷15、JSON暖41/冷15，合计112 PASS/0 FAIL/0 SKIP/0 fixtureErrors，四进程及runner exit0；原`test-v2-ui.mjs`另8/0。102/0为中间结果，不重复累计；业务网络尝试0。
- **来源与终态核验**：Leader逐项重算实际执行副本Git blob：A47/47，另核实际使用的env.mjs/protocol.mjs；B198/198，差异均0；回读原始结果、暖/冷日志及原专项日志，未代跑业务探针或完整测试。贡献692/A、691/B均Done且正式答复question，均释放自有guard；本轮无需重开业务重试会话。证据根`C:/Users/15146/loop/dsh-paper-workbench/open-20261211T123020Z`，A `run.mjs/probe.mjs/result.json`及5日志，B `probe.mjs/results.json`及5日志，Leader两份source验证及原生参数记录。
- **最终全状态去重**：`2026-12-11T12:53:27.466Z`全页读取111业务Issue（49 OPEN/62 CLOSED/54 CLOSED+fixed-in-dev/0 needs-human）、145全状态PR、111评论；纳入#78七项、closed/fixed #87与双分支完整ledger/LESSONS，Seen最高2，无晋升项。最终开放dev PR为#256；PR248已由原Close流程合入，当前`origin/dev@032171897424776b31ad4dc4e17aa2b9e14d6f70`，不将其能力倒推成本轮冻结基线结论。两路均无新候选，fingerprint=null，不登记空指纹、不创建Issue。
- **滚动与日更**：仅追加本段至固定`agent/loop-memory`，保全追加前519675字节历史前缀，使用仓外独立Git索引、`hash-object --no-filters`与普通快进push并远端逐字节核验。上次每日汇总PR#242于`2026-12-11T11:17:41Z`合入，未满24h；下一日更门槛`2026-12-12T11:17:41Z`，不新增PR。不改变主checkout、业务源码、版本或CHANGELOG；Leader收口后仅释放本轮三个精确身份守卫，不触碰其他轮次。
- **未测边界**：Windows/Node24合成数据与DOM/VM；未验真实DSH/浏览器视觉、系统剪贴板/实际下载落盘、真实Feed公网/模型/PDF/用户库、外部SQL/OCR/Vault、物理磁盘/权限故障、跨写进程竞争、其他OS/Node及完整npm/CI。本轮无新增仅适用于所测子集；既有问题不作为已修复声明。

<!-- loop-v4-open:open-20261211T123020Z status:NO_NEW_FINDING issue:none -->

## Open144 — open-20261211T133000Z（2026-12-11 21:30 +08:00）

- **固定基线与专属调度**：`dev@f79525f2678b503efc790bab63a2116b1b057c65`，tree `9eae353749ebf4659a067df188b28f7f7da912b0`；Leader chat `902c702e-0d5c-4fd2-9be9-5bfebdc54d9b`、事项695。open-a新chat `4c8d08f8-0c22-42cb-8146-25409ce3c730`、open-b新chat `c15f0472-02da-4777-b189-9f7c4293b30b`；显式codex/指定model/xhigh，正式回合原生turn_context均核为xingchiapi/gpt-6.1-sol/xhigh，无嵌套代理或裸worker。在线guard观测最高5/6；临时预留已释放。
- **A — NEW_FINDING / P2**：fingerprint `store-catalog-recovery-meta-read-error-publishes-incomplete-index`。文库index缺失的显式恢复前置下，既有A的meta一次EIO/EACCES被降为null，正常更新B成功却将仅B的目录落盘，暖/独立冷进程持续遗漏A；A的meta摘要、详情及辅助哨兵保持。原API专项77P/8F/0SKIP/0fixtureErrors，15业务进程；EIO/EACCES各13P/4F且一次读取错误，三个正常/拒绝对照共51P/0F；原citations专项另9P/0F。区别#103写失败分叉、#243新入库孤立身份、#233派生RAG索引及#109/#126消费者。不推断读取错误造成index缺失，也未证明源PDF或真实笔记删除。
- **B — NEW_FINDING / P2**：fingerprint `citation-graph-modal-reopen-reuses-data-from-previous-depth`。完整原app将深度改2跳后请求中关闭，成功回包在关闭态丢弃，重开只按paperId复用旧1跳data；控件2跳/图2节点/error空，反复重开不请求，手动刷新恢复3节点。真实API独立冷读在UI恢复前已取完整3节点缓存，来源调用0。warm10P/5F、cold2P/0F，共12P/5F/0SKIP/0fixtureErrors；普通1跳、正常2跳、切回及手动恢复对照通过。区别#235后端失败缓存缺边及#223/#229身份错配；节点上限同根路径未动态验。
- **证据与交付核验**：Leader逐项重算执行副本raw Git blob：A43/43、B252/252一致，0差异；回读探针接缝、源行、暖/冷JSON、原始日志，未代跑业务测试。两路贡献事项698/A、696/B均Done并正式reply，精确自有guard已释放。证据根`C:/Users/15146/loop/dsh-paper-workbench/open-20261211T133000Z`；A为open-a/probe.mjs、results.json、probe.log、baseline-citations.log，B为open-b/probe.mjs、final.json、cold.json、probe.log；Leader另存来源核验、原生参数和最终去重JSON。13红断言仅表示缺陷检出；B两次早期等待夹具偏差单列，未计产品失败。
- **全状态去重与唯一建单**：`2026-12-11T13:48:44.040Z`全页111业务Issue（49OPEN/62CLOSED/54CLOSED+fixed-in-dev/0needs-human）、145全状态PR、111评论，开放PR0；核#78七项、closed/fixed #87及双支完整ledger/LESSONS，Seen最高2，无晋升项。两枚指纹GitHub/双支记录/本地状态均无同根登记；仅创建合并Issue [#257](https://github.com/qianxi-00/dsh-paper-workbench/issues/257)，正文逐字回读一致，v4两指纹均duplicate=false并指向257。本轮未进入修复，既有单不改判。
- **滚动与日更**：仅向固定`agent/loop-memory`追加本段，独立Git索引与`hash-object --no-filters`保全历史原始字节，普通快进push并远端逐字核验。上次每日汇总PR#242于`2026-12-11T11:17:41Z`合入，下一门槛`2026-12-12T11:17:41Z`，未满24h不建日更PR。不改变主checkout、业务源码、版本或CHANGELOG；Leader收口释放本轮精确身份守卫，不触碰其他轮次。
- **未测边界**：Windows/Node24合成数据、DOM/VM及临时库；未验真实DSH/浏览器视觉、实时OpenAlex、用户PDF/真实笔记/文库、物理磁盘/权限错误、跨进程并发、外置数据库、其他OS/Node或完整npm/CI。业务网络尝试0；报告中的来源请求使用离线夹具。

<!-- loop-v4-open:open-20261211T133000Z fingerprint:store-catalog-recovery-meta-read-error-publishes-incomplete-index fingerprint:citation-graph-modal-reopen-reuses-data-from-previous-depth issue:257 -->

## Open145 — 2026-12-11T14:30Z：双路功能边界与状态一致性巡检

- **基线与执行**：固定 dev `12c75bf0a7cd96d3408cf0003584b02ff7db1b44` / tree `2d9bd8b5e24b6851b2cc644b78131fdea5cad031`；初始化及正式 question 原生 turn_context 均核验 codex + xingchiapi/gpt-6.1-sol + xhigh，无嵌套。A chat e8f185d7-5ed7-4387-905f-6bd14c12980b、贡献705；B chat 0ecaaf42-78bd-4aae-97cd-5346d3d5b722、贡献706，均Done并正式回邮。在线硬守卫最高观测5/6，未超6。
- **A · NEW_FINDING / P2**：fingerprint `zhpdf-startup-partial-read-failure-orphans-running-manager` → [#264 / A](https://github.com/qianxi-00/dsh-paper-workbench/issues/264)。原zhpdf.status启动恢复A后读取B断点单次EIO/EACCES失败，getZhPdfJobs在ready成功前未保留旧manager；解除错误重试又启动A，公开pause确认paused后旧实例仍发布并落盘done，暖态paused与磁盘/冷读done分叉。index.js:327–341、zhpdf-jobs.js:179–189/255–265/134–150。仅文档/PDF子进程边界内存hook，API/调度/存储/覆盖/暂停/发布保持原链。
- **A 对照与验收**：SQLite/JSON各control/EIO/EACCES，12独立业务PID；warm58P/20F+cold10P/8F=68P/28F/0SKIP/0fixtureErrors；正常对照32P/0F已计入，原zhpdf-jobs7P/0F、lifecycle22P/0F另计。须保留部分恢复所有权、同篇同模式唯一执行、pause/all制止迟到发布、暖/磁盘/冷读一致，并覆盖三PDF模式及双引擎。区别#124移出协调、#137补译父子暂停、#195断点写入、#203旧任务ID；旧账本单篇paused初始化读取可重试的对照未覆盖已launch的部分恢复。
- **B · NEW_FINDING / P2**：fingerprint `browse-history-cleared-items-restored-by-older-response` → [#264 / B](https://github.com/qianxi-00/dsh-paper-workbench/issues/264)。完整原app/DOM-VM按钮及真实API/ui.json，fetch仅延迟既有响应交付：list→clear后旧list复原两行，remove→clear后旧remove复原一行，API/磁盘/冷读始终空；普通关闭重开恢复。app.js:8297旧list、8307clear无失效、8318旧remove无条件覆盖，错误为空。不证明磁盘历史复活或真实数据丢失。
- **B 对照与验收**：warm24P/4F+cold4P/0F=28P/4F/0SKIP/0fixtureErrors，原browse-history另16P/0F；串行打开/筛选/删除/清空/重复/重开及page/会话状态通过。须共享操作顺序/有效身份，覆盖旧成功/错误/finally、连续清空/重开及合法后续新记录，并保留200条/最小字段/正常错误与无关UI状态。区别#126持久读失败、#172URL别名、#189跨论文聊天、#179文库分类回包。
- **证据核验**：Leader独立重算A43/43、B252/252 raw Git blob无差异，审读原探针接缝、实际/预期暖冷JSON及代表日志，未代跑业务测试。证据根`C:/Users/15146/loop/dsh-paper-workbench/open145`：A a/probe.mjs/results.json/existing.json及sqlite-EIO-warm.log；B open-b/probe.mjs/warm.json/cold.json/scenarios.json及baseline.log。初次A遍历顺序与B选择器夹具偏差单列保留，不计产品失败；32红断言仅缺陷检出，两路共2根因。
- **全状态去重与唯一建单**：`2026-12-11T14:51:34.300Z`全页113业务Issue（50OPEN/63CLOSED/55CLOSED+fixed-in-dev/0needs-human）、150全状态PR、112评论，开放259/261/263；核#78七项、closed/fixed #87及双支完整ledger/LESSONS，Seen最高2，无晋升项。两枚指纹本地/GitHub/双支记录无同根；仅创建合并Issue [#264](https://github.com/qianxi-00/dsh-paper-workbench/issues/264)且正文逐字回读一致，v4两指纹均关联该单。本轮未修复，既有单不改判。
- **CI与滚动日更**：固定基线CI48803777432/48803809006已success。仅向固定agent/loop-memory追加本段，独立Git索引与hash-object --no-filters保全历史原始字节，普通快进push并远端字节核验；不修改业务源码/主checkout索引/版本/CHANGELOG。上次账本汇总PR242于2026-12-11T11:17:41Z合入，下一24h门槛2026-12-12T11:17:41Z，本轮不建日更PR。收口仅释放本轮精确身份守卫，不触碰其他轮次。
- **未测边界**：Windows/Node24、合成数据、DOM/VM/临时库；未验真实DSH/浏览器、实际PDF生成质量、用户PDF/笔记/文库、物理权限/断电/多宿主、实时网络/OCR/模型、外置DB、其他OS/Node及完整npm。A另两PDF模式和补译支路未动态验；固定基线CI成功不替代以上实机边界。

<!-- loop-v4-open:open-20261211T143000Z fingerprint:zhpdf-startup-partial-read-failure-orphans-running-manager fingerprint:browse-history-cleared-items-restored-by-older-response issue:264 -->


<!-- loop-open:open-20261211T163022Z -->

## Open147 — open-20261211T163022Z（2026-12-12 00:30 +08:00）

- **固定基线**：origin/dev `04307c818a3b992dfd1c1c41f0a60b7950b986d2`，tree `b8fe87dfff3dc785c93e643f9d4f8c26d0d53893`；Leader chat `65005e4c-476e-4136-ac7e-d7e8a07bdd8d`，事项717。主仓库 fetch 成功，仅作调度与远端事实读取。
- **调度结果 — DEFERRED**：本轮 Leader 在线 guard 返回 activeCount=6/maxConcurrency=6；按容量门槛不再申请角色槽、不启动 open-a/open-b 新 chat，无候选指纹、无新 Issue，不记为 NO_NEW_FINDING。未使用裸 worker 或嵌套 subagent。
- **容量核查**：Open146 Leader chat bd7c5e73 已由原生 agent read 确认为 done，两准备 chat a09bfc63/open-a 与 b17a0729/open-b 均为 done、末条 READY，其守卫仍在保留期内；没有以空闲快照替代守卫门禁。独立 QA d99c5d8e 仍 working，保留其他轮次全部守卫和任务；Open146 未收口事项711由其原协调上下文处理，本轮不重复巡检。
- **去重资料**：刷新114张全状态业务 Issue：50 OPEN、64 CLOSED，其中56 CLOSED+fixed-in-dev、0 needs-human；读取 #78 七项与已关闭 fixed-in-dev #87。开放 PR 为 #261（dev）与 #270（main）。读取 dev/agent/loop-memory 两支完整 open-ledger.md 和 LESSONS.md，Seen 最高均为2。无业务候选，仅完成资料刷新，不宣称产品验收或候选去重完成。
- **滚动账本与日更**：仅追加本段并逐字节保留远端历史前缀。最近日更 PR #242 于 2026-12-11T11:17:41Z 合入 dev，距今不足24小时，本轮不新提账本 PR；滚动分支更新后核对远端内容与单次 marker。仅释放本轮 Leader 守卫，本轮未启动 worker。
- **未测边界**：未运行产品复现、完整 npm/CI、真实 DSH/浏览器或外部能力验收；产品巡检顺延至后续有容量的 Open 轮次。没有修改业务代码、版本号或 CHANGELOG，没有触发 needs_you。


## Open148 — open-20261211T173218Z（2026-12-12 01:30 +08:00）

- **固定基线与调度**：dev `04307c818a3b992dfd1c1c41f0a60b7950b986d2`，tree `b8fe87dfff3dc785c93e643f9d4f8c26d0d53893`；Leader chat bde4aac1-8c17-41e0-adc7-95a39669f6d1，事项724。在线守卫入场2/6、峰值6/6；仅专属Bot新chat，codex / xingchiapi/gpt-6.1-sol / xhigh，实际turn_context核验，无裸worker或嵌套agent。后续dev更新至8ea31c45不改变复现基线。
- **A 初轮 INCOMPLETE → 新会话R1收口**：490b2cf1/贡献725因Windows源码搜索路径错误退回；原错误日志保留，已有专项48P/0F与原test-conv69P/0F仅作继承证据。新chat04565df1/贡献729重新核定位，并在新隔离库复跑原warm/cold分支34P+14P=48P/0F/0SKIP/0fixtureErrors，两业务进程exit0；仅会话附件并发、共享队列、移除上传交错、删除后迟到上传及EIO/ENOSPC/EACCES后重试范围 **NO_NEW_FINDING**，无指纹。不重复累计相同测试项，不推论已登记残留问题已修复；双支已覆盖记录及#78/#87/#109/#115/#176/#187继续保留。
- **B 新发现/P2**：19d9579a/贡献726发现 `global-search-empty-submit-does-not-invalidate-pending-request`：全库检索发起后清空并Enter，空分支先return、globalSearchSeq未更新，旧成功恢复命中卡片/总数/跳转，旧失败显示旧查询错误。app.js:11881-11904；原Enter handler→真实library.search→RAG→原UI，完整未改app及两篇合成数据，仅延迟真实API已读取结果的交付。SQLite暖26P/4F冷5P/0F、JSON暖26P/4F冷5P/0F，共62P/8F/0SKIP/0fixtureErrors；8红均属该根因、两暖进程exit1，两冷exit0，采集wrapper0不作通过声明。原test-v2-ui另30P/0F。source254/254 blob前后一致，业务网络0；相近#121/B属独立文内search.doc而非全库分支。
- **Leader去重与建单**：2026-12-11T17:57:34Z刷新114业务Issue（50OPEN/64CLOSED/56CLOSED+fixed-in-dev/0needs-human）、163全状态PR、113评论，包含#78七项与closed/fixed#87；读取current dev与agent/loop-memory完整ledger/LESSONS，本地/远端均无同根指纹。仅创建 [#278](https://github.com/qianxi-00/dsh-paper-workbench/issues/278)，正文逐字回读一致；验收覆盖空提交/范围切换、旧成功失败finally、清空后新查询/重复清空/关闭重开/ABA、四范围和两引擎。Seen最高2，无晋升项。本轮没有修复产品代码。
- **运行与守卫**：发布工作区创建附带的空闲PS首终端曾使guard报Orca terminal identity unknown；由其close-release协调会话核屏后正常关闭首终端，工作区及真实发布保留，在线guard恢复。A原轮、A-R1与B交付均仅释放各自精确guard、贡献事项done；Leader收口释放本轮身份，保留其他轮次记录。
- **滚动同步与日更**：只向固定agent/loop-memory追加本段，使用独立Git索引和hash-object --no-filters保留全部历史原始字节，普通快进push并远端读回核验。最近日更PR242于2026-12-11T11:17:41Z合入，下一24h门槛为2026-12-12T11:17:41Z，未满故不新提账本PR。不改主checkout索引、业务源码、版本号或CHANGELOG。
- **未测边界**：Windows/Node24/合成隔离库与DOM/VM；未验真实DSH/浏览器/键盘/视觉、实际PDF跳转、关闭重开/ABA动态、真实文库/物理满盘权限断电/跨进程同时写/附件unlink与40MB边界、外置DB、其他OS/Node、真实模型/OCR及完整npm/CI。A不重新证明已知附件补偿残留，B冷读仅证明API/源文件，不代替UI重启竞态。

<!-- loop-v4-open:open-20261211T173218Z fingerprint:global-search-empty-submit-does-not-invalidate-pending-request issue:278 -->


<!-- loop-open:open149:closed -->

## Open149 — open-20261211T183023Z（2026-12-12 02:30 +08:00）

- **固定基线与调度**：origin/dev `6bbee646d60136226d1020163d49721e9e812024`，tree `b3a1b972d68a44a62ee93689ade2e869127aeaf0`；Leader chat `13b9280b-5e2a-44c1-9509-9f40dcb74b92`，事项732。在线guard入场3/6，本轮观测峰值4/6。专属open-a新chat `2f994335-92d0-4c5e-8f17-3c432aa50973`、open-b新chat `85c99189-2265-4045-969d-3c432f41ff78`，显式codex/xingchiapi/gpt-6.1-sol/xhigh，Leader回读准备与正式任务两个turn_context均一致；无裸worker或嵌套agent。
- **A — NEW_FINDING / P2**：`conv-detach-file-cleanup-error-reports-removed-and-loses-retry-identity`。公开createApi→conv.detach在目标附件被Windows真实句柄占用、原fs.rm返回EBUSY时，先保存删除后的清单并吞文件删除错误，仍返回removed:true；解除占用后及独立进程冷读再试均为“这个对话里没有这个附件”，原字节未清理。lib/store.js:1580–1585，API lib/index.js:3082；UI app.js:10493仅静态定位。已登记附件成为无法经普通入口清理的残留，不声称原文/邻居丢失。原专项69P/0F，六独立业务进程定向45P/7F/0SKIP/0fixtureErrors；normal暖9/冷5、registry-locked暖13/冷5全绿，attachment-locked暖9P/4F冷4P/3F，7红均为此根因。解锁后清单写失败恢复对照、后续上传移除及邻居字节通过；报告贡献734已Done。
- **B — NO_NEW_FINDING / 既有#156扩展**：全局主题普通三态、媒体响应、顶栏切换、PDF反相独立、EIO后新选择恢复、独立冷读及空origin重开通过；同400ms窗口快速切主题重现saveSessionSoon持有首次extra，控件和缓存保留最后值但ui.json及重开为首次值。真实定时器8ms内两次选择、等470ms确认；app.js:828–833/762–765，主题调用9234–9242。与`reader-session-throttle-replays-first-page-patch`同根，不拆新指纹；暖20P/3既有F、冷6P/0F，总26P/3既有F/0新F/0SKIP/0最终fixtureErrors，业务网络0。已向[#156补证据](https://github.com/qianxi-00/dsh-paper-workbench/issues/156#issuecomment-7631189916)及主题验收，贡献733已Done。首轮夹具ID错误已修正并保留日志，不计产品失败。
- **Leader证据与全状态去重**：两路实际source均从冻结SHA导出，Leader重算原始Git blob各256/256一致，差异0；回读原始probe、暖冷日志、结果和原会话专项，未代跑业务测试。18:47:41Z刷新115业务Issue（50OPEN/65CLOSED，其中57CLOSED+fixed-in-dev、0needs-human）、164全状态PR和113评论，覆盖#78七项、closed/fixed #87及双支完整ledger/LESSONS；开放PR仅#271–#275依赖更新，无dev PR。#109是清单读取，#115是上传上下文，#176是会话删除后UI刷新，#185是回收站DB清理，#245是另一套PDF清理且解锁可重试；A无相同指纹，v4 dedupe duplicate=false。仅创建[#280](https://github.com/qianxi-00/dsh-paper-workbench/issues/280)，包含复现、风险边界和文件/清单双向提交失败的完整验收；尚待修复。LESSONS两支最高Seen均2，无晋升项。
- **滚动与日更**：仅向固定agent/loop-memory追加本段，以独立Git索引、hash-object --no-filters和普通快进push保全历史原始字节，远端逐字节读回及单marker核验；不改主checkout/业务/版本/CHANGELOG。最近日更PR242合于2026-12-11T11:17:41Z，下一24h门槛为2026-12-12T11:17:41Z（北京时间12月12日19:17:41），尚未满24h，本轮不提账本PR。两路已各自释放精确guard，Leader收口再核并仅释放本轮身份，保留其他轮次。
- **未测边界**：Windows/Node24隔离合成文库及DOM/VM；未验真实DSH/浏览器点击和像素、用户库、物理磁盘/权限/断电、跨写进程、其他OS/Node、外置DB、模型/OCR或完整npm/CI。A会话清单使用统一chats.json未做DB矩阵；B用JSON文件层，不外推SQLite。没有实现修复或发布操作，未触发needs_you。

<!-- loop-v4-open:open-20261211T183023Z fingerprint:conv-detach-file-cleanup-error-reports-removed-and-loses-retry-identity issue:280 -->

## Open150 — open-20261211T193023Z（2026-12-12 03:30 +08:00）

- **固定基线与调度**：`dev@6bbee646d60136226d1020163d49721e9e812024`，tree `b3a1b972d68a44a62ee93689ade2e869127aeaf0`；CI `48848001590` success。Leader chat `c6bb06f1-4483-4b9e-9b1f-fe0f0a5d1ea3`、事项738；专属 open-a 新chat `74f16c46-ac3a-42f4-a985-1851bd5fa48c` / 贡献739，open-b 新chat `560592e0-4f3f-4caf-afc8-d00eef81980d` / 贡献740。初始化与正式question的原生 turn_context 均核实 `codex / xingchiapi/gpt-6.1-sol / xhigh`；无嵌套agent或worker，在线guard最高观测6/6，预留已换绑精确chat。
- **A — NO_NEW_FINDING**：原 `createApi→search.online→searchOnlinePage→proxyFetch` 及注册工具 `execute/output.render`，以HTTPS传输接缝检查OpenAlex/Crossref/Semantic Scholar/PubMed首批、后续批次失败及恢复。重复失败游标稳定、来源恢复无漏无重、独立冷进程续页通过；五源聚合只重试未完成来源，query/source/limit改变拒绝旧游标。暖态141 PASS、冷态40 PASS，均0 FAIL/0 fixtureErrors；原专项 `node source/scripts/test-search-sources.mjs` 另6 PASS/0 FAIL，所有退出码0、真实业务网络尝试0。#21预算、#193工具诊断、#208订阅及#250来源选择均保留原单，不重报。
- **B — NO_NEW_FINDING**：原单篇分类UI→真实server handler→API/store，校验已有分类回填、Unicode/去空白、新建/移动/清空、取消零写、100字符持久化及101字符本地拒绝；一次meta.json rename合成EACCES后真实回滚、保留草稿、普通重试成功，保存未决时busy限制与释放正确。暖态29 PASS、独立冷读8 PASS，均0 FAIL/0最终fixtureErrors/0 SKIP，退出码0、真实业务网络尝试0；邻篇字节与标签/页码保全。#103提交恢复、#179/B旧列表、#255智能分类及#156节流不作新增。
- **Leader证据核验**：A归档45个执行文件及另2个实际白名单helper、B共201个执行文件，逐项原始字节Git blob对照固定基线全部一致，0差异；回读原日志、结果与独立PID。证据根 `C:/Users/15146/loop/dsh-paper-workbench/open-20261211T193023Z`，各角色少量probe/result/log/report及Leader源码核验、运行参数和账本同步摘要。未重跑全套产品测试。
- **最终去重与建单**：刷新117张全状态Issue（52 OPEN、65 CLOSED、57 CLOSED+fixed-in-dev、0 needs-human）与7个开放PR（2个→dev：#282/#283；5个Dependabot→main），双支完整ledger/LESSONS及#78七项/#87一并纳入；Seen最高2，未达晋升阈值。两路fingerprint均null，无新增候选、不登记占位指纹，本轮创建0张Issue，不把所测子集通过外推为既有问题已修复。
- **滚动与日更**：仅将本段追加至 `agent/loop-memory`，Git原始Buffer与 `hash-object --no-filters` 保全完整历史前缀；独立临时index构树，不切换或修改共享checkout。最近日更PR #242于 `2026-12-11T11:17:41Z` 合入，至本轮尚未满24h，故不新建汇总PR；下次门槛 `2026-12-12T11:17:41Z`。推送后远端原始字节读回与 `diff --check` 核对。
- **未测边界与收口**：真实DSH/浏览器视觉焦点、公开来源/HTTP认证、真实用户文库/PDF、付费服务、原生会话、真实权限/磁盘故障/断电、并发写入/取消、SQL矩阵、其他OS/Node及完整npm/CI未验。A准备期ENOBUFS和资料整理语法错误已纠正；B早期传输夹具36P/1F经修正接回原server handler后37P/0F，不计产品失败。贡献739/740均Done并正式回邮、自有精确guard已释放；Leader完成远端核验后释放本轮守卫并关闭事项738，不触碰其他轮次槽位。

## Open151 — open-20261211T203024Z（2026-12-12 04:30 +08:00）

- **固定基线与调度**：`dev@ed128d7606572a736cd86fa6d159a12427273245`，tree `eeb35f1d1359b02f0c7b7861da4397d089dcc31b`；CI `48868586752` 最终六项success。Leader chat `6e6c655e-f2dd-4485-958f-e3703f92077d` / 事项749；专属A新chat `4c7133c2-4888-4614-9611-3666c1d6437b` / 贡献750，B新chat `2c5ba5f9-40e2-4b39-888f-d769dbe2ee01` / 贡献752。两路初始化及正式question原生turn_context均核实codex/xingchiapi/gpt-6.1-sol/xhigh；无裸worker/嵌套agent。B在6/6时延后，容量可用获guard后启动，最高6/6。
- **A — NEW_FINDING / P2**：fingerprint `db-migrate-default-sqlite-merge-log-promise-sync-transaction` → [#286](https://github.com/qianxi-00/dsh-paper-workbench/issues/286)。激活PostgreSQL且源含任务日志，原db.migrate以merge迁回无path默认本地库时，db-backend.js:1974–1978选module adapter，:2032–2033进同步事务，:2078未等待async jobList便读:2079 p.events.length，TypeError且健康重试持续失败。SQLite/JSON均复现；源五表及目标邻篇保全，失败无半提交，不宣称丢数据。成功对照迁移计数出现Promise字符串是同适配器契约附带观察，验收须为数字，不另建单。
- **A证据/验收**：原createApi→db.migrate→backend.migrateTo，源为仓库原loopback PostgreSQL协议夹具，目标实际SQLite/JSON；`node a/pg-probe.mjs run`，暖62P/4F+独立冷24P/0F=86 PASS/4 FAIL/0 fixtureErrors/0 SKIP，16业务PID、wrapper exit1。四红为双引擎首次/重试；无日志默认merge、默认replace、显式新文件merge内容正常对照及冷读通过。原test-db-drivers另37P/0F，既有迁回仅显式path+replace。验收覆盖默认merge日志去重/分页/内容/数字计数、双引擎空/已有目标、源/邻篇保全、事务回滚重试、新PID。
- **B — NO_NEW_FINDING**：原完整app本地筛选/分组事件→真实server handler→createApi/store，校验标题/标签/年份/arXiv/分类、临时展开/收起、清空恢复、鼠标/键盘/全部操作、同源/空localStorage重开、较新服务端偏好及pagehide。暖24P/0F、独立冷6P/0F/0最终fixtureErrors，两进程exit0；原reader-bridge另162P/0F。文档约定一致；短窗口连续保存同根#156不重报，本地筛选区别#278全库检索；B无指纹。
- **Leader核验与最终去重**：回读原主探针、断言、stack与日志，独立raw Git blob核验A257/257、B68/68零差异，未代跑全套产品测试。刷新117全状态Issue（51OPEN/66CLOSED，其中58CLOSED+fixed-in-dev、0needs-human）、8开放PR（283/284→dev，285及五依赖PR→main），核双支完整ledger/LESSONS、#78七项/#87及近期关闭。#41/#30/#31/#32不同根因；PR283未触及migrateTo根因。v4指纹登记duplicate=false后仅创建#286，原探针源码附于Issue供跨环境复现；后次dedupe为只读既有记录，不改其首次issue=null，权威Issue映射保存在本账本及GitHub。Seen最高2，未达晋升阈值。
- **证据与边界**：本轮根 `C:/Users/15146/loop/dsh-paper-workbench/open-20261211T203024Z`，a/pg-probe.mjs、a/results.json、b/warm.json、b/cold.json、leader-verification.json；原A根 `C:/Users/15146/AppData/Local/Temp/open151-a-66d51bf980a64779960cd2f5b9b57aa0` 的 pg-run-n8VBV8；原B根 `C:/Users/15146/AppData/Local/Temp/open151bc9f09b8bc0da40fcb9f6704436f00189`。A准备命令与早期更新时间比较口径不纳最终失败，B早期异步I/O等待夹具已修正并保留原日志，最终fixtureErrors均0；业务外网0。未验真实DSH/浏览器视觉/点击、真实外置数据库/用户库/PDF、付费模型/OCR、磁盘/断电/跨进程并写、其他OS/Node及完整npm/CI；所测通过不表示既有Issue已修复。
- **滚动/日更与收口**：仅追加本段至agent/loop-memory；使用原始Buffer、hash-object --no-filters与独立临时index保全完整历史字节，不改共享checkout。最近日更PR242 mergedAt `2026-12-11T11:17:41Z`，本轮未满24h，不新提账本PR，下次门槛 `2026-12-12T11:17:41Z`。贡献750/752均Done并正式回邮、精确本人守卫已释放；Leader远端读回字节、单marker和diff核验后仅释放本轮全部守卫并关闭事项749。一次Leader重入因Orca快照超时deferred，重试即通过，无needs_you。

<!-- loop-v4-open:open-20261211T203024Z fingerprint:db-migrate-default-sqlite-merge-log-promise-sync-transaction issue:286 -->

## Open152 — open-20261211T213025Z（2026-12-12 05:30 +08:00）

- **固定基线与调度**：`dev@01a4eec844136a307aefeae4b52b313f3049def8`，tree `45410ecd1b2299151fb6ce2235128d7107826e3e`；Leader chat `75e48eec-8262-4fbc-8223-88823541625f` / 事项756，A新chat `8a7dbfc1-e386-4121-9b66-5bf719933054` / 贡献757，B新chat `eaf01795-1134-4007-ac6f-cead79e99b95` / 贡献758。两路初始化及正式question原生turn_context均核实codex/xingchiapi/gpt-6.1-sol/xhigh；无裸worker/嵌套agent。精确session预留换绑，观测最高4/6；两路贡献Done、正式回邮且各自guard已释放，Leader收口后只释放本轮身份。
- **A — NO_NEW_FINDING**：原history.record/remove/clear与ui.set经createApi→共享updateUiState→writeUiState→实际ui.json，双模块实例12项并发新增/移除、record→翻页→clear→Final受控交错保持顺序；四入口writeFile/rename各一次ENOSPC/EACCES共8组，拒绝后旧字节/暖态不变，无关patch不夹带失败候选，显式重试成功。暖91P/0F、独立冷7P/0F，两个业务PID及runner exit0；原test-browse-history另16P/0F，fixtureErrors/SKIP/业务网络均0。冷读只核最终完整状态，未逐组故障后新PID读回。#126/PR234是偏好严格读取、#172是URL归并、#264是前端迟到回包，未重复报告或声称其已修复。
- **B — NEW_FINDING / P2**：fingerprint `original-annotations-bulk-clear-leaves-page-highlights` → [#289](https://github.com/qianxi-00/dsh-paper-workbench/issues/289)。原文页真实“高亮”按钮经notes.save保存，另有富标注；笔记页合计两类为“条标注”并承诺清空所有原文标注。确认清空经真实server handler→annotations.clear仅删除富标注，返回cleared=1/annotations=[]、提示“已清空原文标注”，PDF页高亮仍在notes.highlights、暖UI/新UI/新PID/冷UI；富标注归零后清空入口因anns.length变0而消失，剩余高亮仅能逐项删除，不宣称丢数据。
- **B证据/根因/验收**：`node open-b/run.mjs run`，SQLite与JSON各暖15P/4F、冷5P/2F，共40 PASS/12 FAIL/0 fixtureErrors/0 SKIP，四业务PID及runner exit1；12红同一根因，取消零修改、原高亮保存、富标注清除、研读笔记和邻篇保全对照通过。app.js:4465仅annotations.clear、:5691合计两类但:5696仅富标注控制入口；index.js:2728只清富标注、store.js:1180清DB及空annotations镜像，而:1114保留highlights。验收覆盖混合/仅页高亮、范围/计数/反馈一致、双引擎暖冷、取消/重复/单项、研读笔记/译文/邻篇保全及任一步失败如实反馈与可重试。
- **Leader核验与最终去重**：审核原探针/断言/原始结果与相关源码，独立raw Git blob核对两路各258/258全部一致，未代跑完整产品测试。刷新118全状态Issue（51OPEN/67CLOSED，59CLOSED+fixed-in-dev、0needs-human）、170全状态PR及115评论；核双支完整ledger/LESSONS、#78全部七项/#87及近期关闭，当前6开放PR（288发布晋升→prod及271–275依赖→main）不含该修复。#87/PR101是迟到回包，#103/PR104是并发回导，#128/PR130是几何，#218/PR221是保存失败反馈，#223是检索索引残留；逐读相关修复PR文件/diff，均不同根因。v4 dedupe返回duplicate=false后只创建#289；其完整探针附Issue、正文已远端逐字核对。v4首次登记issue=null，映射以本账本/GitHub为准。Seen最高2，无晋升AGENTS门槛。
- **证据与边界**：根 `C:/Users/15146/loop/dsh-paper-workbench/open-20261211T213025Z`；open-a/run.mjs、warm.json/cold.json/original.log，open-b/run.mjs、results.json/sqlite,json暖冷日志，两路source/执行副本与runtime/guard-release文件，leader-verification.json、leader-related-prs.json和github-final.json。A准备期archive参数及不存在专项路径已纠正，未计产品失败。B使用原DOM夹具，doc.get经原store读取合成缓存，PDF文字/几何为平台接缝；两路业务网络0。未验真实DSH/浏览器视觉点击/真实PDF抽取、用户文库、付费服务、真实外部SQL、物理I/O/断电/跨进程并写、其他平台/Node及完整npm/CI；未改业务源码/版本/CHANGELOG。
- **滚动/日更与收口**：仅追加本段至agent/loop-memory，以原始Buffer、hash-object --no-filters及独立临时index保全全部历史字节，不改共享checkout。最近日更PR242 mergedAt `2026-12-11T11:17:41Z`，未满24h，不新提账本PR，下次门槛 `2026-12-12T11:17:41Z`；Leader在远端读回验证历史前缀/完整追加段/唯一marker/diff后结束事项756并释放本轮全部守卫，不影响其他轮次。

<!-- loop-v4-open:open-20261211T213025Z fingerprint:original-annotations-bulk-clear-leaves-page-highlights issue:289 -->


## Open153 — open-20261211T223025Z（2026-12-12 06:30 +08:00）

- **固定基线与调度**：`dev@01a4eec844136a307aefeae4b52b313f3049def8`，tree `45410ecd1b2299151fb6ce2235128d7107826e3e`；Leader chat `13f7bd50-eac8-421d-b3b4-66fff4e17302` / 事项762。专属A原chat `107bb8ab-3fd2-4557-aa2f-0caf9d072e57` / 贡献763，A-R1新chat `1746aca9-c06c-4770-95bc-de23e9b18002` / 贡献765，B新chat `e6b73677-c075-462d-9deb-20ab962dbb6a` / 贡献764；显式codex/xingchiapi/gpt-6.1-sol/xhigh，三路原生turn_context核实；无裸worker或嵌套agent。
- **A原轮 INCOMPLETE → R1 NO_NEW_FINDING**：原轮末项为 `Codex stopped this response after a safety check. Review your request and send again.`，原生agent show确认done后释放精确guard，在新chat自动重试第1次；不转needs_you。原轮外置配置候选未完成，不采纳其测试数/指纹，也不据R1推论其已被排除。R1限定普通本地配置与SQLite/JSON文库状态，原公开API检验设置局部保存、书目入库、研读笔记增改删清空、健康备份merge/replace、关闭重开及新PID；定向暖9P+冷5P/引擎，共28P/0F，四进程及最终wrapper exit0；原config-concurrency另18P/0F、test-db两引擎各26P/0F，网络尝试均0，无新指纹。首次夹具误用library.list.papers，各3P/1F且未建立冷读基准，改为原契约items后通过；保留attempt1原日志，不计产品失败。
- **B NEW_FINDING / P2**：fingerprint `academic-export-rich-annotations-shadow-page-highlights` → [#291](https://github.com/qianxi-00/dsh-paper-workbench/issues/291)。原文页高亮甲与独立富标注乙共存时，笔记页保留二者，但原审稿报告/Rebuttal/PPT三模板只导出乙，stats.highlightsCount应2实1，预览及真实下载Blob均遗漏甲且无提示。仅甲正常，删除乙后甲重新出现；notes.get/notes.json保留甲，普通paper.exportMarkdown合并甲乙，includeHighlights=false正常排除二者，不宣称源数据丢失。根因explain.js:2087–2089按ann.length在两来源二选一，:2095统一交给三模板；index.js:2784为RPC，app.js:12343明确includeHighlights=true、:12409少计数、:12421下载同文。
- **B证据/验收**：`node b-UPnyO0/run.mjs`，原完整app+原DOM/VM夹具→createApi/store/DB，SQLite暖28P/9F冷21P/9F、JSON同计，共98 PASS/36 FAIL/0 SKIP/0最终fixtureErrors，四业务PID及runner exit1；36红是同根跨模板/计数/预览/下载/冷暖/引擎重复观测。原test-v2-ui另30P/0F，业务网络/子进程尝试0；源字节/邻篇保护正常。验收覆盖混合/单类型/全空、正反保存顺序、计数/预览/复制/下载、quote/text/note/定位及顺序/不重复、关闭高亮/笔记开关独立、删除任一类型重导及双引擎新PID。首次文件URL作字符串路径导致导入前ENOENT已只改仓外夹具，原错误保留，不计产品失败。
- **Leader核验与全状态去重**：2026-12-11T22:54:36Z刷新119全状态Issue（52OPEN/67CLOSED，59CLOSED+fixed-in-dev、0needs-human）、171全状态PR及116评论，核双支完整ledger/LESSONS、#78七项/#87。独立raw Git blob核对A-R1 186/186、B203/203零差异，未代跑业务测试。#233/B为笔记R0误标，#289为清空另一存储列表遗漏，#45为读取失败共享catch，#114/B为普通归档读取失败；当前开放PR290为选区Fragment清理，均不同根。v4 dedupe duplicate=false后只创建#291，原runner/probe内联Issue；远端13739字符正文逐字一致。v4首次issue=null不覆盖，权威映射在本账本/GitHub。两支Seen最高2，无AGENTS晋升项。
- **守卫身份纠正**：下属误把Codex rollout `01a2673c-a56d-7e73-9f6a-59c5b99362a8`、`01a2673c-da43-70f3-8657-0d94712d94b5`各另登记一次，Close152侧观测7/6并停止新增执行。Leader用session_meta id/cwd、原生agent read与rollout分别7/6条assistant消息逐字匹配，确认是同一A/B真实Orca chat；只释放这两个重复UUID，保留真实活动chat，重入在线guard4/6。已向原chat纠正ID，未动他轮守卫/工作区，未新启额外任务；重试A只用精确Orca UUID。
- **证据与未测**：根 `C:/Users/15146/AppData/Roaming/orca/chat-scratch/70b5ab122aa94acb2620464f613cbd08/open153`；A-R1 `a-r1-af42bf460a/run-local.mjs`、local-state.mjs、outcomes.json、原config/双DB及local暖冷日志；B `b-UPnyO0/run.mjs`、probe.mjs、result.json、sqlite/json暖冷日志、original-v2-ui.log；Leader `leader-verification.json`、github-final.json、created-issue.json、ledger-result.json。只读固定Git归档、随机合成库及env.mjs白名单。未验真实DSH/浏览器视觉、真实PDF抽取/几何、外置数据库及协议服务、用户库/付费服务、跨进程并写/物理磁盘故障、其他平台与完整npm/CI；原doc.get读合成缓存、figures.list为空平台接缝。未改业务源码/版本/CHANGELOG。
- **滚动/日更与收口**：仅将本段追加agent/loop-memory，以原始Buffer、hash-object --no-filters及独立临时index保全所有历史原始字节，不改共享checkout。最近日更PR242 mergedAt `2026-12-11T11:17:41Z`，本轮未满24h，不提日更PR；下次门槛 `2026-12-12T11:17:41Z`。贡献763/764/765均done，正式结论回邮，真实本人守卫已释放；Leader远端读回前缀/完整追加段/单marker及diff核验后释放本轮身份并结束事项762，不触碰其他轮次。

<!-- loop-v4-open:open-20261211T223025Z fingerprint:academic-export-rich-annotations-shadow-page-highlights issue:291 -->

## Open154 — open-20261211T233027Z（2026-12-12 07:30 +08:00）

- **固定基线与调度**：dev `47676b261d779eec3680b16670605d7c5c79b67b`，tree `0b965122812fd7aaddd126d2d165dae10fb91d0f`；Leader chat `637b25bc-90e0-4d07-952e-b9163d648fae`/事项767；open-a新chat `e542b79a-a4c5-435f-b3d7-b32ffd78f31f`，open-b新chat `63345d90-f40c-4dc9-8093-db2f11df2ead`。显式codex/xingchiapi/gpt-6.1-sol/xhigh，原生turn_context已核，无嵌套代理/裸worker，guard观测最高4/6。
- **A — NEW_FINDING / P2**：fingerprint `annotation-mirror-notes-read-error-overwrites-saved-page-highlights` → [#292](https://github.com/qianxi-00/dsh-paper-workbench/issues/292)。已有迁移标记、两条富标注与两条原文页高亮时，单次notes.json读取EIO/EACCES后原annotations.save编辑或annotations.delete单条删除仍成功返回，却将高亮2→0真实写盘；SQLite/JSON暖读与独立新PID均保留丢失状态，邻篇字节保持。store.js:119–128非strict读取回退，:1115镜像未strict，:1116–1121覆盖notes；:1163/:1175共用路径。顺序操作，无需并发或清空。
- **A证据与验收**：`node open154/open-a/probe.mjs`共100 PASS/24 FAIL/0 SKIP/0 fixtureErrors，SQLite暖40P/8F冷10P/4F、JSON相同；24红为同根缺陷检出，四业务PID。原test-store另153P/0F。正常save/delete、迁移首次读失败拒绝与恢复、邻篇/引擎对照通过。验收须覆盖单次/持续读失败、两入口、已有高亮/附注保全、明确失败或部分结果、重试及冷读一致；不要求已提交富标注事务假回滚。
- **B — NO_NEW_FINDING / fingerprint=null**：完整原app引用按钮→BibTeX/RIS仅题录导入→原createApi/store，覆盖空输入、无PDF跳过、显式仅题录预览零写入、API前单次失败与原按钮重试、重复导入、新应用/新PID、列表/详情/分类/DOI/作者/摘要及原引用预览/下载逐字相同。SQLite暖22P/0F冷8P/0F、JSON相同，60 PASS/0 FAIL/0 SKIP/0最终fixtureErrors，四业务PID/runner exit0；原test-citations另9P/0F。两轮早期disabled空属性/异步等待夹具偏差已修正保留，不计产品失败，不登记空指纹。
- **Leader核验与去重**：独立按raw Git blob逐项重算两路执行副本，各258/258一致；回读原探针、暖冷结果与专项日志，未代跑业务测试。建单前全页120业务Issue/117评论/60 CLOSED+fixed-in-dev/0 needs-human，5开放PR均main；双支完整ledger/LESSONS与#78/#87纳入。区别#103C并发回导复活、#289正常批量清空遗漏、#291导出遗漏但源保留、#114B导出读错、#186A配置冷读及#218保存反馈；两支LESSONS最高Seen2，无晋升项。仅建#292，正文含原样可运行探针并逐字回读，v4登记duplicate=false/issue292。
- **精简证据与边界**：`C:/Users/15146/loop/dsh-paper-workbench/open154/open-a/{probe.mjs,result.json,probe.log,original-store.log}`及open-b的probe.mjs/results.json/四暖冷log/original-citations.log/source-verification.json；贡献事项768/769均done并已释放精确guard。未验真实DSH/浏览器视觉/文件选择、真实OS读故障/断电、外置PG/MySQL、跨进程竞争、真实PDF/OCR/模型/网络及完整npm/CI；不推断实际发生率。
- **滚动与日更**：本段以远端原始Buffer保留历史字节前缀，普通快进推至agent/loop-memory并远端逐字节回读；不改主checkout、业务源码、版本或CHANGELOG。日更PR#242实际合入2026-12-11T11:17:41Z，24h门槛2026-12-12T11:17:41Z尚未到，不提新汇总PR。Leader收口后释放本轮精确guard，不触碰其他轮次。

<!-- loop-v4-open:open-20261211T233027Z fingerprint:annotation-mirror-notes-read-error-overwrites-saved-page-highlights issue:292 -->


### Open155 · open-20261212T003027Z · 固定基线双路巡检

- **基线与参数**：dev SHA 47676b261d779eec3680b16670605d7c5c79b67b / tree 0b965122812fd7aaddd126d2d165dae10fb91d0f；两专属Bot新chat均codex/xingchiapi/gpt-6.1-sol/xhigh，原生turn_context实核，无嵌套；全轮并发守卫≤6。
- **A初次与自动恢复**：原chat 0d8399bb因安全检查停止，无正式证据不采用；释放其精确guard后新chat a2e887c8以正常本地顺序路径自动重试1次，NO_NEW_FINDING / fingerprint=null。正常重建→唯一原文定位→真实浮窗编辑最新备注→再次重建→重开，SQLite/JSON各暖18P冷8P，共52 PASS/0 FAIL/0 SKIP，四业务PID；原test-doc-layout另13P/0F。原文hash/block/offset、API/镜像/阅读器、独立页高亮与冷读一致。初次file URL夹具加载ENOENT已修正，日志保留不计产品失败。
- **B — NEW_FINDING**：fingerprint notes-annotation-jump-leaves-target-collapsed → [#294](https://github.com/qianxi-00/dsh-paper-workbench/issues/294)。正常保存原文批注/译文高亮后，经普通收起原文/译文/整体折叠→笔记卡跳回，正确唯一段落已滚动和flash，但正文仍因collapsed-orig/zh/all隐藏；目标引文在68字摘要外。app.js:5652–5664未调state.collapsed，:4471–4486和:4760–4772维持隐藏，原style.css:1974–1977明确display:none!important；不是误选实例或数据丢失。
- **B证据与验收**：完整原app/原reader-bridge平台→真实handler/createApi/store；SQLite暖23P/3F、独立冷23P/3F，JSON相同，共92 PASS/12 FAIL/0 SKIP/0 fixtureErrors；12红为同根因跨折叠层/引擎/进程重复观测。未折叠、正确实例、手动展开、notes/标注/邻篇字节对照通过，冷进程重新普通折叠，不声称折叠持久化。原reader-bridge另166P/0F。验收应揭示目标侧与整体所需折叠层，保留其他段落阅读状态及原数据。
- **Leader核验与全量去重**：独立重算A-R1/B各258/258 raw Git blob均匹配固定SHA，回读probe与原结果，未代跑业务测试；建单前121业务Issue/172PR(6开放)/117评论、60 CLOSED+fixed-in-dev/0 needs-human、双分支完整ledger/LESSONS与#78七项/#87均核。区别#98/PR108重复正文实例、#177章节上下文、#197Markdown引用和#289/#291/#292范围/导出/镜像读取；PR293不含本前端路径。仅建#294，原样探针随正文保存并逐字回读；v4已关联本指纹和Issue。A空指纹不登记。
- **精简证据与边界**：A-R1为open155-20261212T0030Z/a-r1的probe.mjs/result.json/report.txt/暖冷原日志/原专项日志，B为open155-b-20261212T0030Z的probe.mjs/results.json/probe.log/original-reader.log，均位于C:/Users/15146/loop/dsh-paper-workbench/。两贡献done且各释放精确guard。B业务networkAttempts/subprocessAttempts均0；仅合成库。未验真实浏览器绘制/滚动/焦点、DSH、真实用户数据/PDF/OCR/模型/网络、外部DB、多进程竞争、其他OS和完整npm/CI。
- **滚动与日更**：历史原始Buffer字节前缀保留，仅追加本段，普通快进推agent/loop-memory并远端逐字回读；不改共享checkout/业务源码/版本/CHANGELOG。日更PR#242实际合入2026-12-11T11:17:41Z，下次门槛2026-12-12T11:17:41.000Z未到，不新提PR。收口释放本轮全部精确guard，不碰其他轮次。

<!-- loop-v4-open:open-20261212T003027Z fingerprint:notes-annotation-jump-leaves-target-collapsed issue:294 -->

## Open156 · 2026-12-12T01:30:27Z

- **固定基线与调度**：`dev@91a9b0d878dc65f2268bd367593b2cd5d4b4efff`，tree `41f4d9deb73657896e144fa060f9d959104b52a4`；基线CI `48910321519` 六项success。Leader chat `abe42d44-884a-445f-af6a-fa96c91af940`，事项782；专属open-a新chat `a288f6af-f7e6-4496-a22f-4ca2c886ddb8`/贡献784，open-b新chat `1e275464-d6b5-4c17-b1f0-6aea89b6b251`/贡献783。启动与正式question原生turn_context均实核codex/xingchiapi/gpt-6.1-sol/xhigh，guard最高观测5/6；无worker或嵌套agent。
- **A · NO_NEW_FINDING / fingerprint=null**：原AI普通翻译→usage回调→store并发累加/原子提交→stats.usage冷读；两份模块并发26calls/104tokens无漏记，直接统计提交与AI旁路提交的目标rename EACCES均保留旧统计字节，队列恢复后最终28calls/130tokens；三篇译文及邻篇笔记保持。`node a/probe.mjs`共80 PASS/0 FAIL/0 SKIP/0 fixtureErrors；SQLite暖PID27892为31P/冷34656为9P，JSON暖29816为31P/冷6472为9P，均exit0；原test-prompts另12P/0F。不登记空指纹，不外推所有持久化路径。
- **B · NEW_FINDING / P2**：`citations-file-read-stale-completion-overwrites-new-import-draft`。BibTeX/RIS文件A读取未完时选择B，B已显示后旧A的File.text完成，无条件覆盖文本与格式；原正式导入按钮保存A，独立新PID仍无B。手动粘贴/格式修改与关闭重开后编辑同样复现。根因app.js:11467–11469缺读取所有权检查，:11488编辑与:11353关闭未失效旧读取。原完整app/DOM fixture→真实createApi/citations/store，仅控制平台File.text返回顺序，旧内容从合成磁盘读取。
- **B证据与验收**：`node b/probe.mjs run`，SQLite暖11004为26P/9F、冷7492为9P/3F；JSON暖21872为26P/9F、冷20160为9P/3F；合计70 PASS/24 FAIL/0 SKIP/0 fixtureErrors，四业务PID/wrapper exit1，24红断言是同一根因被检出。正常串行选择、预览零写、正式导入B与源文件/邻篇保护通过；原test-citations另9P/0F。验收要求选择/文本/格式/关闭重开使旧成功和失败失效，覆盖同文件重选及正常失败重试，预览/正式提交/暖冷读一致，保留元数据确认、零写预览与数据保护，并补真浏览器File/选择器验收。
- **Leader核验与最终去重**：复核探针/原日志/结果及根因源码，独立逐项raw Git blob核A/B各259/259一致、差异0。刷新122业务Issue（53OPEN、61CLOSED+fixed-in-dev、0needs-human）、173PR（5个依赖→main开放）、117评论，双支完整ledger/LESSONS、#78七项/#87及近期关闭一并核对。区别#224导出绑定、#222字段映射、#235并发去重、#243目标提交/附件回退与#250 WAL；v4 dedupe=false后仅创建[#296](https://github.com/qianxi-00/dsh-paper-workbench/issues/296)，附原始可运行探针与验收清单；本地v4初记issue=null，映射以本账本及GitHub为准。L-015 Seen=3已随PR293晋升根AGENTS严格读改写/部分提交规则，无重复晋升PR。
- **证据与边界**：`C:/Users/15146/loop/dsh-paper-workbench/open156/`下a/b少量probe/result/log/report及Leader-verification；两贡献done并已释放精确guard。仅Windows/Node24、合成SQLite/JSON、A本地假LLM与B平台返回控制；业务公网0。未验证真实DSH/浏览器视觉/真实File读取延迟、用户文库/PDF/OCR/模型/Zotero、外部DB、真实权限/满盘/断电、多进程并写、其他平台或完整npm/CI。未改产品源码、版本或CHANGELOG。
- **滚动与日更**：仅追加本段至agent/loop-memory，Git原始Buffer与hash-object --no-filters保留历史前缀，独立临时index构树，不切换共享checkout，普通快进push并远端逐字读回。最近日更PR242于2026-12-11T11:17:41Z合入，下次门槛2026-12-12T11:17:41Z未到，本轮不提汇总PR。收口释放本轮全部精确guard，不碰其他轮次。

<!-- loop-v4-open:open-20261212T013027Z fingerprint:citations-file-read-stale-completion-overwrites-new-import-draft issue:296 -->

## Open157 — open-20261212T0230Z（2026-12-12 10:30 +08:00）

- **冻结基线**：`91a9b0d878dc65f2268bd367593b2cd5d4b4efff`；tree `41f4d9deb73657896e144fa060f9d959104b52a4`；CI `48910321519` 六矩阵 success。后续 dev 推进未替换执行基线。
- **全量去重**：2026-12-12T03:23:23Z 刷新全状态 123 个业务 Issue（54 OPEN、61 CLOSED+fixed-in-dev、0 needs-human）、175 个 PR、120 条评论；核对 `dev`/`agent/loop-memory` 两支 open-ledger/LESSONS，包含 #78 七项、已关闭 #87、#294/#296 及 #210/#30/#286。
- **执行约束**：专属 open-a/open-b 新 chat；实际原生 codex + xingchiapi/gpt-6.1-sol + xhigh 已核；无嵌套 worker/subagent；在线 guard 最高观测 6/6。B 初始未交付、R1 未完成报告，R2 新会话接续成功；未向 Owner 提问。
- **A 终态**：`NO_NEW_FINDING`，fingerprint=null；事项791 done；session `8d03610b-a446-44ae-8b95-9410ce1af1ca`。真实 createApi/store/paper-context 会话关联、当前位置、并发更新、读/写/rename 一次故障与重试；260 PASS/0 FAIL/0 fixtureErrors，另 conv 69 PASS、paper-context 20 PASS，三命令 exit0，共349 PASS。
- **A 证据边界**：18个独立冷进程；PB_DB_ENGINE=sqlite/json 仅环境对照，该路径实际是 chats.json，不证明数据库事务；187个冻结 Git blob 运行前后及 Leader 独立核对均0差异。原件：`C:/Users/15146/AppData/Roaming/orca/chat-scratch/open157-a-91a9b0d8/{probe.mjs,result.json,run.log,report.md}`。
- **B 终态**：`NEW_FINDING`，P2；事项796 done；最终 session `43050e21-5e03-4094-ab48-9b9ef07d4833`。fingerprint=`reader-log-drawer-paper-switch-stops-polling-with-open-state`。
- **本轮唯一新单**：[#299 任务日志抽屉打开时切换或重开论文，清空显示且停止读取](https://github.com/qianxi-00/dsh-paper-workbench/issues/299)。v4 首次 dedupe=false；Leader 单次创建并按返回URL点读确认 OPEN/bug/完整正文一致，附两份原始可运行探针、源码定位、正常对照、验收清单与边界。
- **B 用户路径/根因**：A/B各有1条日志；打开A抽屉后原文库行点B或重开B，`openPaper`（app.js:2075/2084/2124/2125）停轮询并清事件而保留logs.open；toggleLogs（:9895）、loadLogs（:9910）与2500ms轮询（:9928）未在切篇成功后恢复。正文正常、按钮仍“收起日志”、抽屉空；真实DB/API有B记录，等2800ms无logs.list；收起再开恢复。
- **B 动态证据**：完整原app/原DOM平台→真实文库click与createApi/logger/本地DB；R1 SQLite/JSON各暖32P/5F/exit1+冷9P/0F/exit0，共82P/10F/0fixtureErrors；R2各16P/5F/exit1，共32P/10F/0fixtureErrors。每引擎5红是同一根因；实际引擎经dbInfo及R1文件格式确认，业务网络尝试0。
- **B 完整性/夹具边界**：259个冻结原始Git blob运行前后及Leader独立核对均0差异；R1冷读仅证明持久化。早期设置事件及R2文库boot/折叠分组的夹具错误另存，未计入最终产品断言。原件：`C:/Users/15146/AppData/Local/Temp/open157-b-r1/{probe.mjs,result.json,r2-verify.mjs,r2-result.json,r2-sqlite.log,r2-json.log}`。
- **近邻区别**：#210 满200行窗口时API/state已经更新但DOM因length比较不刷新；本次1条日志即复现、切篇后根本未读取，原因不同。#30/PR141是logger存储故障，#286是数据库迁移；#78七项/#87均不同根因。
- **未测**：真实DSH/浏览器视觉与调度、HTTP认证、外置SQL、真实任务/OCR/文库/Vault、OS故障/断电、跨进程竞争、其他OS/Node及完整npm矩阵。无后台任务失败或数据丢失结论。
- **账本日更**：最近汇总PR #242 合入2026-12-11T11:17:41Z；本轮收口距其约16小时，未满24h，仅追加滚动分支，不新提日更PR。

<!-- loop-open157-e187173d-closed -->

## Open158 — open-20261212T033030Z（2026-12-12 11:30 +08:00）

- **冻结基线/调度**：`dev@0a50677614b486cf89245166ec00cf378210d00f`，tree `ac27a6acef84dd09c2f5c47f251d8be452004fc2`；六矩阵 CI `48925115095` success。Leader `b9828b9c-ca07-4c41-9790-d71ba95bda79` / 事项799；A `4230238f-81a0-41db-b8a2-4bc365f1d2fe` / 801 done，B `8deebe2e-d198-4282-b119-3c9e7767de36` / 800 done。专属Bot新chat，READY且原生done后投正式question；实际turn_context均codex/xingchiapi/gpt-6.1-sol/xhigh，无嵌套agent，最高guard5/6。
- **全状态去重**：建单前刷新124业务Issue（55OPEN、61CLOSED+fixed-in-dev、0needs-human）、176PR、120评论及dev/rolling账本+LESSONS四份全文，Leader扫描2338128字符；#78七项、关闭#87与所有开放PR（含#298/#300）均纳入。两指纹无精确命中，相近问题逐条区分。
- **唯一新单**：[#301 本地聊天追加丢历史与连续移除论文恢复会话范围：2项独立发现](https://github.com/qianxi-00/dsh-paper-workbench/issues/301)，两个独立P2、分别验收。远端标题与22579字符正文读回一致，正文含两份原始probe及Git blob导出bootstrap；首次列表尚未展示刚创建单据，次轮先查到同一#301后读回，未重复创建。v4两指纹首次dedupe均false且指向301。
- **A NEW_FINDING**：fingerprint=`local-chat-append-read-error-overwrites-persisted-history`。独立兼容页某篇已有m1–m4，正常回答输出后追加chat.json读取一次EIO/EACCES，被store.js:119–128/readChat:1231/1233当空历史；ai.js:1947/1973重启m1/m2并覆盖旧文件，SSE仍done/end(ok:true)，独立冷读只剩新两条。四红为两错误各暖/冷保全失败；正常追加m5/m6、rename写失败/模型失败保全原字节、邻篇隔离均过。
- **A证据/计数**：probe `35PASS/4FAIL/0SKIP/0fixtureErrors`、exit1；五个冷读PID不同；原test-ai `43PASS/0FAIL/exit0`，合计78PASS/4FAIL。原件根 `C:/Users/15146/AppData/Local/Temp/open158-a-b9703552f73c42d2b016bb6abfc78b1d/`，`node probe.mjs`、`node verify.mjs`；result.json/original-ai-result.json/REPORT.txt。预备去重命令一次SyntaxError另列，不计产品失败；共享readJson正确行号119–128（原回邮误写135–146，已更正）。
- **B NEW_FINDING**：fingerprint=`conversation-paper-removal-overlapping-ui-snapshots-reintroduce-removed-scope`。独立/app会话含A/B，先移除A已提交[B]仅成功回包延后，再点仍可用的B×；app.js:10436/10439/10441从旧activeConv生成[A]，10644按钮未禁用。整体paperIds契约conv.js:137/144使旧范围覆盖先前操作；A→B最终[A]、B→A最终[B]，标签/API/磁盘/冷读/下次真实session.ask提示词均残留先移除论文。
- **B证据/计数**：36PASS/15FAIL/0SKIP/0fixtureErrors、exit1；两组顺序对照全过，三组重叠各五项产品红断言，邻会话保全。原完整app/DOM→真实createApi/store/会话桥，仅延后第一次已提交的成功fetch回包，无业务/磁盘故障或提交倒序；提示词核至合成controller收件，未声称真实模型作答。原件 `C:/Users/15146/AppData/Local/Temp/open158-b-8deebe2e/{probe.mjs,result.json,probe.log,verification.json}`；`node probe.mjs`。初轮未等conv.list就绪的5夹具错误/5无效初始化断言另存，不计产品红。
- **独立完整性核验**：两路各259原始Git blob执行前后相符；Leader从冻结Git树独立重算两导出全259文件，差异均0。Leader仅核原件/源码/结果与Issue bootstrap语法，未重复运行业务测试或完整测试；review及收据在 `C:/Users/15146/AppData/Local/Temp/open158-leader/`。A网络尝试0；B本地传输夹具无外部服务调用。
- **近邻区别**：A #109为chats.json原生注册表、#126为ui.json、#186为config.json，#189磁盘完好的迟到清空错显；本项paper/<id>/chat.json正文实际覆盖，无切篇/清空。B #205容量截断、#144文库picked计数、#145/#176删会话、#182切换失败草稿、#280附件、#8设置并发及#87标注串篇均不同；#299/#296/#294/#291/#289与closed#292/#196/#61亦不覆盖两根因。
- **收口运行边界**：Leader回邮时guard曾遇`Orca terminal identity unknown; guard deferred`，所属close-qa独立核纯PS提示符/无agent后正常关闭本人新QA空终端、保留workspace；Leader重入成功3/6，未改他轮工作区/guard。A/B精确guard已各自释放并读回，贡献均done；Leader最终释放本人槽位，不清理他轮活动会话。
- **未测**：真实浏览器/DSH宿主、付费模型/OCR、用户文库、物理磁盘故障、外部数据库、跨进程并发写、其他OS/Node、完整npm/CI；A结论仅本地兼容聊天，不声称宿主原生会话正文丢失。两项尚未修复。
- **日更门槛**：最近账本汇总PR#242合入2026-12-11T11:17:41Z，本轮约16.6h，未满24h；只追加agent/loop-memory，不新提日更PR。下一门槛2026-12-12T11:17:41Z（北京时间19:17:41）。

<!-- loop-open158-b9828b9c-closed -->

## Open159 — open-20261212T043030Z（2026-12-12 12:30 +08:00）

- **固定基线与委派**：`dev=5086e0299ed471ec3ed3a0cc643d9a977e9e8771`、tree=`672f3bc6105c911629111de69fca75686d852cd3`。专属open-a/open-b各新开原生chat；预检state=done/READY后正式question；正式回合turn_context均codex / xingchiapi/gpt-6.1-sol / xhigh，未启worker/subagent。
- **A自动恢复**：首chat `66181ec5-ffaf-42c3-8d91-46ec06ef72d9`未交付即会话中断，原生日志为上游safety check；精确agent show确认done后仅释放该guard。新chat `4ccd340d-478e-46ec-b4eb-c219eefea671`以普通功能保存与重开描述retry1即完成；未转needs-you，未将中断计作产品问题。
- **A — NO_NEW_FINDING**：fingerprint=null；真实clips.save/studyNotes.list/clips.list及PyMuPDF，合成两页PDF框选→存笔记附图→重开读原图，覆盖同名追加、单独截图、路径暂占后恢复及源PDF暂移后恢复。SQLite/JSON各暖17/冷10，共54 PASS/0 FAIL/0 SKIP；原`node scripts/test-clips-and-formulas.mjs`7 PASS/0 FAIL，共61 PASS。四进程30196/3256/21088/32160，保存PNG字节/尺寸、笔记/引用、邻篇保全，Node外网尝试0。
- **A证据与边界**：`C:/Users/15146/loop/dsh-paper-workbench/open159/a-r1/{probe.mjs,result.json,report.md}`，运行`node probe.mjs`；源码`a-r1/src`。app.js:10939/10948/10960/10962，index.js:2856，clips.js:107/154，store.js:479/502/1202/1208。初跑28P/4F因夹具误把序列化payload当对象，改用真实列表API断言后绿；产品源码未改。#227为Markdown归档图片地址，本轮仅应用内保存重开，不宣称该单已修。
- **B — NO_NEW_FINDING**：chat `dec5c122-fea0-4029-87e5-091bcf29b512`，fingerprint=null；原完整app DOM/VM核三侧栏Home/End/方向键调宽、双击默认、pointer拖动/收起/重开、pointerup清理、非主键无效、空localStorage重载、native-toggle及pagehide。真实ui.get/ui.set保全browseHistory/nativeChat偏好；暖36/冷4，原test-reader-bridge168，共208 PASS/0 FAIL/0 SKIP/0fixtureErrors；暖冷PID5324/16260，业务网络尝试0。
- **B证据与边界**：`C:/Users/15146/loop/dsh-paper-workbench/open159/b/{probe.mjs,result.json,report.txt,original-reader.log,expected.json}`，`node probe.mjs`；源码`b/source`。app.js:686/702/743/803/872–1000/2660/3337/3497，index.js:3135–3141，store.js:1259–1268，paper-context.js:32。夹具改为等待真实fs请求、按paper:paper-b校验历史身份、每次重置初始布局；不计产品问题。#126 A严格读取失败和B旧缓存遮蔽不在此次成功存储/空localStorage恢复范围。
- **Leader完整性与全量去重**：独立按固定Git树重算A/B各260源码blob，missing=0/diff=0（`leader-review.json`）；仅核证据，未重复业务或全量测试。最终全分页125业务Issue（55 OPEN/70 CLOSED，其中62 CLOSED+fixed-in-dev、0 needs-human）、180 PR与121评论，纳入#78七项/#87、开放dev PR#302/#303/#305及prod PR#304、双支完整ledger/LESSONS；排除#301/#299/#296等既知问题。无新候选，不登记空指纹，不创建Issue，269 PASS仅限已测子集。
- **教训与日更门槛**：dev共58条Seen、最高3；rolling50条、最高2。dev L-015 Seen=3已随#292晋升根AGENTS §4，固定Git对象可读到严格JSON读改写及partial/committed规则，无重复晋升PR。最近账本PR#242于2026-12-11T11:17:41Z合入；当前约17.5h，未满24h，只追加agent/loop-memory，不新提日更PR。下一门槛2026-12-12T11:17:41Z（19:17:41+08）。
- **未测与收尾**：真实浏览器/DSH窗口、pointer capture与几何/CSS、旧本地偏好冲突、跨窗口/跨进程写、提交中途退出/断电、用户文库/PDF、云模型/OCR、PG/MySQL、全量npm/CI未验；原专项仅本机合成。A/B自有贡献808/809均done并释放本人guard，Leader仅释放本轮身份，不清他轮活动guard；滚动更新保全远端旧账本全部字节并普通快进push，远端原字节读回一致后父807 done。

<!-- loop-open159-4578d49a-closed -->

## Open160 — open-20261212T0530Z（2026-12-12 13:30 +08:00）

- **冻结基线与委派**：`dev=aa095cb320279c516bc0291990cfa6389cc7585e`、tree=`59e8ac9a81d0add70e0c3099045780b62564d0c7`。Leader `a154facf-20e1-4c12-af39-1c86bbc393fe` / 父事项815；专属A `e48028c6-8cb3-4485-947a-8f008289baf0` / 816、B `d3520056-e4e7-478e-8e56-75107466b454` / 817。新原生chat均在READY且done后正式question，正式turn_context均codex / xingchiapi/gpt-6.1-sol / xhigh；未开worker/subagent，guard最高5/6。
- **A — NO_NEW_FINDING**：fingerprint=null；本地正常两页合成PDF按copy成功入库，保存Unicode元信息、页码、研读笔记与译文，移动源文件、同内容重导入、复用原路径后新PID重开。实际API/PyMuPDF及SQLite/JSON各暖17/冷12，共58 PASS/0 FAIL/0 SKIP/0最终fixtureErrors；原`node scripts/test-store.mjs`175 PASS/0 FAIL，共233 PASS。四进程10644/13400/15788/27808，PDF字节、身份、保存内容和邻篇保全，业务网络尝试0。
- **A原件与边界**：`C:/Users/15146/loop/dsh-paper-workbench/open160/a/{probe.mjs,result.json,original-store.log}`，运行`node probe.mjs`；源码`a/src`。index.js:799/878/1346/1368/1613/2735；store.js:619/672/756/1079/1202。首轮56P/2F因合成文本不足pdf_tool.py:957每页50非空白字符阈值，补足文本后全绿；夹具预期失配不计产品故障。区别#160首次copy失败、#243索引提交失败、#257目录恢复，不声称已修既知问题。
- **B — NO_NEW_FINDING**：fingerprint=null；完整原app DOM/VM与真实library/ui/store，合成A/B按分组展开→新建Gamma→保存→重开→修改取消→101字符拒绝→未分类→空localStorage/新PID重开。暖19/冷6，共25 PASS/0 FAIL/0 SKIP/0最终fixtureErrors，wrapper和两进程exit0，PID33036/18732；邻篇meta原字节、nativeChat及browseHistory保全，业务网络及外部进程尝试0。
- **B原件与边界**：`C:/Users/15146/loop/dsh-paper-workbench/open-20261212T0530Z/b/{probe.mjs,runs.json,warm-result.json,cold-result.json,warm.log,cold.log}`，运行`node probe.mjs`；源码`b/source`。app.js:720/2025/2772/2828/2871/2883/2897/2900/3270/12546；index.js:279/1368/3135；store.js:672/1259。首轮分组节点/提示容器定位及未等前置完成的冷读属夹具问题，保留日志；最终逐步flush原400ms回调并等待RPC，不宣称真实时序覆盖。同保存窗口首次extra沿app.js:828–833保留属已登记#156同根，排除新发现。
- **Leader取证与全状态去重**：按固定Git树独立重算A189/B261源码blob，missing=0/diff=0；两贡献已done。最终全分页125业务Issue（54 OPEN、71 CLOSED，其中63 CLOSED+fixed-in-dev、0 needs-human）、182 PR与121评论，双支ledger/LESSONS共737954字符纳入；记录正文累计扫描2375703字符（`leader-review.json`）。核对#78七项、#87及全部8开放PR：dev #303/#306同属#301A，#307属#296，另5个main依赖PR。不重复#255/#179/#103/#257/#301/#299/#296；无新候选、不登记空指纹、不创建Issue，258 PASS仅限上述子集。
- **教训与日更**：dev59条Seen最高3，rolling50条最高2；L-015=3已随#292晋升固定AGENTS §4，包含严格JSON读改写及partial/committed规则，不重复提晋升PR。最近账本PR#242于2026-12-11T11:17:41Z合入，本轮约18.5h，未满24h，只追加agent/loop-memory。下一日更门槛2026-12-12T11:17:41Z（19:17:41+08）。
- **未测与收口约束**：未验真实DSH/浏览器原生事件、视觉布局与真实时间调度、用户文库、付费模型/OCR/Vault、外置DB、磁盘故障/断电、跨进程并发、其他OS/Node及完整npm/CI。A/B已仅释放各自精确guard；Leader在普通快进push及远端逐字节核对后释放本轮guard并关闭父事项，不清理他轮活动身份。滚动账本历史前缀逐字节保全，无受保护分支直接push。

<!-- loop-open160-a154facf-closed -->


## Open161 — open-20261212T063030Z（2026-12-12 14:30 +08:00）

- **冻结基线与委派**：`dev=d2031d24e59e570a10d8a975493820034dc7f10c`、tree=`3fc28f288bd01b1a473d8dfe29c181f44a06d013`。Leader `5171acd4-9a8a-4cf8-8ac3-e6b84c83134f` / 父事项824；专属A首次`3328aae1-743a-42e1-91d0-bce0b4cd4e44`、重试1 `da2cba60-e9d2-41ed-89e4-eb0eadcd2cfb` / 826，B `146f2446-df3d-41f8-ae5d-d32fe76fc147` / 825。各新原生chat预检done+READY后投正式question；正式turn_context均codex / xingchiapi/gpt-6.1-sol / xhigh，无嵌套agent；本轮guard最高观测4/6。
- **A首轮与重试边界**：首次会话以`Codex stopped this response after a safety check. Review your request and send again.`结束，无正式报告；原生工作区确认done/failure后仅释放该chat guard。新会话重试1改为独立正常功能契约核验，未执行或覆盖首轮`probe.mjs`；首次未交付的保存/移出交错边界仍为未验证，不并入本轮通过结论。未向Owner发起needs-you。
- **A — NO_NEW_FINDING**：fingerprint=null；真实clips.save/list、studyNotes.save/list、paper.exportMarkdown及PyMuPDF，随机合成两页PDF。SQLite暖17/冷11、JSON暖17/冷11，共56 PASS/0 FAIL/0 SKIP；原`node scripts/test-clips-and-formulas.mjs`7 PASS/0 FAIL，合计63 PASS。四个定向PID24728/30520/31700/22640，五个业务子进程及wrapper均exit0；Node v24.20.0、uv Python3.13.15。
- **A证据与对照**：同题追加保留同一笔记、两页回链/两图引用、独立截图不新增笔记、人工payload保留、邻篇不变；PNG签名/尺寸/字节/SHA256、完整笔记payload、列表与Markdown在独立冷PID及关库重开后相同。page=0拒绝后已有内容不变，两引擎空库成功。原件根`C:/Users/15146/AppData/Roaming/orca/chat-scratch/91c2b0a3e95fde6b9d5c6a9dfda3c549/open161/a`；`node run-normal-r1.mjs`，`probe-normal-r1.mjs`及`normal-r1-evidence/result.json`/五份stdout。首跑误用未导出db.engine的0P/1F属夹具错误，改用dbInfo().engine后全绿，旧日志保留。
- **A调用与范围**：clips.js:107/154、store.js:479/502/1202/1208、index.js:2856/2865/2894。源码159个原Git blob执行前后及Leader独立核验0差异。定向业务Node网络尝试0；原专项仅有本地HTTP。相近Open159正常截图验证及#114/#227均已纳入，本轮未报告旧问题；#227离线附图地址未验且未声称修复。
- **B — NO_NEW_FINDING**：fingerprint=null；完整原app DOM/VM按钮→真实API/store→Blob下载，五种引用格式、当前论文/全库、Unicode/数学题名、BibTeX/RIS可解析往返、同作者年份题名首词生成唯一键、元信息保全、空选择及非法格式/缺失ID拒绝。暖22 PASS、独立冷PID16 PASS，原`node scripts/test-citations.mjs`9 PASS，共47 PASS/0 FAIL/0 SKIP/0最终fixtureErrors；业务子进程及runner均exit0，网络尝试0。
- **B证据与范围**：原件根`C:/Users/15146/AppData/Roaming/orca/chat-scratch/91c2b0a3e95fde6b9d5c6a9dfda3c549/open161/b`；`node run.mjs`，probe.mjs/run.mjs/warm.log/cold.log/suite.log。app.js:11231/11239/11396/11429/11448→index.js:2809→citations.js:1554/1574/1597。261个源码Git blob执行前后及Leader独立核验0差异。初跑6项UI读数早于文件请求完成，补完成等待后通过，不计产品缺陷；已有#224请求未完成时切换及#222导入字段丢失不在通过范围。
- **Leader全状态去重**：2026-12-12T06:56:49Z经env.mjs白名单子进程刷新全分页125业务Issue（54 OPEN/71 CLOSED，其中63 CLOSED+fixed-in-dev、0needs-human）、183 PR、122评论及dev/rolling完整ledger/LESSONS四份；记录扫描6138341字符。核对#78七项/#87及全部7开放PR（dev #307/#308同属#296，其余5个main依赖PR），纳入#299/#301A已合dev但#301B仍开放等状态。两路均无新候选，不登记空指纹，不创建Issue；合计110 PASS仅限本轮所测子集。收据`final-review.json`，未重跑业务/全量测试。
- **教训与日更**：dev最高Seen=4、rolling最高2；L-015严格JSON读改写与提交后partial/committed规则已在固定AGENTS §4，无需重复晋升PR。最近账本汇总PR#242于2026-12-11T11:17:41Z合入，本轮距其约19.7h，未满24h；仅追加agent/loop-memory，下一日更门槛2026-12-12T11:17:41Z（19:17:41+08）。
- **未测与收口**：真实DSH/浏览器视觉、真实用户文库/Obsidian、离线附图可移植性、PG/MySQL、异常终止/断电、并发保存/删除交错、真实模型/OCR/外部服务、其他OS/Node与完整npm/CI未验；真实请求未完成时切换另见#224。贡献825/826均done且精确guard已释放；Leader仅释放本轮身份，不动他轮活动guard。滚动账本旧字节前缀保全、普通快进push并远端原字节核对后父事项收口，无受保护分支直接push。

<!-- loop-open161-5171acd4-closed -->


## Open162 — open-20261212T073000Z（2026-12-12 15:30 +08:00）
- **固定基线与结论**：`dev@e5dab79414e992688a1a7de126cdf51e2fba7cf3` / tree `18c2ae3cf6fb7657390399c74d816c71428a0ed4`；两路均 `NO_NEW_FINDING`、fingerprint=null，未新增 Issue/PR/空指纹。Leader 父事项833，A/B贡献834/835均done。
- **调度与参数**：专属 open-a 新chat `e2ec0364-0ec7-4338-a842-bb03963ba3d0`、open-b 新chat `ee15f972-2838-4f49-802c-bdb19d64675c`；逐路先等原生预检state=done/READY再正式question，预检及正式turn_context均实际为codex / `xingchiapi/gpt-6.1-sol` / `xhigh`。每次guard核验总并发≤6，无嵌套agent；精确launch chat用于登记，未把rollout UUID重复占槽。
- **A — NO_NEW_FINDING**：快照导出读取边界，`index.js:2984-2990 → store.js:910 → db-backend.js:1826-1848 → db.js`。SQLite暖37/冷5、JSON暖43/冷5，共90 PASS/0 FAIL/0 SKIP/0 fixtureErrors；4业务进程和wrapper均exit0，业务网络0。对allPaperIds/transRows/annRows/studyNoteRows/reviewRow分别受控EIO/EACCES，均明确拒绝；健康重试、关库重开、新PID和跨隔离库回导保持原内容，JSON源文件SHA256保全。合法空库、空ID、不存在论文、两篇四类内容、重复ID排序去重均通过。
- **A证据与边界**：原件根 `C:/Users/15146/loop/dsh-paper-workbench/open-20261212T073000Z/a`；`node probe.mjs run`、results.json及四份业务日志；61/61源码blob和env/protocol辅助文件前后及Leader独立核验均匹配固定SHA。准备期缺protocol.mjs属工具错误，补齐后不计产品失败。区别#78/G备份范围、#121导入形状、#114/B单篇导出读取、#185回收站清理、#291导出遗漏；这些范围不因本轮通过而宣告修复。
- **B — NO_NEW_FINDING**：兼容页本地附件上传，原app handler→真实server JSON body→API/store→真实session.ask上下文（宿主会话服务只记录入参）。暖16 PASS、独立冷PID5 PASS，原`node scripts/test-conv.mjs`69 PASS，共90 PASS/0 FAIL/0 SKIP/0最终fixtureErrors；两业务进程及runner均exit0。恰40MiB经实际JSON请求完整落盘、SHA256相同，40MiB+1和空文件拒绝且注册表原字节不变；覆盖Unicode/二进制、同名独立路径、混合有效/无效文件、39→40容量、移除释放槽位/重试、UI与磁盘/后续提示词一致、邻篇保全与冷读。
- **B证据与边界**：同轮`b/`，`node run.mjs`、probe.mjs/fixture.mjs、warm.log/cold.log/suite.log、result.json/warm-result.json/cold-result.json；app.js:10458/10471/10514/10633→server.js:629→index.js:3070/3078/3079→store.js:1641/1647/1657/1666，提示词index.js:3101→conv.js:168。261/261源码blob前后及Leader独立核验无差异。首跑10P/6F是夹具过早点击、conv.list未完成落到新建会话；等待真实ui.get/conv.list/activeId/pending完成后全绿，初始日志与data保留。#280移除文件占用、#115截图代次、#301B/#309范围并发另有记录，未宣告修复。
- **Leader全状态去重**：2026-12-12T07:47:48.545Z经env.mjs白名单子进程刷新全分页125业务Issue（53 OPEN/72 CLOSED，其中64 CLOSED+fixed-in-dev、0 needs-human）、184 PR、122评论及dev/rolling两分支四份ledger/LESSONS；记录扫描2711529字符。核对#78七项/#87及全部6开放PR（dev #309和main五依赖PR），两路无新候选，不调用空指纹dedupe，不凑单。收据final-review.json；Leader未重跑业务或完整测试。
- **教训与日更**：dev最高Seen=4、rolling最高2；L-015严格JSON读改写与提交后partial/committed规则已存在于固定SHA根AGENTS §4，无需重复晋升。最近账本汇总PR#242于2026-12-11T11:17:41Z合入，最终核对距其20.50h；未满24h，只追加agent/loop-memory，日更门槛为2026-12-12T11:17:41Z（19:17:41+08）。
- **未验与收口**：真实DSH/浏览器/FileReader/拖拽/视觉、真实用户库/模型服务、真实磁盘权限/断电、并发写、附件登记补偿/unlink失败、PG/MySQL、其他OS/Node及完整npm/CI未验；合计180 PASS仅限上述范围。A/B均仅释放本人精确guard并读回缺席；Leader滚动账本旧字节前缀保全、普通快进push、远端原字节核对后释放本轮身份并关闭父事项，不动其他轮活动guard和受保护分支。

<!-- loop-open162-14296667-closed -->

## Open163 — open-20261212T083032Z（2026-12-12 16:30 +08:00）

- **固定基线与委派**：`dev=e5dab79414e992688a1a7de126cdf51e2fba7cf3`、tree=`18c2ae3cf6fb7657390399c74d816c71428a0ed4`。Leader `6bdf97d6-8c93-4d5d-8782-e824c1414fe3` / 父事项840；专属A `eefae023-1975-43d6-89be-d27178ce011e` / 842、B `23de04fa-1e28-48b7-86f0-6385ac2c78e6` / 841。均新开原生chat，精确read=done+READY后发正式question；正式turn_context核codex / xingchiapi/gpt-6.1-sol / xhigh。未开worker/subagent；guard最高6/6。发布工作区无Agent空setup终端经原协调方核验关闭后恢复守卫，不改发布执行权。
- **A — NO_NEW_FINDING**：fingerprint=null；元信息题名/作者/年份/分类/标签正常保存，在恢复记录、meta、index原子替换及记录清理后分阶段进程exit(86)，由新PID先读或先保存页码，再显式重试和第三PID重读。正常2组+退出8组，20个冷读PID；index提交前恢复旧元信息、之后保留新值，详情/列表/meta/index一致，页码不夹带未提交书目，邻篇/源文件/笔记原字节保全。专项经固定run-tests单项隔离调度300 PASS/0 FAIL/0 SKIP/0最终fixtureErrors、exit0，业务网络0。
- **A证据与边界**：`C:/Users/15146/loop/dsh-paper-workbench/open-20261212T083032Z/a`；`node probe.mjs run`，result.json/driver-result.json/business.log/suite.log/blob-check.json/dedupe.json；源码`a/source`，index.js:1303/1315/1368、store.js:298/316/672/688/692/700。52/52固定blob前后及Leader独立重算均一致。#103/PR104元信息提交恢复、#171回收站、#186配置冷读均已有记录，不新增；准备期PowerShell Git参数、缺路径与输出截断已纠正，不计产品失败。不以文件元信息覆盖数据库事务验收。
- **B — NEW_FINDING / P2**：fingerprint=`prompts-preset-glossary-cap-shadows-saved-user-tail`；原设置术语表批量保存500互异用户词条并选择cs-ai，UI/API/导出及新PID均保留500，但有效配置和translate/title/review预览仅交付494，warnings=[]。实际createAi.translate组装至合成宿主llm.stream的一次请求同样缺末6条。Map先插6条预设后插用户、统一slice(0,500)，违反用户术语优先契约；495用户缺1，494用户和academic-default下500用户对照全交付。无源配置丢失或真实模型译错结论。
- **B证据与结果**：同轮`b/`，`node probe.mjs run`，暖PID31384=17 PASS/8 FAIL、冷PID19776=7 PASS/5 FAIL，共24 PASS/13 FAIL/0 SKIP/0最终fixtureErrors，业务进程与runner exit1；13红均同一根因。原`node source/scripts/test-prompts.mjs`12 PASS/0 FAIL、exit0。业务networkAttempts/subprocessAttempts均0；UI保存、末行编辑、JSON下载、普通同名覆盖、预览零写及兄弟模板保全均核。源码`b/source`261/261 blob前后及Leader重算一致；prompts.js:802/806/808/810/812/847/848，index.js:2023/2038/2075/2095、ai.js:239/1276、app.js:6531/6535/6789/6970。原件probe.mjs/result.json/warm.log/cold.log/suite.log/verification.json；首次等待settingsForm的夹具错误已改为等待真实draft/settings及读取，保留initial原件，不计产品失败。
- **Leader防重与唯一建单**：2026-12-12T08:47:28Z刷新全分页125业务Issue（53 OPEN/72 CLOSED，其中64 CLOSED+fixed-in-dev、0 needs-human）、186PR、122评论及dev/rolling四份ledger/LESSONS；GitHub正文扫描1973458字符。#78七项、关闭#87、#245局部重置草稿、#258预览旧回包、#212功能交付、#301B/PR309/310均不同根因，精确指纹与同根语义无既有问题。本轮仅Leader创建并回读[Issue #312](https://github.com/qianxi-00/dsh-paper-workbench/issues/312)为OPEN+bug；v4 dedupe=false且issue=312。无候选A不登记空指纹。收据final-review.json/created-issue.json。
- **教训、日更与收口**：dev最高Seen=4的L-015已晋升固定SHA根AGENTS §4，rolling最高2，无重复晋升。最近账本汇总PR#242于2026-12-11T11:17:41Z合入，本轮最终核约21.50h；未满24h，仅追加agent/loop-memory，下一门槛2026-12-12T11:17:41Z（19:17:41+08）。原历史字节前缀保全，以普通快进push后远端逐字核对；两贡献已done并各自释放实际guard，Leader完成推送后释放本轮精确身份，不动其他轮活动身份。
- **未验**：物理断电/OS强杀/fsync耐久、真实磁盘权限、跨进程同时写、真实DSH/浏览器视觉/模型输出/文献导入、真实用户库/外部付费服务、PG/MySQL等外部库、其他预设动态边界、其他OS/Node及完整npm/CI；Leader未重跑业务测试。A正常300 PASS与B专项24 PASS/13 FAIL、原专项12 PASS分别计数，不把根因红断言视作多个新问题。

<!-- loop-open163-6bdf97d6-closed -->

<!-- loop-open:open-20261212T093032Z -->

## Open164 — open-20261212T093032Z（2026-12-12 17:30 +08:00）

- **终态：NO_NEW_FINDING（限定所测范围）**。固定 `dev@050923a242f7308639434946522e7fa12472bab4`，tree `14cffaef6ad13f3167fba4ec357db02ac5871b7a`；最终刷新时 dev 未漂移。Leader chat `9aced3a4-ccbd-4fb8-bfe1-9fe6f1d03b1a`、事项850；无候选指纹，不登记空指纹，不创建 Issue。
- **派工与守卫**：专属 open-a chat `5f014cd4-fa92-4814-8e29-492e76c4a182`、open-b chat `042a9863-eb06-4127-b62f-d3f1c7da6933` 显式新开 `codex/xingchiapi/gpt-6.1-sol/xhigh`；READY 完成后才发正式 question。Leader 独立点读两次原生 turn_context，预检及正式回合均符合 model/effort。实际 chat 身份登记守卫，最高观测5/6；无裸 worker、嵌套代理或例行 needs_you。贡献851/852均 Done，各自精确释放本人守卫；Leader 完成同步后释放本轮身份，保留其他轮记录。
- **A · NO_NEW_FINDING**：真实 createApi/store 回收站恢复，在持久记录、目录搬迁、索引临时写、索引提交、记录清理五处主动退出，再由新 PID 首读列表或首写邻篇页码，正常重试后第三 PID 重读。SQLite/JSON × 正常与五个退出点 × 首读/首写，共24组、72个不同 PID；索引提交前回滚、提交后保留及后续重试符合预期，原件、普通笔记、译文/研读笔记、邻篇字节与页码保全。主动 exit(86) 不等同物理断电。
- **A 命令与证据**：本轮 `a/` 执行 `node probe.mjs`，908 PASS / 0 FAIL / 0 SKIP / 0最终fixtureErrors、wrapper exit0；含836业务/状态断言和72进程退出码检查，不重复计数。每引擎 warm28/cold246/final144，业务网络尝试0。原件 `a/{probe.mjs,results.json,probe.log,report.md}`；206/206固定Git blob前后及Leader重算一致。初期Git捕获、list字段与译文迁移标记相关夹具检查已纠正，保留原日志，不计产品发现或最终通过数。
- **B · NO_NEW_FINDING**：完整原app/DOM平台，经独立会话页真实菜单改名、window.prompt替身、conv.update/list与隔离chats.json。覆盖中文/首尾空白、取消零写、空白保留、150字符按80字符契约、精确原子rename一次EIO与重试、两页不同会话交错回包、权威activeId、新页面及新PID冷读；paperIds/sessionId/附件身份和原字节保全，业务网络尝试0。
- **B 命令与证据**：本轮执行 `node b/probe.mjs run`，暖PID32056为24 PASS/0 FAIL、冷PID30792为6 PASS/0 FAIL，0fixtureErrors、均exit0；原 `node b/source/scripts/test-conv.mjs` 另73 PASS/0 FAIL、exit0，无SKIP。重复执行只计最终一次，共103 PASS。原件 `b/{probe.mjs,result.json,warm.log,cold.log,suite.log,REPORT.txt}`；192/192固定Git blob前后及Leader重算一致。原生prompt对话框与浏览器视觉不在本次证据内。
- **最终去重**：Leader于 `2026-12-12T09:46:29.785Z` 刷新全分页126业务Issue（53 OPEN/73 CLOSED，其中65 CLOSED+fixed-in-dev、0 needs-human）、186 PR、126评论，正文扫描1632874字符；同时取得dev/agent-loop-memory四份完整ledger/LESSONS。纳入#78七项、关闭#87和#39/#48/#109/#124/#145/#171/#185/#187/#205/#301B/PR310/#312；既有问题不作已修复或新发现声明。开放PR均为目标main的五项依赖更新，无开放账本PR。
- **教训与日更**：dev共61条Seen记录，最高4的L-015已Graduated，根AGENTS §4第55行已有读取失败不得当空库覆盖约束；rolling共50条、最高2，无需重复晋升。上次每日账本PR#242于 `2026-12-11T11:17:41Z` 合入，最终核约22.48h，未满24h；本轮仅追加agent/loop-memory，下一日更门槛 `2026-12-12T11:17:41Z`（19:17:41+08）。
- **同步与边界**：使用仓外独立Git索引，原历史账本逐字节前缀保全，仅追加本段；普通快进push后读回核对远端内容与提交树。Leader未重跑业务测试；未验真实DSH/浏览器、用户PDF/文库、物理磁盘故障/断电/fsync耐久、跨进程并发写、PG/MySQL、其他OS/Node、真实模型/OCR或完整npm/CI。只对上述所测子集报告无新增。轻量原件根为 `~/loop/dsh-paper-workbench/open-20261212T093032Z`，未打包封卷。

<!-- loop-open164-9aced3a4-closed -->


## Open165 — open-20261212T103033Z（2026-12-12 18:30 +08:00）

- **终态：2项独立新发现，合并唯一 Issue [#315](https://github.com/qianxi-00/dsh-paper-workbench/issues/315)**。固定 `dev@050923a242f7308639434946522e7fa12472bab4` / tree `14cffaef6ad13f3167fba4ec357db02ac5871b7a`；最终刷新未漂移，对应push CI 48955748689 success。Leader chat `4e686c60-6a18-4f65-9d3a-d1aa8dd1e67d` / 父事项858；两项仅登记，尚未修复。
- **委派及守卫**：A chat `14a86170-a268-41e5-9e52-b5b231bfe266` / 贡献861、B chat `3f080f8b-6d6e-4ed9-94d0-cc8a5b7dd76b` / 贡献862均专属Bot新chat，codex / xingchiapi/gpt-6.1-sol / xhigh，READY state=done后正式question，Bot核对原turn_context。guard最高6/6，无裸worker或嵌套代理。两贡献已done并释放各自精确身份；Leader回邮后重入曾因qa-close164-pr313无Agent首终端延期，screen确认为单行空闲PS提示符后常规关闭，重新guard成功4/6；保留QA工作区与其他轮身份。
- **A · NEW_FINDING / P2**：`usage-stats-read-error-overwrites-cumulative-history`。真实createAi.translate划词翻译完成时，usage-stats.json一次EIO/EACCES读取被readJson降为null，recordUsageStats按空统计原子替换；30次/3300 tokens变1次/10 tokens，邻篇和chat/translate分类消失，随后健康写入及新PID读回仅2次/12 tokens。store.js:119–128/1723–1748/1791/1820；ai.js:916–924/1258，index.js:2125–2130。
- **A命令与对照**：`node a/prepare.mjs`、`node a/probe.mjs run`；51 PASS / 18 FAIL / 0 SKIP / 0最终fixtureErrors，4暖+4冷PID，wrapper exit1表检出缺陷；EIO/EACCES各8P/9F，正常17P/0F，rename EACCES及显式重试18P/0F。首次无文件、正常累加、写失败保全及翻译主流程不阻断对照均成立；读取错误后历史覆盖是本项缺陷。未改业务源码，业务公网尝试0。45/45固定Git blob前后及Leader独立重算一致。
- **B · NEW_FINDING / P2**：`reader-formula-search-button-captures-cleared-query`。主页签或侧栏输入qk^t并Enter→等完成→✕清空→等空输入和全部4条→点检索，真实HTTP重发旧qk^t，输入恢复旧词、匹配1/4；同篇串行且pendingSearch=0，空Enter对照返回全部。app.js:11146旧f闭包，11103/11108权威对象被替换，11073/11087原位更新保留按钮，11181仍读旧f.query、11195仅清空新对象。经原server/API/clips/store；doc.json及邻篇原字节保全。
- **B命令与对照**：`node b/prepare.mjs`、`node b/probe.mjs run`；暖PID7344/冷PID34388各36P/4F，合72 PASS / 8 FAIL / 0 SKIP / 0最终fixtureErrors，wrapper exit1；同根在两入口×两PID重复观测。原source内`node scripts/test-clips-and-formulas.mjs`另7P/0F、exit0。大小写、重复行内公式、复制LaTeX、无结果反馈、后续健康检索、清空本身及空Enter对照通过；业务公网/子进程尝试0，91/91固定Git blob及Leader独立重算一致。
- **最终全量去重**：刷新126业务Issue（53 OPEN/73 CLOSED，其中65 CLOSED+fixed-in-dev、0 needs-human）、188 PR、126评论及dev/agent-loop-memory四份完整ledger/LESSONS，扫描6254084字符。包含#78七项/#87；A区别于#109会话注册、#126 UI、#186配置、#292高亮镜像、#301本地聊天的其他持久入口；B区别于#225跨篇180ms定时器与#121/#278/#264旧回包，PR237焦点保留未登记本按钮闭包。开放#313发布准备/#314移出焦点均未修本项。两fingerprint本地与远端既有记录皆无，唯一#315创建后分别v4 dedupe绑定，无重复Issue。
- **验收及教训**：A读取非ENOENT失败不得写空统计，故障解除后的健康写入/新PID保全累计与邻篇，保留ENOENT初始化及统计失败不阻断翻译；B两入口按钮/Enter始终用当前输入，涵盖搜索A/清空/输入B/重复清空/无结果/错误后重试/重开与切篇，保留代次与焦点保护。dev L-015 Seen=4已Graduated，根AGENTS §4已有读失败不能当空库覆盖约束，不重复晋升；rolling无Seen≥3未晋升项。
- **日更与同步**：最近账本PR#242于 `2026-12-11T11:17:41Z` 合入，本轮收口约23.6h，尚未满24h；只追加agent/loop-memory，不新建dev汇总PR。下次门槛 `2026-12-12T11:17:41Z`（19:17:41+08）。使用仓外独立Git索引、Git原始blob保全历史前缀，仅追加本段；普通快进push后验证远端内容与树，随后释放Leader本轮guard并关闭父事项。
- **原件与未测**：轻量证据根 `~/loop/dsh-paper-workbench/open-20261212T103033Z`，A/B各prepare.mjs、probe.mjs、results/result.json及暖冷日志，父事项与贡献附原件，无zip或审计封卷。A准备期SyntaxError及B文件URL/冷启动等待/侧栏定位夹具问题已纠正，不计最终产品失败或通过数。Leader未重跑业务测试；未验真实DSH/浏览器视觉与焦点、真实用户库/PDF抽取质量、模型计费/OCR/Vault、真实磁盘权限或断电、跨进程写竞争、PG/MySQL、其他OS/Node及完整npm/CI；不作数据实际受损、宿主真机生效或全套通过声明。

<!-- loop-open165-4e686c60-closed -->

- **Open165终态补记（2026-12-12 18:54 +08）**：18:48最终候选去重时dev仍为固定050923a2；账本首次推送后的终态核对读到 `origin/dev=11bbe14e2d52d781d747653ffea3d155f85271d2` / tree `edb94b3f2379876bd56a2c71e39abadc6198061a`，为发布准备PR#313合入。`git diff --name-only 050923a2 origin/dev`仅CHANGELOG.md和package.json，两项候选相关业务文件未变化；动态复现与通过/失败数仍只绑定原冻结SHA，未重跑新SHA，不将发布推进算作本轮巡检成果。

<!-- loop-open165-closure-observation -->


<!-- loop-v4-open:open-20261212T1130Z fingerprint:conversation-attachment-refresh-late-list-reverts-current-selection -->
## Open166 — open-20261212T1130Z（2026-12-12 19:30 +08:00）

| 指纹 (`fingerprint`) | 状态 | 关联 | 摘要与边界 | 更新日期 |
| --- | --- | --- | --- | --- |
| `conversation-attachment-refresh-late-list-reverts-current-selection` | REPORTED | [#318](https://github.com/qianxi-00/dsh-paper-workbench/issues/318) | P2：独立会话页附件上传触发的旧列表响应撤销已成功切换的选择，下一条显式提问进入原会话并带入原附件；磁盘仍选中目标会话。 | 2026-12-12 |

- **冻结与角色**：dev@`ab36fecf79dd1b0834286a4728c4f717a2e3cd8d` / tree `fb7b1c7757235251ae6f695cd04afa1cd2a7d1b1`；专属 open-a `9013fb5b-7eb5-4c6a-8057-8d9416b33aac`、open-b `a06fb8db-b441-4b45-97a7-48e0408350d8` 两新原生 chat 均 READY done 后接正式任务；两个 turn_context 均 codex / xingchiapi/gpt-6.1-sol / xhigh，无嵌套。初始2/6、峰值4/6；贡献867/868均Done。
- **A · NO_NEW_FINDING / fingerprint=null**：真实 vault.upsert/vault.read/library.update → store/Obsidian；同来源卡片人工字段、注释、正文保全，外部移动重命名后路径修复，LF/CRLF/BOM+CRLF，目标rename单次EACCES及健康重试，6暖+6独立冷进程。探针237P/0F/0S/0最终fixtureErrors（暖153/冷84），原test-obsidian.mjs另25P/0F，合计262P/0F。首轮147P/6F源于仓外探针把{meta}.status读成顶层status，修正断言后重跑；不计产品失败。仅覆盖上述边界；#22既有状态为CLOSED+fixed-in-dev，#179/#238仍开放，本轮通过不改变任何既有问题判定；不登记空指纹。
- **B · NEW_FINDING → #318**：原页面附件拖拽→真实本机HTTP/API/store/会话桥，在fetch传输边界延迟上传后的成功conv.list；原菜单成功切B、输入B草稿，再放行旧activeId=A快照，UI/流回A、下一条session.ask与合成宿主prompt均到A并含A附件，磁盘仍B。两独立组同现；暖45P/8F、独立冷10P/0F、原test-conv.mjs另73P/0F，合计128P/8F/0S/0最终fixtureErrors，8红仅1根因。正常上传/读文件期间切换、草稿、附件归属和新页面/冷读均过。首跑遗漏assert导入已修正并保留日志，不计产品失败。
- **定位与验收**：app.js:10342/10346仅列表刷新推进代次，10348接受旧activeId；10399–10407成功选择不使在途列表失效，10502/10507上传收尾发布旧选择；10328/10317按旧选择发送；index.js:3094–3110后端遵照传入会话选择范围/附件/session。验收应覆盖成功/失败/finally迟到、按钮/Enter、ABA、反向/重复切换、重开、新旧列表交错和上传失败重试，同时保全合法刷新与持久activeId。
- **最终去重**：2026-12-12T11:47:13Z刷新127业务Issue（53OPEN、66个CLOSED+fixed-in-dev、0needs-human）、190全状态PR、126评论与dev/agent/loop-memory两份完整ledger及LESSONS，含#78七项/#87；精确fingerprint无匹配，v4 dedupe duplicate=false。#301B/PR310为范围整体快照、#182B为切换写失败清草稿、#176为删除后刷新失败、#115为原生截图旧提交、#280为附件删除残留；#27为ID大小写规范化、#179B为文库分类旧列表，均非本根因。开放PR316/317是发布晋升/说明，未登记本项。Leader唯一建单#318。
- **证据身份与轻量原件**：根C:/Users/15146/loop/dsh-paper-workbench/open-20261212T1130Z；a/b各probe、结果JSON、暖冷/专项日志及<=40行报告；Leader独立重算A263/263、B193/193与冻结Git blob相符，0差异。原始失败日志保留，不封卷；业务外网尝试0。A命令node a/probe.mjs run；B命令node b/probe.mjs prepare/run/facts/verify（分别执行各子命令）。
- **日更与未测**：上次账本PR#242于2026-12-11T11:17:41Z合并，已超过24h且本支有新增；本轮创建唯一agent/loop-memory→dev汇总PR，交常规Close独立QA/CI/merge-lock队列，发布准备优先。未测真实DSH/浏览器/Obsidian视觉、真实Vault/用户库/PDF、模型/OCR、物理磁盘权限/断电、跨进程竞争、其他OS/Node、PG/MySQL、完整npm/CI；不宣称宿主真机已复现或修复，ABA/Enter等为后续验收。

## Open167 · 2026-12-12 20:30 +08 · 一项独立 P2 / 一张新单

- **固定基线与专属派工**：`dev@d6d74fffad81091320269b77334cef6a43cc01d5`，tree `05e31d364f4340e0721ed0e571e5e80d5a360a24`；Leader chat `9fdcdbd0-6aba-4285-9732-92086e7ba532`，事项874。open-a 新 chat `c9287ffa-a969-47b2-9de4-abab4013a221`、open-b 新 chat `ea33e8d9-222c-4c82-b5e0-d1f627253048`；READY 均 done 后才派正式 question，无嵌套代理。两路正式 turn_context 均核实 `codex/xingchiapi/gpt-6.1-sol/xhigh`；Leader 独立重算各263/263源码 Git blob，0差异。在线守卫最高6/6，按精确原生 chat 登记与释放，不登记 rollout UUID。
- **A · NO_NEW_FINDING / fingerprint=null**：原 `createApi → layout.start/status/cancel → createLayout/OCR/partial/IR/归档`，隔离合成双页PDF，仅PDF桥/doc获取/传输边界为夹具；SQLite/JSON各连续完成、首/次批pending后退出、批间退出、第二批轮询取消。28个独立业务PID，定向206 PASS/0 FAIL/0 SKIP/0最终fixtureErrors，原ocr-cancel另16 PASS，合计222 PASS。已提交页与jobId可复用、不重传、成功清partial、暖冷页身份与源字节一致。process.exit(23)只证明所测进程恢复边界；首次4ms轮询与Windows原子替换重叠的EPERM保留在priorAttempt/日志，降低轮询并等待后台收尾后本组通过，不定性产品缺陷，也不外推全部存储故障已排除。
- **B · NEW_FINDING / P2 → [#320](https://github.com/qianxi-00/dsh-paper-workbench/issues/320)**：fingerprint `page-highlight-overlapping-delete-full-snapshot-resurrects-deleted-item`。同篇笔记页两条原文页高亮，首删保存尚未完成时再删第二条；完整原app按钮→传输夹具→原API/withAnnotations/notes.json依次成功保存[乙]、[甲]，最终先删甲及备注恢复，反向亦现；无业务故障、切篇、迁移或回包倒序。页面/磁盘/重开/独立冷读均残留，等待完成再删及单删正常，富标注与邻篇字节保全。
- **B定位/验证/验收**：app.js:5876从同一渲染快照生成整表，:2357–2358成功后才更新页面；index.js:1705–1710完整替换，store.js:783–790串行不能补回已遗漏的删除意图。定向37 PASS/10 FAIL/0 SKIP/0最终fixtureErrors，原reader-bridge另216 PASS/0 FAIL，合计253 PASS/10 FAIL；10红检出同一根因，非修复通过。4个新PID冷读；首次file URL夹具ENOENT已更正、日志保留。验收覆盖正反/多条重叠删除、UI/API/磁盘/重开/冷读一致、明确并发反馈及失败重试，并保全单删/几何/备注/富标注/邻篇。
- **最终去重**：`2026-12-12T12:49:20Z`全分页128业务Issue（54 OPEN/74 CLOSED，66 CLOSED+fixed-in-dev，0 needs-human）、191全状态PR、126评论及dev/memory完整ledger/LESSONS；建单前再次在线核对精确指纹无命中，v4 dedupe duplicate=false。#78七项/#87、#103C富标注旧镜像回导、#183跨篇回包、#289批量范围、#292读取失败、#218提示、#301B会话范围整体快照分别排除；既有会话修复未覆盖页高亮删除链路。仅Leader建单#320并读回OPEN+bug；A不登记空指纹。LESSONS最高Seen=4为L-015，条目明确已晋升AGENTS §4，不重复提案。
- **日更与滚动写入**：PR [#319](https://github.com/qianxi-00/dsh-paper-workbench/pull/319)于`2026-12-12T12:34:35Z`合入dev `967579d01bf24e76e22f13473b6e4c553167dbcb`，服务端自动删源分支后原日更会话已普通push恢复同SHA；本轮fresh fetch再次确认。本次仅在最新滚动head后追加本段，保全完整历史原字节前缀；不重复提每日PR，下一次需距本次日更满24h且有新增。调查SHA不随日更漂移。
- **轻量证据与边界**：A `C:/Users/15146/loop/dsh-paper-workbench/open-20261212T123034Z/a/{probe.mjs,results.json,probe.log}`；B `C:/Users/15146/AppData/Roaming/orca/chat-scratch/de81235643a4bc26467fcf6698729019/open167-b/{probe.mjs,result.json,run.log}`；Leader同scratch的open167含source-verification/final-dedupe/native-verification及Issue/账本读回。A命令`node a/probe.mjs run`，B命令`node open167-b/probe.mjs run`。未测真实DSH/浏览器、用户PDF/解析质量、真实OCR/模型、真实HTTP全链路、远端job过期、OS崩溃/断电、跨进程并写、物理存储故障、外置DB、其他OS/Node及完整npm/CI；未改业务/版本/CHANGELOG。贡献875/876 done且各自守卫已释放，父事项于账本远端读回后done。

<!-- loop-v4-open:open-20261212T123034Z fingerprint:page-highlight-overlapping-delete-full-snapshot-resurrects-deleted-item issue:320 -->


## Open168 · 2026-12-12T13:30Z · dev@967579d01bf24e76e22f13473b6e4c553167dbcb

- **固定身份与派发**：tree `93537c55513a69b29e53197e28f52d59d57f868f`；Leader chat `24019d0b-022f-47e0-8742-a8090d5ca64e`，父事项881。两专属Bot新chat A `2f41ea52-80e4-47f0-bdd8-087ca188b814` / B `61a56cca-9a24-4abb-b20f-81d73c7d53c3` 均READY终态后登记原生guard并正式派发；实际正式turn_context与原生agent证据确认 `codex / xingchiapi/gpt-6.1-sol / xhigh`，无嵌套。原始派发并发4/6，收口重入5/6，未超限；两贡献事项882/883均Done，无重试/needs_you。
- **A NO_NEW_FINDING**：fingerprint=null，不登记空指纹。工作区技能部署在第二个目标读取或rename失败后保留各文件完整字节，排队的真实session.prepare及普通重试恢复全部模板；LF/CRLF、BOM/中文、AGENTS区外文本、自有技能/笔记、会话身份、重复部署mtime和独立冷读均保全。8组16个业务PID，230 PASS / 0 FAIL / 0 SKIP / 0最终fixtureErrors；原技能专项95 PASS / 0 FAIL，计数分列。仅此已测边界无新增，不宣称跨文件事务原子性。

| fingerprint | 状态 | Issue | 证据与边界 |
| --- | --- | --- | --- |
| `local-chat-regenerate-display-branch-not-persisted` | REPORTED / P2 | [#323](https://github.com/qianxi-00/dsh-paper-workbench/issues/323) | 独立兼容页本地聊天重新生成仅截断显示，后端恢复旧上下文并向旧chat.json追加。Q1/A1/Q2/A2重生成首轮后显示Q1/A3，磁盘与重开仍为六条，后续模型输入含旧A1/A2；仅一轮/末轮亦复现。完整未改应用+真实AI/SSE/API/store/磁盘与新PID冷读，31 PASS / 17 FAIL / 0 SKIP / 0最终fixtureErrors，exit1检出不一致；原阅读器专项216 PASS / 0 FAIL。模型为合成流，未验证真实宿主。 |

- **B 调用链与验收**：app.js:2004/2017/2018 regenerate经sendChat；:1895未传分支替换意图；ai.js:1864仅一条输入时接回旧历史，:1926/1949/1974/1975始终读旧列表追加；app.js:2335从chat.get重开。验收需覆盖仅一轮/末轮/早期轮、当次及后续模型输入、API/磁盘/同新PID重开一致，保全普通追加、邻篇、失败回答/未保存提示、重试与宿主原生契约。
- **最终去重**：2026-12-12T13:49:22Z刷新129业务Issue（55OPEN、66个CLOSED+fixed-in-dev、0needs-human）、193全状态PR、126评论及dev/agent-loop-memory两份完整ledger与LESSONS，含#78七项/#87。精确fingerprint无匹配，v4 dedupe duplicate=false；#301A/PR306是读取失败覆盖历史，本项全读写/模型成功；#189为清空跨篇回包，#145/#318为订阅/列表，#320为高亮重叠删除，#137/PR321为翻译任务，均不同根因。Leader唯一建单#323并核对正文/bug标签/OPEN。
- **证据核验**：A/B源码各263/263 Git blob与固定SHA原始对象逐路径重算相符，前后差异0；Leader独立复核实际正式turn_context。证据根 `C:/Users/15146/loop/dsh-paper-workbench/open-20261212T133035Z`，各路少量探针/结果/暖冷日志与<=40行报告，Leader核验见leader-evidence-check.json。A命令node a/run.mjs；B依次node b/prepare.mjs、node b/probe.mjs。业务公网调用0，所有数据隔离，无真实用户数据；首次路径与假宿主夹具错误已修正重跑，不计产品缺陷。
- **日更与未测**：上次账本PR#319于2026-12-12T12:34:35Z合入dev，未满24h，不另建汇总PR。未测真实浏览器/DSH/模型、真实工作区/用户PDF/OCR/Vault、实际HTTP鉴权、跨进程/多页同时写、物理权限/崩溃断电、安装器fallback、文档缓存、外置DB、其他OS/Node或完整npm/CI；不宣称本项已修复。

## Open169 · 2026-12-12T14:30Z · dev@7502a0943d39c483effcc6438dfb249ce16b048d

- **固定基线与派发**：tree `3788fe82bb00f235742bf111590564e1eee369a8`。Leader事项886；A/B均由open-a/open-b专属Bot新chat执行，正式turn_context为codex / xingchiapi/gpt-6.1-sol / xhigh，无嵌套subagent；发布工作仍归Close164原会话。
- **A — NO_NEW_FINDING**：服务端任务日志SQLite/JSON隔离检查102 PASS/0 FAIL，加既有专项239 PASS/0 FAIL，合计341/0；6个阶段PID独立，45个固定SHA源码/依赖blob前/后/final均0 mismatch。复核六份阶段读回及去重文件一致。原result.json保留INCOMPLETE：仅因同目录二次调用被probe.mjs:39:12以“Use a fresh evidence directory for a rerun”拒绝；本次未重跑，也未把该命令记作通过。结论仅覆盖已测本地持久化/清空/恢复契约，不创建Issue。
- **B — NO_NEW_FINDING**：8种阅读模式保存/重开为96 PASS、26个已知失败、0新增；26项均与仍开放#156的fingerprint `reader-session-throttle-replays-first-page-patch`一致，根因同为app.js的saveSessionSoon定时器重放首补丁。独立广域reader回归只打印217 PASS/0 FAIL，60000ms限制下exit=null且无原始退出信号，仍未验证，不宣称通过。
- **全状态去重**：15:10Z受控GitHub刷新为323条Issue API记录（130业务Issue：55 OPEN、67 CLOSED+fixed-in-dev、0 needs-human）及193 PR；5个开放PR均指向main。两路此前全正文核对126条评论、全状态Issue/PR、两分支ledger与LESSONS；#78七项及#87复核。dev和agent/loop-memory两分支的ledger/LESSONS四份文件均与冻结快照逐字节相同。无新候选/fingerprint，不建Issue；未宣称任何已修复。
- **账本日更与边界**：上次汇总PR #319于2026-12-12T12:34:35Z合入，距离本轮不足24h，仅更新滚动分支，不另提日更PR。证据位于 `C:/Users/15146/loop/dsh-paper-workbench/open169/{a,b,final}`。未测真实DSH/浏览器视觉、真实PDF/模型/云、物理断电与长期跨进程竞争；未运行完整npm test。

<!-- loop-open:open-20261212T153110Z -->

## Open170 · 2026-12-12T15:30Z · dev@7502a0943d39c483effcc6438dfb249ce16b048d

- **终态与固定基线**：双路 NO_NEW_FINDING（限所测范围），fingerprint=null；不登记空指纹、不建Issue。tree `3788fe82bb00f235742bf111590564e1eee369a8`；最终15:51:23Z刷新dev未漂移。Leader事项890，贡献A892/B891均done。
- **派发与守卫**：专属open-a chat `d2de74dc-3121-4651-8d87-4e30e3f3ba28`、open-b chat `19173517-8ca8-4b8a-83de-45a4a1e18846`，预检原生READY/done后才发正式question；Leader独立点读两路正式turn_context，均codex / xingchiapi/gpt-6.1-sol / xhigh。仅真实launch身份登记，最高观测5/6，无嵌套subagent/裸worker/例行needs_you；两路已精确释放守卫、原生done。初始未知默认终端由其Close负责人核闲置后正常关闭并保留工作区，守卫随后通过。
- **A · 历史/UI原子发布恢复**：原createApi→history.record/remove/clear、ui.set→共享串行队列→store→writeFileAtomic→真实ui.json；四入口各正常、临时写17字节、完整临时写未rename、rename完成未返回，16组，每组warm/cold/retry/final共64不同PID。提交前旧权威字节、提交后新值及重试一致，残留临时文件未被采纳；保全书目字段、会话选择/宽度、阅读偏好及邻接合成文件。UI入口只静态核对，未动态点击。
- **A · 命令与证据**：a/下node prepare.mjs、node --check probe.mjs、node probe.mjs、node review.mjs；568 PASS/0 FAIL/0 SKIP/0最终fixtureErrors，另64/64进程退出码检查（12次主动exit86、其余52次exit0），包装器exit0；原test-browse-history另16/0、exit0。43/43执行源码blob导出/前后及Leader复算一致。准备与审计工具参数/快照假设错误已更正并保留preparation-errors.txt；业务探针首跑通过，未重复累计。
- **B · 回收站部分删除与重试**：真实createApi/store、原app DOM/VM按钮，SQLite/JSON各暖态22/0与独立冷进程23/0，合计90 PASS/0 FAIL/0 SKIP/0最终fixtureErrors，四子进程exit0。受控部分目录操作失败后，UI重开、待删稳定身份、禁止恢复、同路径重试、备份排除与邻篇保全通过；node run.mjs，原trash-purge专项另18/18、exit0。143/143导出源码blob前后及Leader复算一致。路径/PDF页数等夹具问题已更正，原失败日志保留，仅计最终结果。
- **去重与记忆**：最终全分页323记录=130业务Issue（55 OPEN/75 CLOSED，其中67 CLOSED+fixed-in-dev，0 needs-human）+193全状态PR，126评论；5开放PR全指向main。两分支完整ledger/LESSONS四份原字节均与冻结一致。#78七项/#87/#122及相关#109/#126/#156/#172/#264、PR234，#185/PR298、#171/PR261、#39/PR48、#124/PR139均复核；已知#156/#320/#323不重报。本轮补充不同退出窗口/冷读与既有修复行为验证，无新根因。LESSONS L-015 Seen4已晋升AGENTS，不重复提案。
- **边界与日更**：证据根`C:/Users/15146/loop/dsh-paper-workbench/open170`，两路少量原件及leader-evidence-check.json/leader-model-audit.json；Node24.20.0/Windows、合成隔离数据、业务公网调用0。未测真实DSH/浏览器视觉/用户文库/PDF/OCR/模型、物理断电/介质故障、跨进程写互斥、PG/MySQL、其他OS/Node及完整npm/CI；主动退出不等于物理断电。上次账本PR#319于2026-12-12T12:34:35Z合入，未满24h，仅追加agent/loop-memory，不另提日更PR。

## Open171 — 2026-12-12T16:30Z — dev 7502a0943d39c483effcc6438dfb249ce16b048d

- **终态与基线**：A=NO_NEW_FINDING/fingerprint=null，B=NEW_FINDING；Leader唯一建单[#325](https://github.com/qianxi-00/dsh-paper-workbench/issues/325)，P2，`prompts-import-replace-invalid-template-leaf-clears-saved-value`，v4已关联登记。固定tree `3788fe82bb00f235742bf111590564e1eee369a8`；16:47:19Z刷新dev未漂移。父事项894，贡献A896/B895均已交付。
- **派发与身份**：open-a专属新chat `d4a924d8-5d16-4b69-bd1b-b1d4947b965b`，open-b `2a962d2a-93df-4286-ae53-7a30f60a3c5b`；预检READY/native done后正式question。Leader点读两路正式turn_context，均codex / `xingchiapi/gpt-6.1-sol` / xhigh；精确launch身份登记，最高6/6，无子代理或裸worker。两贡献done、两路原生done并精确释放守卫；Leader自身待本轮收口释放。
- **A范围与证据**：三模式PDF后台任务的独立ID/autoFit/minFontSize、正常幂等、桥失败后新ID重试、all暂停后冷读不自动续跑、running断点新PID各恢复一次与第三PID零重放。原API→zhpdf-jobs→zhpdf→store/db；仅内存替换doc.getDoc/pdf.callTool外部边界，PDF为合成字节。SQLite/JSON各warm52+paused-cold30+running-seed5+resume-cold34+final-cold61，共364 PASS/0 FAIL/0 SKIP/0最终fixtureErrors，10业务PID及wrapper exit0，业务网络0。
- **A命令/保全**：`node a/probe.mjs run`；任务ID、模式、参数、API/磁盘/产物、源PDF字节、译文键与邻篇笔记一致。首跑360P/4F为writeNotes对象协议夹具偏差，原件fixture-first-result.json保留；更正后以上最终结果不重复累计。43/43执行blob前后及Leader复算匹配固定SHA。#114/#124/#137/#195/#203/#245/#264等已有不同任务/恢复问题不重报。
- **B唯一问题**：原提示词“导出JSON”→只将`prompts.quick.guide`改为数字17→原“导入JSON”选择replace并确认；成功toast、ok=true/warnings=[]，已保存非空模板却变空，API/磁盘/再下载/重开/独立PID一致，预览退回默认。null/boolean/object/array同类；merge对照保留原模板。仅明确replace且模板叶子非string时丢该模板，非合法导出包自行损坏或全部配置丢失。
- **B根因与验收**：app.js:7045→6570/6581→index.js:2101/2108/2113→store.js:219/225，UI:6589成功；prompts.js:1796仅验分组对象，1802/1806归一化完整替换，673/678/684将非string叶子转空；违反docs/v9-prompts-api.md:238-242字段类型错误零写入契约。验收所有已知模板叶子类型、含字段路径中文错误/整包零写、五种类型与merge/replace、合法空串/往返/重试、兄弟配置及UI/API/磁盘/下载/预览/冷读一致。
- **B命令/结果**：`node b/prepare.mjs --export` exit0，`node b/probe.mjs run`四业务PID各exit1，`node b/fresh.mjs` exit0；sqlite/json环境各暖22P/10F+冷4P/2F，共52 PASS/24 FAIL/0 SKIP/0最终fixtureErrors，24红为同根。两环境实际同一JSON配置文件，不扩称两DB持久路径。原source/scripts/test-prompts.mjs另12P/0F、exit0；末次shell附摘要exit0不代表业务通过。
- **B对照/原件**：合法Unicode往返、merge术语覆盖/兄弟保全、非法JSON/格式/未来版本/分组对象拒绝原字节保全、预览零写与健康重试正常，网络0。首轮file URL当路径导致业务加载前ENOENT，priorAttempt保留4个夹具错误，更正后0最终fixtureErrors。44/44执行blob导出/前后/Leader复算相同。原app及DOM/VM→原createApi/prompts/store，隔离config.json；真实浏览器不在此口径。
- **全量去重与记忆**：建单前全分页324记录=130业务Issue（55OPEN/75CLOSED，67 CLOSED+fixed-in-dev，0 needs-human）、194全状态PR、126评论；6开放PR中324→dev、其余5→main。两分支完整ledger/LESSONS四份原字节与固定快照相同，#78七项/#87/既有不复现项复核。B不同于#121/#122论文导入、#245局部reset草稿、#258迟到预览、#312预设词条、#131/#186读写故障、#323/PR324聊天分支；建单读回OPEN/bug，唯一新指纹。L-015 Seen4已晋升AGENTS，不重复提案。
- **证据与边界**：根`C:/Users/15146/loop/dsh-paper-workbench/open171/{a,b}`，少量probe/result/report/阶段日志及dedupe/fresh/runtime原件；Leader另存scratch的a/b-check与final-review。Windows/Node24.20.0，合成隔离数据；未改业务源码/运行完整npm或CI。未验真DSH/浏览器视觉、原PDF/PyMuPDF排版/模型/OCR、真实用户库、外部DB、多宿主/热重载、其他OS/Node、物理断电/介质故障；主动进程退出不等于断电。
- **日更与后续**：账本PR#319于2026-12-12T12:34:35Z合入，未满24h，只追加`agent/loop-memory`并普通push读回；不另提日更PR。Issue325进入常规Close队列，未接管Release854或323/PR324。

<!-- loop-open:open-20261212T1730Z -->

## Open172 · 2026-12-13 01:30 +08 · 双路无新增

- **终态与基线**：A/B均为`NO_NEW_FINDING`、fingerprint=null；不登记空指纹、不建Issue。冻结`dev@7502a0943d39c483effcc6438dfb249ce16b048d`，tree `3788fe82bb00f235742bf111590564e1eee369a8`；17:46:14Z刷新dev未漂移。父事项900，贡献901/902均done。
- **派发与身份**：专属open-a新chat `13d574d2-2421-435a-a85f-0322cab17fbd`、open-b新chat `bd2980e6-c037-49fe-a389-e351ca785057`，原生READY/done后正式question；Leader独立点读两路预检及正式turn_context，均codex / `xingchiapi/gpt-6.1-sol` / xhigh。按真实launch身份登记，最高6/6，无嵌套subagent或裸worker。两路原生done并精确释放各自guard；两个无agent巡检工作区自动附带的PS终端经screen核实仅提示符后正常关闭，恢复Leader守卫，保留工作区。
- **源码一致性**：A工作区`open172-a-readonly`、B工作区`open172-b-inspect`均位于`C:/Users/15146/orca/workspaces/dsh-paper-workbench/`。各自执行前后265/265 tracked原始blob匹配固定tree；Leader再次独立逐文件重算265/265 Git SHA1，差异0，HEAD/tree一致、工作区及主仓tracked状态干净。
- **A范围与结果**：原createApi→vault.upsert/vault.read→Obsidian/store，LF及BOM+CRLF各7组，正常保存、copyFile EIO、临时writeFile ENOSPC、目标rename EACCES、备份后/临时写后/发布后主动exit86。每组seed/act/cold/retry/final，70个业务进程，64次exit0与6次设计exit86。定向876 PASS/0 FAIL/0 SKIP/0 fixtureErrors（806业务断言+70退出检查）；原`node scripts/test-obsidian.mjs`另25 PASS/0 FAIL/exit0，不重复累计。
- **A行为与边界**：发布前失败或退出保留旧权威卡片，发布后退出冷读新值，重试幂等；未知frontmatter、注释、正文、换行、备份前像、源PDF合成字节、邻卡与配置保全。copyFile失败发生在真正复制前，未覆盖部分覆盖旧备份；未检验临时文件自动清理、同进程故障排队恢复或跨进程并写。Markdown/JSON元信息路径，不扩称SQLite/JSON双引擎验证。源码lib/index.js:1900/1921/1922、lib/obsidian.js:458/485/489/493/494/503/537/563；命令`node C:/Users/15146/AppData/Local/Temp/open172-a-probe/probe.mjs run`。
- **B范围与结果**：原完整app DOM/VM按钮→真实createApi→generateAcademicExport/store/doc/db，审稿/Rebuttal/Marp三模板，单份研读笔记与独立富标注、笔记/标注开关、预览/复制/下载逐字一致、MIME/文件名、模板迟到/切篇守卫、失败重试及源/邻篇保全。SQLite/JSON各独立暖/冷PID36 PASS，共144 PASS/0 FAIL/0 SKIP/0 fixtureErrors，四业务进程及wrapper exit0；原`node scripts/test-v2-ui.mjs`另31 PASS/0 FAIL/exit0。下载Blob/剪贴板接收端为平台夹具。
- **B命令与去重**：`node C:/Users/15146/AppData/Local/Temp/open172-b-verify/prepare.mjs`（内部probe warm/cold）、`suite.mjs`、`dedupe.mjs`及`prepare.mjs verify`均exit0。源码assets/app/app.js:12366/12398、lib/index.js:2784、lib/explain.js:1834/2048/2074/2082/2085/2091，对照docs/guide.md:17与README.md:23。导出读取异常线索与#114/B根因/用户结果相同，不另报；#45共享catch、#291两类标注二选一、#233/B笔记等级、#160/B下载降级均排除，不以正常用例通过声称旧单已修。
- **全状态去重与记忆**：末次131业务Issue=56 OPEN/75 CLOSED，其中67 CLOSED+fixed-in-dev、0 needs-human；6开放PR含#324→dev及5个dependabot→main。A另读194全状态PR和#87四评论；两分支完整ledger/LESSONS均读取，含#78七项/#87/#323/#325。A既有#22/PR24首次并发、#179跨来源同题、#238读失败建卡及Open166已测边界不重报；本轮无新根因或修复声明。L-015 Seen4已有晋升记录，具体严格读改写/partial规则保存在memory分支AGENTS，当前dev根文档已摘要化；本轮未重复创建晋升提案。
- **日更与证据**：上次账本PR[#319](https://github.com/qianxi-00/dsh-paper-workbench/pull/319)于2026-12-12T12:34:35Z合入，不满24h，仅追加`agent/loop-memory`，不另提日更PR。轻量原件根`C:/Users/15146/loop/dsh-paper-workbench/open-172`，a/b-result.txt、a-result.json、model-audit.json、leader-review.json、final-facts.json；B机器可运行探针/原始结果在上述TEMP根，无封卷归档。没有接管Release854或#323/PR324。
- **未测边界**：Windows/Node24.20.0、合成隔离数据、业务网络0；未测真实DSH/浏览器视觉/Obsidian/下载与剪贴板、用户文库、真实PDF抽取、模型/OCR、PG/MySQL、其他OS/Node、跨进程写互斥、物理权限/介质故障/断电或完整npm/CI。主动进程退出不等于物理断电。


<!-- loop-open:open-20261212T183038Z -->

## Open173 · 2026-12-13 02:30 +08 · 英文目标自检误报

| 指纹 (`fingerprint`) | 状态 | 关联 | 摘要与边界 | 更新日期 |
| --- | --- | --- | --- | --- |
| `review-static-english-left-flags-supported-english-target` | REPORTED | [#327](https://github.com/qianxi-00/dsh-paper-workbench/issues/327) | P2：English目标正常生成译文后，静态自检仍按ASCII比例报残留英文；错误结果在SQLite/JSON及独立进程中保存和重现。 | 2026-12-13 |

- **基线与派发**：冻结 `dev@7502a0943d39c483effcc6438dfb249ce16b048d`，tree `3788fe82bb00f235742bf111590564e1eee369a8`；父事项905。专属open-a新chat `3d504b3b-172c-476b-ac94-5751fd0ae9b7` / 贡献906、open-b新chat `39821d7d-d764-4e20-8327-5d24571b4499` / 贡献907；两路READY且原生done后正式question，正式turn_context均codex / xingchiapi/gpt-6.1-sol / xhigh，无subagent/裸worker。登记峰值5/6，贡献均done且原生read=done，真实guard已释放；仅Leader继续建单/账本。
- **A · NO_NEW_FINDING**：fingerprint=null。兼容会话附件写文件→提交chats.json的正常、读取EIO、文件部分写ENOSPC、登记部分写ENOSPC、rename EACCES、文件后退出、发布后退出7组；每组seed/act/cold/retry/final，35业务PID（33正常exit0、2设计exit86）。定向400P/0F/0S/0最终fixtureErrors（365业务断言+35退出检查），原test-conv另73P/0F/exit0；跨模块6个并发同名上传均保全。发布前失败冷读旧清单，发布后退出冷读完整新附件，普通重试成功，邻会话及既有文件原字节保全。
- **A边界/证据**：未登记文件可在部分写/登记失败/发布前退出后保留，冷读不采纳，重试另名保存；不声明自动清理或跨文件原子性。源码index.js:3071/3080、paper-context.js:248、store.js:1521/1538/1641/1656/1665；命令 `node a/prepare.mjs`、`node a/probe.mjs run`、`node a/probe.mjs suite`、`node a/prepare.mjs --verify`。原专项初次因缺conversation-read-errors.mjs退出1，补固定blob后73P，首次63P不重复累计。#109读取失败、#280附件移除、#318旧列表选择、#301B整体范围及Open162容量已有登记，不重报。
- **B · NEW_FINDING → #327**：原设置English保存→真实翻译入口合成模型生成两段英文target=en→重开→原“译文自检”按钮，均生成english-left/warn，“译文里英文占比过高，可能没有真正翻译”，提示2处可疑。review.get持久报告及独立PID重读/重检仍误报。完整未改app与原DOM/VM平台夹具→真实API/store/SQLite及JSON，仅模型transport合成；四进程均exit1代表检出缺陷。每引擎暖17P/2F、冷7P/2F，合计48P/8F/0S/0最终fixtureErrors；8红为同根的UI/持久观测。原test-review另30P/0F、test-prompts另12P/0F，均exit0。
- **B根因/对照**：review.js:65按ASCII比例、108/109无条件english-left；439读trans后452仅向staticIssues传entries，未传目标语言。app.js:4943→9821/9833/9837、index.js:2634/2641为真实调用链；docs/v9-prompts-api.md:113/118明确支持en，122说明zh仅兼容键，guide.md:27公开设置。日文正常、中文下英文残留报2条且正常中文无误报，源doc/译文保全，自检模型调用0。先前切语言缓存观察符合v2复用契约，不报第二项；准备期protocol遗漏/过早读设置文档/旧合成目录/字段顺序夹具问题已修正并保留旧日志。
- **B验收/范围**：英文正常译文UI/API/保存/冷重检不报english-left，保留中文残留及其他静态规则；明确已存译文语言与当前设置不同时的语义，覆盖别名、旧数据与static/both模式。区别#78/E旧入口缺失、#103/B切篇自检busy、#87标注串篇；#294仅夹具文本相关。未宣称实际修复或整模块验收。
- **防重与身份**：最终2026-12-12T18:51:30Z全量131业务Issue（56OPEN/75CLOSED，67CLOSED+fixed-in-dev、0needs-human）、195全状态PR、126评论，含#78七项/#87及双支完整ledger/LESSONS；指纹与同根因无匹配。开放PR#324为聊天分支、#326为prod→main，另5个dependabot；v4首次dedupe=false，建唯一Issue327后再次dedupe=true保留既有entry（issue=null，不覆盖），以GitHub/本账本为关联真相。Leader独立重算A45/45、B50/50原始Git blob与冻结SHA一致、0差异；未代跑业务测试。
- **日更/记忆**：最近日更PR#319于2026-12-12T12:34:35Z合入，未满24h，仅追加agent/loop-memory并普通push读回。L-015 Seen4已Graduated，当前dev根AGENTS含严格读取/partial规则，无重复晋升单；本轮不接管Release或#323开发/QA。
- **轻量原件/未测**：根 `C:/Users/15146/loop/dsh-paper-workbench/open-173`，a/probe、result、verification及b/review-probe.mjs、run-review.mjs、fixture.mjs、review-result.json、review暖冷日志/JSON、source-check、dedupe-result、report.txt；Leader两份source verification、final-github/final-dedupe及issue原件。B命令 `node b/prepare.mjs`、`node b/run-review.mjs`（末次--skip-suites，原专项日志保留）。Windows/Node24.20.0、隔离合成数据；未验真实DSH/浏览器视觉与输入、HTTP附件上传、真实模型/OCR/用户库、物理权限/断电、跨进程并写、附件自动清理、PG/MySQL、其他OS/Node或完整npm/CI；主动exit86不等同断电。

### Open174 · 2026-12-12T19:30Z（Asia/Shanghai 12-13 03:30）
- **固定基线/身份**：SHA `9278ec35bfd1cd0da720d6a77cdee8ecd3311f3b`，tree `8d46923bd5653c635e11de6f41e6718264280dae`；Leader c61ad4c1-b8a5-4f62-8f94-2b0bffbd8451，A fb9b0db7-9c8e-4cdc-b874-9b98547cc84c，B 1a2572a1-e587-4ed6-b37c-10cbc3b4931e。两专属Bot新chat先READY done再正式question，预检和正式turn_context均codex/xingchiapi/gpt-6.1-sol/xhigh，无嵌套subagent；原生session守卫峰值5/6。另一QA附带普通终端使初次guard延期，由该执行者处理后重验通过，未越过守卫。
- **A · NO_NEW_FINDING**：配置原子发布、失败恢复与冷启动状态一致性；真实settings.get/settings.set→store共享队列→config.json。正常、临时写19字节后ENOSPC、rename EACCES、部分/完整临时写后exit86、发布后exit86、失败后无关保存七组，每组seed/act/cold/retry/final独立进程。提交前旧值保全、提交后冷读新值、失败草稿不混入后续保存、邻文件原字节保全均通过；不据此排除#186首次读取失败。
- **A证据**：`node a/prepare.mjs`、`node --check a/probe.mjs`、`node a/probe.mjs run`为262P/0F/0S/0fixtureErrors（227业务断言+35退出检查）；35业务进程32×exit0/3×设计exit86；`node a/review.mjs`另16P/0F，`node a/probe.mjs suite`原配置专项另18P/0F、exit0。网络0；原始26文件blob与固定SHA一致，Leader独立26/26逐字相同。首次audit Windows ESM路径错误在业务加载前退出，修正记录保留；fingerprint=null不登记空指纹。
- **B · NEW_FINDING → [#330](https://github.com/qianxi-00/dsh-paper-workbench/issues/330)**：fingerprint=`quick-subscribe-overlapping-additions-replace-stale-topic-list`，P2。已有math.CO，在在线检索学科导航交叠添加cs.AI/cs.CL，两次settings.get先读同一配置，仅在夹具延后提交真实settings.set，后端仍串行；两次成功提示后正序仅math.CO/cs.CL、反序仅math.CO/cs.AI，UI/API/磁盘与独立冷PID/有效Feed解析一致缺先前成功新增。未观察论文内容丢失。
- **B根因/对照**：app.js:8376–8378读旧items，8393–8403回写整表并报成功，8641–8652入口无保存中保护；index.js:1176/1223–1249已串行但显式items整体替换，store.js:220–229不能恢复前端新增意图。串行不同方向、交叠重复同方向通过；原订阅/关键词、全局关键词、来源保全。不同于#8/PR82后端局部patch（原18项仍通过）、#204编辑删除前项旧索引、#301B/PR310会话paperIds整表、#137/PR321停用筛选。
- **B证据/验收**：`node b/run.mjs`→warm40P/8F、cold3P/2F、原test-config-concurrency18P/0F，共61P/10F/0S/0最终fixtureErrors；warm/cold/wrapper exit1、原专项exit0，10红同一根因。完整未改app+原仓DOM/VM+真实隔离API/store，44文件运行前后blob一致，Leader独立44/44逐字核对；app blob985a5cf4a46782ffd938ee130660eb375987c2d7。验收应在最新状态应用添加意图或串行该入口完整读改写，覆盖两种顺序、同/不同方向、失败重试、旧字段/冷读/Feed保全，不改变显式整表替换契约。首轮state.view夹具定位失败及中间33P/4F不累计最终覆盖。
- **最终去重/建单**：2026-12-12T19:47Z全分页133业务Issue（57OPEN/76CLOSED，68CLOSED+fixed-in-dev、0needs-human）、196全状态PR、126评论；含#78七项/#87、已知不复现/INCOMPLETE及双分支四份完整ledger/LESSONS，末次raw字节与固定快照一致。精确指纹/同入口无命中，近邻#105/#208/#327/#329及PR328/326排除；仅创建#330，OPEN/bug、正文逐字回读一致，v4 duplicate=false且issue=330。A/B贡献914/913均done并各自释放原生守卫。
- **日更/教训**：最近账本汇总PR#319于2026-12-12T12:34:35Z合入，未满24h；本轮仅追加agent/loop-memory，下一门槛2026-12-13T12:34:35Z（20:34:35+08）。L-015 Seen4已有晋升记录，本轮不重复提案；当前根文档为摘要化版本，未据历史文字声称所有原逐条规则仍在。历史账本原字节前缀保全，普通快进push后远端原始blob读回核对。
- **轻量原件/未测**：根`C:/Users/15146/loop/dsh-paper-workbench/open174/`，a/probe、result、provenance、source-check、review-result、suite-result与REPORT.txt；b/probe、run、warm/cold-result、run-result、warm/cold/original-config日志与REPORT.md；Leader source-check/final-github/final-dedupe、Issue正文与回读、v4-dedupe和本轮账本摘要。未验真实DSH/浏览器、用户库/凭据、公网arXiv/OpenAlex、模型/OCR、真实OS满盘/权限/断电、跨进程并写、PG/MySQL、其他OS/Node或完整npm/CI；主动exit86不是断电。配置使用JSON文件路径，环境DB设置不代表多后端验收；未发布tmp可残留且冷读不采纳，未宣称自动清理或任何业务修复完成。

## Open175 · 2026-12-13 04:30 +08 · 无新增，补充既有设置覆盖证据

- **终态与基线**：两路 `NO_NEW_FINDING`、fingerprint=null，不登记空指纹、不建新 Issue。固定 `dev@9278ec35bfd1cd0da720d6a77cdee8ecd3311f3b`，tree `8d46923bd5653c635e11de6f41e6718264280dae`；父事项918，贡献919/920已done。
- **派发与身份**：专属open-a新chat `50e531fe-6d6c-4557-8997-54b35d6900fe`、open-b新chat `7b15d48e-5bed-4b5b-9313-338e0be4570e`，各自原生READY/done后正式question；预检与正式turn_context均codex / `xingchiapi/gpt-6.1-sol` / xhigh，无嵌套或裸worker。各自释放真实guard，Leader按本轮唯一身份收口。
- **源码一致性**：独立工作区 `C:/Users/15146/orca/workspaces/dsh-paper-workbench/open175-a-9278ec35` 与 `open175-b-readonly`；两路相关43个原始blob探针前后匹配，Leader另对两工作区全部tracked原始文件核算Git blob并核HEAD。主仓与专属工作区tracked干净；自动附带的空PS终端经screen核实仅提示符后正常关闭，保留工作区。
- **A范围与结果**：原 `createApi.studyNotes.save/delete/clear/list → store → db-backend → db.js` 真实临时SQLite/JSON。正常双笔记与邻篇、第二条正文为空整批拒绝；SQLite规则分别拒绝第二条保存/删除/清空，JSON保存临时写ENOSPC和保存/删除/清空rename EACCES，均暖冷保全；解除后无关提交不发布失败候选，普通重试成功。139 PASS / 0 FAIL / 0 SKIP / 0 fixtureErrors（含18冷进程exit检查，其余121行为断言），wrapper与20业务进程exit0。
- **A命令与定位**：`node C:/Users/15146/AppData/Local/Temp/open175-a/probe.mjs run`；`lib/index.js:2742/2748/2758/2766`、`lib/store.js:1204/1210/1218/1226`、`lib/db-backend.js:1197`、`lib/db.js:233/390/409/501/725/757/1149/1195/1206/1214`。#41/PR47事务发布已修复不重报；不据此宣称#183/#203或所有时序已解决。
- **B范围与观察**：完整未改app DOM/VM真实齿轮→存储方式change→保存click，原createApi/store及临时config.json；首次settings.get已成功读盘、仅暂缓回包，用户只把link改copy保存却提示成功并清空Python、重置network/订阅/关键词，API/磁盘/新PID一致。等加载再保存的两个对照均保全。定向28 PASS / 5 FAIL / 0 SKIP / 0 fixtureErrors、exit1；原 `node scripts/test-config-concurrency.mjs` 另18 PASS / 0 FAIL、exit0。
- **B去重与补证**：按同用户结果归入仍开放#186A，不声称与后端读取失败同根因；原fingerprint `settings-config-read-failure-caches-defaults-and-overwrites-saved-config` 经v4 dedupe返回duplicate=true。Leader补充 https://github.com/qianxi-00/dsh-paper-workbench/issues/186#issuecomment-7659512225 并读回逐字核对。验收须另覆盖首次成功回包未交付时的默认整表提交，不能仅修后端错误路径；#8/#131/#161/#330保留原单。
- **B命令与定位**：`node C:/Users/15146/AppData/Local/Temp/open175-b-probe/probe.mjs`；`assets/app/app.js:7109/7137/7170/7293/7304/8153/8161/8162/8168/8173/8230`、`lib/index.js:1170/1172`、`lib/store.js:201/204/220/225`；探针5个失败为同一覆盖结果的字段和冷读观测，不是夹具异常。
- **全状态防重**：刷新134业务Issue=58OPEN/76CLOSED，68CLOSED+fixed-in-dev、0needs-human；6开放PR=#328→dev与5Dependabot→main；含#78七项/#87及评论、近期#327/#330和closed+fixed-in-dev #323。读取dev与agent/loop-memory双支ledger/LESSONS；L-015 Seen4已晋升AGENTS §4，不重复提案。上次账本PR319于2026-12-12T12:34:35Z合入，未满24h，本轮只追加滚动分支。
- **证据与边界**：A少量脚本/日志在 `C:/Users/15146/AppData/Local/Temp/open175-a/`，B在 `C:/Users/15146/AppData/Local/Temp/open175-b-probe/`，摘要在Leader本轮chat-scratch；业务网络尝试0，未操作真实文库。SQLite语句规则与JSON调用边界故障不等于介质故障；B平台为DOM/VM，A未走页面/HTTP。未测真实DSH/浏览器、物理权限/崩溃断电、跨进程并写、PG/MySQL、其他OS/Node、真实模型/OCR/Vault及完整npm/CI；不扩大通过声明。


## 2026-12-13 05:53 +08 Open176 · 1 NEW_FINDING / 1 NO_NEW_FINDING / Issue #333

- **固定基线与调度**：`dev@ae7dfeaec4bb50cc595c7f343eb12d95d85c8096`，tree `dc40b68e78bb6d18f913b739e53f44a75e36cdbe`；双支记忆冻结于该dev与`agent/loop-memory@432e74ad252ab7c99bd7d198ffb76438951d6c5d`。A=`96e87e8b-68e4-41de-a718-05a7cc06c2a0`、B=`4ecae9ae-e803-441c-8acb-1e54742d4673`，各在专属Bot新chat；READY和正式turn_context均实核codex / xingchiapi/gpt-6.1-sol / xhigh，无subagent。guard峰值5/6；只关闭screen仅PS提示符的自动首终端后重验通过，未触碰Close175原QA或后续执行任务。
- **唯一新单A**：[Issue #333](https://github.com/qianxi-00/dsh-paper-workbench/issues/333)，P2；fingerprint=`socks5-connect-error-before-connect-leaves-request-pending`，v4首次检查duplicate=false。SOCKS5/SOCKS5H代理TCP建连前ECONNREFUSED，socket约2ms已error/close，但proxyFetch在906–913ms、downloadPdf在1801/1808ms仍pending，超出180/1000ms超时；90ms主动abort也不结算。旧下载目的文件保全、无.tmp；各拒绝组另发独立direct请求均成功49字节，不声称原调用自动恢复。
- **A根因与证据**：`lib/net.js:499/521/527`只给空waiters存closedErr并pump，`:548/557`只有connect后才建立握手等待，建连前外层Promise缺reject路径；`:923`销毁已关闭socket不能补结算。动态链`downloadPdf→proxyFetch→sendSingleHop→openSocks5Tunnel`；`index.js:1786`仅静态核对search.import接线。`node C:/Users/15146/AppData/Local/Temp/open176-a/probe.mjs run`最终12组=6 PASS/6 FAIL/0 SKIP/0 fixtureErrors、runner exit1、12业务PID均正常退出；六红同一根因。原`test-net-proxy.mjs`另5 PASS/0 FAIL、exit0。正常SOCKS5获取/下载、HTTP拒绝及握手后关闭/超时/取消均通过；首次10组、第二轮11组不累计。准备期一条只读组合exit1且无输出，拆分exit0，原文保留，不算产品失败。
- **A去重与验收**：全状态Issue/评论/PR未发现同根因；#78七项中网络项为NO_PROXY IPv6，#34为Host解析，#12为OCR信号透传，#178为版面发布前取消检查，#193/#250B/#195B分别保留。Open94仅留此分支INCOMPLETE，本轮补齐独立正常/失败对照后首次建单；未续跑旧任务。验收须覆盖SOCKS5/5H建连前error/close/timeout/abort只结算一次、监听清理、正常与握手中取消/超时、下载旧文件保全和健康新请求。
- **B · NO_NEW_FINDING / fingerprint=null**：完整未改app.js原DOM/VM按钮→createApi→store→临时SQLite/JSON，回收站取消彻底删除零RPC、正常恢复原分组、B单次索引rename EACCES后失败提示且可重试、关闭重开与新应用打开、新PID读回；原身份/分组/页高亮/译文/笔记及邻篇字节保全。`node C:/Users/15146/AppData/Local/Temp/open176-b-restore/run.mjs`最终80 PASS/0 FAIL/0 SKIP/0 fixtureErrors，四业务PID和wrapper exit0；原`checkTrashRestoreConsistency`经`suite.mjs`另34 PASS/0 FAIL、exit0。首轮72P/2F因冷读预期未计正常重开lastReadPage更新updatedAt，修正仓外预期后80/0，保留原件，不计产品缺陷。
- **B范围与近邻**：`app.js:10025/10049/10057/10112`、`index.js:3015/3016`、`store.js:1384/1446/1468/1474/1476/1480`。#171/#39已登记索引失败边界，本轮有限失败重试通过不重报；#185/#124/#103/#129/#196、#78回收时间及#87标注串篇分别保留。不能据此声称回收站全模块或全部历史单已验。
- **Leader独立核对与全状态防重**：A/B各266/266原始Git blob均与固定SHA一致，HEAD/tree和git status干净；读取机器结果、完整探针与相关生产调用链，无重跑完整测试。末次刷新134业务Issue=57OPEN/77CLOSED（69CLOSED+fixed-in-dev）、0needs-human，132条全分页评论、7开放PR（331/332→dev及271–275→main），正文和相关近邻人工复核；#333建单后读回正文逐字一致。两分支ledger/LESSONS均读取；L-015 Seen4已晋升根AGENTS§4，无需重复提案。
- **账本与收口**：只追加固定滚动分支本文件，以原始Buffer保全历史换行，普通非force push并读回核验；上次日更PR319于`2026-12-12T12:34:35Z`合入，未满24h，不另提PR。A贡献929/B贡献930均Done、真实guard各自released且原生chat均done；父928在账本核验后完成，仅释放本轮结束槽位，不触碰其他claim/checkpoint/锁或工作区。
- **证据与未验边界**：A少量探针/result/原网络日志在`C:/Users/15146/AppData/Local/Temp/open176-a/`，B在`C:/Users/15146/AppData/Local/Temp/open176-b-restore/`（最终run-leERng，首轮run-ucmHCJ）；Leader摘要与去重在`C:/Users/15146/loop/dsh-paper-workbench/open176/`。业务公网0，仅合成本机服务和临时库。未测真实DSH/浏览器视觉及点击、真实文库/PDF/模型/OCR/Vault、HTTP鉴权、远端代理/TLS、PG/MySQL、跨进程并写、物理权限/介质/断电、其他OS/Node及完整npm/CI；本机受控错误与主动退出不替代这些验收。

## Open177 — 2026-12-13 06:30 +08（固定基线；无新增 Issue）

- **基线与调度**：`dev@e9ecef591767cbc30cb7cd39d290c1e5cf816149` / tree `26fd7d8bee547c6de8bd6efd478b2ff4da0cf95b`；Leader父937，A贡献938、B贡献939；两专属Bot新原生chat分别为`0f2803d4-9c91-4ad1-a8dc-af88e4774978`、`7acec619-5075-41cf-a4b9-6783e95cb730`，READY done后正式question；正式turn_context均核实codex / xingchiapi/gpt-6.1-sol / xhigh，无嵌套代理。按Orca sessionId守卫，本轮登记最高4/6；主仓后续移动不改变测试基线。
- **A · NO_NEW_FINDING / fingerprint=null**：批量版面CLI→真实store/pdf/PyMuPDF/layout/archive/doc/figures，合成两页hasText=true PDF；仅fetch传输与一次manifest rename为仓外夹具。normal、落盘jobId后合成SIGTERM事件、主动exit86、manifest单次EACCES、服务503五组；新PID --resume复用jobId无二次提交，--retry-failed显式恢复，第三PID免调用。`node C:/Users/15146/loop/dsh-paper-workbench/open177/a/probe.mjs`最终101 PASS/0 FAIL/0 SKIP/0 fixtureErrors，14业务PID退出码均符合预期，wrapper exit0；原`test-batch-layout.mjs`另1 PASS/0 FAIL。发布revision/hash、源与邻篇字节保全。
- **A边界与夹具**：`scripts/batch-layout.mjs:87/108/127/135/150/172/180/190/194`、`lib/layout.js:992/1010/1019/1182`。首轮合成notes缺paragraphKey，doc校验拒绝后探针读doc.json报ENOENT；保留fixture-first，改仓外输入后新目录完整重跑，仅计最终。清单失败仍exit1且旧manifest/partial保留，只证明新进程续跑；不声称同进程队列自愈。#7/#12/#124/#137/#178/#195/#203/#264均保留原单，不以本轮通过覆盖旧问题。
- **B · NO_NEW_FINDING / fingerprint=null**：完整未改app.js原导入控件→createApi/citations/store，原DOM/VM加文件选择及File.text时序夹具；空输入、显式仅题录、dryRun、A预览后改RIS草稿B、入口一次失败后重试、重复导入、文件A慢B快、编辑后旧失败、关闭重开旧成功、新PID冷读均符合契约。`node C:/Users/15146/loop/dsh-paper-workbench/open177/b/probe.mjs run --skip-suite`最终78 PASS/0 FAIL/0 SKIP/0 fixtureErrors，SQLite/JSON各warm31+cold8、四PID均exit0且业务networkAttempts=0；原`test-citations.mjs`另9 PASS/0 FAIL，未重复计入。
- **B边界与夹具**：`assets/app/app.js:11297/11308/11402/11519/11527/11553`、`lib/index.js:2824`、`lib/citations.js:2066/2132/2176/2211`、`lib/store.js:621`。初期同步断言内await导致业务加载前SyntaxError、错误引擎变量及db.engine读取均保留原件；最终用PB_DB_ENGINE及dbInfo().engine实核两环境。书目元信息共用JSON文件层，不扩称双DB存储。#296/PR307/L-I296为已修复归属对照；#222字段遗漏及#224/#235/#243/#250原单保持，不改结论。
- **Leader核对与全状态防重**：独立逐字节Git blob核对A266/266、B190/190固定源码0差异；读取机器结果、probe与生产调用链，未重跑完整测试。终态刷新135业务Issue=58OPEN/77CLOSED（69CLOSED+fixed-in-dev）、0needs-human，199全状态PR、132评论；7开放PR为#331→dev、#334→test与#271–275→main；双分支ledger/LESSONS、#78七项/#87及近期Open170–176均纳入。两路无新增候选，不占位指纹、不建Issue。L-015 Seen4已晋升根AGENTS§4，不重复提案。
- **账本与收口**：原始Buffer保全历史前缀，只追加本段到固定`agent/loop-memory`，普通非force push并远端读回核验。上次日更PR319于`2026-12-12T12:34:35Z`合入，未满24h不提新PR。A938/B939均Done、两原生chat均done且本人guard各自released；父937完成后仅精确释放本Leader槽位，不触碰其他claim/checkpoint/锁或工作区。
- **证据与未验**：少量probe/result/日志在`C:/Users/15146/loop/dsh-paper-workbench/open177/a/`与`b/`，Leader原始核验在父目录。业务公网0，仅随机临时库与合成PDF/传输。未验真实DSH/浏览器视觉/系统选择器、HTTP鉴权、用户库/PDF/Zotero/OCR/模型、扫描件/VL/已有版面替换、远端已接受而jobId未落盘窗口、并发写、真实权限/介质/断电、PG/MySQL、其他OS/Node及完整npm/CI；主动退出和合成SIGTERM不等于断电或OS信号投递。

## Open178 · 2026-12-12T23:30Z · dev@613be4a70aeb340c097512bb38c6fa94972bb58c

- **固定基线与派发**：tree `18cdacbb9a87e93685181c1b3ad2641618dc1eb6`；Leader事项944，专属A/B新chat `707a6523-73ba-46c4-8e62-4680386703e3` / `b80677bd-74e3-4c7d-822b-ef88e4369e38`，正式turn_context均独立核为codex / xingchiapi/gpt-6.1-sol / xhigh，无嵌套subagent。贡献946/945均done并正式reply，guard最高5/6；空闲qa334普通PS终端经screen核实后正常关闭，工作区保留。
- **唯一合并Issue [#337](https://github.com/qianxi-00/dsh-paper-workbench/issues/337)**：两项独立P2，分别修复/独立验收，当前均未修复；正文/OPEN/bug标签已读回一致，两个v4 fingerprint首次均duplicate=false并关联337。
- **A — NEW_FINDING / P2**：`clip-note-concurrent-append-loses-successful-reference`。真实clips.save对已有同noteTitle笔记并发追加截图，两请求均成功且返回同note.id，三张PNG保全，但后写覆盖前写Markdown/payload引用，SQLite/JSON独立冷读仍丢。仅延迟两次真实sidecar rename完成通知以稳定重叠，不替换读取或数据库；clips.js:154读旧快照、:159–179整条upsert未共用串行边界。定向74P/8F/0SKIP/0最终fixtureErrors（暖每引擎23P/2F、冷14P/2F，wrapper与4业务进程exit1表检出）；原clips-and-formulas专项7P/0F，总81P/8F。顺序追加、PNG EACCES拒绝/旧笔记保全/重试、人工正文字段和邻篇均绿。验收含已有/首次同题、多并发与双向完成顺序、故障恢复、SQLite/JSON冷读；默认UI不传noteTitle未验。
- **B — NEW_FINDING / P2**：`db-snapshot-roundtrip-collapses-per-paragraph-translation-targets`。原UI单篇/全库导出再导入混合en/zh译文，exportSnapshot未请求entryTargets、importSnapshot只用整篇trans.target，将每段语言统一为最后语言；正文保全，英文段恢复后自检新增english-left，仍提示导入成功。db-backend.js:1832/1840/1893/1918，区别已支持逐段语言的store/db与review消费。完整未改app.js+原DOM/VM→真实API/SQLite/JSON，模型与选择器为合成夹具；定向118P/12F/0SKIP/0fixtureErrors（每引擎暖47P/3F、冷12P/3F，wrapper与四进程exit1）；原db-import各53P/0F、review37P/0F另计。单语言、正文/其他记录/邻篇、重复导入、非法内容拒绝均绿。验收含merge/replace、跨引擎/冷读、旧包兼容、多语言/别名、非法逐段字段整批零写入。
- **全量去重**：最终2026-12-12T23:48:26Z含135业务Issue、201全状态PR、70个CLOSED+fixed-in-dev，0needs-human；两分支完整ledger/LESSONS、#78七项/#87及相关评论复核。A区别#179卡片来源碰撞/#227离线导出/#214功能实现；B区别#327/PR331消费已有语言（恢复前正常）、#121/#122非法包/#78G范围。开放#329/#330/#333、PR335/#312、PR336无同根因。历史普通并发绿灯未稳定本次窗口，不据此否认新发现。L-015 Seen4已晋升根AGENTS，不重复提案。
- **证据与核验**：根 `C:/Users/15146/loop/dsh-paper-workbench/open178`；A `node a/probe.mjs run`、B `node b/probe.mjs run`，A复跑用新标签review1；Leader独立重算A44/B237源码blob与固定Git树全相符，正式参数/日志/失败分组核对见leader-verification.json。A/B最初夹具纠正日志保留，未计最终产品失败，业务网络0；原件附父事项及贡献，不打包审计卷。
- **日更与边界**：最近账本日更PR319于2026-12-12T12:34:35Z合入，距本轮未满24h，不另建日更PR；仅追加滚动账本并原字节读回。未验真DSH/浏览器/选择器、真实用户数据/PDF/模型/OCR、PG/MySQL、多进程写竞争/断电、其他OS/Node或完整npm/CI；本轮不宣称修复完成。

## Open179 · 2026-12-13T00:30Z · dev@b561857b5bff2595d319ebb258d0c056ab1b7a59

- **固定基线与调度**：tree `1dd5e3d50651b9b396d90db72c0fb73995260cd9`；Leader951，A953/B952均Done。专属A原生chat `59dbf777-c965-47bd-a42b-fedd8f1fef73`、B首次`688ae05f-7612-4edf-b1ad-7eafb6526673`；B首次因safety check中断，改写为正常功能描述后新chat重试1 `c898ad3f-1066-48f3-9373-82dcf6247137`成功交付。预检均done/READY后正式question，A与B重试正式turn_context均实核codex / xingchiapi/gpt-6.1-sol / xhigh；guard峰值5/6、无嵌套代理。重试登记遇QA335默认空闲PS终端身份未明，原负责QA核实并正常关闭终端、保留工作区后守卫通过，未绕过并发核验。
- **A — NO_NEW_FINDING**：fingerprint=null；原公开db.import→store/withTranslationImport→db-backend真实SQLite/JSON，db.export读回。两个目标论文与邻篇、translations/annotations/studyNotes/review四类记录，merge/replace×正常关闭/成功确认后连接仍开时终止，共8组/16业务PID。暖144P+冷160P=304 PASS/0 FAIL/0 SKIP/0最终fixtureErrors，4个暖PID预期SIGKILL、其余12业务PID与wrapper exit0，业务fetch0。成功确认后整批与邻篇、健康重试幂等均保持，不外推提交中或物理断电；早期EISDIR/同步断言await夹具问题在业务调用前纠正，不计产品失败。命令`node a/probe.mjs run`；42/42冻结源码初末匹配，Leader独立重算一致。
- **B — NEW_FINDING / P2 → [#338](https://github.com/qianxi-00/dsh-paper-workbench/issues/338)**：fingerprint `reader-page-highlight-mutation-stale-response-cross-paper`。原文页高亮新增/删除在A已真实提交，仅延迟成功通知；打开B并确认原有两条高亮后交付A回包，meta.id仍B但notes及卡片变A。此时B文件尚未改变；后续删除错位卡片才把B=[B0,B1]覆盖成[A0]或[]，原有高亮/备注丢失，真实API/文件/重开UI/独立冷读确认。A有效提交保全；正常新增/完成新增或删除再切篇均通过，无须同篇重叠删除或失败响应。根因app.js:2382–2392 await后无ID/openSeq检查写当前notes；:5886–5904卡片filter整份替换，index.js:1717–1724/store.js:781–792按收到的B身份原子保存。
- **B验证与验收**：完整未改app原事件→传输夹具→真实API/notes.json，SQLite/JSON各暖39P/6F、冷14P/2F，共106 PASS/16 FAIL/0 SKIP/0 fixtureErrors；四业务PID及wrapper exit1，红断言均为同根因重复观察、业务fetch0。原`node b/src/scripts/test-reader-bridge.mjs`225 PASS/0 FAIL，合计331P/16F；本轮两路加原专项共635P/16F。`node b/probe.mjs`可复跑；61/61冻结源码初末匹配且Leader独立重算一致。验收需新增/删除、完成/迟到成功失败、ABA、ID+openSeq保护列表/渲染/反馈，保留A提交及B原有内容，API/文件/新UI/冷PID两引擎一致，再补真实浏览器/DSH。
- **最终去重与建单**：最新全分页136业务Issue=57 OPEN/79 CLOSED，其中71 CLOSED+fixed-in-dev、0 needs-human；6开放PR（PR335本轮期间由原Close协调合dev，其余PR334→test和5个main依赖PR）。双支完整ledger/LESSONS、#78七项/#87及相关完整正文/评论核对；新fp无旧记录。#87/PR101仅annotations/state.annotations，#183仅studyNotes/state.studyNotes且B持久保全，#320同篇重叠删除无切篇，#292读取失败镜像，#337截图引用/备份语言，均不同。Leader唯一创建338并逐字读回bug标签/正文，v4 dedupe duplicate=false绑定338。收口dev推进31f2dbb292f6fd1a569b926dbab7afde9ce1f678，但相关app/store/index blob未变。
- **证据、日更与教训**：根`C:/Users/15146/loop/dsh-paper-workbench/open-20261213T003042Z`，a/b报告与probe/results/业务日志保留于贡献，leader-verification.json记录独立核验；未跑完整npm/CI。日更PR319于2026-12-12T12:34:35Z合入，尚未满24h，门槛2026-12-13T12:34:35Z，仅更新agent/loop-memory，不提日更PR；L-015 Seen4严格JSON读改写及提交后partial/committed规则已在冻结AGENTS §4，不重复晋升。
- **边界与收口**：仅随机临时库和合成记录，未验真实DSH/浏览器/HTTP、用户库/PDF/模型/OCR、PG/MySQL、其他OS/Node、写入中终止/OS断电/多写进程。B高亮实际文件存储，不称数据库表；不推断线上发生率或真实用户损失。原始Buffer保全历史前缀，仅追加本段、普通非force push滚动分支并远端原字节核对；两贡献与本人精确guard收尾，不动其他轮锁/claim/会话。

<!-- loop-v4-open:open-20261213T003042Z fingerprint:reader-page-highlight-mutation-stale-response-cross-paper issue:338 -->

## Open180 · 2026-12-13T01:30Z · dev@31f2dbb292f6fd1a569b926dbab7afde9ce1f678

- **固定基线与执行**：tree `f049354590bfc16e910c423fc143b86557c19037`；open-a 原生313ed750异常结束后新chat a8294082自动重试1成功，open-b原生0e14e068正常完成。两路正式回合均codex / xingchiapi/gpt-6.1-sol / xhigh，无嵌套agent或裸worker；派发guard通过，峰值登记5/6。
- **唯一新单 [#341](https://github.com/qianxi-00/dsh-paper-workbench/issues/341)**：合并登记2项独立P2，未修复。A fingerprint=`pdf-response-close-leaves-source-stream-and-file-handle-open`；B fingerprint=`study-note-postcommit-list-error-reports-save-failure-retry-duplicates`；v4 dedupe两条duplicate=false、issue=341。
- **A NEW_FINDING**：原apply注册的rawPdf→serveRaw中，两次GET/两次Range收到首块后停止，response已close/destroyed；原pipeFile未关联source销毁。无替换createReadStream、无源流/response保留引用的独立业务进程中，两次显式GC与约2–3秒/5–6秒检查均无法独占打开4个源文件（Win32 32）；业务进程正常退出后可打开。正常GET/Range/HEAD、邻篇及源字节保全通过。正式lifecycle 26P/8F/0S/0fixtureErrors、child/runner exit1，8红为4场景两个时点；原safety专项27P/0F exit0，分列，不累加前次22P/4F或旧native结果。
- **B NEW_FINDING**：完整未改app新建研读笔记按钮→原handler/API/store→真实SQLite/JSON事务；upsert已完整提交后，一次studyNoteRows EIO/EACCES使UI统一报保存失败，未返回已提交身份。用户普通重试生成不同ID重复笔记，重新挂载与独立PID冷读均确认；正常保存、Unicode、提交前失败/重试、显式同ID、取消空正文与邻篇对照通过。定向62P/12F/0S/0最终fixtureErrors、四PID/runner exit1；原annotations专项18P/0F exit0。首轮重挂等待不足已修正重跑，不计业务失败；12红同一根因。
- **去重与动态刷新**：137全状态业务Issue（58open/79closed，71 closed+fixed-in-dev，0 needs-human）、203全状态PR，dev与agent/loop-memory两支ledger/LESSONS全文件扫描并核对近邻；含#78七项/#87。A近邻#32/#333/#245/#280；B近邻#114B/#183/#203B/#243A/#292/#337/#338，入口/提交状态/结果/根因不同，评论未见覆盖。刷新后PR339已合并、PR340/334及271–275开放，无相同修复。两路互为独立根因。
- **Leader独立核证**：两隔离worktree各268个raw Git blob与固定SHA完全一致、git status空；报告与原件一致。收口时origin/dev=9dc12fd5cded608ed84cb4745687827bd91128b9，涉及lib/server.js、lib/store.js、lib/db.js、lib/index.js、assets/app/app.js均无差异；研究继续使用原固定基线。
- **验收与边界**：A需有界释放中断GET/Range源流，覆盖错误与幂等收尾且正常下载保全；B需区分提交与刷新状态并保留操作身份，覆盖两引擎单次/持续列表失败和刷新重试，允许有意另建同文。仅合成数据/回环与VM平台接缝；未测真实DSH/浏览器/生产宿主、其他OS/Node、长时资源累积、物理故障/断电、外部DB、多进程并写、真实PDF/模型/OCR/Vault、完整npm/CI；不声明无限期占用或数据丢失。
- **精简原件与收口**：`C:/Users/15146/loop/dsh-paper-workbench/open-20261213T013042Z` 下a/lifecycle.mjs/lifecycle-result.json，b/probe.mjs/result.json/report.txt，leader-verification.json/leader-dedupe.json与created-issue.json；贡献961/962均Done。A可选批量临时清理被自动审批blocked by policy，未执行或改道删除，合成临时数据保留。未修改业务源码/版本/CHANGELOG，未启动发布。
- **日更判断**：上次账本PR319 mergedAt=2026-12-12T12:34:35Z，距本轮不足24h，仅追加agent/loop-memory，不新建账本日更PR。Leader父事项959在远端字节读回与本轮全部guard释放后Done；其他活动角色槽位保全。

## Open182 · 2026-12-13T03:30Z · dev@a197713a4ad674edffcd49ef98f12db77d91666e

- **固定基线与结果**：tree `c78bc9fa8b4c733e7927c0e2cc8487becfec948d`；两路均 `NO_NEW_FINDING`，仅限下述已测边界。本轮不创建 Issue、不登记空 fingerprint，也不以正常路径通过关闭既有缺陷。
- **专属 Bot 与容量**：open-a 原生 `d0cf3a2b-fb80-4549-871a-d8e6bafa5bb7`（贡献977）、open-b 原生 `85cfc9c0-3266-4ec8-a5c2-3e6c93a46b17`（贡献976）各新 chat；预检 READY/done 后投正式 question。原生 launch 与两路正式 turn_context 均为 codex / xingchiapi/gpt-6.1-sol / xhigh，未启动 worker/subagent。入场容量6/6，先核验资料；正式派发登记5/6，硬顶未突破。
- **A 已测边界**：原 PDF 常驻协处理器与真实合成 PDF，按原 callTool 执行排队、活动/排队取消和超时、子进程退出、输出上限、resetPython、12次并发及空闲退出重启；stdout 交付边界暂扣真实响应，不改业务协议。定向79 PASS/0 FAIL/0 SKIP/0最终fixtureErrors，原 test-pdf-bridge 16 PASS/0 FAIL，均exit0、分列计数。15个本路子进程均close，源字节保全，fetch尝试0；原专项使用局部合成Python端点，不代表真实PDF handler覆盖。
- **B 已测边界**：完整原 app.js 按钮→原 search.import/API/downloadPdf→真实临时SQLite/JSON；本机回环合成PDF、HTML 200与503。在线入库在link默认下仍copy，重复保持同一身份；拒绝下载不发布记录、清临时文件，健康重试与独立PID冷读保全源字节/邻篇。定向70 PASS/0 FAIL/0 SKIP/0最终fixtureErrors（两引擎各暖27+冷8），原 test-reader-bridge 226 PASS/0 FAIL，全部exit0；不将跨套断言和重复运行称独立覆盖。
- **夹具历史与未测边界**：A首轮49P/30F来自pages字段和空闲期限配置；B首轮60P/10F、第二轮68P/2F来自传输映射、resolvePdf形状与合成文本阈值，均修正后重跑，不计产品缺陷。仅随机临时库/合成PDF/DOM-VM与回环服务；未验真实DSH/浏览器、生产宿主认证、用户PDF/文库、长期Python计算中取消、物理I/O/断电、多进程并写、外部PG/MySQL、OCR/付费模型/Vault、其他OS/Node或完整npm/CI。
- **去重与独立核证**：启动两路核对双支完整ledger/LESSONS及139业务Issue/204PR/133评论；Leader收口再刷新139业务Issue=59 OPEN/80 CLOSED（72 CLOSED+fixed-in-dev、0 needs-human）、204全状态PR/134评论，含#78完整七项/#87与#341/#343。A近邻#42/#59/PR62/PR212，B近邻#78/#160A/#243A/#222仍保留各自状态，本轮健康与HTTP拒绝对照不证明其缺陷已修。Leader独立重算两路各268个原始Git blob，均与固定SHA一致；收口dev仍为同SHA，未改主checkout。
- **精简证据与日更**：`~/loop/dsh-paper-workbench/open-20261213T033043Z` 下 a/probe.mjs/results.json、b/probe.mjs/result.json及必要日志和leader-verification.json保留；两贡献报告≤40行。最新日更PR319于2026-12-12T12:34:35Z合入，24h门槛2026-12-13T12:34:35Z尚未到，本轮仅更新agent/loop-memory。L-015 Seen4的严格JSON读改写和提交后partial/committed规则已在固定AGENTS §4，不重复提案。
- **收口方式**：原始Buffer保全账本全部历史字节，仅追加本段；只对agent/loop-memory普通非force push，远端读回逐字核对。两路原生chat均done并释放本轮各自guard；Leader最终释放自己的guard，不动其他轮claim、merge-lock或会话。

<!-- loop-v4-open:open-20261213T033043Z result:NO_NEW_FINDING -->


## Open188 · 2026-12-13T09:30Z · dev@a197713a4ad674edffcd49ef98f12db77d91666e

- **终态：1 NEW_FINDING / 1 NO_NEW_FINDING，唯一 Issue [#346](https://github.com/qianxi-00/dsh-paper-workbench/issues/346)**。固定 tree `c78bc9fa8b4c733e7927c0e2cc8487becfec948d`；收口 dev 未漂移。fingerprint=`sse-write-false-continues-pulling-without-drain`，P2；仅登记未修复。
- **角色与容量**：Leader `77bd9054-b407-42e0-aeb3-a9dbca4a35b5` / 父事项984；A首次 `9733b6b1-a051-47af-88fe-ec6880a4c599` / 986因上游safety check未交付，原生done后精确释放并新chat重试1 `65becf5b-c108-4c1a-bd70-7b7959175a88` / 987交卷；B `12578ffe-6a50-4ea0-8d6c-417a373dd6ab` / 985。均显式codex / xingchiapi/gpt-6.1-sol / xhigh，预检done+READY再投正式question；guard最高5/6。无裸worker/嵌套代理或needs-you。首次未完成线索不作为重试通过证据。
- **A · NEW_FINDING**：原createHandler/pipeSse/createSessionBridge/normalizeFrame，经127.0.0.1真实HTTP `/paper-workbench/session/follow`；合成源128帧×8192B，客户端停读200ms再恢复或关闭。write=false后drain前仍拉取114帧，128帧全生产；响应队列峰值1,911,134B，约为16,384B高水位116.6倍，drain13次。正常对照峰值16,655B、drain127次、额外拉取0。恢复后128帧完整有序、唯一成功end；四组socket均0，abort与finally有界完成。只证实队列/上游流控，不推断崩溃、数据丢失或真实宿主发生率。
- **A证据与计数**：lib/sse.js:85/88/89丢弃res.write返回值，:108/110/119继续next/send无drain等待；server.js:386/421/426与session.js:444/628/635，生产接线index.js:3255/3258/3263。本次streams.session为最小适配器，未动态跑完整createStreams。`node retry1-prepare.mjs` exit0；主`node retry1-run.mjs`原29P/5F/0S/0fixtureErrors、exit1，其中1红为finally采样过早，`--cleanup-only`有界等待补测9P/0F/exit0；有效主分类30P/4F，4红为两个暂停模式同根因，不称完整主重跑。合计源+SSE9,672,918B低于16MiB，保留原始及补测出处。
- **B · NO_NEW_FINDING / fingerprint=null**：完整原app.js事件→原API/citations/store/doc→临时文库与Blob；题录导入无PDF后生成degraded=true/pdf.bytes=0标题文档，页面明确“找不到 PDF 文件”，元信息与两条引用保全。空输入、跳过、预览零写、Unicode分类、正式/重复及跨格式DOI去重正常。`node probe.mjs run` SQLite/JSON各暖24P+冷5P，共58P/0F，四业务进程及runner exit0、业务外网0。书目属于共用文件层，不称两套SQL表覆盖；与Open154/161/177健康对照重叠仅补边界，未宣告#222/#224/#235/#243/#250/#296等修复。
- **夹具与未测**：B初扩展两引擎各22P/2F来自误要求合法降级文档为null与缺history.record，修正后重跑，旧日志保留不计产品失败。A/B均Windows/Node24.20.0、随机临时数据/合成事件或书目；未验真实DSH/浏览器/系统文件选择器/宿主鉴权、用户库/PDF、外置PG/MySQL、OCR/模型/Vault、长期停读/大规模负载/内存上限、多客户端或多进程/断电、其他OS/Node、完整npm/CI。
- **Leader独立核证与去重**：A16个原始依赖Git blob及B47文件均与固定SHA一致、0差异，报告32/27行。建单前刷新139业务Issue=59OPEN/80CLOSED（72CLOSED+fixed-in-dev，0needs-human）、206PR/134评论；完整核对双支ledger/LESSONS、#78七项/#87，近邻#145旧UI订阅、#301/#323聊天历史、#333代理建连、#341PDF源句柄均非同根因；旧SSE检查明确未验真实HTTP背压。v4指纹首次duplicate=false并关联#346，空指纹不登记。Leader只审核原件/哈希，不代跑业务测试。
- **账本与收口**：原件根`C:/Users/15146/loop/dsh-paper-workbench/open188`，a/report.txt、retry1-{prepare,run,probe}.mjs与原始/补测result.json，b/report.txt/probe.mjs/result.json及日志；关键原件附父事项984。两贡献985/987done且精确释放本路guard。最近日更PR319于2026-12-12T12:34:35Z合入，24h门槛2026-12-13T12:34:35Z尚未到，只追加agent/loop-memory。两支仅L-015 Seen4达晋升阈值，其严格JSON读改写及提交后partial/committed规则已在固定AGENTS §4，不重复提案。历史前缀按原始Buffer保全、普通非force push及远端读回后Leader释放本人guard，不改其他轮状态。

<!-- loop-v4-open:open-20261213T093047Z result:NEW_FINDING issue:346 -->


## Open189 — open-20261213T103000Z（2026-12-13 18:30 +08:00）

- **终态：NEW_FINDING，唯一 P2 Issue [#348](https://github.com/qianxi-00/dsh-paper-workbench/issues/348)，尚未修复**。固定 `dev@a197713a4ad674edffcd49ef98f12db77d91666e`、tree `c78bc9fa8b4c733e7927c0e2cc8487becfec948d`；Leader chat `c80834d0-9a23-4566-b907-252baf5c80b8`，父事项988。A 指纹 `translate-follow-no-replay-terminal-task-never-closes`；B 无候选，不登记空指纹。
- **专属调度与重试**：A首chat `d59b3b5e-2b08-439c-abf7-8908f509f348` 因仓外导出把目录当文件而EISDIR，0有效动态；新chat重试1 `14a0fab4-c73a-465a-ba84-ce17d05e5580` 完成。B首chat `e691fb0b-2947-41c9-bb8f-dd5d8f6d7f78` 缺动态classify依赖及45秒限时，非产品错误；新chat重试1 `6d3d4212-8d9d-4008-a580-b44fe99085c8` 补齐并完成。显式 codex/xingchiapi/gpt-6.1-sol/xhigh，正式turn_context符合；READY done后才派正式question，无嵌套/裸worker/needs_you。贡献989/990/992/993均Done；执行槽位已逐个释放，Leader同步后释放本人。成功guard观测最高4/6。
- **A — NEW_FINDING / P2**：原createApi/translate-jobs/store用合成模型生成done/error及显式paused，经原createStreams/createHandler回环HTTP重连 `/paper-workbench/translate/follow?jobId=<当前jobId或paperId>&replay=0`。SQLite/JSON×暖/独立冷PID×三终态共12/12连接HTTP200后801–813ms无字节/事件且未结束；冷done跨心跳16,109ms仅8字节心跳仍不结束。相同任务replay=true于9ms收到done/唯一end并关闭；运行中replay=false正常2chunk/1done/1end。邻任务、两段译文、断点字节保全，主动关闭后socket归零。
- **A根因与边界**：translate-jobs.js:1011同时跳过历史与终态，:1018挂入已结束任务，:1051–1057只在新终态帧关闭queue，:1077等待；server.js:434/:442→index.js:3220/:3224/:3226公开接线，sse.js:101心跳不结束迭代、:147/:149须迭代结束才end。app.js:1441默认replay=1，本项未证明普通页面受影响或数据丢失。验收覆盖jobId/paperId、三终态、暖冷、连接期间刚结束、有界结束不重放chunk、唯一end、退订不暂停后台及幂等回收。
- **A命令与计数**：本轮a-retry1执行 `node probe.mjs warm sqlite`、`node probe.mjs cold sqlite <dataRoot>`，JSON同样执行，再 `node probe.mjs heartbeat sqlite <dataRoot>`；五业务PID合计87P/13F/0SKIP/0fixtureErrors（warm各23P/3F、cold各17P/3F、heartbeat7P/1F），13红为同根因重复观察。原 `node source/scripts/test-translate-jobs.mjs` 另12P/0F；既有运行中replay=false健康不覆盖已有终态。Leader独立重算41/41原始Git blob一致。
- **B — NO_NEW_FINDING（限定已测范围）**：补齐动态模块/Python资源后47/47原始Git blob前后及Leader重算一致。原完整app控件→回环HTTP→createApi→隔离文件层→新应用/新PID；书目final1 SQLite与JSON环境各暖18P/冷8P，共52P/0F，四PID；检索UI暖5P/冷1P，共6P/0F，两PID。书目/配置为共享文件层，不外推双SQL事务覆盖。
- **B命令与范围**：本轮b-retry1 `node run-checks.mjs` 原检索9P检查组/0F、144642ms/exit0（保留真实3秒限速和退避），引用9P/0F，设置11独立子测试+1父测试TAP12P/0F；另 `node probe.mjs run`、`node search-ui.mjs` 均exit0，最终0fixtureErrors。覆盖预览零写、缺PDF说明、题录/本地PDF分类、正式/重复/跨格式DOI去重、Zotero源DB/WAL字节保全、五格式下载Blob/API一致及冷读；100候选10篇分页，来源400保留已取列表/游标，显式重试105条无重无漏。HTTPS为合成传输，无公网；初次及本轮夹具错误日志保留、不计产品缺陷。
- **最终去重**：Leader于2026-12-13T11:03:10Z刷新140业务Issue（60OPEN、72CLOSED+fixed-in-dev、0needs-human）、207全状态PR（8OPEN），两支完整ledger/LESSONS、#78七项/#87及已知不可复现纳入；A另核134评论。#346为write背压、#195为断点写失败、#203为旧ID覆盖、#264为旧manager恢复、#145为UI旧订阅，均非本根因；旧健康终态重放记录只覆盖replay=true。最新dev e84708a3404b989da45aa042cd4f8d43c1a87d3d与固定基线的四个相关服务文件无diff，无开放PR同根修复。B近邻#8/#105/#21/#222/#224/#235/#243/#250/#296不据顺序健康对照关闭。#348建单正文远端逐字读回通过，随后登记v4指纹。
- **证据与日更**：根 `C:/Users/15146/loop/dsh-paper-workbench/open-20261213T103000Z`，a-retry1/{probe.mjs,results.json,sqlite-heartbeat.json,runtime.json}、b-retry1/{report.md,checks.json,probe.mjs,search-ui.mjs}及必要日志附父事项；final-facts.json含Leader独立raw blob核验。PR319于2026-12-12T12:34:35Z合入，24h门槛为2026-12-13T12:34:35Z（20:34:35+08），尚未到，仅追加rolling。L-015 Seen4已晋升AGENTS §4，无需重复提案。历史账本用原始Buffer保全，普通非force push后远端读回。
- **未测与运行收尾**：未跑完整npm/CI；真实DSH/浏览器/选择器/模型/OCR、真实用户库/公网来源、PDF渲染/文档专项、外置SQL、长期负载/多进程竞争/物理故障、其他OS/Node不在证据内。收口guard一度被其他QA工作区自动空终端阻塞，经terminal read精确status=exited后正常close两终端，再guard成功4/6；未删除工作区或源码。只释放本轮四贡献与Leader身份，保留其他轮活动。


## Open190 — open-20261213T113047Z（2026-12-13 19:30 +08:00）

- **终态：1 NEW_FINDING / 1 NO_NEW_FINDING；唯一 P2 Issue [#349](https://github.com/qianxi-00/dsh-paper-workbench/issues/349)，仅登记尚未修复**。固定 dev `e84708a3404b989da45aa042cd4f8d43c1a87d3d`、tree `db69f453408b90118b9d089bd9aa54df3db83499`；收口 dev 未漂移。fingerprint=`academic-export-swallows-study-note-read-error`；A 无候选、不登记空指纹。
- **专属调度与守卫**：Leader `7fb93538-436a-4503-a51d-071e31935114` / 父997；A `557d8940-96c6-4fba-bbf7-79a8a58972e2` / 贡献999，B `d275a25d-ea47-4547-9564-52b40793c523` / 998。两路新原生 chat，显式 codex / xingchiapi/gpt-6.1-sol / xhigh，READY 的精确 read=done 后才投正式 question；两路正式 turn_context 自核参数符合。guard 最高4/6，无裸 worker/嵌套代理，无 needs-you 或新 chat 重试；两贡献已done且各自精确guard已释放。
- **A — NO_NEW_FINDING**：原 session bridge / createApi / createStreams，12 路 ensure 成功仅建一次、同次失败保留原错误，显式重试恢复；prompt 失败单次提交、缓存失效后复用原 sessionId/requestId，follow 早退/错误收尾、重订阅正常。真实会话 JSON、新应用及新 PID 冷读保留唯一身份，列表不重写。定向31P/0F（暖25含冷进程退出核对1项，独立冷读6），原session专项26P/0F、paper-context20P/0F，共77P/0F/0SKIP/0fixtureErrors；runner及四业务进程exit0。
- **A证据**：`open190/open-a/{prepare.mjs,run.mjs,probe.mjs,cold.mjs,result.json,probe-result.json,report.txt}`，源码 session.js:577/584/589/592/596/605/613/617、:444/628，index.js:161/190/3099/3115/3240。暖PID7868、冷3712；52/52 raw Git blob 前后及Leader独立核算均一致。首次70项全绿但runner把“0 SKIP”误计1，仓外修正文案后重跑，attempt1保留。近邻#343/#318/#187/#145/#346/#348保留原单、不据此宣称修复。
- **B — NEW_FINDING**：原完整 app.js / reader DOM-VM / 原学术导出按钮 → createApi → generateAcademicExport → 真实SQLite/JSON临时库。研读笔记读取施加单次EIO或持续EIO/EACCES，审稿/Rebuttal/PPT三模板仍成功回包、notesCount=0，预览/下载遗漏已存笔记，error为空、无partial/incomplete/warnings；独立富标注保留。显式includeNotes=false、真正空篇、正常文件名/MIME/预览下载字节、解除后原按钮普通重试及新应用/新PID保全源与邻篇均通过。只证导出内容不完整，未见源笔记丢失。
- **B根因与计数**：explain.js:2084–2085将studyNoteList异常降为空列表，:2091–2101继续buildAcademicExport，:2036–2041输出0计数；公开index.js:2795–2816，app.js:12408–12419显式includeNotes=true、:12476–12496预览下载。`node prepare.mjs`、`node run.mjs`；最终result-mxls437x.json，SQLite/JSON暖冷四PID各69P/21F/0fixtureErrors，共276P/84F/0SKIP，四PID及runner exit1；84红同根重复，不计为84个问题。单次EIO已复现。原test-v2-ui经suites.mjs另32P/0F/exit0，不累计。
- **B证据与夹具**：`open190/b/{report.txt,prepare.mjs,run.mjs,probe.mjs,result-mxls437x.json,mxls437x-*-*.log,suite-result.json,dedupe.json}`；102/102 raw Git blob 前后及Leader独立核算均匹配固定SHA。首次函数名/返回字段错误保留result-mxlrxd0d与原日志，修正后全新暖冷重跑；中间统计不累计。业务networkAttempts=0，仅随机临时合成数据。
- **最终去重与建单**：建单前刷新141业务Issue=61OPEN/80CLOSED（72CLOSED+fixed-in-dev、0needs-human）、207全状态PR/8OPEN及134评论；fixed/dev/agent-loop-memory完整ledger/LESSONS，含#78七项/#87。#114/PR125仅修普通paper.exportMarkdown，本轮同一失败来源下该入口正确拒绝；#45共享catch丢成功来源、本项成功富标注保留；#233证据等级与#291健康读取来源二选一均非此根因。无开放PR同根修复，精确指纹无命中；#349正文附prepare/run/probe原件与完整验收，远端逐字读回一致，v4 duplicate=false绑定349。
- **验收与边界**：三模板单次/持续读失败须拒绝完整结果或显式partial及缺失范围，成功来源保留，预览/API计数/下载一致；正常、空篇、排除、恢复重试及双引擎暖冷保全回归。未验真实DSH/浏览器、HTTP鉴权/背压、真实用户库/PDF/模型/OCR/Vault、宿主跨进程重启及持久消息、外部SQL、物理IO/断电/并写、其他OS/Node或完整npm/CI。A宿主controller/registry为合成平台夹具，B文件下载为DOM-VM Blob，不冒充真实宿主验收。
- **账本与日更**：证据根`~/loop/dsh-paper-workbench/open190`，精简报告A26行/B38行及必要原件附父997。最近日更PR319于2026-12-12T12:34:35Z合入，24h门槛2026-12-13T12:34:35Z；本轮收口尚未到，仅滚动账本。双支L-015 Seen4已晋升固定AGENTS §4，不重复提案。原始Buffer保全全部历史前缀，仅追加本段；只对agent/loop-memory普通非force push，远端读回逐字核对。收口精确释放本轮Leader/两路guard，不改其他轮claim/merge-lock或发布授权。

<!-- loop-v4-open:open-20261213T113047Z result:NEW_FINDING issue:349 -->


## Open192 — open-20261213T133000Z（2026-12-13 21:30 +08:00）

- **终态：NEW_FINDING / NO_NEW_FINDING；唯一 P2 Issue [#350](https://github.com/qianxi-00/dsh-paper-workbench/issues/350)，仅登记尚未修复**。固定 dev `e84708a3404b989da45aa042cd4f8d43c1a87d3d`、tree `db69f453408b90118b9d089bd9aa54df3db83499`，CI `49099010021` success。fingerprint=`loop-v4-stale-lock-recovery-unlinks-replacement-lock`；B 为 null，不登记空指纹。
- **调度与容量**：父事项1005，原Leader `4c0bb28e-a32f-42f7-b499-85914810292c`；A `195caa37-4987-41bd-9ca1-2a4fd7ed47cd` / 1007，B `3e590b35-4538-49ba-8393-f624d2b2bf11`。显式新chat launch codex / xingchiapi/gpt-6.1-sol / xhigh；缺turn_context工具，因此只声称已核对launch请求参数；无嵌套代理。dispatch守卫最高6/6。
- **A复现与根因**：Windows / Node v24.20.0 隔离双进程屏障夹具并发回收死PID陈旧锁；两个真实claimIssue分别认领41/42，均返回成功，独立冷读仅保留41，丢失42，独立运行2/2重现。`scripts/loop/v4.mjs:126-148` 的withLock在:141-143按路径删除此前读取的陈旧锁，没有核对路径是否已被其他进程替换，导致两个写者同时进入临界区。顺序认领、活锁拒绝后顺序重试、单进程恢复均通过。
- **A命令与证据**：`node C:/Users/15146/AppData/Local/Temp/open192-audit/loop-claim-race.mjs`；固定detached树运行 `node scripts/test-loop-v4.mjs` =130 PASS /0 FAIL /0 SKIP，exit0、237632.7786ms，原专项未覆盖双回收者。源码与测试工作树blob均匹配固定commit，工作区干净。屏障控制确定性文件时序，不能外推真实崩溃发生率。
- **B限定无新增**：两支ledger/LESSONS及142业务Issue（72 CLOSED+fixed-in-dev）、0 needs-human、8开放PR及conversation/inline comments核对；文档与当前实现吻合。README npm@1.2.0方向因Open83既有“有意固定版本”判定排除，registry最新2.1.3不构成推翻判定的新证据。未跑真实DSH、浏览器、模型、OCR或PDF验收。
- **最终去重**：原Leader核对所有Issue状态、近期fixed-in-dev、#78/#87及两支记忆，精确指纹、withLock、lock.json未找到同根登记；A核118条Issue评论，开放PR无新增评论/review thread。#22 Obsidian首次创建写路径、#134/#107清理守卫均不同根因；既有账本“活锁后顺序重试成功”不覆盖双进程陈旧锁回收。唯一Issue350创建于2026-12-13T14:34:34Z，v4首次duplicate=false。
- **收尾恢复**：原Leader建单后Codex回合中断；Open193 Leader `78135909-37a9-41cb-a491-b63afa4ce433` 依据GitHub、原生会话完整终态与事项原件补完账本和日更PR，不重启巡检、不重复建单或代跑业务测试。A/B原生done且guard已释放；原Leader guard于2026-12-13T14:56Z附近精确释放，保留Open193与Close活动槽位。
- **日更与边界**：上一日更PR319于2026-12-12T12:34:35Z合入，已超24h；本次更新agent/loop-memory后提一个汇总PR→dev。历史前缀按原始Buffer保全，普通非force push并远端逐字读回。未改产品代码、未修复Issue350、未跑全套npm或宿主验收；其他OS/文件系统及多进程真实崩溃频率未测。

<!-- loop-v4-open:open-20261213T133000Z result:NEW_FINDING issue:350 -->


<!-- loop-v4-open:open-20261213T173051Z result:NO_NEW_FINDING -->
## Open196 — open-20261213T173051Z（2026-12-14 01:30 +08:00）

- **冻结与终态**：dev SHA `9058b514d6c6eb2a4ec2d8d85c83cfae3cb02c54` / tree `8b45744798149a9f2ff03a4b206eb1e6b8b84d00`；A、B 均为限定已测范围 `NO_NEW_FINDING`，无候选、未登记空指纹、未建 Issue/PR。Leader事项1018，A贡献1020、B贡献1021已done。
- **专属调度与守卫**：A初始 `e9d21c6f-27c5-4109-8a1d-731a75ab3442`，恢复1 `c5f59a6f-06fd-4efd-9053-e96250d0923b`，恢复2 `342df211-eb32-4344-90d1-51b6c78329a8`；B `0bd77183-2c7e-44f8-a975-73f75e73eaf4`。均在各专属Bot新建原生chat，显式codex / xingchiapi/gpt-6.1-sol / xhigh，READY done后投正式question，无嵌套。各角色guard通过，已记录峰值5/6；四个执行session已精确释放，未回收其他轮次。
- **A完成范围**：真实 `createApi(doc.get) → lib/doc.js → store`，SQLite/JSON分别验证text/layout正文缓存、合成PDF源暂离后stale及缓存字节保全、文件恢复后独立PID复用。恢复1首轮82P/0F/0S/0fixtureErrors、六业务PID与runner exit0；原 `scripts/test-doc-layout.mjs` 另13P/0F。恢复2补完已登记论文无源无缓存的摘要退化正文：首次built/stale/degraded均true，重复和新PID冷读built=false、stale=true、doc.json字节及元信息不变，resolvePdf与未知论文拒绝对照；SQLite暖12/冷12、JSON暖12/冷12，48P/0F/0S/0fixtureErrors，四业务PID与runner exit0。A分轮通过记录143，未把前轮95重复计入恢复2。
- **A历史披露**：原会话因 `Codex stopped this response after a safety check` 中断，无正式结论；中性正常功能任务新会话恢复。恢复1仓外ESM路径准备错误已纠正；追加无缓存用例误预期抛错，17P/1断言失败属夹具误预期，实际文档规定返回退化正文。其sqlite-warm.log曾覆盖，82P只依据保留的results.json，不冒充完整原日志。可选临时目录清理被 `rejected: blocked by policy` 拒绝，恢复1整体INCOMPLETE；未重试删除或改变安全设置。恢复2使用新数据完成剩余对照，15份前轮普通文件SHA-256不变，全部既有与新临时目录保留。
- **A命令与定位**：`node C:/Users/15146/loop/dsh-paper-workbench/open-20261213T173051Z/a/retry1-cache-probe.mjs run`、`node scripts/test-doc-layout.mjs`、`node C:/Users/15146/loop/dsh-paper-workbench/open-20261213T173051Z/a/retry2-cache-probe.mjs run`；`docs/v2-contracts.md:123`、`lib/index.js:1977`、`lib/doc.js:877/897/911/1035/1167/1266/1300/1367/1371/1375/1384`、`lib/store.js:758/842`。报告retry1-cache-report.txt、retry2-cache-report.txt各≤40行。
- **B完成范围**：完整原app与仓内DOM/VM夹具，真实createApi/store的library.list/ui.get；多篇综述跨分类两篇精确ID与Unicode标题、筛选隐藏后选择保留、取消清空、单篇/会话未连接提示与零提交、逐篇取证/页码提示、索引/邻篇字节保全及新PID冷读。暖20P+冷6P=26P/0F/0S，两业务PID与runner exit0；原 `scripts/test-reader-bridge.mjs` 261P/0F，正式exit0。首次90s ETIMEDOUT只输出233条PASS，无终态，不计通过；300s上限复跑取得正式汇总。初次boot等待与DOM替身缺setSelectionRange仅纠正仓外夹具，原日志保留。
- **B命令与定位**：`node C:/Users/15146/loop/dsh-paper-workbench/open-20261213T173051Z/b/probe.mjs run` / `suite`；`assets/app/app.js:225/2064/2783/2862/8790/9256`、`lib/index.js:1316`、`lib/store.js:619`、`docs/v8-native-session.md:36`。只验阅读器发出的桥消息，不外推宿主执行；书目信息共用文件层不称双DB验收。报告b/REPORT.txt≤40行。
- **最终防重**：Leader于 `2026-12-13T18:13:47.518Z` 刷新144业务Issue（63OPEN、81CLOSED、73CLOSED+fixed-in-dev、0needs-human）、7开放PR；两支完整ledger/LESSONS均读。A沿用17:52:41Z的135条Issue评论明细；B核#78七项、#87/#144/#179/#190/#205/#301/#318/#343及全部评论与开放PR评论/行评论。既有#98缓存身份、Open191–195方向均保留原归属；健康对照不宣称既有Issue已修复。没有新候选，不制造v4指纹登记或凑单。
- **身份与证据**：根 `C:/Users/15146/loop/dsh-paper-workbench/open-20261213T173051Z`，a/b必要探针、结果与日志，Leader `leader-source-check.json` 独立逐字核验两隔离工作区各269/269 tracked Git blob匹配固定提交，HEAD一致、status为空；A专项另196/196受检源码匹配。业务外网尝试0，未改业务源码/版本/用户数据，未打包封卷。
- **账本协调与日更**：PR351精确QA期间仅暂存本轮追加段；fresh读到 `dev=agent/loop-memory=749819802792a59d0dccd2e9558e19de579c95de`，PR351于 `2026-12-13T17:48:15Z` 合入，距本次仅约26分钟，未到24h，不提新日更PR。本轮仅追加自己的结果，既有历史原始Buffer前缀保全；不代补Open193/194未交付段，不覆盖其他轮次，不force。PR351后续CI由Close195原通道收口。L-015 Seen4已进入根AGENTS§4，无重复晋升PR。
- **边界**：A未动态验证标题/固定提示退化分支、源可定位但提取失败；两路均未验真实DSH/浏览器视觉与焦点、真实PDF/OCR/模型/宿主提交结果/用户库/Vault、外部SQL、物理IO/断电/跨进程并写、其他OS/Node、完整npm/CI。B 26+261=287与A分轮143合计430条通过记录，仅约束上述已执行范围，不外推全功能验收。


## Open197 — open-20261213T183051Z（2026-12-14 02:30 +08:00）

- **终态：NEW_FINDING / NO_NEW_FINDING；唯一 P2 Issue [#354](https://github.com/qianxi-00/dsh-paper-workbench/issues/354)，尚未修复**。固定 dev `749819802792a59d0dccd2e9558e19de579c95de`、tree `ba4ca2ce86f7879256d6002fd7ca00d030146cfa`；收口刷新dev未漂移。fingerprint=`translate-background-save-recreates-trashed-paper-blocks-restore`；B为null，不登记空指纹。
- **身份、重试与容量**：父事项1024；Leader `5018dc7a-de0c-44f8-afac-1ff54504b183`。A原chat `4cc55891-e022-496d-bb4d-03981220541c`/1026因上游safety check结束，INCOMPLETE/done，不采纳未完成推测；正常功能任务新chat恢复1 `1e03fece-2bdf-4753-a428-e270d1ae33bf`/1027完成。B `bbbd1aaf-9bbb-4631-81ef-e7883dd103b8`/1025完成。均显式新chat codex/xingchiapi/gpt-6.1-sol/xhigh，READY done后正式question，无嵌套；guard峰值5/6。
- **A复现**：原createApi→普通translate manager→ai.translate→store/db；每引擎新临时根、合成两段文档与正常合成LLM响应。translate.start运行中，原library.remove成功移入回收站；释放模型后任务done，原papers/<id>被trans-db.json/translate.job.json重建，trash.restore报“papers/during-1 已存在，先删掉它再恢复”（during-2同型）。SQLite/JSON各两个运行中场景均重现，新PID仍失败；无中文版任务、无IO故障或清理操作。回收站同jobId仍running，原路径/API为done。
- **A保全与健康对照**：回收站meta/PDF/doc/notes SHA256、研读笔记与邻篇身份/内容/译文隔离通过，译文仍归原paperId，未观察到源数据丢失。正常完成翻译后再移出，原路径不重建、恢复成功、内容与终态冷读保持。SQLite暖31P/4F+冷15P/2F，JSON同值，合计92P/12F/0SKIP/0fixtureErrors；四PID29288/31752/32244/30980及wrapper exit1、prepare exit0、stderr空。12红是同一根因的四个运行中场景及冷读复验。
- **A定位与验收**：index.js:1448只经中文版manager协调，zhpdf-jobs.js:307/309只查其runs/foreground/chains；普通translate-jobs.js:247/250仍按paperId写盘、:526/528终态flush；store.js:1089/1090准备译文、:133/134 mkdir重建目录，:1461/1462正确拒绝恢复覆盖。修复需协调普通翻译与最终持久化，忙移出可拒绝或停止并等待；成功移出后禁止旧代次写回。保留真实冲突保护、源字节、译文归属、邻篇及暂停/继续契约，验运行中/完成后移出与新PID恢复。
- **B限定无新增**：原完整app→selectionchange/mouseup/浮层复制→extractCleanSelection/copyText，原createApi/library/doc/store输入；双语/并排各原文和译文、原文/只看译文共6组合×SQLite/JSON。折叠实时选区后仍只交付一次正确语言、跨段换行及TeX，排除另一语言/工具/脚注/批注UI；菜单关闭、切篇无残留，A/B文档/译文/笔记保全。每引擎37P，合74P/0F/0S/0fixtureErrors，PID30200/21896与wrapper27360 exit0；docs/guide.md:15承诺在已测范围一致。
- **B夹具披露与边界**：初轮每引擎29P/1F因正常selection=null被仓外断言误读.text；修正浮层选择器并补正向存在检查，初版及日志保留，不算产品发现或累加最终覆盖。DOM/VM、合成Range与剪贴板接收替身，PDF/平台健康响应为替身；未验真实浏览器Range/CSS/系统剪贴板或DSH。app.js:504/521/1656/8869/8877/8938/9272，index.js:1329/1977，store.js:842/1058。
- **最终全状态去重**：建单前刷新144业务Issue=63OPEN/81CLOSED，含73CLOSED+fixed-in-dev、0needs-human；209全状态PR/8open及135条Issue评论，四份完整ledger/LESSONS。A另核13近邻评论端点12评论；#78七项/#87及相关已修复项均纳入。#124/PR139只协调中文版检查/生成，原报告未测普通翻译；#39/#171索引提交失败、#185彻底删除、#196旧源迁移、#195断点失败、#203旧任务ID均不同。#137/#346/#348/#352不重报。Leader唯一建354并逐字读回body/bug/OPEN；v4首次dedupe=false，建单后同fp返回duplicate=true/existing.issue=null（现CLI不回填），以远端Issue指纹与本段建立绑定，不手改state。
- **证据与验证归属**：根 `C:/Users/15146/loop/dsh-paper-workbench/open-20261213T183051Z`，a-retry1/{prepare.mjs,probe.mjs,run.mjs,results.json,REPORT.md}及四业务日志；b/{probe.mjs,result.json,REPORT.md}及双日志。报告均≤40行，必要原件附父事项。Leader独立raw Git blob核A41/41、B74/74一致；不代跑业务测试。最终两路166P/12F，仅对应上述定向检查，未跑全套npm/CI。原件留存无封卷、无目录清理。
- **日更、教训与收口**：PR351于2026-12-13T17:48:15Z合入dev，下一24h门槛2026-12-14T17:48:15Z；本轮未到，只追加滚动分支。L-015 Seen4已晋升固定AGENTS§4，无重复提案。按原始Buffer保全历史前缀，仅改本账本，标准GitHub Contents API按旧blob SHA提交、远端原字节读回（复合Git命令在执行前被策略拒绝，未执行）；所有本轮精确guard收口，不动PR353原Close/独立QA、其他轮claim或发布授权。
- **未测**：真实DSH/浏览器/HTTP/SSE、用户库/PDF/模型/OCR/Vault、PG/MySQL、跨进程并发/断电/其他OS；A合成PDF仅验归属不解析、宿主LLM仅正常响应替身，不推断线上发生率或用户真实损失。

<!-- loop-v4-open:open-20261213T183051Z result:NEW_FINDING issue:354 -->


## Open198 · 2026-12-13T19:30Z · dev@749819802792a59d0dccd2e9558e19de579c95de

- **裁决**：A/B均`NO_NEW_FINDING`，fingerprint=null；新Issue=0，补写外部评论=0。本轮仅补充已测健康证据，不关闭或宣称修复既有Issue。
- **基线与调度**：tree `ba4ca2ce86f7879256d6002fd7ca00d030146cfa`；Leader1030、A1031/B1032。A原生chat`74431e0c-a172-4bb9-a2c1-3a942c0b7ce2`、B`957cd9bd-3163-47ef-bd3b-6e82c8e3bc55`均新建，预检done/READY后正式question；正式turn_context均实核codex/xingchiapi/gpt-6.1-sol/xhigh，无嵌套代理，派发守卫峰值4/6。两贡献已done。收口guard曾遇其他轮新QA普通PS身份未明，原负责Leader核实空提示符后正常关闭终端、保留工作区，本轮在线重入3/6；未绕过守卫或操作其他轮claim/PR。
- **A限定无新增**：公开`createApi()['db.import']`→backend/store/db；SQLite/JSON × merge/replace × 正常、第二篇写入失败、提交前失败、第二篇写入后exit86，16组48业务进程。受控底层EIO/rename EACCES/COMMIT前错误与进程退出后，暖读回滚、冷读旧值、后续邻篇日志不混入失败候选，健康重试与第三PID四类记录逐字段一致；正常merge/replace及邻篇隔离通过。定向572P/0F/0S/0最终fixtureErrors（524业务断言+48退出码检查；44×exit0、4×设计exit86），runner exit0；原`test-db-import.mjs`两引擎各53P/0F、exit0另列。定位index.js:3001、db-backend.js:1856/1885–1934、store.js:985、db.js:234–252/479–514。
- **B限定无新增**：完整未改app“批量导入目录”→真实本机HTTP/createHandler/createApi/library.importDir→store/PyMuPDF。非递归/4层深度、500/501文件、同内容去重、移起点补导、Unicode与显式分类、隐藏目录/junction排除、取消/空输入、受控readdir EACCES与普通重试均符合范围披露及存储身份；第5层/max-depth、max-files/read-error及补导提示可见，补导后报告清除。暖态16P、独立冷读5P，共21检查组/0F/0S/0最终fixtureErrors，两个业务PID及runner exit0。冷读ID/分类/幂等、源PDF与邻篇meta原字节保全。app.js:2778/3310/8835、index.js:813/1540/1556/1567/1610/1621、store.js:621；docs/guide.md:19/21/23一致。
- **全状态去重**：收口刷新354条记录=145业务Issue（64OPEN/81CLOSED，73CLOSED+fixed-in-dev、0needs-human）及209全状态PR，8open、135条Issue评论；两分支完整ledger/LESSONS、#78七项/#87及近邻正文评论核对。A区别#41/PR47候选提前发布、#121/#122形状预检、#196/PR283迁移身份、#337B逐段语言；B仅为#199/PR202同范围健康补证，保留#160/A copy提交失败与#78移动link问题；#350/PR353、#354不重报。无新候选，不创建空fingerprint去重记录。L-015 Seen4已晋升根AGENTS§4，无重复提案。
- **原件与验证归属**：根`C:/Users/15146/loop/dsh-paper-workbench/open198`；A`a/{prepare.mjs,probe.mjs,review.mjs,REPORT.md,results.json,suite-result.json}`及必要日志，B`b/{prepare.mjs,probe.mjs,seed.py,harness.mjs,REPORT.md,result.json}`及暖冷日志。Leader独立raw Git blob重算A23/23、B87/87与固定树一致，见`leader-verification.json`，运行参数见`runtime-spec.json`；只审核原件，不代跑业务测试。A准备EISDIR/诊断接缝、B初轮15P/1F文案顺序断言、Leader初次误读after摘要字段均修正并披露，不计产品缺陷或累计最终覆盖；B新随机库完整重跑21P。两路业务公网fetch尝试0；没有打包封卷或清理目录。
- **日更与边界**：PR351于2026-12-13T17:48:15Z合入dev，24h门槛为2026-12-14T17:48:15Z；本轮只追加`agent/loop-memory`账本。保留历史原始Buffer前缀，仅本文件变更，按旧blob SHA校验提交并远端原字节读回。A故障接缝、B DOM/VM/平台夹具与本机合成PDF不等同真实DSH/浏览器/OS选择器或真实故障；未测用户库/付费模型/OCR/Vault、PG/MySQL、物理断电/真实满盘/真实权限、跨进程并写、长路径/其他OS/Node、完整npm/CI。

<!-- loop-v4-open:open-20261213T193052Z result:NO_NEW_FINDING issue:none -->

## Open199 · 2026-12-13T20:30Z · dev@3c0d2824971364706ee28c9579c60b51e9ce1607

- **裁决**：A `NEW_FINDING`、B `NO_NEW_FINDING` / fingerprint=null；本轮仅创建 [#356](https://github.com/qianxi-00/dsh-paper-workbench/issues/356)，P2，fingerprint=`download-pdf-ignores-short-write-publishes-truncated-copy-blocks-reimport`。在线PDF下载忽略成功短写，截短副本仍入库，暖/冷普通重导被既有DOI去重且不恢复；未修复，不关闭既有单。Issue正文完整脚本、验收和边界已远端逐字读回，v4 dedupe返回duplicate:false并绑定#356。
- **固定基线与调度**：tree `114978940d5ac6790b7a845333a4a9b8f3fd648e`，固定SHA对应CI49156260899 success；Leader1036、A1037、B1038。专属Bot新原生chat为A`4063caf6-dec8-446a-b086-d993542ad1bf`、B`e7f22085-4b74-4647-a685-d096739b3f75`，READY/done后正式question；两正式turn_context均核实codex/xingchiapi/gpt-6.1-sol/xhigh，无嵌套代理，守卫峰值5/6。两贡献均done且已释放精确原生ID槽位，Leader分阶段释放/重入不影响其他轮次。
- **A动态证据**：真实本机HTTP完整发送981B两页合成PDF，只在真实FileHandle.write边界令一次写入17B并返回bytesWritten=17；原下载/文件关闭/rename/API/store/PyMuPDF未改。单块下载回报981B却发布17B，多块发布798B；真实search.import成功建立copy记录，17B paper.pdf、pageCount0/hasTextfalse，PDF桥报“打开 PDF 失败：Failed to open stream”。解除条件后的暖重导及新PID冷读/正常重导仍同一ID、单记录和17B副本。源SHA256 `04120ed898957c78ba590d979d8d220dae0924a90965991b8d7fdc9a6057a042`，截短副本 `41f3f82f98d741e0f39db2388bdf90e75faa9fc209db9d3e3aa65dd192b67c72`。源PDF及邻接文件不变，API临时目录为空。
- **A命令与对照**：`node C:/Users/15146/AppData/Local/Temp/open199-a-9b943b88cf/probe.mjs run`，85P/9F/0S/0最终fixtureErrors，8业务Node PID+2冷PID，wrapper exit1；9红均为本指纹完整性断言。normal10P、short-once9P/2F、short-chunks9P/2F、EIO/rename EACCES/1000ms正文超时各9P、api-normal17P、api-short13P/5F；三short业务组exit1，其余5组exit0，冷PID exit0仅表示完成观测。正常下载逐字一致可读两页；错误与超时明确拒绝、保留旧目标、无.tmp，健康直接重下载完整。原test-net-proxy另5P/0F/exit0。定位arxiv.js:1336/1338/1340/1343/1344、index.js:835/892/893/900/1786、store.js:659/660。
- **B限定无新增**：完整原app事件与paper_library.execute→真实API/store/RAG，覆盖元信息并发不同字段、Unicode分类编辑/拒绝/取消/清空、智能分类单篇标签应用、侧栏新旧标签/题名/年份筛选、全库原Enter与scope change、doc/trans/notes来源及新旧分类过滤。`node C:/Users/15146/AppData/Local/Temp/open199-b-w4jvZd/probe.mjs run`，SQLite暖21P/冷4P、JSON暖21P/冷4P，共50P/0F/0S/0最终fixtureErrors，四业务PID及runner exit0、业务fetch尝试0；邻篇meta字节保全。书目meta/index共用JSON文件层，不称双DB存储验收。app.js:2726/2752/2881/2924/2936/3021/3270/3296/12017/12089/12104，tools.js:96/167、index.js:1317/1382/1393/1419/1436/1457、store.js:674、rag.js:305/328/373/406/892/909/918/931。
- **全状态去重与基线界定**：Leader20:48:49Z刷新145业务Issue（63OPEN/82CLOSED，74CLOSED+fixed-in-dev、0needs-human）、8开放PR、135条Issue评论，完整双分支ledger/LESSONS，含#78七项/#87；本指纹/短写关键词无匹配。A另查6近邻4评论及开放PR评论/审查0；#160复制抛错后已发布与本次成功写入字节不足不同，#341下游源句柄、#354回收站维持原单。B保留#103/#179/#278/#255/#144/#205/#296原归属。A报告另一SHA04307c81来自本地dev；Leader最终origin/dev仍固定3c0d2824，相关远端diff为空，结论仅绑定固定SHA。L-015 Seen4已晋升AGENTS§4，不重复提案。
- **原件与验证归属**：Leader根`C:/Users/15146/loop/dsh-paper-workbench/open-20261213T203052Z`；A随机根`C:/Users/15146/AppData/Local/Temp/open199-a-9b943b88cf`含probe/results/review/REPORT.txt、8业务日志及冻结source，B随机根`C:/Users/15146/AppData/Local/Temp/open199-b-w4jvZd`含probe/result/blob-check/dedupe/REPORT.md、四暖冷日志及冻结app。Leader独立原始Git blob重算A50/50、B271/271一致，见leader-verification.json，只核证不代跑业务测试。A早期EIO错误分类断言过窄、B首轮按钮文案定位失败均修正夹具并保留历史，不累计产品失败或最终覆盖；无封卷。
- **日更与边界**：PR351于2026-12-13T17:48:15Z合入dev，24h门槛为2026-12-14T17:48:15Z；本轮只追加agent/loop-memory单文件，保全既有原始Buffer前缀并远端逐字读回。短写为真实句柄受控条件，不推断真实介质发生概率；B为DOM/VM原事件，不替代真实DSH/浏览器。未测用户PDF/库、模型/OCR、公网、Vault、PG/MySQL、跨进程并写、真实介质故障/断电、其他OS/Node及完整npm/CI；不声称源PDF丢失。

<!-- loop-v4-open:open-20261213T203052Z result:NEW_FINDING issue:356 -->


## Open200 · 2026-12-13T21:30Z · dev@82d80ba4c3170994c10d53f8949c1f350886b4cd

- **轮次与结果**：`open-20261213T2130Z`，固定 tree `8b7ab8c6857d9bb56c6675f69018937dc81857d8`；两专属 Bot 新原生 chat，正式任务 turn_context 均为 codex/xingchiapi/gpt-6.1-sol/xhigh，无嵌套 subagent，总并发守卫最高6/6。Leader全状态去重后创建本轮唯一合并 Issue [#358](https://github.com/qianxi-00/dsh-paper-workbench/issues/358)，两个独立P2分别验收，均尚未修复；完整复现脚本与验收清单已随Issue正文远端逐字读回。
- **A NEW_FINDING**：fingerprint `translate-job-startup-read-failure-poisons-hydrated-paper-prevents-resume`。普通s1章节翻译真实提交6/7段后正常pause；独立PID启动时该篇translate.job.json同步/异步读取窗口暂时EIO或EACCES，status归null且提前记hydrated。解除条件后同PID及新createApi仍status/list找不到任务，paperId/原jobId resume报“没有可继续的翻译任务”；第三PID可恢复原jobId/scope/section、只补p6且p7无译文。原断点/6段缓存/邻篇保全，未观察源数据丢失。translate-jobs.js:421/429/463/464/466/472/493/895/896，index.js:312/313/323/2703/2710，store.js:119/124/125/128。
- **A验证**：`node C:/Users/15146/AppData/Local/Temp/open200-a-21d5ae7bbb/probe.mjs run`；SQLite/JSON × control/EIO/EACCES × seed/故障或恢复/独立冷读，共18业务PID，144P/12F/0S/0fixtureErrors，4故障PID与runner exit1、其余14PID exit0。12红为同根status/list/resume重复观察；正常48P、故障seed24P、窗口32P/12F、冷恢复40P。原test-translate-jobs另12组P/0F/exit0；早期140P/12F不重复累计。验收同PID错误明确可重试、恢复原ID/范围/缓存、精确补缺及正常暂停/暖冷/无任务对照。
- **B NEW_FINDING**：fingerprint `markdown-export-drops-annotation-target-side`。原浮动菜单在原文/译文两侧各保存95%高亮及批注，笔记卡可区分原文/译文并正常跳回；原“导出Markdown”经paper.exportMarkdown把ann.target省略，两95%均为“高亮 · p.1”，在固定“原文标注与高亮”下失去来源侧，includeTrans=false亦然。文本/备注/页码与源标注保全，API/实际下载Blob字节一致。app.js:4126/4481/4485/5722/5808/5943，index.js:2725/2906/2941/2944，store.js:1166；契约README:23、guide:17。
- **B验证**：`node C:/Users/15146/AppData/Local/Temp/open200-b-Qvd5xF/probe.mjs run`；SQLite暖16P/4F、冷12P/4F，JSON同数，共56P/16F/0S/0最终fixtureErrors，四业务PID和runner exit1；16红均同一来源身份遗漏。原/译批注与高亮保存、回看、重开、页图高亮、笔记、下载名/MIME、源记录与邻篇保全对照通过；原test-reader-bridge另261P/0F/exit0。早期fileURL/合成doc元数据夹具问题修正后新随机库重跑，不计产品失败。验收orig/zh/混合、同页同摘录、批注/高亮、includeTrans两档及双引擎暖冷来源身份保全。
- **去重**：21:44:45Z全页刷新146业务Issue（63OPEN/83CLOSED、75CLOSED+fixed-in-dev、0needs-human）、135评论、8开放PR，建单前再次刷新仍146/8；双分支完整ledger/LESSONS与#78七项/#87无相同指纹。A与#195断点写失败/#203旧ID/#264双语管理器/#354回收站不同，B与#98定位/#294折叠/#233B模板证据等级/#291学术导出页高亮/#349学术导出读错不同；#356/PR357下载短写保留原单。两个v4指纹首次登记duplicate=false，最终均指向#358。
- **证据归属**：Leader独立raw Git逐字核对A42/42、B218/218均匹配固定BASE，见`C:/Users/15146/loop/dsh-paper-workbench/open-20261213T2130Z/leader-verification.json`；正式角色运行参数见同目录runtime-spec.json。Leader核证未代跑业务测试；两贡献item1043/1044已Done。业务公网fetch尝试均0；原始probe/result/日志留于上述随机临时根，无打包封卷。
- **日更与边界**：上次账本PR351于2026-12-13T17:48:15Z合入dev，24h门槛为2026-12-14T17:48:15Z，本轮仅追加agent/loop-memory单文件，保全既有原始Buffer前缀并远端读回。未测真实DSH/浏览器/剪贴板、用户PDF/库、模型/OCR、公网业务、真实介质/权限故障或断电、跨进程并写、PG/MySQL、其他OS/Node或完整npm/CI；受控读取窗口不证明真实故障概率，DOM/VM不代替宿主验证。

<!-- loop-v4-open:open-20261213T2130Z result:NEW_FINDING issue:358 -->

## Open201 · 2026-12-13T22:30Z · dev@da3e9afe4de5cd89dad1e221c1a9269b364b069d

- **裁决**：A 限定范围 `NO_NEW_FINDING` / fingerprint=null；B `NEW_FINDING`，仅创建 P2 [#360](https://github.com/qianxi-00/dsh-paper-workbench/issues/360)，尚未修复。fingerprint=`prompts-preview-custom-target-closure-uses-previous-language`；完整复现原件、验收清单和边界已随 Issue 正文远端逐字核对，v4 原子状态锁内绑定 #360，未制造第二张单。
- **基线与委派**：round `open-20261213T223000Z`，固定 tree `58b060f1c427d7fe01884023f9351ac7bce8a095`，push CI49169827896 六项成功；Leader1048。专属新原生 chat：A 初次 `04bfb118-c3d3-49e3-9053-2a26641dac78`、重试1 `05d84709-a1c3-4859-a29a-f22c34fb5764`，B `d89b76bf-47d3-4716-a051-484eb15a3b91`；READY/done 后投正式 question，正式 turn_context 核实 codex/xingchiapi/gpt-6.1-sol/xhigh，无嵌套，guard 峰值5/6。
- **A 用户结果**：原公开 loadLatestFeed→真实127.0.0.1 HTTP handler→createApi→原 arXiv 队列；合成来源保持正常前序，取消排队 Feed。原 controller abort 后8ms内 loading=false、刷新可用、无错误；服务端 signal 已取消，前序仍保持500ms时 UI 继续 idle，迟到响应不回填，后续正常请求成功。`node a-probe/ui-probe.mjs` 最终10P/0F/0S/0fixtureErrors/exit0，externalAttempts=0；首次9P不重复累计。
- **A 后端观察与界限**：`node a-probe/probe.mjs` 17P/2F/0S/0最终fixtureErrors/exit1；两个排队取消在576/565ms仍未结算且零额外来源调用，前序放行后取消并保留重试游标。两红仅500ms时效断言，未形成已证实用户故障；活动响应及3.2s间隔取消、正常前序、重试、配置/索引字节保全通过。原 `scripts/test-feed-cache-security.mjs` 为7叶+1父=8P/0F/0S/exit0，不把父测试另当业务场景。arxiv.js:318/337/362/2499、index.js:1823、server.js:636、app.js:379/8209。
- **A 历史**：首次 chat 因 `Codex stopped this response after a safety check` 无报告，中性功能描述新 chat 重试1完成。旧探针曾在监听取消前宣告started，未写result且Node自然exit0，不算通过；只修仓外探针接线，probe-incomplete.log保留。贡献1051已done，旧贡献1050交原Bot按INCOMPLETE/接续完成收口；不把后端排队延迟写作UI卡死，不声称固定总取消时限。
- **B 唯一发现**：设置→提示词与预设→目标语言“自定义语言”输入Korean→正文“实时预览”首击发送zh；第二次才为Korean，再输入Deutsch首击仍Korean。预定义ja对照正常；保存、独立进程冷读及真实createAi.translate合成接收端均用当前语言，刚才预览与实际System/User不一致。translate/title/review/adhoc/chat正文受影响；classify虽传旧target但默认正文不变，不声称分类错误。app.js:6589局部字符串被:6602闭包捕获，:7738–7739输入仅改草稿；:6595先重绘不能更新当前闭包。正常保存:8259/8270、index.js:2101、ai.js:1043/1275正确；契约v9-prompts-api.md:53/194。
- **B 验证与验收**：`node C:/Users/15146/AppData/Local/Temp/open201-b-da3e9afe/probe.mjs run` 暖69P/13F、冷71P/13F，共140P/26F/0S/0fixtureErrors，两个业务PID与runner exit1；26红为单根因重复观察。原test-prompts另45P/0F/0S/exit0。首击/连续改名/已保存后再编辑/预定义互切/六槽位当前target、保存重开冷读及实际组装一致；保留预览零写、未保存模板/兄弟设置与页签迟到隔离。首轮选择器TypeError和辅助命令ERR_AMBIGUOUS_MODULE_SYNTAX均为已纠正夹具准备问题，不计产品失败；贡献1049已done。
- **全状态去重**：Leader22:55:51Z完整刷新147业务Issue（63OPEN/84CLOSED，其中76CLOSED+fixed-in-dev、0needs-human）、212全状态PR（8开放，含Close200的#359→dev）、135条Issue评论与两分支完整ledger/LESSONS；新指纹精确无命中。邻近#343保存回包覆盖新草稿/#258页签迟到/#245局部重置/#325非法导入/#312术语容量/#337备份语言与本次触发/根因不同，#78七项/#87/#299已核。A核PR82礼貌队列、#137/PR321筛选与账本既有活动取消无新增；不改既有单归属。v4首次登记22:48:58Z duplicate=false；其后duplicate=true只命中本轮自有空issue条目，创建#360后持原子锁补绑定。
- **核证与原件**：Leader只核证不代跑业务测试，独立重算A44/44、B219/219原始Git blob及前后清单均匹配固定SHA，见 `C:/Users/15146/loop/dsh-paper-workbench/open201-20261213T223000Z/leader-verification.json`。A原件在同根a-probe（probe/ui-probe/result/ui-result/原专项日志），B在上述随机临时根（probe/fixture/run-suite/verify/result/suite-result与run-tgNvs9暖冷原日志）；少量必要原件，无封卷。主仓tracked干净；业务外网0，未改产品或用户库，两路测试进程0残留、执行guard已自行释放。
- **日更与边界**：最后日更PR351于2026-12-13T17:48:15Z合dev，24h门槛2026-12-14T17:48:15Z尚未到；仅向agent/loop-memory追加本段，保全历史原始Buffer前缀，普通非force push后远端逐字核对。未测真实DSH/浏览器视觉/输入法与真实取消控件、用户库/PDF/模型/OCR/Vault、公网业务、外部SQL、长队列全局资源占用、真实介质/断电、跨进程并写、其他OS/Node和完整npm/CI；不声称真实模型译错或持久配置丢失。

<!-- loop-v4-open:open-20261213T223000Z result:NEW_FINDING issue:360 -->

## Open202 · 2026-12-13T23:30:00Z · NO_NEW_FINDING
- **固定基线与结论**：`dev@da3e9afe4de5cd89dad1e221c1a9269b364b069d`，tree `58b060f1c427d7fe01884023f9351ac7bce8a095`；A/B 各自限定范围均 NO_NEW_FINDING，本轮新增 Issue 0、登记新指纹 0、修改既有 Issue 0。不以健康对照宣称其他开放问题已修复。
- **委派与并发**：Leader chat `bbfe124b-2765-464b-b598-8d66cf42778c`；A `6ea898ad-4153-4dec-9877-e801a8707649`/贡献1056、B `83e0e633-1c7c-4c87-af66-ea1571a8799b`/贡献1055，专属 Bot 新 chat；预检 READY/done 后再发正式 question。两路正式 turn_context 均为 `xingchiapi/gpt-6.1-sol`/`xhigh`，codex 由原生 agent 信息核实；无嵌套 agent，容量最高5/6。贡献均 done，执行 guard 均已释放。
- **全状态去重**：Leader 最终刷新148业务Issue（64 OPEN/84 CLOSED，76 CLOSED+fixed-in-dev、0 needs-human）、212全状态PR（8 OPEN）、135评论与dev/agent/loop-memory两分支完整ledger/LESSONS。#78七项、#87及已知不可复现/重复边界已核；无独立新fingerprint，不调用dedupe占位，不凑单。固定dev六矩阵CI全success；不沿用其结果声称探针或未来基线完整CI通过。
- **A 范围与结果**：已有译文自检报告后再次运行，SQLite BEFORE UPDATE拒绝本篇提交、JSON仅在本篇新报告renameSync时EACCES；真实API→review→store→DB两引擎均拒绝失败保存、保全旧报告并写失败任务日志，正常重试/重启读回一致。9段两批审校，模型无服务/第二批失败/非JSON/max-tokens均显式llmError并保留静态问题；第二批失败保留首批8条，健康两批9条。
- **A 验证与原件**：SQLite/JSON各seed/failure/cold-before/retry/cold-after，10独立业务PID，62 PASS/0 FAIL/0 SKIP/0最终fixtureErrors/外网尝试0，runner与业务进程exit0。原`test-review.mjs`37组PASS（夹具8叶PASS另计，不累加）。复跑 `node C:/Users/15146/AppData/Local/Temp/open202-a-68ef0f22d5/probe.mjs run`；原专项用同脚本`suite`。源码索引lib/index.js:2644/2656/2659/2664、review.js:361/433/448/509、store.js:1313/1319、db.js:479/990/1010。
- **A 去重与夹具边界**：#327/PR331目标语言、#103B切篇busy、#195/#358普通翻译断点/启动恢复、#337B备份语言、#286迁移日志均已有归属；本轮无新增。初次两个seed断言因JSON属性序列误红，改isDeepStrictEqual后新随机库重跑；早期日志/previous-result保留，准备期辅助命令错误不算产品失败。
- **B 范围与结果**：原设置页自定义术语批量粘贴→编辑/删除/添加→保存/导出→重开/独立PID冷读；非法行保留重试文本、大小写同名末项覆盖、Unicode/备注正确，草稿预览零配置写入、取消保全config字节、兄弟模板保全。499→500保全旧项，满额仍能更新，额外候选不入库、统计和禁用一致；原createAi.translate及公开预览均交付全部500映射，冷进程组装一致。
- **B 验证与原件**：`node C:/Users/15146/AppData/Local/Temp/open202-b-4f203b076e/probe.mjs run`，最终run-AOIpTb暖45/冷16，61 PASS/0 FAIL/0 SKIP/0fixtureErrors；原`test-prompts.mjs`另45 PASS，wrapper自身2项不累计；业务两PID/原专项/runner均exit0，外网尝试0。源码app.js:6423/6638/6656/6951/6996/7183/7283；API index.js:2038/2053/2090/2110，prompts.js:650/813/829/1069，契约v9-prompts-api.md:41/45/52。配置走JSON文件层，不声称双DB引擎验收。
- **B 去重与夹具边界**：与#312/PR335既有术语容量修复重叠，仅补批量编辑/取消/冷读健康证据；#325/PR328、#343、#360、#245、#258、#160/PR359触发均已排除。首次run-Ee9MKp误用force使缓存命中、模型调用0后TypeError，属于夹具错误；改retranslate后新随机库重跑，probe-initial.mjs/原日志保留，不累计初次通过数。
- **Leader核证与隔离**：独立逐字比对固定Git原始blob，A45/45、B47/47匹配，两路前后文件不变；正式模型参数已复核。核证`C:/Users/15146/loop/dsh-paper-workbench/open-20261213T233000Z/leader-verification.json`；两随机临时根保留完整单文件探针、结果/原专项日志与必要合成库，无封卷。首次import前隔离数据与用户目录，测试子进程无凭据；未改产品、用户库或主仓tracked文件，未运行全套npm。
- **日更与边界**：最后日更PR351于2026-12-13T17:48:15Z合dev，下次门槛2026-12-14T17:48:15Z，本轮尚未到期，仅普通非force push滚动账本。原始Buffer历史前缀保全，新增段落规范LF，远端逐字核验后收口。未测真实DSH/浏览器视觉/系统剪贴板与真实下载、HTTP/SSE、用户PDF/库、真实模型/OCR/Vault、PG/MySQL、真实介质/权限/断电、跨进程并写、其他OS/Node和完整npm/CI。

<!-- loop-v4-open:open-20261213T233000Z result:NO_NEW_FINDING issue:none -->

## Open203 · 2026-12-14T00:30:54Z · INCOMPLETE / DISPATCH_DEFERRED

- **裁决与固定基线**：本轮两路产品巡检均NOT_DISPATCHED/INCOMPLETE；产品新发现0，不作NO_NEW_FINDING或已修复声明。固定dev `9ff6bb95b250aa8c8050bb47fea1d7cf56269395`、tree `2dbafde78de6358ff40c26685ed080c427615add`；主checkout dev干净。唯一新Issue [#362](https://github.com/qianxi-00/dsh-paper-workbench/issues/362) 为Leader已实际观察的Loop运行态P1：Orca工作区超过默认200条后完整性守卫持续拒绝派发，尚未修复。
- **守卫证据与隔离**：Leader chat `a81a412c-34a4-48a2-9803-df5eaf15683a`/父1060；在线guard重试3次均exit1，原文 `Orca session snapshot incomplete; guard deferred`。默认worktree ps返回200行/truncated=true；显式--limit2000返回202行/truncated=false/hostScope仅local、omittedHostIds=[]。活动仅本Leader及close chat `1c1132c7-7478-4d82-8686-bae221eaf188`，worker0；对照不代替在线guard。不启用offline、不删除工作区、不绕开专属Bot或6并发限制，无A/B新chat、无裸worker或嵌套代理。
- **运行态发现**：fingerprint=`loop-v4-native-snapshot-default-row-limit-blocks-dispatch`；v4.mjs:590–595对原生ps未请求扩大行数，随后正确拒绝截断；:691在acquireSession前读快照，故本轮未写guard。Issue含真实复现命令、影响边界及临时状态/CLI入口/第200行以后活动/7并发拒绝/未知身份保留等验收清单。Leader仅状态排查及定位，未修代码或代跑业务测试，不把固定2000视为任意规模的充分解法。
- **全状态去重**：148业务Issue=63OPEN/85CLOSED、77CLOSED+fixed-in-dev、0needs-human；212全状态PR=7OPEN/0指向dev，135Issue评论；四份完整dev/rolling ledger/LESSONS、#78七项与closed/fixed-in-dev #87均核对。精确运行态关键词无命中，v4首次dedupe=false；#107活跃QA保留/#134清理自锁/#350陈旧锁回收不同根因。仅Leader创建362并逐字回读OPEN+bug正文，不修改既有Issue；本轮未派产品调研，不声称完成产品范围验收。
- **账本日更与教训**：最近日更PR351 mergedAt=2026-12-13T17:48:15Z，下一24h门槛2026-12-14T17:48:15Z，未到期，不提重复账本PR。仅在固定agent/loop-memory追加本段，原始Buffer完整历史前缀保全、普通非force push后远端逐字读回。两支L-015 Seen4规则已在AGENTS§4，不重复晋升。
- **交付与边界**：运行态证据diagnostic.json及Issue正文附父1060，源快照根`~/loop/dsh-paper-workbench/open-20261214T003054Z`；无封卷。本轮精确release本人guard并确认不存在，无workerguard可释放；不动Close142 claim/guard、旧轮状态、merge-lock或发布审批。后续Close依GitHub优先级处理362；全套npm/CI、真实DSH/浏览器/模型/OCR/用户库与其他OS均未测。

<!-- loop-v4-open:open-20261214T003054Z result:INCOMPLETE issue:362 -->
## Open204 · 2026-12-14T01:31:13Z · INCOMPLETE / DISPATCH_DEFERRED

- **本轮裁决**：A/B两路均NOT_DISPATCHED/INCOMPLETE；新增Issue0，不将未执行产品巡检记为NO_NEW_FINDING。固定dev `9ff6bb95b250aa8c8050bb47fea1d7cf56269395`、tree `2dbafde78de6358ff40c26685ed080c427615add`，主checkout dev干净。Leader chat `bef36476-9309-4094-830e-e4a6e268fef6`，父事项1064。
- **在线守卫**：`node scripts/loop/v4.mjs guard --role leader --round open-20261214T013113Z --session bef36476-9309-4094-830e-e4a6e268fef6` 共3次均exit1：`Orca session snapshot incomplete; guard deferred`。原生默认worktree ps返回200行/truncated=true，显式--limit2000返回203行/truncated=false；均仅local且omittedHostIds=[]。完整对照及agent list均仅本Leader与close chat `4cb3297f-34b5-42fe-b7a3-b893987af634` working，未以该对照代替在线守卫。
- **故障去重与不派发**：现象和fingerprint `loop-v4-native-snapshot-default-row-limit-blocks-dispatch` 与OPEN+bug [#362](https://github.com/qianxi-00/dsh-paper-workbench/issues/362) 相同；v4 dedupe duplicate=true（本地旧记录issue仍null，GitHub/账本明确对应362），不重复建单、不追加同质评论。不改守卫、不启offline、不删除工作区或另起裸worker，无A/B新chat、subagent及needs_you。
- **GitHub及记忆核对**：全分页149业务Issue=64OPEN/85CLOSED，其中77CLOSED+fixed-in-dev、0needs-human；213全状态PR、8OPEN，其中指向dev仅PR361；135条Issue评论。双支ledger/LESSONS全文取原始blob并核查范围/指纹；含#78七项、closed+fixed-in-dev #87及#107/#134/#350；同故障关键词只命中362。
- **既有开发边界**：PR361仍OPEN/Draft，head `f550648922a1b83b346a94dd1cfb8d9eb9d3e503`，六矩阵CI `49190799095` 全SUCCESS；返工与后续独立QA由原Close202父事项1058继续负责，本轮未重复派发、合并或关闭142，不把CI绿视为QA通过。
- **账本与教训**：最近日更PR351 mergedAt=2026-12-13T17:48:15Z，下一24h门槛2026-12-14T17:48:15Z，未到期不提新账本PR。两支L-015 Seen4的严格JSON读改写及提交后partial/committed规则已在AGENTS§4，无新增重复晋升。仅在agent/loop-memory追加本段，保留原始Buffer历史前缀，普通非force push后远端逐字核验。
- **交付与收口**：证据根 `C:/Users/15146/loop/dsh-paper-workbench/open-20261214T013113Z`，diagnostic.json及ledger-proof.json附父事项，无封卷。精确release本人guard返回released=false/activeCount2，确认本轮从未登记；无本轮worker守卫，保留其他轮guard/claim/merge-lock与发布授权状态。未执行产品专项、完整npm/CI、真实DSH/浏览器、用户文库、模型/OCR或其他OS验证。

<!-- loop-v4-open:open-20261214T013113Z result:INCOMPLETE issue:362 -->

## Open205 · 2026-12-14T02:30:57Z · INCOMPLETE / DISPATCH_DEFERRED

- **本轮裁决与基线**：open-a/open-b均NOT_DISPATCHED/INCOMPLETE；新增Issue0，不将未执行的产品巡检记为NO_NEW_FINDING。固定dev `2c485c1c10c211aef47a783d19f4e269acfec3e5`、tree `1dccb41bb2c4ded23d3daef509e4d7f97bac8cf4`；主checkout tracked干净。Leader原生chat `95554e82-a69f-4c70-86c9-78c0901b1f72`，父事项1067。
- **守卫与实际对照**：在线guard共3次exit1，原文 `Orca session snapshot incomplete; guard deferred`。默认worktree ps为200/204行、truncated=true；显式--limit2000为204/204、truncated=false，hostIds仅local/omittedHostIds=[]。完整对照及agent list仅本Leader working，worker-list活动0；仅用于定位，未代替在线guard，不启offline或放宽完整性门禁，无执行Bot新chat或嵌套代理。
- **故障去重**：fingerprint=`loop-v4-native-snapshot-default-row-limit-blocks-dispatch`，v4 dedupe duplicate=true（旧本地issue字段仍null，GitHub及历史账本对应OPEN+bug [#362](https://github.com/qianxi-00/dsh-paper-workbench/issues/362)）。当前v4.mjs:652仍以默认容量调用ps，:655–656拒绝截断，:752在登记前取快照；不重复建单或追加同质评论。
- **GitHub与记忆核对**：02:33:30Z全分页149业务Issue=63OPEN/86CLOSED，其中78CLOSED+fixed-in-dev、0needs-human；214全状态PR=8OPEN，指向dev仅PR363。两分支完整ledger/LESSONS均读取并核对指纹，含#78七项、CLOSED/fixed-in-dev #87、刚关闭#142及相关评论；相同故障指纹只命中362。
- **既有交付边界**：PR361已MERGED、#142已CLOSED/fixed-in-dev；固定dev push CI49197409566六矩阵全SUCCESS。新开放兼容PR363 head `7c74aae22faecb01e954867bae235fddc3788c01` 当次读取为5项FAILURE/1项IN_PROGRESS，属于其候选检查，不能据此判dev红；本轮不处理其开发/QA/合入。
- **日更与教训**：最近账本PR351于2026-12-13T17:48:15Z合入，下一24h门槛2026-12-14T17:48:15Z（北京时间12-15 01:48:15），本轮未到，不提重复PR。双支唯一Seen>=3条目L-015 Seen4已晋升固定AGENTS第55–56行，不重复提案。仅在agent/loop-memory追加本段、保全原始Buffer前缀，普通非force push并远端逐字读回。
- **收口与验证范围**：执行精确guard --session本chat --release返回released=false/activeCount1，确认本轮登记前已被拒绝；本轮无worker槽位，不释放其他轮守卫。证据根`~/loop/dsh-paper-workbench/open-20261214T023057Z`，仅精简diagnostic/ledger-proof文件，无封卷。未跑产品专项、完整npm/CI、真实DSH/浏览器、用户库、模型/OCR或其他OS验证。

<!-- loop-v4-open:open-20261214T023057Z result:INCOMPLETE issue:362 -->

## Open206 · 2026-12-14T04:33:13Z · INCOMPLETE / DISPATCH_DEFERRED

- 固定 `origin/dev` 为 `1574844da3932f25149b48951a5d4fec40ae42e4`，tree `298f40122d998c3454a29f76821e1fdf62d72968`。Leader 会话 `7a725a31-1a59-42de-9860-f5bb46f84b89`。
- 在线守卫首次检查及 3 次重试均在登记前返回 `Orca session snapshot incomplete; guard deferred`。默认查询仅返回 200/204 行，`truncated=true`。只读对照 `--limit 2000` 得到 204 行、`truncated=false`、遗漏主机 0，目标范围内仅本轮 Leader 运行，活动 worker 为 0。
- `open-a` 与 `open-b` 均为 `NOT_DISPATCHED`，两路产品巡检均未执行。`v4 dedupe` 判定 `loop-v4-native-snapshot-default-row-limit-blocks-dispatch` 重复，GitHub 和滚动账本均指向 [#362](https://github.com/qianxi-00/dsh-paper-workbench/issues/362)。新增 Issue 0。
- GitHub 全分页核对 149 个 Issue（63 开放、86 关闭，其中 78 个已关闭且带 `fixed-in-dev`，`needs-human` 共 0）、123 条 Issue 评论及 6 个开放 PR，包含 #78 的 7 项与已关闭的 #87。已比对两分支账本及 LESSONS，L-015 的 Seen 为 4，规则已在 AGENTS.md 第 55–56 行。
- 上次日更 [#351](https://github.com/qianxi-00/dsh-paper-workbench/pull/351) 于 2026-12-13T17:48:15Z 合入，下一次满 24 小时为 2026-12-14T17:48:15Z。本轮仅更新滚动账本。

<!-- loop-v4-open:open-20261214T043313Z result:INCOMPLETE issue:362 -->

## Open210 · 2026-12-14T08:34:13Z · INCOMPLETE / DISPATCH_DEFERRED

- 固定 `origin/dev` 为 `45c3f32ab65710e6d60f685ff981dd2c1b7d38bf`，tree `6d9716c83651d7c1ffa44e61e7d3d2ef6358e491`。[CI 49236720527](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/49236720527) 六项均通过。
- Leader 登记和派发前复核均为 6/6。完整工作区快照显示 3 个 Leader、1 个 open-a、2 个 open-b 会话正在运行。按并发规则，本轮 open-a 与 open-b 均为 `NOT_DISPATCHED`，产品巡检顺延。无候选指纹，新增 Issue 0。
- 已核对 GitHub 全部 149 个 Issue（62 开放、87 关闭，其中 79 个已关闭且带 `fixed-in-dev`，`needs-human` 共 0）、#78 的 7 项、#87、6 个开放 PR，以及 `dev` 和 `agent/loop-memory` 两份账本与教训。L-015 的 Seen 为 4，规则已写入 AGENTS.md 第 55–56 行。
- 上次账本日更 [#351](https://github.com/qianxi-00/dsh-paper-workbench/pull/351) 于 2026-12-13T17:48:15Z 合入，至 2026-12-14T17:48:15Z 满 24 小时。本轮仅追加滚动账本。

<!-- loop-v4-open:open-20261214T083413Z result:INCOMPLETE -->

## Open211 · 2026-12-14T09:33:33Z · INCOMPLETE / DISPATCH_DEFERRED

- 固定 `origin/dev` 为 `2edffc9742cb373ce859f6bd32abd4777a9a1052`，tree `be908720515982f80cf4dd29afb01d6236e0271e`。[CI 49248844893](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/49248844893) 六项均通过。
- 在线守卫首次及前两次重试计入 7 个会话，拒绝登记。第三次重试和派发前复核均为 6/6。完整快照显示 5 个运行中的会话，另有 Open207 的 Leader 登记缺少终态确认，按规则保留。`open-a` 和 `open-b` 均为 `NOT_DISPATCHED`，本轮产品巡检顺延，无候选指纹，新增 Issue 0。
- 已核对 GitHub 全部 149 个 Issue（62 开放、87 关闭，其中 79 个已关闭且带 `fixed-in-dev`，`needs-human` 共 0）、125 条评论、#78 的 7 项、#87 及 6 个开放 PR。已读取 `dev` 和 `agent/loop-memory` 两支账本与教训。L-015 的 Seen 为 4，根 AGENTS.md 第 55–56 行已覆盖。
- 上次账本日更 [#351](https://github.com/qianxi-00/dsh-paper-workbench/pull/351) 于 2026-12-13T17:48:15Z 合入，至 2026-12-14T17:48:15Z 满 24 小时。本轮仅追加滚动账本。

<!-- loop-v4-open:open-20261214T093333Z result:INCOMPLETE -->

## Open209 · 2026-12-14T07:40:16Z · 两项 P2 · [#371](https://github.com/qianxi-00/dsh-paper-workbench/issues/371)

- 两路固定 `dev@45c3f32ab65710e6d60f685ff981dd2c1b7d38bf`，tree `6d9716c83651d7c1ffa44e61e7d3d2ef6358e491`。[CI 49236720527](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/49236720527) 六项通过。巡检期间 dev 前移至 `2edffc97`，复现计数取固定提交。
- A · OPEN · `rag-first-document-build-leaves-import-index-empty`。新导入 PDF 首次打开已有两段正文，单篇可查，全库 doc/all 与 Agent 均为零命中。更新页码、重开和新进程仍漏检，手动重建索引后均恢复。SQLite FTS5 和 JSON BM25 共 224 条断言通过、30 条失败，原检索图谱专项 12/12 通过。使用内存文件和模拟进程传输，物理磁盘与真实 PDF 子进程待验。
- B · OPEN · `reader-selection-translation-failed-stream-saves-partial`。划词精译返回首段后中断，用户仍可复制并保存缺少限定语的残句，两库重开可见。两轮各 56 条通过、16 条失败、0 跳过，失败均集中于首段后中断。使用阅读器 DOM/VM、合成模型和剪贴板，真实 DSH、浏览器、在线模型、取消与网络断流待验。
- 建单前核对 149 个 Issue（62 开放、87 关闭，含 79 个关闭且带 `fixed-in-dev`，`needs-human` 为 0）、125 条 Issue 评论、6 个开放 PR、#78 七项、#87 及两支账本与教训。#223 为批注清除，#233 为重建读取失败，#278 为清空检索后的旧回包，#315 为用量统计。两条指纹 `v4 dedupe` 均首次登记，共建 1 单。
- 调度复核发现 B 路就绪预检在守卫拒绝后提前启动，08:19:53–08:20:42 UTC 共 7 个回合重叠，超过 6 个会话的上限。两路正式巡检各自通过守卫后先后执行，均已结束并释放槽位。上次账本日更 [#351](https://github.com/qianxi-00/dsh-paper-workbench/pull/351) 于 2026-12-13T17:48:15Z 合入，本轮距上次合入不足 24 小时。

<!-- loop-v4-open:open-20261214T074016Z result:NEW_FINDING issue:371 -->

## Open213 · 2026-12-14T11:33:33Z · INCOMPLETE / DISPATCH_DEFERRED

- 固定 `origin/dev` 为 `4370b5e634f0501eff3642b2dcb84e3f64d5e220`，tree `c44ad10027b12a468ce3d248a9c128153270ea97`。[CI 49273507845](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/49273507845) 六项均通过。
- 在线守卫首次检查和三次重试均报 7/6。首次完整快照含 7 个运行中的会话。派发前复核降至 6/6，Leader 登记成功。`open-a` 和 `open-b` 均为 `NOT_DISPATCHED`，两路产品巡检顺延。本轮无候选指纹，新增 Issue 0。
- 已核对全部 150 个 Issue（63 开放、87 关闭，其中 79 个已关闭且带 `fixed-in-dev`，`needs-human` 共 0）、126 条 Issue 评论、#78 的 7 项、#87、8 个开放 PR 及 `dev` 和 `agent/loop-memory` 两支的账本与教训。
- 上次账本日更 [#351](https://github.com/qianxi-00/dsh-paper-workbench/pull/351) 于 2026-12-13T17:48:15Z 合入，至 2026-12-14T17:48:15Z 满 24 小时。本轮仅追加滚动账本。

<!-- loop-v4-open:open-20261214T113333Z result:INCOMPLETE -->

## Open212 · 2026-12-14T10:33:28Z · A 路 P2 · #376 · B 路 INCOMPLETE

- 固定 `origin/dev` 为 `2edffc9742cb373ce859f6bd32abd4777a9a1052`，tree `be908720515982f80cf4dd29afb01d6236e0271e`。[CI 49248844893](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/49248844893) 六项通过。建单前核对 `4370b5e634f0501eff3642b2dcb84e3f64d5e220`，期间只更新了版本和变更日志。
- **open-a · NEW_FINDING**　`classify-tag-only-apply-drops-secondary-topics` → [#376](https://github.com/qianxi-00/dsh-paper-workbench/issues/376)。本地规则无建议时，用户仅改标签，智能分类预览仍提交首个分类并覆盖原数组。按第二分类检索从 3 篇降至 2 篇，冷读和回收站恢复后仍少 1 篇。直接仅提交标签保留原分类。见 `assets/app/app.js:3313–3315,3346–3358,3588–3590`、`lib/classify.js:776–791`、`lib/store.js:765–776`。
- Windows / Node v24.22.3，仓内 DOM/VM 及真实 API、存储与检索。两次独立临时库复现，每次暖态 24 通过、4 失败，冷读 15 通过、4 失败，夹具错误 0。`node scripts/test-classify.mjs` 7 通过。未覆盖真实 DSH、物理浏览器、外部模型、外置数据库、跨平台及全量测试。
- **open-b · NOT_DISPATCHED**　在线守卫多次报 6/6 或 7/6。A 路结束归还槽位后复核仍达上限，体验与文档巡检顺延。
- 建单前核对全部 150 个 Issue（63 开放、87 关闭，已关闭 `fixed-in-dev` 79 个、`needs-human` 0 个）、126 条评论、#78 的 7 项、#87、8 个开放 PR 和双分支账本及教训。#103 涉及索引写入分叉，#179 涉及旧列表覆盖，#255 涉及逐篇写入失败。本例成功提交了截短的分类数组。`v4 dedupe` 首次登记返回 `duplicate=false`，新增 1 单。
- 上次日更 [#351](https://github.com/qianxi-00/dsh-paper-workbench/pull/351) 合入于 2026-12-13T17:48:15Z。至 2026-12-14T17:48:15Z 满 24 小时，本轮追加滚动账本。

<!-- loop-v4-open:open-20261214T103328Z fingerprint:classify-tag-only-apply-drops-secondary-topics issue:376 -->

## Open214 · 2026-12-14T12:33:33Z · INCOMPLETE / DISPATCH_DEFERRED

- 固定 `origin/dev` 为 `4370b5e634f0501eff3642b2dcb84e3f64d5e220`，tree `c44ad10027b12a468ce3d248a9c128153270ea97`。[CI 49273507845](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/49273507845) 六项通过。
- 在线守卫首次报 7/6，Leader 在 5/6 时登记成功。派发前三次复核均为 6/6，登记包括 3 个 Leader、1 个开发和 2 个 QA，可回收 0 个。`open-a`、`open-b` 均为 `NOT_DISPATCHED`，两路巡检顺延。本轮无候选指纹，新增 Issue 0。
- 已核对全部 151 个 Issue（64 开放、87 关闭，已关闭且带 `fixed-in-dev` 的有 79 个，`needs-human` 共 0 个）、128 条 Issue 评论、#78 的 7 项、#87、8 个开放 PR 及 `dev` 与 `agent/loop-memory` 两支的账本和教训。
- 上次账本日更 [#351](https://github.com/qianxi-00/dsh-paper-workbench/pull/351) 于 2026-12-13T17:48:15Z 合入，至 2026-12-14T17:48:15Z 满 24 小时。本轮仅追加滚动账本。

<!-- loop-v4-open:open-20261214T123333Z result:INCOMPLETE -->

## Open215 · 2026-12-14T13:34:59Z · INCOMPLETE

- 固定 `origin/dev` 为 `4370b5e634f0501eff3642b2dcb84e3f64d5e220`，tree `c44ad10027b12a468ce3d248a9c128153270ea97`。[CI 49273507845](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/49273507845) 六项通过。
- **open-b · INCOMPLETE**　登记 Leader 后并发为 5/6，优先补上轮顺延的 B 路。B 路核对固定目录树及 #144、#371、#376 后因上游服务繁忙中断。文库打开论文、翻页、切篇再返回时的显示页与保存页仍待隔离验证。复核时需与 #156 已修复的连续翻页定时保存首个页码问题区分。
- **open-a · NOT_DISPATCHED**　B 路登记后并发为 6/6。原 B 会话结束并释放后，重试派发前的前三次检查分别为 7/6、8/6、8/6，后续复核仍达上限。A 路与 B 路新会话重试均顺延。无可复现的新候选，新增 Issue 0。
- 已核对全部 151 个 Issue（64 开放、87 关闭，其中 79 个带 `fixed-in-dev`，全库 `needs-human` 为 0）、130 条 Issue 评论、#78 的七项、#87、#122、8 个开放 PR 及 `dev` 与 `agent/loop-memory` 两支的账本和教训。
- 上次账本日更 [#351](https://github.com/qianxi-00/dsh-paper-workbench/pull/351) 合入于 2026-12-13T17:48:15Z，至 2026-12-14T17:48:15Z 满 24 小时。

<!-- loop-v4-open:open-20261214T133459Z result:INCOMPLETE -->

## Open217 · 2026-12-14T15:34:13Z · INCOMPLETE / DISPATCH_DEFERRED

- 固定 `origin/dev` 为 `4370b5e634f0501eff3642b2dcb84e3f64d5e220`，tree `c44ad10027b12a468ce3d248a9c128153270ea97`。[CI 49273507845](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/49273507845) 六项通过。
- 四次在线守卫分别报 8/6、9/6、8/6、7/6，可回收会话 0 个。`open-a`、`open-b` 均为 `NOT_DISPATCHED`，可靠性和体验巡检顺延。本轮无候选指纹，新增 Issue 0。
- 核对 151 个 Issue（64 开放、87 关闭，已关闭的 `fixed-in-dev` 79 个，全库 `needs-human` 0 个）、130 条 Issue 评论、#78 七项、#87、#122 与 #121 的重复关系、8 个开放 PR 及 `dev` 与 `agent/loop-memory` 两支的账本和教训。
- 日更 [#351](https://github.com/qianxi-00/dsh-paper-workbench/pull/351) 于 2026-12-13T17:48:15Z 合入，至 2026-12-14T17:48:15Z 满 24 小时。本轮仅追加滚动账本。

<!-- loop-v4-open:open-20261214T153413Z result:INCOMPLETE -->

## Open218 · 2026-12-14T16:33:45Z · 两项 P2 · [#378](https://github.com/qianxi-00/dsh-paper-workbench/issues/378)

- 固定 `dev@1a71fe5ceec762cab1f83e4ba3c2f9d51920cc80`，tree `ffe5c351550e2152b902c1f7875dd23d822c9e57`。[基线 CI 49333802534](https://github.com/qianxi-00/dsh-paper-workbench/actions/runs/49333802534) 六项通过。
- A · OPEN · `reader-scroll-omits-per-paper-last-read-page`。原文页从 2 滚到 4，停留 520 ms 后会话已保存 A/4，逐篇记录仍为 A/2。切到 B 再打开 A，同进程与冷启动均请求第 2 页。反向滚动同样复现。手动跳页与直接恢复当前会话两组通过，原 `session-save` 5/5 通过。#156 / #347 处理延迟保存重放，#170 处理翻页按钮状态。
- B · OPEN · `citations-bibtex-export-unescaped-literal-braces-and-tilde`。源库和下载均为 3 条，BibTeX 重导只剩 2 条，字面左花括号造成漏篇，另一题名丢失花括号和波浪号。RIS 及补回转义的对照均保留 3 条原题名，原引用专项 9 项通过。#222 为入库字段裁剪，#224 为切换导出选项后的旧结果。
- 两路使用 Windows / Node v24.22.3、合成临时库、原界面 DOM/VM 及真实存储 API。真实 DSH、浏览器渲染及落盘、外部文献管理器和全套测试待验。
- 建单前核对 151 个 Issue（63 开放、88 关闭，其中 80 个带 `fixed-in-dev`，全库 `needs-human` 为 0）、132 条 Issue 评论、226 个 PR（7 个开放）、#78 七项、#87、#122 重复 #121 及两支账本和教训。两条指纹 `v4 dedupe` 均首次登记，建单后全库回读都只命中 #378。
- 两个专属 Bot 在新会话中并行巡检，正式派发前在线守卫均为 6/6。整点 Close219 自动启动后检测到 7/6，两个 Open 会话结束并释放后回到 5/6。上次日更 [#351](https://github.com/qianxi-00/dsh-paper-workbench/pull/351) 于 2026-12-13T17:48:15Z 合入，2026-12-14T17:48:15Z 满 24 小时。

<!-- loop-v4-open:open-20261214T163345Z result:NEW_FINDING issue:378 -->

## Open219 · 2026-12-14T17:33:21Z · P2 · [#380](https://github.com/qianxi-00/dsh-paper-workbench/issues/380)

- 两路独立复现同一问题，合并建单。固定 `dev@1a71fe5ceec762cab1f83e4ba3c2f9d51920cc80`，tree `ffe5c351550e2152b902c1f7875dd23d822c9e57`，CI 49333802534 六项通过。两路使用专属新会话，在线守卫达 6/6 时暂缓 B 路，容量释放后并行执行，回报后各自槽位均已释放。
- OPEN · `single-paper-json-backup-omits-page-highlights`，同一问题的另一指纹为 `db-single-paper-snapshot-omits-page-highlights`。笔记页把原文页高亮和对照页富标注合计，单篇 JSON 只导出数据库标注，遗漏 `notes.json` 中高亮的摘录、备注与位置。保留同库原论文和 ID，逐条删除再导入原包，重开后仅页高亮、仅富标注、各一条三组从 1、1、2 条变为 0、1、1 条。Markdown 仍有摘录和备注，邻篇完整。
- Windows / Node v24.22.3，原应用 DOM/VM 与真实 API，合成数据，SQLite 和 JSON 均复现。A 运行 `node probe.mjs run` 得 88 通过、20 失败。B 的 `node check219.mjs` 两轮各 126 通过、24 失败。均为 0 跳过、0 夹具错误，失败集中在同一遗漏。工单附最小 API 复现，每种引擎各 1 通过、2 失败。真实 DSH、PDF 渲染及外置数据库待验。
- 核对两支账本、LESSONS、133 条 Issue 评论和 226 个 PR（6 个开放）。建单前 153 个 Issue，其中已关闭且带 `fixed-in-dev` 的有 81 个，`needs-human` 为 0。#78 的跨库迁移、#87 的切篇回包、#122 与 #121 的重复记录、#289 的批量清空、#291 的学术模板和 #337 的段落语言均已排除。两个指纹首次登记，GitHub 回读只命中 #380。

<!-- loop-v4-open:open-20261214T173321Z result:NEW_FINDING issue:380 -->
