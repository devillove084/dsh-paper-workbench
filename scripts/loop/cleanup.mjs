#!/usr/bin/env node
// Automatic Loop v4 branch, worktree & Orca worker cleanup with strict safety redlines.
// Never force-deletes unmerged branches, non-Loop branches, active workers, or dirty tracked worktrees.
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { CORE_BRANCHES, LOOP_BRANCH_PREFIXES, REPO_ID, ROLE_BOTS, need } from './protocol.mjs'
import { ORCA, childEnvironment, loadLibrary } from './env.mjs'

function norm(p) { return path.resolve(p).toLowerCase() }
export function isLoopBranch(branch, prefixes = LOOP_BRANCH_PREFIXES) {
  return typeof branch === 'string' && !CORE_BRANCHES.has(branch) && prefixes.some(p => branch.startsWith(p))
}

export function planWorkspaceCleanup({
  mainWorktreePath,
  worktrees = [],
  localBranches = [],
  remoteBranches = [],
  mergedLocalBranches = null,
  mergedRemoteBranches = null,
  mergedBranches = new Set(),
  workers = [],
  explicitBranches = new Set(),
  prefixes = LOOP_BRANCH_PREFIXES,
  safetyIssues = [],
  completedBranches = null,
  protectedBranches = new Set(),
}) {
  const localMerged = mergedLocalBranches instanceof Set ? mergedLocalBranches : mergedBranches
  const remoteMerged = mergedRemoteBranches instanceof Set ? mergedRemoteBranches : mergedBranches
  const mainNorm = norm(mainWorktreePath)
  const activeWorktreeSet = new Set(
    workers
      .filter(w => w.liveness === 'live' || w.activity === 'working' || w.state === 'running')
      .map(w => w.worktreePath)
      .filter(Boolean)
      .map(norm),
  )

  const removeWorktrees = []
  const removeLocalBranches = []
  const removeRemoteBranches = []
  const reclaimWorkers = []
  const skippedDirty = []
  const skippedUnmerged = []
  const skippedActive = []
  const skippedNonLoop = []

  const wtByBranch = new Map()
  for (const wt of worktrees) {
    if (norm(wt.path) === mainNorm) continue
    if (wt.branch) wtByBranch.set(wt.branch, wt)
    if (wt.branch && CORE_BRANCHES.has(wt.branch)) {
      skippedNonLoop.push({ path: wt.path, branch: wt.branch, reason: 'core branch protected (redline)' })
      continue
    }
    const eligibleBranch = !wt.branch || isLoopBranch(wt.branch, prefixes)
    if (!eligibleBranch) {
      skippedNonLoop.push({ path: wt.path, branch: wt.branch, reason: 'non-loop branch prefix' })
      continue
    }
    if (safetyIssues.length || wt.activeReason || activeWorktreeSet.has(norm(wt.path))) {
      skippedActive.push({ path: wt.path, branch: wt.branch, reason: [...safetyIssues, wt.activeReason || 'active Orca worker/chat or v4 guard'].join('; ') })
      continue
    }
    if (wt.dirtyTracked !== false) {
      skippedDirty.push({ path: wt.path, branch: wt.branch, reason: 'uncommitted tracked changes (redline protected)' })
      continue
    }
    if (wt.headMerged === false || (wt.branch && !localMerged.has(wt.branch)) || (!wt.branch && wt.headMerged !== true)) {
      skippedUnmerged.push({ path: wt.path, branch: wt.branch, reason: 'HEAD/branch not proven merged into refreshed origin/dev' })
      continue
    }
    if (protectedBranches.has(wt.branch) || wt.taskCompleted !== true) {
      skippedActive.push({ path: wt.path, branch: wt.branch, reason: 'Loop task incomplete or completion identity unknown' })
      continue
    }
    if (!Number.isFinite(wt.ageMs) || wt.ageMs < 30 * 60 * 1000) {
      skippedActive.push({ path: wt.path, branch: wt.branch, reason: 'workspace younger than 30 minutes or age unknown' })
      continue
    }
    if (!wt.branch && !isLoopBranch(wt.loopBranch, prefixes)) {
      skippedNonLoop.push({ path: wt.path, branch: null, reason: 'detached HEAD has no verified Loop checkpoint identity' })
      continue
    }
    removeWorktrees.push({ path: wt.path, branch: wt.branch || null })
  }

  const protectedBranchSet = new Set([
    ...protectedBranches,
    ...worktrees.filter(w => !removeWorktrees.some(r => norm(r.path) === norm(w.path))).flatMap(w => [w.loopBranch, ...(w.checkpointBranches || [])]),
    ...skippedDirty.map(s => s.branch),
    ...skippedActive.map(s => s.branch),
    ...skippedUnmerged.map(s => s.branch),
  ].filter(Boolean))

  for (const branch of localBranches) {
    if (safetyIssues.length || (completedBranches && !completedBranches.has(branch))) continue
    if (CORE_BRANCHES.has(branch) || protectedBranchSet.has(branch)) continue
    if (!isLoopBranch(branch, prefixes)) {
      if (explicitBranches.has(branch)) skippedNonLoop.push({ path: null, branch, reason: 'non-loop branch prefix (explicit override blocked)' })
      continue
    }
    if (!localMerged.has(branch)) {
      if (!wtByBranch.has(branch)) skippedUnmerged.push({ path: null, branch, reason: 'local branch not merged into dev/prod/main' })
      continue
    }
    removeLocalBranches.push(branch)
  }

  for (const branch of remoteBranches) {
    if (safetyIssues.length || (completedBranches && !completedBranches.has(branch))) continue
    if (CORE_BRANCHES.has(branch) || protectedBranchSet.has(branch)) continue
    if (!isLoopBranch(branch, prefixes)) {
      if (explicitBranches.has(branch)) skippedNonLoop.push({ path: null, branch, reason: 'non-loop remote branch prefix (explicit override blocked)' })
      continue
    }
    if (!remoteMerged.has(branch)) {
      skippedUnmerged.push({ path: null, branch: `origin/${branch}`, reason: 'remote branch not merged into dev/prod/main' })
      continue
    }
    removeRemoteBranches.push(branch)
  }

  for (const w of workers) {
    if (['exited', 'dead'].includes(w.liveness) || ['failed', 'stopped'].includes(w.state) || w.terminalState === 'reclaimable') {
      reclaimWorkers.push({ dispatchId: w.dispatchId, state: w.state, liveness: w.liveness })
    }
  }

  return {
    removeWorktrees,
    removeLocalBranches,
    removeRemoteBranches,
    reclaimWorkers,
    skippedDirty,
    skippedUnmerged,
    skippedActive,
    skippedNonLoop,
    hasAlerts: skippedDirty.length > 0 || skippedActive.length > 0 || safetyIssues.length > 0,
    safetyIssues,
  }
}

function git(cwd, args) {
  const res = spawnSync('git', ['-c', 'http.sslBackend=openssl', ...args], { cwd, env: childEnvironment({}), encoding: 'utf8', timeout: 30000, shell: false, windowsHide: true })
  return { ok: res.status === 0, stdout: (res.stdout || '').trim(), stderr: (res.stderr || '').trim() }
}

export function inspectGitRepo(repoRoot, baseRefs = ['origin/dev']) {
  const top = git(repoRoot, ['rev-parse', '--show-toplevel'])
  need(top.ok, `Not a git repo: ${repoRoot}`)
  const listed = git(repoRoot, ['-c', 'core.quotePath=false', 'worktree', 'list', '--porcelain', '-z'])
  need(listed.ok, 'Cannot inspect Git worktree registration')
  const wtRaw = listed.stdout
  const worktrees = []
  let cur = null
  for (const line of wtRaw.split('\0')) {
    if (line.startsWith('worktree ')) {
      if (cur) worktrees.push(cur)
      cur = { path: line.slice(9), branch: null, dirtyTracked: null, head: null }
    } else if (cur && line.startsWith('HEAD ')) {
      cur.head = line.slice(5)
    } else if (cur && line.startsWith('branch refs/heads/')) {
      cur.branch = line.slice('branch refs/heads/'.length).trim()
    }
  }
  if (cur) worktrees.push(cur)
  const mainWorktreePath = worktrees[0]?.path
  need(mainWorktreePath, 'Cannot identify main Git worktree')
  for (const wt of worktrees) {
    if (norm(wt.path) === norm(mainWorktreePath) || !fs.existsSync(wt.path)) continue
    const st = git(wt.path, ['status', '--porcelain', '--untracked-files=no'])
    wt.dirtyTracked = st.ok ? st.stdout.length > 0 : null
    try {
      const st = fs.statSync(wt.path)
      const timestamp = Math.max(st.birthtimeMs, st.mtimeMs)
      wt.ageMs = Number.isFinite(st.birthtimeMs) && st.birthtimeMs > 0
        && Number.isFinite(st.mtimeMs) && st.mtimeMs > 0 ? Date.now() - timestamp : null
    } catch { wt.ageMs = null }
  }

  const localBranches = git(mainWorktreePath, ['for-each-ref', '--format=%(refname:short)', 'refs/heads']).stdout.split(/\r?\n/).filter(Boolean)
  const remoteBranches = git(mainWorktreePath, ['for-each-ref', '--format=%(refname:short)', 'refs/remotes/origin']).stdout
    .split(/\r?\n/).filter(Boolean).filter(r => r !== 'origin/HEAD' && r.startsWith('origin/')).map(r => r.slice('origin/'.length))

  const mergedLocalBranches = new Set()
  const mergedRemoteBranches = new Set()
  for (const base of baseRefs) {
    const check = git(mainWorktreePath, ['rev-parse', '--verify', '--quiet', base])
    if (!check.ok) continue
    for (const line of git(mainWorktreePath, ['branch', '--merged', base, '--format=%(refname:short)']).stdout.split(/\r?\n/).filter(Boolean)) mergedLocalBranches.add(line)
    for (const line of git(mainWorktreePath, ['branch', '-r', '--merged', base, '--format=%(refname:short)']).stdout.split(/\r?\n/).filter(Boolean)) {
      if (line.startsWith('origin/') && line !== 'origin/HEAD') mergedRemoteBranches.add(line.slice('origin/'.length))
    }
  }
  for (const wt of worktrees) wt.headMerged = baseRefs.some(base => git(mainWorktreePath, ['merge-base', '--is-ancestor', wt.head, base]).ok)
  return { mainWorktreePath, worktrees, localBranches, remoteBranches, mergedLocalBranches, mergedRemoteBranches }
}

function orca(args) {
  return spawnSync(ORCA, args, { env: childEnvironment({}), encoding: 'utf8', timeout: 20000, maxBuffer: 16 * 1024 * 1024, shell: false, windowsHide: true })
}

function runtimeSnapshot() {
  const res = orca(['worktree', 'ps', '--limit', '2000', '--json'])
  need(res.status === 0, 'Orca activity query failed; preserving workspaces')
  const parsed = JSON.parse(res.stdout)
  need(parsed.ok === true && Array.isArray(parsed.result?.worktrees) && parsed.result.truncated === false && Array.isArray(parsed.result.hostScope?.omittedHostIds) && !parsed.result.hostScope.omittedHostIds.length, 'Orca activity snapshot incomplete; preserving workspaces')
  need(parsed.result.worktrees.every(row => row && (row.repoId !== REPO_ID || (typeof row.path === 'string' && path.isAbsolute(row.path)))), 'Orca worktree path mapping incomplete; registration unknown; preserving workspaces')
  return parsed.result.worktrees
}

function openPullRequestBranches() {
  const res = spawnSync('gh', ['api', 'repos/qianxi-00/dsh-paper-workbench/pulls?state=open&per_page=100', '--paginate', '--slurp'], {
    env: childEnvironment(loadLibrary(), ['GH_TOKEN']), encoding: 'utf8', timeout: 30000, shell: false, windowsHide: true,
  })
  need(res.status === 0, 'Open pull request query failed; preserving workspaces and branches')
  const pages = JSON.parse(res.stdout)
  need(Array.isArray(pages) && pages.length > 0 && pages.every(page => Array.isArray(page) && page.every(pr =>
    pr?.state === 'open' && typeof pr.head?.ref === 'string' && pr.head.ref.length > 0 && /^[a-f0-9]{40}$/.test(pr.head.sha))),
  'Open pull request snapshot incomplete; preserving workspaces and branches')
  return new Set(pages.flat().map(pr => pr.head.ref))
}

function cleanupInspection(repoRoot, dir, explicitBranches, refresh) {
  const safetyIssues = []
  if (refresh && !git(repoRoot, ['fetch', '--prune', 'origin']).ok) safetyIssues.push('Cannot refresh origin refs; merge identity unknown')
  const inspected = inspectGitRepo(repoRoot)
  if (!git(repoRoot, ['rev-parse', '--verify', 'origin/dev^{commit}']).ok) safetyIssues.push('origin/dev missing; merge identity unknown')
  let state = { activeSessions: {}, claims: {}, checkpoints: {} }, runtime = []
  try {
    const parsed = JSON.parse(fs.readFileSync(path.join(dir, 'state.json'), 'utf8'))
    need(parsed?.schemaVersion === 4 && ['activeSessions', 'claims', 'checkpoints'].every(k => parsed[k] && typeof parsed[k] === 'object' && !Array.isArray(parsed[k])), 'Invalid Loop state')
    need(['activeSessions', 'claims', 'checkpoints'].every(k => Object.values(parsed[k]).every(v => v && typeof v === 'object' && !Array.isArray(v))), 'Invalid Loop identity record')
    state = parsed
  } catch { safetyIssues.push('Loop state missing/unreadable; task and guard identity/role unknown') }
  try { runtime = runtimeSnapshot() } catch (err) { safetyIssues.push(err.message) }
  let protectedBranches = new Set()
  try { protectedBranches = openPullRequestBranches() } catch (err) { safetyIssues.push(`Open pull request protection unavailable: ${err.message}`) }
  const botNames = new Set(Object.values(ROLE_BOTS).map(b => b.name))
  const activePaths = new Map()
  for (const [key, guard] of Object.entries(state.activeSessions || {})) {
    if (!Object.hasOwn(ROLE_BOTS, guard?.role) || guard?.sessionId !== key) safetyIssues.push('Active v4 guard identity/role unknown; preserving all Loop workspaces')
    if (guard?.nativeBinding) safetyIssues.push('Active v4 guard native caller ownership unverified; preserving all Loop workspaces')
    if (typeof guard?.worktree === 'string' && path.isAbsolute(guard.worktree)) activePaths.set(norm(guard.worktree), 'active v4 guard')
    else safetyIssues.push('Active v4 guard has no worktree mapping; preserving all Loop workspaces')
  }
  for (const row of runtime) {
    if (row.repoId !== REPO_ID && !(row.botHome && botNames.has(row.bot))) continue
    const agents = row.agents || []
    const idle = ['inactive', 'done'].includes(row.status) && row.terminalVerdict === 'none' && agents.every(a => a.state === 'done')
    if (!idle) {
      if (row.botHome || !row.path) safetyIssues.push('Dedicated Bot chat active/uncertain with no worktree mapping; preserving all Loop workspaces')
      else activePaths.set(norm(row.path), 'Orca chat/terminal active or liveness uncertain')
    }
  }
  const claims = Object.values(state.claims || {}), checkpoints = Object.values(state.checkpoints || {})
  const terminal = c => ['DONE', 'COMPLETED', 'CLEANUP_READY'].includes(c.stage)
  const knownClaim = cp => Number.isSafeInteger(cp.issue) && cp.issue > 0 ? state.claims[String(cp.issue)] : null
  const relatedClaim = cp => knownClaim(cp)?.issue === cp.issue ? knownClaim(cp) : null
  const completedClaim = c => Number.isSafeInteger(c.issue) && c.issue > 0 && state.claims[String(c.issue)] === c && c.status === 'DONE'
  const branchMerged = branch => isLoopBranch(branch)
    && (inspected.localBranches.includes(branch) || inspected.remoteBranches.includes(branch))
    && (!inspected.localBranches.includes(branch) || inspected.mergedLocalBranches.has(branch))
    && (!inspected.remoteBranches.includes(branch) || inspected.mergedRemoteBranches.has(branch))
  const completedQa = cp => {
    const claim = relatedClaim(cp)
    return cp.role === 'close-qa' && terminal(cp) && typeof cp.worktree === 'string' && path.isAbsolute(cp.worktree)
      && /^[a-f0-9]{40}$/.test(cp.sha || '') && isLoopBranch(cp.branch)
      && claim?.status === 'DONE' && typeof claim.worktree === 'string' && path.isAbsolute(claim.worktree) && branchMerged(claim.branch)
  }
  const qaName = /^agent\/qa(?:-?(\d+)|-|$)/
  const qaBranch = branch => qaName.test(branch || '') || checkpoints.some(c => c.role === 'close-qa' && c.branch === branch)
  const relatedCheckpoints = cp => checkpoints.filter(c => c.branch === cp.branch
    || (typeof c.worktree === 'string' && cp.worktree && norm(c.worktree) === norm(cp.worktree)))
  const completedBranches = new Set()
  for (const branch of [...inspected.localBranches, ...inspected.remoteBranches]) {
    const records = claims.filter(c => c.branch === branch)
    if (!qaBranch(branch) && records.length && records.every(completedClaim)) completedBranches.add(branch)
  }
  // A QA branch belongs to its terminal checkpoint's issue, not the development
  // branch name. Check both refs so a different remote tip cannot inherit proof.
  const verifiedQa = new Set()
  for (const cp of checkpoints.filter(completedQa)) {
    // Worktree removal does not retire its checkpoints. Every path/branch record
    // must agree before any entry point (including orphan refs) can delete it.
    if (!relatedCheckpoints(cp).every(c => completedQa(c) && c.issue === cp.issue && c.sha === cp.sha
      && c.branch === cp.branch && norm(c.worktree) === norm(cp.worktree))) continue
    const refs = [
      ...(inspected.localBranches.includes(cp.branch) ? [`refs/heads/${cp.branch}`] : []),
      ...(inspected.remoteBranches.includes(cp.branch) ? [`refs/remotes/origin/${cp.branch}`] : []),
    ]
    const related = claims.filter(c => c.branch === cp.branch)
    if (refs.length && related.every(completedClaim) && refs.every(ref => {
      const tip = git(repoRoot, ['rev-parse', '--verify', ref])
      return tip.ok && tip.stdout === cp.sha
    })) { verifiedQa.add(cp); completedBranches.add(cp.branch) }
  }
  // Unknown identity withholds deletion authority but must retain known refs,
  // even after the QA directory/registration has already disappeared.
  for (const cp of checkpoints.filter(c => qaBranch(c.branch) || c.role === 'close-qa')) {
    if (verifiedQa.has(cp)) continue
    for (const c of relatedCheckpoints(cp)) {
      for (const branch of [c.branch, knownClaim(c)?.branch]) completedBranches.delete(branch)
    }
  }
  // Guard/checkpoint references protect orphan refs too, after registration is gone.
  for (const cp of checkpoints) {
    if (!terminal(cp) || (cp.worktree && activePaths.has(norm(cp.worktree)))) {
      for (const branch of [cp.branch, knownClaim(cp)?.branch]) if (branch) protectedBranches.add(branch)
    }
  }
  for (const claim of claims) {
    if (claim.status === 'ACTIVE' || (claim.worktree && activePaths.has(norm(claim.worktree)))) {
      if (claim.branch) protectedBranches.add(claim.branch)
    }
  }
  for (const wt of inspected.worktrees) {
    wt.activeReason = activePaths.get(norm(wt.path))
    const cps = checkpoints.filter(c => c.worktree && norm(c.worktree) === norm(wt.path))
    // Association protects references even when a checkpoint cannot authorize removal.
    wt.checkpointBranches = cps.flatMap(c => [c.branch, knownClaim(c)?.branch]).filter(branch => isLoopBranch(branch))
    const matching = claims.filter(c => (c.worktree && norm(c.worktree) === norm(wt.path)) || (wt.branch && c.branch === wt.branch))
    wt.taskCompleted = matching.length > 0 && matching.every(completedClaim) && cps.every(terminal)
    if (qaBranch(wt.branch) || cps.some(c => c.role === 'close-qa')) {
      wt.taskCompleted = cps.length > 0 && cps.every(c => verifiedQa.has(c) && c.sha === wt.head && (!wt.branch || c.branch === wt.branch))
        && matching.every(completedClaim)
    }
    // Branch issue hints can only withhold authority, never replace association proof.
    const hintedIssue = qaName.exec(wt.branch || '')?.[1]
    const hintedClaim = hintedIssue && state.claims[String(Number(hintedIssue))]
    if (wt.branch && !matching.length && !cps.length && !checkpoints.some(cp => cp.branch === wt.branch) && !hintedClaim
      && !fs.existsSync(path.join(wt.path, '.loop-checkpoint.json'))) wt.taskCompleted = true
    if (!wt.branch) {
      const cp = cps.find(c => c.sha === wt.head && terminal(c) && isLoopBranch(c.branch))
      wt.loopBranch = cp?.branch
      wt.taskCompleted = wt.taskCompleted && Boolean(cp) && matching.every(c => c.branch === cp.branch)
    }
  }
  const plan = planWorkspaceCleanup({ ...inspected, safetyIssues, completedBranches, protectedBranches, explicitBranches: new Set(explicitBranches) })
  // QA reclamation still needs the associated development refs as merge proof.
  // Remove dependent QA refs first; every individual deletion is freshly checked.
  const qaFirst = (a, b) => Number(qaBranch(b)) - Number(qaBranch(a))
  plan.removeLocalBranches.sort(qaFirst)
  plan.removeRemoteBranches.sort(qaFirst)
  return { inspected, runtime, plan }
}

export function runCleanup({ repoRoot, dir = path.join(os.homedir(), 'loop/dsh-paper-workbench/v4'), apply = false, deleteRemote = true, explicitBranches = [] }) {
  const { inspected, plan } = cleanupInspection(repoRoot, dir, explicitBranches, true)
  const executed = { removedWorktrees: [], removedLocalBranches: [], removedRemoteBranches: [], worktreeResults: [], errors: [] }
  const observed = (wt, rows) => {
    let gitRegistered = null
    try { gitRegistered = inspectGitRepo(repoRoot).worktrees.some(w => norm(w.path) === norm(wt.path)) }
    catch (err) { executed.errors.push(err.message) }
    return {
      directoryExists: fs.existsSync(wt.path), gitFileExists: fs.existsSync(path.join(wt.path, '.git')), gitRegistered,
      orcaRegistered: rows === null ? null : rows.some(w => w.repoId === REPO_ID && w.path && norm(w.path) === norm(wt.path)),
    }
  }
  if (apply) {
    for (const wt of plan.removeWorktrees) {
      const fresh = cleanupInspection(repoRoot, dir, explicitBranches, true)
      const original = inspected.worktrees.find(w => norm(w.path) === norm(wt.path))
      if (!fresh.plan.removeWorktrees.some(w => norm(w.path) === norm(wt.path)) || fresh.inspected.worktrees.find(w => norm(w.path) === norm(wt.path))?.head !== original.head) {
        executed.errors.push(`worktree ${wt.path}: eligibility changed before removal; preserved`); continue
      }
      const before = observed(wt, fresh.runtime)
      if (before.gitRegistered !== true || before.orcaRegistered === null) { executed.errors.push(`worktree ${wt.path}: cannot verify registration before removal`); break }
      const command = before.orcaRegistered ? 'orca worktree rm' : 'git worktree remove'
      const res = before.orcaRegistered
        ? orca(['worktree', 'rm', '--worktree', `id:${REPO_ID}::${wt.path.replace(/\\/g, '/')}`, '--json'])
        : git(inspected.mainWorktreePath, ['worktree', 'remove', wt.path])
      let rows = null
      try { rows = runtimeSnapshot() } catch (err) { executed.errors.push(err.message) }
      const after = observed(wt, rows)
      const ok = (res.status === 0 || res.ok === true) && Object.values(after).every(v => v === false)
      executed.worktreeResults.push({ path: wt.path, command, before, after, ok, exitCode: res.status ?? (res.ok ? 0 : 1), error: res.stderr || '' })
      if (ok) executed.removedWorktrees.push(wt.path)
      else { executed.errors.push(`worktree ${wt.path}: ${res.stderr || 'removal incomplete; inspect remaining disk/Git/Orca state'}`); break }
    }
    // No prune, force, or fallback after a failed removal: it can already have side effects.
    if (executed.errors.length) return { mode: 'apply', plan, executed }
    for (const b of plan.removeLocalBranches) {
      const freshPlan = cleanupInspection(repoRoot, dir, explicitBranches, true).plan
      if (!freshPlan.removeLocalBranches.includes(b)) continue
      const g = git(inspected.mainWorktreePath, ['branch', '-d', b])
      if (g.ok) executed.removedLocalBranches.push(b)
      else { executed.errors.push(`local branch ${b}: ${g.stderr}`); break }
    }
    if (executed.errors.length) return { mode: 'apply', plan, executed }
    if (deleteRemote) {
      for (const b of plan.removeRemoteBranches) {
        const freshPlan = cleanupInspection(repoRoot, dir, explicitBranches, true).plan
        if (!freshPlan.removeRemoteBranches.includes(b)) continue
        const g = git(inspected.mainWorktreePath, ['push', 'origin', '--delete', b])
        if (g.ok) executed.removedRemoteBranches.push(b)
        else { executed.errors.push(`remote branch ${b}: ${g.stderr}`); break }
      }
    }
  }
  return { mode: apply ? 'apply' : 'dry-run', plan, executed }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const apply = args.includes('--apply')
  const noRemote = args.includes('--no-remote')
  const rootIdx = args.indexOf('--repo-root')
  const repoRoot = rootIdx >= 0 && args[rootIdx + 1] ? args[rootIdx + 1] : process.cwd()
  const branchIdx = args.indexOf('--branch')
  const dirIdx = args.indexOf('--dir')
  const dir = dirIdx >= 0 ? args[dirIdx + 1] : undefined
  const explicitBranches = branchIdx >= 0 && args[branchIdx + 1] ? [args[branchIdx + 1]] : []
  try { const result = runCleanup({ repoRoot, dir, apply, deleteRemote: !noRemote, explicitBranches }); console.log(JSON.stringify(result, null, 2)); if (result.executed.errors.length) process.exitCode = 1 }
  catch (err) { console.error(JSON.stringify({ error: err.message })); process.exitCode = 1 }
}
