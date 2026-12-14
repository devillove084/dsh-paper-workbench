import { appendFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { WORKFLOW, envelopeDigest, validateEvidenceAssetInventory, validateReleaseEnvelope } from './release-candidate.mjs';

const REPOSITORY = 'qianxi-00/dsh-paper-workbench';
const CORE_BRANCHES = new Set(['dev', 'test', 'prod', 'main']);
const API_ROOT = 'https://api.github.com';
const RELEASE_DISPATCH_RETENTION_MS = 14 * 24 * 60 * 60 * 1000;

function newest(items) {
  return [...items].sort((left, right) => {
    const byDate = Date.parse(right.created_at) - Date.parse(left.created_at);
    return byDate || Number(right.id) - Number(left.id);
  })[0];
}

function groupBy(items, keyFor) {
  const groups = new Map();
  for (const item of items) {
    const key = keyFor(item);
    const group = groups.get(key) ?? [];
    group.push(item);
    groups.set(key, group);
  }
  return groups;
}

function sortedIds(ids) {
  return [...ids].sort((left, right) => left.localeCompare(right, undefined, { numeric: true }));
}

function requireId(item, kind) {
  if (item.id === undefined || item.id === null || String(item.id) === '') {
    throw new Error(`${kind} is missing its GitHub ID; refusing to build a deletion plan.`);
  }
  return String(item.id);
}

export function planCleanup({ runs, artifacts, caches, openPullBranches, publishedReleaseTags, releaseWorkflow, releaseCandidates, trustedKeys, now = Date.now() }) {
  const keepRuns = new Set();
  const protectedReleaseRuns = new Set();
  const releaseRetentionWarnings = [];
  const nowMs = typeof now === 'number' ? now : Date.parse(now);
  if (!Number.isSafeInteger(nowMs) || nowMs <= 0) throw new Error('Invalid retention clock; refusing to build a deletion plan.');
  if (releaseWorkflow && (releaseWorkflow.path !== WORKFLOW || !Number.isSafeInteger(releaseWorkflow.id) || releaseWorkflow.id <= 0)) {
    throw new Error('Invalid authoritative Release workflow identity; refusing to build a deletion plan.');
  }
  const isRelease = (run) => run.path === WORKFLOW || (releaseWorkflow && String(run.workflow_id) === String(releaseWorkflow.id));
  const unknownRelease = (run) => !releaseWorkflow && !run.path && ((run.workflow_name ?? run.name) === 'Release' || run.name?.startsWith('orca-release/v1:'));
  const protect = (run) => { const id = requireId(run, 'Workflow run'); keepRuns.add(id); protectedReleaseRuns.add(id); };
  let uncertain = !Array.isArray(releaseCandidates);
  if (uncertain) releaseRetentionWarnings.push('Candidate inventory unavailable; dependency identities unknown; all workflow runs and artifacts kept conservatively.');
  for (const record of releaseCandidates ?? []) {
    try {
      if (record.error) throw new Error(record.error);
      const { release, state } = record;
      const p = state?.candidate?.payload;
      if (release.draft !== true || release.prerelease !== true || release.name !== `orca-rc:${p?.id}` || release.tag_name !== `v${p?.canaryVersion}`) throw new Error('candidate storage identity mismatch');
      const projection = validateReleaseEnvelope(state, { repo: REPOSITORY, prodSha: p.prodSha, testedTree: p.testedTree, checks: p.qaEvidence?.payload?.checks, trustedKeys, now: nowMs, phase: 'probe' });
      if (projection.closeReady) continue;
      const ids = new Set([state.candidate.issuer.runId, p.qaEvidence.issuer.runId, p.qaEvidence.payload.checks.runId, ...state.events.flatMap(event => [event.issuer.runId, ...(event.payload.checks ? [event.payload.checks.runId] : [])])].map(String));
      for (const id of ids) {
        const run = runs.find(item => String(item.id) === id);
        if (run) protect(run);
        else releaseRetentionWarnings.push(`Candidate ${release.tag_name} dependency run ${id} absent from snapshot; native history was not restored.`);
      }
    } catch (error) {
      uncertain = true;
      releaseRetentionWarnings.push(`Candidate ${record?.release?.tag_name ?? '(unknown)'} evidence unavailable or unverified: ${error.message}; dependency identities unknown; all workflow runs and artifacts kept conservatively.`);
    }
  }
  const completedRuns = runs.filter((run) => run.status === 'completed');

  for (const run of runs) {
    const id = requireId(run, 'Workflow run');
    if (run.workflow_id === undefined || !run.created_at || !run.status) {
      throw new Error(`Workflow run ${id} is missing retention metadata; refusing to build a deletion plan.`);
    }
    if (!Number.isFinite(Date.parse(run.created_at))) {
      throw new Error(`Workflow run ${id} has an invalid creation time; refusing to build a deletion plan.`);
    }
    if (run.status !== 'completed') keepRuns.add(id);
    // Unverified or unread evidence cannot bound dependencies to one workflow:
    // QA/stable CI and unseen event issuers may refer to any run in this snapshot.
    if (uncertain || unknownRelease(run)) protect(run);
  }
  if (runs.some(unknownRelease)) releaseRetentionWarnings.push('Release workflow identity unavailable; matching records kept conservatively.');
  for (const run of groupBy(completedRuns, (item) => item.workflow_id).values()) {
    keepRuns.add(requireId(newest(run), 'Workflow run'));
    const successful = run.filter((item) => item.conclusion === 'success');
    if (successful.length) keepRuns.add(requireId(newest(successful), 'Workflow run'));
  }

  const protectedBranches = new Set([...CORE_BRANCHES, ...openPullBranches]);
  for (const run of groupBy(
    completedRuns.filter((item) => (item.workflow_name ?? item.name) === 'CI' && protectedBranches.has(item.head_branch)),
    (item) => `${item.workflow_id}\0${item.head_branch}`,
  ).values()) {
    keepRuns.add(requireId(newest(run), 'Workflow run'));
    const successful = run.filter((item) => item.conclusion === 'success');
    if (successful.length) keepRuns.add(requireId(newest(successful), 'Workflow run'));
  }

  const publishedTags = new Set(publishedReleaseTags);
  for (const run of groupBy(
    completedRuns.filter((item) => isRelease(item) && publishedTags.has(item.head_branch)),
    (item) => `${item.workflow_id}\0${item.head_branch}`,
  ).values()) {
    keepRuns.add(requireId(newest(run), 'Workflow run'));
    const successful = run.filter((item) => item.conclusion === 'success');
    if (successful.length) keepRuns.add(requireId(newest(successful), 'Workflow run'));
  }

  // Preserve recent workflow_dispatch Release runs on main (qa/canary/probe/stable evidence chain).
  for (const run of completedRuns) {
    if (!isRelease(run)) continue;
    if (run.head_branch !== 'main' || run.event !== 'workflow_dispatch') continue;
    if (nowMs - Date.parse(run.created_at) <= RELEASE_DISPATCH_RETENTION_MS) {
      protect(run);
    }
  }

  const deleteRuns = completedRuns.filter((run) => !keepRuns.has(String(run.id)));
  const keepArtifacts = [];
  const deleteArtifacts = [];
  const keepArtifactReasons = {
    missingAssociation: [],
    runMissingFromSnapshot: [],
    activeRun: [],
    retainedRun: [],
    releaseDependency: [],
  };
  const runsById = new Map(runs.map((run) => [String(run.id), run]));
  for (const artifact of artifacts) {
    const artifactId = requireId(artifact, 'Artifact');
    const runId = artifact.workflow_run?.id;
    if (runId === undefined || runId === null || String(runId) === '') {
      keepArtifacts.push(artifact);
      keepArtifactReasons.missingAssociation.push(artifactId);
      continue;
    }
    const associatedRunId = String(runId);
    const associatedRun = runsById.get(associatedRunId);
    if (!associatedRun) {
      keepArtifacts.push(artifact);
      keepArtifactReasons.runMissingFromSnapshot.push(artifactId);
    } else if (associatedRun.status !== 'completed') {
      keepArtifacts.push(artifact);
      keepArtifactReasons.activeRun.push(artifactId);
    } else if (protectedReleaseRuns.has(associatedRunId)) {
      keepArtifacts.push(artifact);
      keepArtifactReasons.releaseDependency.push(artifactId);
    } else if (!artifact.expired && keepRuns.has(associatedRunId)) {
      keepArtifacts.push(artifact);
      keepArtifactReasons.retainedRun.push(artifactId);
    } else {
      deleteArtifacts.push(artifact);
    }
  }
  for (const ids of Object.values(keepArtifactReasons)) {
    ids.sort((left, right) => left.localeCompare(right, undefined, { numeric: true }));
  }

  const cachesByRef = groupBy(caches, (cache) => {
    if (!cache.ref || !cache.last_accessed_at) {
      throw new Error('A cache is missing its ref or last access time; refusing to build a deletion plan.');
    }
    if (!Number.isFinite(Date.parse(cache.last_accessed_at))) {
      throw new Error(`Cache ${cache.id ?? '(unknown)'} has an invalid access time; refusing to build a deletion plan.`);
    }
    return cache.ref;
  });
  const keepCaches = [];
  const deleteCaches = [];
  for (const group of cachesByRef.values()) {
    const ordered = [...group].sort((left, right) =>
      Date.parse(right.last_accessed_at) - Date.parse(left.last_accessed_at));
    keepCaches.push(ordered[0]);
    deleteCaches.push(...ordered.slice(1));
  }
  for (const cache of caches) requireId(cache, 'Cache');

  return {
    keepRunIds: sortedIds(keepRuns),
    deleteRunIds: sortedIds(deleteRuns.map((item) => requireId(item, 'Workflow run'))),
    keepArtifactIds: sortedIds(keepArtifacts.map((item) => requireId(item, 'Artifact'))),
    deleteArtifactIds: sortedIds(deleteArtifacts.map((item) => requireId(item, 'Artifact'))),
    keepArtifactReasons,
    releaseRetentionWarnings,
    keepCacheIds: sortedIds(keepCaches.map((item) => requireId(item, 'Cache'))),
    deleteCacheIds: sortedIds(deleteCaches.map((item) => requireId(item, 'Cache'))),
  };
}

async function githubRequest(token, path, method = 'GET', accept = 'application/vnd.github+json') {
  const response = await fetch(`${API_ROOT}${path}`, {
    method,
    headers: {
      Accept: accept,
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
    },
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 500);
    throw new Error(`GitHub API ${method} ${path} failed (${response.status}): ${detail}`);
  }
  return response.status === 204 ? null : response.json();
}

async function listAll(token, path, property, request = githubRequest) {
  const items = [];
  const seen = new Set();
  let total;
  const separator = path.includes('?') ? '&' : '?';
  for (let page = 1; ; page += 1) {
    const response = await request(token, `${path}${separator}per_page=100&page=${page}`);
    const batch = Array.isArray(response) ? response : response[property];
    if (!Array.isArray(batch)) throw new Error(`GitHub API ${path} did not return ${property}.`);
    if (response.total_count !== undefined) {
      if (!Number.isSafeInteger(response.total_count) || response.total_count < 0 || (total !== undefined && total !== response.total_count)) throw new Error(`GitHub API ${path} inventory count changed or is invalid.`);
      total = response.total_count;
    }
    for (const item of batch) {
      const id = requireId(item, 'Inventory record');
      if (seen.has(id)) throw new Error(`GitHub API ${path} duplicate inventory record.`);
      seen.add(id);
    }
    items.push(...batch);
    if (batch.length < 100) {
      if (total !== undefined && items.length !== total) throw new Error(`GitHub API ${path} incomplete inventory count.`);
      return items;
    }
  }
}

export async function snapshot(token, request = githubRequest) {
  const [runs, artifacts, caches, pulls, releases, releaseWorkflow] = await Promise.all([
    listAll(token, `/repos/${REPOSITORY}/actions/runs`, 'workflow_runs', request),
    listAll(token, `/repos/${REPOSITORY}/actions/artifacts`, 'artifacts', request),
    listAll(token, `/repos/${REPOSITORY}/actions/caches`, 'actions_caches', request),
    listAll(token, `/repos/${REPOSITORY}/pulls?state=open`, 'pulls', request),
    listAll(token, `/repos/${REPOSITORY}/releases`, 'releases', request),
    request(token, `/repos/${REPOSITORY}/actions/workflows/release.yml`),
  ]);
  const releaseCandidates = [];
  for (const release of releases.filter(item => item.name?.startsWith('orca-rc:') || (item.draft && /-canary\./.test(item.tag_name ?? '')))) {
    try {
      const state = JSON.parse(release.body);
      if (state.events?.length !== 0) throw new Error('candidate base is not immutable');
      const assets = await listAll(token, `/repos/${REPOSITORY}/releases/${release.id}/assets`, 'assets', request);
      for (const asset of validateEvidenceAssetInventory(release, assets)) {
        const event = await request(token, `/repos/${REPOSITORY}/releases/assets/${requireId(asset, 'Release asset')}`, 'GET', 'application/octet-stream');
        if (asset.name !== `e-${String(event.payload?.sequence).padStart(6, '0')}-${envelopeDigest(event)}.json`) throw new Error('evidence asset identity mismatch');
        state.events.push(event);
      }
      releaseCandidates.push({ release, state });
    } catch (error) {
      // A read/parse failure must never become an empty, apparently closed candidate.
      releaseCandidates.push({ release, error: `Candidate base or complete evidence assets could not be read: ${error.message}` });
    }
  }
  return {
    runs,
    artifacts,
    caches,
    releaseWorkflow,
    releaseCandidates,
    openPullBranches: pulls.map((pull) => pull.head?.ref).filter(Boolean),
    publishedReleaseTags: releases.filter((release) => !release.draft).map((release) => release.tag_name),
  };
}

function assertRuntime(env) {
  if (env.GITHUB_REPOSITORY !== REPOSITORY) {
    throw new Error(`This cleaner is restricted to ${REPOSITORY}.`);
  }
  if (!['schedule', 'workflow_dispatch'].includes(env.GITHUB_EVENT_NAME)) {
    throw new Error(`Refusing cleanup for event ${env.GITHUB_EVENT_NAME ?? '(missing)'}.`);
  }
  if (!env.ACTIONS_TOKEN) throw new Error('ACTIONS_TOKEN is required.');
  if (env.DRY_RUN !== 'true' && env.DRY_RUN !== 'false') {
    throw new Error('DRY_RUN must be the string "true" or "false".');
  }
}

export function formatSummary({ before, plan, deleted }) {
  const lines = [
    '## Actions retention',
    '',
    `- Workflow runs: ${before.runs.length} before; ${plan.keepRunIds.length} retained; ${deleted.runs.length} deleted.`,
    `- Actions artifacts: ${before.artifacts.length} before; ${plan.keepArtifactIds.length} retained; ${deleted.artifacts.length} deleted.`,
    `- Actions caches: ${before.caches.length} before; ${plan.keepCacheIds.length} retained; ${deleted.caches.length} deleted.`,
    `- Planned deletions: ${plan.deleteRunIds.length} runs, ${plan.deleteArtifactIds.length} artifacts, ${plan.deleteCacheIds.length} caches.`,
    '- GitHub Releases, tags, and release assets are not modified.',
  ];
  lines.push('', '### Release retention warnings', '', ...(plan.releaseRetentionWarnings.length ? plan.releaseRetentionWarnings.map(warning => `- ${warning}`) : ['- None']));
  lines.push('', '### Artifact retention reasons', '');
  for (const [reason, label] of Object.entries({
    missingAssociation: 'Artifact has no run association (kept conservatively)',
    runMissingFromSnapshot: 'Associated run is absent from this run snapshot (kept conservatively)',
    activeRun: 'Associated run is not completed (protected)',
    retainedRun: 'Associated completed run is retained by policy',
    releaseDependency: 'Release evidence or unresolved candidate dependency (kept conservatively)',
  })) {
    const ids = plan.keepArtifactReasons[reason];
    lines.push(`- ${label}: ${ids.length ? ids.join(', ') : 'None'}`);
  }
  for (const [label, ids] of Object.entries({
    'workflow runs': plan.keepRunIds,
    artifacts: plan.keepArtifactIds,
    caches: plan.keepCacheIds,
  })) {
    lines.push('', `### Retained ${label}`, '', ...(ids.length ? ids.map((id) => `- ${id}`) : ['- None']));
  }
  for (const [label, ids] of Object.entries(deleted)) {
    lines.push('', `### Deleted ${label}`, '', ...(ids.length ? ids.map((id) => `- ${id}`) : ['- None']));
  }
  return `${lines.join('\n')}\n`;
}

export async function main(env = process.env, request = githubRequest) {
  assertRuntime(env);
  const before = await snapshot(env.ACTIONS_TOKEN, request);
  let trustedKeys;
  try { trustedKeys = JSON.parse(env.RELEASE_TRUSTED_KEYS || 'null'); } catch { /* Unverified candidate dependencies stay protected. */ }
  const plan = planCleanup({ ...before, trustedKeys });
  for (const warning of plan.releaseRetentionWarnings) console.warn(warning);
  const dryRun = env.DRY_RUN === 'true';
  console.log(`Repository: ${REPOSITORY}`);
  console.log(`Mode: ${dryRun ? 'dry-run' : 'delete'}`);
  console.log(`Before: ${before.runs.length} runs, ${before.artifacts.length} artifacts, ${before.caches.length} caches.`);
  console.log(`Retained: ${plan.keepRunIds.length} runs, ${plan.keepArtifactIds.length} artifacts, ${plan.keepCacheIds.length} caches.`);
  console.log(`Planned deletions: ${plan.deleteRunIds.length} runs, ${plan.deleteArtifactIds.length} artifacts, ${plan.deleteCacheIds.length} caches.`);

  const deleted = { runs: [], artifacts: [], caches: [] };
  if (!dryRun) {
    for (const id of plan.deleteArtifactIds) {
      await request(env.ACTIONS_TOKEN, `/repos/${REPOSITORY}/actions/artifacts/${id}`, 'DELETE');
      deleted.artifacts.push(id);
      console.log(`Deleted artifact ${id}`);
    }
    for (const id of plan.deleteCacheIds) {
      await request(env.ACTIONS_TOKEN, `/repos/${REPOSITORY}/actions/caches/${id}`, 'DELETE');
      deleted.caches.push(id);
      console.log(`Deleted cache ${id}`);
    }
    for (const id of plan.deleteRunIds) {
      await request(env.ACTIONS_TOKEN, `/repos/${REPOSITORY}/actions/runs/${id}`, 'DELETE');
      deleted.runs.push(id);
      console.log(`Deleted workflow run ${id}`);
    }

    const after = await snapshot(env.ACTIONS_TOKEN, request);
    const remainingRuns = new Set(after.runs.map((run) => String(run.id)));
    const remainingArtifacts = new Set(after.artifacts.map((artifact) => String(artifact.id)));
    const remainingCaches = new Set(after.caches.map((cache) => String(cache.id)));
    const undeleted = [
      ...deleted.runs.filter((id) => remainingRuns.has(id)).map((id) => `run ${id}`),
      ...deleted.artifacts.filter((id) => remainingArtifacts.has(id)).map((id) => `artifact ${id}`),
      ...deleted.caches.filter((id) => remainingCaches.has(id)).map((id) => `cache ${id}`),
    ];
    if (undeleted.length) throw new Error(`Deleted records remain visible after cleanup: ${undeleted.join(', ')}`);
    console.log(`After: ${after.runs.length} runs, ${after.artifacts.length} artifacts, ${after.caches.length} caches.`);
  }

  if (env.GITHUB_STEP_SUMMARY) {
    await appendFile(env.GITHUB_STEP_SUMMARY, formatSummary({ before, plan, deleted }), 'utf8');
  }
  return { before, plan, deleted };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
