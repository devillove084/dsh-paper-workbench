import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { childEnvironment } from '../loop/env.mjs'

// Full application handlers + real metadata/session persistence; only platform/PDF boundaries are doubled.
export async function checkReaderPageNumber(check, fixture, Element, store, api) {
  const rect = Element.prototype.getBoundingClientRect
  Element.prototype.getBoundingClientRect = function () {
    if (this.classList.contains('page-scroll')) return { top: 200, left: 30, width: 600, height: 800 }
    if (this.classList.contains('page-wrap')) return { top: 200 + (Number(this.getAttribute('data-page')) - 1) * 820 - this.parentElement.scrollTop, left: 30, width: 600, height: 800 }
    return rect.call(this)
  }
  const response = value => ({ ok: true, json: async () => ({ ok: true, value }) })
  async function mount(realTimers = false) {
    let pending = 0
    const f = await fixture(undefined, async (url, init = {}) => {
      const method = url.split('/api/')[1], args = init.body ? JSON.parse(init.body) : {}
      pending++
      try {
        if (method === 'pdf.text') return response({ pages: Array.from({ length: 6 }, (_, i) => ({ n: i + 1, w: 600, h: 800, blocks: [] })).filter(p => args.pages.includes(p.n)) })
        if (['ui.get', 'ui.set', 'library.get', 'library.update'].includes(method)) return response(await api[method](args))
      } finally { pending-- }
    }, [], { realTimers })
    f.drain = async () => {
      const deadline = Date.now() + 10000
      do {
        await f.settle()
        if (!pending && !f.api.state.busy && !f.api.state.docBusy) return
        assert.ok(Date.now() < deadline, 'real RPC and writes must finish')
        await new Promise(resolve => setTimeout(resolve, 1))
      } while (true)
    }
    await f.drain()
    return f
  }
  async function saved(f, page, realTimers = false) {
    if (realTimers) {
      const deadline = Date.now() + 3000
      while ([...f.timers.values()].some(t => t.ms === 400)) {
        assert.ok(Date.now() < deadline, '400ms timer must run before reading persisted state')
        await new Promise(resolve => setTimeout(resolve, 10))
      }
    } else await f.flushSave()
    await f.drain()
    assert.equal(f.api.state.page, page)
    assert.equal(String(f.document.querySelector('.pager input').value), String(page))
    assert.equal(f.document.querySelector('.statusbar .cur-page').textContent, '第 ' + page + ' 页')
    const stage = f.document.querySelector('.page-scroll'), node = stage.querySelector(`.page-wrap[data-page="${page}"]`)
    assert.ok(node, 'navigation always has a real integer page node')
    assert.equal(node.getBoundingClientRect().top, stage.getBoundingClientRect().top)
    assert.equal(f.requests.filter(r => r.url.endsWith('/pdf.text')).at(-1).args.pages[0], page)
    assert.equal(f.messages.filter(m => m.data.type === 'reader-state').at(-1).data.paper.page, page)
    assert.equal((await store.getMeta('paper-a')).lastReadPage, page)
    assert.equal(JSON.parse(await fs.readFile(store.paperFile('paper-a', 'meta.json'), 'utf8')).lastReadPage, page)
    assert.equal(f.session().page, page)
    assert.equal((await api['ui.get']()).state.page, page)
    assert.equal(JSON.parse(await fs.readFile(path.join(store.DATA_ROOT, 'ui.json'), 'utf8')).page, page)
  }
  const enter = async (f, text) => { const input = f.document.querySelector('.pager input'); input.value = text; await input.emit('change'); await f.drain() }
  try {
    for (const realTimers of [false, true]) {
      await check(`page input integer normalization reaches actual requests/disk/session (${realTimers ? '400ms' : 'single flush'})`, async () => {
        await store.addPaper({ id: 'paper-a', title: 'Integer pages', pageCount: 6, status: 'reading' })
        await store.updateMeta('paper-a', { lastReadPage: 1 })
        await store.writeUiState({ paperId: 'paper-a', tab: 'page', page: 1, pageScrollTop: 0, scrollTop: 0 })
        const f = await mount(realTimers)
        try {
          for (const [text, page] of [['3', 3], ['2.5', 2], ['3.9', 3], ['0', 1], ['99', 6], ['Infinity', 1], ['', 1]]) {
            await enter(f, text); await saved(f, page, realTimers)
          }
          await enter(f, '2.5')
          await f.button('›').emit('click'); await f.drain(); await saved(f, 3, realTimers)
          await f.button('‹').emit('click'); await f.drain(); await saved(f, 2, realTimers)
          const before = f.requests.length
          for (const page of [2.5, 0, -1, '3', null]) await f.receive({ type: 'reader-navigate', paperId: 'paper-a', page })
          await f.receive({ type: 'reader-navigate', paperId: 'paper-a', page: 4 }, { origin: 'https://other.test' })
          assert.equal(f.requests.length, before, 'native integer and same-origin validation remains intact')
          await f.receive({ type: 'reader-navigate', paperId: 'paper-a', page: 99 }); await f.drain(); await saved(f, 6, realTimers)
          await enter(f, '2.5'); await saved(f, 2, realTimers)
          const cold = spawnSync(process.execPath, ['--input-type=module', '-e', `
            import {getMeta,readUiState,closeDb} from ${JSON.stringify(new URL('../../lib/store.js', import.meta.url).href)};
            console.log(JSON.stringify({lastReadPage:(await getMeta('paper-a')).lastReadPage,page:(await readUiState()).page})); await closeDb();
          `], { env: { ...childEnvironment({}), DSH_PAPER_WORKBENCH_DATA: store.DATA_ROOT, PYTHONUTF8: '1', PB_FORCE_SYNTH_SAMPLE: '1', PADDLE_OCR_TOKEN: '' }, encoding: 'utf8', shell: false, windowsHide: true, timeout: 15000 })
          assert.equal(cold.status, 0, cold.stderr || cold.error?.message)
          assert.deepEqual(JSON.parse(cold.stdout), { lastReadPage: 2, page: 2 })
          const fresh = await mount()
          try { await saved(fresh, 2) } finally { fresh.dispose() }
        } finally { f.dispose() }
      })
    }
    await check('legacy fractional metadata and session normalize before the first page request', async () => {
      for (const session of [false, true]) {
        await store.updateMeta('paper-a', { lastReadPage: 2.5 })
        await store.writeUiState({ paperId: session ? 'paper-a' : null, tab: 'page', page: session ? 3.5 : 1, pageScrollTop: 0, scrollTop: 0 })
        const f = await mount()
        try {
          if (!session) {
            // Restore the original-page view using lastReadPage, without a session page override.
            await f.api.openPaper('paper-a', { session: { paperId: 'paper-a', tab: 'page' } })
            await f.drain()
          }
          await saved(f, session ? 3 : 2)
          assert.ok(f.requests.filter(r => r.url.endsWith('/pdf.text')).every(r => Number.isSafeInteger(r.args.pages[0])))
        } finally { f.dispose() }
      }
    })
  } finally { Element.prototype.getBoundingClientRect = rect }
}
