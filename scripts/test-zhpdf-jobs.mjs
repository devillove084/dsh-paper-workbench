import assert from 'node:assert/strict'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test, { after } from 'node:test'
import { createZhPdf } from '../lib/zhpdf.js'
import { createTranslateJobManager } from '../lib/translate-jobs.js'
import { createZhPdfJobManager } from '../lib/zhpdf-jobs.js'
import { checkZhPdfStartupPause } from './fixtures/zhpdf-startup-pause.mjs'

checkZhPdfStartupPause(test)

const root = await fs.mkdtemp(path.join(os.tmpdir(), 'pb-zhpdf-jobs-'))
const paperDir = id => path.join(root, 'papers', id)
const store = {
  PAPERS_DIR: path.join(root, 'papers'),
  assertId(id) {
    if (!/^[a-z0-9][a-z0-9._-]{0,79}$/.test(id)) throw new Error('非法的论文 id')
    return id
  },
  paperFile: (id, name) => path.join(paperDir(store.assertId(id)), name),
  async listPapers() { return (await fs.readdir(this.PAPERS_DIR)).map(id => ({ id })) },
  async resolvePdf(id) { return { path: this.paperFile(id, 'paper.pdf') } },
  async readTrans(id) {
    try { return JSON.parse(await fs.readFile(this.paperFile(id, 'trans.json'), 'utf8')) }
    catch (error) { if (error.code === 'ENOENT') return { entries: {} }; throw error }
  },
  async writeTrans(id, value) { await this.writeJsonAtomic(this.paperFile(id, 'trans.json'), value) },
  async writeJsonAtomic(file, value) {
    const tmp = file + '.tmp-' + Math.random().toString(36).slice(2)
    await fs.writeFile(tmp, JSON.stringify(value))
    await fs.rename(tmp, file)
  },
  async getConfig() { return { ai: { concurrency: 1 } } },
}
const docs = new Map()
const doc = { async getDoc(id) { return { doc: docs.get(id) } } }
const calls = []
const pdf = {
  async callTool(command, payload) {
    assert.equal(command, 'zhpdf')
    calls.push(payload)
    await fs.writeFile(payload.out, 'complete-pdf')
    return { ok: true, blocks: payload.pages.flatMap(page => page.blocks).length, skipped: 0, pages: 1 }
  },
}

async function paper(id, entries = {}) {
  await fs.mkdir(paperDir(id), { recursive: true })
  await fs.writeFile(store.paperFile(id, 'paper.pdf'), 'source-pdf')
  const value = {
    revision: 'revision-1',
    sections: [{ id: 's1', hash: 'title1', title: 'Introduction', page: 1 }],
    paragraphs: [{ id: 'p1', hash: 'body1', kind: 'body', text: 'A paragraph.', page: 1, bbox: [10, 20, 100, 40] }],
  }
  docs.set(id, value)
  await fs.writeFile(store.paperFile(id, 'doc.json'), JSON.stringify(value))
  await store.writeTrans(id, { entries })
}

function makeAi({ gate = null } = {}) {
  const requests = []
  let notifyStarted
  const started = new Promise(resolve => { notifyStarted = resolve })
  return {
    requests,
    started,
    async *translate(body, { signal }) {
      requests.push({ ...body })
      notifyStarted()
      yield { event: 'start', data: { total: body.keys.length, model: 'fake/model' } }
      if (gate && !signal.aborted) await Promise.race([gate, new Promise(resolve => signal.addEventListener('abort', resolve, { once: true }))])
      if (signal.aborted) return
      const trans = await store.readTrans(body.id)
      for (const key of body.keys) {
        trans.entries[key] = { zh: key.startsWith('t:') ? '引言' : '一段正文。' }
        yield { event: 'done', data: { key, text: trans.entries[key].zh, model: 'fake/model' } }
      }
      await store.writeTrans(body.id, trans)
      yield { event: 'end', data: { ok: true, failed: 0 } }
    },
  }
}

function manager(ai = makeAi()) {
  const translation = createTranslateJobManager({ ai, store })
  const zhpdf = createZhPdf({ store, pdf })
  const jobs = createZhPdfJobManager({ store, doc, zhpdf, translateJobs: translation })
  return { jobs, translation, ai, zhpdf }
}

async function waitFor(jobs, id, predicate) {
  const deadline = Date.now() + 5000
  let value
  while (Date.now() < deadline) {
    value = await jobs.status(id)
    if (predicate(value)) return value
    await new Promise(resolve => setTimeout(resolve, 10))
  }
  assert.fail('等待中文版任务状态超时 ' + JSON.stringify(value))
}

after(async () => { await fs.rm(root, { recursive: true, force: true }) })

test('目录标题与正文分别计算覆盖，后台补齐并发布', async () => {
  await paper('coverage')
  const { jobs, ai, zhpdf } = manager()
  const check = await zhpdf.inspect('coverage', docs.get('coverage'))
  assert.deepEqual(new Set(check.missingKeys), new Set(['body1', 't:title1']))
  assert.equal(check.targetCount, 2)
  assert.equal(check.missingTitleCount, 1)
  const started = await jobs.prepare('coverage')
  assert.equal(started.status, 'running')
  const result = await waitFor(jobs, 'coverage', value => value.status === 'done')
  assert.equal(result.phase, 'done')
  assert.equal(result.missingCount, 0)
  assert.equal(result.model, 'fake/model')
  assert.equal(ai.requests.length, 1)
  assert.equal(ai.requests[0].titles, true)
  assert.deepEqual(new Set(ai.requests[0].keys), new Set(['body1', 't:title1']))
  assert.equal((await zhpdf.status('coverage')).stale, false)
})

test('重复请求复用任务，AI 已启动后暂停不发布，继续后完成', { timeout: 5000 }, async () => {
  await paper('pause')
  let release
  const gate = new Promise(resolve => { release = resolve })
  const { jobs, ai } = manager(makeAi({ gate }))
  const first = await jobs.prepare('pause')
  const again = await jobs.prepare('pause')
  assert.equal(first.id, again.id)
  await waitFor(jobs, 'pause', value => value.phase === 'translating')
  // 外层 translating 仍可能在等待 glossary I/O，不能用它证明 AI 已经启动。
  await ai.started
  assert.equal(ai.requests.length, 1)
  await jobs.pause('pause')
  assert.equal((await jobs.status('pause')).status, 'paused')
  assert.equal(ai.requests.length, 1)
  for (const file of ['zhpdf.job.json', 'translate.job.json']) {
    assert.equal(JSON.parse(await fs.readFile(store.paperFile('pause', file), 'utf8')).status, 'paused')
  }
  await assert.rejects(fs.stat(store.paperFile('pause', 'paper-zh.pdf')), { code: 'ENOENT' })
  release()
  await jobs.resume('pause')
  const done = await waitFor(jobs, 'pause', value => value.status === 'done')
  assert.equal(done.missingCount, 0)
  assert.equal(await fs.readFile(store.paperFile('pause', 'paper-zh.pdf'), 'utf8'), 'complete-pdf')
  assert.equal(ai.requests.length, 2, JSON.stringify(ai.requests))
})

test('glossary I/O 中 AI 尚未启动时暂停，继续只请求一次并完整发布', { timeout: 5000 }, async () => {
  const id = 'pre-ai-pause'
  await paper(id)
  let enteredRead, releaseRead, savedPause, savedDone
  const reading = new Promise(resolve => { enteredRead = resolve })
  const heldRead = new Promise(resolve => { releaseRead = resolve })
  const pauseSaved = new Promise(resolve => { savedPause = resolve })
  const doneSaved = new Promise(resolve => { savedDone = resolve })
  let held = false
  const ai = makeAi()
  const translation = createTranslateJobManager({ ai, store: {
    ...store,
    async readTrans(paperId) {
      // 仅持有本任务首次 glossary 读取；恢复及实际读写仍走同一临时文件 store。
      if (paperId === id && !held) {
        held = true
        enteredRead()
        await heldRead
      }
      return store.readTrans(paperId)
    },
  } })
  const zhpdf = createZhPdf({ store, pdf })
  const jobs = createZhPdfJobManager({ store: {
    ...store,
    async writeJsonAtomic(file, value) {
      await store.writeJsonAtomic(file, value)
      if (file !== store.paperFile(id, 'zhpdf.job.json')) return
      if (value.status === 'paused') savedPause()
      if (value.status === 'done') savedDone()
    },
  }, doc, zhpdf, translateJobs: translation })
  const buildsBefore = calls.length
  try {
    const first = await jobs.prepare(id)
    await reading
    await waitFor(jobs, id, value => value.phase === 'translating')
    assert.equal(ai.requests.length, 0)
    const pausing = jobs.pause(id)
    // 外层 abort 后的真实 paused 写盘作为 barrier，不靠延时猜 pause 已被处理。
    await pauseSaved
    assert.equal(ai.requests.length, 0)
    releaseRead()
    const paused = await pausing
    assert.equal(paused.id, first.id)
    assert.equal(paused.status, 'paused')
    assert.equal(paused.missingCount, 2)
    assert.equal(ai.requests.length, 0)
    for (const file of ['zhpdf.job.json', 'translate.job.json']) {
      assert.equal(JSON.parse(await fs.readFile(store.paperFile(id, file), 'utf8')).status, 'paused')
    }
    assert.deepEqual((await store.readTrans(id)).entries, {})
    assert.equal(calls.length, buildsBefore)
    for (const file of ['paper-zh.pdf', 'paper-zh.json']) {
      await assert.rejects(fs.stat(store.paperFile(id, file)), { code: 'ENOENT' })
    }
    assert.equal((await jobs.resume(id)).id, first.id)
    const done = await waitFor(jobs, id, value => value.status === 'done')
    await doneSaved
    assert.equal(done.phase, 'done')
    assert.equal(done.missingCount, 0)
    assert.equal(ai.requests.length, 1, JSON.stringify(ai.requests))
    assert.equal(ai.requests[0].titles, true)
    assert.deepEqual(new Set(ai.requests[0].keys), new Set(['body1', 't:title1']))
    assert.deepEqual((await store.readTrans(id)).entries, { body1: { zh: '一段正文。' }, 't:title1': { zh: '引言' } })
    const persisted = JSON.parse(await fs.readFile(store.paperFile(id, 'zhpdf.job.json'), 'utf8'))
    assert.equal(persisted.status, 'done')
    assert.equal(persisted.phase, 'done')
    assert.equal(persisted.missingCount, 0)
    assert.equal(JSON.parse(await fs.readFile(store.paperFile(id, 'translate.job.json'), 'utf8')).status, 'done')
    assert.equal(calls.length, buildsBefore + 1)
    assert.equal(await fs.readFile(store.paperFile(id, 'paper-zh.pdf'), 'utf8'), 'complete-pdf')
    const published = await zhpdf.status(id)
    assert.equal(published.exists, true)
    assert.equal(published.stale, false)
    assert.equal(published.blocks, 1)
    assert.equal(published.pages, 1)
  } finally {
    releaseRead()
    await jobs.pause(id)
  }
})

test('已有其它翻译任务时等待其结束，再仅补缺失项', async () => {
  await paper('existing')
  let release
  const gate = new Promise(resolve => { release = resolve })
  const { jobs, ai, translation } = manager(makeAi({ gate }))
  const existing = await translation.startJob({ id: 'existing', keys: ['body1'] })
  const started = await jobs.prepare('existing')
  await waitFor(jobs, 'existing', value => value.translationJobId === existing.id)
  assert.equal(started.status, 'running')
  release()
  await waitFor(jobs, 'existing', value => value.status === 'done')
  assert.equal(ai.requests.length, 2)
  assert.deepEqual(ai.requests[1].keys, ['t:title1'])
})

test('暂停中文版不暂停用户独立启动的翻译，继续后仅补缺失标题', async () => {
  await paper('independent-pause')
  let release
  const gate = new Promise(resolve => { release = resolve })
  const { jobs, ai, translation } = manager(makeAi({ gate }))
  const existing = await translation.startJob({ id: 'independent-pause', keys: ['body1'] })
  await ai.started
  const first = await jobs.prepare('independent-pause')
  await waitFor(jobs, 'independent-pause', value => value.translationJobId === existing.id)
  await jobs.pause('independent-pause')
  assert.equal((await translation.status(existing.id)).status, 'running')
  release()
  for await (const frame of translation.stream(existing.id)) { assert.notEqual(frame.event, 'paused') }
  assert.equal((await translation.status(existing.id)).status, 'done')
  assert.equal((await store.readTrans('independent-pause')).entries.body1.zh, '一段正文。')
  assert.equal((await jobs.resume('independent-pause')).id, first.id)
  await waitFor(jobs, 'independent-pause', value => value.status === 'done')
  assert.deepEqual(ai.requests[1].keys, ['t:title1'])
})

test('源文件在补译期间变化时停止并保留旧文件', async () => {
  await paper('changed')
  await fs.writeFile(store.paperFile('changed', 'paper-zh.pdf'), 'old-pdf')
  let release
  const gate = new Promise(resolve => { release = resolve })
  const { jobs } = manager(makeAi({ gate }))
  await jobs.prepare('changed')
  await waitFor(jobs, 'changed', value => value.phase === 'translating')
  await fs.writeFile(store.paperFile('changed', 'paper.pdf'), 'changed-pdf')
  release()
  const result = await waitFor(jobs, 'changed', value => value.status === 'error')
  assert.match(result.error, /源|文档/)
  assert.equal(await fs.readFile(store.paperFile('changed', 'paper-zh.pdf'), 'utf8'), 'old-pdf')
})

test('进程重启后接续已持久化生成阶段', async () => {
  await paper('restart', { body1: { zh: '一段正文。' }, 't:title1': { zh: '引言' } })
  const first = manager()
  const inspected = await first.zhpdf.inspect('restart', docs.get('restart'))
  await store.writeJsonAtomic(store.paperFile('restart', 'zhpdf.job.json'), {
    version: 1, id: 'zj-restart', paperId: 'restart', purpose: 'zhpdf', status: 'running', phase: 'generating',
    sourceHash: inspected.sourceHash, docHash: inspected.docHash, createdAt: new Date().toISOString(),
  })
  const second = manager()
  await second.jobs.ready()
  const done = await waitFor(second.jobs, 'restart', value => value.status === 'done')
  assert.equal(done.id, 'zj-restart')
  assert.equal(await fs.readFile(store.paperFile('restart', 'paper-zh.pdf'), 'utf8'), 'complete-pdf')
})

test('jobs.clear 同步清除产物、zhpdf*.job.json 与内存记录，运行及终态写盘中拒绝清理', { timeout: 10000 }, async () => {
  await paper('clear-job', { body1: { zh: '一段正文。' }, 't:title1': { zh: '引言' } })
  let enteredDone, releaseDone
  const writingDone = new Promise(resolve => { enteredDone = resolve })
  const heldDone = new Promise(resolve => { releaseDone = resolve })
  const { zhpdf, translation } = manager()
  const jobs = createZhPdfJobManager({ store: {
    ...store,
    async writeJsonAtomic(file, value) {
      if (file === store.paperFile('clear-job', 'zhpdf.job.json') && value.status === 'done') {
        enteredDone()
        await heldDone
      }
      return store.writeJsonAtomic(file, value)
    },
  }, doc, zhpdf, translateJobs: translation })
  await jobs.prepare('clear-job')
  await writingDone
  const done = await waitFor(jobs, 'clear-job', value => value.status === 'done')
  assert.equal(done.status, 'done')
  assert.equal((await zhpdf.status('clear-job')).exists, true)

  try {
    await assert.rejects(() => jobs.clear('clear-job'), /正在运行/)
    assert.equal(JSON.parse(await fs.readFile(store.paperFile('clear-job', 'zhpdf.job.json'), 'utf8')).status, 'running')
    assert.equal(await fs.readFile(store.paperFile('clear-job', 'paper-zh.pdf'), 'utf8'), 'complete-pdf')
  } finally {
    releaseDone()
  }
  const idleDeadline = Date.now() + 5000
  while (true) {
    try {
      await jobs.withIdle('clear-job', async () => {})
      break
    } catch (error) {
      if (!/正在运行/.test(error.message) || Date.now() >= idleDeadline) throw error
      await new Promise(resolve => setTimeout(resolve, 10))
    }
  }
  assert.equal(JSON.parse(await fs.readFile(store.paperFile('clear-job', 'zhpdf.job.json'), 'utf8')).status, 'done')
  await jobs.clear('clear-job')
  assert.equal((await zhpdf.status('clear-job')).exists, false)
  assert.equal(await jobs.status('clear-job'), null)
  await assert.rejects(fs.stat(store.paperFile('clear-job', 'zhpdf.job.json')), { code: 'ENOENT' })
  // 新建管理器实例也不应读到残留任务记录
  assert.equal(await manager().jobs.status('clear-job'), null)

  // 运行中任务调用 clear 应被 withIdle 拒绝
  await paper('clear-busy')
  let releaseBusy
  const gateBusy = new Promise(resolve => { releaseBusy = resolve })
  const busyMgr = manager(makeAi({ gate: gateBusy }))
  try {
    await busyMgr.jobs.prepare('clear-busy')
    await waitFor(busyMgr.jobs, 'clear-busy', value => value.phase === 'translating')
    await assert.rejects(() => busyMgr.jobs.clear('clear-busy'), /正在运行/)
  } finally {
    releaseBusy()
    await busyMgr.jobs.pause('clear-busy').catch(() => {})
  }
})
