import assert from 'node:assert/strict'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { createTranslateJobManager } from '../../lib/translate-jobs.js'
import { createZhPdfJobManager } from '../../lib/zhpdf-jobs.js'
import { createZhPdf } from '../../lib/zhpdf.js'
import { childEnvironment } from '../loop/env.mjs'

const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r }); return { promise, resolve } }
async function until(read, predicate) {
  const deadline = Date.now() + 5000
  for (;;) {
    const value = await read()
    if (predicate(value)) return value
    assert.ok(Date.now() < deadline, 'task did not settle: ' + JSON.stringify(value))
    await new Promise(resolve => setTimeout(resolve, 5))
  }
}

export function checkZhPdfStartupPause(test) {
  for (const window of ['config', 'checkpoint', 'resume-checkpoint', 'extra-config']) {
    for (let repeat = 0; repeat < 2; repeat++) test(`owned translation pause during ${window}, repetition ${repeat + 1}`, { timeout: 15000 }, async () => {
      const root = await fs.mkdtemp(path.join(os.tmpdir(), 'pb-owned-startup-'))
      process.env.DSH_PAPER_WORKBENCH_DATA = root
      process.env.PYTHONUTF8 = '1'
      process.env.PB_FORCE_SYNTH_SAMPLE = '1'
      process.env.PADDLE_OCR_TOKEN = ''
      // A distinct module instance keeps each synthetic library isolated.
      const store = await import(new URL(`../../lib/store.js?startup=${window}-${repeat}`, import.meta.url))
      const entered = deferred(), release = deferred(), modelRelease = deferred(), modelStarted = deferred()
      let aborted = deferred()
      const NativeController = globalThis.AbortController
      globalThis.AbortController = class extends NativeController {
        abort(reason) { aborted.resolve(); return super.abort(reason) }
      }
      let jobs, translation, held = false, armed = window !== 'resume-checkpoint', requests = 0, builds = 0
      let starting = 0
      const signals = []
      try {
        const { meta } = await store.addPaper({ title: 'Synthetic startup pause', storage: 'copy' })
        const id = meta.id
        const document = { revision: 'synthetic-1', sections: [], paragraphs: [{ id: 'p1', hash: 'body1', text: 'Synthetic paragraph.', kind: 'body', page: 1, bbox: [10, 20, 100, 40] }] }
        await fs.writeFile(store.paperFile(id, 'paper.pdf'), 'synthetic-source')
        await store.writeDoc(id, document)
        await store.writeTrans(id, { entries: {} })
        const hold = async () => { held = true; entered.resolve(); await release.promise }
        const wrapped = { ...store,
          async getConfig() {
            if (armed && !held && (window === 'config' || window === 'extra-config' && starting === 2)) await hold()
            return store.getConfig()
          },
          async writeJsonAtomic(file, value) {
            if (armed && !held && window.includes('checkpoint') && file === store.paperFile(id, 'translate.job.json')) await hold()
            return store.writeJsonAtomic(file, value)
          },
        }
        const ai = { async *translate(body, { signal }) {
          requests++; signals.push(signal); modelStarted.resolve()
          yield { event: 'start', data: { total: body.keys.length, model: 'synthetic/model' } }
          if (window === 'resume-checkpoint' && requests === 1) await Promise.race([modelRelease.promise, new Promise(resolve => signal.addEventListener('abort', resolve, { once: true }))])
          if (signal.aborted) return
          // First pass deliberately leaves a missing block to exercise the second owned startup.
          if (window !== 'extra-config' || requests > 1) {
            const trans = await store.readTrans(id)
            for (const key of body.keys) trans.entries[key] = { zh: '合成译文。' }
            await store.writeTrans(id, trans)
          }
          yield { event: 'end', data: { ok: true, done: body.keys.length, failed: 0 } }
        } }
        translation = createTranslateJobManager({ ai, store: wrapped })
        const zhpdf = createZhPdf({ store, pdf: { async callTool(command, payload) {
          assert.equal(command, 'zhpdf'); builds++
          await fs.writeFile(payload.out, 'synthetic-result')
          return { ok: true, blocks: payload.pages.flatMap(p => p.blocks).length, skipped: 0, pages: 1 }
        } } })
        jobs = createZhPdfJobManager({ store, doc: { async getDoc() { return { doc: document } } }, zhpdf,
          translateJobs: { ...translation, async startJob(...args) { starting++; return translation.startJob(...args) } },
        })
        const first = await jobs.prepare(id)
        if (window === 'resume-checkpoint') {
          await modelStarted.promise
          await until(() => jobs.status(id), value => Boolean(value.translationJobId))
          await jobs.pause(id)
          aborted = deferred()
          armed = true
          await jobs.resume(id)
        }
        await entered.promise
        const childBefore = await translation.status(id)
        const requestsBefore = requests
        const pausing = jobs.pause(id)
        await aborted.promise
        release.resolve()
        const paused = await pausing
        assert.equal(paused.id, first.id)
        assert.equal(paused.status, 'paused')
        const child = await translation.status(id)
        // Collect all observations before asserting, including an independent process cold read.
        await until(() => translation.status(id), value => value.status !== 'running')
        const cold = spawnSync(process.execPath, ['--input-type=module', '-e', `
          import * as store from ${JSON.stringify(new URL('../../lib/store.js', import.meta.url).href)};
          import {readFile} from 'node:fs/promises';
          const id=${JSON.stringify(id)};
          console.log(JSON.stringify({parent:JSON.parse(await readFile(store.paperFile(id,'zhpdf.job.json'),'utf8')),child:JSON.parse(await readFile(store.paperFile(id,'translate.job.json'),'utf8')),trans:await store.readTrans(id),papers:await store.listPapers()}));
          await store.closeDb();
        `], { encoding: 'utf8', env: { ...childEnvironment({}), DSH_PAPER_WORKBENCH_DATA: root, PYTHONUTF8: '1', PB_FORCE_SYNTH_SAMPLE: '1', PADDLE_OCR_TOKEN: '', ...(process.env.PB_DB_ENGINE ? { PB_DB_ENGINE: process.env.PB_DB_ENGINE } : {}) }, timeout: 15000, windowsHide: true })
        assert.equal(cold.status, 0, cold.stderr)
        const disk = JSON.parse(cold.stdout.trim())
        assert.equal(child.status, 'paused', 'owned child must be paused when parent pause returns')
        assert.equal(child.id, childBefore.id)
        assert.equal(requests, requestsBefore, 'startup cancellation must prevent a new model request')
        if (window === 'resume-checkpoint') assert.ok(signals.every(signal => signal.aborted), 'the earlier model request was cancelled')
        assert.equal(disk.parent.status, 'paused')
        assert.equal(disk.child.status, 'paused')
        assert.deepEqual(disk.trans.entries, {})
        assert.ok(disk.papers.some(p => p.id === id))
        assert.equal(builds, 0)
        await assert.rejects(fs.stat(store.paperFile(id, 'paper-zh.pdf')), { code: 'ENOENT' })
        modelRelease.resolve()
        assert.equal((await jobs.resume(id)).id, first.id)
        const done = await until(() => jobs.status(id), value => value.status === 'done')
        assert.equal(done.translationJobId, childBefore.id, 'continue preserves the owned child identity')
        await until(async () => {
          try { await jobs.withIdle(id, async () => {}); return true }
          catch (error) { if (!/正在运行/.test(error.message)) throw error; return false }
        }, Boolean)
        assert.equal(JSON.parse(await fs.readFile(store.paperFile(id, 'zhpdf.job.json'), 'utf8')).status, 'done')
        assert.equal(builds, 1)
        assert.equal((await zhpdf.status(id)).stale, false)
        assert.equal((await store.readTrans(id)).entries.body1.zh, '合成译文。')
      } finally {
        release.resolve(); modelRelease.resolve()
        if (jobs) for (const job of await translation.listActive()) await jobs.pause(job.paperId)
        globalThis.AbortController = NativeController
        await store.closeDb()
        const relative = path.relative(os.tmpdir(), root)
        assert.ok(relative && !relative.startsWith('..') && !path.isAbsolute(relative))
        await fs.rm(root, { recursive: true, force: true })
      }
    })
  }
}
