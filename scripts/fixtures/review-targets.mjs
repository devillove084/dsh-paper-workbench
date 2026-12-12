// Only the model transport is synthetic; API, prompt composition and storage are real.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { childEnvironment } from '../loop/env.mjs'

const filename = fileURLToPath(import.meta.url)

export async function checkStoredReviewTargets() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'pb-review-targets-'))
  try {
    for (const engine of ['sqlite', 'json']) {
      const env = { ...childEnvironment({}), DSH_PAPER_WORKBENCH_DATA: path.join(root, engine),
        PB_DB_ENGINE: engine, PYTHONUTF8: '1', PB_FORCE_SYNTH_SAMPLE: '1', PADDLE_OCR_TOKEN: '' }
      for (const phase of ['write', 'cold']) {
        const child = spawnSync(process.execPath, [filename, phase], {
          env, encoding: 'utf8', timeout: 20000, shell: false, windowsHide: true,
        })
        assert.equal(child.status, 0, `${engine}/${phase}: ${child.stdout}\n${child.stderr}`)
        process.stdout.write(child.stdout)
      }
    }
  } finally {
    await fs.rm(root, { recursive: true, force: true })
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === filename) {
  const store = await import('../../lib/store.js')
  const { createApi, setAiRuntime } = await import('../../lib/index.js')
  const { buildReviewPrompt } = await import('../../lib/review.js')
  const phase = process.argv[2]
  const api = createApi()
  const id = 'review-targets'
  const calls = []
  const paragraphs = ['a', 'b', 'c'].map(hash => ({ hash, kind: 'body', text: 'source ' + hash }))
  const entries = { a: '本段介绍研究中采用的方法。', b: 'The study reports the quantitative evaluation results.', c: '本研究の定量的な結果を説明します。' }
  setAiRuntime({ agentDefaultModel: { currentSelection: () => ({ provider: 'synthetic', model: 'review-targets' }) },
    llm: { async *stream(options) {
      calls.push(options)
      const rows = options.messages[0].content[0].text.split('\n').filter(line => line.startsWith('{"key"')).map(line => JSON.parse(line))
      yield { type: 'text-delta', text: JSON.stringify(rows.map(row => ({ key: row.key, issue: '审校 ' + row.key }))) }
      yield { type: 'finish', reason: { kind: 'stop' } }
    } },
  })
  try {
    const actualEngine = (await (await store.getDbBackend()).info()).engine
    if (process.env.PB_DB_ENGINE === 'sqlite' && actualEngine !== 'sqlite') {
      console.log(`SKIP sqlite/${phase}: node:sqlite unavailable; JSON is tested separately`)
    } else {
      assert.equal(actualEngine, process.env.PB_DB_ENGINE)
      if (phase === 'write') {
        await store.addPaper({ id, title: 'Synthetic mixed target review' })
        await store.writeDoc(id, { paragraphs })
        await store.writeTrans(id, { target: 'zh', entries: { a: entries.a } })
        await store.mergeTrans(id, { target: 'en-GB', entries: { b: entries.b } })
        await store.mergeTrans(id, { target: 'ja', entries: { c: entries.c } })
        await api['ai.settings.set']({ patch: { target: 'zh-TW' } })
        await (await store.getDbBackend()).close()
      } else {
        assert.equal((await api['review.get']({ id })).review.stats.llmChecked, 3, 'cold process reads saved report')
      }
      assert.deepEqual((await store.readTrans(id, { includeEntryTargets: true })).entryTargets, { a: 'zh', b: 'en-GB', c: 'ja' })
      for (const mode of ['both', 'llm']) {
        calls.length = 0
        const { review } = await api['review.run']({ id, mode, target: 'en' })
        assert.equal(calls.length, 3)
        for (const [index, target] of ['zh', 'en', 'ja'].entries()) {
          const p = paragraphs[index]
          const expected = buildReviewPrompt([{ key: p.hash, source: p.text, zh: entries[p.hash] }], { target })
          assert.equal(calls[index].system, expected.system)
          assert.equal(calls[index].messages[0].content[0].text, expected.user)
        }
        assert.equal(review.stats.llmChecked, 3)
        assert.deepEqual(review.issues.map(row => [row.key, row.code]), [['a', 'llm'], ['b', 'llm'], ['c', 'llm']])
        assert.deepEqual((await api['review.get']({ id })).review, review)
        console.log(`PASS ${process.env.PB_DB_ENGINE}/${phase}/${mode}: stored targets -> API -> prompt -> saved report`)
      }
    }
  } finally {
    await (await store.getDbBackend()).close()
  }
}
