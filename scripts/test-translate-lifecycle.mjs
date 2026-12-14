// Real API -> ordinary manager -> AI -> store/database. Only model transport
// and selected filesystem waits are controlled; no copied production modules.
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { childEnvironment } from './loop/env.mjs'

const [phase, engine] = process.argv.slice(2)
const digest = bytes => createHash('sha256').update(bytes).digest('hex')
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done }); return { promise, resolve } }
const exists = file => fs.stat(file).then(() => true, error => { if (error.code === 'ENOENT') return false; throw error })
async function until(operation) {
  const deadline = Date.now() + 10000
  while (Date.now() < deadline) {
    const value = await operation()
    if (value) return value
    await new Promise(resolve => setTimeout(resolve, 5))
  }
  throw new Error('translation lifecycle boundary timed out')
}

if (!phase) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'pb-translate-lifecycle-'))
  let failed = 0
  try {
    for (const backend of ['sqlite', 'json']) {
      const env = childEnvironment({})
      Object.assign(env, { DSH_PAPER_WORKBENCH_DATA: path.join(root, backend), PB_DB_ENGINE: backend,
        PYTHONUTF8: '1', PB_FORCE_SYNTH_SAMPLE: '1', PADDLE_OCR_TOKEN: '' })
      const pids = []
      for (const stage of ['warm', 'cold', 'restart', 'recover']) {
        const result = spawnSync(process.execPath, [fileURLToPath(import.meta.url), stage, backend], {
          env, encoding: 'utf8', windowsHide: true, timeout: 60000,
        })
        process.stdout.write(result.stdout || '')
        process.stderr.write(result.stderr || '')
        if (result.status !== 0) { failed++; break }
        if (result.stdout.includes('SKIP sqlite unavailable')) break
        pids.push(JSON.parse(result.stdout.trim().split('\n').at(-1)).pid)
      }
      assert.equal(new Set(pids).size, pids.length, 'cold phases must use independent OS processes')
    }
  } finally {
    const target = path.resolve(root)
    assert.ok(target.startsWith(path.resolve(os.tmpdir()) + path.sep))
    await fs.rm(target, { recursive: true, force: true })
  }
  console.log(`TRANSLATE_LIFECYCLE failed=${failed}`)
  process.exitCode = failed ? 1 : 0
} else {
  const store = await import('../lib/store.js')
  const db = await import('../lib/db.js')
  const entry = await import('../lib/index.js')
  if (db.dbInfo().engine !== engine) {
    assert.equal(engine, 'sqlite')
    console.log('SKIP sqlite unavailable on this Node runtime; JSON exercised separately')
    process.exit(0)
  }
  const api = entry.createApi(), otherApi = entry.createApi()
  const manifest = path.join(store.DATA_ROOT, 'lifecycle-checks.json')
  let passed = 0, failed = 0
  const cases = []
  const check = async (name, operation) => {
    try { await operation(); passed++; console.log(`PASS ${engine}/${phase} ${name}`) }
    catch (error) { failed++; console.error(`FAIL ${engine}/${phase} ${name}: ${error.stack}`) }
  }
  let boundary = async () => {}, calls = [], aborts = 0
  entry.setAiRuntime({ agentDefaultModel: { currentSelection: () => ({ provider: 'synthetic', model: 'normal' }) },
    llm: { stream(options) { return (async function* () {
      const text = options.messages[0].content[0].text
      const ids = [...text.matchAll(/\{"id":"([^"]+)","text":/g)].map(match => match[1])
      assert.ok(ids.length, 'normal batch model prompt expected')
      calls.push(ids)
      await boundary(options.signal, ids)
      yield { type: 'text-delta', text: JSON.stringify(ids.map(id => ({ id, zh: '译文-' + id }))) }
      yield { type: 'finish', reason: { kind: 'stop' } }
    })() } } })
  async function signature(dir) {
    return Object.fromEntries(await Promise.all(['meta.json', 'paper.pdf', 'doc.json', 'notes.json'].map(async file => [file, digest(await fs.readFile(path.join(dir, file)))])))
  }
  async function seed(id) {
    await store.addPaper({ id, title: 'Synthetic ' + id, storage: 'copy' })
    await fs.writeFile(store.paperFile(id, 'paper.pdf'), '%PDF-1.4\nSynthetic ownership fixture ' + id + '\n%%EOF')
    const paragraphs = Array.from({ length: 3 }, (_, order) => ({ id: id + '-p' + order,
      hash: digest(id + '-' + order).slice(0, 16), text: 'Synthetic research paragraph ' + order,
      page: 1, order, section: 's' + order, kind: 'body' }))
    await store.writeDoc(id, { version: 1, pdf: {}, sections: paragraphs.map((p, i) => ({ id: p.section, title: 'Section ' + i })), paragraphs })
    await store.writeNotes(id, { text: 'Original note ' + id, highlights: [] })
    await store.saveStudyNote(id, { id: 'study', title: 'Original', markdown: 'Study ' + id })
    return { id, keys: paragraphs.map(p => p.hash), paragraphs, signature: await signature(store.paperDir(id)), study: await store.readStudyNotes(id) }
  }
  async function idleRemove(id) {
    return until(async () => {
      try { return await otherApi['library.remove']({ id }) }
      catch (error) { if (!/翻译任务.*运行/.test(error.message)) throw error }
    })
  }
  async function terminal(id, status = 'done') {
    return until(async () => { const job = (await api['translate.status']({ id })).job; return job?.status === status && job })
  }
  async function moved(c, removed, status) {
    assert.equal(await exists(store.paperDir(c.id)), false, 'successful move must leave no recreated directory')
    assert.deepEqual(await signature(removed.trashed), c.signature)
    assert.equal((await store.listPapers()).some(p => p.id === c.id), false)
    assert.equal(JSON.parse(await fs.readFile(path.join(removed.trashed, 'translate.job.json'), 'utf8')).status, status)
    assert.equal((await api['translate.status']({ id: c.id })).job, null, 'removed record cannot remain cached')
    assert.equal((await api['translate.status']({ id: c.jobId })).job, null)
    await assert.rejects(api['translate.start']({ id: c.id }), /论文不存在/)
    await assert.rejects(api['translate.resume']({ id: c.id }), /论文不存在|没有可继续/)
    await assert.rejects(api['translate.resume']({ jobId: c.jobId }), /论文不存在|没有可继续/)
    assert.equal(await exists(store.paperDir(c.id)), false)
    c.name = path.basename(removed.trashed)
    c.status = status
    cases.push(c)
  }
  async function restored(c) {
    assert.equal((await api['trash.restore']({ name: c.name })).restored, true)
    assert.deepEqual(await signature(store.paperDir(c.id)), c.signature)
    assert.deepEqual(await store.readStudyNotes(c.id), c.study)
    const job = (await api['translate.status']({ id: c.id })).job
    assert.equal(job.id, c.jobId)
    assert.equal(job.status, c.status)
    assert.equal(job.purpose, undefined, 'ordinary task must not acquire Chinese PDF ownership')
    return job
  }
  try {
    if (phase === 'warm') {
      const neighbor = await seed('neighbor')
      // Warm manager before injecting lazy job reads below.
      await api['translate.status']({})
      for (const stage of ['model', 'cache-flush', 'terminal-write']) await check('busy move rejected through ' + stage, async () => {
        const c = await seed('busy-' + stage), entered = deferred(), held = deferred()
        const originalRename = fs.rename
        const backend = await store.getDbBackend(), originalMerge = backend.transMerge
        backend.transMerge = async (...args) => {
          if (stage === 'cache-flush' && args[0] === c.id) { entered.resolve(); await held.promise }
          return originalMerge(...args)
        }
        boundary = async () => { if (stage === 'model') { entered.resolve(); await held.promise } }
        let blocked = false
        fs.rename = async (from, to) => {
          if (!blocked && stage === 'terminal-write' && to === store.paperFile(c.id, 'translate.job.json') && JSON.parse(await fs.readFile(from, 'utf8')).status === 'done') {
            blocked = true; entered.resolve(); await held.promise
          }
          return originalRename(from, to)
        }
        let removed, removalError
        try {
          c.jobId = (await api['translate.start']({ id: c.id, scope: 'all', concurrency: 1 })).job.id
          await entered.promise
          try { removed = await otherApi['library.remove']({ id: c.id }) } catch (error) { removalError = error }
        } finally { held.resolve(); fs.rename = originalRename; backend.transMerge = originalMerge; boundary = async () => {} }
        await terminal(c.id)
        if (removed) assert.equal(await exists(store.paperDir(c.id)), false, 'late persistence recreated removed paper')
        assert.match(removalError?.message || '', /翻译任务.*运行/)
        assert.deepEqual(await signature(store.paperDir(c.id)), c.signature)
        assert.deepEqual(Object.keys((await store.readTrans(c.id)).entries).sort(), c.keys.slice().sort())
        await moved(c, await idleRemove(c.id), 'done')
      })
      await check('terminal callback drains before removal succeeds', async () => {
        const c = await seed('terminal-callback'), held = deferred()
        const originalStat = fs.stat
        let intercepted = false, removal, settled = false, modelStarted = false
        boundary = async () => { modelStarted = true }
        fs.stat = async (file, ...args) => {
          if (modelStarted && !intercepted && file === store.paperFile(c.id, 'meta.json') &&
              (await api['translate.status']({ id: c.id })).job?.status === 'done') {
            intercepted = true; await held.promise
          }
          return originalStat(file, ...args)
        }
        try {
          c.jobId = (await api['translate.start']({ id: c.id })).job.id
          await until(() => intercepted)
          removal = otherApi['library.remove']({ id: c.id })
          void removal.then(() => { settled = true }, () => { settled = true })
          await new Promise(resolve => setTimeout(resolve, 20))
          assert.equal(settled, false, 'terminal callback must finish before removal settles')
          assert.equal(await exists(store.paperDir(c.id)), true)
        } finally { held.resolve(); fs.stat = originalStat; boundary = async () => {} }
        await moved(c, await removal, 'done')
      })
      await check('pause, move, restore and exact scoped continuation', async () => {
        const c = await seed('paused'), entered = deferred()
        boundary = async signal => {
          entered.resolve()
          await new Promise((resolve, reject) => {
            const abort = () => { aborts++; reject(Object.assign(new Error('Synthetic pause'), { name: 'AbortError' })) }
            if (signal.aborted) abort(); else signal.addEventListener('abort', abort, { once: true })
          })
        }
        c.jobId = (await api['translate.start']({ id: c.id, scope: 'section', sectionId: 's1', concurrency: 1 })).job.id
        await entered.promise
        assert.equal((await api['translate.pause']({ jobId: c.jobId })).job.status, 'paused')
        assert.equal(aborts, 1)
        boundary = async () => {}
        await moved(c, await idleRemove(c.id), 'paused')
        await restored(c)
        calls = []
        await api['translate.resume']({ jobId: c.jobId })
        await terminal(c.id)
        assert.deepEqual(calls.flat(), [c.paragraphs[1].id])
        assert.deepEqual(Object.keys((await store.readTrans(c.id)).entries), [c.keys[1]])
        cases.pop()
        await moved(c, await idleRemove(c.id), 'done')
      })
      await check('lazy cold-state lookup and removal share one boundary', async () => {
        const c = await seed('late-load'), entered = deferred(), held = deferred()
        c.jobId = 'tj-late-load'
        await store.writeJsonAtomic(store.paperFile(c.id, 'translate.job.json'), { id: c.jobId, paperId: c.id, status: 'running' })
        const originalRead = fs.readFile
        let intercepted = false
        fs.readFile = async (file, ...args) => {
          const bytes = await originalRead(file, ...args)
          if (!intercepted && file === store.paperFile(c.id, 'translate.job.json')) {
            intercepted = true; entered.resolve(); await held.promise
          }
          return bytes
        }
        let lookup, removal
        try {
          lookup = api['translate.status']({ id: c.id })
          await entered.promise
          removal = otherApi['library.remove']({ id: c.id })
          await new Promise(resolve => setTimeout(resolve, 20))
        } finally { held.resolve(); fs.readFile = originalRead }
        await lookup
        await moved(c, await removal, 'paused')
      })
      await check('completed move and replaced job IDs cannot revive older generations', async () => {
        const c = await seed('completed')
        const previous = (await api['translate.start']({ id: c.id, keys: [c.keys[0]] })).job.id
        await terminal(c.id)
        await until(async () => {
          c.jobId = (await api['translate.start']({ id: c.id, keys: [c.keys[1]] })).job.id
          return c.jobId !== previous
        })
        await terminal(c.id)
        assert.equal((await api['translate.status']({ id: previous })).job, null)
        await moved(c, await idleRemove(c.id), 'done')
        await assert.rejects(api['translate.resume']({ jobId: previous }), /没有可继续/)
        assert.equal(await exists(store.paperDir(c.id)), false)
        cases.pop()
        await restored(c)
        await assert.rejects(api['translate.resume']({ jobId: previous }), /没有可继续/)
        assert.deepEqual(Object.keys((await store.readTrans(c.id)).entries).sort(), c.keys.slice(0, 2).sort())
        await moved(c, await idleRemove(c.id), 'done')
      })
      await check('remove/start race cannot start an absent paper', async () => {
        const c = await seed('remove-start')
        const outcomes = await Promise.allSettled([api['library.remove']({ id: c.id }), otherApi['translate.start']({ id: c.id })])
        if (outcomes[0].status === 'fulfilled') {
          assert.equal(outcomes[1].status, 'rejected')
          assert.match(outcomes[1].reason.message, /论文不存在/)
          assert.equal(await exists(store.paperDir(c.id)), false)
        } else {
          assert.match(outcomes[0].reason.message, /翻译任务.*运行/)
          assert.equal(outcomes[1].status, 'fulfilled')
          await terminal(c.id)
          c.jobId = outcomes[1].value.job.id
          await moved(c, await idleRemove(c.id), 'done')
        }
      })
      await check('neighbor bytes, study notes and translation ownership unchanged', async () => {
        assert.deepEqual(await signature(store.paperDir(neighbor.id)), neighbor.signature)
        assert.deepEqual(await store.readStudyNotes(neighbor.id), neighbor.study)
        assert.equal(Object.keys((await store.readTrans(neighbor.id)).entries).length, 0)
        assert.equal((await api['translate.status']({ id: neighbor.id })).job, null)
      })
      await fs.writeFile(manifest, JSON.stringify(cases))
    } else if (phase === 'cold') {
      for (const c of JSON.parse(await fs.readFile(manifest, 'utf8'))) await check('cold restore ' + c.id, async () => {
        assert.equal(await exists(store.paperDir(c.id)), false)
        await restored(c)
        if (c.status === 'done') {
          const trans = (await store.readTrans(c.id)).entries
          const selected = c.id === 'paused' ? [1] : c.id === 'completed' ? [0, 1] : [0, 1, 2]
          for (const i of selected) assert.equal(trans[c.keys[i]]?.zh, '译文-' + c.paragraphs[i].id)
        }
      })
      await check('real restore conflict preserves both sides', async () => {
        const c = await seed('conflict'), removed = await api['library.remove']({ id: c.id })
        await fs.mkdir(store.paperDir(c.id))
        await fs.writeFile(store.paperFile(c.id, 'foreign.txt'), 'preserve foreign target')
        await assert.rejects(api['trash.restore']({ name: path.basename(removed.trashed) }), /已存在/)
        assert.equal(await fs.readFile(store.paperFile(c.id, 'foreign.txt'), 'utf8'), 'preserve foreign target')
        assert.deepEqual(await signature(removed.trashed), c.signature)
      })
    } else if (phase === 'restart') {
      const c = await seed('cold-running'), entered = deferred()
      boundary = async () => { entered.resolve(); await new Promise(() => {}) }
      c.jobId = (await api['translate.start']({ id: c.id, scope: 'section', sectionId: 's1', concurrency: 1 })).job.id
      await entered.promise
      // Exit with a genuine in-flight request and a durable running checkpoint.
      assert.equal((await store.readJson(store.paperFile(c.id, 'translate.job.json'))).status, 'running')
      await fs.writeFile(manifest, JSON.stringify(c))
      passed++
    } else if (phase === 'recover') await check('cold running becomes paused, move/restore/resume preserves scope', async () => {
      const c = JSON.parse(await fs.readFile(manifest, 'utf8'))
      assert.equal((await api['translate.status']({ id: c.id })).job.status, 'paused')
      await moved(c, await idleRemove(c.id), 'paused')
      await restored(c)
      await api['translate.resume']({ id: c.id })
      await terminal(c.id)
      assert.deepEqual(calls.flat(), [c.paragraphs[1].id])
      assert.deepEqual(Object.keys((await store.readTrans(c.id)).entries), [c.keys[1]])
      await moved(c, await idleRemove(c.id), 'done')
    })
  } finally { await store.closeDb() }
  console.log(JSON.stringify({ engine, phase, pid: process.pid, passed, failed }))
  process.exit(failed ? 1 : 0)
}
