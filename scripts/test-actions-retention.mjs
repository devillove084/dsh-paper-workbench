import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import * as cleaner from './cleanup-actions.mjs';
import { REPO, WORKFLOW, signEnvelope, envelopeDigest, digest } from './release-candidate.mjs';
const { formatSummary, planCleanup } = cleaner;

const run = (id, workflowId, workflowName, headBranch, createdAt, status, conclusion) => ({
  id: String(id),
  workflow_id: workflowId,
  name: workflowName,
  ...(workflowName === 'Release' ? { path: WORKFLOW } : {}),
  head_branch: headBranch,
  created_at: createdAt,
  status,
  conclusion,
});

const plan = planCleanup({
  releaseCandidates: [],
  runs: [
    run(101, 1, 'CI', 'dev', '2025-01-01T00:00:00Z', 'completed', 'success'),
    run(103, 1, 'CI', 'dev', '2025-01-02T00:00:00Z', 'completed', 'success'),
    run(102, 1, 'CI', 'dev', '2025-01-03T00:00:00Z', 'completed', 'failure'),
    run(203, 1, 'CI', 'feature/pr', '2025-01-01T00:00:00Z', 'completed', 'success'),
    run(202, 1, 'CI', 'feature/pr', '2025-01-02T00:00:00Z', 'completed', 'success'),
    run(201, 1, 'CI', 'feature/pr', '2025-01-03T00:00:00Z', 'completed', 'failure'),
    run(301, 1, 'CI', 'merged-branch', '2025-01-02T12:00:00Z', 'completed', 'success'),
    run(401, 2, 'Release', 'v1.2.0', '2025-01-01T00:00:00Z', 'completed', 'success'),
    run(402, 2, 'Release', 'v1.2.0', '2025-01-02T00:00:00Z', 'completed', 'failure'),
    run(501, 2, 'Release', 'draft-tag', '2025-01-03T00:00:00Z', 'completed', 'success'),
    run(601, 1, 'CI', 'old-runner', '2024-12-31T00:00:00Z', 'in_progress', null),
  ],
  artifacts: [
    { id: 71, expired: false, workflow_run: { id: 103 } },
    { id: 72, expired: false, workflow_run: { id: 101 } },
    { id: 73, expired: true, workflow_run: { id: 102 } },
    { id: 74, expired: false },
  ],
  caches: [
    { id: 81, ref: 'refs/heads/main', last_accessed_at: '2025-01-01T00:00:00Z' },
    { id: 82, ref: 'refs/heads/main', last_accessed_at: '2025-01-02T00:00:00Z' },
    { id: 83, ref: 'refs/heads/feature', last_accessed_at: '2025-01-01T00:00:00Z' },
  ],
  openPullBranches: ['feature/pr'],
  publishedReleaseTags: ['v1.2.0'],
});

assert.deepEqual(plan.keepRunIds, ['102', '103', '201', '202', '301', '401', '402', '501', '601']);
assert.deepEqual(plan.deleteRunIds, ['101', '203']);
assert.deepEqual(plan.keepArtifactIds, ['71', '74']);
assert.deepEqual(plan.deleteArtifactIds, ['72', '73']);
assert.deepEqual(plan.keepCacheIds, ['82', '83']);
assert.deepEqual(plan.deleteCacheIds, ['81']);

const artifactSafety = planCleanup({
  releaseCandidates: [],
  runs: [
    run(701, 1, 'CI', 'dev', '2025-01-01T00:00:00Z', 'in_progress', null),
    run(707, 1, 'CI', 'dev', '2025-01-01T00:00:00Z', 'queued', null),
    run(708, 1, 'CI', 'dev', '2025-01-01T00:00:00Z', 'waiting', null),
    run(709, 1, 'CI', 'dev', '2025-01-01T00:00:00Z', 'requested', null),
    run(710, 1, 'CI', 'dev', '2025-01-01T00:00:00Z', 'pending', null),
    run(702, 1, 'CI', 'dev', '2025-01-03T00:00:00Z', 'completed', 'success'),
    run(703, 1, 'CI', 'dev', '2025-01-02T00:00:00Z', 'completed', 'success'),
  ],
  artifacts: [
    { id: 900, expired: false, workflow_run: { id: 999 } },
    { id: 901, expired: true, workflow_run: { id: 701 } },
    { id: 911, expired: true, workflow_run: { id: 707 } },
    { id: 912, expired: true, workflow_run: { id: 708 } },
    { id: 913, expired: true, workflow_run: { id: 709 } },
    { id: 914, expired: true, workflow_run: { id: 710 } },
    { id: 902, expired: false },
    { id: 903, expired: true, workflow_run: null },
    { id: 904, expired: false, workflow_run: { id: 703 } },
    { id: 905, expired: false, workflow_run: { id: 702 } },
    { id: 906, expired: true, workflow_run: { id: 702 } },
  ],
  caches: [],
  openPullBranches: [],
  publishedReleaseTags: [],
});
assert.deepEqual(artifactSafety.keepArtifactIds, ['900', '901', '902', '903', '905', '911', '912', '913', '914']);
assert.deepEqual(artifactSafety.deleteArtifactIds, ['904', '906']);
assert.deepEqual(artifactSafety.keepArtifactReasons, {
  missingAssociation: ['902', '903'],
  runMissingFromSnapshot: ['900'],
  activeRun: ['901', '911', '912', '913', '914'],
  retainedRun: ['905'],
  releaseDependency: [],
});
const summary = formatSummary({
  before: { runs: [], artifacts: [], caches: [] },
  plan: artifactSafety,
  deleted: { runs: [], artifacts: [], caches: [] },
});
assert.match(summary, /Artifact has no run association \(kept conservatively\): 902, 903/);
assert.match(summary, /Associated run is absent from this run snapshot \(kept conservatively\): 900/);
assert.match(summary, /Associated run is not completed \(protected\): 901/);

const releaseDispatchRetention = planCleanup({
  releaseCandidates: [],
  now: Date.parse('2026-12-04T00:00:00Z'),
  runs: [
    { ...run(801, 2, 'Release', 'main', '2026-12-03T01:00:00Z', 'completed', 'success'), event: 'workflow_dispatch' },
    { ...run(802, 2, 'Release', 'main', '2026-12-03T03:00:00Z', 'completed', 'success'), event: 'workflow_dispatch' },
    { ...run(803, 2, 'Release', 'main', '2026-12-03T05:00:00Z', 'completed', 'failure'), event: 'workflow_dispatch' },
    { ...run(804, 2, 'Release', 'main', '2026-11-01T00:00:00Z', 'completed', 'success'), event: 'workflow_dispatch' },
  ],
  artifacts: [
    { id: 951, expired: false, workflow_run: { id: 801 } },
    { id: 952, expired: false, workflow_run: { id: 802 } },
    { id: 954, expired: false, workflow_run: { id: 804 } },
  ],
  caches: [],
  openPullBranches: [],
  publishedReleaseTags: [],
});
assert.deepEqual(releaseDispatchRetention.keepRunIds, ['801', '802', '803']);
assert.deepEqual(releaseDispatchRetention.deleteRunIds, ['804']);
assert.deepEqual(releaseDispatchRetention.keepArtifactIds, ['951', '952']);
assert.deepEqual(releaseDispatchRetention.deleteArtifactIds, ['954']);

console.log('Actions retention policy checks passed.');

let passed = 0, failed = 0;
async function check(name, fn) {
  try { await fn(); passed++; console.log(`PASS ${name}`); }
  catch (error) { failed++; console.error(`FAIL ${name}: ${error.message}`); }
}
const now = Date.parse('2026-12-13T00:00:00Z');
const empty = { runs: [], artifacts: [], caches: [], openPullBranches: [], publishedReleaseTags: [], releaseCandidates: [] };
const workflow = { id: 422191615, name: 'Release', path: WORKFLOW };
const native = (id, createdAt = '2026-11-01T00:00:00Z', extra = {}) => ({
  ...run(id, workflow.id, `orca-release/v1:${'a'.repeat(64)}`, 'main', createdAt, 'completed', 'success'),
  event: 'workflow_dispatch', ...extra,
});
await check('authoritative workflow ID protects dynamic names and exact 14-day boundary', () => {
  const result = planCleanup({ ...empty, releaseWorkflow: workflow, now, runs: [
    native(1001, '2026-11-29T00:00:00Z'), native(1002, '2026-11-28T23:59:59.999Z'),
    native(1003, '2026-12-12T00:00:00Z'), native(1004, '2026-12-12T01:00:00Z'),
  ] });
  assert.deepEqual(result.keepRunIds, ['1001', '1003', '1004']);
  assert.deepEqual(result.deleteRunIds, ['1002']);
});
await check('native path identifies Release without display name or workflow metadata', () => {
  const result = planCleanup({ ...empty, now, runs: [native(1011, '2026-12-12T00:00:00Z', { path: WORKFLOW }), native(1012, '2026-12-12T01:00:00Z', { path: WORKFLOW })] });
  assert.ok(result.keepRunIds.includes('1011'));
});
await check('display name alone does not grant Release retention to another workflow', () => {
  const result = planCleanup({ ...empty, releaseWorkflow: workflow, now, runs: [
    native(1021, '2026-12-12T00:00:00Z', { workflow_id: 12, name: 'Release', path: '.github/workflows/other.yml' }),
    native(1022, '2026-12-12T01:00:00Z', { workflow_id: 12 }),
  ] });
  assert.deepEqual(result.deleteRunIds, ['1021']);
});

// Retention verifies the same signed state as the release gate; these are test-only keys.
const keypair = generateKeyPairSync('ed25519');
const qaKeys = generateKeyPairSync('ed25519');
const trustedKeys = { release: { role: 'release', publicKey: keypair.publicKey }, qa: { role: 'qa', publicKey: qaKeys.publicKey } };
const sha = 'a'.repeat(40), tree = 'b'.repeat(40), integrity = `sha512-${'A'.repeat(86)}==`;
const issuer = id => ({ repo: REPO, workflow: WORKFLOW, runId: id, runAttempt: 1, sha });
const signed = (kind, payload, id) => signEnvelope(kind, payload, { keyId: kind === 'qa' ? 'qa' : 'release', issuer: issuer(id), privateKey: kind === 'qa' ? qaKeys.privateKey : keypair.privateKey });
const { createCandidate, appendEvidence, REQUIRED_CHECKS } = await import('./release-candidate.mjs');
function candidate(base, version) {
  const checks = { repo: REPO, sha, tree, runId: base + 9, workflowPath: '.github/workflows/ci.yml', status: 'completed', conclusion: 'success', jobs: REQUIRED_CHECKS.map(name => ({ name, status: 'completed', conclusion: 'success', headSha: sha })) };
  const qaEvidence = signed('qa', { repo: REPO, prodSha: sha, testedTree: tree, verdict: 'PASS', observedAt: now - 36000000, commands: [{ command: 'npm test', exitCode: 0 }], checks }, base);
  const state = createCandidate({ repo: REPO, prodSha: sha, testedTree: tree, formalVersion: version, canaryVersion: `${version}-canary.1`, packageIntegrity: { canary: integrity, stable: integrity }, businessDigest: 'c'.repeat(64), lastStable: { version: '1.0.0', sha, integrity }, qaEvidence }, { keyId: 'release', issuer: issuer(base + 1), privateKey: keypair.privateKey, now, checks, trustedKeys });
  const context = { repo: REPO, prodSha: sha, testedTree: tree, checks, trustedKeys, now, phase: 'probe' };
  const add = (kind, payload, id, time) => {
    const event = signed(kind, { ...payload, candidateId: state.candidate.payload.id, sequence: state.events.length + 1, previousEventDigest: envelopeDigest(state.events.at(-1) || state.candidate), observedAt: time }, id);
    Object.assign(state, appendEvidence(state, event, context));
  };
  for (let index = 0; index < 3; index++) add('probe', { status: 'healthy', platform: 'win32', registryIntegrity: integrity, install: true, windowsSmoke: true }, base + 2 + index, now - 3 * 3600000 + index * 3600000);
  return { state, add, checks, release: { id: base, name: `orca-rc:${state.candidate.payload.id}`, tag_name: `v${version}-canary.1`, draft: true, prerelease: true } };
}
const a = candidate(1100, '1.0.1'), b = candidate(1200, '1.0.2');
const candidateRecord = item => ({ release: item.release, state: item.state });
const dependencies = [1100, 1101, 1102, 1103, 1104, 1200, 1201, 1202, 1203, 1204];
const pendingInput = { ...empty, releaseWorkflow: workflow, now, trustedKeys, releaseCandidates: [candidateRecord(a), candidateRecord(b)], runs: [...dependencies.map(id => native(id)), native(1300, '2026-12-12T00:00:00Z'), native(1099)], artifacts: dependencies.map(id => ({ id: id + 10000, expired: id === 1100, workflow_run: { id } })) };
await check('all unclosed candidates retain QA, canary, every probe and their artifacts beyond 14 days', () => {
  const result = planCleanup(pendingInput);
  for (const id of dependencies) {
    assert.ok(result.keepRunIds.includes(String(id)), `missing dependency ${id}`);
    assert.ok(result.keepArtifactIds.includes(String(id + 10000)), `missing artifact ${id}`);
  }
  assert.deepEqual(result.deleteRunIds, ['1099']);
});
await check('unverified close never releases dependencies and reports uncertainty', () => {
  const bad = structuredClone(a.state);
  bad.events.push({ kind: 'close', payload: { candidateId: bad.candidate.payload.id } });
  const result = planCleanup({ ...pendingInput, releaseCandidates: [{ release: a.release, state: bad }] });
  assert.ok(result.keepRunIds.includes('1099'));
  assert.match(result.releaseRetentionWarnings.join('\n'), /candidate|evidence/i);
  assert.match(formatSummary({ before: pendingInput, plan: result, deleted: { runs: [], artifacts: [], caches: [] } }), /conservatively/i);
});
await check('missing candidate inventory or unavailable evidence keeps old Release records', () => {
  for (const releaseCandidates of [undefined, [{ release: a.release, error: 'asset unavailable' }]]) {
    const result = planCleanup({ ...pendingInput, releaseCandidates });
    assert.ok(result.keepRunIds.includes('1099'));
    assert.ok(result.releaseRetentionWarnings.length);
  }
});
await check('invalid retention clock refuses a deletion plan', () => {
  assert.throws(() => planCleanup({ ...pendingInput, now: 'bad time' }), /time|clock/i);
});
await check('verified closed candidate releases old dependencies without affecting another pending candidate', () => {
  const closed = candidate(1400, '1.0.3');
  const intent = { operationId: digest({ candidateId: closed.state.candidate.payload.id, phase: 'stable' }), packageIntegrity: integrity, prodSha: sha, testedTree: tree, registryBefore: { formalAbsent: true, latest: '1.0.0' }, checks: closed.checks };
  closed.add('stable-intent', intent, 1405, now - 3600000);
  closed.add('stable', { intentDigest: envelopeDigest(closed.state.events.at(-1)), registryIntegrity: integrity, businessDigest: 'c'.repeat(64), tagSha: sha, githubRelease: true, install: true, windowsSmoke: true }, 1405, now - 3600000);
  closed.add('close', { registryIntegrity: integrity, tagSha: sha, githubRelease: true, prodSha: sha, mainTree: tree, mainPrMerged: true }, 1406, now - 3600000);
  const closedCI = { ...native(1409), workflow_id: 44, name: 'CI', path: '.github/workflows/ci.yml', head_branch: 'prod', event: 'push' };
  const result = planCleanup({ ...pendingInput, runs: [...pendingInput.runs, ...[1400, 1401, 1402, 1403, 1404, 1405, 1406].map(id => native(id)), closedCI, { ...closedCI, id: '1701', created_at: '2026-12-12T00:00:00Z' }], artifacts: [...pendingInput.artifacts, { id: 21409, expired: true, workflow_run: { id: 1409 } }], releaseCandidates: [candidateRecord(closed), candidateRecord(b)] });
  assert.ok([1400, 1401, 1402, 1403, 1404, 1405, 1406].every(id => result.deleteRunIds.includes(String(id))));
  assert.ok(result.deleteRunIds.includes('1409'));
  assert.ok(result.deleteArtifactIds.includes('21409'));
  assert.ok([1200, 1201, 1202, 1203, 1204].every(id => result.keepRunIds.includes(String(id))));
});

// Native HTTP boundary only: execute the real snapshot and dry-run entry point.
const assets = a.state.events.map((event, index) => ({ id: 2000 + index, size: 1000, name: `e-${String(index + 1).padStart(6, '0')}-${envelopeDigest(event)}.json` }));
const pages = new Map([
  ['/actions/workflows/release.yml', workflow],
  ['/actions/runs', { workflow_runs: [...pendingInput.runs,
    { ...native(1500), workflow_id: 3, path: '.github/workflows/other.yml', name: 'Other' },
    { ...native(1501, '2026-12-12T00:00:00Z'), workflow_id: 3, path: '.github/workflows/other.yml', name: 'Other' },
  ] }], ['/actions/artifacts', { artifacts: pendingInput.artifacts }],
  ['/actions/caches', { actions_caches: [] }], ['/pulls', []],
  ['/releases', [{ ...a.release, body: JSON.stringify({ ...a.state, events: [] }), assets }, { ...b.release, body: JSON.stringify({ ...b.state, events: [] }), assets: b.state.events.map((event, i) => ({ id: 3000 + i, size: 1000, name: `e-${String(i + 1).padStart(6, '0')}-${envelopeDigest(event)}.json` })) }]],
  [`/releases/${a.release.id}/assets`, assets],
  [`/releases/${b.release.id}/assets`, b.state.events.map((event, i) => ({ id: 3000 + i, size: 1000, name: `e-${String(i + 1).padStart(6, '0')}-${envelopeDigest(event)}.json` }))],
  ...a.state.events.map((event, i) => [`/releases/assets/${2000 + i}`, event]),
  ...b.state.events.map((event, i) => [`/releases/assets/${3000 + i}`, event]),
]);
const methods = [];
const request = async (_token, route, method = 'GET') => {
  methods.push(method);
  const key = route.replace(`/repos/${REPO}`, '').split('?')[0];
  assert.ok(pages.has(key), `unexpected API route ${route}`);
  return structuredClone(pages.get(key));
};
await check('snapshot reads every candidate and every evidence asset; no latest-only selection', async () => {
  const before = await cleaner.snapshot('fixture-token', request);
  assert.equal(before.releaseCandidates.length, 2);
  assert.equal(before.releaseCandidates[0].state.events.length, 3);
  assert.equal(before.releaseCandidates[1].state.events.length, 3);
  const result = planCleanup({ ...before, now, trustedKeys });
  assert.ok(dependencies.every(id => result.keepRunIds.includes(String(id))));
});
await check('snapshot asset read failure keeps related records and emits a warning', async () => {
  const broken = await cleaner.snapshot('fixture-token', async (...args) => {
    if (args[1].includes('/releases/assets/2001')) throw new Error('fixture 404');
    return request(...args);
  });
  const result = planCleanup({ ...broken, now, trustedKeys });
  assert.ok(result.keepRunIds.includes('1099'));
  assert.ok(result.releaseRetentionWarnings.length);
});
await check('snapshot pagination includes candidates on later release inventory pages', async () => {
  const before = await cleaner.snapshot('fixture-token', async (...args) => {
    if (args[1].startsWith(`/repos/${REPO}/releases?`)) {
      const page = new URL(`https://api.github.com${args[1]}`).searchParams.get('page');
      if (page === '1') return Array.from({ length: 100 }, (_, i) => ({ id: 4000 + i, tag_name: `v0.0.${i}`, draft: false }));
    }
    return request(...args);
  });
  assert.equal(before.releaseCandidates.length, 2);
  assert.equal(before.publishedReleaseTags.length, 100);
});
await check('tampered evidence asset identity cannot authorize release of dependencies', async () => {
  const before = await cleaner.snapshot('fixture-token', async (...args) => {
    const result = await request(...args);
    if (args[1].endsWith('/releases/assets/2001')) result.payload.status = 'unhealthy';
    return result;
  });
  const result = planCleanup({ ...before, now, trustedKeys });
  assert.ok(result.keepRunIds.includes('1099'));
  assert.ok(result.releaseRetentionWarnings.length);
});
await check('snapshot rejects truncated run inventory before planning deletes', async () => {
  await assert.rejects(cleaner.snapshot('fixture-token', async (...args) => {
    const result = await request(...args);
    if (args[1].includes('/actions/runs?')) result.total_count = result.workflow_runs.length + 1;
    return result;
  }), /incomplete|count/i);
});
const qaCI = { ...native(1109), workflow_id: 44, path: '.github/workflows/ci.yml', name: 'CI', head_branch: 'prod', event: 'push' };
const ciInput = { ...pendingInput, runs: [...pendingInput.runs, qaCI, { ...qaCI, id: '1701', created_at: '2026-12-12T00:00:00Z' }], artifacts: [...pendingInput.artifacts, { id: 21109, expired: true, workflow_run: { id: 1109 } }] };
for (const mode of ['missing-keys', 'invalid-signature', 'missing-middle', 'unknown-origin', 'missing-inventory', 'unreadable']) {
  await check(`uncertain ${mode} retains referenced CI, every probe and expired artifacts with warning`, () => {
    const state = structuredClone(a.state);
    if (mode === 'invalid-signature') state.events[0].signature = 'invalid';
    if (mode === 'missing-middle') state.events.splice(1, 1);
    if (mode === 'unknown-origin') state.candidate.issuer.runId = null;
    const result = planCleanup({ ...ciInput, trustedKeys: mode === 'missing-keys' ? {} : trustedKeys, releaseCandidates: mode === 'missing-inventory' ? undefined : [{ release: a.release, state, ...(mode === 'unreadable' ? { error: 'unreadable asset' } : {}) }, candidateRecord(b)] });
    assert.deepEqual(result.deleteRunIds, []);
    assert.deepEqual(result.deleteArtifactIds, []);
    assert.ok(result.keepRunIds.includes('1109'));
    assert.ok(result.keepArtifactIds.includes('21109'));
    assert.match(result.releaseRetentionWarnings.join('\n'), /dependency identities unknown.*all workflow runs and artifacts/i);
  });
}
await check('trusted pending candidate retains CI and expired artifact while ordinary cleanup stays active', () => {
  const result = planCleanup(ciInput);
  assert.ok(result.keepRunIds.includes('1109'));
  assert.ok(result.keepArtifactIds.includes('21109'));
  assert.deepEqual(result.deleteRunIds, ['1099']);
  assert.equal(result.releaseRetentionWarnings.filter(warning => warning.includes('1109')).length, 0);
});
await check('stable-intent checks retain a different native CI dependency', () => {
  const pending = candidate(1800, '1.0.4');
  const checks = { ...pending.checks, runId: 1899 };
  pending.add('stable-intent', { operationId: digest({ candidateId: pending.state.candidate.payload.id, phase: 'stable' }), packageIntegrity: integrity, prodSha: sha, testedTree: tree, registryBefore: { formalAbsent: true, latest: '1.0.0' }, checks }, 1805, now - 3600000);
  const result = planCleanup({ ...ciInput, releaseCandidates: [candidateRecord(pending)], runs: [...ciInput.runs, { ...qaCI, id: '1899' }], artifacts: [{ id: 21899, expired: true, workflow_run: { id: 1899 } }] });
  assert.ok(result.keepRunIds.includes('1899'));
  assert.ok(result.keepArtifactIds.includes('21899'));
});
for (const mode of ['missing-tail', 'missing-middle', 'id', 'name', 'size', 'missing-metadata', 'duplicate-metadata', 'unexpected-extra', 'duplicate-page']) {
  await check(`snapshot ${mode} inventory cannot authorize any run or artifact deletion`, async () => {
    const before = await cleaner.snapshot('fixture-token', async (...args) => {
      const result = await request(...args);
      if (args[1].includes('/actions/runs?')) result.workflow_runs.push(qaCI, { ...qaCI, id: '1701', created_at: '2026-12-12T00:00:00Z' });
      if (args[1].includes('/actions/artifacts?')) result.artifacts.push({ id: 21109, expired: true, workflow_run: { id: 1109 } });
      if (args[1].includes('/releases?')) {
        if (mode === 'missing-metadata') delete result[0].assets;
        if (mode === 'duplicate-metadata') result[0].assets.push(result[0].assets[0]);
      }
      if (args[1].includes('/releases/1100/assets?')) {
        if (mode === 'missing-tail') result.pop();
        if (mode === 'missing-middle') result.splice(1, 1);
        if (mode === 'id') result[2].id++;
        if (mode === 'name') result[2].name = result[2].name.replace('e-000003-', 'e-000004-');
        if (mode === 'size') result[2].size++;
        if (mode === 'unexpected-extra') result.push({ id: 9999, name: 'other', size: 1 });
        if (mode === 'duplicate-page') result.push(result[0]);
      }
      return result;
    });
    const result = planCleanup({ ...before, now, trustedKeys });
    assert.deepEqual(result.deleteRunIds, []);
    assert.deepEqual(result.deleteArtifactIds, []);
    assert.match(result.releaseRetentionWarnings.join('\n'), /inventory|metadata/i);
  });
}
for (const length of [97, 100]) await check(`complete asset inventory with ${length + assets.length} assets validates all pages and identities`, async () => {
  const filler = Array.from({ length }, (_, i) => ({ id: 9000 + i, name: `other-${i}`, size: 1 }));
  const visited = [];
  const before = await cleaner.snapshot('fixture-token', async (...args) => {
    const result = await request(...args);
    if (args[1].includes('/releases?')) result[0].assets = [...filler, ...assets];
    if (args[1].includes('/releases/1100/assets?')) {
      const page = Number(new URL(`https://api.github.com${args[1]}`).searchParams.get('page'));
      visited.push(page);
      return [...filler, ...assets].slice((page - 1) * 100, page * 100);
    }
    return result;
  });
  assert.deepEqual(visited, [1, 2]);
  assert.equal(before.releaseCandidates[0].state.events.length, 3);
  assert.ok(planCleanup({ ...before, now, trustedKeys }).deleteRunIds.includes('1500'));
});
await check('dry-run executes snapshot and plans ordinary deletions with zero DELETE requests', async () => {
  const publicKeys = Object.fromEntries(Object.entries(trustedKeys).map(([id, key]) => [id, { ...key, publicKey: key.publicKey.export({ type: 'spki', format: 'pem' }) }]));
  const result = await cleaner.main({ GITHUB_REPOSITORY: REPO, GITHUB_EVENT_NAME: 'workflow_dispatch', ACTIONS_TOKEN: 'fixture-token', DRY_RUN: 'true', RELEASE_TRUSTED_KEYS: JSON.stringify(publicKeys) }, request);
  assert.ok(result.plan.deleteRunIds.includes('1500'));
  assert.deepEqual(result.deleted, { runs: [], artifacts: [], caches: [] });
  assert.ok(methods.length > 0);
  assert.ok(methods.every(method => method === 'GET'));
});
console.log(`Issue329 retention regressions: ${passed} PASS / ${failed} FAIL`);
if (failed) process.exitCode = 1;
