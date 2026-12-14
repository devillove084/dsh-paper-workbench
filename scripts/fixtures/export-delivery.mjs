import assert from 'node:assert/strict'
import vm from 'node:vm'

// Run real boot, rendered buttons and helpers; only host clipboard/download/RPC are doubled.
export async function checkExportDelivery(check, fixture) {
  const unicode = '  中文 αβ — e\u0301 🙂\n第二行\tX  Y\n\n'
  const snapshot = { format: 'dsh-paper-workbench-db', version: 1, papers: { 'paper-a': { studyNotes: [{ markdown: unicode }] } } }
  const response = value => ({ ok: true, json: async () => ({ ok: true, value }) })
  async function setup() {
    let rejected = false
    const f = await fixture('?embed=1&native=1', async (url) => {
      const method = url.split('/api/')[1]
      if (['paper.exportMarkdown', 'db.export', 'prompts.export'].includes(method)) {
        if (rejected) return { ok: true, json: async () => ({ ok: false, error: '读取失败，请重试' }) }
        return response(method === 'paper.exportMarkdown' ? { filename: '论文-αβ.md', markdown: unicode } : method === 'db.export' ? { snapshot } : { bundle: snapshot })
      }
      if (method === 'prompts.get') return response({ config: {}, presets: [], slots: [] })
      if (method === 'settings.get') return response({ config: {} })
      if (method === 'doctor' || method === 'usage.stats') return response({})
    })
    const toasts = [], writes = []
    const descriptor = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(f.toast), 'textContent')
    Object.defineProperty(f.toast, 'textContent', { get() { return descriptor.get.call(this) }, set(value) { toasts.push(value); descriptor.set.call(this, value) } })
    await f.open()
    Object.assign(f.api.state, { tab: 'notes', page: 3, selection: unicode,
      studyNotes: [{ id: 'note', markdown: unicode }], annotations: [{ id: 'highlight', page: 3, quote: unicode }] })
    f.api.render(true); await f.settle()
    const saved = () => JSON.stringify({ current: f.api.state.current, notes: f.api.state.studyNotes, highlights: f.api.state.annotations, page: f.api.state.page,
      selection: typeof f.api.state.selection === 'object' && f.api.state.selection ? f.api.state.selection.text : f.api.state.selection })
    return { ...f, toasts, writes, saved, rejectRpc() { rejected = true }, manual() { return f.document.querySelector('[aria-label="待复制的完整内容"]') } }
  }
  const success = /已复制|已导出|已发起文件下载/
  for (const label of ['导出 Markdown', '导出数据包']) {
    for (const mode of ['download', 'copy', 'missing', 'method-missing', 'sync', 'reject', 'pending', 'rpc']) {
      await check(`export ${label}: ${mode} confirms delivery and preserves retry/source`, async () => {
        const f = await setup(), before = f.saved()
        const payload = label === '导出 Markdown' ? unicode : JSON.stringify(snapshot, null, 2)
        let release
        const create = f.context.URL.createObjectURL
        if (mode !== 'download' && mode !== 'rpc') f.context.URL.createObjectURL = undefined
        const clipboard = { writeText(text) {
          if (mode === 'sync') throw new Error('permission denied')
          if (mode === 'reject') return Promise.reject(new Error('permission denied'))
          if (mode === 'pending') return new Promise(resolve => { release = () => { f.writes.push(text); resolve() } })
          f.writes.push(text); return Promise.resolve()
        } }
        f.context.navigator.clipboard = mode === 'missing' ? undefined : mode === 'method-missing' ? {} : clipboard
        if (mode === 'rpc') f.rejectRpc()
        const click = f.button(label).emit('click')
        await f.settle()
        if (mode === 'pending') {
          assert.ok(release)
          assert.deepEqual(f.writes, [])
          assert.equal(f.downloads.length, 0)
          assert.ok(f.toasts.every(t => !success.test(t)), 'pending must never announce success')
          release()
        }
        await click; await f.settle()
        if (mode === 'download') {
          assert.equal(f.downloads.length, 1)
          assert.equal(await f.downloads[0].blob.text(), payload)
          assert.match(f.toast.textContent, /文件下载/)
          assert.deepEqual(f.writes, [])
        } else if (['copy', 'pending'].includes(mode)) {
          assert.deepEqual(f.writes, [payload])
          assert.match(f.toast.textContent, /已复制.*不支持直接下载/)
          assert.equal(f.downloads.length, 0)
        } else {
          assert.equal(f.writes.length + f.downloads.length, 0)
          assert.ok(f.toasts.every(t => !success.test(t)))
          assert.match(f.toast.textContent, /失败.*重试/)
          if (mode !== 'rpc') {
            assert.equal(f.manual().value, payload, 'manual recovery retains every Unicode/whitespace byte')
            await f.button('关闭手动复制').emit('click')
            f.context.URL.createObjectURL = create
            await f.button(label).emit('click'); await f.settle()
            assert.equal(f.downloads.length, 1)
            assert.equal(await f.downloads[0].blob.text(), payload)
          }
        }
        assert.equal(f.saved(), before)
        assert.ok(f.button(label))
      })
    }
  }
  await check('ordinary reader copy awaits Unicode write, reports rejection and recovers with same selection', async () => {
    const f = await setup()
    f.api.state.tab = 'compare'; f.api.render(true); await f.settle()
    let release
    f.context.navigator.clipboard.writeText = text => new Promise(resolve => { release = () => { f.writes.push(text); resolve() } })
    f.select(unicode, ['para-p2'])
    await f.document.emit('selectionchange'); await f.document.emit('mouseup', { target: f.document.getElementById('para-p2') })
    const before = f.saved()
    const selection = f.api.state.selection
    const click = f.button('复制').emit('click'); await f.settle()
    assert.ok(release); assert.equal(f.writes.length, 0)
    assert.ok(f.toasts.every(t => !success.test(t)))
    release(); await click; await f.settle(); assert.deepEqual(f.writes, [unicode]); assert.equal(f.toast.textContent, '已复制')
    f.context.navigator.clipboard.writeText = () => Promise.reject(new Error('denied'))
    await vm.runInContext('copyText("拒绝后可重试")', f.context)
    assert.match(f.toast.textContent, /复制失败.*权限.*重试/)
    assert.equal(f.manual().value, '拒绝后可重试')
    f.context.navigator.clipboard.writeText = async text => { f.writes.push(text) }
    assert.equal(await vm.runInContext('copyText("恢复 αβ 🙂")', f.context), true)
    assert.equal(f.writes.at(-1), '恢复 αβ 🙂')
    assert.equal(f.saved(), before)
    assert.equal(f.api.state.selection, selection)
  })
  await check('shared download helper handles minimal payload without coercing zero, false or Unicode', async () => {
    const f = await setup()
    for (const content of ['', 0, false, unicode]) {
      f.context.payload = content
      assert.equal(await vm.runInContext('triggerDownload("最小.txt", payload)', f.context), 'download')
      assert.equal(await f.downloads.at(-1).blob.text(), String(content))
    }
  })
  for (const caller of ['local-answer', 'native-answer', 'formula', 'citation-copy', 'academic-copy', 'translation']) {
    await check(`ordinary copy caller ${caller}: real rendered control confirms the complete text`, async () => {
      const f = await setup()
      f.context.navigator.clipboard.writeText = async text => { f.writes.push(text) }
      f.context.content = unicode
      let button
      if (caller === 'local-answer') {
        vm.runInContext('document.body.append(renderMessage({role:"assistant",content},0))', f.context)
        button = f.document.querySelectorAll('.msg-actions button').at(-3)
      } else if (caller === 'native-answer') {
        // Host frames are a platform substitute; the actual fallback renderer/handler is unchanged.
        vm.runInContext('sessionMessages = () => [{role:"assistant",text:content}]; { const aside=document.createElement("aside");renderSessionChat(aside);document.body.append(aside) }', f.context)
        button = f.document.querySelectorAll('.msg-actions button').find(b => b.textContent === '复制')
      } else if (caller === 'formula') {
        vm.runInContext('document.body.append(...buildFormulaListNodes({items:[{tex:content,page:3}],loading:false,error:""},"paper-a"))', f.context)
        button = f.button('复制 LaTeX')
      } else if (caller === 'citation-copy') {
        Object.assign(f.api.state.citationsModal, { open: true, exportText: unicode })
        f.api.render(true); await f.settle(); button = f.button('一键复制')
      } else if (caller === 'academic-copy') {
        Object.assign(f.api.state.exportModal, { open: true, paperId: 'paper-a', data: { markdown: unicode }, loading: false })
        f.api.render(true); await f.settle(); button = f.button('一键复制')
      } else {
        // Exercise translation's own stream parser and generated card, without an external model.
        const originalFetch = f.context.fetch
        f.context.fetch = async (url, init) => {
          if (url !== '/paper-workbench/ai/translate') return originalFetch(url, init)
          const frame = new TextEncoder().encode('event: delta\ndata: ' + JSON.stringify({ text: unicode.trim() }) + '\n\nevent: done\ndata: {}\n\n')
          let done = false
          return { ok: true, headers: { get: () => 'text/event-stream' }, body: { getReader: () => ({ read: async () => done ? { done: true } : (done = true, { done: false, value: frame }) }) } }
        }
        await vm.runInContext('translateSelectionCard("original selected text", document.body)', f.context)
        await f.settle(); button = f.button('复制译文')
      }
      assert.ok(button, caller + ' copy control')
      await button.emit('click'); await f.settle()
      assert.deepEqual(f.writes, [caller === 'translation' ? unicode.trim() : unicode])
      assert.equal(f.toast.textContent, '已复制')
    })
  }
  for (const caller of ['prompts', 'citations', 'academic']) await check(`shared download caller ${caller}: rendered button awaits fallback`, async () => {
    const f = await setup()
    f.context.URL.createObjectURL = undefined
    let release, payload
    f.context.navigator.clipboard.writeText = text => new Promise(resolve => { payload = text; release = resolve })
    let button
    if (caller === 'prompts') {
      await vm.runInContext('openSettings()', f.context); await f.settle()
      await f.document.getElementById('prompts-toggle-btn').emit('click'); await f.settle()
      button = f.document.getElementById('prompts-export-btn')
    } else if (caller === 'citations') {
      Object.assign(f.api.state.citationsModal, { open: true, tab: 'export', exportText: unicode, exportFormat: 'bibtex', scope: 'current' })
      f.api.render(true); await f.settle()
      button = f.document.querySelectorAll('button').find(b => /^下载 /.test(b.textContent))
    } else {
      Object.assign(f.api.state.exportModal, { open: true, paperId: 'paper-a', data: { markdown: unicode }, loading: false })
      f.api.render(true); await f.settle()
      button = f.button('下载 .md')
    }
    assert.ok(button, caller + ' real download button')
    const click = button.emit('click'); await f.settle()
    assert.ok(release); assert.ok(f.toasts.every(t => !success.test(t)))
    assert.equal(payload, caller === 'prompts' ? JSON.stringify(snapshot, null, 2) : unicode)
    release(); await click; await f.settle()
    assert.match(f.toast.textContent, /已复制/)
    assert.equal(f.downloads.length, 0)
  })
}
