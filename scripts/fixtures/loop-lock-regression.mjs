import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { test, mock } from 'node:test'
import { claimIssue, emptyState, withLock } from '../loop/v4.mjs'
import { childEnvironment } from '../loop/env.mjs'

const worker = fileURLToPath(new URL('./loop-lock-worker.mjs', import.meta.url))
function fixture(t, stale = true) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'loop-lock-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  fs.writeFileSync(path.join(dir, 'state.json'), JSON.stringify(emptyState()))
  if (stale) fs.writeFileSync(path.join(dir, 'lock.json'), JSON.stringify({ pid: 0, at: 'stale fixture' }))
  return dir
}
function run(dir, ...args) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [worker, dir, ...args], { env: childEnvironment({}), windowsHide: true })
    let out = '', err = ''
    const timer = setTimeout(() => { child.kill(); reject(new Error(`Worker timeout: ${err}`)) }, 15000)
    child.stdout.on('data', data => { out += data })
    child.stderr.on('data', data => { err += data })
    child.on('error', reject)
    child.on('close', code => {
      clearTimeout(timer)
      if (code !== 0) reject(new Error(`Worker exit ${code}: ${err}`))
      else { try { resolve(JSON.parse(out)) } catch (error) { reject(error) } }
    })
  })
}
function cold(dir) {
  const result = spawnSync(process.execPath, [worker, dir, 'read'], { env: childEnvironment({}), windowsHide: true, encoding: 'utf8', timeout: 15000 })
  assert.equal(result.status, 0, result.stderr)
  return JSON.parse(result.stdout)
}
for (const same of [false, true]) {
  test(`independent stale-lock contenders preserve ${same ? 'same-issue exclusion' : 'both different-issue claims'} on cold read`, async t => {
    const dir = fixture(t)
    const result = await Promise.all([run(dir, 'race', 'A', '41'), run(dir, 'race', 'B', same ? '41' : '42')])
    assert.equal(fs.existsSync(path.join(dir, 'replacement-removed')), false, 'a stale observation must never delete the new owner lock')
    assert.equal(result.filter(item => item.ok).length, same ? 1 : 2)
    if (same) assert.match(result[1].error, /already claimed/)
    assert.ok(result[1].blocked > 0, 'the contender must be refused while A owns the lock')
    const saved = cold(dir)
    assert.deepEqual(Object.keys(saved.claims).sort(), same ? ['41'] : ['41', '42'])
    assert.equal(saved.claims['41'].roundId, 'round-A')
    if (!same) assert.equal(saved.claims['42'].roundId, 'round-B')
  })
}
test('independent recoverers contend for the recovery gate before either deletes the stale lock', async t => {
  const dir = fixture(t)
  const result = await Promise.all([run(dir, 'gate-race', 'A', '41'), run(dir, 'gate-race', 'B', '42')])
  assert.ok(result.every(item => item.ok))
  assert.ok(result[1].blocked > 0)
  assert.equal(fs.existsSync(path.join(dir, 'replacement-removed')), false)
  assert.deepEqual(Object.keys(cold(dir).claims).sort(), ['41', '42'])
})
test('sequential and single-process stale recovery controls persist through a new reader', async t => {
  for (const stale of [false, true]) {
    const dir = fixture(t, stale)
    await run(dir, 'claim', 'A', '41')
    await run(dir, 'claim', 'B', '42')
    assert.deepEqual(Object.keys(cold(dir).claims).sort(), ['41', '42'])
  }
})
test('a real live owner is protected, and retry succeeds after it releases', async t => {
  const dir = fixture(t, false)
  const holder = run(dir, 'hold')
  try {
    const until = Date.now() + 10000
    while (!fs.existsSync(path.join(dir, 'held'))) {
      assert.ok(Date.now() < until, 'holder started')
      await new Promise(resolve => setTimeout(resolve, 5))
    }
    const bytes = fs.readFileSync(path.join(dir, 'lock.json'), 'utf8')
    assert.throws(() => claimIssue(dir, { issue: 41, roundId: 'r' }), /live PID/)
    assert.equal(fs.readFileSync(path.join(dir, 'lock.json'), 'utf8'), bytes)
  } finally { fs.writeFileSync(path.join(dir, 'release'), ''); await holder }
  assert.equal((await run(dir, 'claim')).ok, true)
  assert.deepEqual(Object.keys(cold(dir).claims), ['41'])
})
test('invalid locks and occupied recovery gates fail closed without modifying state', t => {
  const dir = fixture(t)
  const state = fs.readFileSync(path.join(dir, 'state.json'), 'utf8')
  fs.mkdirSync(path.join(dir, 'lock.json.recovery'))
  assert.throws(() => claimIssue(dir, { issue: 41, roundId: 'r' }), /recovery in progress/)
  assert.equal(fs.readFileSync(path.join(dir, 'state.json'), 'utf8'), state)
  fs.rmdirSync(path.join(dir, 'lock.json.recovery'))
  fs.writeFileSync(path.join(dir, 'lock.json'), '{')
  assert.throws(() => claimIssue(dir, { issue: 41, roundId: 'r' }), /locked/)
  assert.equal(fs.readFileSync(path.join(dir, 'lock.json'), 'utf8'), '{')
  assert.equal(fs.readFileSync(path.join(dir, 'state.json'), 'utf8'), state)
})
test('recovery unlink errors preserve the stale file, release the gate, and allow retry', t => {
  const dir = fixture(t)
  const unlink = fs.unlinkSync.bind(fs)
  const patch = mock.method(fs, 'unlinkSync', file => {
    if (file === path.join(dir, 'lock.json')) throw Object.assign(new Error('test unlink denied'), { code: 'EACCES' })
    return unlink(file)
  })
  try { assert.throws(() => claimIssue(dir, { issue: 41, roundId: 'r' }), /test unlink denied/) }
  finally { patch.mock.restore() }
  assert.equal(fs.existsSync(path.join(dir, 'lock.json.recovery')), false)
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'lock.json'), 'utf8')).pid, 0)
  assert.equal(claimIssue(dir, { issue: 41, roundId: 'r' }).ok, true)
})
test('state read, callback and commit errors release the primary lock without reporting success', t => {
  const dir = fixture(t, false)
  fs.writeFileSync(path.join(dir, 'state.json'), '{')
  assert.throws(() => claimIssue(dir, { issue: 41, roundId: 'r' }))
  assert.equal(fs.existsSync(path.join(dir, 'lock.json')), false)
  fs.writeFileSync(path.join(dir, 'state.json'), JSON.stringify(emptyState()))
  assert.throws(() => withLock(dir, () => { throw new Error('test callback failed') }), /test callback failed/)
  const rename = mock.method(fs, 'renameSync', () => { throw new Error('test commit failed') })
  try { assert.throws(() => claimIssue(dir, { issue: 41, roundId: 'r' }), /test commit failed/) }
  finally { rename.mock.restore() }
  assert.equal(fs.existsSync(path.join(dir, 'lock.json')), false)
  assert.deepEqual(cold(dir).claims, {})
})
