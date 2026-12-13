#!/usr/bin/env node
// The workflow runs this trusted main-branch controller, checking out the requested
// prod snapshot separately. Runtime may import the pure validator or invoke verify-state.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, readdirSync } from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { REPO, PROTOCOL, WORKFLOW, FRESH_SMOKE, REQUIRED_CHECKS, isMainSyncBranch, canonical, digest, dispatchIdentity, envelopeDigest, packageIntegrity, parseVersion, signEnvelope, verifyEnvelope, createCandidate, appendEvidence, validateEvidenceAssetInventory, validateReleaseEnvelope, validateChecks, validateMainTreeDiff, validateControllerTreeDiff, validatePromotion, validateTag, comparePayloads, publishPackage, publicCommandEnv, sanitizeNpmText } from './release-candidate.mjs'

const need = (value, message) => { if (!value) throw new Error(message) }
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export function commandRun(bin, args, options = {}) {
  // Avoid cmd.exe/shell interpolation on Windows, including npm.cmd.
  let cache
  if (bin === 'npm') {
    const npm = [path.join(path.dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js'), path.resolve(path.dirname(process.execPath), '../lib/node_modules/npm/bin/npm-cli.js')].find(existsSync)
    need(npm, 'npm CLI entrypoint not found')
    args = [npm, ...args]; bin = process.execPath
    cache = mkdtempSync(path.join(os.tmpdir(), 'pb-release-npm-cache-'))
    options = { ...options, env: { ...(options.env || process.env), NPM_CONFIG_CACHE: cache } }
  }
  try { return spawnSync(bin, args, { encoding: 'utf8', timeout: 180000, maxBuffer: 16 * 1024 * 1024, ...options }) }
  finally { if (cache) rmSync(cache, { recursive: true, force: true }) }
}

function syncSleep(ms) {
  if (ms > 0) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
}

const MAX_RELEASE_NOTES_CHARS = 60000

export function extractChangelogSection(markdown, version) {
  if (typeof markdown !== 'string' || !markdown.trim()) return ''
  const v = String(version || '').replace(/^v/i, '').trim()
  if (!v) return ''
  const escaped = v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n')
  const headingRe = new RegExp(`^##\\s+\\[?v?${escaped}\\]?(?:\\s|$|\\s*-\\s*)`)
  const start = lines.findIndex(line => headingRe.test(line.trim()))
  if (start < 0) return ''
  const body = []
  for (let i = start + 1; i < lines.length; i++) {
    if (/^##\s+/.test(lines[i])) break
    body.push(lines[i])
  }
  const text = body.join('\n').trim()
  if (!text) return ''
  return text.length > MAX_RELEASE_NOTES_CHARS ? `${text.slice(0, MAX_RELEASE_NOTES_CHARS).trimEnd()}\n\n…（完整变更请查看 CHANGELOG.md）` : text
}

export function stableFooter(p) {
  return `Stable from immutable candidate ${p.id}.\n\nInstall: see scripts/install.ps1, scripts/install.sh, scripts/install-agent.mjs and skills/install-dsh-paper-workbench/SKILL.md.\n\nOnly package.json.version differs from the canary payload.`
}

export function formatStableBody(p, notes = '') {
  const footer = stableFooter(p)
  const clean = typeof notes === 'string' ? notes.trim() : ''
  return clean ? `## 更新内容\n\n${clean}\n\n---\n\n${footer}` : footer
}

export function isValidStableBody(p, body, expectedNotes) {
  if (typeof body !== 'string') return false
  if (expectedNotes !== undefined) return body === formatStableBody(p, expectedNotes)
  const footer = stableFooter(p)
  return body === footer || (body.startsWith('## 更新内容\n\n') && body.endsWith(`\n\n---\n\n${footer}`))
}

function readSnapshotChangelogNotes(snapshot, version) {
  if (!snapshot) return ''
  const changelogPath = path.join(snapshot, 'CHANGELOG.md')
  if (!existsSync(changelogPath)) return ''
  return extractChangelogSection(readFileSync(changelogPath, 'utf8'), version)
}

export function createReleaseClient({ run = commandRun, env = process.env, clock = Date.now, sleep = syncSleep } = {}) {
  const keys = () => { let value; try { value = JSON.parse(env.RELEASE_TRUSTED_KEYS || '') } catch {}; need(value && Object.keys(value).length, 'RELEASE_TRUSTED_KEYS missing (independent pinned trust required)'); return value }
  const commandSecrets = ['NPM_TOKEN', 'NODE_AUTH_TOKEN', 'GH_TOKEN', 'GITHUB_TOKEN', 'RELEASE_PRIVATE_KEY', 'RELEASE_QA_PRIVATE_KEY', 'ACTIONS_ID_TOKEN_REQUEST_TOKEN'].map(name => env[name])
  const safeText = value => sanitizeNpmText(value, commandSecrets)
  const commandEvidence = result => {
    // Sanitize before truncation, so a credential crossing the boundary stays hidden.
    const bounded = (value, limit = 512) => { const text = safeText(value); return text.length > limit ? '[truncated] ' + text.slice(-limit) : text }
    return JSON.stringify({ exit: result.status ?? null, signal: result.signal ? bounded(result.signal, 64) : null, error: result.error ? { code: bounded(result.error.code, 64), message: bounded(result.error.message, 256) } : null, stdout: bounded(result.stdout), stderr: bounded(result.stderr) })
  }
  const successful = (bin, args, opts) => {
    const result = run(bin, args, opts)
    if (result.error || result.status !== 0) throw new Error(bin === 'npm' ? `${bin} ${args[0]} failed; command evidence ${commandEvidence(result)}` : `${bin} ${args[0]} failed; inspect command evidence (credential values suppressed)`)
    return result.stdout
  }
  const json = (bin, args, opts) => { try { return JSON.parse(successful(bin, args, opts)) } catch (error) { throw new Error(`invalid/failed ${bin} JSON response: ${error.message}`) } }
  const gh = (endpoint, { method = 'GET', body } = {}) => {
    need(env.GH_TOKEN || env.GITHUB_TOKEN, 'GH_TOKEN/GITHUB_TOKEN missing')
    need(endpoint.startsWith(`repos/${REPO}/`), 'foreign repository denied')
    return json('gh', ['api', endpoint, '--method', method, ...(body ? ['--input', '-'] : [])], { input: body ? JSON.stringify(body) : undefined, env })
  }
  const optional = endpoint => {
    const result = run('gh', ['api', endpoint, '--include'], { env })
    need(!result.error, 'GitHub query process failed')
    if (result.status === 0) {
      const text = String(result.stdout).replace(/\r\n/g, '\n'), split = text.indexOf('\n\n')
      need(split >= 0, 'GitHub response headers missing')
      return JSON.parse(text.slice(split + 2))
    }
    need(/^HTTP\/\S+ 404\b/m.test(String(result.stdout)), 'GitHub query failed (not explicit HTTP 404)')
    return null
  }
  const pages = (endpoint, field) => {
    const route = endpoint.split('?')[0].slice(`repos/${REPO}/`.length)
    need(field || /^(?:commits\/[a-f0-9]{40}\/pulls|releases(?:\/\d+\/assets)?)$/.test(route), 'GitHub array endpoint contract missing')
    const all = [], seen = new Set()
    let total
    for (let page = 1; page <= 100; page++) {
      const result = gh(`${endpoint}${endpoint.includes('?') ? '&' : '?'}per_page=100&page=${page}`)
      if (field) {
        need(result && !Array.isArray(result) && Number.isSafeInteger(result.total_count) && result.total_count >= 0, 'GitHub inventory count missing/invalid')
        if (total === undefined) total = result.total_count
        need(result.total_count === total, 'GitHub inventory count changed during pagination')
      }
      const rows = field ? result[field] : result
      need(Array.isArray(rows) && rows.length <= 100, 'GitHub list response missing/invalid')
      for (const row of rows) {
        need(row && typeof row === 'object' && !Array.isArray(row), 'GitHub list row invalid')
        const key = route.endsWith('/pulls') ? row.number : row.id
        need(Number.isSafeInteger(key) && key > 0 && !seen.has(key), 'GitHub invalid/duplicate inventory row/page')
        seen.add(key)
      }
      all.push(...rows)
      need(!field || all.length <= total, 'GitHub inventory exceeds declared count')
      if (rows.length < 100) {
        need(!field || total === all.length, 'GitHub incomplete inventory')
        return all
      }
    }
    throw new Error('GitHub pagination limit; refusing incomplete inventory')
  }
  const commit = sha => {
    need(/^[a-f0-9]{40}$/.test(sha || ''), 'native commit requires a full SHA')
    const value = gh(`repos/${REPO}/git/commits/${sha}`)
    need(value?.sha === sha && /^[a-f0-9]{40}$/.test(value.tree?.sha || '') && Array.isArray(value.parents), 'native commit identity/tree/parents mismatch')
    return value
  }
  const treeEntries = treeSha => {
    need(/^[a-f0-9]{40}$/.test(treeSha || ''), 'native tree requires a full SHA')
    const tree = gh(`repos/${REPO}/git/trees/${treeSha}?recursive=1`)
    need(tree?.sha === treeSha && tree.truncated === false && Array.isArray(tree.tree), 'complete non-truncated Git tree required')
    return tree.tree
  }
  function currentChecks(prodSha, tree) {
    const runs = pages(`repos/${REPO}/actions/workflows/ci.yml/runs?head_sha=${prodSha}`, 'workflow_runs').filter(r => r.head_sha === prodSha && r.head_branch === 'prod' && r.event === 'push')
    runs.sort((a, b) => b.id - a.id)
    const run = runs[0]
    need(run?.repository?.full_name === REPO && run.path === '.github/workflows/ci.yml' && run.status === 'completed' && run.conclusion === 'success', 'latest exact prod CI must succeed; pending/skipped/error do not pass')
    const jobs = pages(`repos/${REPO}/actions/runs/${run.id}/jobs?filter=latest`, 'jobs').map(j => ({ name: j.name, status: j.status, conclusion: j.conclusion, headSha: j.head_sha || run.head_sha }))
    const checks = { repo: REPO, sha: prodSha, tree, workflowPath: run.path, runId: run.id, status: run.status, conclusion: run.conclusion, jobs }
    return validateChecks(checks, prodSha, tree)
  }
  function production(ref, { allowAdvanced = false } = {}) {
    need(/^[a-f0-9]{40}$/.test(ref || ''), 'ref must be an explicit full 40-character prod SHA')
    const prod = gh(`repos/${REPO}/git/ref/heads/prod`)
    need(allowAdvanced || prod.object?.sha === ref, 'stale prod merge head / ref mismatch')
    let mergeCommit = commit(ref)
    const tree = mergeCommit.tree?.sha
    const promotionChain = []
    let mergeSha = ref
    for (const base of ['prod', 'test', 'dev']) {
      const prs = pages(`repos/${REPO}/commits/${mergeSha}/pulls`).filter(p => p.base?.ref === base && p.merge_commit_sha === mergeSha && p.merged_at)
      need(prs.length === 1, `${base} must originate from one merged promotion PR`)
      const pr = gh(`repos/${REPO}/pulls/${prs[0].number}`)
      need(pr?.number === prs[0].number, 'PR detail identity mismatch')
      const headCommit = commit(pr.head?.sha)
      validatePromotion(pr, { base, head: base === 'prod' ? 'test' : base === 'test' ? 'dev' : pr.head.ref, mergeSha, headSha: pr.head.sha, mergeCommit, headCommit, testedTree: tree })
      promotionChain.push(pr.number); mergeSha = pr.head.sha; mergeCommit = headCommit
    }
    const checks = currentChecks(ref, tree)
    need(allowAdvanced || gh(`repos/${REPO}/git/ref/heads/prod`).object?.sha === ref, 'stale prod merge head / ref mismatch')
    return { repo: REPO, prodSha: ref, testedTree: tree, checks, promotionPr: promotionChain[0], promotionChain }
  }
  function mergedPr(mergeSha, base) {
    const prs = pages(`repos/${REPO}/commits/${mergeSha}/pulls`).filter(pr => pr.base?.ref === base && pr.merge_commit_sha === mergeSha && pr.merged_at)
    need(prs.length === 1, `${base} sync PR missing/ambiguous`)
    const pr = gh(`repos/${REPO}/pulls/${prs[0].number}`)
    need(pr?.number === prs[0].number && pr.merged === true && pr.merge_commit_sha === mergeSha && pr.base?.ref === base && pr.base.repo?.full_name === REPO && pr.head?.repo?.full_name === REPO, 'PR detail identity mismatch')
    return pr
  }
  function protectedControllerPr(pr) {
    const protection = gh(`repos/${REPO}/branches/main/protection`)
    need(protection.enforce_admins?.enabled === true && protection.allow_force_pushes?.enabled === false && protection.allow_deletions?.enabled === false && protection.required_pull_request_reviews && !Object.values(protection.required_pull_request_reviews.bypass_pull_request_allowances || {}).some(a => !Array.isArray(a) || a.length), 'controller PR protection missing/bypass allowed')
    for (const name of REQUIRED_CHECKS) need(protection.required_status_checks?.checks?.filter(c => c.context === name && c.app_id === 15368).length === 1, 'controller PR protected check/app missing')
    // GitHub clears run.pull_requests after merge. Only the full independent
    // PR/Git/CI proof permits that historical empty array; any present
    // association must uniquely agree with the durable PR, including repo/ref.
    const runs = pages(`repos/${REPO}/actions/workflows/ci.yml/runs?head_sha=${pr.head.sha}`, 'workflow_runs').filter(r => r.head_sha === pr.head.sha && r.head_branch === pr.head.ref && r.event === 'pull_request')
    need(new Set(runs.map(r => r.id)).size === runs.length, 'duplicate controller CI inventory')
    runs.sort((a, b) => b.id - a.id)
    need(Number.isSafeInteger(runs[0]?.id) && runs[0].id > 0, 'controller PR exact native CI missing/failed')
    const native = gh(`repos/${REPO}/actions/runs/${runs[0].id}`)
    need(native?.id === runs[0].id && native.head_sha === pr.head.sha && native.head_branch === pr.head.ref && native.event === 'pull_request' && native.repository?.full_name === REPO && native.path === '.github/workflows/ci.yml' && native.status === 'completed' && native.conclusion === 'success' && Number.isSafeInteger(native.run_attempt) && native.run_attempt > 0 && Number.isSafeInteger(native.check_suite_id), 'controller PR exact native CI missing/failed')
    const sameRepo = (repo, compact = false) => repo && Number.isSafeInteger(repo.id) && repo.id > 0 && repo.id === native.repository.id &&
      (compact ? repo.full_name === undefined || repo.full_name === REPO : repo.full_name === REPO) &&
      (repo.url === undefined ? !compact : repo.url === `https://api.github.com/repos/${REPO}`) &&
      (repo.name === undefined ? !compact : repo.name === REPO.split('/')[1])
    need(sameRepo(native.repository) && sameRepo(pr.head.repo) && sameRepo(pr.base.repo), 'controller CI PR repository identity conflict')
    need(Array.isArray(native.pull_requests) && native.pull_requests.length <= 1, 'controller CI PR association conflict')
    if (native.pull_requests.length) {
      const associated = native.pull_requests[0]
      need(Number.isSafeInteger(pr.number) && pr.number > 0 && associated?.number === pr.number && ['head', 'base'].every(side =>
        /^[a-f0-9]{40}$/.test(associated[side]?.sha || '') && associated[side].sha === pr[side].sha &&
        associated[side].ref === pr[side].ref && sameRepo(associated[side].repo, true)) && associated.base.ref === 'main', 'controller CI PR association conflict')
    }
    const jobs = pages(`repos/${REPO}/actions/runs/${native.id}/attempts/${native.run_attempt}/jobs`, 'jobs')
    const checks = pages(`repos/${REPO}/commits/${pr.head.sha}/check-runs?filter=latest`, 'check_runs')
    for (const name of REQUIRED_CHECKS) {
      const job = jobs.filter(j => j.name === name), check = checks.filter(c => c.name === name && c.check_suite?.id === native.check_suite_id)
      need(job.length === 1 && job[0].head_sha === pr.head.sha && job[0].status === 'completed' && job[0].conclusion === 'success' && Number.isSafeInteger(job[0].id), 'controller PR exact native job mismatch')
      need(check.length === 1 && check[0].app?.id === 15368 && check[0].app.slug === 'github-actions' && check[0].head_sha === pr.head.sha && check[0].status === 'completed' && check[0].conclusion === 'success' && check[0].details_url === `https://github.com/${REPO}/actions/runs/${native.id}/job/${job[0].id}`, 'controller PR native check/app/run mismatch')
    }
    return { pr: pr.number, headSha: pr.head.sha, baseSha: pr.base.sha, mergeSha: pr.merge_commit_sha, runId: native.id, runAttempt: native.run_attempt }
  }
  function recoverDispatch({ request, workflowSha, notBefore }) {
    try {
      request = dispatchIdentity(request)
      const since = Date.parse(notBefore)
      need(/^[a-f0-9]{40}$/.test(workflowSha || '') && Number.isFinite(since) && since > 0 && since <= clock(), 'pinned workflow SHA / intent creation time required')
      const runs = pages(`repos/${REPO}/actions/workflows/release.yml/runs?event=workflow_dispatch`, 'workflow_runs')
      const matches = runs.filter(r => String(r.display_title || '').includes(request.operationKey))
      need(matches.length === 1 && matches[0].display_title === request.marker, 'zero/duplicate/conflicting native marker; do not redispatch')
      const native = gh(`repos/${REPO}/actions/runs/${matches[0].id}`)
      need(native.id === matches[0].id, 'native run detail identity mismatch')
      need(native.repository?.full_name === REPO && native.path === WORKFLOW && native.event === 'workflow_dispatch' && native.head_branch === 'main' && native.head_sha === workflowSha && native.display_title === request.marker && Date.parse(native.created_at) >= Math.floor(since / 1000) * 1000, 'old/unknown native run origin/marker')
      need(['queued', 'in_progress', 'waiting', 'pending', 'requested', 'completed'].includes(native.status), 'unknown native run status')
      const jobs = pages(`repos/${REPO}/actions/runs/${native.id}/jobs?filter=latest`, 'jobs').filter(j => j.name === 'Validate explicit release request')
      if (jobs.length === 0 || jobs[0].status !== 'completed') {
        need(['queued', 'in_progress', 'waiting', 'pending', 'requested'].includes(native.status), 'native guard evidence absent')
        return { status: 'PENDING', runId: native.id, marker: request.marker, authorized: false }
      }
      need(jobs.length === 1 && jobs[0].conclusion === 'success', 'native request guard did not succeed')
      const temp = mkdtempSync(path.join(os.tmpdir(), 'pb-dispatch-recovery-'))
      let requestDigest
      try {
        successful('gh', ['run', 'download', String(native.id), '--repo', REPO, '--name', 'release-request', '--dir', temp], { env })
        const bytes = readFileSync(path.join(temp, 'release-request.json'))
        const observed = dispatchIdentity(JSON.parse(bytes.toString('utf8')))
        need(canonical(observed) === canonical(request), 'native phase/ref/candidate/QA/input conflict')
        requestDigest = createHash('sha256').update(bytes).digest('hex')
      } finally { rmSync(temp, { recursive: true, force: true }) }
      return { status: 'CONFIRMED', runId: native.id, runAttempt: native.run_attempt, marker: request.marker, nativeStatus: native.status, nativeConclusion: native.conclusion, requestDigest, request, workflowSha, authorized: false }
    } catch (error) { throw new Error(`UNKNOWN dispatch recovery: ${error.message}`) }
  }
  function prepareCloseRecovery({ failed, controllerSha }) {
    need(failed && failed.request?.recovery === undefined && failed.request?.phase === 'verify-close', 'original failed close request required')
    const request = dispatchIdentity(failed.request)
    need(canonical(request) === canonical(failed.request), 'failed request must be exact canonical identity')
    need(/^[a-f0-9]{40}$/.test(controllerSha || '') && controllerSha !== failed.workflowSha && gh(`repos/${REPO}/git/ref/heads/main`).object?.sha === controllerSha, 'recovery controller must be new trusted main')
    const receipt = recoverDispatch({ request, workflowSha: failed.workflowSha, notBefore: failed.notBefore })
    need(receipt.status === 'CONFIRMED' && receipt.nativeStatus === 'completed' && receipt.nativeConclusion === 'failure' && receipt.runId === failed.runId && receipt.runAttempt === failed.runAttempt, 'recovery requires unique exact native failed run/attempt')
    const identity = production(request.ref, { allowAdvanced: true })
    const state = readCandidate(candidateRelease(request.candidate), identity, 'stable'), p = state.candidate.payload
    need(!(state.events || []).some(e => e.kind === 'close'), 'candidate already closed; recovery forbidden')
    verifyRegistryAndRelease(p)
    const sync = verifyMainSync(p, identity)
    need(sync.mainSha === controllerSha && request.ref === p.prodSha && request.candidate === p.canaryVersion, 'recovery candidate/controller mismatch')
    need([sync.anchor.mergeSha, ...sync.repairs.map(r => r.mergeSha)].includes(failed.workflowSha), 'failed controller is outside verified main history')
    const frozen = { candidateId: p.id, candidateDigest: envelopeDigest(state.candidate), prodSha: p.prodSha, testedTree: p.testedTree, canaryVersion: p.canaryVersion, formalVersion: p.formalVersion, packageIntegrity: p.packageIntegrity, businessDigest: p.businessDigest, eventDigests: (state.events || []).map(envelopeDigest) }
    return { schemaVersion: 1, failed: { request, workflowSha: failed.workflowSha, notBefore: failed.notBefore, runId: receipt.runId, runAttempt: receipt.runAttempt, requestDigest: receipt.requestDigest }, controllerSha, frozen }
  }
  function signing(kind) {
    const keyId = env[kind === 'qa' ? 'RELEASE_QA_KEY_ID' : 'RELEASE_KEY_ID'], privateKey = env[kind === 'qa' ? 'RELEASE_QA_PRIVATE_KEY' : 'RELEASE_PRIVATE_KEY']
    need(privateKey && keyId, `${kind} signing credential missing`)
    need(env.GITHUB_ACTIONS === 'true' && env.GITHUB_REPOSITORY === REPO && env.GITHUB_EVENT_NAME === 'workflow_dispatch' && env.GITHUB_REF === 'refs/heads/main' && env.GITHUB_WORKFLOW_REF === `${REPO}/${WORKFLOW}@refs/heads/main`, 'signer only runs from trusted main workflow_dispatch')
    const runId = Number(env.GITHUB_RUN_ID), runAttempt = Number(env.GITHUB_RUN_ATTEMPT)
    const native = gh(`repos/${REPO}/actions/runs/${runId}`)
    need(native.repository?.full_name === REPO && native.event === 'workflow_dispatch' && native.path === WORKFLOW && native.head_sha === env.GITHUB_SHA && native.head_branch === 'main' && native.run_attempt === runAttempt, 'signer native workflow origin mismatch')
    need(env.RELEASE_OPERATION_KEY, 'dispatch operation marker missing')
    const request = dispatchIdentity({ operationId: env.RELEASE_OPERATION_ID, operationKey: env.RELEASE_OPERATION_KEY, phase: env.RELEASE_PHASE, ref: env.RELEASE_REF, candidate: env.RELEASE_CANDIDATE || '', qaRun: env.RELEASE_QA_RUN || '', canaryNumber: env.RELEASE_CANARY_NUMBER || '', recovery: env.RELEASE_RECOVERY || '' })
    need(native.display_title === request.marker, 'native dispatch marker mismatch')
    const recovered = recoverDispatch({ request, workflowSha: env.GITHUB_SHA, notBefore: native.created_at })
    need(recovered.status === 'CONFIRMED' && recovered.runId === runId, 'native dispatch request not confirmed; no side effects')
    if (request.recovery) {
      need(request.recovery.controllerSha === env.GITHUB_SHA, 'successor issuer/controller mismatch')
      need(canonical(prepareCloseRecovery(request.recovery)) === canonical(request.recovery), 'successor recovery proof drift')
    }
    return { keyId, privateKey, issuer: { repo: REPO, workflow: WORKFLOW, runId, runAttempt, sha: env.GITHUB_SHA, operationKey: request.operationKey } }
  }
  const context = (identity, phase) => ({ ...identity, phase, now: clock(), trustedKeys: keys() })
  function resolveTag(found, version, expectedSha) {
    const ref = `refs/tags/v${version}`, origin = found?.object, seen = new Set()
    need(found?.ref === ref, 'exact tag ref missing/mismatched')
    let target = origin
    while (target?.type === 'tag') {
      need(/^[a-f0-9]{40}$/.test(target.sha || '') && !seen.has(target.sha) && seen.size < 8, 'annotated tag cycle/unknown SHA/depth limit')
      seen.add(target.sha)
      // Fetch immutable tag objects by their OID, never by a caller-supplied URL/ref.
      const annotated = gh(`repos/${REPO}/git/tags/${target.sha}`)
      need(annotated?.sha === target.sha, 'annotated tag object missing/mismatched')
      target = annotated.object
    }
    need(target?.type === 'commit' && /^[a-f0-9]{40}$/.test(target.sha || '') && !seen.has(target.sha), 'tag final commit identity missing/unknown')
    // The pure gate accepts final commits; native resolution above proves the chain.
    const resolved = validateTag({ ...found, object: target }, expectedSha ?? target.sha)
    const current = optional(`repos/${REPO}/git/ref/tags/v${version}`)
    need(current?.ref === ref && current.object?.type === origin.type && current.object?.sha === origin.sha, 'tag ref moved/missing during verification')
    return resolved
  }
  function tag(version, sha, create = false) {
    parseVersion(version)
    need(!create || /^[a-f0-9]{40}$/.test(sha || ''), 'tag creation requires exact commit SHA')
    const endpoint = `repos/${REPO}/git/ref/tags/v${version}`
    let found = optional(endpoint)
    if (!found && create) {
      try { gh(`repos/${REPO}/git/refs`, { method: 'POST', body: { ref: `refs/tags/v${version}`, sha } }) }
      catch { /* response may have been lost: query actual immutable ref before any retry */ }
      found = optional(endpoint)
    }
    return resolveTag(found, version, sha)
  }
  function registryStatus(version) {
    const result = run('npm', ['view', `dsh-paper-workbench@${version}`, '--json', '--prefer-online', '--registry', 'https://registry.npmjs.org'], { encoding: 'utf8', env: publicCommandEnv(env) })
    need(!result.error, 'registry query process failed')
    if (result.status !== 0) {
      let code; for (const text of [result.stdout, result.stderr]) { try { code ||= JSON.parse(text).error?.code } catch {} }
      need(code === 'E404', 'registry query failed (not E404)')
      return null
    }
    let meta; try { meta = JSON.parse(result.stdout) } catch {}
    need(meta?.name === 'dsh-paper-workbench' && meta.version === version && typeof meta.dist?.integrity === 'string', 'registry identity missing')
    return meta
  }
  const registry = version => { const meta = registryStatus(version); need(meta, 'registry version missing'); return meta }
  function waitForRegistry(version, attempts = 30, delayMs = 15000) {
    for (let attempt = 1; attempt <= attempts; attempt++) {
      const meta = registryStatus(version)
      if (meta) return meta
      if (attempt < attempts) sleep(delayMs)
    }
    throw new Error('registry version missing')
  }
  const safeSmokeDetail = err => safeText(err?.message).replace(/\s+/g, ' ').trim().slice(0, 3000)
  function smoke(version, integrity, { waitAfterPublish = false } = {}) {
    need(process.platform === 'win32', 'real Windows install smoke required')
    const meta = waitAfterPublish ? waitForRegistry(version) : registry(version)
    need(meta.dist.integrity === integrity, 'registry integrity mismatch')
    const temp = mkdtempSync(path.join(os.tmpdir(), 'pb-canary-smoke-'))
    try {
      const cleanEnv = publicCommandEnv(env)
      const packArgs = ['pack', `dsh-paper-workbench@${version}`, '--ignore-scripts', '--json', '--prefer-online', '--pack-destination', temp, '--registry', 'https://registry.npmjs.org']
      let pack
      for (let attempt = 1; attempt <= (waitAfterPublish ? 12 : 1); attempt++) {
        try {
          pack = json('npm', packArgs, { env: cleanEnv })
          break
        } catch (err) {
          if (!waitAfterPublish || attempt >= 12) throw err
          sleep(10000)
        }
      }
      need(Array.isArray(pack) && pack.length === 1 && path.basename(pack[0].filename) === pack[0].filename, 'registry package download failed')
      const file = path.join(temp, pack[0].filename)
      need(packageIntegrity(readFileSync(file)) === integrity, 'downloaded registry integrity mismatch')
      const prefix = path.join(temp, 'install')
      successful('npm', ['install', '--prefix', prefix, '--ignore-scripts', '--no-audit', '--no-fund', '--offline', file], { env: cleanEnv })
      const installed = path.join(prefix, 'node_modules/dsh-paper-workbench')
      need(JSON.parse(readFileSync(path.join(installed, 'package.json'))).version === version, 'installed version mismatch')
      const childEnv = { ...cleanEnv, DSH_PAPER_WORKBENCH_DATA: path.join(temp, 'data'), PADDLE_OCR_TOKEN: '', PB_DB_ENGINE: 'json', PYTHONUTF8: '1' }
      // Exercise shipped entrypoint, isolated persistence round-trip and Python/PyMuPDF bridge.
      const script = `import assert from 'node:assert/strict'; const base=${JSON.stringify(pathToFileURL(installed + path.sep).href)}; await import(base+'lib/index.js'); const s=await import(base+'lib/store.js'); await s.ensureDirs(); await s.writeUiState({releaseSmoke:true}); assert.equal((await s.readUiState()).releaseSmoke,true); const d=await import(base+'lib/doc.js'); assert.equal(typeof d.paragraphHash('body','smoke'),'string');`
      successful(process.execPath, ['--input-type=module', '-e', script], { cwd: temp, env: childEnv })
      const python = successful('python', [path.join(installed, 'assets/pdf_tool.py'), '--self-test'], { cwd: temp, env: childEnv })
      const pyText = String(python || '').trim()
      const pyLine = pyText.slice(pyText.lastIndexOf('\n{') + 1)
      let pdf; try { pdf = JSON.parse(pyLine.startsWith('{') ? pyLine : pyText) } catch {}
      need(pdf?.ok === true && Array.isArray(pdf.checks) && ['info:', 'text:', 'render:', 'outline:', 'page_lines:', 'zhpdf:'].every(prefix => pdf.checks.some(s => typeof s === 'string' && s.startsWith(prefix))), 'Python PDF self-test returned missing/failed evidence')
      return { registryIntegrity: integrity, install: true, windowsSmoke: true, platform: 'win32', status: 'healthy' }
    } finally { rmSync(temp, { recursive: true, force: true }) }
  }
  function sourceSnapshot(dir, ref) {
    need(successful('git', ['rev-parse', 'HEAD'], { cwd: dir, env }).trim() === ref, 'exact checkout SHA mismatch')
    need(successful('git', ['status', '--porcelain', '--untracked-files=all'], { cwd: dir, env }).trim() === '', 'source checkout must be clean')
    return successful('git', ['rev-parse', 'HEAD^{tree}'], { cwd: dir, env }).trim()
  }
  function packSnapshot(snapshot, identity, canaryVersion, temp) {
    need(sourceSnapshot(snapshot, identity.prodSha) === identity.testedTree, 'QA tree / checkout tree mismatch')
    const pkg = JSON.parse(readFileSync(path.join(snapshot, 'package.json')))
    need(pkg.name === 'dsh-paper-workbench' && pkg.version === parseVersion(pkg.version).core, 'prod package must retain formal version')
    need(canaryVersion.startsWith(pkg.version + '-canary.'), 'canary/formal version mismatch')
    const stage = path.join(temp, 'stage'), stableDir = path.join(temp, 'stable'), canaryDir = path.join(temp, 'canary')
    mkdirSync(stage); mkdirSync(stableDir); mkdirSync(canaryDir)
    // Export tracked snapshot, never copy .git, user data or modify prod checkout.
    const archive = path.join(temp, 'source.tar')
    successful('git', ['archive', '--format=tar', '--output', archive, identity.prodSha], { cwd: snapshot, env })
    successful('tar', ['-xf', archive, '-C', stage], { env })
    const stable = json('npm', ['pack', '--ignore-scripts', '--json', '--pack-destination', stableDir], { cwd: stage, env: publicCommandEnv(env) })
    writeFileSync(path.join(stage, 'package.json'), JSON.stringify({ ...pkg, version: canaryVersion }, null, 2) + '\n')
    const canary = json('npm', ['pack', '--ignore-scripts', '--json', '--pack-destination', canaryDir], { cwd: stage, env: publicCommandEnv(env) })
    need(stable?.length === 1 && canary?.length === 1, 'npm pack did not produce one artifact')
    const files = { stable: path.join(stableDir, stable[0].filename), canary: path.join(canaryDir, canary[0].filename) }
    const same = comparePayloads(readFileSync(files.stable), readFileSync(files.canary))
    need(sourceSnapshot(snapshot, identity.prodSha) === identity.testedTree, 'business snapshot changed during packaging')
    return { files, formalVersion: pkg.version, packageIntegrity: { stable: packageIntegrity(readFileSync(files.stable)), canary: packageIntegrity(readFileSync(files.canary)) }, ...same }
  }
  function readCandidate(release, identity, phase = 'probe') {
    need(release.draft === true && release.prerelease === true && release.name?.startsWith('orca-rc:'), 'unknown candidate storage origin')
    let state; try { state = JSON.parse(release.body) } catch {}
    need(state?.events?.length === 0, 'candidate base must be immutable, evidence lives in append-only assets')
    verifyEnvelope(state.candidate, keys(), 'candidate')
    need(release.tag_name === `v${state.candidate.payload.canaryVersion}` && release.name === `orca-rc:${state.candidate.payload.id}`, 'candidate release identity mismatch')
    tag(state.candidate.payload.canaryVersion, state.candidate.payload.prodSha)
    const inventory = pages(`repos/${REPO}/releases/${release.id}/assets`)
    // persistEvent reuses the immutable base; refresh metadata after uploading.
    const current = gh(`repos/${REPO}/releases/${release.id}`)
    need(current?.id === release.id && current.name === release.name && current.tag_name === release.tag_name && current.body === release.body && current.draft === true && current.prerelease === true, 'candidate release metadata identity changed')
    const assets = validateEvidenceAssetInventory(current, inventory)
    for (const asset of assets) {
      need(/^e-\d{6}-[a-f0-9]{64}\.json$/.test(asset.name) && asset.size <= 1024 * 1024, 'unknown evidence asset')
      const event = json('gh', ['api', `repos/${REPO}/releases/assets/${asset.id}`, '-H', 'Accept: application/octet-stream'], { env })
      need(asset.name === `e-${String(event.payload?.sequence).padStart(6, '0')}-${envelopeDigest(event)}.json`, 'evidence asset content identity mismatch')
      state = appendEvidence(state, event, context(identity, 'probe'))
    }
    validateReleaseEnvelope(state, context(identity, phase))
    return state
  }
  function releases() { return pages(`repos/${REPO}/releases`) }
  function candidateRelease(version) {
    need(/^\d+\.\d+\.\d+-canary\.\d+$/.test(version || ''), 'explicit candidate canary version required')
    const found = releases().filter(r => r.tag_name === `v${version}`)
    need(found.length === 1, 'unknown/ambiguous candidate; no caller JSON accepted')
    return found[0]
  }
  function waitForCandidateRelease(version, attempts = 4, delayMs = 1500) {
    need(/^\d+\.\d+\.\d+-canary\.\d+$/.test(version || ''), 'explicit candidate canary version required')
    for (let attempt = 1; attempt <= attempts; attempt++) {
      const found = releases().filter(r => r.tag_name === `v${version}`)
      if (found.length === 1) return found[0]
      need(found.length === 0, 'unknown/ambiguous candidate; no caller JSON accepted')
      if (attempt < attempts) sleep(delayMs)
    }
    throw new Error('unknown/ambiguous candidate; no caller JSON accepted')
  }
  function persistEvent(release, state, kind, payload, identity, signer) {
    const observedAt = clock()
    const event = signEnvelope(kind, { ...payload, candidateId: state.candidate.payload.id, sequence: state.events.length + 1, previousEventDigest: envelopeDigest(state.events.at(-1) || state.candidate), observedAt }, signer)
    const next = appendEvidence(state, event, context(identity, 'probe'))
    const temp = mkdtempSync(path.join(os.tmpdir(), 'pb-release-evidence-'))
    try {
      const name = `e-${String(event.payload.sequence).padStart(6, '0')}-${envelopeDigest(event)}.json`, file = path.join(temp, name)
      writeFileSync(file, canonical(event))
      // No --clobber. After any uncertain write re-read and verify, never blindly retry.
      run('gh', ['release', 'upload', release.tag_name, file, '--repo', REPO], { env })
      const restored = readCandidate(release, identity)
      need(canonical(restored) === canonical(next), 'evidence upload uncertain/conflict; reconcile before retry')
      return restored
    } finally { rmSync(temp, { recursive: true, force: true }) }
  }
  function qaArtifact(runId, identity) {
    need(/^\d+$/.test(String(runId || '')), 'explicit QA run required')
    const native = gh(`repos/${REPO}/actions/runs/${runId}`)
    need(native.repository?.full_name === REPO && native.path === WORKFLOW && native.event === 'workflow_dispatch' && native.head_branch === 'main' && native.status === 'completed' && native.conclusion === 'success', 'QA native workflow origin/conclusion mismatch')
    const temp = mkdtempSync(path.join(os.tmpdir(), 'pb-release-qa-'))
    try {
      successful('gh', ['run', 'download', String(runId), '--repo', REPO, '--name', 'release-qa', '--dir', temp], { env })
      const evidence = JSON.parse(readFileSync(path.join(temp, 'qa.json')))
      const qa = verifyEnvelope(evidence, keys(), 'qa')
      need(evidence.issuer.runId === Number(runId) && evidence.issuer.sha === native.head_sha && evidence.issuer.runAttempt === native.run_attempt && qa.prodSha === identity.prodSha && qa.testedTree === identity.testedTree, 'QA artifact/native SHA identity mismatch')
      return evidence
    } finally { rmSync(temp, { recursive: true, force: true }) }
  }
  function checkNoOtherPending(identity, desired) {
    for (const release of releases().filter(r => r.name?.startsWith('orca-rc:'))) {
      const base = JSON.parse(release.body), p = verifyEnvelope(base.candidate, keys(), 'candidate')
      const previousIdentity = { repo: REPO, prodSha: p.prodSha, testedTree: p.testedTree, checks: currentChecks(p.prodSha, p.testedTree) }
      const state = readCandidate(release, previousIdentity)
      const projection = validateReleaseEnvelope(state, context(previousIdentity, 'probe'))
      if (!projection.closeReady && !['unhealthy', 'gap'].includes(projection.health) && !(projection.health === 'unknown' && state.events.length)) need(p.canaryVersion === desired && p.prodSha === identity.prodSha, 'another pending candidate; test/prod promotion must queue')
    }
  }
  const stableBody = (p, notes = '') => formatStableBody(p, notes)
  function stableIdentity(p, release, expectedNotes) {
    need(Number.isSafeInteger(release?.id) && release.id > 0 && release.tag_name === `v${p.formalVersion}` && typeof release.draft === 'boolean' && release.prerelease === false && isValidStableBody(p, release.body, expectedNotes), 'GitHub stable release identity conflict')
    // Existing tags make target_commitish advisory. The immutable tag resolver
    // proves prod identity; neither a matching tag name nor body alone does.
    return release
  }
  function stableRelease(p, created, expectedNotes) {
    const tagged = optional(`repos/${REPO}/releases/tags/v${p.formalVersion}`)
    // GitHub's tag endpoint hides drafts. Inspect the complete authenticated
    // inventory, even on a tag hit, so a second candidate cannot be overlooked.
    const found = releases().filter(r => r.tag_name === `v${p.formalVersion}`)
    need(found.length <= 1, 'ambiguous GitHub stable release identity')
    for (const value of [tagged, ...found, created].filter(Boolean)) stableIdentity(p, value, expectedNotes)
    const release = found[0] || tagged || created
    if (!release) return null
    need([tagged, created].filter(Boolean).every(r => r.id === release.id), 'GitHub stable release id conflict')
    const actual = stableIdentity(p, gh(`repos/${REPO}/releases/${release.id}`), expectedNotes)
    need(actual.id === release.id, 'GitHub stable release id conflict')
    return actual
  }
  function verifyAssets(p, release, { allowMissing = false, files } = {}) {
    const assets = pages(`repos/${REPO}/releases/${release.id}/assets`)
    const name = `dsh-paper-workbench-${p.formalVersion}.tgz`, names = [name, 'SHA256SUMS.txt']
    need(assets.every(a => names.includes(a.name) && Number.isSafeInteger(a.id) && a.id > 0) && new Set(assets.map(a => a.name)).size === assets.length && new Set(assets.map(a => a.id)).size === assets.length, 'unknown/duplicate stable release asset')
    const tarball = assets.find(a => a.name === name), sums = assets.find(a => a.name === 'SHA256SUMS.txt')
    need(allowMissing || (tarball && sums), 'stable release artifacts missing')
    let bytes
    if (tarball) {
      const downloaded = run('gh', ['api', `repos/${REPO}/releases/assets/${tarball.id}`, '-H', 'Accept: application/octet-stream'], { env, encoding: null })
      need(!downloaded.error && downloaded.status === 0, 'stable GitHub tarball download failed')
      bytes = Buffer.from(downloaded.stdout)
      need(packageIntegrity(bytes) === p.packageIntegrity.stable && (!files || bytes.equals(readFileSync(files[0]))), 'stable GitHub tarball integrity mismatch')
    }
    if (sums) {
      const checksum = successful('gh', ['api', `repos/${REPO}/releases/assets/${sums.id}`, '-H', 'Accept: application/octet-stream'], { env })
      need(checksum.trim() === `${digest(bytes || readFileSync(files[0]))}  ${name}`, 'stable GitHub checksum mismatch')
    }
    return release
  }
  function verifyRegistryAndRelease(p, expectedNotes) {
    const meta = registry(p.formalVersion)
    need(meta.dist.integrity === p.packageIntegrity.stable, 'stable registry integrity mismatch')
    const tags = json('npm', ['view', 'dsh-paper-workbench', 'dist-tags', '--json', '--prefer-online', '--registry', 'https://registry.npmjs.org'], { env })
    need(tags.latest === p.formalVersion, 'stable latest dist-tag mismatch')
    tag(p.formalVersion, p.prodSha)
    const release = stableRelease(p, undefined, expectedNotes)
    need(release?.draft === false, 'stable GitHub release missing/mismatched')
    return verifyAssets(p, release)
  }
  function verifyMainSync(p, identity) {
    const main = gh(`repos/${REPO}/git/ref/heads/main`), mainSha = main.object.sha
    const tipCommit = commit(mainSha), repairs = [], visited = new Set()
    let mergeCommit = tipCommit, pr
    // Follow actual first parents, never a caller-selected PR or a "latest" PR.
    for (;;) {
      need(visited.size < 64 && !visited.has(mergeCommit.sha), 'main sync anchor absent/cycle/limit')
      visited.add(mergeCommit.sha)
      pr = mergedPr(mergeCommit.sha, 'main')
      if (pr.head.ref === 'prod' || isMainSyncBranch(pr.head.ref)) break
      need(/^agent\/[a-z0-9._/-]+$/.test(pr.head.ref || '') && !pr.head.ref.startsWith('agent/release-main-sync-'), 'invalid PR promotion direction')
      const head = commit(pr.head.sha), base = commit(pr.base.sha)
      need(mergeCommit.parents.length === 2 && mergeCommit.parents[0]?.sha === base.sha && mergeCommit.parents[1]?.sha === head.sha && mergeCommit.tree.sha === head.tree.sha, 'controller PR merge parent/tree mismatch')
      const proof = protectedControllerPr(pr)
      let current = head, count = 0
      while (current.sha !== base.sha) {
        need(++count <= 128 && current.parents.length === 1, 'controller branch must linearly descend from exact main base')
        const parent = commit(current.parents[0]?.sha)
        validateControllerTreeDiff(treeEntries(parent.tree.sha), treeEntries(current.tree.sha))
        current = parent
      }
      need(validateControllerTreeDiff(treeEntries(base.tree.sha), treeEntries(head.tree.sha)).length > 0, 'empty controller repair')
      repairs.push(proof)
      mergeCommit = base
    }
    const headRef = pr.head.ref
    const headCommit = commit(pr.head?.sha)
    const prodCommit = headRef === 'prod' ? headCommit : commit(p.prodSha)
    let mainTreeDiff, controllerHotfixPaths = []
    if (mergeCommit.tree?.sha !== identity.testedTree || headRef !== 'prod') {
      const baseCommit = commit(pr.base?.sha)
      mainTreeDiff = {
        mainEntries: treeEntries(mergeCommit.tree?.sha),
        prodEntries: treeEntries(identity.testedTree),
        baseEntries: treeEntries(baseCommit.tree?.sha),
      }
      controllerHotfixPaths = validateMainTreeDiff(mainTreeDiff)
    }
    validatePromotion(pr, {
      base: 'main',
      head: headRef,
      mergeSha: mergeCommit.sha,
      headSha: pr.head?.sha,
      mergeCommit,
      headCommit,
      testedTree: identity.testedTree,
      prodSha: p.prodSha,
      prodCommit,
      mainTreeDiff,
    })
    if (repairs.length) {
      // Prove the final business snapshot too; every intermediate edge was
      // checked above, including edits that disappear in the final tree.
      controllerHotfixPaths = validateMainTreeDiff({ mainEntries: treeEntries(tipCommit.tree.sha), prodEntries: treeEntries(identity.testedTree), baseEntries: treeEntries(tipCommit.tree.sha) })
    }
    need(gh(`repos/${REPO}/git/ref/heads/main`).object?.sha === mainSha, 'main changed during sync verification')
    return { mainSha, mainTree: tipCommit.tree.sha, anchor: { pr: pr.number, mergeSha: mergeCommit.sha, headSha: headCommit.sha, baseSha: pr.base.sha }, repairs: repairs.reverse(), controllerHotfixPaths }
  }
  function workflow({ phase, ref, candidate, qaRun, snapshot, canaryNumber, out }) {
    need(['qa', 'canary', 'probe', 'stable', 'verify-close', 'rollback'].includes(phase), 'explicit valid phase required')
    dispatchIdentity({ operationId: env.RELEASE_OPERATION_ID, operationKey: env.RELEASE_OPERATION_KEY || '', phase, ref, candidate: candidate || '', qaRun: qaRun || '', canaryNumber: canaryNumber || '', recovery: env.RELEASE_RECOVERY || '' })
    // Reconciliation may observe a historical prod after an already authorized
    // stable write; fresh publication still requires current exact prod below.
    const recovering = ['stable', 'rollback'].includes(phase) && candidate ? candidateRelease(candidate) : null
    const identity = production(ref, { allowAdvanced: !!recovering })
    const signer = signing(phase === 'qa' ? 'qa' : 'release')
    if (phase !== 'qa') need(env.NPM_TOKEN, 'NPM_TOKEN missing; release is a red failure')
    if (phase === 'qa') {
      need(env.RELEASE_QA_TESTS_PASSED === 'true', 'native QA test completion missing')
      const nativeJobs = pages(`repos/${REPO}/actions/runs/${signer.issuer.runId}/jobs?filter=latest`, 'jobs')
      // Set only by a completed separate job, verified through GitHub, never a dispatch input.
      need(nativeJobs.some(j => j.name === 'Independent baseline / candidate QA' && j.status === 'completed' && j.conclusion === 'success'), 'independent native QA job has not succeeded')
      const evidence = signEnvelope('qa', { ...identity, verdict: 'PASS', commands: [{ command: 'npm test', exitCode: 0 }], observedAt: clock() }, signer)
      verifyEnvelope(evidence, keys(), 'qa')
      need(out, 'QA output path required'); writeFileSync(out, canonical(evidence))
      return { protocol: PROTOCOL, qaEvidence: evidence }
    }
    if (phase === 'canary') {
      need(/^(0|[1-9]\d*)$/.test(canaryNumber || ''), 'explicit canary number required')
      const temp = mkdtempSync(path.join(os.tmpdir(), 'pb-release-build-'))
      try {
        const version = JSON.parse(readFileSync(path.join(snapshot, 'package.json'))).version
        const canaryVersion = `${version}-canary.${canaryNumber}`
        checkNoOtherPending(identity, canaryVersion)
        const pack = packSnapshot(snapshot, identity, canaryVersion, temp)
        let release = releases().find(r => r.tag_name === `v${canaryVersion}`), state
        if (release) {
          state = readCandidate(release, identity)
          need(canonical(state.candidate.payload.packageIntegrity) === canonical(pack.packageIntegrity) && state.candidate.payload.businessDigest === pack.businessDigest, 'resumed business content/integrity drift')
          const projected = validateReleaseEnvelope(state, context(identity, 'probe'))
          need(!['unhealthy', 'gap'].includes(projected.health) && !projected.stable && !(projected.health === 'unknown' && state.events.length), 'failed candidate requires new canary version and clock')
        } else {
          const latest = json('npm', ['view', 'dsh-paper-workbench', 'dist-tags', '--json', '--prefer-online', '--registry', 'https://registry.npmjs.org'], { env }).latest
          const last = registry(latest)
          need(!parseVersion(latest).prerelease && latest !== pack.formalVersion, 'formal version must be new')
          const lastTag = tag(latest)
          const qaEvidence = qaArtifact(qaRun, identity)
          state = createCandidate({ repo: REPO, formalVersion: version, canaryVersion, prodSha: ref, testedTree: identity.testedTree, qaEvidence, packageIntegrity: pack.packageIntegrity, businessDigest: pack.businessDigest, lastStable: { version: latest, integrity: last.dist.integrity, sha: lastTag.object.sha } }, { ...signer, ...context(identity, 'canary') })
          tag(canaryVersion, ref, true)
          // Immutable signed intent is durable BEFORE npm. Lost POST response is reconciled.
          try { gh(`repos/${REPO}/releases`, { method: 'POST', body: { tag_name: `v${canaryVersion}`, target_commitish: ref, name: `orca-rc:${state.candidate.payload.id}`, body: canonical(state), draft: true, prerelease: true } }) } catch {}
          release = waitForCandidateRelease(canaryVersion)
          const restored = readCandidate(release, identity)
          need(canonical(restored) === canonical(state), 'candidate create uncertain/conflict')
        }
        publishPackage({ file: pack.files.canary, version: canaryVersion, tag: 'canary', token: env.NPM_TOKEN, run, env, beforePublish: () => { const current = production(ref); validateReleaseEnvelope(state, context(current, 'canary')) } })
        let probe
        try { probe = smoke(canaryVersion, pack.packageIntegrity.canary, { waitAfterPublish: true }) }
        catch (err) {
          persistEvent(release, state, 'probe', { status: 'unhealthy', registryIntegrity: null, install: false, windowsSmoke: false, platform: process.platform }, identity, signer)
          const detail = safeSmokeDetail(err)
          throw new Error(detail ? `canary registry/install/Windows smoke failed; latest untouched, new canary version required (${detail})` : 'canary registry/install/Windows smoke failed; latest untouched, new canary version required')
        }
        state = persistEvent(release, state, 'probe', probe, identity, signer)
        return { state, projection: validateReleaseEnvelope(state, context(identity, 'probe')) }
      } finally { rmSync(temp, { recursive: true, force: true }) }
    }
    const release = recovering || candidateRelease(candidate)
    let state = readCandidate(release, identity)
    let p = validateReleaseEnvelope(state, context(identity, 'probe'))
    if (phase === 'stable' && p.stable) verifyRegistryAndRelease(p)
    if (phase === 'probe' || (phase === 'stable' && !p.stable && !p.stableIntent)) {
      production(ref)
      need(!['unhealthy', 'gap'].includes(p.health) && !(p.health === 'unknown' && state.events.length), 'failed/gap candidate requires new version/restarted clock')
      let probe
      try { probe = smoke(p.canaryVersion, p.packageIntegrity.canary) }
      catch (err) {
        persistEvent(release, state, 'probe', { status: 'unhealthy', registryIntegrity: null, install: false, windowsSmoke: false, platform: process.platform }, identity, signer)
        const detail = safeSmokeDetail(err)
        throw new Error(detail ? `probe unhealthy; stable/latest forbidden (${detail})` : 'probe unhealthy; stable/latest forbidden')
      }
      state = persistEvent(release, state, 'probe', probe, identity, signer)
      p = validateReleaseEnvelope(state, context(identity, phase === 'stable' ? 'stable' : 'probe'))
      if (phase === 'probe') return { state, projection: p }
    }
    if (phase === 'stable' && !p.stable) {
      const expectedNotes = snapshot && existsSync(snapshot) ? readSnapshotChangelogNotes(snapshot, p.formalVersion) : undefined
      let githubEffect = false
      const checkStableTag = (registryAbsent = false) => {
        const existing = optional(`repos/${REPO}/git/ref/tags/v${p.formalVersion}`)
        if (existing) resolveTag(existing, p.formalVersion, ref)
        const published = stableRelease(p, undefined, expectedNotes)
        need(!published || (existing && p.stableIntent), 'stable GitHub tag/release conflict before npm latest')
        // A later absent read must not erase already verified side effects.
        githubEffect ||= !!existing || !!published
        need(!registryAbsent || !githubEffect, 'stable recovery registry/GitHub side effect conflict; original intent preserved')
        return published
      }
      const previousRelease = checkStableTag()
      const temp = mkdtempSync(path.join(os.tmpdir(), 'pb-stable-build-'))
      try {
        need(!p.aborted, 'stable intent aborted; new candidate required')
        const pack = packSnapshot(snapshot, identity, p.canaryVersion, temp)
        need(canonical(pack.packageIntegrity) === canonical(p.packageIntegrity) && pack.businessDigest === p.businessDigest, 'business content drift before stable')
        const sums = path.join(temp, 'SHA256SUMS.txt')
        writeFileSync(sums, `${digest(readFileSync(pack.files.stable))}  ${path.basename(pack.files.stable)}\n`)
        const files = [pack.files.stable, sums]
        if (previousRelease) verifyAssets(p, previousRelease, { allowMissing: previousRelease.draft, files })
        let present = registryStatus(p.formalVersion)
        const distTags = () => json('npm', ['view', 'dsh-paper-workbench', 'dist-tags', '--json', '--prefer-online', '--registry', 'https://registry.npmjs.org'], { env: publicCommandEnv(env) })
        if (!p.stableIntent) {
          need(!present && distTags().latest === p.lastStable.version, 'stable version/latest conflict before authorization')
          checkStableTag(true)
          const freshIdentity = production(ref)
          validateReleaseEnvelope(state, context(freshIdentity, 'stable'))
          state = persistEvent(release, state, 'stable-intent', { operationId: digest({ candidateId: p.id, phase: 'stable' }), registryBefore: { formalAbsent: true, latest: p.lastStable.version }, packageIntegrity: p.packageIntegrity.stable, prodSha: ref, testedTree: p.testedTree, checks: freshIdentity.checks }, freshIdentity, signer)
          p = validateReleaseEnvelope(state, context(freshIdentity, 'stable'))
        }
        if (present) {
          need(present.dist.integrity === p.packageIntegrity.stable && distTags().latest === p.formalVersion, 'stable recovery registry/latest integrity conflict; never republish/retag')
        } else {
          checkStableTag(true)
          // Abort only after both services confirm no side effect; uncertainty
          // or contradictory GitHub evidence preserves the original intent.
          if (clock() - p.stableIntent.observedAt > FRESH_SMOKE) {
            need(distTags().latest === p.lastStable.version && registryStatus(p.formalVersion) === null, 'expired intent has ambiguous registry effect')
            checkStableTag(true)
            persistEvent(release, state, 'stable-aborted', { formalAbsent: true, latest: p.lastStable.version, intentDigest: p.stableIntent.envelopeDigest }, identity, signer)
            throw new Error('stable intent expired; no registry side effect, new canary version/clock required')
          }
          const beforePublish = production(ref)
          validateReleaseEnvelope(state, context(beforePublish, 'stable'))
          need(clock() - p.stableIntent.observedAt <= FRESH_SMOKE, 'final fresh evidence expired immediately before npm latest')
          need(distTags().latest === p.lastStable.version, 'latest changed before stable publish')
          need(clock() - p.stableIntent.observedAt <= FRESH_SMOKE, 'final fresh evidence expired before publish')
          publishPackage({ file: pack.files.stable, version: p.formalVersion, tag: 'latest', token: env.NPM_TOKEN, run, env, beforePublish: () => {
            const final = production(ref)
            checkStableTag(true)
            validateReleaseEnvelope(state, context(final, 'stable'))
            need(distTags().latest === p.lastStable.version, 'latest changed during publish registry lookup')
            need(clock() - p.stableIntent.observedAt <= FRESH_SMOKE, 'final fresh evidence expired at npm publish boundary')
          } })
          present = waitForRegistry(p.formalVersion)
          need(present.dist.integrity === p.packageIntegrity.stable, 'published stable registry integrity mismatch')
        }
        const probe = smoke(p.formalVersion, p.packageIntegrity.stable, { waitAfterPublish: true })
        tag(p.formalVersion, ref, true)
        const stableTag = `v${p.formalVersion}`
        let published = stableRelease(p, undefined, expectedNotes)
        if (!published) {
          let created
          try { created = gh(`repos/${REPO}/releases`, { method: 'POST', body: { tag_name: stableTag, target_commitish: ref, name: `dsh-paper-workbench ${stableTag}`, body: stableBody(p, expectedNotes || ''), draft: true, prerelease: false } }) } catch { /* reconcile an uncertain POST; never blindly create again */ }
          if (created) stableIdentity(p, created, expectedNotes)
          published = stableRelease(p, created, expectedNotes)
        }
        // GitHub ignores target_commitish when the tag already exists. The exact
        // immutable Git ref/final commit is authoritative, including on recovery.
        tag(p.formalVersion, ref)
        stableIdentity(p, published, expectedNotes)
        verifyAssets(p, published, { allowMissing: published.draft, files })
        for (const file of files) {
          const existing = pages(`repos/${REPO}/releases/${published.id}/assets`).find(a => a.name === path.basename(file))
          if (existing) {
            const downloaded = run('gh', ['api', `repos/${REPO}/releases/assets/${existing.id}`, '-H', 'Accept: application/octet-stream'], { env, encoding: null })
            need(downloaded.status === 0 && Buffer.from(downloaded.stdout).equals(readFileSync(file)), 'existing stable asset integrity conflict')
          } else successful('gh', ['release', 'upload', stableTag, file, '--repo', REPO], { env })
        }
        verifyAssets(p, published)
        if (published.draft) {
          try { gh(`repos/${REPO}/releases/${published.id}`, { method: 'PATCH', body: { draft: false, prerelease: false } }) } catch {}
        }
        verifyRegistryAndRelease(p, expectedNotes)
        state = persistEvent(release, state, 'stable', { ...probe, businessDigest: p.businessDigest, tagSha: ref, githubRelease: true, intentDigest: p.stableIntent.envelopeDigest }, identity, signer)
      } finally { rmSync(temp, { recursive: true, force: true }) }
    }
    if (phase === 'verify-close') {
      need(p.stable, 'stable evidence missing; close forbidden')
      verifyRegistryAndRelease(p)
      const sync = verifyMainSync(p, identity)
      if (!p.closeReady) {
        const closePayload = { registryIntegrity: p.packageIntegrity.stable, tagSha: ref, githubRelease: true, prodSha: ref, mainTree: sync.mainTree, mainPrMerged: true }
        if (sync.controllerHotfixPaths.length) {
          closePayload.testedTree = identity.testedTree
          closePayload.controllerHotfixPaths = sync.controllerHotfixPaths
        }
        state = persistEvent(release, state, 'close', closePayload, identity, signer)
      }
      return { state, projection: validateReleaseEnvelope(state, context(identity, 'close')) }
    }
    if (phase === 'rollback') {
      if (p.rolledBack) return { state, projection: p, nextAction: 'Continue ordinary forward rollback PRs through dev -> test -> prod -> main.' }
      need(registry(p.formalVersion).dist.integrity === p.packageIntegrity.stable, 'rollback only after verified stable registry publication')
      need(registry(p.lastStable.version).dist.integrity === p.lastStable.integrity, 'rollback previous stable integrity mismatch')
      tag(p.lastStable.version, p.lastStable.sha)
      const tags = json('npm', ['view', 'dsh-paper-workbench', 'dist-tags', '--json', '--prefer-online', '--registry', 'https://registry.npmjs.org'], { env })
      need([p.formalVersion, p.lastStable.version].includes(tags.latest), 'rollback cannot overwrite a later release')
      if (!p.rollbackIntent) {
        state = persistEvent(release, state, 'rollback-intent', { operationId: digest({ candidateId: p.id, phase: 'rollback' }), registryIntegrity: p.packageIntegrity.stable, targetVersion: p.lastStable.version, latest: tags.latest }, identity, signer)
        p = validateReleaseEnvelope(state, context(identity, 'probe'))
      }
      const dir = mkdtempSync(path.join(os.tmpdir(), 'pb-rollback-'))
      try {
        const config = path.join(dir, 'npmrc'); writeFileSync(config, '//registry.npmjs.org/:_authToken=${NODE_AUTH_TOKEN}\n', { mode: 0o600 })
        successful('npm', ['dist-tag', 'add', `dsh-paper-workbench@${p.lastStable.version}`, 'latest', '--registry', 'https://registry.npmjs.org'], { env: { ...publicCommandEnv(env), NODE_AUTH_TOKEN: env.NPM_TOKEN, NPM_CONFIG_USERCONFIG: config } })
      } finally { rmSync(dir, { recursive: true, force: true }) }
      const after = json('npm', ['view', 'dsh-paper-workbench', 'dist-tags', '--json', '--prefer-online', '--registry', 'https://registry.npmjs.org'], { env })
      need(after.latest === p.lastStable.version, 'rollback dist-tag verification failed')
      state = persistEvent(release, state, 'rollback', { latest: p.lastStable.version, registryIntegrity: p.lastStable.integrity, tagSha: p.lastStable.sha, intentDigest: p.rollbackIntent.envelopeDigest }, identity, signer)
      return { state, projection: validateReleaseEnvelope(state, context(identity, 'probe')), rollbackVersion: p.lastStable.version, nextAction: 'Create a normal forward rollback feature PR through dev -> test -> prod -> main; never move a Git tag or overwrite an npm version.' }
    }
    return { state, projection: validateReleaseEnvelope(state, context(identity, 'probe')) }
  }
  function verifyState(state, phase) {
    const p = verifyEnvelope(state?.candidate, keys(), 'candidate')
    const identity = production(p.prodSha)
    // Reject a locally fabricated/truncated signed history: compare with durable native origin.
    const actual = readCandidate(candidateRelease(p.canaryVersion), identity, phase)
    need(canonical(actual) === canonical(state), 'caller state is not current trusted durable candidate')
    const projection = validateReleaseEnvelope(actual, context(identity, phase))
    if (phase === 'stable' && projection.stable) verifyRegistryAndRelease(projection)
    if (phase === 'close') { verifyRegistryAndRelease(p); verifyMainSync(p, identity) }
    return projection
  }
  return { workflow, verifyState, production, currentChecks, readCandidate, packSnapshot, smoke, recoverDispatch, prepareCloseRecovery, verifyMainSync }
}

export function main(argv = process.argv.slice(2)) {
  const command = argv.shift(), options = {}, names = new Set(['phase', 'ref', 'candidate', 'qa-run', 'snapshot', 'canary-number', 'out', 'state', 'operation-id', 'operation-key', 'request', 'workflow-sha', 'not-before', 'failed', 'controller-sha', 'recovery'])
  while (argv.length) { const key = argv.shift(); need(key?.startsWith('--') && names.has(key.slice(2)) && argv.length && !argv[0].startsWith('--') && !(key.slice(2) in options), 'unknown/duplicate/missing CLI argument'); options[key.slice(2)] = argv.shift() }
  const client = createReleaseClient()
  if (command === 'dispatch-marker') {
    const request = dispatchIdentity({ operationId: options['operation-id'], ...(options['operation-key'] ? { operationKey: options['operation-key'] } : {}), phase: options.phase, ref: options.ref, candidate: options.candidate || '', qaRun: options['qa-run'] || '', canaryNumber: options['canary-number'] || '', ...(options.recovery ? { recovery: JSON.parse(readFileSync(options.recovery, 'utf8')) } : {}) })
    if (options.out) writeFileSync(options.out, canonical(request), { flag: 'wx' })
    return request
  }
  if (command === 'recover-dispatch') { need(options.request, 'request file required'); return client.recoverDispatch({ request: JSON.parse(readFileSync(options.request)), workflowSha: options['workflow-sha'], notBefore: options['not-before'] }) }
  if (command === 'prepare-close-recovery') {
    need(options.failed && options['controller-sha'] && options.out, 'failed receipt file, controller-sha and out required; read-only preparation')
    const proof = client.prepareCloseRecovery({ failed: JSON.parse(readFileSync(options.failed, 'utf8')), controllerSha: options['controller-sha'] })
    writeFileSync(options.out, canonical(proof), { flag: 'wx' })
    return { status: 'PREPARED', authorized: false, failedRunId: proof.failed.runId, controllerSha: proof.controllerSha, candidateId: proof.frozen.candidateId }
  }
  if (command === 'workflow') return client.workflow({ ...options, qaRun: options['qa-run'], canaryNumber: options['canary-number'], snapshot: path.resolve(options.snapshot || path.join(root, 'snapshot')) })
  if (command === 'verify-state') { need(options.state && ['canary', 'probe', 'stable', 'close'].includes(options.phase), 'verify-state requires --state and --phase'); return client.verifyState(JSON.parse(readFileSync(options.state)), options.phase) }
  throw new Error('Use workflow --phase qa|canary|probe|stable|verify-close|rollback --ref FULL_PROD_SHA, or verify-state --state FILE --phase canary|probe|stable|close')
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { console.log(JSON.stringify(main(), null, 2)) }
  catch (error) { console.error(`Release gate: ${error.message}`); process.exitCode = 1 }
}
