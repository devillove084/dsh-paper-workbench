#!/usr/bin/env node
// Offline production seams: real signatures, native-shaped read fixtures, no live keys or services.
import assert from 'node:assert/strict'
import { generateKeyPairSync } from 'node:crypto'
import { test } from 'node:test'
import { releaseDispatchIdentity, releaseGate, digest as runtimeDigest } from './loop/protocol.mjs'
import { emptyState, recordCandidateGate } from './loop/v4.mjs'
import { createReleaseClient, main as canonicalCli } from './release-candidate-cli.mjs'
import * as rc from './release-candidate.mjs'

// Native named lists declare their count; each row has a stable native ID.
const nativeList = (field, rows) => ({ total_count: rows.length, [field]: rows.map((row, i) => ({ id: i + 1, ...row })) })
const prodSha = 'a'.repeat(40), tree = 'b'.repeat(40), controller = 'c'.repeat(40)
const start = Date.parse('2026-01-01T00:00:00Z'), end = start + 86400000
const issuer = { repo: rc.REPO, workflow: rc.WORKFLOW, runId: 701, runAttempt: 1, sha: controller, operationKey: 'd'.repeat(64) }
const qa = generateKeyPairSync('ed25519'), release = generateKeyPairSync('ed25519')
const trust = {
  qa: { role: 'qa', publicKey: qa.publicKey.export({ type: 'spki', format: 'pem' }) },
  release: { role: 'release', publicKey: release.publicKey.export({ type: 'spki', format: 'pem' }) },
}
const checks = { repo: rc.REPO, sha: prodSha, tree, runId: 456, workflowPath: '.github/workflows/ci.yml', status: 'completed', conclusion: 'success', jobs: rc.REQUIRED_CHECKS.map(name => ({ name, status: 'completed', conclusion: 'success', headSha: prodSha })) }
const integrity = rc.packageIntegrity(Buffer.from('synthetic package'))
const sign = (kind, payload, role = 'release') => rc.signEnvelope(kind, payload, { keyId: role, issuer, privateKey: role === 'qa' ? qa.privateKey : release.privateKey })
const context = (phase, now = end) => ({ repo: rc.REPO, prodSha, testedTree: tree, checks, trustedKeys: trust, now, phase })
const base = rc.createCandidate({
  repo: rc.REPO, formalVersion: '1.3.0', canaryVersion: '1.3.0-canary.1', prodSha, testedTree: tree,
  qaEvidence: sign('qa', { repo: rc.REPO, prodSha, testedTree: tree, checks, verdict: 'PASS', commands: [{ command: 'npm test', exitCode: 0 }], observedAt: start - 1000 }, 'qa'),
  packageIntegrity: { canary: integrity, stable: integrity }, businessDigest: 'e'.repeat(64), lastStable: { version: '1.2.0', sha: 'f'.repeat(40), integrity },
}, { keyId: 'release', issuer, privateKey: release.privateKey, ...context('canary', start) })
function probe(state, at, extra = {}) {
  return rc.appendEvidence(state, sign('probe', {
    candidateId: state.candidate.payload.id, sequence: state.events.length + 1,
    previousEventDigest: rc.envelopeDigest(state.events.at(-1) || state.candidate), observedAt: at,
    registryIntegrity: integrity, install: true, windowsSmoke: true, platform: 'win32', status: 'healthy', ...extra,
  }), context('probe', at))
}
let mature = base
for (let hour = 0; hour <= 24; hour += 2) mature = probe(mature, start + hour * 3600000)

function nativeFixture({ durable = mature, now = end, trustedKeys = trust, mutate = () => {} } = {}) {
  const reads = []
  const commits = [prodSha, '1'.repeat(40), '2'.repeat(40), '3'.repeat(40)]
  const baseCommits = ['4', '5', '6'].map(s => s.repeat(40))
  const prs = ['prod', 'test', 'dev'].map((ref, i) => ({
    number: 71 + i, merged: true, merged_at: '2026-01-01T00:00:00Z', merge_commit_sha: commits[i],
    base: { ref, sha: baseCommits[i], repo: { full_name: rc.REPO } },
    head: { ref: ['test', 'dev', 'agent/fixture'][i], sha: commits[i + 1], repo: { full_name: rc.REPO } },
  }))
  const stored = { id: 77, draft: true, prerelease: true, tag_name: 'v1.3.0-canary.1', name: `orca-rc:${durable.candidate.payload.id}`, body: JSON.stringify({ ...durable, events: [] }) }
  const run = (bin, args) => {
    assert.equal(bin, 'gh'); assert.equal(args[0], 'api')
    assert.ok(!args.includes('--input') && !args.includes('POST') && !args.includes('PATCH'))
    const endpoint = args[1], prefix = `repos/${rc.REPO}/`
    assert.ok(endpoint.startsWith(prefix)); reads.push(endpoint)
    const route = endpoint.slice(prefix.length)
    let value
    if (route === 'git/ref/heads/prod') value = { object: { sha: prodSha } }
    else if (route.startsWith('git/commits/')) {
      const sha = route.split('/').at(-1), i = commits.indexOf(sha)
      value = { sha, tree: { sha: tree }, parents: i < 3 ? [baseCommits[i], commits[i + 1]].map(sha => ({ sha })) : [{ sha: '7'.repeat(40) }] }
    }
    else if (/^commits\/[a-f0-9]{40}\/pulls\?/.test(route)) value = prs.filter(pr => pr.merge_commit_sha === route.split('/')[1])
    else if (/^pulls\/\d+$/.test(route)) value = prs.find(pr => pr.number === Number(route.split('/')[1]))
    else if (route.startsWith('actions/workflows/ci.yml/runs?')) value = nativeList('workflow_runs', [{ id: 456, repository: { full_name: rc.REPO }, path: '.github/workflows/ci.yml', head_sha: prodSha, head_branch: 'prod', event: 'push', status: 'completed', conclusion: 'success' }])
    else if (route.startsWith('actions/runs/456/jobs?')) value = nativeList('jobs', checks.jobs.map(j => ({ ...j, head_sha: j.headSha })))
    else if (route.startsWith('git/ref/tags/v1.3.0-canary.1')) value = { ref: 'refs/tags/v1.3.0-canary.1', object: { type: 'commit', sha: prodSha } }
    else if (route.startsWith('releases?')) value = [stored]
    else if (route === 'releases/77') value = { ...stored, assets: durable.events.map((event, i) => ({ id: i + 1, name: `e-${String(i + 1).padStart(6, '0')}-${rc.envelopeDigest(event)}.json`, size: Buffer.byteLength(JSON.stringify(event)) })) }
    else if (route.startsWith('releases/77/assets?')) value = durable.events.map((event, i) => ({ id: i + 1, name: `e-${String(i + 1).padStart(6, '0')}-${rc.envelopeDigest(event)}.json`, size: Buffer.byteLength(JSON.stringify(event)) }))
    else if (route.startsWith('releases/assets/')) value = durable.events[Number(route.split('/').at(-1)) - 1]
    else throw new Error(`Unexpected native fixture read ${route}`)
    value = structuredClone(value)
    mutate(route, value)
    return { status: 0, stdout: (args.includes('--include') ? 'HTTP/2.0 200 OK\n\n' : '') + JSON.stringify(value), stderr: '' }
  }
  return { reads, client: createReleaseClient({ run, env: { GH_TOKEN: 'synthetic-fixture', RELEASE_TRUSTED_KEYS: JSON.stringify(trustedKeys) }, clock: () => now }) }
}

test('all six dispatch phases match canonical full tuple and actual CLI marker', () => {
  for (const phase of ['qa', 'canary', 'probe', 'stable', 'verify-close', 'rollback']) {
    const input = { operationId: '1'.repeat(64), phase, ref: prodSha, ...(phase === 'canary' ? { qaRun: '456', canaryNumber: '0' } : phase === 'qa' ? {} : { candidate: '1.3.0-canary.1' }) }
    const runtime = releaseDispatchIdentity(input)
    assert.deepEqual(runtime, rc.dispatchIdentity(input))
    const argv = ['dispatch-marker', '--operation-id', input.operationId, '--phase', phase, '--ref', prodSha]
    for (const [name, key] of [['candidate', 'candidate'], ['qa-run', 'qaRun'], ['canary-number', 'canaryNumber']]) if (input[key]) argv.push(`--${name}`, input[key])
    assert.deepEqual(canonicalCli(argv), runtime)
    for (const mutation of [{ operationId: '2'.repeat(64) }, { phase: phase === 'qa' ? 'canary' : 'qa' }, { ref: '9'.repeat(40) }, { candidate: '1.3.0-canary.2' }, { qaRun: '999' }, { canaryNumber: '2' }]) {
      for (const validate of [releaseDispatchIdentity, rc.dispatchIdentity]) assert.throws(() => validate({ ...runtime, ...mutation }))
    }
  }
})

test('malformed dispatch tuples reject before argv coercion or key calculation', () => {
  const canary = { operationId: '1'.repeat(64), phase: 'canary', ref: prodSha, qaRun: '456', canaryNumber: '1' }
  const invalid = [{ ...canary, qaRun: 456 }, { ...canary, qaRun: ['456'] }, { ...canary, canaryNumber: 1 }, { ...canary, candidate: false }, { ...canary, canaryNumber: '01' }, { ...canary, qaRun: '0' }, { ...canary, ref: 'prod' }, { ...canary, unknown: true }, { ...canary, protocol: 'unknown' }, { ...canary, schemaVersion: 2 }]
  for (const value of invalid) for (const validate of [releaseDispatchIdentity, rc.dispatchIdentity]) assert.throws(() => validate(value), JSON.stringify(value))
})

test('runtime releaseGate validates genuine independent QA/release signatures with native prod and six CI', async () => {
  const { client, reads } = nativeFixture()
  const identity = client.production(prodSha)
  const projection = await releaseGate(mature, { ...context('stable'), ...identity })
  assert.equal(projection.health, 'healthy'); assert.equal(projection.eligibleAt, end)
  assert.deepEqual(client.verifyState(mature, 'stable'), projection)
  assert.ok(reads.some(route => route.includes('/actions/workflows/ci.yml/')))
  assert.ok(reads.some(route => route.includes('/releases/77/assets?')))
})

test('runtime releaseGate refuses forged/untrusted/wrong-role signatures, changed candidate and caller clock', async () => {
  const forged = structuredClone(mature); forged.candidate.payload.prodSha = '9'.repeat(40)
  await assert.rejects(releaseGate(forged, context('stable')), /signature|签名/)
  for (const trustedKeys of [{}, { ...trust, qa: trust.release }]) await assert.rejects(releaseGate(mature, { ...context('stable'), trustedKeys }), /trusted|可信/)
  await assert.rejects(releaseGate(mature, { ...context('stable'), now: undefined }), /time/)
  await assert.rejects(releaseGate(mature, { ...context('stable'), testedTree: '9'.repeat(40) }), /tree/)
  const missing = structuredClone(checks); missing.jobs.pop()
  await assert.rejects(releaseGate(mature, { ...context('stable'), checks: missing }), /CI/)
})

test('canonical native seam refuses stale prod/tree, latest cancelled CI, incomplete CI and untrusted key', () => {
  const mutations = [
    (route, value) => { if (route === 'git/ref/heads/prod') value.object.sha = '9'.repeat(40) },
    (route, value) => { if (route === `git/commits/${prodSha}`) value.tree.sha = '9'.repeat(40) },
    (route, value) => { if (route.startsWith('actions/workflows/ci.yml/')) { value.workflow_runs.push({ ...value.workflow_runs[0], id: 457, conclusion: 'cancelled' }); value.total_count++ } },
    (route, value) => { if (route.startsWith('actions/runs/456/jobs?')) { value.jobs.pop(); value.total_count-- } },
  ]
  for (const mutate of mutations) assert.throws(() => nativeFixture({ mutate }).client.verifyState(mature, 'stable'), /prod|tree|CI|success/)
  assert.throws(() => nativeFixture({ trustedKeys: {} }).client.verifyState(mature, 'stable'), /trust|可信/)
})

test('runtime stable gate refuses early, unhealthy, unknown, gap and stale final smoke', async () => {
  for (const status of ['unhealthy', 'unknown']) await assert.rejects(releaseGate(probe(base, start, { status }), context('stable', start)), /健康|probe|unknown|unhealthy/)
  await assert.rejects(releaseGate(probe(base, start), context('stable', start)), /24/)
  await assert.rejects(releaseGate(probe(probe(base, start), start + 4 * 3600000), context('stable')), /gap|健康/)
  await assert.rejects(releaseGate(mature, context('stable', end + rc.FRESH_SMOKE + 1)), /fresh|新鲜/)
})

test('durable native history and runtime gate refuse truncation, signed forks, changed candidate and replay', async () => {
  const { client } = nativeFixture()
  const projection = client.verifyState(mature, 'stable')
  const truncated = { ...mature, events: mature.events.slice(0, -1) }
  assert.throws(() => client.verifyState(truncated, 'probe'), /durable/)
  assert.throws(() => nativeFixture({ mutate: (route, value) => { if (route.startsWith('releases/77/assets?')) value.pop() } }).client.verifyState(mature, 'probe'), /incomplete.*inventory/)
  assert.throws(() => nativeFixture({ mutate: (route, value) => { if (route === 'releases/77') value.name = 'changed' } }).client.verifyState(mature, 'probe'), /metadata identity/)
  const fork = structuredClone(mature)
  fork.events[fork.events.length - 1] = sign('probe', { ...fork.events.at(-1).payload, observedAt: end - 1 })
  assert.throws(() => client.verifyState(fork, 'probe'), /durable/)
  const duplicate = { ...mature, events: [...mature.events, mature.events.at(-1)] }
  await assert.rejects(releaseGate(duplicate, context('probe')), /sequence|fork/)
  let state = emptyState()
  const baseProjection = await releaseGate(base, context('canary'))
  recordCandidateGate(state, { envelope: base, phase: 'canary', validated: baseProjection })
  const gate = { envelope: mature, phase: 'stable', validated: projection }
  recordCandidateGate(state, gate)
  assert.equal(state.candidates[projection.id].eventDigests.at(-1), runtimeDigest(mature.events.at(-1)))
  recordCandidateGate(state, gate)
  for (const envelope of [truncated, fork]) assert.throws(() => recordCandidateGate(state, { ...gate, envelope }), /truncat|fork/)
  const changed = structuredClone(mature); changed.candidate.payload.canaryVersion = '1.3.0-canary.2'
  assert.throws(() => recordCandidateGate(state, { ...gate, envelope: changed }), /identity/)
  assert.throws(() => recordCandidateGate(state, { ...gate, phase: 'probe' }), /backward/)
  let delivered = mature
  const append = (kind, fields, at) => {
    delivered = rc.appendEvidence(delivered, sign(kind, { candidateId: projection.id, sequence: delivered.events.length + 1, previousEventDigest: rc.envelopeDigest(delivered.events.at(-1)), observedAt: at, ...fields }), context('probe', at))
  }
  append('stable-intent', { operationId: rc.digest({ candidateId: projection.id, phase: 'stable' }), registryBefore: { formalAbsent: true, latest: '1.2.0' }, packageIntegrity: integrity, prodSha, testedTree: tree, checks }, end + 1)
  append('stable', { intentDigest: rc.envelopeDigest(delivered.events.at(-1)), registryIntegrity: integrity, businessDigest: projection.businessDigest, tagSha: prodSha, githubRelease: true, install: true, windowsSmoke: true }, end + 2)
  await assert.rejects(releaseGate(delivered, context('close', end + 2)), /close/)
  append('close', { registryIntegrity: integrity, tagSha: prodSha, githubRelease: true, prodSha, mainTree: tree, mainPrMerged: true }, end + 3)
  const close = await releaseGate(delivered, context('close', end + 3))
  assert.equal(close.closeReady, true)
  const finished = recordCandidateGate(state, { envelope: delivered, phase: 'close', validated: close })
  assert.equal(finished.candidate.status, 'DELIVERED')
})
