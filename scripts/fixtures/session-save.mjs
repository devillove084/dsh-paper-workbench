import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { childEnvironment } from '../loop/env.mjs'

// Run the complete reader entry with real ui/library RPC and atomic JSON writes.
// Only DOM/PDF transport and (except the wall-clock case) browser timers are doubled.
export async function checkSessionSave(check, fixture, store, api) {
  const response = value => ({ ok: true, json: async () => ({ ok: true, value }) })
  const themeKey = 'paper-workbench.uiTheme'
  const uiFile = path.join(store.DATA_ROOT, 'ui.json')
  let hold
  async function reset(paperId = 'paper-a') {
    for (const [id, page] of [['paper-a', 1], ['paper-b', 5]]) {
      await store.addPaper({ id, title: id, pageCount: 6, status: 'reading', lastReadPage: page })
    }
    await store.writeUiState({ paperId, tab: 'page', page: paperId ? 1 : undefined, uiTheme: 'light', dark: 0 })
  }
  async function mount(options = {}) {
    let pending = 0
    const f = await fixture(undefined, async (url, init = {}) => {
      const method = url.split('/api/')[1], args = init.body ? JSON.parse(init.body) : {}
      pending++
      try {
        if (method === 'pdf.text') {
          if (hold && args.id === hold.id && args.pages[0] === (hold.page || 2) && !hold.used) { hold.used = true; await hold.promise }
          return response({ pages: [{ n: args.pages[0], w: 600, h: 800, blocks: [] }] })
        }
        if (['ui.get', 'ui.set', 'library.get', 'library.update', 'settings.get', 'ai.settings.get'].includes(method)) {
          try { return response(await api[method](args)) }
          catch (error) { return { ok: true, json: async () => ({ ok: false, error: error.message }) } }
        }
      } finally { pending-- }
    }, [], options)
    f.drain = async (allowHeld = false) => {
      const deadline = Date.now() + 10000
      do {
        await f.settle()
        if (pending === (allowHeld && hold?.used ? 1 : 0) && !f.api.state.busy && !f.api.state.docBusy) return
        assert.ok(Date.now() < deadline, 'reader and real persistence must settle')
        await new Promise(resolve => setTimeout(resolve, 1))
      } while (true)
    }
    f.flush = async () => { await f.flushSave(); await f.drain() }
    await f.drain()
    return f
  }
  async function nav(f, page) {
    const input = f.document.querySelector('.pager input')
    assert.ok(input, 'real page input exists')
    input.value = String(page); await input.emit('change'); await f.drain()
  }
  const local = f => f.session()
  async function saved(f, paperId, page, theme = 'light') {
    const expected = { paperId, page, uiTheme: theme }
    const project = value => ({ paperId: value.paperId, page: value.page, uiTheme: value.uiTheme })
    assert.deepEqual(project(local(f)), expected, 'origin session saves latest snapshot')
    assert.deepEqual(project((await api['ui.get']()).state), expected, 'real ui.get saves latest snapshot')
    assert.deepEqual(project(JSON.parse(await fs.readFile(uiFile, 'utf8'))), expected, 'atomic ui.json saves latest snapshot')
    assert.equal(f.api.state.current?.meta.id, paperId)
    assert.equal(f.api.state.page, page)
    assert.equal(Number(f.document.querySelector('.pager input').value), page)
    assert.ok(f.document.querySelector(`.page-wrap[data-page="${page}"]`))
    const native = f.messages.findLast(m => m.data.type === 'reader-state').data.paper
    assert.deepEqual([native.id, native.page], [paperId, page])
  }
  function coldState() {
    const cold = spawnSync(process.execPath, ['--input-type=module', '-e', `
      import {createApi} from ${JSON.stringify(new URL('../../lib/index.js', import.meta.url).href)};
      const state=(await createApi()['ui.get']()).state;
      console.log(JSON.stringify({pid:process.pid,state}));
    `], { env: { ...childEnvironment({}), DSH_PAPER_WORKBENCH_DATA: store.DATA_ROOT, PYTHONUTF8: '1', PB_FORCE_SYNTH_SAMPLE: '1', PADDLE_OCR_TOKEN: '' }, encoding: 'utf8', shell: false, windowsHide: true, timeout: 15000 })
    assert.equal(cold.status, 0, cold.stderr || cold.error?.message)
    const disk = JSON.parse(cold.stdout)
    assert.notEqual(disk.pid, process.pid)
    return disk.state
  }
  async function restart(paperId, page, theme = 'light') {
    const state = coldState()
    assert.deepEqual([state.paperId, state.page, state.uiTheme], [paperId, page, theme])
    const fresh = await mount()
    try { await fresh.flush(); await saved(fresh, paperId, page, theme) }
    finally { fresh.dispose() }
  }
  for (const scenario of ['latest input', 'next', 'retired render', 'tab ABA', 'paper ABA', 'wheel', 'pointerdown', 'touchstart', 'keydown']) {
    await check(`page navigation: ${scenario} owns observer and delayed text completion`, async () => {
      await reset()
      const f = await mount()
      let release
      try {
        await nav(f, 2); await f.flush()
        const spy = f.api.state.pageSpy
        const stage = f.document.querySelector('.page-scroll')
        const wrap = stage.querySelector('.page-wrap[data-page="2"]')
        const notify = (observer = spy, target = wrap) => observer.callback([{ target, isIntersecting: true }])
        hold = { id: 'paper-a', promise: new Promise(resolve => { release = resolve }), used: false }
        // Start a real page-2 request and hold its text response. Deliver the
        // old stage's notification after the newer input, as Chromium does.
        const first = f.document.querySelector('.pager input'); first.value = '2'; await first.emit('change'); await f.settle()
        assert.equal(hold.used, true)
        let page = scenario === 'next' ? 3 : 4
        if (scenario === 'next') await f.button('›').emit('click')
        else { const input = f.document.querySelector('.pager input'); input.value = '4'; await input.emit('change') }
        notify()
        assert.equal(f.api.state.page, page, 'a queued old observer cannot replace a newer navigation')
        await f.drain(true)
        if (scenario === 'tab ABA') {
          await f.document.querySelector('[data-tab="notes"]').emit('click')
          await f.button('原文页').emit('click'); await f.drain(true)
        } else if (scenario === 'paper ABA') {
          await f.api.openPaper('paper-b', { session: { paperId: 'paper-b', tab: 'page', page: 5 } })
          await f.api.openPaper('paper-a', { session: { paperId: 'paper-a', tab: 'page', page } })
          await f.drain(true)
        } else if (scenario === 'retired render') {
          await f.document.getElementById('ui-theme-toggle').emit('click'); await f.drain(true)
        } else if (['wheel', 'pointerdown', 'touchstart', 'keydown'].includes(scenario)) {
          const activeStage = f.document.querySelector('.page-scroll')
          await activeStage.emit(scenario, scenario === 'keydown' ? { key: 'PageDown' } : {})
          page = 5
          notify(f.api.state.pageSpy, activeStage.querySelector('.page-wrap[data-page="5"]'))
        }
        notify()
        assert.equal(f.api.state.page, page, 'retired observer stays retired after render or lifecycle changes')
        const activeStage = f.document.querySelector('.page-scroll')
        release(); hold = null; await f.drain()
        assert.equal(f.api.state.page, page, 'late text response cannot retarget navigation or user scroll')
        assert.equal(f.document.querySelector('.page-scroll'), activeStage, 'discarded completion does not render')
        await f.flush()
        const theme = scenario === 'retired render' ? 'dark' : 'light'
        await saved(f, 'paper-a', page, theme)
        await restart('paper-a', page, theme)
      } finally { release?.(); hold = null; await f.drain(); f.dispose() }
    })
  }
  for (const scenario of ['tab', 'tab ABA', 'paper', 'paper ABA', 'scroll']) {
    await check(`page navigation: ${scenario} cancels the currently pending page load`, async () => {
      await reset(); const f = await mount()
      let release
      try {
        await f.flush()
        hold = { id: 'paper-a', promise: new Promise(resolve => { release = resolve }), used: false }
        const input = f.document.querySelector('.pager input'); input.value = '2'; await input.emit('change'); await f.settle()
        assert.equal(hold.used, true)
        let id = 'paper-a', page = 2
        if (scenario.startsWith('tab')) {
          await f.document.querySelector('[data-tab="notes"]').emit('click')
          if (scenario === 'tab ABA') await f.button('原文页').emit('click')
        } else if (scenario.startsWith('paper')) {
          id = 'paper-b'; page = 5
          await f.api.openPaper(id, { session: { paperId: id, tab: 'page', page } })
          if (scenario === 'paper ABA') {
            id = 'paper-a'; page = 4
            await f.api.openPaper(id, { session: { paperId: id, tab: 'page', page } })
          }
        } else {
          const stage = f.document.querySelector('.page-scroll')
          await stage.emit('wheel')
          page = 5
          f.api.state.pageSpy.callback([{ target: stage.querySelector('.page-wrap[data-page="5"]'), isIntersecting: true }])
        }
        await f.drain(true)
        const stage = f.document.querySelector('.page-scroll'), tab = f.api.state.tab
        const updates = f.requests.filter(r => r.url.endsWith('/api/library.update')).length
        release(); hold = null; await f.drain()
        assert.equal(f.api.state.current.meta.id, id)
        assert.equal(f.api.state.page, page)
        assert.equal(f.api.state.tab, tab)
        assert.equal(f.api.state.pendingPage, 0)
        assert.equal(f.document.querySelector('.page-scroll'), stage, 'cancelled completion cannot render')
        assert.equal(f.requests.filter(r => r.url.endsWith('/api/library.update')).length, updates, 'cancelled request cannot update metadata')
        await f.flush()
        assert.equal(coldState().page, page)
        assert.equal(coldState().paperId, id)
      } finally { release?.(); hold = null; await f.drain(); f.dispose() }
    })
  }
  await check('page navigation: cancelling a pending target commits the visible page without an observer update', async () => {
    await reset(); const f = await mount()
    let release
    try {
      await nav(f, 2); await f.flush()
      const stage = f.document.querySelector('.page-scroll')
      stage.clientHeight = 600
      stage.getBoundingClientRect = () => ({ top: 0, bottom: 600, height: 600 })
      for (const wrap of stage.querySelectorAll('.page-wrap')) {
        wrap.getBoundingClientRect = () => {
          const top = (Number(wrap.getAttribute('data-page')) - 1) * 800 - stage.scrollTop
          return { top, bottom: top + 800, height: 800 }
        }
      }
      stage.scrollTop = 850
      const spy = f.api.state.pageSpy
      let observerUpdates = 0
      const observe = spy.callback
      spy.callback = (...args) => { observerUpdates += 1; return observe(...args) }
      for (const [type, event, scrollDelta] of [
        ['wheel', { deltaY: 10 }, 10],
        ['wheel', { deltaY: 0 }, 0],
        ['pointerdown', {}, 0],
        ['touchstart', {}, 0],
        ['keydown', { key: 'PageDown' }, 0],
      ]) {
        hold = { id: 'paper-a', page: 5, promise: new Promise(resolve => { release = resolve }), used: false }
        const input = f.document.querySelector('.pager input'); input.value = '5'; await input.emit('change'); await f.drain(true)
        assert.equal(hold.used, true)
        assert.equal(f.api.state.pendingPage, 5)
        stage.scrollTop += scrollDelta
        await stage.emit(type, event)
        if (scrollDelta) await stage.emit('scroll')
        assert.equal(observerUpdates, 0, 'the cancellation path cannot depend on a new IntersectionObserver notification')
        assert.equal(f.api.state.page, 2)
        assert.equal(f.api.state.pendingPage, 0)
        assert.equal(Number(f.document.querySelector('.pager input').value), 2)
        assert.equal(f.document.querySelector('.statusbar .cur-page').textContent, '第 2 页')
        await f.drain(true)
        const updates = f.requests.filter(r => r.url.endsWith('/api/library.update')).length
        release(); hold = null; await f.drain()
        assert.equal(f.api.state.page, 2, 'the cancelled response cannot reclaim the target page')
        assert.equal(observerUpdates, 0)
        assert.equal(f.document.querySelector('.page-scroll'), stage, 'the cancelled response cannot redraw or reposition the page')
        assert.equal(f.requests.filter(r => r.url.endsWith('/api/library.update')).length, updates)
        await f.flush()
        await saved(f, 'paper-a', 2)
      }
      assert.equal((await store.getMeta('paper-a')).lastReadPage, 2)
      assert.equal(coldState().page, 2)
      await restart('paper-a', 2)
      const next = f.document.querySelector('.pager input'); next.value = '4'; await next.emit('change'); await f.drain()
      await f.flush(); await saved(f, 'paper-a', 4)
    } finally { release?.(); hold = null; await f.drain(); f.dispose() }
  })
  for (const scenario of ['single', 'spaced', '2-to-4', '2-next', 'spy', 'scroll', 'switch', 'page-theme-switch', 'late-text', 'old-paper', 'wall-clock']) {
    await check(`session save: ${scenario} keeps latest page through DOM/RPC/disk/restart`, async () => {
      await reset()
      const f = await mount({ realTimers: scenario === 'wall-clock' })
      try {
        await f.flush()
        let id = 'paper-a', page = 4, theme = 'light'
        if (scenario === 'spy' || scenario === 'scroll') {
          if (scenario === 'scroll') await f.document.querySelector('.page-scroll').emit('scroll')
          for (const n of [2, 4]) f.api.state.pageSpy.callback([{ target: f.document.querySelector(`.page-wrap[data-page="${n}"]`), isIntersecting: true }])
        } else if (scenario === 'late-text' || scenario === 'old-paper') {
          let release
          hold = { id, promise: new Promise(resolve => { release = resolve }), used: false }
          const input = f.document.querySelector('.pager input'); input.value = '2'; await input.emit('change'); await f.settle()
          assert.equal(hold.used, true)
          if (scenario === 'old-paper') { id = 'paper-b'; page = 5; await f.open(id) }
          else { const current = f.document.querySelector('.pager input'); current.value = '4'; await current.emit('change') }
          release(); await f.drain(); hold = null
          if (f.api.state.tab !== 'page') { await f.button('原文页').emit('click'); await f.drain() }
        } else {
          const started = performance.now()
          await nav(f, 2)
          if (scenario === 'single') page = 2
          else if (scenario === '2-next') { page = 3; await f.button('›').emit('click'); await f.drain() }
          else if (scenario === 'switch' || scenario === 'page-theme-switch') {
            if (scenario === 'page-theme-switch') { theme = 'dark'; await f.document.getElementById('ui-theme-toggle').emit('click') }
            id = 'paper-b'; page = 5
            await f.api.openPaper(id, { session: { paperId: id, tab: 'page', page } }); await f.drain()
          }
          else { if (scenario === 'spaced') await f.flush(); await nav(f, 4) }
          if (scenario === 'wall-clock') {
            assert.ok(performance.now() - started < 400, 'navigation must occur within the actual save window')
            assert.equal([...f.timers.values()].filter(t => t.ms === 400).length, 1)
            await new Promise(resolve => setTimeout(resolve, 470)); await f.drain()
          }
          assert.equal((await store.getMeta(id)).lastReadPage, page)
        }
        if (scenario !== 'wall-clock') await f.flush()
        await saved(f, id, page, theme)
        const before = f.requests.length
        await f.receive({ type: 'reader-navigate', paperId: id, page: 2.5 })
        await f.receive({ type: 'reader-navigate', paperId: id, page: 3 }, { origin: 'http://other.test' })
        assert.equal(f.api.state.page, page, 'integer and same-origin boundaries stay enforced')
        assert.equal(f.requests.slice(before).some(r => /pdf.text|library.update/.test(r.url)), false)
        await restart(id, page, theme)
      } finally { hold = null; f.dispose() }
    })
  }
  await check('session save: real 400ms theme timer saves last choice without a paper', async () => {
    await reset(null); const f = await mount({ realTimers: true })
    try {
      const started = performance.now()
      await f.document.getElementById('ui-theme-toggle').emit('click')
      await f.document.getElementById('ui-theme-toggle').emit('click')
      assert.ok(performance.now() - started < 400, 'theme choices must share the actual timer')
      assert.equal(f.values.get(themeKey), 'light')
      await new Promise(resolve => setTimeout(resolve, 470)); await f.drain()
      assert.equal(local(f).uiTheme, 'light')
      assert.equal((await api['ui.get']()).state.uiTheme, 'light')
      assert.equal(JSON.parse(await fs.readFile(uiFile, 'utf8')).uiTheme, 'light')
    } finally { f.dispose() }
  })
  for (const final of ['light', 'dark', 'system']) for (const empty of [false, true]) {
    await check(`session save: rapid three-state theme ends ${final}, empty=${empty}`, async () => {
      await reset(empty ? null : 'paper-a')
      const f = await mount()
      try {
        await f.flush()
        await f.button('⚙').emit('click'); await f.drain()
        for (const mode of [...['light', 'dark', 'system'].filter(x => x !== final), final]) {
          await f.document.querySelector(`[data-ui-theme-opt="${mode}"]`).emit('click'); await f.drain()
        }
        assert.equal(f.api.state.uiTheme, final)
        assert.equal(f.values.get(themeKey), final)
        assert.ok(f.document.querySelector(`[data-ui-theme-opt="${final}"]`).classList.contains('active'))
        await f.flush()
        assert.equal(local(f).uiTheme, final)
        assert.equal((await api['ui.get']()).state.uiTheme, final)
        assert.equal(JSON.parse(await fs.readFile(uiFile, 'utf8')).uiTheme, final)
        if (!empty) await restart('paper-a', 1, final)
        else {
          const state = coldState()
          assert.equal(state.paperId, null); assert.equal(state.uiTheme, final)
          const fresh = await mount()
          try { assert.equal(fresh.api.state.current, null); assert.equal(fresh.api.state.uiTheme, final); assert.equal(fresh.values.get(themeKey), final) }
          finally { fresh.dispose() }
        }
      } finally { f.dispose() }
    })
  }
  await check('session save: serial theme, system media and PDF inversion remain independent', async () => {
    await reset(); const f = await mount()
    try {
      await f.flush(); await f.button('⚙').emit('click'); await f.drain()
      for (const mode of ['dark', 'light', 'system']) {
        await f.document.querySelector(`[data-ui-theme-opt="${mode}"]`).emit('click'); await f.flush()
        assert.equal((await api['ui.get']()).state.uiTheme, mode)
      }
      f.media.matches = true; await f.media.emit('change'); await f.drain()
      assert.ok(f.document.body.classList.contains('ui-dark'))
      await f.button('取消').emit('click'); await f.drain()
      const dark = f.api.state.dark
      await f.document.querySelector('[data-act="dark"]').emit('click'); await f.flush()
      assert.equal(f.api.state.dark, (dark + 1) % 3)
      assert.equal((await api['ui.get']()).state.uiTheme, 'system')
      assert.ok(f.document.body.classList.contains('ui-dark'))
    } finally { f.dispose() }
  })
  await check('session save: one atomic ui write EIO preserves disk and next theme retries', async () => {
    await reset(); const f = await mount(), rename = fs.rename
    try {
      await f.flush()
      const before = await fs.readFile(uiFile, 'utf8')
      let failures = 0
      fs.rename = async (from, to, ...args) => {
        if (path.resolve(String(to)) === path.resolve(uiFile) && !failures++) throw Object.assign(new Error('synthetic ui write failure'), { code: 'EIO' })
        return rename(from, to, ...args)
      }
      await f.document.getElementById('ui-theme-toggle').emit('click'); await f.flush()
      assert.equal(failures, 1)
      assert.equal(await fs.readFile(uiFile, 'utf8'), before)
      fs.rename = rename
      await f.document.getElementById('ui-theme-toggle').emit('click'); await f.flush()
      await saved(f, 'paper-a', 1, 'light')
      await restart('paper-a', 1, 'light')
    } finally { fs.rename = rename; f.dispose() }
  })
}
