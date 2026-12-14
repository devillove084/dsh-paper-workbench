import { createHash } from 'node:crypto'

export const PROJECT = 'github:qianxi-00/dsh-paper-workbench'
export const REPO = 'qianxi-00/dsh-paper-workbench'
export const REPO_ID = '0fb1cf81-9fa3-4b3a-b6f3-caf6af841f6f'
export const RELEASE_PROTOCOL = 'orca-release/v1'
export const CORE_BRANCHES = new Set(['dev', 'test', 'prod', 'main'])
export const LOOP_BRANCH_PREFIXES = ['agent/', 'qianxi-00/loop-']
export const ROLES = ['leader', 'open-a', 'open-b', 'close-dev', 'close-qa', 'close-release']
export const ROLE_BOTS = {
  leader: { id: 'a48e792a-ea6e-4e95-b1df-94d41693a724', name: 'leader' },
  'open-a': { id: 'f933d449-c7ac-4dea-9a15-13f5fa76f682', name: 'open-a' },
  'open-b': { id: '27c9d588-01f7-4e4f-849a-60d176babe0f', name: 'open-b' },
  'close-dev': { id: 'cffc9f8c-1bf2-49b7-944a-3e95f91a6a47', name: 'close' },
  'close-qa': { id: 'a322e28f-d6c6-4f60-b2ed-ca4d9dc70b2a', name: 'close-qa' },
  'close-release': { id: '9e1d7b00-520f-4b43-81c3-10fcbdd271ba', name: 'close-release' },
}
export const AUTOMATIONS = {
  Open: 'fa4aaefb-1cdf-44d3-ac9a-1aecdf165e2f',
  Close: '829dcef9-488b-4e54-95d4-63b7e03112a7',
}
export const EXECUTION_DEFAULTS = Object.freeze({
  agent: 'codex',
  model: 'xingchiapi/gpt-6.3-astra',
  effort: 'ultra',
  maxConcurrency: 6,
  upstreamConcurrencyLimit: 10,
  checkpointTurnThreshold: 70,
  allowNestedSubagents: false,
})
export const CLAIM_ELIGIBILITY_QUERY = 'query LoopClaimEligibility($issue:Int!,$cursor:String){repository(owner:"qianxi-00",name:"dsh-paper-workbench"){nameWithOwner issue(number:$issue){number state url labels(first:100){totalCount nodes{name} pageInfo{hasNextPage endCursor}} closedByPullRequestsReferences(first:100,includeClosedPrs:false,after:$cursor){totalCount nodes{number state url headRefOid repository{nameWithOwner}} pageInfo{hasNextPage endCursor}}}}}'
export const REQUIRED_CHECKS = ['ubuntu-latest', 'windows-latest', 'macos-latest'].flatMap(os => ['20', '22'].map(n => `${os} / Node ${n}`))
export const PROMOTION_PRS = {
  'promote-test-pr': { headRef: 'dev', baseRef: 'test', stage: 'DEV_MERGED' },
  'promote-prod-pr': { headRef: 'test', baseRef: 'prod', stage: 'CANDIDATE_QA_PASS' },
  'promote-main-pr': { headRef: 'prod', baseRef: 'main', stage: 'PROD_READY' },
}
export const GITHUB_BODY_LIMIT = 65536

export function need(condition, message) { if (!condition) throw new Error(message) }
export function gitHubBody(op) { return `${op.body}\n\n${op.marker}` }
export function assertGitHubBody(op) {
  const length = gitHubBody(op).length
  need(length <= GITHUB_BODY_LIMIT, `GitHub 正文长度 ${length} 超过上限 ${GITHUB_BODY_LIMIT} 字符（含 marker）`)
  return length
}
export function sha(value) { need(/^[a-f0-9]{40}$/.test(value || ''), 'Invalid SHA/tree'); return value }
function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`
  return JSON.stringify(value)
}
export function digest(value) { return createHash('sha256').update(canonical(value)).digest('hex') }

export function releaseDispatchIdentity(input) {
  const allowed = new Set(['schemaVersion', 'protocol', 'operationId', 'phase', 'ref', 'candidate', 'qaRun', 'canaryNumber', 'operationKey', 'marker'])
  need(input && Object.keys(input).every(key => allowed.has(key)), 'Unknown release dispatch field')
  need(['operationId', 'phase', 'ref'].every(key => typeof input[key] === 'string') && ['candidate', 'qaRun', 'canaryNumber'].every(key => input[key] === undefined || typeof input[key] === 'string'), 'Release dispatch tuple fields must be strings')
  const tuple = {
    operationId: input?.operationId,
    phase: input?.phase,
    ref: input?.ref,
    candidate: input?.candidate || '',
    qaRun: input?.qaRun || '',
    canaryNumber: input?.canaryNumber || '',
  }
  need(/^[a-f0-9]{64}$/.test(tuple.operationId || '') && /^[a-f0-9]{40}$/.test(tuple.ref || ''), 'Invalid release dispatch operation/ref identity')
  need(['qa', 'canary', 'probe', 'stable', 'verify-close', 'rollback'].includes(tuple.phase), 'Invalid release dispatch phase')
  if (tuple.phase === 'qa') need(!tuple.candidate && !tuple.qaRun && !tuple.canaryNumber, 'QA dispatch inputs conflict')
  else if (tuple.phase === 'canary') need(!tuple.candidate && /^[1-9]\d*$/.test(tuple.qaRun) && /^(0|[1-9]\d*)$/.test(tuple.canaryNumber), 'Canary dispatch inputs conflict')
  else need(/^\d+\.\d+\.\d+-canary\.(0|[1-9]\d*)$/.test(tuple.candidate) && !tuple.qaRun && !tuple.canaryNumber, 'Candidate dispatch inputs conflict')
  const operationKey = digest({ protocol: RELEASE_PROTOCOL, ...tuple })
  const marker = `${RELEASE_PROTOCOL}:${operationKey}`
  need(input.schemaVersion === undefined || input.schemaVersion === 1, 'Unsupported release dispatch schema')
  need(input.protocol === undefined || input.protocol === RELEASE_PROTOCOL, 'Unsupported release dispatch protocol')
  need(input.operationKey === undefined || input.operationKey === operationKey, 'Release dispatch key mismatch')
  need(input.marker === undefined || input.marker === marker, 'Release dispatch marker mismatch')
  return { schemaVersion: 1, protocol: RELEASE_PROTOCOL, ...tuple, operationKey, marker }
}

export async function releaseGate(state, context) {
  const { validateReleaseEnvelope } = await import('../release-candidate.mjs')
  need(typeof validateReleaseEnvelope === 'function', 'Canonical release validator missing')
  return validateReleaseEnvelope(state, context)
}
