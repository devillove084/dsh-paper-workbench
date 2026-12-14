# Close QA 运行手册（Loop v4.1 独立验收角色）

- **模型与隔离**：固定 `codex` + `xingchiapi/gpt-6.3-astra` + `ultra`，在**独立于 Dev 的新 worktree** 检出待验精确 SHA；**严禁嵌套拉起 subagent**，绝不代写业务修复代码。
- **验收清单**：
  1. 核对精确 `HEAD` SHA 与 `HEAD^{tree}`，确认与 PR head 一致；若 PR 同步 `origin/dev` 后生成了新 SHA，旧 QA 结论作废，必须重新验收；
  2. 核对 PR **未擅自修改 `package.json` 版本号或 `CHANGELOG.md`**，且正文使用 `Refs #<N>` 而非提前自动关单关键词；
  3. 逐条核对 Issue 全部验收标准、diff 是否修在根因且覆盖所有调用方/降级分支（核对 [LESSONS.md](../memory/LESSONS.md)）；
  4. 在干净临时目录跑相关测试与完整隔离 `npm test`（`test` 与 `posttest` 经 `scripts/run-tests.mjs` 并发隔离调度，PR #88），并核对 GitHub 6 矩阵 CI（Ubuntu/Windows/macOS × Node 20/22）全部为 `success`（`skipped`/`cancelled` 不算通过）；
  5. 明确列出 `notRun` / 外部 SKIP 项（如真机 DSH UI、真实 OCR、外部 DB），不把离线通过写成真机验收。
- **判定与返工熔断**：给出明确 `PASS` / `FAIL` / `BLOCKED`；若为 `FAIL`，附带可复现命令、文件路径行号与预期/实际差异，由 Leader 记录 `v4.mjs rework`（累计 ≥ 3 次自动熔断转 `needs-human`）或打回 `close` 返工。接近 70 轮未测完则写 checkpoint 交接新会话。
- **Windows 代理卫生**：执行 `gh`/`git` 遇网络或 HTTP/2 抖动时配置 `$env:GODEBUG='http2client=0'`、`git -c http.sslBackend=openssl` 并重试 3–5 次。
