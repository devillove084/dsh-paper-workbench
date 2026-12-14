#!/usr/bin/env node
// Lightweight Orca Loop v4.1 state, concurrency guard, claim lock, merge lock, rework breaker, checkpoint & release seam.
// GitHub Issues/PRs/CI remain the source of truth; local JSON holds only minimal coordination locks.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { EXECUTION_DEFAULTS, REPO, REPO_ID, ROLES, ROLE_BOTS, digest, need } from './protocol.mjs'
import { ORCA, childEnvironment, diagnostics, loadLibrary } from './env.mjs'

export const DEFAULT_DIR = path.join(os.homedir(), 'loop', 'dsh-paper-workbench', 'v4')
const STATE_FILE = 'state.json'
const LOCK_FILE = 'lock.json'
const PHASE_RANK = { canary: 1, probe: 2, stable: 3, close: 4 }
const MERGE_LOCK_TTL_MS = 30 * 60000
export const SESSION_TTL_MS = 60 * 60000
const REWORK_CIRCUIT_BREAK_COUNT = 3
const DEFAULT_MIN_PATCH_COMMITS = 2
const FEAT_COMMIT_RE = /^feat(?:\([^)]+\))?!?:/im
const NON_PUBLISHABLE_COMMIT_RE = /^(?:chore\((?:loop|ci|release|deps)\)|docs\(loop\)|ci(?:\([^)]+\))?|test(?:\([^)]+\))?):/i
const PUBLISHABLE_PATH_RE = /^(?:lib\/|assets\/|skills\/|docs\/|cordis\.patch\.yml$|icon\.svg$|package\.json$|README\.md$|LICENSE$|scripts\/(?:doctor\.mjs|install-agent\.mjs|install\.ps1|install\.sh|layout\.mjs|audit-library\.mjs|batch-layout\.mjs|quality\/[^/]+\.mjs)$)/

export function emptyState() {
  return {
    schemaVersion: 4,
    updatedAt: null,
    activeSessions: {},
    claims: {},
    checkpoints: {},
    openDedupe: {},
    mergeLock: null,
    priorityMerge: null,
    reworks: {},
    candidate: null,
    candidates: {},
  }
}

function pidAlive(pid) {
  if (!Number.isSafeInteger(pid) || pid <= 0) return false
  try { process.kill(pid, 0); return true }
  catch (err) { return err?.code !== 'ESRCH' }
}

function writeAtomic(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`
  const fd = fs.openSync(tmp, 'w', 0o600)
  try {
    fs.writeFileSync(fd, JSON.stringify(value, null, 2) + '\n', 'utf8')
    fs.fsyncSync(fd)
  } finally {
    fs.closeSync(fd)
  }
  fs.renameSync(tmp, file)
}

export function readState(dir = DEFAULT_DIR) {
  const file = path.join(dir, STATE_FILE)
  if (!fs.existsSync(file)) return emptyState()
  const parsed = JSON.parse(fs.readFileSync(file, 'utf8'))
  need(parsed?.schemaVersion === 4, `Unsupported Loop v4 state schemaVersion: ${parsed?.schemaVersion}`)
  return {
    ...emptyState(),
    ...parsed,
    activeSessions: parsed.activeSessions || {},
    claims: parsed.claims || {},
    checkpoints: parsed.checkpoints || {},
    openDedupe: parsed.openDedupe || {},
    mergeLock: parsed.mergeLock ?? null,
    priorityMerge: parsed.priorityMerge ?? null,
    reworks: parsed.reworks || {},
    candidates: parsed.candidates || {},
  }
}

function normalizePositiveInt(value, label) {
  if (typeof value === 'boolean' || value === null || value === undefined || (typeof value === 'string' && !value.trim())) {
    throw new Error(`Valid positive ${label} required`)
  }
  const num = Number(value)
  need(Number.isSafeInteger(num) && num > 0, `Valid positive ${label} required`)
  return String(num)
}

function isMergeLockActive(lock, nowMs = Date.now()) {
  if (!lock || typeof lock !== 'object') return false
  const exp = Date.parse(lock.expiresAt)
  return Number.isFinite(exp) && exp > nowMs
}

function isSessionExpired(entry, nowMs, ttlMs) {
  if (!entry || typeof entry !== 'object') return false
  const explicitExp = Date.parse(entry.expiresAt)
  if (Number.isFinite(explicitExp)) return explicitExp <= nowMs
  if (entry.expiresAt !== undefined) return false
  const baseTs = Date.parse(entry.updatedAt || entry.startedAt)
  return Number.isFinite(baseTs) && (baseTs + ttlMs) <= nowMs
}

function sessionActivity(entry) {
  const id = entry?.sessionId
  if (typeof id !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) return 'unknown'
  try {
    const res = spawnSync(ORCA, ['agent', 'read', `orca_session_id:${id}`, '--limit', '1', '--json'], { env: childEnvironment({}), encoding: 'utf8', timeout: 10000, shell: false, windowsHide: true })
    const parsed = JSON.parse(res.stdout)
    return res.status === 0 && parsed.ok === true && parsed.result?.orcaSessionId === id && parsed.result.kind === 'chat'
      ? parsed.result.state : 'unknown'
  } catch { return 'unknown' }
}

export function isSessionActive(entry, nowMs = Date.now(), ttlMs = SESSION_TTL_MS, activity = 'unknown') {
  return !isSessionExpired(entry, nowMs, ttlMs) || activity !== 'done'
}

function pruneExpiredSessions(state, nowMs = Date.now(), ttlMs = SESSION_TTL_MS, keep = null, offline = false) {
  const pruned = []
  for (const [id, entry] of Object.entries(state.activeSessions || {})) {
    if (id !== keep && entry?.sessionId === id && ROLES.includes(entry.role) && typeof entry.roundId === 'string' && entry.roundId.trim()
      && isSessionExpired(entry, nowMs, ttlMs) && !isSessionActive(entry, nowMs, ttlMs, offline ? 'unknown' : sessionActivity(entry))) {
      delete state.activeSessions[id]
      pruned.push(id)
    }
  }
  return pruned
}

function readLock(lockPath) {
  let bytes
  try { bytes = fs.readFileSync(lockPath, 'utf8') }
  catch (error) { if (error?.code === 'ENOENT') return null; throw error }
  let owner
  try { owner = JSON.parse(bytes) }
  catch { throw new Error('Loop state locked by unknown owner; invalid lock JSON') }
  need(owner && Number.isSafeInteger(owner.pid) && owner.pid >= 0, 'Loop state locked by unknown owner; invalid lock PID')
  return owner
}

function removeEmptyGate(gate) {
  try { fs.rmdirSync(gate) }
  catch (error) { if (!['ENOENT', 'ENOTEMPTY', 'EEXIST'].includes(error?.code)) throw error }
}

function recoveryGate(lockPath) {
  const gate = `${lockPath}.recovery`
  const owner = `${process.pid}-${randomUUID()}`
  const prepared = `${gate}.${owner}`
  fs.mkdirSync(prepared, { mode: 0o700 })
  let published = false
  try {
    const fd = fs.openSync(path.join(prepared, owner), 'wx', 0o600)
    try {
      fs.writeFileSync(fd, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }))
      fs.fsyncSync(fd)
    } finally { fs.closeSync(fd) }
    for (let attempt = 0; attempt < 3; attempt++) {
      try { fs.renameSync(prepared, gate); published = true; break }
      catch (error) {
        if (!['EEXIST', 'ENOTEMPTY', 'EPERM', 'EACCES'].includes(error?.code)) throw error
        let entries
        try { entries = fs.readdirSync(gate) }
        catch (readError) { if (readError?.code === 'ENOENT') continue; throw readError }
        if (entries.length) {
          const match = entries.length === 1 && /^([1-9][0-9]*)-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.exec(entries[0])
          need(match && !pidAlive(Number(match[1])), 'Loop state lock recovery in progress; retry after it completes')
          // Delete only this dead identity. A delayed contender cannot unlink a
          // successor's different name; rmdir cannot delete its nonempty gate.
          try { fs.unlinkSync(path.join(gate, entries[0])) }
          catch (unlinkError) { if (unlinkError?.code !== 'ENOENT') throw unlinkError }
        }
        removeEmptyGate(gate)
      }
    }
    need(published, 'Loop state lock recovery in progress; retry after it completes')
  } finally {
    if (!published) {
      try { fs.unlinkSync(path.join(prepared, owner)) }
      catch (error) { if (error?.code !== 'ENOENT') throw error }
      fs.rmdirSync(prepared)
    }
  }
  return { file: path.join(gate, owner), release() {
    fs.unlinkSync(path.join(gate, owner))
    removeEmptyGate(gate)
  } }
}

export function withLock(dir, fn) {
  fs.mkdirSync(dir, { recursive: true })
  const lockPath = path.join(dir, LOCK_FILE)
  const observed = readLock(lockPath)
  need(!observed || !pidAlive(observed.pid), `Loop state locked by live PID ${observed?.pid}; retry after it exits`)
  const gate = recoveryGate(lockPath)
  let acquired = false
  try {
    try {
      // Every creator shares the gate, including the interval with no primary
      // lock. Re-read only after ownership; the earlier observation grants nothing.
      const current = readLock(lockPath)
      need(!current || !pidAlive(current.pid), `Loop state locked by live PID ${current?.pid}; retry after it exits`)
      if (current) fs.unlinkSync(lockPath)
      // Publish complete bytes without replacing another lock or leaving an
      // ownerless empty file if killed between exclusive open and write.
      fs.linkSync(gate.file, lockPath)
      acquired = true
    } finally { gate.release() }
  } catch (error) {
    if (acquired) fs.unlinkSync(lockPath)
    throw error
  }
  try {
    const state = readState(dir)
    const result = fn(state)
    state.updatedAt = new Date().toISOString()
    writeAtomic(path.join(dir, STATE_FILE), state)
    return result
  } finally {
    try { fs.unlinkSync(lockPath) } catch { /* already released */ }
  }
}

export function launchSpec(extra = {}) {
  const spec = {
    agent: EXECUTION_DEFAULTS.agent,
    model: EXECUTION_DEFAULTS.model,
    effort: EXECUTION_DEFAULTS.effort,
    allowNestedSubagents: EXECUTION_DEFAULTS.allowNestedSubagents,
    maxConcurrency: EXECUTION_DEFAULTS.maxConcurrency,
    checkpointTurnThreshold: EXECUTION_DEFAULTS.checkpointTurnThreshold,
    ...extra,
  }
  need(spec.agent === EXECUTION_DEFAULTS.agent, `Only ${EXECUTION_DEFAULTS.agent} harness is permitted`)
  need(spec.model === EXECUTION_DEFAULTS.model, `Only ${EXECUTION_DEFAULTS.model} model is permitted`)
  need(spec.effort === EXECUTION_DEFAULTS.effort, `Only ${EXECUTION_DEFAULTS.effort} reasoning effort is permitted`)
  need(spec.allowNestedSubagents === false, 'Nested subagents are disabled to protect the 10-session upstream cap')
  need(Number.isSafeInteger(spec.maxConcurrency) && spec.maxConcurrency >= 1 && spec.maxConcurrency <= EXECUTION_DEFAULTS.maxConcurrency, `maxConcurrency must be an integer between 1 and ${EXECUTION_DEFAULTS.maxConcurrency}`)
  spec.argv = ['--agent', spec.agent, '--model', spec.model, '--effort', spec.effort]
  return spec
}

export function acquireSession(dir, { sessionId, role, roundId, worktree = null, nativeSessionId = null, externalActive = 0, externalSessions = [], offline = false, maxConcurrency = EXECUTION_DEFAULTS.maxConcurrency, ttlMs = SESSION_TTL_MS, nowMs = Date.now() }) {
  need(ROLES.includes(role), `Unknown role: ${role}`)
  need(typeof sessionId === 'string' && sessionId.trim(), 'sessionId required')
  need(typeof roundId === 'string' && roundId.trim(), 'roundId required')
  need(Number.isSafeInteger(externalActive) && externalActive >= 0, 'externalActive must be a non-negative integer')
  need(Array.isArray(externalSessions) && externalSessions.every(id => typeof id === 'string' && id.trim()), 'externalSessions must contain session identities')
  need(typeof ttlMs === 'number' && Number.isSafeInteger(ttlMs) && ttlMs > 0, 'Valid positive ttlMs required')
  need(typeof nowMs === 'number' && Number.isFinite(nowMs) && nowMs >= 0, 'Valid nowMs timestamp required')
  if (worktree !== null) {
    need(typeof worktree === 'string' && path.isAbsolute(worktree), 'worktree must be an absolute directory path')
    need(fs.statSync(worktree).isDirectory(), 'worktree must be a directory')
    worktree = fs.realpathSync.native(worktree)
  }
  const spec = launchSpec({ maxConcurrency })
  need(nativeSessionId === null, 'Native caller process authentication unavailable; native binding refused')
  const nowIso = new Date(nowMs).toISOString()
  const expiresAt = new Date(nowMs + ttlMs).toISOString()
  return withLock(dir, (state) => {
    const existing = state.activeSessions[sessionId]
    if (Object.hasOwn(state.activeSessions, sessionId)) need(existing?.sessionId === sessionId && existing.role === role && existing.roundId === roundId, 'Guard session/role/round identity mismatch')
    // Reentry itself is activity: do not lose its ownership or workspace at an expired deadline.
    const pruned = pruneExpiredSessions(state, nowMs, ttlMs, sessionId, offline)
    const identities = new Set([...Object.keys(state.activeSessions), ...externalSessions])
    const current = identities.size + externalActive
    if (existing) {
      need(current <= maxConcurrency, `Concurrency cap reached (${current}/${maxConcurrency}); preserving existing guard`)
      if (worktree !== null) existing.worktree = worktree
      existing.updatedAt = nowIso
      existing.expiresAt = expiresAt
      return { ok: true, idempotent: true, activeCount: current, pruned, spec }
    }
    const activeCount = current + (identities.has(sessionId) ? 0 : 1)
    need(activeCount <= maxConcurrency, `Concurrency cap reached (${current}/${maxConcurrency}); deferring ${role} to protect upstream 10-session limit`)
    state.activeSessions[sessionId] = { sessionId, role, roundId, worktree, startedAt: nowIso, updatedAt: nowIso, expiresAt }
    return { ok: true, activeCount, maxConcurrency, pruned, spec }
  })
}

export function releaseSession(dir, { sessionId, offline = false, ttlMs = SESSION_TTL_MS, nowMs = Date.now() }) {
  need(typeof sessionId === 'string' && sessionId.trim(), 'sessionId required')
  need(typeof ttlMs === 'number' && Number.isSafeInteger(ttlMs) && ttlMs > 0, 'Valid positive ttlMs required')
  need(typeof nowMs === 'number' && Number.isFinite(nowMs) && nowMs >= 0, 'Valid nowMs timestamp required')
  return withLock(dir, (state) => {
    const existed = Boolean(state.activeSessions[sessionId])
    delete state.activeSessions[sessionId]
    const pruned = pruneExpiredSessions(state, nowMs, ttlMs, null, offline)
    return { ok: true, released: existed, pruned, activeCount: Object.keys(state.activeSessions).length }
  })
}

export function claimIssue(dir, { issue, roundId, branch = null, worktree = null, ownerSession = null }) {
  const num = Number(issue)
  need(Number.isSafeInteger(num) && num > 0, 'Valid positive issue number required')
  need(typeof roundId === 'string' && roundId.trim(), 'roundId required')
  const key = String(num)
  return withLock(dir, (state) => {
    const existing = state.claims[key]
    if (existing && existing.status === 'ACTIVE') {
      if (existing.roundId === roundId) return { ok: true, idempotent: true, claim: existing }
      throw new Error(`Issue #${key} already claimed by round ${existing.roundId} (${existing.stage})`)
    }
    const claim = {
      issue: num,
      roundId,
      branch,
      worktree,
      ownerSession,
      stage: 'DEVELOPING',
      status: 'ACTIVE',
      claimedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    state.claims[key] = claim
    return { ok: true, claim }
  })
}

export function releaseClaim(dir, { issue, status = 'DONE', reason = '' }) {
  const key = String(Number(issue))
  need(['DONE', 'RELEASED', 'BLOCKED'].includes(status), `Invalid claim status: ${status}`)
  return withLock(dir, (state) => {
    const existing = state.claims[key]
    need(existing, `No claim found for issue #${key}`)
    existing.status = status
    existing.reason = reason
    existing.updatedAt = new Date().toISOString()
    return { ok: true, claim: existing }
  })
}

export function saveCheckpoint(dir, { key, issue = null, role, stage, branch = null, sha = null, worktree = null, turnsUsed = null, reason = 'handoff', summary, nextStep }) {
  need(typeof key === 'string' && key.trim(), 'Checkpoint key required (e.g. issue-8 or baseline)')
  need(ROLES.includes(role), `Unknown role: ${role}`)
  need(typeof summary === 'string' && summary.trim(), 'Checkpoint summary required')
  need(typeof nextStep === 'string' && nextStep.trim(), 'Checkpoint nextStep required')
  const entry = {
    schemaVersion: 1,
    key,
    issue: issue ? Number(issue) : null,
    role,
    stage: stage || 'IN_PROGRESS',
    branch,
    sha,
    worktree,
    turnsUsed: turnsUsed !== null && turnsUsed !== undefined ? Number(turnsUsed) : null,
    reason,
    summary: summary.trim(),
    nextStep: nextStep.trim(),
    savedAt: new Date().toISOString(),
    resumeSpec: launchSpec(),
  }
  const saved = withLock(dir, (state) => {
    state.checkpoints[key] = entry
    if (issue && state.claims[String(Number(issue))]) {
      state.claims[String(Number(issue))].stage = entry.stage
      // Independent QA has its own branch; it must not replace the developer's
      // task identity that cleanup uses to prove the association.
      if (role === 'close-dev' && branch) state.claims[String(Number(issue))].branch = branch
      state.claims[String(Number(issue))].updatedAt = entry.savedAt
    }
    return entry
  })
  if (worktree && fs.existsSync(worktree)) {
    writeAtomic(path.join(worktree, '.loop-checkpoint.json'), saved)
  }
  return { ok: true, checkpoint: saved }
}

export function recordOpenFinding(dir, { fingerprint, title, issue = null, roundId, status = 'REPORTED' }) {
  need(typeof fingerprint === 'string' && fingerprint.trim(), 'fingerprint required')
  need(typeof title === 'string' && title.trim(), 'title required')
  const fp = fingerprint.trim().toLowerCase()
  return withLock(dir, (state) => {
    const existing = state.openDedupe[fp]
    if (existing) return { duplicate: true, existing }
    const entry = { fingerprint: fp, title: title.trim(), issue: issue ? Number(issue) : null, roundId: roundId || null, status, recordedAt: new Date().toISOString() }
    state.openDedupe[fp] = entry
    return { duplicate: false, entry }
  })
}

export function acquireMergeLock(dir, { pr, roundId, driftCount = 0, nowMs }) {
  const prKey = normalizePositiveInt(pr, 'PR number')
  need(typeof roundId === 'string' && roundId.trim(), 'roundId required')
  const rid = roundId.trim()
  if (typeof driftCount === 'boolean') throw new Error('driftCount must be a non-negative integer')
  const drift = Number(driftCount ?? 0)
  need(Number.isSafeInteger(drift) && drift >= 0, 'driftCount must be a non-negative integer')
  if (typeof nowMs === 'boolean') throw new Error('Valid nowMs timestamp required')
  const now = nowMs === undefined || nowMs === null ? Date.now() : Number(nowMs)
  need(Number.isFinite(now) && now >= 0, 'Valid nowMs timestamp required')
  const nowIso = new Date(now).toISOString()

  return withLock(dir, (state) => {
    if (state.mergeLock && !isMergeLockActive(state.mergeLock, now)) {
      state.mergeLock = null
    }

    if (state.priorityMerge && state.priorityMerge.pr !== prKey) {
      return {
        ok: false,
        blockedByPriorityPr: state.priorityMerge.pr,
        reason: `Blocked by priority merge PR #${state.priorityMerge.pr} (round ${state.priorityMerge.roundId}, driftCount=${state.priorityMerge.driftCount})`,
      }
    }

    if (drift >= 2 && (!state.priorityMerge || state.priorityMerge.pr === prKey)) {
      const sameRound = state.priorityMerge?.pr === prKey && state.priorityMerge.roundId === rid
      state.priorityMerge = {
        pr: prKey,
        roundId: rid,
        driftCount: drift,
        recordedAt: sameRound && state.priorityMerge.recordedAt ? state.priorityMerge.recordedAt : nowIso,
      }
    }

    if (state.mergeLock) {
      if (state.mergeLock.pr === prKey && state.mergeLock.roundId === rid) {
        return {
          ok: true,
          idempotent: true,
          mergeLock: state.mergeLock,
          priorityMerge: state.priorityMerge,
        }
      }
      return {
        ok: false,
        holderPr: state.mergeLock.pr,
        reason: `dev-merge lock currently held by PR #${state.mergeLock.pr} (round ${state.mergeLock.roundId}, expiresAt ${state.mergeLock.expiresAt})`,
      }
    }

    state.mergeLock = {
      pr: prKey,
      roundId: rid,
      acquiredAt: nowIso,
      expiresAt: new Date(now + MERGE_LOCK_TTL_MS).toISOString(),
    }
    return {
      ok: true,
      mergeLock: state.mergeLock,
      priorityMerge: state.priorityMerge,
    }
  })
}

export function releaseMergeLock(dir, { pr, roundId = null, ok = true }) {
  const prKey = normalizePositiveInt(pr, 'PR number')
  let rid = null
  if (roundId !== null && roundId !== undefined) {
    need(typeof roundId === 'string' && roundId.trim(), 'roundId must be a non-empty string')
    rid = roundId.trim()
  }
  return withLock(dir, (state) => {
    let released = false
    if (state.mergeLock) {
      if (state.mergeLock.pr !== prKey) {
        return {
          ok: false,
          holderPr: state.mergeLock.pr,
          reason: `Cannot release dev-merge lock held by PR #${state.mergeLock.pr} (round ${state.mergeLock.roundId})`,
        }
      }
      if (rid !== null && state.mergeLock.roundId !== rid) {
        return {
          ok: false,
          holderPr: state.mergeLock.pr,
          reason: `Cannot release dev-merge lock held by PR #${state.mergeLock.pr} round ${state.mergeLock.roundId} from round ${rid}`,
        }
      }
      state.mergeLock = null
      released = true
    }

    let clearedPriority = false
    if (ok && state.priorityMerge?.pr === prKey) {
      state.priorityMerge = null
      clearedPriority = true
    }

    return {
      ok: true,
      released,
      clearedPriority,
      mergeLock: state.mergeLock,
      priorityMerge: state.priorityMerge,
    }
  })
}

export function recordRework(dir, { issue, roundId = null, reason = '' }) {
  const key = normalizePositiveInt(issue, 'issue number')
  let rid = null
  if (roundId !== null && roundId !== undefined) {
    need(typeof roundId === 'string' && roundId.trim(), 'roundId must be a non-empty string')
    rid = roundId.trim()
  }
  if (reason !== null && reason !== undefined && typeof reason !== 'string') {
    throw new Error('reason must be a string')
  }
  const reasonText = typeof reason === 'string' ? reason.trim() : ''
  const nowIso = new Date().toISOString()

  return withLock(dir, (state) => {
    const prev = state.reworks[key] || { count: 0, history: [], circuitBroken: false, updatedAt: null }
    const count = (Number(prev.count) || 0) + 1
    const history = Array.isArray(prev.history) ? [...prev.history] : []
    history.push({ roundId: rid, reason: reasonText, at: nowIso })
    const circuitBroken = count >= REWORK_CIRCUIT_BREAK_COUNT
    state.reworks[key] = { count, history, circuitBroken, updatedAt: nowIso }

    if (circuitBroken && state.claims[key] && state.claims[key].status === 'ACTIVE') {
      state.claims[key].status = 'BLOCKED'
      state.claims[key].reason = reasonText || `Rework circuit broken after ${count} attempts`
      state.claims[key].updatedAt = nowIso
    }

    return {
      ok: true,
      issue: key,
      reworkCount: count,
      circuitBroken,
      recommendedLabel: circuitBroken ? 'needs-human' : null,
    }
  })
}

export function resetRework(dir, { issue }) {
  const key = normalizePositiveInt(issue, 'issue number')
  return withLock(dir, (state) => {
    const existed = Boolean(state.reworks[key])
    delete state.reworks[key]
    return {
      ok: true,
      issue: key,
      reset: existed,
      reworkCount: 0,
      circuitBroken: false,
    }
  })
}

function extractLabelNames(labels) {
  if (!Array.isArray(labels)) return []
  return labels
    .map(l => (typeof l === 'string' ? l : l && typeof l.name === 'string' ? l.name : ''))
    .map(s => s.trim().toLowerCase())
    .filter(Boolean)
}

function isFeatCommit(commit) {
  if (typeof commit === 'string') return FEAT_COMMIT_RE.test(commit.trimStart())
  if (!commit || typeof commit !== 'object') return false
  for (const field of [commit.subject, commit.title, commit.message]) {
    if (typeof field === 'string' && FEAT_COMMIT_RE.test(field.trimStart())) return true
  }
  if (typeof commit.type === 'string' && /^feat$/i.test(commit.type.trim())) return true
  return false
}

export function isPublishablePath(filePath) {
  if (typeof filePath !== 'string') return false
  const normalized = filePath.trim().replace(/\\/g, '/').replace(/^\.\//, '')
  return Boolean(normalized) && PUBLISHABLE_PATH_RE.test(normalized)
}

export function isNonPublishableCommit(commit) {
  if (typeof commit === 'string') return NON_PUBLISHABLE_COMMIT_RE.test(commit.trimStart())
  if (!commit || typeof commit !== 'object') return false
  for (const field of [commit.subject, commit.title, commit.message]) {
    if (typeof field === 'string' && field.trim()) {
      return NON_PUBLISHABLE_COMMIT_RE.test(field.trimStart())
    }
  }
  return false
}

export function planNextRelease({ currentVersion, commits = [], changedFiles = null, patchesSinceMinor = 0, minPatchCommits = DEFAULT_MIN_PATCH_COMMITS, labels = [] } = {}) {
  const match = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.exec(typeof currentVersion === 'string' ? currentVersion.trim() : '')
  need(match, `Invalid SemVer currentVersion: ${currentVersion}`)
  const major = Number(match[1])
  const minor = Number(match[2])
  const patch = Number(match[3])
  const normalizedCurrent = match[0]

  need(Array.isArray(commits), 'commits must be an array')
  need(Array.isArray(labels), 'labels must be an array')
  need(changedFiles === null || changedFiles === undefined || (Array.isArray(changedFiles) && changedFiles.every(f => typeof f === 'string')), 'changedFiles must be an array of paths')
  if (typeof patchesSinceMinor === 'boolean') throw new Error('patchesSinceMinor must be a non-negative integer')
  const patchCount = Number(patchesSinceMinor ?? 0)
  need(Number.isSafeInteger(patchCount) && patchCount >= 0, 'patchesSinceMinor must be a non-negative integer')
  if (typeof minPatchCommits === 'boolean') throw new Error('minPatchCommits must be a positive integer')
  const minPatch = Number(minPatchCommits ?? DEFAULT_MIN_PATCH_COMMITS)
  need(Number.isSafeInteger(minPatch) && minPatch >= 1, 'minPatchCommits must be a positive integer')

  if (commits.length === 0) {
    return {
      tier: 'none',
      nextVersion: normalizedCurrent,
      canaryHours: 0,
      marketPr: false,
      reasons: ['no unreleased commits'],
    }
  }

  const normalizedLabels = new Set([
    ...extractLabelNames(labels),
    ...commits.flatMap(c => (c && typeof c === 'object' ? extractLabelNames(c.labels) : [])),
  ])
  const forceMinor = normalizedLabels.has('release:minor')
  const forcePatch = normalizedLabels.has('release:patch')

  const hasChangedFiles = Array.isArray(changedFiles)
  const publishableFiles = hasChangedFiles ? changedFiles.filter(isPublishablePath) : null
  if (hasChangedFiles && publishableFiles.length === 0 && !forceMinor && !forcePatch) {
    return {
      tier: 'none',
      nextVersion: normalizedCurrent,
      canaryHours: 0,
      marketPr: false,
      reasons: ['no publishable package changes'],
    }
  }

  let publishableCommits = commits.filter(c => {
    if (c && typeof c === 'object' && Array.isArray(c.files)) {
      return c.files.some(isPublishablePath)
    }
    return !isNonPublishableCommit(c)
  })
  // If changedFiles proves publishable payload changed even though commit subjects used internal prefixes, preserve count >= 1.
  if (publishableCommits.length === 0 && hasChangedFiles && publishableFiles.length > 0) {
    publishableCommits = commits
  }

  if (publishableCommits.length === 0 && !forceMinor && !forcePatch) {
    return {
      tier: 'none',
      nextVersion: normalizedCurrent,
      canaryHours: 0,
      marketPr: false,
      reasons: ['no publishable package changes'],
    }
  }

  const reasons = []
  if (publishableCommits.some(isFeatCommit)) reasons.push('feat commit present')
  if (patchCount >= 5) reasons.push(`patchesSinceMinor (${patchCount}) >= 5`)
  if (forceMinor) reasons.push('release:minor label present')

  if (reasons.length > 0) {
    return {
      tier: 'minor',
      nextVersion: `${major}.${minor + 1}.0`,
      canaryHours: 24,
      marketPr: true,
      reasons,
    }
  }

  if (!forcePatch && publishableCommits.length < minPatch) {
    return {
      tier: 'none',
      nextVersion: normalizedCurrent,
      canaryHours: 0,
      marketPr: false,
      pendingPublishableCommits: publishableCommits.length,
      minPatchCommits: minPatch,
      reasons: [`waiting for patch batch (${publishableCommits.length}/${minPatch} publishable commits; add release:patch label to ship immediately)`],
    }
  }

  return {
    tier: 'patch',
    nextVersion: `${major}.${minor}.${patch + 1}`,
    canaryHours: 2,
    marketPr: true,
    reasons: [
      `${publishableCommits.length} publishable non-feat commit(s); patchesSinceMinor=${patchCount}${forcePatch ? '; release:patch label present' : ''}`,
    ],
  }
}

// Monotonic candidate event-digest prefix guard (anti-fork / anti-truncation seam for canonical release-candidate.mjs).
export function recordCandidateGate(state, { envelope, phase, validated }) {
  need(envelope?.candidate?.payload?.id && validated?.id === envelope.candidate.payload.id, 'Candidate identity mismatch')
  need(PHASE_RANK[phase], `Invalid candidate phase: ${phase}`)
  const id = validated.id
  const digests = (envelope.events || []).map(e => digest(e))
  const existing = state.candidates[id]
  if (existing) {
    need(existing.canaryVersion === envelope.candidate.payload.canaryVersion && existing.prodSha === validated.prodSha && existing.testedTree === validated.testedTree, 'Candidate identity drift rejected')
    need(PHASE_RANK[phase] >= PHASE_RANK[existing.phase], 'Cannot move candidate phase backward')
    need(digests.length >= existing.eventDigests.length, 'Candidate event history truncation rejected')
    for (let i = 0; i < existing.eventDigests.length; i++) {
      need(digests[i] === existing.eventDigests[i], 'Candidate event history fork rejected')
    }
  }
  const record = {
    id,
    canaryVersion: envelope.candidate.payload.canaryVersion,
    formalVersion: envelope.candidate.payload.formalVersion,
    prodSha: validated.prodSha,
    testedTree: validated.testedTree,
    phase,
    status: phase === 'close' && validated.closeReady ? 'DELIVERED' : 'ACTIVE',
    eventDigests: digests,
    updatedAt: new Date().toISOString(),
  }
  state.candidates[id] = record
  state.candidate = record
  return state
}

function countLiveOrcaWorkers() {
  const res = spawnSync(ORCA, ['orchestration', 'worker-list', '--json'], { encoding: 'utf8', timeout: 10000, shell: false, windowsHide: true })
  need(res.status === 0, 'Orca worker activity unknown; guard deferred')
  const parsed = JSON.parse(res.stdout)
  need(parsed.ok === true && Array.isArray(parsed.result?.workers), 'Orca worker snapshot incomplete; guard deferred')
  return parsed.result.workers.filter(w => w.liveness !== 'exited' && w.liveness !== 'dead').length
}

function liveNativeSessions() {
  const res = spawnSync(ORCA, ['worktree', 'ps', '--limit', '2000', '--json'], { env: childEnvironment({}), encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, timeout: 10000, shell: false, windowsHide: true })
  need(res.status === 0, 'Orca session activity unknown; guard deferred')
  const parsed = JSON.parse(res.stdout)
  need(parsed.ok === true && Array.isArray(parsed.result?.worktrees) && parsed.result.truncated === false
    && Array.isArray(parsed.result.hostScope?.omittedHostIds) && !parsed.result.hostScope.omittedHostIds.length, 'Orca session snapshot incomplete; guard deferred')
  const ids = new Set(), bots = new Set(Object.values(ROLE_BOTS).map(b => b.name))
  for (const row of parsed.result.worktrees) {
    need(row && typeof row === 'object', 'Orca workspace identity unknown; guard deferred')
    if (row.repoId !== REPO_ID && !(row.botHome && bots.has(row.bot))) continue
    need(Array.isArray(row.agents), 'Orca session identities unknown; guard deferred')
    need(!row.unverifiableTerminalCount, 'Orca terminal activity unknown; guard deferred')
    need(!row.liveTerminalCount || row.agents.length, 'Orca terminal identity unknown; guard deferred')
    if (row.botHome) need(row.agents.length || ['inactive', 'done'].includes(row.status), 'Orca Bot activity unknown; guard deferred')
    for (const agent of row.agents) {
      need(agent && typeof agent === 'object', 'Orca session identity unknown; guard deferred')
      if (agent.state === 'done') continue
      need(typeof agent.orcaSessionId === 'string' && agent.orcaSessionId.trim(), 'Orca session identity unknown; guard deferred')
      ids.add(agent.orcaSessionId)
    }
  }
  return [...ids]
}

function parseFlags(args) {
  const out = {}
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (!a.startsWith('--')) continue
    const key = a.slice(2)
    if (args[i + 1] && !args[i + 1].startsWith('--')) { out[key] = args[++i] }
    else out[key] = true
  }
  return out
}

const HELP = `Orca Loop v4.1 lightweight coordinator (GitHub is truth; local dir holds minimal locks/checkpoints)
node scripts/loop/v4.mjs <command> [--dir DIR] [options]
Commands:
  status                               Show active claims, concurrency usage (<=6), locks, reworks & candidate
  guard --role ROLE --round R --session ID [--release]
                                       Enforce <=6 concurrent sessions (60m TTL + confirmed idle required for reclamation)
  claim --issue N --round R [--branch B] [--worktree W] [--session ID]
  unclaim --issue N [--status DONE|RELEASED|BLOCKED] [--reason TEXT]
  merge-lock --pr N --round R [--drift-count K] [--release] [--failed]
                                       Acquire/release serial dev-merge lock with priorityMerge protection (30m TTL)
  rework --issue N [--round R] [--reason TEXT] [--reset]
                                       Track per-issue rework attempts & circuit-break at >=3 (needs-human)
  release-plan --current X.Y.Z [--commits-json FILE] [--files-json FILE] [--patches-since-minor N] [--min-patch-commits N] [--labels-json FILE]
                                       Plan none/patch (2h canary + market PR, batched >=2 publishable commits)/minor (24h canary + market PR) release tier
  checkpoint --key K --role ROLE --stage S --summary TEXT --next TEXT [--issue N] [--branch B] [--sha SHA] [--worktree W] [--turns N] [--reason R]
  dedupe --fingerprint FP --title T [--issue N] [--round R]
  env-check                            Verify 14-var magpie Library presence (names/booleans only)
  release-verify --state FILE --phase canary|probe|stable|close`

export function usage() { return HELP }

export async function main(argv) {
  const [cmd, ...rest] = argv
  if (!cmd || cmd === '--help' || cmd === '-h') return { help: HELP, defaults: EXECUTION_DEFAULTS }
  const flags = parseFlags(rest)
  const dir = path.resolve(flags.dir || DEFAULT_DIR)

  if (cmd === 'status') {
    const state = readState(dir)
    const now = Date.now()
    const allSessions = Object.values(state.activeSessions)
    const activeSessions = Object.entries(state.activeSessions).filter(([id, s]) => id !== s?.sessionId || !ROLES.includes(s.role)
      || typeof s.roundId !== 'string' || !s.roundId.trim()
      || isSessionActive(s, now, SESSION_TTL_MS, flags.offline || !isSessionExpired(s, now, SESSION_TTL_MS) ? 'unknown' : sessionActivity(s))).map(([, s]) => s)
    const activeClaims = Object.values(state.claims).filter(c => c.status === 'ACTIVE')
    const reworkEntries = Object.entries(state.reworks || {})
    return {
      dir,
      schemaVersion: state.schemaVersion,
      updatedAt: state.updatedAt,
      defaults: EXECUTION_DEFAULTS,
      activeSessions,
      expiredSessionsCount: allSessions.filter(s => isSessionExpired(s, now, SESSION_TTL_MS)).length,
      reclaimableSessionsCount: allSessions.length - activeSessions.length,
      liveOrcaWorkers: flags.offline ? 0 : countLiveOrcaWorkers(),
      activeClaims,
      checkpoints: state.checkpoints,
      openDedupeCount: Object.keys(state.openDedupe).length,
      mergeLock: isMergeLockActive(state.mergeLock, now) ? state.mergeLock : null,
      priorityMerge: state.priorityMerge ?? null,
      reworks: {
        totalTracked: reworkEntries.length,
        circuitBrokenIssues: reworkEntries.filter(([, r]) => r?.circuitBroken).map(([issue]) => issue),
        byIssue: Object.fromEntries(reworkEntries.map(([issue, r]) => [issue, {
          count: r.count,
          circuitBroken: Boolean(r.circuitBroken),
          updatedAt: r.updatedAt || null,
        }])),
      },
      candidate: state.candidate,
    }
  }
  if (cmd === 'guard') {
    if (flags.release) return releaseSession(dir, { sessionId: flags.session, offline: Boolean(flags.offline) })
    const live = flags.offline ? 0 : countLiveOrcaWorkers()
    const native = flags.offline ? [] : liveNativeSessions()
    return acquireSession(dir, { sessionId: flags.session, role: flags.role, roundId: flags.round, worktree: flags.worktree ?? null, nativeSessionId: flags['native-session'] ?? null, externalActive: live, externalSessions: native, offline: Boolean(flags.offline) })
  }
  if (cmd === 'claim') return claimIssue(dir, { issue: flags.issue, roundId: flags.round, branch: flags.branch || null, worktree: flags.worktree || null, ownerSession: flags.session || null })
  if (cmd === 'unclaim') return releaseClaim(dir, { issue: flags.issue, status: flags.status || 'DONE', reason: flags.reason || '' })
  if (cmd === 'merge-lock') {
    const res = flags.release
      ? releaseMergeLock(dir, { pr: flags.pr, roundId: flags.round ?? null, ok: !flags.failed })
      : acquireMergeLock(dir, { pr: flags.pr, roundId: flags.round, driftCount: flags['drift-count'] ?? 0 })
    if (!res.ok) throw new Error(res.reason)
    return res
  }
  if (cmd === 'rework') {
    if (flags.reset) return resetRework(dir, { issue: flags.issue })
    return recordRework(dir, { issue: flags.issue, roundId: flags.round ?? null, reason: typeof flags.reason === 'string' ? flags.reason : '' })
  }
  if (cmd === 'release-plan') {
    need(typeof flags.current === 'string' && flags.current.trim(), 'release-plan requires --current X.Y.Z')
    let commits = []
    if (flags['commits-json'] !== undefined) {
      need(typeof flags['commits-json'] === 'string' && flags['commits-json'].trim(), '--commits-json requires a file path')
      const rawCommits = JSON.parse(fs.readFileSync(path.resolve(flags['commits-json']), 'utf8'))
      need(Array.isArray(rawCommits), '--commits-json must contain a JSON array')
      commits = rawCommits
    }
    let labels = []
    if (flags['labels-json'] !== undefined) {
      need(typeof flags['labels-json'] === 'string' && flags['labels-json'].trim(), '--labels-json requires a file path')
      const rawLabels = JSON.parse(fs.readFileSync(path.resolve(flags['labels-json']), 'utf8'))
      need(Array.isArray(rawLabels), '--labels-json must contain a JSON array')
      labels = rawLabels
    }
    let changedFiles = null
    if (flags['files-json'] !== undefined) {
      need(typeof flags['files-json'] === 'string' && flags['files-json'].trim(), '--files-json requires a file path')
      const rawFiles = JSON.parse(fs.readFileSync(path.resolve(flags['files-json']), 'utf8'))
      need(Array.isArray(rawFiles), '--files-json must contain a JSON array')
      changedFiles = rawFiles
    }
    need(flags['patches-since-minor'] === undefined || typeof flags['patches-since-minor'] !== 'boolean', '--patches-since-minor requires a number')
    need(flags['min-patch-commits'] === undefined || typeof flags['min-patch-commits'] !== 'boolean', '--min-patch-commits requires a number')
    return planNextRelease({
      currentVersion: flags.current,
      commits,
      changedFiles,
      patchesSinceMinor: flags['patches-since-minor'] ?? 0,
      minPatchCommits: flags['min-patch-commits'] ?? DEFAULT_MIN_PATCH_COMMITS,
      labels,
    })
  }
  if (cmd === 'checkpoint') return saveCheckpoint(dir, { key: flags.key, issue: flags.issue, role: flags.role, stage: flags.stage, branch: flags.branch || null, sha: flags.sha || null, worktree: flags.worktree || null, turnsUsed: flags.turns ?? null, reason: flags.reason || 'handoff', summary: flags.summary, nextStep: flags.next })
  if (cmd === 'dedupe') return recordOpenFinding(dir, { fingerprint: flags.fingerprint, title: flags.title, issue: flags.issue, roundId: flags.round })
  if (cmd === 'env-check') return { repo: REPO, names: diagnostics(loadLibrary()), releaseTrustedKeysPresent: Boolean(process.env.RELEASE_TRUSTED_KEYS) }
  if (cmd === 'release-verify') {
    need(flags.state && flags.phase, 'release-verify requires --state FILE --phase PHASE')
    const values = loadLibrary()
    const res = spawnSync(process.execPath, [path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../release-candidate-cli.mjs'), 'verify-state', '--state', flags.state, '--phase', flags.phase], {
      env: childEnvironment(values, ['GH_TOKEN', 'RELEASE_TRUSTED_KEYS']),
      encoding: 'utf8',
      timeout: 180000,
      shell: false,
      windowsHide: true,
    })
    need(!res.error && res.status === 0, `Canonical release verify-state failed (exit ${res.status ?? 'unknown'})`)
    return JSON.parse(res.stdout)
  }
  throw new Error(`Unknown Loop v4 command: ${cmd}`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { console.log(JSON.stringify(await main(process.argv.slice(2)), null, 2)) }
  catch (err) { console.error(JSON.stringify({ error: err.message })); process.exitCode = 1 }
}
