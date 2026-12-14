#!/usr/bin/env node
// Offline regression tests for Loop v4 lightweight engine, concurrency guard,
// checkpoint handoff, safe automatic workspace cleanup, and Minor/Major market PR helper.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import childProcess from 'node:child_process'
import { syncBuiltinESMExports } from 'node:module'
import { test, mock } from 'node:test'
import { EXECUTION_DEFAULTS, REPO_ID } from './loop/protocol.mjs'
import { LIBRARY } from './loop/env.mjs'
import {
  SESSION_TTL_MS,
  acquireMergeLock,
  acquireSession,
  claimIssue,
  isNonPublishableCommit,
  isPublishablePath,
  launchSpec,
  main as loopCli,
  planNextRelease,
  readState,
  recordOpenFinding,
  recordRework,
  releaseClaim,
  releaseMergeLock,
  releaseSession,
  resetRework,
  saveCheckpoint,
} from './loop/v4.mjs'
import { inspectGitRepo, isLoopBranch, planWorkspaceCleanup, runCleanup } from './loop/cleanup.mjs'
import { buildCompareUrl, checkBruceEligibility, patchAwesomeYaml, resolveNpmCommand, shouldSubmitMarketPr } from './loop/market.mjs'
import './fixtures/cleanup-regression.mjs'
import './fixtures/loop-lock-regression.mjs'

function mkTemp(prefix) { return fs.mkdtempSync(path.join(os.tmpdir(), prefix)) }

test('launchSpec pins codex + xingchiapi/gpt-6.3-astra + ultra and disables nested subagents', () => {
  const spec = launchSpec()
  assert.equal(spec.agent, 'codex')
  assert.equal(spec.model, 'xingchiapi/gpt-6.3-astra')
  assert.equal(spec.effort, 'ultra')
  assert.equal(spec.allowNestedSubagents, false)
  assert.equal(spec.maxConcurrency, 6)
  assert.deepEqual(spec.argv, ['--agent', 'codex', '--model', 'xingchiapi/gpt-6.3-astra', '--effort', 'ultra'])
  assert.throws(() => launchSpec({ effort: 'max' }), /ultra/)
  assert.throws(() => launchSpec({ allowNestedSubagents: true }), /subagent/i)
  assert.throws(() => launchSpec({ model: 'other/model' }), /model/)
  assert.throws(() => launchSpec({ maxConcurrency: 7 }), /maxConcurrency/)
  assert.throws(() => launchSpec({ maxConcurrency: 99 }), /maxConcurrency/)
  assert.throws(() => launchSpec({ maxConcurrency: 0 }), /maxConcurrency/)
})

test('concurrency guard enforces <= 6 sessions including external workers and supports release', () => {
  const dir = mkTemp('loop-v4-conc-')
  try {
    for (let i = 1; i <= 4; i++) {
      const res = acquireSession(dir, { sessionId: `s-${i}`, role: 'open-a', roundId: 'r1', externalActive: 2 })
      assert.equal(res.ok, true)
    }
    // 4 tracked + 2 external = 6 -> 7th must fail; API cannot raise maxConcurrency above 6
    assert.throws(() => acquireSession(dir, { sessionId: 's-5', role: 'close-dev', roundId: 'r2', externalActive: 2 }), /Concurrency cap/)
    assert.throws(() => acquireSession(dir, { sessionId: 's-5', role: 'close-dev', roundId: 'r2', externalActive: 2, maxConcurrency: 7 }), /maxConcurrency/)
    // Idempotent re-acquire of existing session succeeds
    assert.equal(acquireSession(dir, { sessionId: 's-1', role: 'open-a', roundId: 'r1', externalActive: 2 }).idempotent, true)
    // Release frees a slot
    assert.equal(releaseSession(dir, { sessionId: 's-4' }).released, true)
    assert.equal(acquireSession(dir, { sessionId: 's-5', role: 'close-dev', roundId: 'r2', externalActive: 2 }).ok, true)
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})

test('guard reentry binds and updates its workspace without changing ownership or taking another slot', async () => {
  const dir = mkTemp('loop-v4-bind-'), first = path.join(dir, 'first'), second = path.join(dir, 'second')
  fs.mkdirSync(first); fs.mkdirSync(second)
  try {
    const owner = { sessionId: 'dev', role: 'close-dev', roundId: 'round' }
    acquireSession(dir, owner)
    const startedAt = readState(dir).activeSessions.dev.startedAt
    const bound = await loopCli(['guard', '--dir', dir, '--offline', '--session', 'dev', '--role', 'close-dev', '--round', 'round', '--worktree', first])
    assert.equal(bound.idempotent, true)
    assert.equal(bound.activeCount, 1)
    assert.equal(readState(dir).activeSessions.dev.worktree, fs.realpathSync.native(first))
    acquireSession(dir, { ...owner, worktree: second, externalActive: 5 })
    const saved = readState(dir).activeSessions.dev
    assert.deepEqual(saved, { ...owner, worktree: fs.realpathSync.native(second), startedAt, updatedAt: saved.updatedAt, expiresAt: saved.expiresAt })
    assert.ok(Date.parse(saved.expiresAt) > Date.parse(saved.updatedAt))
    acquireSession(dir, owner)
    const afterOmit = readState(dir).activeSessions.dev
    assert.deepEqual(afterOmit, { ...owner, worktree: fs.realpathSync.native(second), startedAt, updatedAt: afterOmit.updatedAt, expiresAt: afterOmit.expiresAt }, 'omitting worktree cannot clear the binding')
    assert.ok(Date.parse(afterOmit.expiresAt) >= Date.parse(saved.expiresAt))
    for (const invalid of [
      { role: 'close-qa' }, { roundId: 'other' }, { externalActive: 6 },
      { externalActive: -1 }, { externalActive: '1' }, { externalActive: NaN },
      { worktree: '' }, { worktree: true }, { worktree: {} }, { worktree: 'relative' },
      { worktree: path.join(dir, 'missing') }, { worktree: path.join(dir, 'state.json') },
    ]) {
      const before = fs.readFileSync(path.join(dir, 'state.json'), 'utf8')
      assert.throws(() => acquireSession(dir, { ...owner, ...invalid }))
      assert.equal(fs.readFileSync(path.join(dir, 'state.json'), 'utf8'), before)
    }
    assert.equal(Object.keys(readState(dir).activeSessions).length, 1)
    await assert.rejects(loopCli(['guard', '--dir', dir, '--offline', '--session', 'dev', '--role', 'close-dev', '--round', 'round', '--worktree']), /absolute/)
    const state = readState(dir)
    state.activeSessions.dev.sessionId = 'other'
    fs.writeFileSync(path.join(dir, 'state.json'), JSON.stringify(state))
    const before = fs.readFileSync(path.join(dir, 'state.json'), 'utf8')
    assert.throws(() => acquireSession(dir, { ...owner, worktree: first }), /identity mismatch/)
    assert.equal(fs.readFileSync(path.join(dir, 'state.json'), 'utf8'), before)
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})

test('claim lock prevents duplicate issue ownership across rounds and checkpoint writes handoff file', () => {
  const dir = mkTemp('loop-v4-claim-')
  const wt = mkTemp('loop-v4-wt-')
  try {
    const c1 = claimIssue(dir, { issue: 42, roundId: 'round-a', branch: 'agent/fix-42', worktree: wt })
    assert.equal(c1.claim.stage, 'DEVELOPING')
    assert.equal(claimIssue(dir, { issue: 42, roundId: 'round-a' }).idempotent, true)
    assert.throws(() => claimIssue(dir, { issue: 42, roundId: 'round-b' }), /already claimed/)

    const cp = saveCheckpoint(dir, {
      key: 'issue-42', issue: 42, role: 'close-dev', stage: 'FEATURE_QA',
      branch: 'agent/fix-42', sha: 'a'.repeat(40), worktree: wt, turnsUsed: 72,
      reason: 'turn-budget-handoff', summary: 'Implemented fix and unit test', nextStep: 'Run independent QA on commit aaa...',
    })
    assert.equal(cp.checkpoint.resumeSpec.effort, 'ultra')
    assert.equal(JSON.parse(fs.readFileSync(path.join(wt, '.loop-checkpoint.json'), 'utf8')).nextStep, 'Run independent QA on commit aaa...')
    assert.equal(readState(dir).claims['42'].stage, 'FEATURE_QA')

    releaseClaim(dir, { issue: 42, status: 'DONE', reason: 'PR merged' })
    // Completed claim can be re-claimed in a future regression round if reopened
    assert.equal(claimIssue(dir, { issue: 42, roundId: 'round-c' }).claim.roundId, 'round-c')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
    fs.rmSync(wt, { recursive: true, force: true })
  }
})

test('an independent QA checkpoint keeps the development claim branch and ownership intact', () => {
  const dir = mkTemp('loop-v4-qa-claim-'), wt = path.join(dir, 'qa')
  fs.mkdirSync(wt)
  try {
    const { claim } = claimIssue(dir, { issue: 134, roundId: 'r', branch: 'agent/issue-134', worktree: dir, ownerSession: 'dev' })
    saveCheckpoint(dir, { key: 'qa134', issue: 134, role: 'close-qa', stage: 'DONE', branch: 'agent/qa134', sha: 'a'.repeat(40), worktree: wt, summary: 'Independent QA terminal record', nextStep: 'Leader checks merge and cleanup eligibility' })
    const state = readState(dir)
    assert.equal(state.claims['134'].branch, claim.branch)
    assert.equal(state.claims['134'].worktree, claim.worktree)
    assert.equal(state.claims['134'].ownerSession, claim.ownerSession)
    assert.equal(state.claims['134'].status, 'ACTIVE', 'QA terminal evidence cannot complete the development claim')
    assert.equal(state.checkpoints.qa134.branch, 'agent/qa134')
    assert.equal(JSON.parse(fs.readFileSync(path.join(wt, '.loop-checkpoint.json'), 'utf8')).issue, 134)
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})

test('open-dedupe rejects duplicate fingerprints case-insensitively and CLI status works offline', async () => {
  const dir = mkTemp('loop-v4-open-')
  try {
    assert.equal(recordOpenFinding(dir, { fingerprint: 'VL-Cancel-Signal', title: 'VL cancel leak', issue: 99, roundId: 'r1' }).duplicate, false)
    const dup = recordOpenFinding(dir, { fingerprint: 'vl-cancel-signal', title: 'Same bug', roundId: 'r2' })
    assert.equal(dup.duplicate, true)
    assert.equal(dup.existing.issue, 99)

    const status = await loopCli(['status', '--dir', dir, '--offline'])
    assert.equal(status.schemaVersion, 4)
    assert.equal(status.openDedupeCount, 1)
    assert.equal(status.defaults.maxConcurrency, EXECUTION_DEFAULTS.maxConcurrency)
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})

test('cleanup planner protects dirty tracked worktrees, unmerged branches, active workers, and non-loop branches', () => {
  const plan = planWorkspaceCleanup({
    mainWorktreePath: '/repo/main',
    worktrees: [
      { path: '/repo/main', branch: 'dev', dirtyTracked: true },
      { path: '/repo/wt-merged-clean', branch: 'agent/fix-1', dirtyTracked: false, taskCompleted: true, ageMs: 31 * 60000 },
      { path: '/repo/wt-merged-dirty', branch: 'agent/fix-2', dirtyTracked: true },
      { path: '/repo/wt-unmerged', branch: 'agent/wip-3', dirtyTracked: false },
      { path: '/repo/wt-active', branch: 'agent/fix-4', dirtyTracked: false },
      { path: '/repo/wt-human', branch: 'feat/human-work', dirtyTracked: false },
    ],
    localBranches: ['dev', 'main', 'agent/fix-1', 'agent/fix-2', 'agent/wip-3', 'agent/fix-4', 'feat/human-work', 'qianxi-00/loop-old'],
    remoteBranches: ['dev', 'agent/fix-1', 'agent/fix-2', 'agent/wip-3'],
    mergedBranches: new Set(['agent/fix-1', 'agent/fix-2', 'agent/fix-4', 'feat/human-work', 'qianxi-00/loop-old']),
    workers: [
      { dispatchId: 'ctx_live', state: 'ready', liveness: 'live', activity: 'working', worktreePath: '/repo/wt-active' },
      { dispatchId: 'ctx_dead', state: 'failed', liveness: 'exited', terminalState: 'reclaimable', worktreePath: '/repo/wt-merged-clean' },
    ],
  })
  assert.deepEqual(plan.removeWorktrees.map(w => w.branch), ['agent/fix-1'])
  assert.deepEqual(plan.removeLocalBranches.sort(), ['agent/fix-1', 'qianxi-00/loop-old'])
  assert.deepEqual(plan.removeRemoteBranches, ['agent/fix-1'])
  assert.deepEqual(plan.reclaimWorkers.map(w => w.dispatchId), ['ctx_dead'])
  assert.deepEqual(plan.skippedDirty.map(s => s.branch), ['agent/fix-2'])
  assert.deepEqual(plan.skippedUnmerged.map(s => s.branch), ['agent/wip-3'])
  assert.deepEqual(plan.skippedActive.map(s => s.branch), ['agent/fix-4'])
  assert.deepEqual(plan.skippedNonLoop.map(s => s.branch), ['feat/human-work'])
  assert.equal(plan.hasAlerts, true)
  assert.equal(isLoopBranch('dev'), false)
  assert.equal(isLoopBranch('agent/test'), true)
})

test('real temporary Git repo cleanup removes only merged clean Loop worktrees and preserves dirty/unmerged ones', () => {
  const base = mkTemp('loop-v4-gitclean-')
  const mainRepo = path.join(base, 'repo')
  const wtClean = path.join(base, 'wt-clean')
  const wtDirty = path.join(base, 'wt-dirty')
  const wtUnmerged = path.join(base, 'wt-unmerged')
  const dir = path.join(base, 'loop')
  const realSpawn = childProcess.spawnSync
  const orcaMock = mock.method(childProcess, 'spawnSync', (cmd, args, opts) => String(cmd).toLowerCase().includes('orca')
    ? { status: 0, stdout: JSON.stringify({ ok: true, result: { worktrees: [], truncated: false, hostScope: { omittedHostIds: [] } } }), stderr: '' }
    : cmd === 'gh' ? { status: 0, stdout: '[[]]', stderr: '' }
    : realSpawn(cmd, args, opts))
  const realRead = fs.readFileSync
  const libraryMock = mock.method(fs, 'readFileSync', (file, ...args) => file === LIBRARY
    ? JSON.stringify({ env: [{ name: 'GH_TOKEN', value: 'fixture-only-not-a-credential' }] })
    : realRead(file, ...args))
  const now = Date.now() + 31 * 60000
  const clockMock = mock.method(Date, 'now', () => now)
  syncBuiltinESMExports()
  const git = (cwd, ...args) => {
    const r = spawnSync('git', args, { cwd, encoding: 'utf8' })
    assert.equal(r.status, 0, `git ${args.join(' ')} failed: ${r.stderr}`)
    return r.stdout.trim()
  }
  try {
    fs.mkdirSync(mainRepo)
    git(mainRepo, 'init', '--initial-branch=dev')
    git(mainRepo, 'config', 'user.name', 'Test')
    git(mainRepo, 'config', 'user.email', 'test@example.invalid')
    fs.writeFileSync(path.join(mainRepo, 'a.txt'), 'init\n')
    git(mainRepo, 'add', '.'); git(mainRepo, 'commit', '-m', 'init')
    const remote = path.join(base, 'origin.git')
    git(mainRepo, 'init', '--bare', remote); git(mainRepo, 'remote', 'add', 'origin', remote); git(mainRepo, 'push', '-u', 'origin', 'dev')
    fs.mkdirSync(dir)
    fs.writeFileSync(path.join(dir, 'state.json'), JSON.stringify({ schemaVersion: 4, activeSessions: {}, checkpoints: {}, claims: {
      '1': { issue: 1, branch: 'agent/merged-clean', worktree: wtClean, status: 'DONE' },
      '2': { issue: 2, branch: 'agent/merged-dirty', worktree: wtDirty, status: 'DONE' },
      '3': { issue: 3, branch: 'agent/unmerged-wip', worktree: wtUnmerged, status: 'ACTIVE' },
    } }))

    // Merged & clean
    git(mainRepo, 'worktree', 'add', '-b', 'agent/merged-clean', wtClean, 'dev')
    // Merged & dirty tracked
    git(mainRepo, 'worktree', 'add', '-b', 'agent/merged-dirty', wtDirty, 'dev')
    fs.writeFileSync(path.join(wtDirty, 'a.txt'), 'dirty\n')
    // Unmerged
    git(mainRepo, 'worktree', 'add', '-b', 'agent/unmerged-wip', wtUnmerged, 'dev')
    fs.writeFileSync(path.join(wtUnmerged, 'b.txt'), 'wip\n')
    git(wtUnmerged, 'add', '.'); git(wtUnmerged, 'commit', '-m', 'wip')

    const dry = runCleanup({ repoRoot: mainRepo, dir, apply: false, deleteRemote: false })
    assert.deepEqual(dry.plan.removeWorktrees.map(w => w.branch), ['agent/merged-clean'])
    assert.deepEqual(dry.plan.skippedDirty.map(s => s.branch), ['agent/merged-dirty'])
    assert.deepEqual(dry.plan.skippedUnmerged.map(s => s.branch), ['agent/unmerged-wip'])

    const applied = runCleanup({ repoRoot: mainRepo, dir, apply: true, deleteRemote: false })
    assert.equal(applied.executed.removedWorktrees.length, 1)
    assert.deepEqual(applied.executed.removedLocalBranches, ['agent/merged-clean'])
    assert.equal(fs.existsSync(wtClean), false)
    assert.equal(fs.existsSync(wtDirty), true)
    assert.equal(fs.existsSync(wtUnmerged), true)
    assert.ok(inspectGitRepo(mainRepo).localBranches.includes('agent/merged-dirty'))
  } finally {
    orcaMock.mock.restore(); libraryMock.mock.restore(); clockMock.mock.restore(); syncBuiltinESMExports()
    fs.rmSync(base, { recursive: true, force: true })
  }
})

test('market PR helper accepts Patch/Minor/Major formal releases, rejects canary, patches Awesome YAML, builds compare fallback and checks Bruce stars', () => {
  assert.equal(shouldSubmitMarketPr('1.3.0').eligible, true)
  assert.equal(shouldSubmitMarketPr('2.0.0').kind, 'major')
  assert.equal(shouldSubmitMarketPr('1.3.1').eligible, true)
  assert.equal(shouldSubmitMarketPr('1.3.1').kind, 'patch')
  assert.equal(shouldSubmitMarketPr('1.3.1', { skipPatch: true }).eligible, false)
  assert.equal(shouldSubmitMarketPr('1.3.0-canary.1').eligible, false)

  const sampleYaml = `name: dsh-paper-workbench\nversion: "1.2.0"\ntarball: https://github.com/qianxi-00/dsh-paper-workbench/releases/download/v1.2.0/dsh-paper-workbench-1.2.0.tgz\n`
  const patched = patchAwesomeYaml(sampleYaml, { version: '1.3.0' })
  assert.equal(patched.changed, true)
  assert.match(patched.updated, /version: "1\.3\.0"/)
  assert.match(patched.updated, /v1\.3\.0\/dsh-paper-workbench-1\.3\.0\.tgz/)
  assert.equal(buildCompareUrl({ branch: 'update/dsh-paper-workbench-v1.3.0' }), 'https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/compare/main...qianxi-00:update/dsh-paper-workbench-v1.3.0?expand=1')
  assert.equal(checkBruceEligibility(4).eligible, false)
  assert.equal(checkBruceEligibility(5).eligible, true)
  // Windows-safe npm invocation without shell:true (resolves npm-cli.js via process.execPath)
  const npmCmd = resolveNpmCommand(['--version'])
  assert.equal(npmCmd.bin, process.execPath)
  const ver = spawnSync(npmCmd.bin, npmCmd.args, { encoding: 'utf8', shell: false, windowsHide: true })
  assert.equal(ver.status, 0, ver.stderr)
  assert.match(ver.stdout.trim(), /^\d+\.\d+\.\d+/)
})

test('cleanup redlines keep local vs remote merged sets separate and block explicit core/non-loop overrides', () => {
  // P1: local agent/probe is merged, remote origin/agent/probe has unmerged commits -> remote MUST NOT be deleted
  const plan = planWorkspaceCleanup({
    mainWorktreePath: '/repo/main',
    worktrees: [
      { path: '/repo/main', branch: 'dev', dirtyTracked: false },
      { path: '/repo/wt-test', branch: 'test', dirtyTracked: false },
      { path: '/repo/wt-human', branch: 'feat/human', dirtyTracked: false },
    ],
    localBranches: ['dev', 'test', 'agent/probe', 'feat/human'],
    remoteBranches: ['dev', 'agent/probe', 'feat/human'],
    mergedLocalBranches: new Set(['agent/probe', 'feat/human', 'test']),
    mergedRemoteBranches: new Set([]),
    explicitBranches: new Set(['test', 'feat/human']),
  })
  assert.deepEqual(plan.removeWorktrees, [])
  assert.deepEqual(plan.removeLocalBranches, ['agent/probe'])
  assert.deepEqual(plan.removeRemoteBranches, [])
  assert.ok(plan.skippedUnmerged.some(s => s.branch === 'origin/agent/probe'))
  assert.ok(plan.skippedNonLoop.some(s => s.branch === 'test'))
  assert.ok(plan.skippedNonLoop.some(s => s.branch === 'feat/human'))
})

test('merge-lock serializes dev-merge, auto-expires after 30m, and enforces priorityMerge starvation protection', async () => {
  const dir = mkTemp('loop-v4-mergelock-')
  const t0 = Date.now()
  try {
    const first = acquireMergeLock(dir, { pr: 42, roundId: 'r1', nowMs: t0 })
    assert.equal(first.ok, true)
    assert.equal(first.mergeLock.pr, '42')
    assert.equal(Date.parse(first.mergeLock.expiresAt), t0 + 30 * 60000)

    // Same PR + round is idempotent
    const idem = acquireMergeLock(dir, { pr: '42', roundId: 'r1', nowMs: t0 + 1000 })
    assert.equal(idem.ok, true)
    assert.equal(idem.idempotent, true)

    // Another PR is refused while lock is active
    const conflict = acquireMergeLock(dir, { pr: 43, roundId: 'r2', nowMs: t0 + 60000 })
    assert.equal(conflict.ok, false)
    assert.match(conflict.reason, /#42/)

    // CLI exits non-zero with JSON error on lock conflict
    const cliConflict = spawnSync(process.execPath, ['scripts/loop/v4.mjs', 'merge-lock', '--pr', '43', '--round', 'r2', '--dir', dir], { encoding: 'utf8', windowsHide: true })
    assert.equal(cliConflict.status, 1)
    assert.match(JSON.parse(cliConflict.stderr).error, /#42/)

    // Auto-expires after 30 minutes
    const expiredTakeover = acquireMergeLock(dir, { pr: 43, roundId: 'r2', nowMs: t0 + 30 * 60000 })
    assert.equal(expiredTakeover.ok, true)
    assert.equal(expiredTakeover.mergeLock.pr, '43')

    // Non-owner cannot release active lock
    assert.equal(releaseMergeLock(dir, { pr: 44, roundId: 'r9' }).ok, false)

    // Starvation protection: PR 50 with driftCount >= 2 sets priorityMerge even while PR 43 holds lock
    const p50Queued = acquireMergeLock(dir, { pr: 50, roundId: 'r3', driftCount: 2, nowMs: t0 + 31 * 60000 })
    assert.equal(p50Queued.ok, false)
    assert.equal(readState(dir).priorityMerge.pr, '50')

    // After PR 43 releases, PR 51 (even with higher driftCount) is blocked by priorityMerge PR 50
    assert.equal(releaseMergeLock(dir, { pr: 43, roundId: 'r2', ok: true }).ok, true)
    const blocked = acquireMergeLock(dir, { pr: 51, roundId: 'r4', driftCount: 3, nowMs: t0 + 32 * 60000 })
    assert.equal(blocked.ok, false)
    assert.equal(blocked.blockedByPriorityPr, '50')
    assert.equal(readState(dir).priorityMerge.pr, '50')

    // PR 50 acquires and releases with --failed -> mergeLock clears, priorityMerge persists
    assert.equal(acquireMergeLock(dir, { pr: 50, roundId: 'r3', nowMs: t0 + 33 * 60000 }).ok, true)
    const failedRel = await loopCli(['merge-lock', '--pr', '50', '--round', 'r3', '--release', '--failed', '--dir', dir])
    assert.equal(failedRel.ok, true)
    assert.equal(failedRel.clearedPriority, false)
    assert.equal(acquireMergeLock(dir, { pr: 51, roundId: 'r4', nowMs: t0 + 34 * 60000 }).blockedByPriorityPr, '50')

    // PR 50 re-acquires and releases cleanly -> priorityMerge clears, PR 51 can proceed
    assert.equal(acquireMergeLock(dir, { pr: 50, roundId: 'r5', nowMs: t0 + 35 * 60000 }).ok, true)
    const cleanRel = await loopCli(['merge-lock', '--pr', '50', '--round', 'r5', '--release', '--dir', dir])
    assert.equal(cleanRel.ok, true)
    assert.equal(cleanRel.clearedPriority, true)
    assert.equal(readState(dir).priorityMerge, null)
    assert.equal(acquireMergeLock(dir, { pr: 51, roundId: 'r4', nowMs: t0 + 36 * 60000 }).ok, true)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('rework circuit breaker triggers at 3 attempts, blocks active claim with needs-human, and resets via CLI', async () => {
  const dir = mkTemp('loop-v4-rework-')
  try {
    claimIssue(dir, { issue: 77, roundId: 'r1', branch: 'agent/issue-77' })

    const rw1 = recordRework(dir, { issue: 77, roundId: 'r1', reason: 'QA fail 1' })
    assert.deepEqual(rw1, { ok: true, issue: '77', reworkCount: 1, circuitBroken: false, recommendedLabel: null })
    assert.equal(readState(dir).claims['77'].status, 'ACTIVE')

    const rw2 = recordRework(dir, { issue: 77, roundId: 'r2', reason: 'QA fail 2' })
    assert.deepEqual(rw2, { ok: true, issue: '77', reworkCount: 2, circuitBroken: false, recommendedLabel: null })
    assert.equal(readState(dir).claims['77'].status, 'ACTIVE')

    const rw3 = await loopCli(['rework', '--issue', '77', '--round', 'r3', '--reason', 'QA fail 3', '--dir', dir])
    assert.deepEqual(rw3, { ok: true, issue: '77', reworkCount: 3, circuitBroken: true, recommendedLabel: 'needs-human' })
    const st = readState(dir)
    assert.equal(st.claims['77'].status, 'BLOCKED')
    assert.equal(st.claims['77'].reason, 'QA fail 3')
    assert.equal(st.reworks['77'].history.length, 3)
    assert.equal(st.reworks['77'].circuitBroken, true)

    const rst = await loopCli(['rework', '--issue', '77', '--reset', '--dir', dir])
    assert.equal(rst.reset, true)
    assert.equal(rst.reworkCount, 0)
    assert.equal(rst.circuitBroken, false)
    assert.equal(resetRework(dir, { issue: 77 }).reset, false)
    assert.equal(recordRework(dir, { issue: 77, roundId: 'r4', reason: 'fresh start' }).reworkCount, 1)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('planNextRelease filters non-publishable changes, batches patches (>=2), and classifies minor/patch via API and CLI', async () => {
  const dir = mkTemp('loop-v4-plan-')
  try {
    for (const bad of ['', '1.3', '01.3.0', 'v1.3.0', '1.3.0-canary.1', null]) {
      assert.throws(() => planNextRelease({ currentVersion: bad }), /Invalid SemVer/)
    }

    assert.equal(isPublishablePath('lib/index.js'), true)
    assert.equal(isPublishablePath('assets/app/app.js'), true)
    assert.equal(isPublishablePath('scripts/install-agent.mjs'), true)
    assert.equal(isPublishablePath('AGENTS.md'), false)
    assert.equal(isPublishablePath('agent-docs/loop/README.md'), false)
    assert.equal(isPublishablePath('scripts/loop/v4.mjs'), false)
    assert.equal(isPublishablePath('.github/workflows/ci.yml'), false)
    assert.equal(isNonPublishableCommit('chore(loop): switch model'), true)
    assert.equal(isNonPublishableCommit('docs(loop): update ledger'), true)
    assert.equal(isNonPublishableCommit('ci: speed up matrix'), true)
    assert.equal(isNonPublishableCommit('fix(reader): restore scroll'), false)

    assert.deepEqual(
      planNextRelease({ currentVersion: '1.3.0', commits: [], patchesSinceMinor: 5, labels: ['release:minor'] }),
      { tier: 'none', nextVersion: '1.3.0', canaryHours: 0, marketPr: false, reasons: ['no unreleased commits'] },
    )

    // Internal-only commits or non-publishable changedFiles never trigger an empty npm release
    const internalOnly = planNextRelease({
      currentVersion: '2.1.4',
      commits: ['chore(loop): switch model', 'docs(loop): ledger sync', 'ci: tweak workflow'],
    })
    assert.equal(internalOnly.tier, 'none')
    assert.match(internalOnly.reasons[0], /no publishable package changes/)

    const internalFilesOnly = planNextRelease({
      currentVersion: '2.1.4',
      commits: ['fix: guard limit', 'fix: cleanup buffer'],
      changedFiles: ['scripts/loop/v4.mjs', 'scripts/loop/cleanup.mjs', 'AGENTS.md', 'agent-docs/loop/README.md'],
    })
    assert.equal(internalFilesOnly.tier, 'none')
    assert.match(internalFilesOnly.reasons[0], /no publishable package changes/)

    // Single publishable fix waits for batch (>=2) unless release:patch overrides
    const singlePatchWait = planNextRelease({
      currentVersion: '2.1.4',
      commits: ['fix(reader): guard focus'],
      changedFiles: ['assets/app/app.js'],
    })
    assert.equal(singlePatchWait.tier, 'none')
    assert.equal(singlePatchWait.pendingPublishableCommits, 1)
    assert.equal(singlePatchWait.minPatchCommits, 2)
    assert.match(singlePatchWait.reasons[0], /waiting for patch batch \(1\/2/)

    const urgentPatch = planNextRelease({
      currentVersion: '2.1.4',
      commits: ['fix(dsh-0.3): hotfix auth'],
      changedFiles: ['lib/index.js'],
      labels: ['release:patch'],
    })
    assert.equal(urgentPatch.tier, 'patch')
    assert.equal(urgentPatch.nextVersion, '2.1.5')
    assert.equal(urgentPatch.canaryHours, 2)
    assert.equal(urgentPatch.marketPr, true)

    // 2+ publishable non-feat fixes trigger Patch (2h + marketPr)
    const patchPlan = planNextRelease({
      currentVersion: '1.3.0',
      commits: ['fix: guard race', { subject: 'fix: db migration' }, { title: 'docs(loop): clarify loop' }],
      patchesSinceMinor: 4,
    })
    assert.equal(patchPlan.tier, 'patch')
    assert.equal(patchPlan.nextVersion, '1.3.1')
    assert.equal(patchPlan.canaryHours, 2)
    assert.equal(patchPlan.marketPr, true)

    for (const commits of [
      ['fix: a', 'feat(reader): new view'],
      [{ subject: 'feat!: breaking change' }],
      [{ title: 'FEAT: uppercase feature' }],
      [{ title: 'chore: prep', labels: [{ name: 'release:minor' }] }],
    ]) {
      const p = planNextRelease({ currentVersion: '1.3.2', commits, patchesSinceMinor: 0 })
      assert.equal(p.tier, 'minor')
      assert.equal(p.nextVersion, '1.4.0')
      assert.equal(p.canaryHours, 24)
      assert.equal(p.marketPr, true)
    }

    const byPatchCount = planNextRelease({ currentVersion: '1.3.5', commits: ['fix: bug'], patchesSinceMinor: 5 })
    assert.equal(byPatchCount.tier, 'minor')
    assert.equal(byPatchCount.nextVersion, '1.4.0')
    assert.equal(byPatchCount.canaryHours, 24)
    assert.equal(byPatchCount.marketPr, true)

    const byLabel = planNextRelease({ currentVersion: '1.3.1', commits: ['fix: bug'], labels: [' Release:Minor '] })
    assert.equal(byLabel.tier, 'minor')
    assert.equal(byLabel.nextVersion, '1.4.0')

    const commitsFile = path.join(dir, 'commits.json')
    const filesFile = path.join(dir, 'files.json')
    const labelsFile = path.join(dir, 'labels.json')
    fs.writeFileSync(commitsFile, JSON.stringify([{ subject: 'fix: small tweak' }]))
    fs.writeFileSync(filesFile, JSON.stringify(['lib/index.js']))
    fs.writeFileSync(labelsFile, JSON.stringify(['release:minor']))
    const cliPlan = await loopCli(['release-plan', '--current', '1.3.0', '--commits-json', commitsFile, '--files-json', filesFile, '--patches-since-minor', '1', '--labels-json', labelsFile])
    assert.equal(cliPlan.tier, 'minor')
    assert.equal(cliPlan.nextVersion, '1.4.0')
    assert.equal(cliPlan.canaryHours, 24)
    assert.equal(cliPlan.marketPr, true)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('legacy v4 state.json remains backward compatible and status exposes v4.1 fields and help', async () => {
  const dir = mkTemp('loop-v4-compat-')
  try {
    fs.writeFileSync(path.join(dir, 'state.json'), JSON.stringify({
      schemaVersion: 4,
      updatedAt: '2026-12-04T00:00:00.000Z',
      activeSessions: {},
      claims: {},
      checkpoints: {},
      openDedupe: {},
      candidate: null,
      candidates: {},
    }))

    const st0 = await loopCli(['status', '--dir', dir, '--offline'])
    assert.equal(st0.mergeLock, null)
    assert.equal(st0.priorityMerge, null)
    assert.equal(st0.reworks.totalTracked, 0)
    assert.deepEqual(st0.reworks.circuitBrokenIssues, [])

    acquireMergeLock(dir, { pr: 89, roundId: 'r1' })
    recordRework(dir, { issue: 91, roundId: 'r1', reason: 'flake' })
    const st1 = await loopCli(['status', '--dir', dir, '--offline'])
    assert.equal(st1.mergeLock.pr, '89')
    assert.equal(st1.reworks.totalTracked, 1)
    assert.equal(st1.reworks.byIssue['91'].count, 1)

    const help = await loopCli(['--help'])
    assert.match(help.help, /merge-lock/)
    assert.match(help.help, /rework/)
    assert.match(help.help, /release-plan/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('expired guards keep working/unknown sessions and reject a seventh slot without writing', async () => {
  const dir = mkTemp('loop-v4-expiry-safety-')
  const expired = new Date(Date.now() - SESSION_TTL_MS - 1000).toISOString()
  try {
    for (let i = 0; i < 6; i++) acquireSession(dir, { sessionId: `s${i}`, role: 'leader', roundId: 'r' })
    const state = readState(dir)
    for (const guard of Object.values(state.activeSessions)) { guard.startedAt = expired; guard.updatedAt = expired; guard.expiresAt = expired }
    fs.writeFileSync(path.join(dir, 'state.json'), JSON.stringify(state))
    const before = fs.readFileSync(path.join(dir, 'state.json'), 'utf8')
    const status = await loopCli(['status', '--dir', dir, '--offline'])
    assert.equal(status.activeSessions.length, 6, 'TTL is not evidence that execution stopped')
    assert.throws(() => acquireSession(dir, { sessionId: 'seventh', role: 'close-dev', roundId: 'r' }), /Concurrency cap/)
    assert.equal(fs.readFileSync(path.join(dir, 'state.json'), 'utf8'), before)
    assert.throws(() => acquireSession(dir, { sessionId: 's0', role: 'close-qa', roundId: 'other' }), /identity mismatch/)
    assert.equal(fs.readFileSync(path.join(dir, 'state.json'), 'utf8'), before)
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})

test('TTL reclamation requires exact native idle evidence; heartbeat and release preserve other ownership', async () => {
  const dir = mkTemp('loop-v4-native-ttl-'), t0 = Date.now(), expired = new Date(t0 - SESSION_TTL_MS - 1).toISOString()
  const ids = Array.from({ length: 9 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`)
  let calls = 0
  const realSpawn = childProcess.spawnSync
  const patch = mock.method(childProcess, 'spawnSync', (cmd, args, options) => {
    if (!String(cmd).toLowerCase().includes('orca')) return realSpawn(cmd, args, options)
    assert.deepEqual(args.slice(0, 2), ['agent', 'read'])
    calls++
    const id = args[2].slice('orca_session_id:'.length), i = ids.indexOf(id)
    if (i === 3) return { status: 1, stdout: '' }
    if (i === 4) return { status: 0, stdout: '{' }
    return { status: 0, stdout: JSON.stringify({ ok: true, result: { kind: 'chat', orcaSessionId: i === 5 ? ids[0] : id, state: i === 1 ? 'working' : i === 2 ? 'unknown' : 'done' } }) }
  })
  syncBuiltinESMExports()
  try {
    acquireSession(dir, { sessionId: 'seed', role: 'leader', roundId: 'r' })
    const state = readState(dir)
    state.activeSessions = Object.fromEntries(ids.map(id => [id, { sessionId: id, role: 'leader', roundId: 'r', worktree: dir, startedAt: expired }]))
    state.activeSessions[ids[6]].expiresAt = 'unavailable'
    state.activeSessions[ids[1]].expiresAt = expired
    delete state.activeSessions[ids[7]].startedAt
    state.activeSessions[ids[8]].expiresAt = new Date(t0 + SESSION_TTL_MS).toISOString()
    fs.writeFileSync(path.join(dir, 'state.json'), JSON.stringify(state))
    const raw = fs.readFileSync(path.join(dir, 'state.json'), 'utf8')
    const status = await loopCli(['status', '--dir', dir, '--offline'])
    assert.equal(status.activeSessions.length, 9, 'offline status cannot prove any session idle')
    assert.equal(calls, 0)
    const offlineRelease = await loopCli(['guard', '--dir', dir, '--offline', '--release', '--session', 'missing'])
    assert.equal(offlineRelease.activeCount, 9)
    assert.equal(calls, 0, 'offline release never probes Orca')
    // Status stays read-only even when its online projection can exclude an idle expired record.
    const rel = releaseSession(dir, { sessionId: 'missing', nowMs: t0 })
    assert.deepEqual(rel.pruned, [ids[0]])
    assert.equal(rel.activeCount, 8)
    assert.equal(fs.readFileSync(path.join(dir, 'state.json'), 'utf8') === raw, false)
    assert.deepEqual(Object.keys(readState(dir).activeSessions), ids.slice(1))

    const saved = readState(dir)
    saved.activeSessions = { [ids[0]]: state.activeSessions[ids[0]], [ids[1]]: state.activeSessions[ids[1]] }
    fs.writeFileSync(path.join(dir, 'state.json'), JSON.stringify(saved))
    const before = fs.readFileSync(path.join(dir, 'state.json'), 'utf8'), beforeCalls = calls
    assert.throws(() => acquireSession(dir, { sessionId: ids[0], role: 'close-qa', roundId: 'other', nowMs: t0 }), /identity mismatch/)
    assert.equal(fs.readFileSync(path.join(dir, 'state.json'), 'utf8'), before)
    assert.equal(calls, beforeCalls, 'identity check precedes reclamation')
    assert.throws(() => acquireSession(dir, { sessionId: 'new', role: 'open-a', roundId: 'new', nowMs: t0, externalActive: 6 }), /Concurrency cap/)
    assert.equal(fs.readFileSync(path.join(dir, 'state.json'), 'utf8'), before, 'failed admission cannot persist reclamation')
    const renewed = acquireSession(dir, { sessionId: ids[0], role: 'leader', roundId: 'r', nowMs: t0, externalActive: 4 })
    assert.equal(renewed.idempotent, true)
    assert.equal(renewed.activeCount, 6)
    assert.deepEqual(renewed.pruned, [])
    const guard = readState(dir).activeSessions[ids[0]]
    assert.equal(guard.startedAt, expired)
    assert.equal(guard.worktree, dir)
    assert.equal(guard.updatedAt, new Date(t0).toISOString())
    assert.equal(guard.expiresAt, new Date(t0 + SESSION_TTL_MS).toISOString())
    const nowRaw = fs.readFileSync(path.join(dir, 'state.json'), 'utf8')
    for (const bad of [{ ttlMs: 0 }, { ttlMs: -1 }, { ttlMs: NaN }, { ttlMs: '60000' }, { nowMs: -1 }, { nowMs: NaN }]) {
      assert.throws(() => acquireSession(dir, { sessionId: ids[0], role: 'leader', roundId: 'r', ...bad }), /ttlMs|nowMs/)
      assert.throws(() => releaseSession(dir, { sessionId: 'missing', ...bad }), /ttlMs|nowMs/)
      assert.equal(fs.readFileSync(path.join(dir, 'state.json'), 'utf8'), nowRaw)
    }
    releaseSession(dir, { sessionId: ids[0] })
    assert.deepEqual(Object.keys(readState(dir).activeSessions), [ids[1]])
  } finally { patch.mock.restore(); syncBuiltinESMExports(); fs.rmSync(dir, { recursive: true, force: true }) }
})

test('native CLI counts untracked chats once, reclaims idle expiry, and fails closed on incomplete activity', async () => {
  const dir = mkTemp('loop-v4-native-cap-'), id = '00000000-0000-4000-8000-000000000000'
  let mode = 'idle', workerFailure = false
  const expired = new Date(Date.now() - SESSION_TTL_MS - 1).toISOString(), realSpawn = childProcess.spawnSync
  const patch = mock.method(childProcess, 'spawnSync', (cmd, args, options) => {
    if (!String(cmd).toLowerCase().includes('orca')) return realSpawn(cmd, args, options)
    const result = value => ({ status: 0, stdout: JSON.stringify({ ok: true, result: value }) })
    if (args.includes('worker-list')) return workerFailure ? { status: 1, stdout: '' } : result({ workers: [] })
    if (args[0] === 'agent') return result({ kind: 'chat', orcaSessionId: id, state: 'done' })
    assert.deepEqual(args, ['worktree', 'ps', '--limit', '2000', '--json'])
    if (mode === 'failure') return { status: 1, stdout: '' }
    return result({ truncated: mode === 'truncated', hostScope: { omittedHostIds: mode === 'omitted' ? ['remote'] : [] }, worktrees: [
      { repoId: REPO_ID, agents: mode === 'unknown-id' ? [{ state: 'unknown' }] : [] },
      { botHome: true, bot: 'leader', agents: Array.from({ length: mode === 'full' ? 6 : 1 }, (_, i) => ({ orcaSessionId: `live-${i}`, state: i ? 'unknown' : 'working' })) },
      { botHome: true, bot: 'close', agents: [{ orcaSessionId: 'live-0', state: 'working' }] },
    ] })
  })
  syncBuiltinESMExports()
  try {
    acquireSession(dir, { sessionId: id, role: 'leader', roundId: 'old' })
    const state = readState(dir)
    state.activeSessions[id] = { sessionId: id, role: 'leader', roundId: 'old', startedAt: expired }
    fs.writeFileSync(path.join(dir, 'state.json'), JSON.stringify(state))
    const before = fs.readFileSync(path.join(dir, 'state.json'), 'utf8')
    const status = await loopCli(['status', '--dir', dir])
    assert.equal(status.activeSessions.length, 0)
    assert.equal(status.expiredSessionsCount, 1)
    assert.equal(status.reclaimableSessionsCount, 1)
    assert.equal(fs.readFileSync(path.join(dir, 'state.json'), 'utf8'), before)
    const guard = await loopCli(['guard', '--dir', dir, '--role', 'close-dev', '--round', 'new', '--session', 'live-0'])
    assert.equal(guard.activeCount, 1, 'a native chat already running does not take a second slot')
    assert.deepEqual(guard.pruned, [id])
    assert.equal(readState(dir).activeSessions[id], undefined)
    for (const bad of ['full', 'failure', 'truncated', 'omitted', 'unknown-id']) {
      mode = bad
      const raw = fs.readFileSync(path.join(dir, 'state.json'), 'utf8')
      await assert.rejects(loopCli(['guard', '--dir', dir, '--role', 'open-a', '--round', 'r', '--session', 'new-chat']))
      assert.equal(fs.readFileSync(path.join(dir, 'state.json'), 'utf8'), raw)
    }
    mode = 'idle'; workerFailure = true
    const raw = fs.readFileSync(path.join(dir, 'state.json'), 'utf8')
    await assert.rejects(loopCli(['guard', '--dir', dir, '--role', 'open-a', '--round', 'r', '--session', 'new-chat']), /activity unknown/)
    assert.equal(fs.readFileSync(path.join(dir, 'state.json'), 'utf8'), raw)
  } finally { patch.mock.restore(); syncBuiltinESMExports(); fs.rmSync(dir, { recursive: true, force: true }) }
})

test('guard rejects an expired missing identity record without replacing it', () => {
  const dir = mkTemp('loop-v4-null-identity-')
  try {
    acquireSession(dir, { sessionId: 'owner', role: 'leader', roundId: 'r' })
    const state = readState(dir); state.activeSessions.owner = null
    fs.writeFileSync(path.join(dir, 'state.json'), JSON.stringify(state))
    const raw = fs.readFileSync(path.join(dir, 'state.json'), 'utf8')
    assert.throws(() => acquireSession(dir, { sessionId: 'owner', role: 'close-dev', roundId: 'other' }), /identity mismatch/)
    assert.equal(fs.readFileSync(path.join(dir, 'state.json'), 'utf8'), raw)
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})

test('guard handles >200 Orca worktrees via --limit 2000 and counts active sessions past row 200 (Issue #362)', async () => {
  const dir = mkTemp('loop-v4-over200-')
  let tailActive = 1, truncated = false
  const realSpawn = childProcess.spawnSync
  const patch = mock.method(childProcess, 'spawnSync', (cmd, args, options) => {
    if (!String(cmd).toLowerCase().includes('orca')) return realSpawn(cmd, args, options)
    const result = value => ({ status: 0, stdout: JSON.stringify({ ok: true, result: value }) })
    if (args.includes('worker-list')) return result({ workers: [] })
    assert.deepEqual(args, ['worktree', 'ps', '--limit', '2000', '--json'])
    assert.equal(options?.maxBuffer >= 16 * 1024 * 1024, true, 'worktree ps must raise maxBuffer to avoid ENOBUFS')
    const worktrees = Array.from({ length: 204 }, (_, i) => ({ repoId: REPO_ID, agents: [] }))
    worktrees.push({
      repoId: REPO_ID,
      agents: Array.from({ length: tailActive }, (_, i) => ({ orcaSessionId: `tail-live-${i}`, state: 'working' })),
    })
    return result({ truncated, hostScope: { omittedHostIds: [] }, worktrees })
  })
  syncBuiltinESMExports()
  try {
    const ok = await loopCli(['guard', '--dir', dir, '--role', 'leader', '--round', 'r205', '--session', 'leader-205'])
    assert.equal(ok.activeCount, 2, 'counts active session past row 200 plus new leader session')
    // Duplicate mapping of an already-live tail session deduplicates cleanly
    const dedup = await loopCli(['guard', '--dir', dir, '--role', 'close-dev', '--round', 'r205', '--session', 'tail-live-0'])
    assert.equal(dedup.activeCount, 2)
    // 5 more live sessions past row 200 + leader-205 = 6; a 7th distinct session must be rejected
    tailActive = 5
    await assert.rejects(loopCli(['guard', '--dir', dir, '--role', 'open-a', '--round', 'r205', '--session', 'seventh-session']), /Concurrency cap/)
    // Still fails closed if truncated is true
    tailActive = 1; truncated = true
    await assert.rejects(loopCli(['guard', '--dir', dir, '--role', 'open-a', '--round', 'r205', '--session', 'blocked-trunc']), /incomplete/)
  } finally { patch.mock.restore(); syncBuiltinESMExports(); fs.rmSync(dir, { recursive: true, force: true }) }
})
