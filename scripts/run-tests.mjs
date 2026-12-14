#!/usr/bin/env node
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const REPO_ROOT = path.resolve(path.dirname(__filename), '..')

// Ordered slowest-first (LPT) based on measured CI timings so 4 workers start the heaviest suites at t=0.
export const SUITES = {
  test: [
    { id: 'scripts/test-layout-legacy-replay.mjs', runtime: 'node', args: ['scripts/test-layout-legacy-replay.mjs'] },
    { id: 'scripts/test-loop-v4.mjs', runtime: 'node', args: ['scripts/test-loop-v4.mjs'] },
    { id: 'scripts/test-search-pagination.mjs', runtime: 'node', args: ['scripts/test-search-pagination.mjs'] },
    { id: 'scripts/test-reader-bridge.mjs', runtime: 'node', args: ['scripts/test-reader-bridge.mjs'] },
    { id: 'scripts/test-reader-zoom.mjs', runtime: 'node', args: ['scripts/test-reader-zoom.mjs'] },
    { id: 'scripts/test-arxiv-feed.mjs', runtime: 'node', args: ['scripts/test-arxiv-feed.mjs'] },
    { id: 'scripts/test-bilingual-pdf.mjs', runtime: 'node', args: ['scripts/test-bilingual-pdf.mjs'] },
    { id: 'scripts/test-release-safety.mjs', runtime: 'node', args: ['scripts/test-release-safety.mjs'] },
    { id: 'scripts/test-search-sources.mjs', runtime: 'node', args: ['scripts/test-search-sources.mjs'] },
    { id: 'scripts/test-layout-replay.mjs', runtime: 'node', args: ['scripts/test-layout-replay.mjs'] },
    { id: 'scripts/test-library-audit.mjs', runtime: 'node', args: ['scripts/test-library-audit.mjs'] },
    { id: 'scripts/test-arxiv.mjs', runtime: 'node', args: ['scripts/test-arxiv.mjs'] },
    { id: 'scripts/test-figure-cache.mjs', runtime: 'node', args: ['scripts/test-figure-cache.mjs'] },
    { id: 'scripts/test-install-agent.mjs', runtime: 'node', args: ['scripts/test-install-agent.mjs'] },
    { id: 'scripts/test-pdf-quality.py', runtime: 'python', args: ['scripts/test-pdf-quality.py'] },
    { id: 'scripts/test-score-layout.py', runtime: 'python', args: ['scripts/test-score-layout.py'] },
    { id: 'scripts/quality/test_cli.py', runtime: 'python', args: ['scripts/quality/test_cli.py'] },
    { id: 'scripts/test-doc.mjs', runtime: 'node', args: ['scripts/test-doc.mjs'] },
    { id: 'scripts/test-doc-recovery.mjs', runtime: 'node', args: ['scripts/test-doc-recovery.mjs'] },
    { id: 'scripts/test-annotations-and-ui.mjs', runtime: 'node', args: ['scripts/test-annotations-and-ui.mjs'] },
    { id: 'scripts/test-pdf-bridge.mjs', runtime: 'node', args: ['scripts/test-pdf-bridge.mjs'] },
    { id: 'scripts/test-tools.mjs', runtime: 'node', args: ['scripts/test-tools.mjs'] },
    { id: 'scripts/test-loop-env.mjs', runtime: 'node', args: ['scripts/test-loop-env.mjs'] },
    { id: 'scripts/test-translate-jobs.mjs', runtime: 'node', args: ['scripts/test-translate-jobs.mjs'] },
    { id: 'scripts/test-retranslate-resume.mjs', runtime: 'node', args: ['scripts/test-retranslate-resume.mjs'] },
    { id: 'scripts/test-translate-lifecycle.mjs', runtime: 'node', args: ['scripts/test-translate-lifecycle.mjs'] },
    { id: 'scripts/test-translation-persistence.mjs', runtime: 'node', args: ['scripts/test-translation-persistence.mjs'] },
    { id: 'scripts/test-figures.mjs', runtime: 'node', args: ['scripts/test-figures.mjs'] },
    { id: 'assets/pdf_tool.py --self-test', runtime: 'python', args: ['assets/pdf_tool.py', '--self-test'] },
    { id: 'scripts/test-ai.mjs', runtime: 'node', args: ['scripts/test-ai.mjs'] },
    { id: 'scripts/test-prompts.mjs', runtime: 'node', args: ['scripts/test-prompts.mjs'] },
    { id: 'scripts/test-browse-history.mjs', runtime: 'node', args: ['scripts/test-browse-history.mjs'] },
    { id: 'scripts/test-safety.mjs', runtime: 'node', args: ['scripts/test-safety.mjs'] },
    { id: 'scripts/test-smoke.mjs', runtime: 'node', args: ['scripts/test-smoke.mjs'] },
    { id: 'scripts/test-toc-structure.mjs', runtime: 'node', args: ['scripts/test-toc-structure.mjs'] },
    { id: 'scripts/test-db-drivers.mjs', runtime: 'node', args: ['scripts/test-db-drivers.mjs'] },
    { id: 'scripts/test-db-import.mjs', runtime: 'node', args: ['scripts/test-db-import.mjs'] },
    { id: 'scripts/test-page-identity.mjs', runtime: 'node', args: ['scripts/test-page-identity.mjs'] },
    { id: 'scripts/test-net-proxy.mjs', runtime: 'node', args: ['scripts/test-net-proxy.mjs'] },
    { id: 'scripts/test-pdf-download.mjs', runtime: 'node', args: ['scripts/test-pdf-download.mjs'] },
    { id: 'scripts/test-copy-import.mjs', runtime: 'node', args: ['scripts/test-copy-import.mjs'] },
    { id: 'scripts/test-config-concurrency.mjs', runtime: 'node', args: ['scripts/test-config-concurrency.mjs'] },
    { id: 'scripts/test-settings-topics.mjs', runtime: 'node', args: ['scripts/test-settings-topics.mjs'] },
    { id: 'scripts/test-host-auth.mjs', runtime: 'node', args: ['scripts/test-host-auth.mjs'] },
    { id: 'scripts/test-ocr-cancel.mjs', runtime: 'node', args: ['scripts/test-ocr-cancel.mjs'] },
    { id: 'scripts/test-obsidian.mjs', runtime: 'node', args: ['scripts/test-obsidian.mjs'] },
    { id: 'scripts/test-store.mjs', runtime: 'node', args: ['scripts/test-store.mjs'] },
    { id: 'scripts/test-loop-release.mjs', runtime: 'node', args: ['scripts/test-loop-release.mjs'] },
    { id: 'scripts/test-paper-context.mjs', runtime: 'node', args: ['scripts/test-paper-context.mjs'] },
    { id: 'scripts/test-doc-layout.mjs', runtime: 'node', args: ['scripts/test-doc-layout.mjs'] },
    { id: 'scripts/test-layout-model.mjs', runtime: 'node', args: ['scripts/test-layout-model.mjs'] },
    { id: 'scripts/test-conv.mjs', runtime: 'node', args: ['scripts/test-conv.mjs'] },
    { id: 'scripts/test-db.mjs', runtime: 'node', args: ['scripts/test-db.mjs'] },
    { id: 'scripts/test-layout-archive.mjs', runtime: 'node', args: ['scripts/test-layout-archive.mjs'] },
    { id: 'scripts/test-explain-skills.mjs', runtime: 'node', args: ['scripts/test-explain-skills.mjs'] },
    { id: 'scripts/test-feed-cache-security.mjs', runtime: 'node', args: ['scripts/test-feed-cache-security.mjs'] },
    { id: 'scripts/test-layout-ir.mjs', runtime: 'node', args: ['scripts/test-layout-ir.mjs'] },
    { id: 'scripts/test-native-workbench.mjs', runtime: 'node', args: ['scripts/test-native-workbench.mjs'] },
    { id: 'scripts/test-jobs.mjs', runtime: 'node', args: ['scripts/test-jobs.mjs'] },
    { id: 'scripts/test-session.mjs', runtime: 'node', args: ['scripts/test-session.mjs'] },
    { id: 'scripts/test-layout-conservation.mjs', runtime: 'node', args: ['scripts/test-layout-conservation.mjs'] },
    { id: 'scripts/test-zhpdf.mjs', runtime: 'node', args: ['scripts/test-zhpdf.mjs'] },
    { id: 'scripts/test-layout.mjs', runtime: 'node', args: ['scripts/test-layout.mjs'] },
    { id: 'scripts/test-doctor.mjs', runtime: 'node', args: ['scripts/test-doctor.mjs'] },
    { id: 'scripts/test-ocr.mjs', runtime: 'node', args: ['scripts/test-ocr.mjs'] },
    { id: 'scripts/test-layout-table.mjs', runtime: 'node', args: ['scripts/test-layout-table.mjs'] },
    { id: 'scripts/test-review.mjs', runtime: 'node', args: ['scripts/test-review.mjs'] },
    { id: 'scripts/test-native-client.mjs', runtime: 'node', args: ['scripts/test-native-client.mjs'] },
    { id: 'scripts/test-citations.mjs', runtime: 'node', args: ['scripts/test-citations.mjs'] },
    { id: 'scripts/test-clips-and-formulas.mjs', runtime: 'node', args: ['scripts/test-clips-and-formulas.mjs'] },
    { id: 'scripts/test-rag-and-graph.mjs', runtime: 'node', args: ['scripts/test-rag-and-graph.mjs'] },
    { id: 'scripts/test-v2-wiring.mjs', runtime: 'node', args: ['scripts/test-v2-wiring.mjs'] },
    { id: 'scripts/test-v2-ui.mjs', runtime: 'node', args: ['scripts/test-v2-ui.mjs'] },
    { id: 'scripts/test-pubmed-recovery.mjs', runtime: 'node', args: ['scripts/test-pubmed-recovery.mjs'] },
    { id: 'scripts/test-classify.mjs', runtime: 'node', args: ['scripts/test-classify.mjs'] },
  ],
  posttest: [
    { id: 'scripts/test-zhpdf-lifecycle.mjs', runtime: 'node', args: ['scripts/test-zhpdf-lifecycle.mjs'] },
    { id: 'scripts/test-batch-layout.mjs', runtime: 'node', args: ['scripts/test-batch-layout.mjs'] },
    { id: 'scripts/test-zhpdf-jobs.mjs', runtime: 'node', args: ['scripts/test-zhpdf-jobs.mjs'] },
    { id: 'scripts/test-distribution.mjs', runtime: 'node', args: ['scripts/test-distribution.mjs'] },
  ],
}

export function resolveDefaultConcurrency() {
  const fromEnv = Number(process.env.PB_TEST_CONCURRENCY)
  if (Number.isFinite(fromEnv) && fromEnv >= 1) return Math.floor(fromEnv)
  const cpus = typeof os.availableParallelism === 'function' ? os.availableParallelism() : os.cpus().length
  return Math.max(1, Math.min(4, cpus || 2))
}

function makeChildDataDir(baseEnvDir) {
  if (baseEnvDir) {
    const resolved = path.resolve(baseEnvDir)
    fs.mkdirSync(resolved, { recursive: true })
    return fs.mkdtempSync(path.join(resolved, 'worker-'))
  }
  return fs.mkdtempSync(path.join(os.tmpdir(), 'pb-suite-'))
}

function spawnOnce(cmd, args, options) {
  return new Promise((resolve) => {
    let stdout = ''
    let stderr = ''
    const child = spawn(cmd, args, { ...options, windowsHide: true })
    child.stdout?.setEncoding('utf8')
    child.stderr?.setEncoding('utf8')
    child.stdout?.on('data', (chunk) => { stdout += chunk })
    child.stderr?.on('data', (chunk) => { stderr += chunk })
    child.on('error', (err) => {
      resolve({ code: null, signal: null, error: err, stdout, stderr })
    })
    child.on('close', (code, signal) => {
      resolve({ code, signal, error: null, stdout, stderr })
    })
  })
}

async function runOneItem(item, { cwd, env }) {
  const started = Date.now()
  const childDataDir = makeChildDataDir(env?.DSH_PAPER_WORKBENCH_DATA ?? process.env.DSH_PAPER_WORKBENCH_DATA)
  const childEnv = {
    ...process.env,
    ...env,
    DSH_PAPER_WORKBENCH_DATA: childDataDir,
    PYTHONUTF8: '1',
    PYTHONIOENCODING: 'utf-8',
  }

  try {
    let res
    if (item.runtime === 'python') {
      const candidates = [childEnv.DSH_PAPER_PYTHON || 'python']
      if (!childEnv.DSH_PAPER_PYTHON && process.platform !== 'win32') candidates.push('python3')
      for (const bin of candidates) {
        res = await spawnOnce(bin, item.args, { cwd, env: childEnv })
        if (!res.error || res.error.code !== 'ENOENT') break
      }
    } else {
      res = await spawnOnce(process.execPath, item.args, { cwd, env: childEnv })
    }

    const durationMs = Date.now() - started
    const ok = !res.error && res.code === 0
    const skipMatches = res.stdout.match(/(?:^|\r?\n)\s*(?:SKIP\b|# SKIP\b|[^\r\n]*\bSKIP\s)/g)
    return {
      id: item.id,
      ok,
      code: res.code,
      signal: res.signal,
      error: res.error ? res.error.message : null,
      durationMs,
      skips: skipMatches ? skipMatches.length : 0,
      stdout: res.stdout,
      stderr: res.stderr,
    }
  } finally {
    try {
      fs.rmSync(childDataDir, { recursive: true, force: true })
    } catch {
      // Best-effort cleanup of worker temp dir on Windows.
    }
  }
}

export async function runSuite({
  suite = 'test',
  items = null,
  concurrency = resolveDefaultConcurrency(),
  cwd = REPO_ROOT,
  env = {},
  quiet = false,
} = {}) {
  const queue = items
    ? [...items]
    : suite === 'all'
      ? [...SUITES.test, ...SUITES.posttest]
      : [...(SUITES[suite] || [])]

  if (!queue.length) {
    throw new Error(`Unknown or empty suite: ${suite}`)
  }

  const total = queue.length
  const workers = Math.max(1, Math.min(concurrency, total))
  const results = new Array(total)
  let nextIdx = 0
  let completed = 0
  const suiteStart = Date.now()

  if (!quiet) {
    console.log(`[run-tests] suite=${suite} total=${total} concurrency=${workers}`)
  }

  async function worker() {
    while (true) {
      const idx = nextIdx++
      if (idx >= total) return
      const item = queue[idx]
      const res = await runOneItem(item, { cwd, env })
      results[idx] = res
      completed += 1
      if (!quiet) {
        const tag = res.ok ? 'PASS' : 'FAIL'
        const secs = (res.durationMs / 1000).toFixed(2)
        const skipNote = res.skips > 0 ? ` (${res.skips} SKIP)` : ''
        console.log(`[${String(completed).padStart(2)}/${total}] ${tag} ${secs.padStart(6)}s ${res.id}${skipNote}`)
        if (!res.ok) {
          console.log(`--- BEGIN FAILURE OUTPUT: ${res.id} (code=${res.code} signal=${res.signal}${res.error ? ' err=' + res.error : ''}) ---`)
          if (res.stdout.trim()) console.log(res.stdout.trimEnd())
          if (res.stderr.trim()) console.error(res.stderr.trimEnd())
          console.log(`--- END FAILURE OUTPUT: ${res.id} ---`)
        }
      }
    }
  }

  await Promise.all(Array.from({ length: workers }, () => worker()))

  const durationMs = Date.now() - suiteStart
  const failed = results.filter((r) => !r.ok)
  const passed = total - failed.length

  if (!quiet) {
    const topSlow = [...results]
      .sort((a, b) => b.durationMs - a.durationMs)
      .slice(0, 5)
      .map((r) => `${r.id} (${(r.durationMs / 1000).toFixed(2)}s)`)
    console.log(`[run-tests] ${suite} finished in ${(durationMs / 1000).toFixed(2)}s: ${passed}/${total} passed, ${failed.length} failed`)
    console.log(`[run-tests] slowest: ${topSlow.join(', ')}`)
    if (failed.length) {
      console.error(`[run-tests] failed scripts: ${failed.map((f) => f.id).join(', ')}`)
    }
  }

  return { suite, total, passed, failed: failed.length, failedItems: failed, durationMs, concurrency: workers, results }
}

function parseArgs(argv) {
  let suite = 'test'
  let concurrency = resolveDefaultConcurrency()
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--suite' && argv[i + 1]) {
      suite = argv[++i]
    } else if (arg === '--serial') {
      concurrency = 1
    } else if (arg === '--concurrency' && argv[i + 1]) {
      concurrency = Math.max(1, Number(argv[++i]) || concurrency)
    } else if (arg === '--help' || arg === '-h') {
      console.log('Usage: node scripts/run-tests.mjs [--suite test|posttest|all] [--concurrency N] [--serial]')
      process.exit(0)
    }
  }
  return { suite, concurrency }
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const opts = parseArgs(process.argv.slice(2))
  const summary = await runSuite(opts)
  process.exit(summary.failed > 0 ? 1 : 0)
}
