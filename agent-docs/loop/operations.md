# Loop v4.1 运维与常用命令速查

## 1. 日常状态、并发、合并队列与熔断管理
```powershell
node scripts/loop/v4.mjs status
node scripts/loop/v4.mjs env-check
node scripts/loop/v4.mjs merge-lock --pr <N> --round <R> [--drift-count <K>]
node scripts/loop/v4.mjs merge-lock --pr <N> --round <R> --release [--failed]
node scripts/loop/v4.mjs rework --issue <N> --round <R> --reason "..."
node scripts/loop/v4.mjs rework --issue <N> --reset
node scripts/loop/v4.mjs release-plan --current 1.3.0 --commits-json commits.json --patches-since-minor 0
```

## 2. 100 轮上限双保险核查
- 代理热配置：`C:\Users\15146\.config\billion-context\billion-context.json`（`xingchiapi/gpt-6.3-astra` 设为 `200000` 窗口 + 3 个备用摘要模型）。
- 实时状态确认：
  ```powershell
  curl -s --noproxy 127.0.0.1 http://127.0.0.1:8787/__bili/stats
  ```
- 若长会话接近 70 轮或撞上游 `400` 限制，用 `checkpoint` 落盘并新开 `ultra` 会话接力：
  ```powershell
  node scripts/loop/v4.mjs checkpoint --key issue-8 --issue 8 --role close-dev --stage FEATURE_QA --branch agent/fix-config-patch-race --sha <SHA> --worktree <PATH> --turns 70 --summary "..." --next "..."
  ```

## 3. 自动清理（支持先 dry-run 再 apply）
```powershell
node scripts/loop/cleanup.mjs --repo-root "C:/Users/15146/Job Coding/dsh-paper-workbench"
node scripts/loop/cleanup.mjs --repo-root "C:/Users/15146/Job Coding/dsh-paper-workbench" --apply
```
> 安全红线：未合并分支、非 Loop 前缀分支、活跃 worker 占用目录和含未提交源码改动的脏 worktree 均会被自动跳过并列在 `plan.skippedDirty` / `plan.skippedUnmerged` 中告警。

## 4. 发版后插件市场 PR 与四源检查
```powershell
node scripts/loop/market.mjs --version 1.4.0
node scripts/loop/market.mjs --version 1.4.0 --apply
npm run distribution:check
```

## 5. 定时入口管理（均指向 `leader`，锁定 `codex` / `xingchiapi/gpt-6.3-astra` / `ultra`）
- `loop-close` Automation：`829dcef9-488b-4e54-95d4-63b7e03112a7`（`0 * * * *` `Asia/Shanghai`，每小时 `:00`）
- `loop-open` Automation：`fa4aaefb-1cdf-44d3-ac9a-1aecdf165e2f`（`30 * * * *` `Asia/Shanghai`，每小时 `:30`）
- 仅在单轮手动演练与熔断核验通过后，由 `orca automations edit <id> --enable` 启用。

## 6. Windows 代理卫生与并发测试
- 代理连接 GitHub/npm 出现 HTTP/2 流异常或 TLS 抖动时，先设置环境并重试 3–5 次：
  ```powershell
  $env:GODEBUG = 'http2client=0'
  git -c http.sslBackend=openssl fetch origin
  ```
- `npm test` 与 `posttest` 通过 [run-tests.mjs](../../scripts/run-tests.mjs) 并发隔离运行（PR #88 提速改造），本地可传 `--serial` 或 `--concurrency N` 调试；测试 Loop 模块务必传入临时 `--dir` 避免污染 `~/loop/dsh-paper-workbench/v4`。
