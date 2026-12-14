// Canonical release protocol. Callers own persistence/CAS; this module never writes shared state.
import { createHash, sign, verify } from 'node:crypto'
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { spawnSync } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'

export const REPO = 'qianxi-00/dsh-paper-workbench'
export const PROTOCOL = 'orca-release/v1'
export const WORKFLOW = '.github/workflows/release.yml'
export const REQUIRED_CHECKS = Object.freeze(['ubuntu-latest', 'windows-latest', 'macos-latest'].flatMap(os => ['20', '22'].map(v => `${os} / Node ${v}`)))
export const MAX_PROBE_GAP = 135 * 60000 // two-hour Close plus at most 15 minutes runner/queue jitter
export const PATCH_CANARY_WINDOW = 2 * 3600000
export const PATCH_MAX_PROBE_GAP = 75 * 60000 // hourly Close probes plus at most 15 minutes runner/queue jitter
export const MINOR_CANARY_WINDOW = 86400000
export const FRESH_SMOKE = 5 * 60000
export const TRUSTED_MAIN_CONTROLLER_PATHS = Object.freeze([
  '.github/workflows/release.yml',
  'scripts/release-candidate.mjs',
  'scripts/release-candidate-cli.mjs',
  'scripts/test-release-safety.mjs',
])
// Existing lower-case suffixes stay valid. Historical basic ISO timestamps may
// use one capital T, only between the date and UTC clock at the suffix's end.
export const MAIN_SYNC_BRANCH_RE = /^agent\/release-main-sync-(?:[a-z0-9._-]+|[a-z0-9._-]*\d{8}T\d{4}(?:\d{2})?z)$/
export const isMainSyncBranch = ref => typeof ref === 'string' && MAIN_SYNC_BRANCH_RE.test(ref)
const sha = /^[a-f0-9]{40}$/
const sri = /^sha512-[A-Za-z0-9+/]{86}==$/
const fail = message => { throw new Error(message) }
const need = (value, message) => { if (!value) fail(message) }
export function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']'
  if (value && typeof value === 'object') return '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}'
  need(value !== undefined && (typeof value !== 'number' || Number.isFinite(value)), 'invalid JSON value')
  return JSON.stringify(value)
}
export const digest = value => createHash('sha256').update(typeof value === 'string' || Buffer.isBuffer(value) ? value : canonical(value)).digest('hex')
export const envelopeDigest = envelope => digest(envelope)

// A valid signed prefix says nothing about unseen trailing events. Compare the
// separate native Release metadata with the entire paginated asset inventory.
export function validateEvidenceAssetInventory(release, assets) {
  need(Array.isArray(release?.assets) && Array.isArray(assets), 'complete evidence asset inventory metadata required')
  const index = rows => {
    const result = new Map()
    for (const asset of rows) {
      need(Number.isSafeInteger(asset?.id) && asset.id > 0 && typeof asset.name === 'string' && asset.name.length > 0 && Number.isSafeInteger(asset.size) && asset.size >= 0 && !result.has(asset.id), 'invalid/duplicate evidence asset inventory identity')
      result.set(asset.id, asset)
    }
    return result
  }
  const metadata = index(release.assets), paginated = index(assets)
  need(metadata.size === paginated.size && [...metadata].every(([id, asset]) => {
    const listed = paginated.get(id)
    return listed?.name === asset.name && listed.size === asset.size
  }), 'incomplete or inconsistent evidence asset inventory metadata')
  const events = assets.filter(asset => asset.name.startsWith('e-')).sort((a, b) => a.name.localeCompare(b.name))
  for (const [index, asset] of events.entries()) {
    need(/^e-\d{6}-[a-f0-9]{64}\.json$/.test(asset.name) && asset.name.startsWith(`e-${String(index + 1).padStart(6, '0')}-`) && asset.size <= 1024 * 1024, 'unknown or non-contiguous evidence asset inventory')
  }
  return events
}
export const packageIntegrity = data => 'sha512-' + createHash('sha512').update(data).digest('base64')

// Runtime persists operationId and this entire request before dispatch. The
// native run-name binds every input; it is reconciliation data, never authority.
export function dispatchIdentity(input) {
  const allowed = new Set(['schemaVersion', 'protocol', 'operationId', 'phase', 'ref', 'candidate', 'qaRun', 'canaryNumber', 'operationKey', 'marker', 'recovery'])
  need(input && Object.keys(input).every(k => allowed.has(k)), 'unknown dispatch operation field')
  need(['operationId', 'phase', 'ref'].every(key => typeof input[key] === 'string') && ['candidate', 'qaRun', 'canaryNumber'].every(key => input[key] === undefined || typeof input[key] === 'string'), 'dispatch tuple fields must be strings')
  const tuple = { operationId: input.operationId, phase: input.phase, ref: input.ref, candidate: input.candidate || '', qaRun: input.qaRun || '', canaryNumber: input.canaryNumber || '' }
  need(/^[a-f0-9]{64}$/.test(tuple.operationId || '') && sha.test(tuple.ref), 'invalid dispatch operation/ref identity')
  need(['qa', 'canary', 'probe', 'stable', 'verify-close', 'rollback'].includes(tuple.phase), 'invalid dispatch phase')
  if (tuple.phase === 'qa') need(!tuple.candidate && !tuple.qaRun && !tuple.canaryNumber, 'QA dispatch inputs conflict')
  else if (tuple.phase === 'canary') need(!tuple.candidate && /^[1-9]\d*$/.test(tuple.qaRun) && /^(0|[1-9]\d*)$/.test(tuple.canaryNumber), 'canary dispatch inputs conflict')
  else need(/^\d+\.\d+\.\d+-canary\.(0|[1-9]\d*)$/.test(tuple.candidate) && !tuple.qaRun && !tuple.canaryNumber, 'candidate dispatch inputs conflict')
  if (input.recovery !== undefined && input.recovery !== '') {
    const recovery = typeof input.recovery === 'string' ? JSON.parse(input.recovery) : input.recovery
    need(tuple.phase === 'verify-close' && recovery?.schemaVersion === 1 && sha.test(recovery.controllerSha || '') && /^[a-f0-9]{64}$/.test(recovery.failed?.requestDigest || '') && Number.isSafeInteger(recovery.failed?.runId) && Number.isSafeInteger(recovery.failed?.runAttempt) && recovery.failed.runId > 0 && recovery.failed.runAttempt > 0 && sha.test(recovery.failed?.workflowSha || '') && Number.isFinite(Date.parse(recovery.failed?.notBefore)), 'invalid explicit close recovery')
    need(recovery.failed.request?.recovery === undefined && recovery.failed.request?.phase === 'verify-close', 'recovery must bind an original close request')
    const old = dispatchIdentity(recovery.failed.request)
    need(canonical(old) === canonical(recovery.failed.request) && old.operationId !== tuple.operationId && old.ref === tuple.ref && old.candidate === tuple.candidate && recovery.failed.workflowSha !== recovery.controllerSha, 'recovery old/new identity conflict')
    need(recovery.frozen?.prodSha === tuple.ref && recovery.frozen?.canaryVersion === tuple.candidate && /^[a-f0-9]{64}$/.test(recovery.frozen?.candidateId || '') && sha.test(recovery.frozen?.testedTree || '') && Array.isArray(recovery.frozen?.eventDigests) && recovery.frozen.eventDigests.length > 0, 'recovery frozen candidate mismatch')
    tuple.recovery = recovery
  }
  const operationKey = digest({ protocol: PROTOCOL, ...tuple }), marker = `${PROTOCOL}:${operationKey}`
  need((input.schemaVersion === undefined || input.schemaVersion === 1) && (input.protocol === undefined || input.protocol === PROTOCOL) && (input.operationKey === undefined || input.operationKey === operationKey) && (input.marker === undefined || input.marker === marker), 'dispatch operation marker/input mismatch')
  return { schemaVersion: 1, protocol: PROTOCOL, ...tuple, operationKey, marker }
}

// Shipped package code/tests must never inherit signer, registry writer or host
// credentials. Provenance OIDC is supplied only to the controlled npm publisher.
export function publicCommandEnv(env = process.env) {
  const allowed = /^(?:path|pathext|systemroot|windir|comspec|temp|tmp|tmpdir|home|userprofile|appdata|localappdata|programfiles|programfiles\(x86\)|programdata|http_proxy|https_proxy|all_proxy|no_proxy|pythonutf8|pythonioencoding|lang|lc_all)$/i
  return Object.fromEntries(Object.entries(env).filter(([name]) => allowed.test(name)))
}

// Issue #55: only the part before '+' can contain a SemVer prerelease identifier.
export function parseVersion(value) {
  const match = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/.exec(value || '')
  need(match && (!match[4] || match[4].split('.').every(s => !/^\d+$/.test(s) || s === '0' || !s.startsWith('0'))), 'invalid SemVer version')
  return {
    version: value,
    core: match.slice(1, 4).join('.'),
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] || null,
    build: match[5] || null,
  }
}

export function canaryPolicyFor(formalVersion, lastStableVersion) {
  const formal = parseVersion(formalVersion)
  const lastStable = parseVersion(lastStableVersion)
  need(!formal.prerelease && !formal.build && !lastStable.prerelease && !lastStable.build, 'valid formal release versions required')
  if (formal.major > lastStable.major) return { tier: 'major', canaryWindowMs: MINOR_CANARY_WINDOW, maxProbeGapMs: MAX_PROBE_GAP }
  if (formal.major === lastStable.major && formal.minor > lastStable.minor) return { tier: 'minor', canaryWindowMs: MINOR_CANARY_WINDOW, maxProbeGapMs: MAX_PROBE_GAP }
  if (formal.major === lastStable.major && formal.minor === lastStable.minor && formal.patch > lastStable.patch) return { tier: 'patch', canaryWindowMs: PATCH_CANARY_WINDOW, maxProbeGapMs: PATCH_MAX_PROBE_GAP }
  fail('formal version must exceed lastStable version')
}

export function signEnvelope(kind, payload, { keyId, issuer, privateKey }) {
  need(privateKey && keyId, 'missing signing credential')
  const body = { schemaVersion: 1, protocol: PROTOCOL, kind, keyId, issuer, payload }
  return { ...body, signature: sign(null, Buffer.from(canonical(body)), privateKey).toString('base64') }
}
export function verifyEnvelope(envelope, trustedKeys, kind) {
  need(envelope?.schemaVersion === 1 && envelope.protocol === PROTOCOL && envelope.kind === kind, 'unknown release protocol/kind')
  const key = trustedKeys?.[envelope.keyId]
  need(key?.publicKey && key.role === (kind === 'qa' ? 'qa' : 'release'), 'unknown trusted key / 缺少可信签发者')
  const { signature, ...body } = envelope
  let valid = false
  try { valid = typeof signature === 'string' && verify(null, Buffer.from(canonical(body)), key.publicKey, Buffer.from(signature, 'base64')) } catch {}
  need(valid, 'invalid evidence signature / 签名无效')
  const origin = envelope.issuer
  need(origin?.repo === REPO && origin.workflow === WORKFLOW && sha.test(origin.sha) && Number.isSafeInteger(origin.runId) && origin.runId > 0 && Number.isSafeInteger(origin.runAttempt) && origin.runAttempt > 0, 'unknown evidence origin / 来源无效')
  return envelope.payload
}

export function validateChecks(checks, prodSha, testedTree) {
  need(checks?.repo === REPO && checks.sha === prodSha && checks.tree === testedTree && Number.isSafeInteger(checks.runId) && checks.runId > 0 && checks.workflowPath === '.github/workflows/ci.yml' && checks.status === 'completed' && checks.conclusion === 'success', 'CI origin/SHA/tree/status mismatch')
  for (const name of REQUIRED_CHECKS) {
    const jobs = checks.jobs?.filter(j => j.name === name)
    need(jobs?.length === 1 && jobs[0].status === 'completed' && jobs[0].conclusion === 'success' && jobs[0].headSha === prodSha, `CI required success missing: ${name}`)
  }
  return checks
}

function indexTreeEntries(entries, label) {
  need(Array.isArray(entries), `${label} tree entries missing`)
  const map = new Map(), seen = new Set()
  for (const entry of entries) {
    need(entry && typeof entry.path === 'string' && entry.path && !/[\\\0]/.test(entry.path) && entry.path.split('/').every(p => p && p !== '.' && p !== '..') && sha.test(entry.sha || '') && (entry.type === 'tree' ? entry.mode === '040000' : entry.type === 'commit' ? entry.mode === '160000' : entry.type === 'blob' && ['100644', '100755', '120000'].includes(entry.mode)), `invalid ${label} tree entry`)
    need(!seen.has(entry.path), `duplicate ${label} tree entry: ${entry.path}`)
    seen.add(entry.path)
    if (entry.type === 'tree') continue
    map.set(entry.path, `${entry.type}:${entry.mode}:${entry.sha}`)
  }
  return map
}

// Reconciled prod -> main merges may keep trusted-main controller fixes only if
// every differing path is a controller file matching the PR's base tree.
export function validateMainTreeDiff({ mainEntries, prodEntries, baseEntries } = {}) {
  const mainMap = indexTreeEntries(mainEntries, 'main')
  const prodMap = indexTreeEntries(prodEntries, 'prod')
  const baseMap = indexTreeEntries(baseEntries, 'main base')
  const preserved = []
  for (const filePath of new Set([...mainMap.keys(), ...prodMap.keys()])) {
    const mainVal = mainMap.get(filePath), prodVal = prodMap.get(filePath)
    if (mainVal === prodVal) continue
    need(TRUSTED_MAIN_CONTROLLER_PATHS.includes(filePath), `prod/main non-controller path drift: ${filePath}`)
    const baseVal = baseMap.get(filePath)
    need(baseVal !== undefined && mainVal === baseVal, `prod/main controller path must match prior trusted main: ${filePath}`)
    preserved.push(filePath)
  }
  return preserved.sort()
}

// A controller repair is allowed only on already present ordinary blobs. Check
// each historical commit edge, so a business edit followed by a revert fails.
export function validateControllerTreeDiff(beforeEntries, afterEntries) {
  const before = indexTreeEntries(beforeEntries, 'controller base')
  const after = indexTreeEntries(afterEntries, 'controller result')
  const changed = []
  for (const file of new Set([...before.keys(), ...after.keys()])) {
    if (before.get(file) === after.get(file)) continue
    need(TRUSTED_MAIN_CONTROLLER_PATHS.includes(file), `controller non-controller path drift: ${file}`)
    need(before.get(file)?.startsWith('blob:100644:') && after.get(file)?.startsWith('blob:100644:'), `controller blob/mode/type mismatch: ${file}`)
    changed.push(file)
  }
  return changed.sort()
}

export function validatePromotion(pr, { base, head, mergeSha, headSha, mergeCommit, headCommit, testedTree, prodSha, prodCommit, mainTreeDiff }) {
  const allowedHead = base === 'dev'
    ? /^(?:agent|feat|fix)\//.test(head)
    : base === 'main'
      ? head === 'prod' || isMainSyncBranch(head)
      : head === ({ test: 'dev', prod: 'test' })[base]
  need(['dev', 'test', 'prod', 'main'].includes(base) && allowedHead, 'invalid PR promotion direction')
  need(pr?.merged === true && pr.base?.repo?.full_name === REPO && pr.head?.repo?.full_name === REPO && pr.base.ref === base && pr.head.ref === head && sha.test(pr.base.sha) && sha.test(headSha) && sha.test(mergeSha) && pr.head.sha === headSha && pr.merge_commit_sha === mergeSha, 'PR merge head/SHA mismatch')
  // Only immutable native Git objects prove the historical inputs. A dev/test
  // merge may retain target-branch content that was absent from its source.
  need(mergeCommit?.sha === mergeSha && headCommit?.sha === headSha && sha.test(mergeCommit.tree?.sha) && sha.test(headCommit.tree?.sha) && Array.isArray(mergeCommit.parents) && mergeCommit.parents.length === 2 && mergeCommit.parents[0]?.sha === pr.base.sha && mergeCommit.parents[1]?.sha === headSha, 'PR merge commit/parent/tree mismatch')
  // prod must carry the independently tested test candidate without a new
  // merge resolution; main must carry testedTree, or differ solely by
  // preserved trusted-main controller files inherited from pr.base.sha.
  if (base === 'prod') {
    need(sha.test(testedTree) && mergeCommit.tree.sha === testedTree && headCommit.tree.sha === testedTree, 'PR tested promotion tree mismatch')
  } else if (base === 'main') {
    need(sha.test(testedTree), 'PR tested promotion tree mismatch')
    if (head === 'prod') {
      need(headCommit.tree.sha === testedTree, 'PR tested promotion tree mismatch')
      if (mergeCommit.tree.sha !== testedTree) need(validateMainTreeDiff(mainTreeDiff).length > 0, 'PR tested promotion tree mismatch')
    } else {
      need(sha.test(prodSha) && prodCommit?.sha === prodSha && prodCommit.tree?.sha === testedTree, 'PR tested promotion tree mismatch')
      need(Array.isArray(headCommit.parents) && headCommit.parents.length === 2 && headCommit.parents[0]?.sha === pr.base.sha && headCommit.parents[1]?.sha === prodSha, 'PR merge commit/parent/tree mismatch')
      need(mergeCommit.tree.sha === headCommit.tree.sha, 'PR tested promotion tree mismatch')
      need(validateMainTreeDiff(mainTreeDiff).length > 0, 'PR tested promotion tree mismatch')
    }
  }
  return pr
}
export function validateTag(tag, expectedSha) {
  need(tag?.object?.type === 'commit' && tag.object.sha === expectedSha, 'tag/SHA mismatch (annotated or moved tag rejected)')
  return tag
}

function validateCandidate(candidate, context) {
  const p = verifyEnvelope(candidate, context.trustedKeys, 'candidate')
  const { id, ...identity } = p
  need(id === digest(identity), 'immutable candidate identity mismatch')
  need(p.repo === REPO && context.repo === REPO, 'candidate repository mismatch')
  need(sha.test(p.prodSha) && sha.test(p.testedTree) && p.prodSha === context.prodSha && p.testedTree === context.testedTree, 'candidate prod SHA / merge head / tested tree mismatch')
  const formal = parseVersion(p.formalVersion), canary = parseVersion(p.canaryVersion)
  need(formal.version === formal.core && canary.version.startsWith(formal.core + '-canary.') && /^canary\.(0|[1-9]\d*)$/.test(canary.prerelease) && !canary.build, 'formal/canary version mismatch')
  need(sri.test(p.packageIntegrity?.canary) && sri.test(p.packageIntegrity?.stable) && /^[a-f0-9]{64}$/.test(p.businessDigest), 'invalid package integrity/business digest')
  need(p.canaryStartedAt === null && p.eligibleAt === null && p.health === 'unknown', 'caller cannot set candidate clock/health')
  need(p.lastStable && !parseVersion(p.lastStable.version).prerelease && sri.test(p.lastStable.integrity) && sha.test(p.lastStable.sha), 'invalid lastStable rollback identity')
  need(p.lastStable.version !== p.formalVersion, 'new formal version required')
  const qa = verifyEnvelope(p.qaEvidence, context.trustedKeys, 'qa')
  need(qa.repo === REPO && qa.prodSha === p.prodSha && qa.testedTree === p.testedTree && qa.verdict === 'PASS' && Number.isSafeInteger(qa.observedAt) && qa.observedAt <= context.now, 'QA verdict/SHA/tree/time mismatch')
  need(qa.commands?.some(c => c.command === 'npm test' && c.exitCode === 0) && qa.commands.every(c => c.exitCode === 0), 'QA commands did not pass')
  validateChecks(qa.checks, p.prodSha, p.testedTree)
  validateChecks(context.checks, p.prodSha, p.testedTree)
  return p
}

export function createCandidate(identity, signing) {
  const payload = { ...identity, canaryStartedAt: null, eligibleAt: null, health: 'unknown' }
  const state = { schemaVersion: 1, protocol: PROTOCOL, candidate: signEnvelope('candidate', { ...payload, id: digest(payload) }, signing), events: [] }
  validateReleaseEnvelope(state, { ...signing, phase: 'canary', repo: identity.repo, prodSha: identity.prodSha, testedTree: identity.testedTree })
  return state
}

export function validateReleaseEnvelope(state, context = {}) {
  need(Number.isSafeInteger(context.now) && context.now > 0, 'trusted current time required')
  need(['canary', 'probe', 'stable', 'close'].includes(context.phase), 'explicit release phase required')
  need(state?.schemaVersion === 1 && state.protocol === PROTOCOL && Array.isArray(state.events), 'unknown candidate state')
  const p = validateCandidate(state.candidate, context)
  const policy = canaryPolicyFor(p.formalVersion, p.lastStable.version)
  const windowHours = policy.canaryWindowMs / 3600000
  let previous = envelopeDigest(state.candidate), lastTime = 0, canaryStartedAt = null, health = 'unknown', stableIntent = null, stable = null, closed = null, aborted = null, rollbackIntent = null, rolledBack = null
  for (const [index, envelope] of state.events.entries()) {
    need(['probe', 'stable-intent', 'stable-aborted', 'stable', 'close', 'rollback-intent', 'rollback'].includes(envelope.kind), 'unknown candidate evidence')
    const event = verifyEnvelope(envelope, context.trustedKeys, envelope.kind)
    need(event.candidateId === p.id && event.sequence === index + 1 && event.previousEventDigest === previous, 'candidate evidence sequence/fork mismatch')
    need(Number.isSafeInteger(event.observedAt) && event.observedAt >= lastTime && event.observedAt >= p.qaEvidence.payload.observedAt && event.observedAt <= context.now, 'evidence time / 时钟顺序无效')
    need(!aborted && !rolledBack, 'aborted/rolled-back stable intent requires a new candidate')
    if (envelope.kind === 'probe') {
      need(!stable && !stableIntent, 'probe after stable/intent is invalid')
      const good = event.status === 'healthy' && event.platform === 'win32' && event.registryIntegrity === p.packageIntegrity.canary && event.install === true && event.windowsSmoke === true
      if (health !== 'unhealthy' && health !== 'gap') {
        if (!good) health = event.status === 'unknown' ? 'unknown' : 'unhealthy'
        else if (lastTime && event.observedAt - lastTime > policy.maxProbeGapMs) health = 'gap'
        else if (health !== 'unknown' || canaryStartedAt === null) health = 'healthy'
      }
      if (good && canaryStartedAt === null && index === 0) canaryStartedAt = event.observedAt
    } else if (envelope.kind === 'stable-intent') {
      need(!stableIntent && !stable && health === 'healthy' && canaryStartedAt !== null && event.observedAt >= canaryStartedAt + policy.canaryWindowMs && event.observedAt - lastTime <= FRESH_SMOKE, `stable intent before healthy ${windowHours}h/fresh smoke`)
      need(event.operationId === digest({ candidateId: p.id, phase: 'stable' }) && event.packageIntegrity === p.packageIntegrity.stable && event.prodSha === p.prodSha && event.testedTree === p.testedTree && event.registryBefore?.formalAbsent === true && event.registryBefore.latest === p.lastStable.version, 'stable operation intent identity mismatch')
      validateChecks(event.checks, p.prodSha, p.testedTree)
      stableIntent = { ...event, envelopeDigest: envelopeDigest(envelope) }
    } else if (envelope.kind === 'stable-aborted') {
      need(stableIntent && !stable && event.formalAbsent === true && event.latest === p.lastStable.version && event.intentDigest === stableIntent.envelopeDigest, 'stable abort reconciliation missing')
      aborted = event; health = 'unhealthy'
    } else if (envelope.kind === 'stable') {
      // The durable authorization survives a lost npm response and a long outage.
      // Only reconciliation of its exact immutable effects may finish it later.
      need(stableIntent && !stable && !closed && event.intentDigest === stableIntent.envelopeDigest, 'stable effect without matching durable intent')
      need(event.registryIntegrity === p.packageIntegrity.stable && event.businessDigest === p.businessDigest && event.tagSha === p.prodSha && event.githubRelease === true && event.install === true && event.windowsSmoke === true, 'stable registry/tag/payload/smoke verification missing')
      stable = event
    } else if (envelope.kind === 'rollback-intent') {
      need(stableIntent && !rollbackIntent && event.operationId === digest({ candidateId: p.id, phase: 'rollback' }) && event.registryIntegrity === p.packageIntegrity.stable && event.targetVersion === p.lastStable.version && [p.formalVersion, p.lastStable.version].includes(event.latest), 'rollback intent without verified stable/previous identity')
      rollbackIntent = { ...event, envelopeDigest: envelopeDigest(envelope) }
    } else if (envelope.kind === 'rollback') {
      need(rollbackIntent && event.intentDigest === rollbackIntent.envelopeDigest && event.latest === p.lastStable.version && event.registryIntegrity === p.lastStable.integrity && event.tagSha === p.lastStable.sha, 'rollback effect identity mismatch')
      rolledBack = event; health = 'unhealthy'
    } else {
      need(!rollbackIntent, 'close forbidden during rollback')
      const mainTreeValid = event.mainTree === p.testedTree || (
        sha.test(event.mainTree || '')
        && event.testedTree === p.testedTree
        && Array.isArray(event.controllerHotfixPaths)
        && event.controllerHotfixPaths.length > 0
        && new Set(event.controllerHotfixPaths).size === event.controllerHotfixPaths.length
        && event.controllerHotfixPaths.every(fp => TRUSTED_MAIN_CONTROLLER_PATHS.includes(fp))
      )
      need(stable && !closed && event.registryIntegrity === p.packageIntegrity.stable && event.tagSha === p.prodSha && event.githubRelease === true && event.prodSha === p.prodSha && mainTreeValid && event.mainPrMerged === true, 'close forbidden until registry + release/tag + prod/main PR sync verified')
      closed = event
    }
    lastTime = event.observedAt
    previous = envelopeDigest(envelope)
  }
  if (health === 'healthy' && !stable && !stableIntent && context.now - lastTime > policy.maxProbeGapMs) health = 'gap'
  const projection = { ...p, canaryStartedAt, eligibleAt: canaryStartedAt === null ? null : canaryStartedAt + policy.canaryWindowMs, health, stableIntent, aborted, stable, rollbackIntent, rolledBack, closeReady: !!closed && !rollbackIntent, lastEvidenceAt: lastTime || null }
  if (context.phase === 'stable') need(!aborted && !rollbackIntent, 'stable intent aborted or rollback pending; new candidate required')
  if (context.phase === 'stable' && !stable && !stableIntent) {
    need(health === 'healthy' && canaryStartedAt !== null, `canary probe 健康门禁: ${health}`)
    need(context.now >= canaryStartedAt + policy.canaryWindowMs, `canary must complete ${windowHours} hours`)
    need(context.now - lastTime <= FRESH_SMOKE, 'final fresh smoke / 新鲜探针 required')
  }
  if (context.phase === 'close') need(closed && !rollbackIntent, 'close gate: stable registry + GitHub release/tag + prod/main sync evidence missing')
  return projection
}

export function appendEvidence(state, evidence, context) {
  if (state.events.some(e => envelopeDigest(e) === envelopeDigest(evidence))) {
    validateReleaseEnvelope(state, context)
    return state
  }
  const next = { ...state, events: [...state.events, evidence] }
  validateReleaseEnvelope(next, context)
  return next
}

// Read actual extracted tar payload without invoking tar/executing package scripts.
// Only package.json.version is normalized; every other byte and executable mode must match.
export function payloadManifest(tgz, { expectedVersion } = {}) {
  const tar = gunzipSync(tgz, { maxOutputLength: 128 * 1024 * 1024 }), files = {}
  let offset = 0, paxPath = null
  const text = b => b.toString('utf8').replace(/\0.*$/s, '')
  while (offset + 512 <= tar.length) {
    const h = tar.subarray(offset, offset + 512)
    if (h.every(v => v === 0)) break
    const size = parseInt(text(h.subarray(124, 136)).trim() || '0', 8)
    need(Number.isSafeInteger(size) && size >= 0 && offset + 512 + size <= tar.length, 'invalid tar size')
    const raw = tar.subarray(offset + 512, offset + 512 + size), type = String.fromCharCode(h[156])
    let name = [text(h.subarray(345, 500)), text(h.subarray(0, 100))].filter(Boolean).join('/')
    offset += 512 + Math.ceil(size / 512) * 512
    if (type === 'x') {
      for (const line of raw.toString('utf8').split('\n')) { const m = /^\d+ path=(.*)$/.exec(line); if (m) paxPath = m[1] }
      continue
    }
    if (paxPath) { name = paxPath; paxPath = null }
    need(name.startsWith('package/') && !name.split('/').includes('..') && !name.includes('\\'), 'unsafe tar path')
    if (type === '5') continue
    need(type === '0' || type === '\0', 'unsupported tar entry')
    need(!files[name], 'duplicate tar payload entry')
    let bytes = raw
    if (name === 'package/package.json') {
      const pkg = JSON.parse(raw.toString('utf8'))
      need(pkg.name === 'dsh-paper-workbench', 'wrong package name')
      parseVersion(pkg.version)
      need(!expectedVersion || pkg.version === expectedVersion, 'tar package version mismatch')
      bytes = Buffer.from(canonical({ ...pkg, version: '<release-version>' }))
    }
    files[name] = { digest: digest(bytes), mode: parseInt(text(h.subarray(100, 108)).trim() || '0', 8) & 0o777 }
  }
  need(files['package/package.json'], 'tar missing package.json')
  return files
}
export function comparePayloads(stable, canary) {
  const a = payloadManifest(stable), b = payloadManifest(canary)
  need(canonical(a) === canonical(b), 'business content drift / 业务文件发生变化')
  return { equal: true, businessDigest: digest(a), fileCount: Object.keys(a).length, allowedMetadata: ['package.json.version'] }
}

export function sanitizeNpmText(text, tokens) {
  let s = String(text || '')
  for (const token of (Array.isArray(tokens) ? tokens : [tokens]).filter(t => typeof t === 'string' && t).sort((a, b) => b.length - a.length)) s = s.replaceAll(token, '[REDACTED]')
  return s
    .replace(/(?<![A-Za-z0-9_])npm_[A-Za-z0-9_=-]+/g, '[REDACTED]')
    .replace(/(?<![A-Za-z0-9_])gh[pousr]_[A-Za-z0-9_]+/g, '[REDACTED]')
    // Try each scheme-character run once; unanchored retries on long plain text are quadratic.
    // Keep a non-letter prefix so matching after digits/+.- retains the original redaction.
    .replace(/(?<![A-Za-z0-9+.-])([0-9+.-]*[A-Za-z][A-Za-z0-9+.-]*:\/\/)([^\s/@]+@)/g, '$1[REDACTED]@')
    .replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi, '$1 [REDACTED]')
    .replace(/\b(Authorization)\s*:\s*[^\r\n,;]+/gi, '$1: [REDACTED]')
    .replace(/\b(_authToken|_auth|NODE_AUTH_TOKEN|NPM_TOKEN|GH_TOKEN|GITHUB_TOKEN|authToken|access_token|password|passwd|secret|token)"?\s*[:=]\s*(?:"[^"]*"|'[^']*'|[^\s,;}\]]+)/gi, '$1=[REDACTED]')
}

function publishErrorHint(result, token) {
  const raw = [result?.stderr, result?.stdout, result?.error?.message].filter(Boolean).join('\n')
  const safe = sanitizeNpmText(raw, token)
  const lines = safe.split(/\r?\n/).map(l => l.trim()).filter(Boolean)
  let code = result?.error?.code && !/^(?:0|\d+)$/.test(String(result.error.code)) ? String(result.error.code) : ''
  let jsonSummary = ''
  for (const stream of [result?.stderr, result?.stdout]) {
    try {
      const parsed = JSON.parse(String(stream || ''))
      if (typeof parsed?.error?.code === 'string' && !code) code = parsed.error.code
      if (typeof parsed?.error?.summary === 'string' && !jsonSummary) jsonSummary = sanitizeNpmText(parsed.error.summary, token)
    } catch {}
  }
  if (!code) {
    const match = /(?:^|\b)(?:npm\s+(?:error|ERR!)\s+code\s+|code\s*[:=]\s*["']?)(E[A-Z0-9_]{2,}|E\d{3})\b/i.exec(safe)
      || /\b(E401|E403|E404|E409|E422|EOTP|ENEEDAUTH|E400|E500)\b/.exec(safe)
    if (match) code = match[1].toUpperCase()
  }
  const cleanedLines = lines.map(l => l.replace(/^npm\s+(?:error|ERR!)\s+/i, '').trim()).filter(Boolean)
  const detail = jsonSummary || cleanedLines.find(l => !/^code\s+E[A-Z0-9_]+$/i.test(l)) || (code ? '' : cleanedLines[0] || '')
  const parts = []
  if (typeof result?.status === 'number') parts.push(`exit ${result.status}`)
  else if (result?.signal) parts.push(`signal ${result.signal}`)
  if (code) parts.push(code)
  if (detail) parts.push(detail.replace(/\s+/g, ' '))
  if (!parts.length) return ''
  const combined = sanitizeNpmText(parts.join(', '), token)
  return combined.length > 200 ? combined.slice(0, 197) + '...' : combined
}

export function publishPackage({ file, version, tag, token, run = spawnSync, env = process.env, beforePublish }) {
  need(token, 'NPM_TOKEN missing; refusing publish')
  const parsed = parseVersion(version)
  need((tag === 'canary' && /^canary\.\d+$/.test(parsed.prerelease)) || (tag === 'latest' && !parsed.prerelease && !parsed.build), 'publish dist-tag/version mismatch')
  const bytes = readFileSync(file)
  payloadManifest(bytes, { expectedVersion: version })
  const integrity = packageIntegrity(bytes), registry = 'https://registry.npmjs.org'
  const view = run('npm', ['view', `dsh-paper-workbench@${version}`, 'dist.integrity', '--json', '--registry', registry], { encoding: 'utf8' })
  need(!view.error, 'registry query process failed')
  if (view.status === 0) {
    let existing; try { existing = JSON.parse(view.stdout) } catch {}
    need(existing === integrity, 'registry same-version integrity conflict')
    return { existing: true, integrity }
  }
  let code
  for (const stream of [view.stdout, view.stderr]) { try { code ||= JSON.parse(stream).error?.code } catch {} }
  need(code === 'E404', 'registry query failed (not E404)')
  const dir = mkdtempSync(path.join(os.tmpdir(), 'pb-release-npm-'))
  try {
    // The file contains an environment placeholder, never the token value.
    const config = path.join(dir, 'npmrc')
    writeFileSync(config, '//registry.npmjs.org/:_authToken=${NODE_AUTH_TOKEN}\n', { mode: 0o600 })
    beforePublish?.()
    const provenance = Object.fromEntries(Object.entries(env).filter(([name]) => /^(?:CI|RUNNER_ENVIRONMENT|ACTIONS_ID_TOKEN_REQUEST_(?:URL|TOKEN)|GITHUB_(?:ACTIONS|REPOSITORY|REPOSITORY_ID|REPOSITORY_OWNER|REPOSITORY_OWNER_ID|REPOSITORY_VISIBILITY|EVENT_NAME|REF|REF_NAME|REF_TYPE|SHA|RUN_ID|RUN_ATTEMPT|WORKFLOW|WORKFLOW_REF|WORKFLOW_SHA|SERVER_URL|API_URL|JOB))$/.test(name)))
    const result = run('npm', ['publish', path.resolve(file), '--ignore-scripts', '--access', 'public', '--provenance', '--tag', tag, '--registry', registry], { encoding: 'utf8', env: { ...publicCommandEnv(env), ...provenance, NODE_AUTH_TOKEN: token, NPM_CONFIG_USERCONFIG: config } })
    if (result.error || result.status !== 0) {
      const hint = publishErrorHint(result, token)
      fail(hint ? `npm publish failed; reconcile registry before retry (${hint})` : 'npm publish failed; reconcile registry before retry')
    }
    return { existing: false, integrity }
  } finally { rmSync(dir, { recursive: true, force: true }) }
}
