import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { childEnvironment } from '../loop/env.mjs'

const rows = count => Array.from({ length: count }, (_, i) => ({ source: `UserTerm${i}`, target: `用户译名${i}`, note: `备注${i}` }))
const siblings = { quick: { guide: '保留导读 {{title}}' }, explain: { formula: '保留公式模板' }, review: { appendInstructions: '保留审校要求' } }
const glossaryLine = text => text.split('\n').find(line => line.startsWith('- 指定术语对照表')) || ''

// Real persistence and production engines; only the in-process host model is synthetic.
export async function checkGlossaryCapRequests(check, api, store, prompts, ai, review) {
  const original = await store.getConfig()
  try {
    await api['prompts.set']({ config: siblings })
    for (const [preset, definition] of Object.entries(prompts.BUILTIN_PRESETS)) {
      for (const [count, override] of [[0, false], [494, false], [495, false], [500, false], [500, true]]) {
        await check(`${preset}: ${count} saved users${override ? ' with same-name override' : ''} reach translate/title/review host requests and previews`, async () => {
          const glossary = rows(count)
          const presetRows = definition.defaults.glossary
          if (override && presetRows.length) glossary[0] = { source: presetRows[0].source.toUpperCase(), target: '用户覆盖译名', note: '同名覆盖' }
          const saved = await api['prompts.set']({ patch: { preset, glossary } })
          assert.deepEqual(saved.config.glossary, glossary)
          for (const [group, fields] of Object.entries(siblings)) for (const [key, value] of Object.entries(fields)) assert.equal(saved.config[group][key], value)
          assert.deepEqual((await api['prompts.export']({})).bundle.prompts, saved.config)
          const userKeys = new Set(glossary.map(row => row.source.toLowerCase()))
          const remaining = presetRows.filter(row => !userKeys.has(row.source.toLowerCase())).slice(0, 500 - count)
          const expected = [...remaining, ...glossary].map(row => `${row.source} -> ${row.target}${row.note ? `（${row.note}）` : ''}`).sort()
          const resolved = saved.resolved.glossary
          assert.ok(resolved.length <= 500)
          const id = `glossary-${preset}-${count}${override ? '-override' : ''}`
          const section = { id: 's1', order: 0, title: '1 Method', level: 1, page: 1, hash: 'sectionhash' }
          const paragraph = { id: 'p1', order: 0, page: 1, section: 's1', kind: 'body', text: 'An ordinary synthetic method improves accuracy.', hash: 'bodyhash' }
          const doc = { version: 1, source: 'pdf-text', title: 'Synthetic glossary request', sections: [section], paragraphs: [paragraph] }
          await store.addPaper({ id, title: doc.title })
          await store.writeDoc(id, doc)
          const calls = []
          const llm = { stream(options) {
            calls.push(options)
            const text = calls.length === 1 ? '[{"id":"p1","zh":"合成方法。"}]' : calls.length === 2 ? '{"1 Method":"1 方法"}' : '[]'
            return (async function* () { yield { type: 'text-delta', index: 0, text }; yield { type: 'finish', reason: { kind: 'stop' } } })()
          } }
          const getServices = () => ({ llm, agentDefaultModel: { currentSelection: () => ({ provider: 'fake', model: 'glossary-fixture' }) } })
          const engine = ai.createAi({ store, getServices })
          const auto = { terms: ['AUTOMATIC_TERM'] }
          for (const body of [{ id, glossary: auto }, { id, titles: true }]) {
            const events = []
            for await (const event of engine.translate(body)) events.push(event)
            assert.equal(events.at(-1).data.ok, true)
            assert.equal(events.at(-1).data.done, 1)
          }
          const report = await review.createReview({ store, getServices }).run(id, { mode: 'llm' })
          assert.equal(report.stats.llmChecked, 1)
          assert.equal(report.stats.llmError, undefined)
          assert.equal(calls.length, 3)
          const sample = { paperTitle: doc.title, sectionTitle: section.title, sections: [section], items: [{ id: paragraph.id, text: paragraph.text }], glossary: auto, batch: [{ key: paragraph.hash, source: paragraph.text, zh: '合成方法。' }] }
          const before = await readFile(store.CONFIG_FILE)
          const missingBySlot = []
          for (const [index, slot] of ['translate', 'title', 'review'].entries()) {
            const preview = await api['prompts.preview']({ slot, sample })
            const request = calls[index]
            assert.equal(preview.system, request.system)
            assert.equal(preview.user, request.messages[0].content[0].text)
            assert.deepEqual(preview.warnings, [])
            const line = glossaryLine(preview.user)
            missingBySlot.push({ slot, missing: expected.filter(mapping => !line.includes(mapping)), count: (line.match(/ -> /g) || []).length })
          }
          assert.deepEqual(missingBySlot, ['translate', 'title', 'review'].map(slot => ({ slot, missing: [], count: expected.length })))
          assert.deepEqual(resolved.map(row => `${row.source} -> ${row.target}${row.note ? `（${row.note}）` : ''}`).sort(), expected)
          await api['prompts.preview']({ slot: 'translate', patch: { preset: 'plain-guide', glossary: rows(495), quick: { guide: '未保存草稿' } } })
          assert.deepEqual(await readFile(store.CONFIG_FILE), before, 'preview must not persist drafts')
          if (count === 500) {
            const cold = spawnSync(process.execPath, ['--input-type=module', '-e', `const {createApi}=await import(${JSON.stringify(new URL('../../lib/index.js', import.meta.url).href)});const store=await import(${JSON.stringify(new URL('../../lib/store.js', import.meta.url).href)});try{const api=createApi();console.log(JSON.stringify({pid:process.pid,saved:await api['prompts.get']({}),exported:await api['prompts.export']({})}))}finally{await store.closeDb()}`], {
              env: { ...childEnvironment({}), DSH_PAPER_WORKBENCH_DATA: process.env.DSH_PAPER_WORKBENCH_DATA, PYTHONUTF8: '1', PB_FORCE_SYNTH_SAMPLE: '1', PADDLE_OCR_TOKEN: '' }, encoding: 'utf8', timeout: 15000, windowsHide: true,
            })
            assert.equal(cold.status, 0, cold.stderr)
            const result = JSON.parse(cold.stdout.trim())
            assert.notEqual(result.pid, process.pid)
            assert.deepEqual(result.saved.config, saved.config)
            assert.deepEqual(result.saved.resolved.glossary, resolved)
            assert.deepEqual(result.exported.bundle.prompts, saved.config)
          }
        })
      }
    }
  } finally { await store.setConfig({ prompts: original.prompts }) }
}

export async function checkGlossaryCapSettings(check, fixture, api, store) {
  await check('original settings bulk edit/save/reopen/export preserves 500 user rows and sibling templates', async () => {
    const original = await store.getConfig()
    try {
      await api['prompts.set']({ config: siblings })
      const response = value => ({ ok: true, json: async () => ({ ok: true, value }) })
      const requests = []
      const transport = async (url, init) => {
        const method = url.split('/api/')[1]
        if (!method) return
        if (method.startsWith('prompts.') || ['settings.get', 'ai.settings.get', 'library.list', 'ui.get', 'ui.set'].includes(method)) {
          const args = JSON.parse(init.body || '{}'); requests.push({ method, args })
          return response(await api[method](args))
        }
        if (method === 'doctor.run') return response({ ok: true, checks: [] })
        if (method === 'stats.usage') return response({ totals: {}, byKind: {} })
        if (method === 'search.topics') return response({ topics: [], domains: [] })
      }
      const wait = async (f, condition) => {
        for (let i = 0; i < 500; i++) { await f.settle(); if (condition()) return; await new Promise(resolve => setTimeout(resolve, 2)) }
        assert.fail('settings did not settle')
      }
      const open = async () => {
        const f = await fixture(undefined, transport)
        await f.button('⚙').emit('click')
        await wait(f, () => f.api.state.settingsDraft && f.api.state.promptsData.loaded && !f.api.state.promptsData.loading)
        if (!f.api.state.promptsUi.open) await f.document.getElementById('prompts-toggle-btn').emit('click')
        await f.document.querySelectorAll('[role="tab"]').find(node => node.textContent.startsWith('自定义术语表')).emit('click')
        await f.settle()
        return f
      }
      const visible = f => f.document.querySelectorAll('.glossary-row').filter(row => row.querySelectorAll('input').length === 3).map(row => {
        const fields = row.querySelectorAll('input'); return { source: fields[0].value, target: fields[1].value, note: fields[2].value }
      })
      const input = async (f, node, value) => { node.value = value; await node.emit('input'); await f.settle() }
      const glossary = rows(500), before = await readFile(store.CONFIG_FILE)
      const f = await open()
      await f.document.getElementById('glossary-bulk-toggle').emit('click')
      await input(f, f.document.getElementById('glossary-bulk-input'), glossary.map(row => `${row.source}=${row.target} # ${row.note}`).join('\n'))
      await f.document.getElementById('glossary-bulk-apply').emit('click'); await f.settle()
      assert.deepEqual(visible(f), glossary)
      assert.equal(f.document.getElementById('glossary-add-row').disabled, true)
      const last = f.document.querySelectorAll('.glossary-row').at(-1).querySelectorAll('input')
      glossary[499].target = '边界行修订'
      await input(f, last[1], glossary[499].target)
      const select = f.document.getElementById('prompts-preset-select'); select.value = 'cs-ai'; await select.emit('change'); await f.settle()
      assert.deepEqual(await readFile(store.CONFIG_FILE), before)
      await f.document.getElementById('prompts-save-btn').emit('click')
      await wait(f, () => f.api.state.promptsUi.busy === '' && !f.api.state.promptsDirty)
      assert.deepEqual(requests.filter(row => row.method === 'prompts.set').at(-1).args.config.glossary, glossary)
      assert.match(f.toast.textContent, /提示词与预设已保存/)
      const saved = await api['prompts.get']({})
      assert.deepEqual(saved.config.glossary, glossary)
      assert.equal(saved.resolved.glossary.filter(row => row.origin === 'user').length, 500)
      for (const [group, fields] of Object.entries(siblings)) for (const [key, value] of Object.entries(fields)) assert.equal(saved.config[group][key], value)
      assert.deepEqual(visible(await open()), glossary)
      await f.document.getElementById('prompts-export-btn').emit('click'); await f.settle()
      assert.equal(f.downloads.length, 1)
      assert.deepEqual(JSON.parse(await f.downloads[0].blob.text()).prompts, saved.config)
    } finally { await store.setConfig({ prompts: original.prompts }) }
  })
}
