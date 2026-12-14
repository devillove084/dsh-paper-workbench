import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import fsp from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import vm from 'node:vm'

const source = await readFile(new URL('../assets/app/app.js', import.meta.url), 'utf8')
const origin = 'http://paper.test'
const paper = { id: 'paper-a', title: 'Paper A', pageCount: 6, status: 'reading', topics: [], tags: [] }
const other = { ...paper, id: 'paper-b', title: 'Paper B' }
const doc = {
  revision: 'revision-a',
  sections: [{ id: 's1', title: 'Introduction', page: 1 }, { id: 's2', title: 'Methods', page: 3 }],
  paragraphs: [
    { id: 'p1', blockId: 'b-one', section: 's1', page: 1, kind: 'body', hash: 'hash-one', text: 'First paragraph with $x^2 + y^2 = z^2$ inline formula.' },
    { id: 'p2', blockId: 'b-two', section: 's2', page: 3, kind: 'body', hash: 'hash-two', text: 'Second paragraph.' },
  ],
}

// Only platform boundaries are doubled: the unmodified application script runs its real boot/render/handlers.
class Element {
  constructor(tag = 'div', text = '') {
    this.tagName = tag.toUpperCase(); this.nodeType = tag === '#text' ? 3 : 1
    this.children = []; this.attributes = {}; this.listeners = {}; this.style = {}; this.dataset = {}
    this._text = text; this.scrollTop = 0; this.scrollHeight = 100; this.clientHeight = 100
    this.value = ''; this.hidden = false
    this.classList = {
      contains: name => this.className.split(/\s+/).includes(name),
      add: (...names) => { this.className = [...new Set([...this.className.split(/\s+/).filter(Boolean), ...names])].join(' ') },
      remove: (...names) => { this.className = this.className.split(/\s+/).filter(name => !names.includes(name)).join(' ') },
      toggle: (name, on) => { const next = on === undefined ? !this.classList.contains(name) : on; this.classList[next ? 'add' : 'remove'](name); return next },
    }
  }
  get className() { return this.attributes.class || '' }
  set className(value) { this.attributes.class = value }
  get id() { return this.attributes.id || '' }
  set id(value) { this.attributes.id = value }
  get textContent() { return this._text + this.children.map(child => child.textContent).join('') }
  set textContent(value) { this._text = String(value); this.children = [] }
  set innerHTML(value) { this.textContent = value }
  get parentNode() { return this.parentElement }
  setAttribute(key, value) { this.attributes[key] = String(value); if (key === 'disabled') this.disabled = true }
  getAttribute(key) { return this.attributes[key] ?? null }
  removeAttribute(key) { delete this.attributes[key] }
  append(...nodes) { for (let node of nodes.flat()) { if (!(node instanceof Element)) node = new Element('#text', String(node)); node.parentElement = this; this.children.push(node) } }
  prepend(...nodes) { const list = nodes.flat().map(node => { if (!(node instanceof Element)) node = new Element('#text', String(node)); node.parentElement = this; return node }); this.children.unshift(...list) }
  replaceChildren(...nodes) { this._text = ''; this.children = []; this.append(...nodes) }
  remove() { if (this.parentElement) this.parentElement.children = this.parentElement.children.filter(node => node !== this) }
  insertBefore(node, next) { const index = this.children.indexOf(next); if (index < 0) return this.append(node); node.parentElement = this; this.children.splice(index, 0, node) }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn) }
  removeEventListener(type, fn) { this.listeners[type] = (this.listeners[type] || []).filter(item => item !== fn) }
  async emit(type, extra = {}) { const event = { target: this, currentTarget: this, preventDefault() {}, stopPropagation() {}, ...extra }; for (const fn of this.listeners[type] || []) await fn(event) }
  matches(selector) {
    const attrs = [...selector.matchAll(/\[([^=\]]+)(?:="([^"]*)")?\]/g)]
    selector = selector.replace(/\[[^\]]+\]/g, '')
    if (attrs.some(([, key, value]) => !Object.hasOwn(this.attributes, key) || (value !== undefined && this.getAttribute(key) !== value))) return false
    const tag = /^[\w-]+/.exec(selector)?.[0]
    if (tag && this.tagName !== tag.toUpperCase()) return false
    const id = /#([\w-]+)/.exec(selector)?.[1]
    if (id && this.id !== id) return false
    return [...selector.matchAll(/\.([\w-]+)/g)].every(([, name]) => this.classList.contains(name))
  }
  closest(selector) { for (let node = this; node; node = node.parentElement) if (selector.split(',').some(part => node.matches(part.trim()))) return node; return null }
  querySelectorAll(selector) {
    const selectors = selector.split(',').map(part => part.trim().split(/\s+/))
    const out = []
    const visit = node => { for (const child of node.children) { if (selectors.some(parts => {
      if (!child.matches(parts.at(-1))) return false
      let ancestor = child.parentElement
      for (let index = parts.length - 2; index >= 0; index--) { while (ancestor && !ancestor.matches(parts[index])) ancestor = ancestor.parentElement; if (!ancestor) return false; ancestor = ancestor.parentElement }
      return true
    })) out.push(child); visit(child) } }
    visit(this); return out
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null }
  contains(node) { return node === this || this.children.some(child => child.contains(node)) }
  scrollIntoView() { this.scrolled = true }
  focus() {}
  getBoundingClientRect() { return { left: 30, top: 80 } }
}

async function fixture(search = '?embed=1&native=1', transport = async () => undefined, seed = [], options = {}) {
  const downloads = [], blobs = new Map()
  class DownloadURL extends URL {
    static createObjectURL(blob) { const url = 'blob:fixture-' + blobs.size; blobs.set(url, blob); return url }
    static revokeObjectURL() {}
  }
  const body = new Element('body'); const html = new Element('html'); html.append(body)
  const app = new Element(); app.id = 'app'; const toast = new Element(); toast.id = 'toast'; body.append(app, toast)
  const document = Object.assign(new Element('document'), { body, documentElement: html, createElement: tag => {
    const node = new Element(tag)
    if (tag === 'a') node.click = () => downloads.push({ filename: node.download, blob: blobs.get(node.href) })
    return node
  }, createTextNode: text => new Element('#text', text), getElementById: id => html.querySelector('#' + id) })
  document.append(html)
  const messages = [], requests = [], errors = [], observers = []
  const parent = { postMessage(data, targetOrigin) { messages.push({ data: structuredClone(data), origin: targetOrigin }) } }
  const location = new URL('/paper-workbench/app' + search, origin)
  let selection = null
  const window = Object.assign(new Element('window'), { parent, location, innerWidth: 1200, crypto: { randomUUID: () => 'request-' + (messages.length + 1) }, getSelection: () => selection, confirm: () => true })
  const values = new Map(seed), timers = new Map()
  const media = Object.assign(new Element('media'), { matches: false })
  window.matchMedia = () => media
  let nextTimer = 1
  const fetch = async (url, init = {}) => {
    const args = init.body ? JSON.parse(init.body) : {}; requests.push({ url, args })
    const intercepted = await transport(url, init)
    if (intercepted !== undefined) return intercepted
    if (url === '/paper-workbench/ai/translate') return { ok: true, headers: { get: () => 'text/event-stream' }, body: { getReader: () => ({ read: async () => ({ done: true }) }) } }
    const method = url.split('/api/')[1]
    const data = {
      health: { phase: 'p3', session: { available: true }, ai: { adhoc: true } },
      'ai.models': { ready: true, models: [] }, 'ai.settings.get': { config: {} },
      'library.list': { items: [paper, other], topics: [] }, 'ui.get': { state: {} }, 'ui.set': {},
      'conv.list': { items: [], activeId: '' }, 'chat.get': { messages: [] },
      'library.get': { meta: { ...(args.id === other.id ? other : paper) }, notes: { highlights: [] } },
      'pdf.text': { pages: [{ w: 600, h: 800, blocks: [] }] }, 'pdf.info': { pages: 6 }, 'library.update': {},
      'doc.get': { doc: structuredClone(doc), trans: { entries: { 'hash-one': { zh: '缓存译文' } } } },
      'figures.list': { figures: [] }, 'layout.status': {},
    }
    if (!Object.hasOwn(data, method)) throw new Error('Unexpected request: ' + url)
    return { ok: true, json: async () => ({ ok: true, value: data[method] }) }
  }
  const context = vm.createContext({ window, document, location, Node: Element, Element, URL: DownloadURL, Blob, URLSearchParams, AbortController, TextDecoder, structuredClone,
    crypto: window.crypto, navigator: { clipboard: { writeText: async () => {} } }, fetch,
    localStorage: { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) },
    setTimeout: (fn, ms) => {
      const id = nextTimer++, timer = { fn, ms }
      timers.set(id, timer)
      if (options.realTimers && ms === 400) timer.native = setTimeout(() => { timers.delete(id); fn() }, ms)
      return id
    },
    clearTimeout: id => { clearTimeout(timers.get(id)?.native); timers.delete(id) }, setInterval: () => 1, clearInterval() {},
    console: { ...console, error: (...args) => errors.push(args) },
    IntersectionObserver: class { constructor(callback, options) { this.callback = callback; this.options = options; this.nodes = []; observers.push(this) } observe(node) { this.nodes.push(node) } disconnect() {} },
  })
  vm.runInContext(source, context, { filename: 'assets/app/app.js' })
  const settle = async () => { for (let i = 0; i < 8; i++) await new Promise(resolve => setImmediate(resolve)); assert.deepEqual(errors, [], 'application boot should succeed') }
  await settle()
  return { context, window, document, app, toast, messages, requests, observers, downloads, values, timers, media, api: window.__pb, settle,
    session() { return JSON.parse(JSON.stringify(vm.runInContext('loadSession()', context))) },
    dispose() { for (const timer of timers.values()) clearTimeout(timer.native); timers.clear() },
    async flushSave() { for (const [id, timer] of [...timers]) if (timer.ms === 400) { clearTimeout(timer.native); timers.delete(id); timer.fn() } await settle() },
    async receive(data, extra = {}) { await window.emit('message', { data: { __pb: true, v: 2, ...data }, source: parent, origin, ...extra }); await settle() },
    async open(id = paper.id) { await window.__pb.openPaper(id); await settle() },
    button(text) { const node = document.querySelectorAll('button').find(node => node.textContent === text); assert.ok(node, 'button: ' + text); return node },
    select(text, ids = ['para-p1', 'para-p2']) { const nodes = ids.map(id => document.getElementById(id)); selection = { rangeCount: 1, anchorNode: nodes[0], toString: () => text, getRangeAt: () => ({ intersectsNode: node => nodes.includes(node), getBoundingClientRect: () => ({ left: 30, top: 80 }) }) } },
    clearSelection() { selection = null },
  }
}

let passed = 0
let failed = 0
async function check(name, run) {
  try { await run(); console.log('PASS  ' + name); passed++ }
  catch (error) { console.error('FAIL  ' + name, error); failed++ }
}

await check('open log drawer follows the active paper', async () => {
  const reads = []
  const f = await fixture('?embed=1&native=1', async (url, init) => {
    if (!url.endsWith('/api/logs.list')) return
    const { id } = JSON.parse(init.body)
    reads.push(id)
    return { ok: true, json: async () => ({ ok: true, value: { events: [{ message: 'Existing ' + id, level: 'info' }], lastSeq: 1 } }) }
  })
  const toggle = async () => {
    await f.document.getElementById('logs-toggle').emit('click')
    await f.settle()
  }
  const drawerText = () => f.document.querySelector('.log-drawer')?.textContent
  await f.open(paper.id)
  await toggle()
  assert.match(drawerText(), /Existing paper-a/)
  assert.ok(f.api.state.logs.timer)
  await f.open(other.id)
  assert.equal(f.api.state.logs.open, true)
  assert.match(drawerText(), /Existing paper-b/)
  assert.doesNotMatch(drawerText(), /Existing paper-a/)
  assert.ok(f.api.state.logs.timer)
  await f.open(other.id)
  assert.match(drawerText(), /Existing paper-b/)
  assert.ok(f.api.state.logs.timer)
  assert.deepEqual(reads, [paper.id, other.id, other.id])
  await toggle()
  await f.open(paper.id)
  assert.equal(f.api.state.logs.timer, null)
  assert.deepEqual(reads, [paper.id, other.id, other.id])
})


// Range.cloneContents() returns a fragment, without Element APIs or a tagName.
const { checkLogDrawerLifecycle } = await import('./fixtures/log-drawer-lifecycle.mjs')
await checkLogDrawerLifecycle(check, fixture)

const selectionFragment = (...childNodes) => ({ nodeType: 11, childNodes })

// Exercise both real standalone composers, with only their request transport doubled.
const chatReply = value => ({ ok: true, json: async () => ({ ok: true, value }) })
const chatStream = () => ({ ok: true, headers: { get: () => 'text/event-stream' },
  body: { getReader: () => ({ read: async () => ({ done: true }) }) } })

// Search the real application through input/Enter; only the RPC response order is controlled.
async function searchFixture() {
  const pending = []
  const f = await fixture('?embed=1&native=1', async (url, init = {}) => {
    if (!url.endsWith('/api/search.doc')) return
    return new Promise((resolve, reject) => pending.push({ args: JSON.parse(init.body), resolve, reject }))
  })
  await f.open()
  await f.button('🔍').emit('click')
  const submit = async query => {
    const input = f.document.getElementById('search-input')
    input.value = query
    await input.emit('input')
    await input.emit('keydown', { key: 'Enter' })
    await f.settle()
  }
  const complete = async (index, outcome = 'second') => {
    if (outcome === 'failure') pending[index].reject(new Error('search failure ' + index))
    else pending[index].resolve(chatReply({ hits: outcome === 'empty' ? [] : [{
      kind: 'paragraph', key: outcome === 'first' ? 'hash-one' : 'hash-two', page: outcome === 'first' ? 1 : 3,
      text: outcome === 'first' ? doc.paragraphs[0].text : doc.paragraphs[1].text, at: 0,
    }] }))
    await f.settle()
  }
  return { ...f, pending, submit, complete }
}

for (const staleOutcome of ['first', 'failure']) {
  for (const action of ['newer success', 'newer failure', 'clear', 'newer pending', 'switch paper', 'ABA']) {
    await check('search ' + action + ' rejects stale ' + staleOutcome + ' result/error/busy/render/navigation', async () => {
      const f = await searchFixture()
      await f.submit('First')
      assert.equal(f.pending[0].args.query, 'First')
      if (action.startsWith('newer')) {
        await f.submit('Second')
        assert.equal(f.pending[1].args.query, 'Second')
        if (action === 'newer success') {
          await f.complete(1)
          assert.equal(f.api.state.search.hits[0].key, 'hash-two')
          assert.ok(f.document.getElementById('para-p2').classList.contains('flash'))
        }
        if (action === 'newer failure') {
          await f.complete(1, 'failure')
          assert.equal(f.api.state.search.error, 'search failure 1')
        }
      } else if (action === 'clear') {
        await f.submit('')
        assert.equal(f.pending.length, 1, 'empty query sends no RPC')
        assert.equal(f.api.state.search.busy, false, 'clear ends the pending search state')
        assert.equal(f.api.state.search.active, 0)
        assert.equal(f.api.state.search.hits.length, 0)
      } else {
        await f.open(other.id)
        if (action === 'ABA') await f.open(paper.id)
      }
      const before = JSON.stringify(f.api.state.search)
      const rendered = f.app.children[0]
      const paragraph = f.document.getElementById('para-p1')
      await f.complete(0, staleOutcome)
      assert.equal(JSON.stringify(f.api.state.search), before, 'stale completion leaves current search intact')
      assert.equal(f.app.children[0], rendered, 'stale completion does not repaint')
      assert.equal(paragraph.scrolled, undefined, 'stale completion never navigates to the old paragraph')
      assert.equal(paragraph.classList.contains('flash'), false)
      if (action === 'newer pending') {
        assert.equal(f.api.state.search.busy, true, 'old completion cannot end newer busy')
        await f.complete(1)
        assert.equal(f.api.state.search.busy, false)
        assert.equal(f.api.state.search.hits[0].key, 'hash-two')
      }
    })
  }
}

await check('search normal success, no hits, current error and recovery remain usable', async () => {
  const f = await searchFixture()
  await f.submit('First')
  await f.complete(0, 'first')
  assert.equal(f.api.state.search.hits[0].key, 'hash-one')
  assert.equal(f.api.state.search.busy, false)
  assert.ok(f.document.getElementById('para-p1').scrolled)
  await f.submit('absent')
  await f.complete(1, 'empty')
  assert.equal(f.api.state.search.hits.length, 0)
  assert.equal(f.api.state.search.error, '没有命中')
  await f.submit('failed')
  await f.complete(2, 'failure')
  assert.equal(f.api.state.search.error, 'search failure 2')
  assert.equal(f.api.state.search.busy, false)
  await f.submit('Second')
  await f.complete(3)
  assert.equal(f.api.state.search.error, '')
  assert.equal(f.api.state.search.hits[0].key, 'hash-two')
  assert.ok(f.document.getElementById('para-p2').scrolled)
})

const chatKeys = [
  { name: 'composing Enter', key: 'Enter', isComposing: true, keyCode: 13, composing: true },
  { name: 'composing Enter 229', key: 'Enter', isComposing: true, keyCode: 229, composing: true },
  { name: 'unflagged Enter 229', key: 'Enter', keyCode: 229, composing: true },
  { name: 'compositionend before Enter 229', key: 'Enter', isComposing: false, keyCode: 229, ended: true, composing: true },
  { name: 'composing letter', key: 'n', isComposing: true, keyCode: 78, composing: true },
  { name: 'letter 229', key: 'n', isComposing: false, keyCode: 229, composing: true },
  { name: 'Shift+Enter', key: 'Enter', shiftKey: true, isComposing: false, keyCode: 13 },
  { name: 'ordinary English Enter', key: 'Enter', isComposing: false, keyCode: 13, sends: true },
  { name: 'legacy ordinary Enter', key: 'Enter', sends: true },
  { name: 'Enter after compositionend', key: 'Enter', isComposing: false, keyCode: 13, ended: true, sends: true },
  { name: 'button after compositionend', click: true, ended: true, sends: true },
]
for (const mode of ['local', 'session']) {
  for (const scenario of chatKeys) {
    await check('standalone ' + mode + ' composer: ' + scenario.name, async () => {
      const sent = []
      const f = await fixture('?embed=1', async (url, init = {}) => {
        if (url === '/paper-workbench/ai/chat' || url.endsWith('/api/session.ask')) {
          sent.push({ url, body: JSON.parse(init.body) })
          return url.endsWith('/ai/chat') ? chatStream() : chatReply({})
        }
        if (url.startsWith('/paper-workbench/session/follow')) return chatStream()
        if (url.endsWith('/api/health')) return chatReply({ phase: 'p3', session: { available: mode === 'session' }, ai: { adhoc: true } })
        if (url.endsWith('/api/conv.list')) return chatReply({ items: [{ id: 'conv-synthetic', title: 'Synthetic chat', sessionId: 'session-synthetic', paperIds: ['paper-a'], attachments: [] }], activeId: 'conv-synthetic' })
        if (url.endsWith('/api/session.snapshot')) return chatReply({ frames: [] })
        if (url.endsWith('/api/history.record')) return chatReply({})
      })
      await f.open()
      assert.equal(f.api.state.chatMode, mode)
      const input = f.document.getElementById('chat-input')
      const draft = scenario.ended || scenario.composing ? '请解释这一段的实验结果' : 'Explain this experiment'
      input.value = draft
      if (scenario.ended || scenario.composing) await input.emit('compositionstart')
      await input.emit('input', { isComposing: !!scenario.composing })
      if (scenario.ended) await input.emit('compositionend')
      let prevented = 0
      if (scenario.click) await f.button('发送').emit('click')
      else await input.emit('keydown', { ...scenario, preventDefault() { prevented++ } })
      await f.settle()
      assert.equal(sent.length, scenario.sends ? 1 : 0, 'submission count')
      assert.equal(prevented, scenario.sends && !scenario.click ? 1 : 0, 'keyboard default')
      if (!scenario.sends) {
        assert.equal(f.api.state.chat.draft, draft, 'draft survives')
        assert.equal(f.document.getElementById('chat-input'), input, 'composer stays mounted')
        assert.equal(input.value, draft, 'editable input survives')
        if (!scenario.ended) await input.emit('compositionend')
        // Continue editing the same node, then deliberately send without a timer/key-up.
        input.value = draft + '，以及局限'
        await input.emit('input')
        await input.emit('keydown', { key: 'Enter', isComposing: false, keyCode: 13, preventDefault() { prevented++ } })
        await f.settle()
        assert.equal(prevented, 1, 'the next ordinary Enter is not swallowed')
      }
      assert.equal(sent.length, 1, 'exactly one deliberate submission')
      const expected = scenario.sends ? draft : draft + '，以及局限'
      assert.equal(sent[0].url, mode === 'local' ? '/paper-workbench/ai/chat' : '/paper-workbench/api/session.ask')
      assert.equal(mode === 'local' ? sent[0].body.messages.at(-1).content : sent[0].body.text, expected, 'complete submitted text')
      assert.equal(f.api.state.chat.draft, '', 'successful send clears draft')
      await f.document.getElementById('chat-input').emit('keydown', { key: 'Enter', keyCode: 13 })
      await f.settle()
      assert.equal(sent.length, 1, 'empty follow-up Enter cannot duplicate submission')
    })
  }
}

await check('standalone local composer keeps the reply and shows a failed history save', async () => {
  const f = await fixture('?embed=1', async url => {
    if (url.endsWith('/api/health')) return chatReply({ phase: 'p3', session: { available: false }, ai: { adhoc: true } })
    if (url !== '/paper-workbench/ai/chat') return
    const chunks = ['event: done\ndata: {"text":"仍可见的回答","historySaved":false}\n\nevent: end\ndata: {"ok":true,"historySaved":false}\n\n']
    return { ok: true, headers: { get: () => 'text/event-stream' }, body: { getReader: () => ({
      read: async () => chunks.length ? { done: false, value: new TextEncoder().encode(chunks.shift()) } : { done: true },
    }) } }
  })
  await f.open()
  const input = f.document.getElementById('chat-input')
  input.value = '说明这段'
  await input.emit('input')
  await f.button('发送').emit('click')
  await f.settle()
  assert.match(f.document.querySelector('.chat-messages').textContent, /仍可见的回答/)
  assert.match(f.document.querySelector('.chat-error')?.textContent || '', /未保存/)
})

const bookmarkReply = value => ({ ok: true, json: async () => ({ ok: true, value }) })
const missingDocBookmarks = async url => {
  if (url.endsWith('/library.get')) return bookmarkReply({ meta: { ...paper }, outline: [{ title: 'Methods', page: 3 }], notes: { highlights: [] } })
  if (url.endsWith('/doc.get')) return { ok: true, json: async () => ({ ok: false, error: 'SYNTHETIC_DOC_UNAVAILABLE' }) }
}
for (const activation of ['click', 'Enter', ' ']) {
  await check('missing doc bookmark mounts original page via ' + JSON.stringify(activation), async () => {
    const f = await fixture(undefined, missingDocBookmarks)
    await f.open()
    const jump = f.document.querySelector('.outline-jump')
    await jump.emit(activation === 'click' ? 'click' : 'keydown', { key: activation })
    await f.settle()
    assert.equal(f.api.state.tab, 'page')
    assert.ok(f.document.querySelector('.page-wrap[data-page="3"]'))
    assert.deepEqual(f.requests.filter(item => item.url.endsWith('/pdf.text')).at(-1).args.pages, [3])
    assert.equal(f.messages.findLast(item => item.data.type === 'reader-state').data.paper.page, 3)
  })
}
await check('a missing chapter target cannot publish a completed reader location', async () => {
  const f = await fixture(undefined, missingDocBookmarks)
  await f.open()
  // Simulate a removed target/current paper after the control was rendered.
  const jump = f.document.querySelector('.outline-jump')
  const count = f.messages.length
  f.api.state.current = null
  await jump.emit('click'); await f.settle()
  assert.equal(f.messages.length, count)
  assert.equal(f.api.state.page, 1)
})
await check('bookmark fallback waits for the original page before publishing its location', async () => {
  let release
  const pending = new Promise(resolve => { release = resolve })
  const f = await fixture(undefined, async (url, init) => {
    if (url.endsWith('/pdf.text') && JSON.parse(init.body).pages[0] === 3) {
      await pending
      return bookmarkReply({ pages: [{ w: 600, h: 800, blocks: [] }] })
    }
    return missingDocBookmarks(url)
  })
  await f.open()
  const count = f.messages.length
  await f.document.querySelector('.outline-jump').emit('click'); await f.settle()
  assert.equal(f.document.querySelector('.page-wrap[data-page="3"]'), null)
  assert.equal(f.messages.length, count, 'no completed location while the target has not mounted')
  release(); await f.settle()
  assert.ok(f.document.querySelector('.page-wrap[data-page="3"]'))
  assert.equal(f.messages.at(-1).data.paper.page, 3)
})
await check('original-page navigation aligns the page inside an offset scroll container', async () => {
  // Model a scroll container below a 200px toolbar; offsetTop is relative to
  // its outer offset parent, whereas the visible page position is container-local.
  const rect = Element.prototype.getBoundingClientRect
  Object.defineProperty(Element.prototype, 'offsetTop', { configurable: true, get() {
    return this.classList.contains('page-wrap') ? 200 + (Number(this.getAttribute('data-page')) - 1) * 100 : 200
  } })
  Element.prototype.getBoundingClientRect = function () {
    if (this.classList.contains('page-scroll')) return { top: 200, left: 0 }
    if (this.classList.contains('page-wrap')) return { top: this.offsetTop - this.parentElement.scrollTop, left: 0 }
    return rect.call(this)
  }
  try {
    const f = await fixture(undefined, missingDocBookmarks); await f.open()
    await f.document.querySelector('.outline-jump').emit('click'); await f.settle()
    const scroll = f.document.querySelector('.page-scroll')
    const page = f.document.querySelector('.page-wrap[data-page="3"]')
    assert.equal(page.getBoundingClientRect().top, scroll.getBoundingClientRect().top)
    assert.equal(scroll.scrollTop, 200)
  } finally {
    Element.prototype.getBoundingClientRect = rect
    delete Element.prototype.offsetTop
  }
})
await check('normal chapter and original-page bookmarks retain their navigation', async () => {
  const f = await fixture(); await f.open()
  const methods = f.document.querySelectorAll('.outline-item').find(node => node.getAttribute('title') === 'Methods')
  await methods.querySelector('.outline-jump').emit('click'); await f.settle()
  assert.equal(f.api.state.tab, 'compare')
  assert.equal(f.document.getElementById('sec-s2').scrolled, true)
  const p = await fixture(undefined, missingDocBookmarks); await p.open()
  await p.button('先看原文页').emit('click'); await p.settle()
  await p.document.querySelector('.outline-jump').emit('click'); await p.settle()
  assert.ok(p.document.querySelector('.page-wrap[data-page="3"]'))
  const requests = p.requests.length
  for (const page of [0, -1, 2.5]) await p.receive({ type: 'reader-navigate', paperId: paper.id, page })
  assert.equal(p.requests.length, requests)
  await p.receive({ type: 'reader-navigate', paperId: paper.id, page: 7 })
  assert.equal(p.api.state.page, 6)
  assert.ok(p.document.querySelector('.page-wrap[data-page="6"]'))
})

await check('native boot emits reader state without mounting or loading legacy conversations', async () => {
  const f = await fixture()
  assert.equal(f.document.querySelector('.chat'), null)
  assert.equal(f.document.getElementById('split-chat'), null)
  assert.equal(f.requests.some(request => /conv\.|chat\.|session\/follow/.test(request.url)), false)
  assert.deepEqual(f.messages.filter(item => item.data.type === 'reader-state'), [{ origin, data: { __pb: true, v: 2, type: 'reader-state', paper: null } }])
})

await check('standalone boot keeps its existing chat and conversation loading', async () => {
  const f = await fixture('')
  assert.ok(f.document.querySelector('.chat'))
  assert.ok(f.requests.some(request => request.url.endsWith('/conv.list')))
  assert.equal(f.messages.length, 0)
})

await check('selection over 800 characters reaches the parent verbatim, with stable source identity', async () => {
  const f = await fixture()
  await f.open()
  await f.receive({ type: 'native-state', available: true, open: true, conversationId: 'c-one' })
  const text = '选中的正文 $x^2$。\n'.repeat(350)
  f.select(text)
  await f.document.getElementById('para-p1').emit('dblclick')
  const request = f.messages.findLast(item => item.data.type === 'paper-ask').data
  assert.equal(request.text, '讲解这段选中的原文：\n> ' + text)
  assert.equal(request.paperId, paper.id)
  assert.equal(request.blockId, 'b-one')
  assert.equal(request.revision, 'revision-a')
  assert.equal(request.scope, 'selection')
  assert.equal(f.requests.some(r => /chat.get|chat.save|session.ask|session\/follow/.test(r.url)), false)
  await f.receive({ type: 'paper-result', requestId: request.requestId, ok: true, message: '已发送一次' })
  assert.equal(f.toast.textContent, '已发送一次')
})

await check('bridge rejects unrelated windows and origins and switches only to the cited revision', async () => {
  const f = await fixture()
  await f.open()
  const target = { type: 'reader-navigate', paperId: paper.id, page: 3, blockId: 'b-two', revision: 'revision-a' }
  await f.receive(target, { source: {} })
  await f.receive(target, { origin: 'https://foreign.example' })
  assert.equal(f.api.state.page, 1)
  await f.receive(target)
  assert.equal(f.api.state.page, 3)
  assert.equal(f.api.state.tab, 'compare')
  assert.equal(f.document.getElementById('para-p2').scrolled, true)
  await f.receive({ ...target, revision: 'old-revision', page: 4 })
  assert.equal(f.api.state.page, 4)
  assert.equal(f.api.state.tab, 'page')
  assert.match(f.toast.textContent, /版本已变化/)
})

await check('native toggle goes to the parent, and translation remains a separate model request', async () => {
  const f = await fixture()
  await f.open()
  await f.document.querySelector('[data-pane="chat"]').emit('click')
  assert.equal(f.messages.at(-1).data.type, 'native-toggle')
  const count = f.messages.filter(item => item.data.type === 'paper-ask').length
  f.select('First paragraph.', ['para-p1'])
  f.api.translateSelection('First paragraph.')
  await f.settle()
  assert.equal(f.requests.filter(r => r.url === '/paper-workbench/ai/translate').length, 1)
  assert.equal(f.messages.filter(item => item.data.type === 'paper-ask').length, count)
  assert.equal(f.api.state.trans['hash-one'].zh, '缓存译文')
})

await check('an explicit chapter question is not redirected to a leftover selection', async () => {
  const f = await fixture()
  await f.open()
  await f.receive({ type: 'native-state', available: true, open: true, conversationId: 'c-one' })
  f.select('First paragraph.', ['para-p1'])
  const buttons = f.document.querySelectorAll('button').filter(node => node.getAttribute('title') === '让对话讲解本节')
  await buttons[1].emit('click')
  const request = f.messages.findLast(item => item.data.type === 'paper-ask').data
  assert.equal(request.sectionId, 's2')
  assert.equal(request.page, 3)
  assert.equal(request.blockId, null)
  assert.equal(request.scope, 'section')
})

await check('the floating native action preserves full text and its source after selection collapses', async () => {
  const f = await fixture()
  await f.open()
  await f.receive({ type: 'native-state', available: true, open: true, conversationId: 'c-one' })
  const text = 'Selected source with equation $x^2$.\n'.repeat(150)
  f.select(text, ['para-p2'])
  await f.document.emit('selectionchange')
  await f.document.emit('mouseup', { target: f.document.getElementById('para-p2') })
  f.clearSelection()
  await f.button('讲解选中').emit('click')
  const request = f.messages.findLast(item => item.data.type === 'paper-ask').data
  assert.ok(request.text.includes(text), 'full selected text must be retained')
  assert.equal(request.scope, 'selection')
  assert.equal(request.page, 3)
  assert.equal(request.blockId, 'b-two')

  // Test 引用追问 (paper-draft) sends blockquote + citation without auto-prompting
  f.select('Quoted snippet for follow-up.', ['para-p2'])
  await f.document.emit('selectionchange')
  await f.document.emit('mouseup', { target: f.document.getElementById('para-p2') })
  f.clearSelection()
  await f.button('引用追问').emit('click')
  const draftMsg = f.messages.findLast(item => item.data.type === 'paper-draft')?.data
  assert.ok(draftMsg, '引用追问 should post paper-draft to native host')
  assert.match(draftMsg.text, /> Quoted snippet for follow-up\./)
  assert.match(draftMsg.text, /\[p\.3\]/)
})

await check('native reading actions expose whole-paper scope and connection status without repainting selections', async () => {
  const f = await fixture()
  await f.open()
  const original = f.document.getElementById('para-p1')
  assert.equal(f.document.getElementById('translate-toggle'), null, 'conflicting • 译 switch must be removed')
  assert.match(f.document.getElementById('native-reader-status')?.textContent || '', /尚未连接/)
  await f.receive({ type: 'native-state', available: true, open: false, conversationId: 'c-one' })
  assert.equal(f.document.getElementById('para-p1'), original, 'connection status must not replace reader nodes')
  assert.equal(f.document.getElementById('native-reader-status').textContent, '')
  f.select('leftover selected paragraph', ['para-p1'])
  await f.button('全文导读').emit('click')
  const request = f.messages.findLast(item => item.data.type === 'paper-ask').data
  assert.equal(request.scope, 'paper')
  assert.equal(request.paperId, paper.id)
  assert.equal(request.blockId, null)
  await f.receive({ type: 'native-state', available: false, open: false })
  assert.match(f.document.getElementById('native-reader-status').textContent, /尚未连接/)
  assert.equal(f.button('全文导读').disabled, true)
})

await check('library comparison keeps both selected papers without requiring one to be open', async () => {
  const f = await fixture()
  await f.receive({ type: 'native-state', available: true, open: true, conversationId: 'c-one' })
  f.api.state.picked.add(paper.id)
  f.api.state.picked.add(other.id)
  f.api.render()
  await f.button('对比综述 (2)').emit('click')
  const request = f.messages.findLast(item => item.data.type === 'paper-ask')?.data
  assert.ok(request, 'comparison should reach the same native bridge')
  assert.equal(request.scope, 'papers')
  assert.deepEqual(request.paperIds, [paper.id, other.id])
  assert.ok(request.text.includes(paper.id) && request.text.includes(other.id))
})

const response = value => ({ ok: true, json: async () => ({ ok: true, value }) })
const third = { ...paper, id: 'paper-c', title: 'Paper C', topics: ['Other group'] }
for (const { action, picked, expected } of [
  { action: 'remove last selection', picked: [paper], expected: [] },
  { action: 'remove one of two', picked: [paper, other], expected: [other] },
  { action: 'remove one of three', picked: [paper, other, third], expected: [other, third] },
  { action: 'remove unselected', picked: [other, third], expected: [other, third] },
  { action: 'cancel', picked: [paper, other], expected: [paper, other] },
  { action: 'failure', picked: [paper, other], expected: [paper, other] },
]) {
  await check('library comparison after removal: ' + action, async () => {
    let items = [paper, other, third]
    const f = await fixture(undefined, async (url, init) => {
      if (url.endsWith('/api/library.list')) return response({ items })
      if (!url.endsWith('/api/library.remove')) return
      if (action === 'failure') throw new Error('请重试')
      const { id } = JSON.parse(init.body)
      items = items.filter(item => item.id !== id)
      return response({ id })
    })
    await f.receive({ type: 'native-state', available: true, open: true, conversationId: 'c-one' })
    await f.button('全部展开').emit('click')
    for (const item of picked) {
      const row = f.document.querySelectorAll('.paper-row').find(node => node.getAttribute('title') === item.title)
      const box = row.querySelector('input[type="checkbox"]')
      box.checked = true
      await box.emit('click')
    }
    await f.open(paper.id)
    await f.button('全部收起').emit('click')
    assert.equal(f.document.querySelectorAll('.paper-row').length, 0)
    f.window.confirm = () => action !== 'cancel'
    await f.button('移出').emit('click')
    if (action === 'cancel') assert.equal(f.requests.some(r => r.url.endsWith('/api/library.remove')), false)
    if (action === 'failure') assert.equal(f.toast.textContent, '移出失败：请重试')
    const ids = expected.map(item => item.id)
    assert.deepEqual([...f.api.state.picked], ids)
    if (!ids.length) {
      assert.equal(f.document.querySelectorAll('button').some(node => node.textContent.startsWith('对比综述')), false)
      return
    }
    await f.button(`对比综述 (${ids.length})`).emit('click')
    const asks = f.messages.filter(item => item.data.type === 'paper-ask')
    assert.deepEqual(asks.map(item => item.data.paperIds), ids.length < 2 ? [] : [ids])
    if (ids.length < 2) assert.equal(f.toast.textContent, '至少选 2 篇才能对比')
  })
}

await check('double-clicking a paragraph when browser auto-selects one word asks about the whole paragraph', async () => {
  const f = await fixture()
  await f.open()
  await f.receive({ type: 'native-state', available: true, open: true, conversationId: 'c-one' })
  f.select('First', ['para-p1'])
  await f.document.getElementById('para-p1').emit('dblclick')
  const request = f.messages.findLast(item => item.data.type === 'paper-ask').data
  assert.equal(request.text, '讲解这段选中的原文：\n> ' + doc.paragraphs[0].text)
  assert.equal(request.blockId, 'b-one')
  assert.equal(request.page, 1)
  assert.equal(request.sectionId, 's1')
  assert.equal(f.document.querySelector('#para-p1 .inline-math')?.getAttribute('data-tex'), '$x^2 + y^2 = z^2$')
})

await check('section citation jump, reading display modes, guide action, and general vault ask without open paper', async () => {
  const f = await fixture()
  await f.receive({ type: 'native-state', available: true, open: true, conversationId: 'c-one' })
  await f.button('在线检索').emit('click')
  await f.button('问笔记库').emit('click')
  const vaultAsk = f.messages.findLast(item => item.data.type === 'paper-ask')?.data
  assert.equal(vaultAsk?.scope, 'general')
  assert.equal(vaultAsk?.paperId, null)

  await f.open()
  await f.receive({ type: 'reader-navigate', paperId: paper.id, page: 3, sectionId: 's2', revision: 'revision-a' })
  assert.equal(f.api.state.tab, 'compare')
  assert.equal(f.api.state.sectionId, 's2')
  assert.equal(f.document.getElementById('sec-s2').scrolled, true)
  assert.equal(f.document.getElementById('sec-s2').classList.contains('flash'), true)

  await f.button('并排').emit('click')
  assert.equal(f.document.querySelector('.compare').classList.contains('side-by-side'), true)
  await f.button('原文').emit('click')
  assert.equal(f.document.querySelector('.compare').classList.contains('show-zh'), false)
  await f.button('只看译文').emit('click')
  assert.equal(f.document.querySelector('.compare').classList.contains('only-zh'), true)
  await f.button('双语').emit('click')
  assert.equal(f.document.querySelector('.compare').classList.contains('show-zh'), true)

  await f.button('全文导读').emit('click')
  const guideAsk = f.messages.findLast(item => item.data.type === 'paper-ask')?.data
  assert.equal(guideAsk?.scope, 'paper')
  assert.match(guideAsk?.text || '', /3 分钟阅读导览/)
})

for (const mode of ['original', 'translation', 'only-zh']) {
  await check('DocumentFragment selection reaches explain and translate with clean ' + mode + ' text', async () => {
    const f = await fixture()
    await f.open()
    await f.receive({ type: 'native-state', available: true, open: true, conversationId: 'c-one' })
    if (mode === 'only-zh') await f.button('只看译文').emit('click')
    const compare = f.document.querySelector('.compare')
    const para = f.document.getElementById('para-p1')
    const anchor = para.querySelector(mode === 'translation' ? '.para-zh' : '.para-orig')
    const node = (className, ...children) => {
      const el = new Element('span'); el.className = className; el.append(...children); return el
    }
    const math = (tex) => {
      const el = node('inline-math', 'rendered math'); el.setAttribute('data-tex', tex); return el
    }
    const excluded = ['formula-link', 'para-tools', 'para-collapse-bar', 'sel-trans', 'page-divider',
      'formula-meta', 'algo-ln', 'footnote-tag', 'ann-bubble', 'ann-insert-chip', 'ann-popover']
    const fragment = selectionFragment(
      node('para', node('para-orig', 'Alpha ', math('$x$'), ' beta'),
        node('para-zh', '中文 ', math('$y$'), ' 译文'), ...excluded.map(cls => node(cls, ' UI ' + cls))),
      node('para', node('para-orig', 'Gamma'), node('para-zh', '第二段')),
      { nodeType: 8, textContent: 'comment' },
    )
    const expected = mode === 'original' ? 'Alpha $x$ beta\nGamma' : '中文 $y$ 译文\n第二段'
    f.window.getSelection = () => ({ rangeCount: 1, anchorNode: anchor,
      toString: () => 'Alpha rendered math beta 中文 rendered math 译文 UI Gamma 第二段',
      getRangeAt: () => ({ commonAncestorContainer: compare, cloneContents: () => fragment,
        intersectsNode: el => el === para, getBoundingClientRect: () => ({ left: 40, top: 90 }) }),
    })
    // Actual listeners call liveReaderSelection() and selectionText(), not copied helpers.
    await f.document.emit('selectionchange')
    await para.emit('dblclick')
    assert.equal(f.messages.findLast(item => item.data.type === 'paper-ask')?.data.text,
      '讲解这段选中的原文：\n> ' + expected)
    await f.document.emit('mouseup', { target: anchor })
    assert.equal(f.api.state.selection.text, expected)
    f.window.getSelection = () => null
    await f.button('翻译').emit('click')
    await f.settle()
    assert.equal(f.requests.findLast(item => item.url === '/paper-workbench/ai/translate')?.args.text, expected)
  })
}

await check('selection cleanup preserves Text, Element, plain fragment and raw fallback boundaries', async () => {
  const f = await fixture()
  await f.open()
  const anchor = f.document.querySelector('.para-orig')
  const text = new Element('#text', 'selected text')
  const element = new Element('span'); element.append(text)
  const clean = (root, owner = anchor) => f.api.extractCleanSelection({ rangeCount: 1,
    toString: () => 'raw selection', getRangeAt: () => ({ cloneContents: () => root }),
  }, owner)
  assert.equal(clean(text), 'selected text')
  assert.equal(clean(element), 'selected text')
  assert.equal(clean(selectionFragment(text)), 'selected text')
  assert.equal(clean(selectionFragment(selectionFragment(text))), 'selected text')
  assert.equal(clean(selectionFragment()), 'raw selection')
  assert.equal(clean(element, new Element('div')), 'raw selection')
  assert.equal(f.api.extractCleanSelection({ rangeCount: 0, toString: () => 'raw selection' }, anchor), 'raw selection')
})

await check('floating translate button opens snippet card, supports 重译整段, clamps negative top, and extractCleanSelection preserves TeX', async () => {
  const f = await fixture()
  await f.open()
  await f.receive({ type: 'native-state', available: true, open: true, conversationId: 'c-one' })
  f.select('Second', ['para-p2'])
  // Simulate selection starting scrolled above viewport (top: -300)
  const p2 = f.document.getElementById('para-p2')
  f.window.innerHeight = 800
  const customRange = {
    intersectsNode: node => node === p2,
    getBoundingClientRect: () => ({ left: 40, top: -300 }),
  }
  const prevGetSel = f.window.getSelection
  f.window.getSelection = () => ({ rangeCount: 1, anchorNode: p2, toString: () => 'Second', getRangeAt: () => customRange })
  await f.document.emit('selectionchange')
  await f.document.emit('mouseup', { target: p2 })
  const menu = f.document.querySelector('.floating-menu')
  assert.ok(menu, 'floating menu should render')
  assert.ok(parseFloat(menu.style.top) >= 8, 'menu top must never be negative: ' + menu.style.top)
  assert.equal(menu.textContent.includes('解释公式/术语'), false, 'redundant 解释公式/术语 button must be removed')
  // Collapse selection before clicking 翻译 (real browser mousedown behavior)
  f.window.getSelection = () => null
  const beforeTrans = f.requests.filter(r => r.url === '/paper-workbench/ai/translate').length
  await f.button('翻译').emit('click')
  await f.settle()
  assert.ok(f.document.querySelector('.sel-trans'), 'must render anchored .sel-trans snippet card even when paragraph has key')
  const transReq = f.requests.filter(r => r.url === '/paper-workbench/ai/translate').at(-1)
  assert.equal(f.requests.filter(r => r.url === '/paper-workbench/ai/translate').length, beforeTrans + 1)
  assert.equal(transReq.args.text, 'Second', 'must send selected snippet text to ad-hoc translate')
  assert.equal(transReq.args.contextText, 'Second paragraph.', 'must include surrounding paragraph contextText')
  await f.button('重译整段').emit('click')
  await f.settle()
  const fullParaReq = f.requests.filter(r => r.url === '/paper-workbench/ai/translate').at(-1)
  assert.deepEqual(fullParaReq.args.keys, ['hash-two'], '重译整段 must retranslate the whole paragraph key')

  // Fragment fixture: bilingual selection strips .para-zh and keeps [data-tex]; interior math selection returns data-tex.
  const compare = f.document.querySelector('.compare')
  const cloneNode = node => {
    const copy = new Element(node.tagName.toLowerCase(), node._text)
    copy.attributes = { ...node.attributes }
    for (const child of node.children) copy.append(cloneNode(child))
    return copy
  }
  const p1 = f.document.getElementById('para-p1')
  f.window.getSelection = () => ({
    rangeCount: 1,
    anchorNode: p1,
    toString: () => 'dirty selection including 缓存译文 and katex spans',
    getRangeAt: () => ({
      commonAncestorContainer: compare,
      getBoundingClientRect: () => ({ left: 40, top: 90 }),
      cloneContents: () => {
        return selectionFragment(cloneNode(p1), cloneNode(p2))
      },
    }),
  })
  await f.document.emit('selectionchange')
  await f.document.emit('mouseup', { target: p1 })
  await f.button('讲解选中').emit('click')
  const cleanAsk = f.messages.findLast(item => item.data.type === 'paper-ask').data
  assert.match(cleanAsk.text, /\$x\^2 \+ y\^2 = z\^2\$/)
  assert.equal(cleanAsk.text.includes('缓存译文'), false, 'bilingual selection must strip .para-zh')

  const inlineMath = f.document.querySelector('#para-p1 .inline-math')
  f.window.getSelection = () => ({
    rangeCount: 1,
    anchorNode: inlineMath,
    toString: () => 'x2+y2=z2',
    getRangeAt: () => ({
      commonAncestorContainer: inlineMath,
      getBoundingClientRect: () => ({ left: 40, top: 90 }),
      cloneContents: () => selectionFragment(new Element('#text', 'x2+y2=z2')),
    }),
  })
  await f.document.emit('selectionchange')
  await f.document.emit('mouseup', { target: inlineMath })
  await f.button('讲解选中').emit('click')
  const mathAsk = f.messages.findLast(item => item.data.type === 'paper-ask').data
  assert.equal(mathAsk.text, '讲解这段选中的原文：\n> $x^2 + y^2 = z^2$')
  f.window.getSelection = prevGetSel
})

await check('compare typography renders algorithm box, equationNumber, footnote tag, caption prefix, page divider and cleans selection', async () => {
  const f = await fixture('?embed=1&native=1')
  await f.open(paper.id)
  await f.receive({ type: 'native-state', available: true, open: true, conversationId: 'c-one' })
  f.api.state.doc = {
    revision: 'rev-typo',
    sections: [{ id: 's1', title: '1 Method', page: 1 }],
    paragraphs: [
      { id: 'ptop', section: 's1', page: 1, kind: 'body', hash: 'h-top', text: 'Intro sentence on page one.' },
      { id: 'palg', section: 's1', page: 2, kind: 'algorithm', hash: 'h-alg', text: 'Algorithm 1: Retrieval block.\nfor i in 1..n do\n  return $x_i$ // finish' },
      { id: 'peq', section: 's1', page: 2, kind: 'formula', hash: 'h-eq', latex: 'y = x + 1', text: 'y = x + 1', equationNumber: '(3)' },
      { id: 'pfn', section: 's1', page: 2, kind: 'footnote', hash: 'h-fn', text: '1 Further details in appendix.' },
      { id: 'pcap', section: 's1', page: 2, kind: 'caption', hash: 'h-cap', text: 'Figure 2: Pipeline summary.' },
    ],
  }
  f.api.render()
  await f.settle()

  const divider = f.document.querySelector('.page-divider-btn')
  assert.ok(divider && divider.textContent === 'p.2', 'cross-page paragraph inside same section must render p.2 divider')
  const algNode = f.document.getElementById('para-palg')
  assert.ok(algNode.classList.contains('kind-algorithm'))
  assert.equal(algNode.querySelector('.algo-head')?.textContent, 'Algorithm 1: Retrieval block.')
  assert.deepEqual(algNode.querySelectorAll('.algo-ln').map(n => n.textContent), ['1', '2'])
  assert.ok(algNode.querySelectorAll('.algo-kw').some(n => n.textContent === 'for'))
  assert.ok(algNode.querySelectorAll('.algo-kw').some(n => n.textContent === 'return'))
  assert.equal(algNode.querySelector('.algo-comment')?.textContent, '// finish')
  const secondCodeSpan = algNode.querySelectorAll('.algo-code')[1]
  assert.match(secondCodeSpan?.style?.paddingLeft || '', /em/)

  assert.equal(f.document.querySelector('#para-peq .formula-eqno')?.textContent, '(3)')
  assert.equal(f.document.querySelector('#para-pfn .footnote-tag')?.textContent, '注')
  assert.equal(f.document.querySelector('#para-pcap .caption-prefix')?.textContent.trim(), 'Figure 2:')

  const cloneNode = node => {
    const copy = new Element(node.tagName.toLowerCase(), node._text)
    copy.attributes = { ...node.attributes }
    for (const child of node.children) copy.append(cloneNode(child))
    return copy
  }
  const fnNode = f.document.getElementById('para-pfn')
  const compare = f.document.querySelector('.compare')
  const prevGetSel = f.window.getSelection
  f.window.getSelection = () => ({
    rangeCount: 1,
    anchorNode: algNode,
    toString: () => 'dirty algo selection',
    getRangeAt: () => ({
      commonAncestorContainer: compare,
      getBoundingClientRect: () => ({ left: 40, top: 90 }),
      cloneContents: () => {
        return selectionFragment(cloneNode(algNode), cloneNode(fnNode))
      },
    }),
  })
  await f.document.emit('selectionchange')
  await f.document.emit('mouseup', { target: algNode })
  await f.button('讲解选中').emit('click')
  const ask = f.messages.findLast(item => item.data.type === 'paper-ask').data
  const quoted = ask.text.split('\n').slice(1).join('\n')
  assert.equal(quoted.includes('译本段'), false, 'must strip .para-tools button text')
  assert.equal(quoted.includes('讲解'), false, 'must strip .para-tools explain button text')
  assert.equal(quoted.includes('注'), false, 'must strip .footnote-tag')
  assert.equal(quoted.includes('p.2'), false, 'must strip .para-tool-page text')
  assert.equal(/^\s*1\b/m.test(quoted.split('\n')[1] || ''), false, 'must strip .algo-ln line numbers')
  assert.match(quoted, /return \$x_i\$ \/\/ finish/)
  assert.match(quoted, /1 Further details in appendix\./)
  f.window.getSelection = prevGetSel

  const { mergeUiState } = await import('../lib/paper-context.js')
  const merged = mergeUiState(
    { version: 2, dark: 1, readerAi: { translateOn: true, sideBySide: false } },
    { dark: 99, readerAi: { sideBySide: true, hacked: 'bad', onlyZh: 'nope' } },
  )
  assert.equal(merged.dark, 1, 'invalid dark value must keep valid previous value')
  assert.deepEqual(merged.readerAi, { translateOn: true, sideBySide: true })
  const updated = mergeUiState(merged, { dark: 2 })
  assert.equal(updated.dark, 2)
})

await check('opening another paper removes the previous actionable annotation popover', async () => {
  const f = await fixture()
  await f.open(paper.id)
  f.api.openAnnotationPopover({ id: 'old-a', paragraphKey: 'hash-one', quote: 'First', note: 'A draft', kind: 'comment' })
  assert.ok(f.document.querySelector('.ann-popover'))
  await f.open(other.id)
  assert.equal(f.document.querySelector('.ann-popover'), null, 'old A popover must not remain actionable under B')
})

// Exercise real annotation persistence; only the response timing/platform is doubled.
const { mkdtemp, rm } = await import('node:fs/promises')
const os = await import('node:os')
const path = await import('node:path')
const dataRoot = await mkdtemp(path.join(os.tmpdir(), 'pb-reader-annotations-'))
process.env.DSH_PAPER_WORKBENCH_DATA = dataRoot
process.env.PYTHONUTF8 = '1'
process.env.PB_FORCE_SYNTH_SAMPLE = '1'
process.env.PADDLE_OCR_TOKEN = ''
const store = await import('../lib/store.js')
const { createApi, setSessionRuntime } = await import('../lib/index.js')
const { closeDb } = await import('../lib/db.js')
const { childEnvironment } = await import('./loop/env.mjs')
const { createAi } = await import('../lib/ai.js')
const { pipeSse } = await import('../lib/sse.js')
const { EventEmitter } = await import('node:events')
const annotationApi = createApi()

async function bibliographyFixture() {
  const f = await fixture(undefined, async (url, init) => {
    const method = url.split('/api/')[1]
    if (method === 'citations.importBib' || method === 'library.list') {
      return response(await annotationApi[method](JSON.parse(init.body)))
    }
  })
  const create = f.document.createElement
  let picker
  f.document.createElement = tag => {
    const node = create(tag)
    if (tag === 'input') node.click = () => { picker = node }
    return node
  }
  f.api.openCitationsModal('importBib')
  const text = () => f.document.getElementById('citations-bib-text')
  return {
    ...f,
    text,
    async choose(name, read) {
      picker = undefined
      await f.button('选择 .bib / .ris 文件').emit('click')
      assert.equal(picker?.getAttribute('type'), 'file')
      picker.files = name ? [{ name, text: read }] : []
      // Observe rejection before manipulating the completion order.
      const done = picker.onchange().then(() => null, error => error)
      return { done }
    },
    async edit(value) {
      const input = text()
      input.value = value
      await input.emit('input')
    },
    async submit(dryRun) {
      const allow = f.document.querySelector('input[type="checkbox"]')
      allow.checked = true
      await allow.emit('change')
      await f.document.getElementById(dryRun ? 'citations-bib-preview' : 'citations-bib-import').emit('click')
      for (let i = 0; f.api.state.citationsModal.bibBusy && i < 200; i++) {
        await new Promise(resolve => setTimeout(resolve, 5))
      }
      assert.equal(f.api.state.citationsModal.bibBusy, false)
      return f.api.state.citationsModal.bibResult
    },
  }
}

const bibliographyBib = (key, title) => `@article{${key}, title={${title}}, author={Example, Alice}, year={2026}}`
const bibliographyRis = (key, title) => `TY  - JOUR\nTI  - ${title}\nAU  - Example, Bob\nPY  - 2026\nDO  - 10.5555/reader-${key}\nER  -\n`
for (const outcome of ['success', 'failure']) for (const change of ['new file', 'manual text', 'format only', 'close and reopen', 'overlay and reopen', 'Escape and reopen', 'switch tabs', 'same filename', 'ABA selection']) {
  await check(`bibliography ignores late ${outcome} after ${change}`, async () => {
    const f = await bibliographyFixture()
    const key = outcome + '-' + change.replaceAll(' ', '-').toLowerCase()
    const first = bibliographyBib(key + '-first', 'Older citation ' + key)
    const last = bibliographyRis(key, 'Newer citation ' + key)
    const firstFile = path.join(dataRoot, key + '-a.bib')
    const lastFile = path.join(dataRoot, key + '-b.ris')
    await fsp.writeFile(firstFile, first)
    await fsp.writeFile(lastFile, last)
    await (await f.choose('initial.ris', () => fsp.readFile(lastFile, 'utf8'))).done
    let complete
    const gate = new Promise(resolve => { complete = resolve })
    const pending = await f.choose(change === 'format only' ? 'older.ris' : 'same.bib', async () => {
      const text = await fsp.readFile(firstFile, 'utf8')
      await gate
      if (outcome === 'failure') throw new Error('stale file read failed')
      return text
    })
    if (['new file', 'ABA selection'].includes(change)) await (await f.choose('later.ris', () => fsp.readFile(lastFile, 'utf8'))).done
    if (change === 'manual text') await f.edit(last + '\n')
    if (change === 'format only') await f.button('BibTeX (.bib)').emit('click')
    if (change === 'close and reopen') {
      await f.button('关闭').emit('click')
      assert.equal(f.text(), null)
      f.api.openCitationsModal('importBib')
    }
    if (change === 'Escape and reopen') {
      await f.document.emit('keydown', { key: 'Escape' })
      assert.equal(f.text(), null)
      f.api.openCitationsModal('importBib')
    }
    if (change === 'overlay and reopen') {
      const overlay = f.document.querySelector('.overlay')
      await overlay.emit('click')
      assert.equal(f.text(), null)
      f.api.openCitationsModal('importBib')
    }
    if (change === 'switch tabs') {
      await f.button('从 Zotero 导入').emit('click')
      assert.equal(f.text(), null)
      await f.button('导入 BibTeX / RIS').emit('click')
    }
    const same = bibliographyBib(key, 'Newer citation ' + key)
    if (['same filename', 'ABA selection'].includes(change)) await (await f.choose('same.bib', async () => same)).done
    complete()
    assert.equal(await pending.done, null)
    const isBib = ['same filename', 'ABA selection', 'format only'].includes(change)
    assert.equal(f.text().value, ['same filename', 'ABA selection'].includes(change) ? same : change === 'manual text' ? last + '\n' : last)
    assert.equal(f.api.state.citationsModal.bibFormat, isBib ? 'bibtex' : 'ris')
    assert.equal(f.document.querySelector('[role="alert"]'), null)
    assert.equal(await fsp.readFile(firstFile, 'utf8'), first)
    assert.equal(await fsp.readFile(lastFile, 'utf8'), last)
    if (change === 'new file') {
      const title = 'Newer citation ' + key
      await store.addPaper({ id: 'bib-neighbor-' + outcome, title: 'Protected bibliography neighbor ' + outcome })
      const neighborFile = path.join(store.paperDir('bib-neighbor-' + outcome), 'meta.json')
      const neighborBefore = await fsp.readFile(neighborFile)
      const before = (await annotationApi['library.list']({})).items
      const indexBefore = await fsp.readFile(store.INDEX_FILE)
      const paperFilesBefore = (await fsp.readdir(store.PAPERS_DIR, { recursive: true })).sort()
      assert.equal((await f.submit(true)).items[0]?.title, title)
      assert.deepEqual((await annotationApi['library.list']({})).items, before, 'preview must not persist')
      assert.deepEqual(await fsp.readFile(store.INDEX_FILE), indexBefore)
      assert.deepEqual((await fsp.readdir(store.PAPERS_DIR, { recursive: true })).sort(), paperFilesBefore)
      const imported = await f.submit(false)
      assert.equal(imported.imported, 1)
      assert.equal(imported.items[0]?.title, title)
      const warm = (await annotationApi['library.list']({})).items.map(paper => paper.title)
      assert.ok(warm.includes(title))
      assert.ok(!warm.includes('Older citation ' + key))
      const metaFile = path.join(store.paperDir(imported.items[0].paperId), 'meta.json')
      assert.equal(JSON.parse(await fsp.readFile(metaFile, 'utf8')).title, title)
      assert.deepEqual(await fsp.readFile(neighborFile), neighborBefore)
      const cold = spawnSync(process.execPath, ['--input-type=module', '-e',
        `import {createApi} from ${JSON.stringify(new URL('../lib/index.js', import.meta.url).href)};const {closeDb}=await import(${JSON.stringify(new URL('../lib/db.js', import.meta.url).href)});try{console.log(JSON.stringify((await createApi()['library.list']({})).items.map(paper => paper.title)))}finally{closeDb()}`],
      { env: process.env, encoding: 'utf8', windowsHide: true, timeout: 15000 })
      assert.equal(cold.status, 0, cold.stderr || cold.error?.message)
      assert.deepEqual(JSON.parse(cold.stdout), warm)
      closeDb()
      assert.deepEqual((await annotationApi['library.list']({})).items.map(paper => paper.title), warm, 'same-process cold read')
      assert.deepEqual(await fsp.readFile(neighborFile), neighborBefore)
    }
  })
}

await check('bibliography reports only the current read failure and permits reselection after cancel', async () => {
  const f = await bibliographyFixture()
  let reject
  const stale = await f.choose('old.bib', () => new Promise((_, fail) => { reject = fail }))
  const draft = bibliographyRis('pasted', 'Pasted citation')
  await f.button('RIS (.ris)').emit('click')
  await f.edit(draft)
  reject(new Error('stale read error'))
  assert.equal(await stale.done, null)
  assert.equal(f.document.querySelector('[role="alert"]'), null)
  const current = await f.choose('unreadable.bib', async () => { throw new Error('read failed') })
  assert.equal(await current.done, null)
  assert.match(f.document.querySelector('[role="alert"]').textContent, /读取书目文件失败/)
  assert.equal(f.text().value, draft)
  assert.equal(f.api.state.citationsModal.bibFormat, 'ris')
  let resolve
  const retry = await f.choose('unreadable.bib', () => new Promise(done => { resolve = done }))
  await (await f.choose('', null)).done
  const recovered = bibliographyBib('recovered', 'Recovered citation')
  resolve(recovered)
  assert.equal(await retry.done, null)
  assert.equal(f.text().value, recovered)
  assert.equal(f.api.state.citationsModal.bibFormat, 'bibtex')
  assert.equal(f.document.querySelector('[role="alert"]'), null)
})

// Real boot, buttons, ui RPC and disk; only browser storage and document APIs are doubled.
const preferenceKeys = Object.fromEntries([...source.matchAll(/const (SESSION|AI|LAYOUT|TREE|DARK)_KEY = '([^']+)'/g)].map(m => [m[1], m[2]]))
async function preferenceFixture(seed = [], remote = 'normal') {
  let pending = 0
  const f = await fixture(undefined, async (url, init = {}) => {
    const method = url.split('/api/')[1]
    if (!['ui.get', 'ui.set'].includes(method)) return
    pending++
    try {
      if (method === 'ui.get' && remote === 'failure') throw new Error('synthetic remote unavailable')
      if (method === 'ui.get' && remote === 'missing') return response({ state: {} })
      return response(await annotationApi[method](init.body ? JSON.parse(init.body) : {}))
    } finally { pending-- }
  }, seed)
  const drain = async () => {
    for (let i = 0; i < 1000; i++) {
      await f.settle()
      if (!pending && f.api.state.current && !f.api.state.busy && !f.api.state.docBusy) {
        await f.settle()
        if (!pending) return
      }
      await new Promise(resolve => setTimeout(resolve, 1))
    }
    throw new Error('preference boot/save did not drain')
  }
  await drain()
  return { ...f, drain }
}
const readModes = [
  ['原文', { translateOn: false, onlyZh: false, hideZh: true, sideBySide: false }],
  ['双语', { translateOn: false, onlyZh: false, hideZh: false, sideBySide: false }],
  ['只看译文', { translateOn: false, onlyZh: true, hideZh: false, sideBySide: false }],
  ['并排', { translateOn: false, onlyZh: false, hideZh: false, sideBySide: true }],
]
for (const [label, want] of readModes) {
  await check('newer remote ' + label + ' wins over stale origin keys through DOM, autosave and reopen', async () => {
    await annotationApi['ui.set']({ state: { paperId: 'paper-a', tab: 'compare', readerAi: readModes[1][1] } })
    const a = await preferenceFixture()
    await a.button(label === '原文' ? '只看译文' : '原文').emit('click')
    await a.flushSave(); await a.drain()
    const oldSeed = [...a.values]
    const oldSession = JSON.parse(a.values.get(preferenceKeys.SESSION))
    await new Promise(resolve => setTimeout(resolve, 3))
    const b = await preferenceFixture()
    await b.open('paper-b')
    await b.button(label).emit('click')
    await b.flushSave(); await b.drain()
    const remoteBefore = (await annotationApi['ui.get']()).state
    assert.ok(remoteBefore.updatedAt > oldSession.at)
    assert.deepEqual(remoteBefore.readerAi, want, 'actual mode button saves expected flags')
    const restored = await preferenceFixture(oldSeed)
    assert.equal(restored.api.state.current.meta.id, 'paper-b')
    assert.deepEqual({ ...restored.api.state.ai }, want)
    assert.equal(restored.button(label).getAttribute('aria-checked'), 'true')
    const compare = restored.document.querySelector('.compare')
    assert.equal(compare.classList.contains('only-zh'), want.onlyZh)
    assert.equal(compare.classList.contains('show-zh'), !want.hideZh)
    assert.equal(compare.classList.contains('side-by-side'), want.sideBySide)
    assert.deepEqual((await annotationApi['ui.get']()).state.readerAi, want, 'boot autosave cannot restore stale flags')
    assert.deepEqual(JSON.parse(restored.values.get(preferenceKeys.AI)), want, 'dedicated cache is refreshed')
    assert.deepEqual(JSON.parse(restored.values.get(preferenceKeys.SESSION)).readerAi, want)
    const reopened = await preferenceFixture([...restored.values])
    assert.deepEqual({ ...reopened.api.state.ai }, want)
    assert.equal(reopened.button(label).getAttribute('aria-checked'), 'true')
    const cold = spawnSync(process.execPath, ['--input-type=module', '-e',
      `import {createApi} from ${JSON.stringify(new URL('../lib/index.js', import.meta.url).href)};console.log(JSON.stringify((await createApi()['ui.get']()).state))`],
    { env: { ...process.env, DSH_PAPER_WORKBENCH_DATA: dataRoot }, encoding: 'utf8', windowsHide: true, timeout: 15000 })
    assert.equal(cold.status, 0, cold.stderr || cold.error?.message)
    assert.deepEqual(JSON.parse(cold.stdout).readerAi, want)
  })
}
for (const remote of ['older', 'missing', 'failure', 'empty-local']) {
  await check('preference source fallback: ' + remote, async () => {
    await annotationApi['ui.set']({ state: { paperId: 'paper-a', tab: 'compare' } })
    const a = await preferenceFixture()
    await a.button('并排').emit('click'); await a.flushSave(); await a.drain()
    const seed = [...a.values]
    const session = JSON.parse(seed.find(([key]) => key === preferenceKeys.SESSION)[1])
    session.at = '2099-01-01T00:00:00.000Z'
    seed.find(([key]) => key === preferenceKeys.SESSION)[1] = JSON.stringify(session)
    await annotationApi['ui.set']({ state: { paperId: 'paper-b', readerAi: readModes[2][1] } })
    const f = await preferenceFixture(remote === 'empty-local' ? [] : seed, remote)
    assert.equal(f.api.state.current.meta.id, remote === 'empty-local' ? 'paper-b' : 'paper-a')
    assert.deepEqual({ ...f.api.state.ai }, remote === 'empty-local' ? readModes[2][1] : readModes[3][1])
    assert.equal(f.button(remote === 'empty-local' ? '只看译文' : '并排').getAttribute('aria-checked'), 'true')
  })
}
await check('newer remote layout, tree and dark override old dedicated caches and stay normalized', async () => {
  const layout = { side: 300, outline: 240, chat: 500, comments: 320, sideOpen: true, outlineOpen: false, chatOpen: false, commentsOpen: false }
  const seed = [
    [preferenceKeys.SESSION, JSON.stringify({ paperId: 'paper-a', at: '2000-01-01T00:00:00.000Z' })],
    [preferenceKeys.LAYOUT, JSON.stringify({ ...layout, side: 220, outlineOpen: true, commentsOpen: true })],
    [preferenceKeys.TREE, JSON.stringify(['old-topic'])], [preferenceKeys.DARK, '0'],
  ]
  await annotationApi['ui.set']({ state: { paperId: 'paper-b', layout, expanded: ['new-topic'], dark: 2 } })
  const f = await preferenceFixture(seed)
  assert.deepEqual({ ...f.api.state.layout }, layout)
  assert.deepEqual([...f.api.state.expanded], ['new-topic'])
  assert.equal(f.api.state.dark, 2)
  assert.ok(f.document.body.classList.contains('pdf-dark-strong'))
  assert.deepEqual(JSON.parse(f.values.get(preferenceKeys.LAYOUT)), layout)
  assert.deepEqual(JSON.parse(f.values.get(preferenceKeys.TREE)), ['new-topic'])
  assert.equal(f.values.get(preferenceKeys.DARK), '2')
  const state = (await annotationApi['ui.get']()).state
  assert.deepEqual(state.layout, layout)
  assert.deepEqual(state.expanded, ['new-topic'])
  assert.equal(state.dark, 2)
  await assert.rejects(annotationApi['ui.set']({}), /缺少 state/)
  await annotationApi['ui.set']({ state: { readerAi: { onlyZh: 'true', hideZh: null, sideBySide: 1, unknown: true }, dark: 3 } })
  const normalized = (await annotationApi['ui.get']()).state
  assert.deepEqual(normalized.readerAi, state.readerAi)
  assert.equal(normalized.dark, 2)
})
const annotation = (id, paragraphKey, quote, note) => ({ id, paragraphKey, quote, note, kind: 'comment', target: 'orig', startOffset: 0, endOffset: quote.length, page: 1 })
const annA = annotation('ann-a', 'hash-one', 'First', 'A private note')
const annB = annotation('ann-b', 'hash-b-unrelated', 'Unrelated', 'B original note')
const ids = items => Array.from(items, item => item.id).sort()

// Run the real standalone conversation controls and registry. The transport can
// deliver a read already queued when abort fired, just as a buffered SSE chunk can.
async function conversationFixture(count = 1, { failRemove = false } = {}) {
  for (const conv of (await annotationApi['conv.list']()).items) await annotationApi['conv.remove']({ id: conv.id })
  for (let i = 0; i < count; i++) await annotationApi['conv.create']({ title: 'Synthetic conversation ' + i, paperIds: [] })
  const streams = [], calls = [], pending = new Set()
  const f = await fixture('', async (url, init = {}) => {
    if (url.startsWith('/paper-workbench/session/follow?')) {
      const queue = [], readers = []
      const deliver = packet => readers.length ? readers.shift()(packet) : queue.push(packet)
      const stream = {
        id: new URL(url, origin).searchParams.get('conv'), signal: init.signal,
        event(event, data) { deliver({ value: { done: false, value: new TextEncoder().encode('event: ' + event + '\ndata: ' + JSON.stringify(data) + '\n\n') } }) },
        frame(data) { this.event('frame', data) },
        end() { deliver({ value: { done: true } }) },
        fail() { deliver({ error: new Error('SYNTHETIC_LATE_READ_FAILURE') }) },
      }
      streams.push(stream)
      return { ok: true, headers: { get: () => 'text/event-stream' }, body: { getReader: () => ({
        read: async () => { const packet = queue.length ? queue.shift() : await new Promise(resolve => readers.push(resolve)); if (packet.error) throw packet.error; return packet.value },
      }) } }
    }
    const method = url.split('/api/')[1], args = init.body ? JSON.parse(init.body) : {}
    if (method?.startsWith('conv.') || method === 'session.cancel') {
      calls.push({ method, args })
      if (failRemove && method === 'conv.remove') return { ok: true, json: async () => ({ ok: false, error: 'SYNTHETIC_REMOVE_FAILURE' }) }
      const request = annotationApi[method](args)
      pending.add(request)
      try { return response(await request) } finally { pending.delete(request) }
    }
  })
  const settle = f.settle
  f.settle = async () => { for (let i = 0; i < 5; i++) { await Promise.allSettled([...pending]); await settle() } }
  await f.settle()
  const menu = async () => { if (!f.document.querySelector('.conv-menu')) await f.document.querySelector('.conv-name').emit('click'); await f.settle() }
  const click = async name => { await menu(); await f.button(name).emit('click'); await f.settle() }
  return Object.assign(f, { streams, calls, menu, click, async dispose() { f.api.state.session.available = false; for (const stream of streams) stream.end(); await f.settle() } })
}

try {
  const { checkConversationScope } = await import('./fixtures/conversation-scope.mjs')
  await checkConversationScope(check, fixture, store, annotationApi, setSessionRuntime)
  for (const fault of ['read', 'write', 'model', 'normal']) await check('local chat consumes real SSE and recovers after ' + fault, async () => {
    await store.addPaper(paper)
    const old = [
      { id: 'm1', role: 'user', content: '原问题' },
      { id: 'm2', role: 'assistant', content: '原回答' },
    ]
    await store.writeChat(paper.id, { messages: old })
    const target = store.paperFile(paper.id, 'chat.json')
    const before = await fsp.readFile(target, 'utf8')
    let broken = fault !== 'normal', calls = 0, hits = 0
    const wire = []
    const engine = createAi({ store, getServices: () => ({
      agentDefaultModel: { currentSelection: () => ({ provider: 'fixture', model: 'chat' }) },
      llm: { async *stream() {
        calls++
        yield { type: 'text-delta', text: '仍可见的回答' }
        yield { type: 'finish', reason: broken && fault === 'model'
          ? { kind: 'error', failure: { message: '模型暂时失败' } } : { kind: 'stop' } }
      } },
    }) })
    const f = await fixture('?embed=1', async (url, init) => {
      if (url.endsWith('/api/health')) return response({ phase: 'p3', session: { available: false }, ai: { adhoc: true } })
      if (url.endsWith('/api/chat.get')) return response(await annotationApi['chat.get'](JSON.parse(init.body)))
      if (url !== '/paper-workbench/ai/chat') return
      const originalRead = fsp.readFile, originalRename = fsp.rename
      fsp.readFile = async (file, ...args) => {
        if (broken && fault === 'read' && file === target) {
          hits++; throw Object.assign(new Error('synthetic history read failure'), { code: 'EIO' })
        }
        return originalRead(file, ...args)
      }
      fsp.rename = async (from, to, ...args) => {
        if (broken && fault === 'write' && to === target) {
          hits++; throw Object.assign(new Error('synthetic history commit failure'), { code: 'EACCES' })
        }
        return originalRename(from, to, ...args)
      }
      const req = new EventEmitter(), res = new EventEmitter(), parts = []
      req.complete = true
      res.writeHead = () => {}
      res.write = chunk => { parts.push(chunk); return true }
      res.end = () => {}
      try { await pipeSse(req, res, signal => engine.chat(JSON.parse(init.body), { signal })) }
      finally { fsp.readFile = originalRead; fsp.rename = originalRename }
      wire.push(parts.join(''))
      // Split UTF-8 and SSE frames across reads; use the application's actual parser.
      const bytes = new TextEncoder().encode(parts.join(''))
      let offset = 0
      return { ok: true, headers: { get: () => 'text/event-stream' }, body: { getReader: () => ({
        read: async () => offset < bytes.length ? { done: false, value: bytes.subarray(offset, offset += 7) } : { done: true },
      }) } }
    })
    await f.open()
    const send = async () => {
      const input = f.document.getElementById('chat-input')
      input.value = '说明这段'; await input.emit('input')
      await f.button('发送').emit('click')
      for (let n = 0; n < 1000 && f.api.state.chat.busy; n++) {
        await new Promise(resolve => setTimeout(resolve, 1)); await f.settle()
      }
      assert.equal(f.api.state.chat.busy, false, 'busy must be released')
      assert.equal(f.api.state.chat.abort, null, 'controller must be released')
      assert.equal(f.api.state.chat.messages.at(-1).streaming, false)
    }
    await send()
    assert.equal(calls, 1)
    assert.equal(hits, ['read', 'write'].includes(fault) ? 1 : 0)
    assert.match(f.document.querySelector('.chat-messages').textContent, /仍可见的回答/)
    if (fault === 'read' || fault === 'write') {
      assert.match(f.document.querySelector('.chat-error')?.textContent || '', /未保存/)
      assert.match(wire[0], /event: done\ndata: .*"historySaved":false/)
      assert.match(wire[0], /event: end\ndata: .*"ok":true.*"historySaved":false/)
    } else if (fault === 'model') {
      assert.match(f.api.state.chat.messages.at(-1).error, /模型暂时失败/)
      assert.match(wire[0], /event: end\ndata: .*"ok":false/)
    } else {
      assert.equal(f.api.state.chat.error, '')
      assert.equal((await annotationApi['chat.get']({ id: paper.id })).messages.length, 4)
      assert.doesNotMatch(wire[0], /"historySaved":false/)
    }
    if (fault !== 'normal') {
      assert.equal(await fsp.readFile(target, 'utf8'), before)
      assert.deepEqual((await annotationApi['chat.get']({ id: paper.id })).messages, old)
      broken = false
      const retryButtons = f.document.querySelectorAll('button').filter(button => button.textContent === '重新生成')
      await retryButtons.at(-1).emit('click')
      for (let n = 0; n < 1000 && f.api.state.chat.busy; n++) await new Promise(resolve => setTimeout(resolve, 1))
      await f.settle()
      assert.equal(calls, 2)
      assert.equal(f.api.state.chat.busy, false)
      assert.equal(f.api.state.chat.abort, null)
      assert.equal(f.api.state.chat.error, '')
      assert.equal(f.api.state.chat.messages.at(-1).error, undefined)
      assert.deepEqual((await annotationApi['chat.get']({ id: paper.id })).messages.map(m => m.id), ['m1', 'm2', 'm3', 'm4'])
    }
  })
  await check('local clear during model generation stays empty after late SSE and reopen', async () => {
    await store.addPaper(paper)
    await store.writeChat(paper.id, { messages: [
      { id: 'm1', role: 'user', content: 'Q1' }, { id: 'm2', role: 'assistant', content: 'RETIRED_A1' },
    ] })
    let entered, release, calls = 0
    const ready = new Promise(resolve => { entered = resolve })
    const gate = new Promise(resolve => { release = resolve })
    const wires = [], prompts = []
    const engine = createAi({ store, getServices: () => ({
      agentDefaultModel: { currentSelection: () => ({ provider: 'fixture', model: 'chat' }) },
      llm: { async *stream(options) {
        prompts.push(JSON.stringify(options.messages))
        if (++calls === 1) { entered(); await gate }
        yield { type: 'text-delta', text: calls === 1 ? 'LATE_A' : 'NEW_A' }
        yield { type: 'finish', reason: { kind: 'stop' } }
      } },
    }) })
    const f = await fixture('?embed=1', async (url, init = {}) => {
      const args = init.body ? JSON.parse(init.body) : {}
      if (url.endsWith('/api/health')) return response({ phase: 'p3', session: { available: false }, ai: { adhoc: true } })
      if (url.endsWith('/api/chat.get')) return response(await annotationApi['chat.get'](args))
      if (url.endsWith('/api/chat.clear')) return response(await annotationApi['chat.clear'](args))
      if (url !== '/paper-workbench/ai/chat') return
      const req = new EventEmitter(), res = new EventEmitter(), parts = []
      req.complete = true; res.writeHead = () => {}; res.write = chunk => { parts.push(chunk); return true }; res.end = () => {}
      await pipeSse(req, res, signal => engine.chat(args, { signal }))
      wires.push(parts.join(''))
      const bytes = new TextEncoder().encode(parts.join(''))
      let offset = 0
      return { ok: true, headers: { get: () => 'text/event-stream' }, body: { getReader: () => ({
        read: async () => offset < bytes.length ? { done: false, value: bytes.subarray(offset, offset += 7) } : { done: true },
      }) } }
    })
    const send = async text => {
      const input = f.document.getElementById('chat-input')
      input.value = text; await input.emit('input'); await f.button('发送').emit('click')
    }
    const wait = async () => {
      for (let n = 0; n < 1000 && f.api.state.chat.busy; n++) await new Promise(resolve => setTimeout(resolve, 1))
      await f.settle()
      assert.equal(f.api.state.chat.busy, false)
      assert.equal(f.api.state.chat.abort, null)
    }
    await f.open()
    await send('LATE_Q')
    try {
      await ready
      assert.match(prompts[0], /RETIRED_A1/)
      assert.equal(f.api.state.chat.busy, true)
      assert.ok(!f.button('清空').disabled)
      await f.button('清空').emit('click')
      assert.equal(f.api.state.chat.messages.length, 0)
      assert.deepEqual((await annotationApi['chat.get']({ id: paper.id })).messages, [])
    } finally { release() }
    await wait()
    assert.match(wires[0], /event: done\ndata: .*"historySaved":false/)
    assert.match(wires[0], /event: end\ndata: .*"historySaved":false/)
    assert.match(f.document.querySelector('.chat-error')?.textContent || '', /未保存/)
    assert.deepEqual(JSON.parse(await fsp.readFile(store.paperFile(paper.id, 'chat.json'), 'utf8')).messages, [])
    await f.open()
    assert.equal(f.api.state.chat.messages.length, 0)
    await send('NEW_Q')
    await wait()
    assert.doesNotMatch(prompts[1], /RETIRED_A1|LATE_A/)
    assert.equal(f.api.state.chat.error, '')
    assert.doesNotMatch(wires[1], /"historySaved":false/)
    assert.deepEqual((await annotationApi['chat.get']({ id: paper.id })).messages.map(message => message.content), ['NEW_Q', 'NEW_A'])
  })

  await check('local regenerate replaces the selected branch through display, model, API, disk, and reopen', async () => {
    await store.addPaper(paper)
    await store.addPaper(other)
    const original = [
      { id: 'm1', role: 'user', content: 'Q1' },
      { id: 'm2', role: 'assistant', content: 'OLD_A1' },
      { id: 'm3', role: 'user', content: 'Q2' },
      { id: 'm4', role: 'assistant', content: 'OLD_A2' },
    ]
    const neighbor = [{ id: 'm1', role: 'user', content: 'OTHER_Q' }, { id: 'm2', role: 'assistant', content: 'OTHER_A' }]
    await store.writeChat(paper.id, { messages: original })
    await store.writeChat(other.id, { messages: neighbor })
    const modelInputs = []
    let calls = 0
    const engine = createAi({ store, getServices: () => ({
      agentDefaultModel: { currentSelection: () => ({ provider: 'fixture', model: 'chat' }) },
      llm: { async *stream(options) {
        calls++
        modelInputs.push(options.messages.map(message => message.content.map(part => part.text).join('')).join('\n'))
        yield { type: 'text-delta', text: calls === 1 ? 'NEW_A1' : 'FOLLOWUP_A' }
        yield { type: 'finish', reason: { kind: 'stop' } }
      } },
    }) })
    const f = await fixture('?embed=1', async (url, init = {}) => {
      if (url.endsWith('/api/health')) return response({ phase: 'p3', session: { available: false }, ai: { adhoc: true } })
      if (url.endsWith('/api/chat.get')) return response(await annotationApi['chat.get'](JSON.parse(init.body)))
      if (url !== '/paper-workbench/ai/chat') return
      const req = new EventEmitter(), res = new EventEmitter(), parts = []
      req.complete = true
      res.writeHead = () => {}
      res.write = chunk => { parts.push(chunk); return true }
      res.end = () => {}
      await pipeSse(req, res, signal => engine.chat(JSON.parse(init.body), { signal }))
      const bytes = new TextEncoder().encode(parts.join(''))
      let offset = 0
      return { ok: true, headers: { get: () => 'text/event-stream' }, body: { getReader: () => ({
        read: async () => offset < bytes.length ? { done: false, value: bytes.subarray(offset, offset += 9) } : { done: true },
      }) } }
    })
    const wait = async () => {
      for (let n = 0; n < 1000 && f.api.state.chat.busy; n++) {
        await new Promise(resolve => setTimeout(resolve, 1))
        await f.settle()
      }
      assert.equal(f.api.state.chat.busy, false)
      assert.equal(f.api.state.chat.abort, null)
    }
    await f.open(paper.id)
    assert.deepEqual(f.api.state.chat.messages.map(message => message.id), ['m1', 'm2', 'm3', 'm4'])
    await f.button('重新生成').emit('click')
    await wait()
    const request = f.requests.filter(item => item.url === '/paper-workbench/ai/chat').at(-1)
    assert.equal(request.args.replaceFromId, 'm1')
    assert.equal(request.args.expectedTailId, 'm4')
    assert.equal(modelInputs.length, 1)
    assert.doesNotMatch(modelInputs[0], /OLD_A1|OLD_A2|Q2/)
    assert.deepEqual(f.api.state.chat.messages.map(message => message.content), ['Q1', 'NEW_A1'])
    const active = await annotationApi['chat.get']({ id: paper.id })
    assert.deepEqual(active.messages.map(message => [message.id, message.role, message.content]), [
      ['m1', 'user', 'Q1'], ['m2', 'assistant', 'NEW_A1'],
    ])
    await f.open(paper.id)
    assert.deepEqual(f.api.state.chat.messages.map(message => [message.id, message.content]), [['m1', 'Q1'], ['m2', 'NEW_A1']])
    const input = f.document.getElementById('chat-input')
    input.value = 'FOLLOWUP_Q'
    await input.emit('input')
    await f.button('发送').emit('click')
    await wait()
    assert.match(modelInputs[1], /NEW_A1/)
    assert.doesNotMatch(modelInputs[1], /OLD_A1|OLD_A2/)
    assert.deepEqual((await annotationApi['chat.get']({ id: paper.id })).messages.map(message => message.content), ['Q1', 'NEW_A1', 'FOLLOWUP_Q', 'FOLLOWUP_A'])
    assert.deepEqual((await annotationApi['chat.get']({ id: other.id })).messages, neighbor)
    assert.deepEqual((await store.readChat(paper.id)).messages.map(message => message.content), ['Q1', 'NEW_A1', 'FOLLOWUP_Q', 'FOLLOWUP_A'])
  })
  for (const fault of ['model', 'write']) await check('local regenerate keeps its branch identity and retries after ' + fault + ' failure', async () => {
    await store.addPaper(paper)
    const old = [{ id: 'm1', role: 'user', content: 'RETRY_Q' }, { id: 'm2', role: 'assistant', content: 'RETRY_OLD_A' }]
    await store.writeChat(paper.id, { messages: old })
    const target = store.paperFile(paper.id, 'chat.json')
    const before = await fsp.readFile(target, 'utf8')
    let calls = 0, broken = true
    const prompts = []
    const engine = createAi({ store, getServices: () => ({
      agentDefaultModel: { currentSelection: () => ({ provider: 'fixture', model: 'chat' }) },
      llm: { async *stream(options) {
        calls++
        prompts.push(options.messages.map(message => message.content.map(part => part.text).join('')).join('\n'))
        if (broken && fault === 'model') {
          yield { type: 'finish', reason: { kind: 'error', failure: { message: 'SYNTHETIC_MODEL_FAILURE' } } }
          return
        }
        yield { type: 'text-delta', text: 'RETRY_NEW_A' }
        yield { type: 'finish', reason: { kind: 'stop' } }
      } },
    }) })
    const f = await fixture('?embed=1', async (url, init = {}) => {
      if (url.endsWith('/api/health')) return response({ phase: 'p3', session: { available: false }, ai: { adhoc: true } })
      if (url.endsWith('/api/chat.get')) return response(await annotationApi['chat.get'](JSON.parse(init.body)))
      if (url !== '/paper-workbench/ai/chat') return
      const originalRename = fsp.rename
      if (broken && fault === 'write') fsp.rename = async (from, to, ...args) => {
        if (to === target) throw Object.assign(new Error('SYNTHETIC_CHAT_COMMIT_FAILURE'), { code: 'EACCES' })
        return originalRename(from, to, ...args)
      }
      const req = new EventEmitter(), res = new EventEmitter(), parts = []
      req.complete = true
      res.writeHead = () => {}
      res.write = chunk => { parts.push(chunk); return true }
      res.end = () => {}
      try { await pipeSse(req, res, signal => engine.chat(JSON.parse(init.body), { signal })) }
      finally { fsp.rename = originalRename }
      const bytes = new TextEncoder().encode(parts.join(''))
      let offset = 0
      return { ok: true, headers: { get: () => 'text/event-stream' }, body: { getReader: () => ({
        read: async () => offset < bytes.length ? { done: false, value: bytes.subarray(offset, offset += 11) } : { done: true },
      }) } }
    })
    const wait = async () => {
      for (let n = 0; n < 1000 && f.api.state.chat.busy; n++) {
        await new Promise(resolve => setTimeout(resolve, 1))
        await f.settle()
      }
      assert.equal(f.api.state.chat.busy, false)
    }
    await f.open(paper.id)
    await f.button('重新生成').emit('click')
    await wait()
    assert.equal(calls, 1)
    assert.deepEqual(await fsp.readFile(target, 'utf8'), before)
    assert.deepEqual((await annotationApi['chat.get']({ id: paper.id })).messages, old)
    if (fault === 'model') assert.match(f.api.state.chat.messages.at(-1).error, /SYNTHETIC_MODEL_FAILURE/)
    else assert.match(f.api.state.chat.error, /未保存/)
    broken = false
    await f.button('重新生成').emit('click')
    await wait()
    assert.equal(calls, 2)
    assert.doesNotMatch(prompts[1], /RETRY_OLD_A/)
    const request = f.requests.filter(item => item.url === '/paper-workbench/ai/chat')
    assert.equal(request[0].args.replaceFromId, 'm1')
    assert.equal(request[1].args.replaceFromId, 'm1')
    assert.deepEqual((await annotationApi['chat.get']({ id: paper.id })).messages.map(message => [message.id, message.content]), [
      ['m1', 'RETRY_Q'], ['m2', 'RETRY_NEW_A'],
    ])
  })
  const { checkTrashPurgeUi } = await import('./fixtures/trash-purge-consistency.mjs')
  await checkTrashPurgeUi(check, fixture, store, annotationApi)
  for (const kind of ['snapshot', 'message', 'delta', 'error', 'done', 'transport-error', 'read-error', 'eof']) {
    await check('last conversation deletion rejects queued ' + kind + ' and preserves empty controls', async () => {
      const f = await conversationFixture(), old = f.streams.at(-1), seq = f.api.state.session.seq
      try {
        old.frame({ kind: 'snapshot', messages: [{ role: 'assistant', text: 'Original history' }] }); await f.settle()
        assert.match(f.document.querySelector('.chat-messages').textContent, /Original history/)
        await f.click('删除')
        assert.equal((await annotationApi['conv.list']()).items.length, 0)
        // Continue after recording abort state so the old implementation also
        // proves whether queued callbacks can corrupt the empty screen.
        const aborted = old.signal.aborted
        if (kind === 'transport-error') old.event('error', { error: 'REMOVED_STREAM_ERROR' })
        else if (kind === 'read-error') old.fail()
        else if (kind === 'eof') old.end()
        else old.frame({ kind, role: 'assistant', text: 'REMOVED_STREAM_TEXT', messages: [{ role: 'assistant', text: 'REMOVED_STREAM_SNAPSHOT' }] })
        await f.settle()
        assert.equal(f.api.state.session.frames.length, 0, 'queued frame must not refill deleted history')
        assert.equal(f.api.state.session.error, '', 'queued error must not refill empty state')
        assert.equal(f.document.querySelectorAll('.msg').length, 0)
        assert.equal(f.document.querySelector('.conv-name-text').textContent, '新建对话')
        assert.equal(f.api.state.session.started, '')
        assert.equal(f.api.state.session.streaming, false)
        assert.equal(f.api.state.session.abort, null)
        assert.ok(f.api.state.session.seq > seq, 'stop must invalidate the old generation')
        await f.menu()
        assert.equal(f.button('删除').disabled, true)
        assert.equal(f.button('改名').disabled, true)
        assert.ok(!f.button('＋ 新建').disabled)
        assert.equal(aborted, true, 'remove must unsubscribe the old observer')
        assert.equal(f.calls.some(call => call.method === 'session.cancel'), false, 'view removal cannot cancel the Agent')
      } finally { await f.dispose() }
    })
  }
  for (const ending of ['eof', 'read-error']) {
    await check('old ' + ending + ' cannot clear a new conversation stream busy state', async () => {
      const f = await conversationFixture(), old = f.streams.at(-1)
      try {
        await f.click('删除'); await f.click('＋ 新建')
        const current = f.streams.at(-1), selected = f.api.state.chats.activeId
        assert.notEqual(current, old)
        current.frame({ kind: 'message', role: 'assistant', text: 'Current conversation message' }); await f.settle()
        if (ending === 'eof') old.end(); else old.fail()
        await f.settle()
        assert.equal(f.api.state.session.streaming, true, 'retired stream completion must not mark the current stream idle')
        assert.equal(f.api.state.session.error, '')
        assert.equal(f.api.state.session.abort.signal, current.signal)
        assert.equal(current.signal.aborted, false)
        assert.equal(f.api.state.chats.activeId, selected)
        assert.match(f.document.querySelector('.chat-messages').textContent, /Current conversation message/)
        current.end(); await f.settle()
        assert.equal(f.api.state.session.streaming, false, 'current stream completion still marks itself idle')
      } finally { await f.dispose() }
    })
  }
  for (const mode of ['cancel', 'failure']) {
    await check('last conversation remove ' + mode + ' preserves selection, history and live subscription', async () => {
      const f = await conversationFixture(1, { failRemove: mode === 'failure' }), old = f.streams.at(-1)
      try {
        const before = await annotationApi['conv.list'](), seq = f.api.state.session.seq
        if (mode === 'cancel') f.window.confirm = () => false
        await f.click('删除')
        assert.deepEqual(await annotationApi['conv.list'](), before)
        assert.equal(f.api.state.chats.activeId, before.activeId)
        assert.equal(f.api.state.session.seq, seq)
        assert.equal(old.signal.aborted, false)
        old.frame({ kind: 'message', role: 'assistant', text: 'Still valid history' }); await f.settle()
        assert.match(f.document.querySelector('.chat-messages').textContent, /Still valid history/)
        if (mode === 'failure') assert.equal(f.toast.textContent, '删除失败：SYNTHETIC_REMOVE_FAILURE')
        else assert.equal(f.calls.some(call => call.method === 'conv.remove'), false)
      } finally { await f.dispose() }
    })
  }
  await check('delete one of two, reconnect, rename and switch retain only the selected subscription', async () => {
    const f = await conversationFixture(2), old = f.streams.at(-1)
    try {
      const before = await annotationApi['conv.list'](), otherId = before.items.find(conv => conv.id !== before.activeId).id
      await f.click('删除')
      assert.equal(old.signal.aborted, true)
      assert.equal(f.api.state.chats.activeId, otherId)
      assert.equal((await annotationApi['conv.list']()).activeId, otherId)
      const fallback = f.streams.at(-1)
      assert.equal(fallback.id, otherId)
      old.event('error', { error: 'OLD_ERROR' }); old.end(); await f.settle()
      assert.equal(f.api.state.session.error, '')
      assert.equal(f.api.state.session.streaming, true)
      // The handler returns the subscription lifetime; observe its start without
      // waiting for an intentionally still-open stream to finish.
      void f.button('重连').emit('click'); await f.settle()
      assert.equal(fallback.signal.aborted, true)
      const reconnected = f.streams.at(-1)
      fallback.frame({ kind: 'message', role: 'assistant', text: 'STALE_RECONNECT' }); fallback.end(); await f.settle()
      assert.equal(f.api.state.session.streaming, true)
      await f.menu()
      const renamePending = f.button('改名').emit('click')
      await f.settle()
      const titleInput = f.document.querySelector('[data-input-modal] [data-field="title"]')
      assert.ok(titleInput, 'rename should open built-in input modal')
      titleInput.value = '  Renamed   control  '
      await titleInput.emit('input')
      await f.document.querySelector('[data-input-modal] [data-modal-confirm]').emit('click')
      await renamePending
      await f.settle()
      assert.equal(f.document.querySelector('.conv-name-text').textContent, 'Renamed control')
      assert.equal((await annotationApi['conv.list']()).items[0].title, 'Renamed control')
      await f.click('＋ 新建')
      assert.equal(reconnected.signal.aborted, true)
      await f.menu()
      await f.document.querySelectorAll('.conv-item').find(node => node.textContent.startsWith('Renamed control')).emit('click'); await f.settle()
      assert.equal(f.api.state.chats.activeId, otherId)
      assert.equal(f.streams.at(-1).id, otherId)
      f.streams.at(-1).event('error', { error: 'CURRENT_ERROR' }); await f.settle()
      assert.equal(f.api.state.session.error, 'CURRENT_ERROR', 'current transport errors stay visible')
      assert.doesNotMatch(f.document.querySelector('.chat-messages').textContent, /STALE_RECONNECT/)
      assert.equal(f.calls.some(call => call.method === 'session.cancel'), false)
    } finally { await f.dispose() }
  })
  for (const meta of [paper, other]) await store.addPaper({ ...meta, srcPath: '' })
  // fingerprint: settings-ocr-cancelled-draft-survives-reopen-and-unrelated-save
  for (const scenario of [
    'clear-cancel', 'clear-close', 'replace-cancel', 'replace-close', 'repeated-dismiss',
    'blank-save', 'clear-save', 'replace-save', 'replace-render-save', 'clear-render-save',
    'replace-then-clear', 'clear-then-replace', 'replace-then-blank',
    'clear-validation-retry', 'replace-validation-retry', 'replace-ai-retry',
  ]) {
    await check(`settings OCR draft follows visible current intent: ${scenario}`, async () => {
      const initial = 'synthetic-ocr-initial-does-not-authenticate'
      const replacement = 'synthetic-ocr-replacement-does-not-authenticate'
      await store.setConfig({ storage: 'link', ocr: { token: initial }, database: { driver: 'sqlite', tablePrefix: 'pb_' }, ai: { translateModel: null, chatModel: null, temperature: 0.2, concurrency: 10 } })
      const calls = []
      let settingsLoads = 0, rejectAi = scenario === 'replace-ai-retry'
      const real = new Set(['settings.get', 'settings.set', 'ai.settings.get', 'ai.settings.set', 'search.topics'])
      const f = await fixture(undefined, async (url, init = {}) => {
        const method = String(url).split('/api/')[1], args = init.body ? JSON.parse(init.body) : {}
        if (method === 'doctor.run') return response({ ok: true, checks: [] })
        if (!real.has(method)) return undefined
        if (method === 'settings.set' || method === 'ai.settings.set') calls.push({ method, args: structuredClone(args) })
        if (rejectAi && (method === 'ai.settings.set' || (method === 'settings.set' && args.patch.ai))) {
          return { ok: false, status: 500, json: async () => ({ error: 'synthetic AI save failure' }) }
        }
        try {
          const result = await annotationApi[method](args)
          if (method === 'settings.get') settingsLoads++
          return response(result)
        } catch (error) { return { ok: false, status: 400, json: async () => ({ error: error.message }) } }
      })
      const input = () => f.document.querySelector('input[type="password"][autocomplete="off"]')
      const edit = async action => {
        if (action === 'clear') await f.button('清除 Key').emit('click')
        else { input().value = action === 'blank' ? '' : replacement; await input().emit('input') }
      }
      const open = async (configured = true) => {
        const before = settingsLoads
        const opener = f.document.querySelectorAll('button').find(node => ['设置', '设置与环境自检'].includes(node.getAttribute('title')))
        assert.ok(opener, 'public settings opener exists')
        await opener.emit('click')
        for (let i = 0; i < 100 && settingsLoads === before; i++) await new Promise(resolve => setTimeout(resolve, 2))
        await f.settle()
        assert.equal(settingsLoads, before + 1, 'reopen reloads real settings')
        assert.ok(input(), 'OCR field is rendered')
        assert.equal(input().value, '', 'a new form starts with a blank OCR field')
        if (configured) assert.match(f.document.textContent, /留空表示不修改/)
      }
      const persisted = async (expected, storage) => {
        assert.equal((await store.getConfig()).ocr.token === expected, true, 'warm config agrees with intent')
        const raw = JSON.parse(await readFile(path.join(dataRoot, 'config.json'), 'utf8'))
        assert.equal(raw.ocr.token === expected, true, 'disk agrees with intent')
        assert.equal(raw.storage, storage)
        assert.equal((await annotationApi['settings.get']()).config.ocr.configured, Boolean(expected))
        const cold = spawnSync(process.execPath, ['--input-type=module', '-e', `import {getConfig} from ${JSON.stringify(new URL('../lib/store.js', import.meta.url).href)}; const c=await getConfig();console.log(JSON.stringify({matches:c.ocr.token===${JSON.stringify(expected)},storage:c.storage}))`], { env: { ...childEnvironment({}), DSH_PAPER_WORKBENCH_DATA: dataRoot, PYTHONUTF8: '1', PB_FORCE_SYNTH_SAMPLE: '1', PADDLE_OCR_TOKEN: '' }, encoding: 'utf8', shell: false, windowsHide: true, timeout: 15000 })
        assert.equal(cold.status, 0, cold.stderr)
        assert.deepEqual(JSON.parse(cold.stdout), { matches: true, storage })
      }
      await open()
      const dismissed = /-(cancel|close)$/.test(scenario) || scenario === 'repeated-dismiss'
      if (dismissed) {
        const rounds = scenario === 'repeated-dismiss' ? ['clear-cancel', 'replace-close', 'clear-close', 'replace-cancel'] : [scenario]
        for (const round of rounds) {
          await edit(round.split('-')[0])
          const before = await readFile(path.join(dataRoot, 'config.json'), 'utf8')
          await (round.endsWith('close') ? f.document.querySelector('#settings-close') : f.button('取消')).emit('click')
          assert.equal(f.document.querySelector('#settings-save'), null, 'dismiss removes the form')
          assert.equal(calls.length, 0, 'dismiss never submits settings')
          assert.equal(await readFile(path.join(dataRoot, 'config.json'), 'utf8'), before)
          await open()
        }
      } else if (scenario.startsWith('clear')) await edit('clear')
      else if (scenario.startsWith('replace')) await edit('replace')
      if (scenario === 'replace-then-clear') { await edit('clear'); assert.equal(input().value, '', 'explicit clear also clears the visible replacement') }
      if (scenario === 'clear-then-replace') await edit('replace')
      if (scenario === 'replace-then-blank') await edit('blank')
      const expected = dismissed || ['blank-save', 'replace-then-blank'].includes(scenario) ? initial
        : scenario.startsWith('clear') && scenario !== 'clear-then-replace' || scenario === 'replace-then-clear' ? '' : replacement
      if (scenario.includes('-render-')) {
        const obsidian = f.document.querySelector('#obsidian-enabled')
        obsidian.checked = true
        await obsidian.emit('change')
        assert.equal(input().value === (expected === replacement ? replacement : ''), true, 'ordinary render retains current visible OCR draft')
      }
      const storage = f.document.querySelectorAll('select').find(node => node.children.some(option => option.value === 'copy'))
      storage.value = 'copy'; await storage.emit('change')
      if (scenario.includes('validation-retry')) {
        const prefix = f.document.querySelector('#db-prefix')
        prefix.value = 'invalid prefix'; await prefix.emit('input')
        const before = await readFile(path.join(dataRoot, 'config.json'), 'utf8')
        await f.document.querySelector('#settings-save').emit('click')
        assert.ok(f.document.querySelector('#settings-save'), 'ordinary rejection keeps retry form')
        assert.match(f.toast.textContent, /设置保存失败/)
        assert.equal(await readFile(path.join(dataRoot, 'config.json'), 'utf8'), before)
        assert.equal(calls.some(call => call.method === 'ai.settings.set'), false)
        prefix.value = 'pb_'; await prefix.emit('input')
      }
      await f.document.querySelector('#settings-save').emit('click')
      if (rejectAi) {
        assert.match(f.toast.textContent, /普通设置已保存.*AI 设置保存失败/)
        assert.ok(f.document.querySelector('#settings-save'), 'AI rejection keeps retry form')
        await persisted(expected, 'copy')
        // A normal rerender must retain the draft that the open retry form promises.
        const checkbox = f.document.querySelector('#obsidian-enabled')
        checkbox.checked = true; await checkbox.emit('change')
        assert.equal(input().value === replacement, true)
        rejectAi = false
        await f.document.querySelector('#settings-save').emit('click')
      }
      assert.equal(f.document.querySelector('#settings-save'), null)
      assert.equal(f.toast.textContent, '设置已保存')
      const patch = calls.findLast(call => call.method === 'settings.set' && call.args.patch.ocr).args.patch
      assert.equal(patch.ocr.token === (expected === initial ? '' : expected === '' ? null : replacement), true, 'actual settings.set patch matches current visible intent')
      await persisted(expected, 'copy')
      await open(Boolean(expected))
      await f.button('取消').emit('click')
    })
  }
  // fingerprint: settings-ai-save-failure-overwritten-by-success
  for (const scenario of ['ai-failure-retry', 'ordinary-failure', 'nested', 'flat', 'legacy', 'min', 'max', 'clear-credentials']) {
    await check(`settings save preserves committed AI and retry draft: ${scenario}`, async () => {
      const beforeAi = { translateModel: null, chatModel: null, concurrency: 10, temperature: 0.2 }
      const testCredential = `fixture-${process.pid}-${scenario}`
      await store.setConfig({ ai: beforeAi, storage: 'link', ocr: { token: testCredential }, database: { password: testCredential } })
      const calls = []
      let fault = scenario === 'ai-failure-retry' ? 'ai' : scenario === 'ordinary-failure' ? 'ordinary' : ''
      const f = await fixture(undefined, async (url, init = {}) => {
        const method = String(url).split('/api/')[1], args = init.body ? JSON.parse(init.body) : {}
        if (method === 'settings.set' || method === 'ai.settings.set') {
          calls.push({ method, args })
          if (method === 'ai.settings.set' && (scenario === 'legacy' || (scenario === 'flat' && args.patch.ai))) {
            return { ok: false, status: 400, json: async () => ({ error: 'unsupported shape' }) }
          }
        }
        try { return response(await annotationApi[method](args)) }
        catch (error) { return { ok: false, status: 500, json: async () => ({ error: error.message }) } }
      })
      f.api.state.settings = await annotationApi['settings.get']()
      f.api.state.aiConfig = JSON.parse(JSON.stringify(f.api.state.settings.config.ai))
      const committed = JSON.parse(JSON.stringify(f.api.state.aiConfig))
      const draft = { translateModel: { provider: 'fixture', model: 'translate-next' }, chatModel: { provider: 'fixture', model: 'chat-next' }, temperature: 0.7, concurrency: scenario === 'min' ? 1 : scenario === 'max' ? 100 : 23 }
      f.api.state.aiDraft = draft
      f.api.state.showSettings = true
      f.api.render()
      f.api.state.settingsDraft.storage = 'copy'
      if (scenario === 'clear-credentials') {
        f.api.state.ocrClear = true
        f.api.state.settingsDraft.database.clearPassword = true
      }
      const originalRename = fsp.rename
      let failures = 0
      fsp.rename = async (from, to) => {
        if (to === path.join(dataRoot, 'config.json') && fault) {
          const next = JSON.parse(await readFile(from, 'utf8'))
          const aiWrite = next.ai.concurrency === draft.concurrency
          if (fault === 'ordinary' || aiWrite) { failures++; throw Object.assign(new Error('synthetic ENOSPC'), { code: 'ENOSPC' }) }
        }
        return originalRename(from, to)
      }
      const persisted = async expected => {
        assert.deepEqual((await annotationApi['ai.settings.get']()).config.ai, expected)
        assert.deepEqual(JSON.parse(await readFile(path.join(dataRoot, 'config.json'), 'utf8')).ai, expected)
        const cold = spawnSync(process.execPath, ['--input-type=module', '-e', `import {getConfig} from ${JSON.stringify(new URL('../lib/store.js', import.meta.url).href)};const c=await getConfig();console.log(JSON.stringify({ai:c.ai,storage:c.storage}))`], { env: { ...childEnvironment({}), DSH_PAPER_WORKBENCH_DATA: dataRoot, PYTHONUTF8: '1' }, encoding: 'utf8', windowsHide: true, timeout: 15000 })
        assert.equal(cold.status, 0, cold.stderr)
        const config = JSON.parse(cold.stdout)
        assert.deepEqual(config.ai, expected)
        assert.equal(config.storage, scenario === 'ordinary-failure' && fault ? 'link' : 'copy')
      }
      try {
        await f.document.querySelector('#settings-save').emit('click')
        if (fault) {
          assert.equal(failures, fault === 'ai' ? 3 : 1)
          await persisted(committed)
          assert.deepEqual(JSON.parse(JSON.stringify(f.api.state.aiConfig)), committed, 'failed patch must not become effective locally')
          assert.equal(f.api.state.showSettings, true, 'failed draft remains open')
          assert.equal(f.api.state.aiDraft, draft, 'retry uses the same draft')
          assert.deepEqual(JSON.parse(JSON.stringify(draft)), { translateModel: { provider: 'fixture', model: 'translate-next' }, chatModel: { provider: 'fixture', model: 'chat-next' }, temperature: 0.7, concurrency: 23 })
          assert.match(f.toast.textContent, fault === 'ai' ? /普通设置已保存.*AI 设置保存失败.*ENOSPC/ : /设置保存失败.*ENOSPC/)
          assert.notEqual(f.toast.textContent, '设置已保存')
          if (fault === 'ordinary') { assert.equal(calls.length, 1); return }
          assert.deepEqual(calls.map(call => call.method), ['settings.set', 'ai.settings.set', 'ai.settings.set', 'settings.set'])
          assert.deepEqual(calls[1].args.patch, { ai: draft })
          assert.deepEqual(calls[2].args.patch, draft)
          assert.deepEqual(calls[3].args.patch, { ai: draft })
          fault = ''
          await f.document.querySelector('#settings-save').emit('click')
        }
        assert.equal(f.api.state.showSettings, false)
        assert.equal(f.toast.textContent, '设置已保存')
        await persisted({ ...committed, ...draft })
        assert.deepEqual(JSON.parse(JSON.stringify(f.api.state.aiConfig)), { ...committed, ...draft })
        assert.equal(calls.length, scenario === 'legacy' ? 4 : scenario === 'flat' ? 3 : scenario === 'ai-failure-retry' ? 6 : 2)
        const raw = JSON.parse(await readFile(path.join(dataRoot, 'config.json'), 'utf8'))
        assert.equal(raw.ocr.token, scenario === 'clear-credentials' ? '' : testCredential)
        assert.equal(raw.database.password, scenario === 'clear-credentials' ? '' : testCredential)
        assert.equal(f.api.state.ocrToken, '')
        assert.equal(f.api.state.ocrClear, false)
      } finally { fsp.rename = originalRename }
    })
  }
  // fingerprint: reader-pdf-cross-page-highlight-normalized-to-start-page
  for (const scenario of ['forward', 'backward', 'collapsed-forward', 'collapsed-backward', 'changed-selection', 'single', 'save-failure', 'bottom', 'tiny-edge', 'outside']) {
    await check(`original-page highlight geometry and real persistence: ${scenario}`, async () => {
      const existing = { page: 2, text: 'Existing highlight', note: 'Keep this note', color: 'yellow', rects: [{ x: .2, y: .2, w: .3, h: .02 }] }
      await annotationApi['notes.save']({ id: paper.id, highlights: [existing] })
      const before = JSON.stringify(await annotationApi['notes.get']({ id: paper.id }))
      const saveFailure = scenario === 'save-failure'
      const cross = !['single', 'save-failure', 'bottom', 'tiny-edge', 'outside'].includes(scenario)
      let writes = 0, prompts = 0
      const pendingSaves = []
      const f = await fixture(undefined, async (url, init = {}) => {
        const method = String(url).split('/api/')[1], args = init.body ? JSON.parse(init.body) : {}
        if (method === 'library.get') return response({ meta: { ...paper, hasText: true }, notes: await annotationApi['notes.get']({ id: args.id }) })
        if (method === 'notes.save') {
          writes++
          if (saveFailure) return { ok: true, json: async () => ({ ok: false, error: 'SYNTHETIC_NOTES_SAVE_FAILURE' }) }
          const pending = annotationApi[method](args); pendingSaves.push(pending); return response(await pending)
        }
      })
      // No window.prompt stub: addHighlight opens built-in input modal after geometry passes.
      await f.open()
      assert.deepEqual(f.api.state.current.notes.highlights, [existing], 'open must load the existing real notes')
      await f.document.querySelector('[data-tab="page"]').emit('click'); await f.settle()
      const wraps = [1, 2].map(page => f.document.querySelector(`.page-wrap[data-page="${page}"]`))
      const spans = wraps.map((wrap, index) => {
        wrap.getBoundingClientRect = () => ({ left: 30, top: 100 + index * 820, width: 600, height: 800, right: 630, bottom: 900 + index * 820 })
        const span = new Element('span', `Synthetic page ${index + 1} text`)
        wrap.querySelector('.pdf-text-layer').append(span); return span
      })
      const text = cross ? 'first page ending second page beginning' : 'Complete single page selection'
      const top = scenario === 'outside' ? 901 : scenario === 'tiny-edge' ? 899.5 : scenario === 'bottom' || cross ? 870 : 180
      const first = { left: 90, top, width: 120, height: 16 }
      const range = { startContainer: spans[0], endContainer: cross ? spans[1] : spans[0], startOffset: 0, endOffset: 12,
        getClientRects: () => cross ? [first, { left: 90, top: 940, width: 150, height: 16 }] : [first],
        getBoundingClientRect: () => ({ left: 90, top, width: 150, height: 16 }), intersectsNode: () => false }
      const selection = { rangeCount: 1, anchorNode: scenario.includes('backward') ? spans[1] : spans[0], focusNode: scenario.includes('backward') ? spans[0] : spans[cross ? 1 : 0], toString: () => text, getRangeAt: () => range }
      f.window.getSelection = () => ({ ...selection, toString: () => 'x' })
      await f.document.emit('mouseup', { target: spans[0] })
      assert.equal(f.document.querySelector('.floating-menu'), null, 'short selection offers no save')
      assert.equal(writes, 0)
      f.window.getSelection = () => selection
      await f.document.emit('selectionchange')
      await f.document.emit('mouseup', { target: spans[cross ? 1 : 0] })
      const button = f.button('高亮')
      if (scenario.startsWith('collapsed') || !cross) f.window.getSelection = () => null
      if (scenario === 'changed-selection') f.window.getSelection = () => ({ ...selection, getRangeAt: () => ({ ...range, endContainer: spans[0], getClientRects: () => [first] }) })
      await f.document.emit('selectionchange')
      const highlightPending = button.emit('click')
      await f.settle()
      const noteModal = f.document.querySelector('[data-input-modal]')
      if (noteModal) {
        prompts++
        const noteInput = noteModal.querySelector('[data-field="note"]')
        noteInput.value = 'New selection note'
        await noteInput.emit('input')
        await noteModal.querySelector('[data-modal-confirm]').emit('click')
      }
      await highlightPending; await Promise.all(pendingSaves); await f.settle()
      f.window.getSelection = () => null
      await f.document.emit('selectionchange'); await f.settle()
      const saved = await annotationApi['notes.get']({ id: paper.id })
      if (cross || scenario === 'outside') {
        assert.equal(writes, 0, 'rejected geometry must never call notes.save')
        assert.equal(prompts, 0, 'refuse before asking for a note')
        assert.match(f.toast.textContent, /跨页|页面.*重新划选/)
        assert.doesNotMatch(f.toast.textContent, /已保存/)
        assert.equal(JSON.stringify(saved), before, 'rejection leaves existing notes byte-equivalent')
      } else {
        assert.equal(writes, 1); assert.equal(prompts, 1)
        const submitted = f.requests.findLast(r => r.url.endsWith('/notes.save')).args.highlights
        assert.equal(submitted.length, 2, 'UI submits old and new highlights')
        assert.equal(submitted[1].text, text)
        assert.equal(submitted[1].note, 'New selection note')
        assert.equal(submitted[1].page, 1)
        assert.equal(submitted[1].rects[0].y, (top - 100) / 800)
        if (saveFailure) {
          assert.match(f.toast.textContent, /保存笔记失败.*SYNTHETIC_NOTES_SAVE_FAILURE/)
          assert.doesNotMatch(f.toast.textContent, /已保存高亮/)
          assert.deepEqual(JSON.parse(JSON.stringify(f.api.state.current.notes.highlights)), [existing], 'failed highlight is not published locally')
        } else {
          assert.equal(saved.highlights.length, 2)
          assert.deepEqual(saved.highlights[1], submitted[1])
          assert.match(f.toast.textContent, /已保存高亮/)
        }
        assert.equal(f.document.querySelector('.page-wrap[data-page="1"]').querySelectorAll('.hl').length, saveFailure ? 0 : 1)
      }
      assert.deepEqual(saved.highlights[0], existing)
      assert.ok(saved.highlights.every(h => h.rects.every(r => Number.isFinite(r.x + r.y + r.w + r.h) && r.x >= 0 && r.y >= 0 && r.x < 1 && r.y < 1 && r.w > 0 && r.h > 0 && r.x + r.w <= 1 && r.y + r.h <= 1)))
      // A fresh process must see the same notes through the public RPC, without the UI cache.
      const { spawnSync } = await import('node:child_process')
      const { childEnvironment } = await import('./loop/env.mjs')
      const env = childEnvironment({})
      Object.assign(env, { DSH_PAPER_WORKBENCH_DATA: dataRoot, PYTHONUTF8: '1', PB_FORCE_SYNTH_SAMPLE: '1', PADDLE_OCR_TOKEN: '' })
      const restart = spawnSync(process.execPath, ['--input-type=module', '-e', `import {createApi} from ${JSON.stringify(new URL('../lib/index.js', import.meta.url).href)}; console.log(JSON.stringify(await createApi()['notes.get']({id:'paper-a'})))`], { env, encoding: 'utf8', shell: false, windowsHide: true, timeout: 15000 })
      assert.equal(restart.status, 0, restart.stderr)
      assert.deepEqual(JSON.parse(restart.stdout), saved)
      await f.open(); await f.document.querySelector('[data-tab="page"]').emit('click'); await f.settle()
      assert.equal(f.document.querySelector('.page-wrap[data-page="2"]').querySelectorAll('.hl').length, 1, 'existing highlighter survives reopen')
      assert.equal(f.document.querySelector('.page-wrap[data-page="1"]').querySelectorAll('.hl').length, cross || scenario === 'outside' || saveFailure ? 0 : 1)
    })
  }
  // fingerprint: reader-annotation-content-hash-conflates-distinct-occurrences
  const model = await import('../lib/doc.js')
  const shared = 'The measured accuracy is 91 percent.'
  const makeDoc = (revision, duplicate) => ({ ...structuredClone(doc), revision, paragraphs: [
    { ...doc.paragraphs[0], text: duplicate ? shared : 'A different baseline.', hash: model.paragraphHash('body', duplicate ? shared : 'A different baseline.') },
    { ...doc.paragraphs[1], text: shared, hash: model.paragraphHash('body', shared) },
  ] })
  const marked = f => [...new Set(f.document.querySelectorAll('[data-ann-id]').map(node => node.closest('.para')?.id).filter(Boolean))].sort()
  for (const mode of ['unique', 'new-duplicate', 'rebuilt-duplicate']) {
    await check(`annotations preserve occurrence identity: ${mode}`, async () => {
      await store.clearAnnotations(paper.id)
      const previous = makeDoc('revision-before', mode === 'new-duplicate')
      await model.writeRebuiltDoc(paper.id, null, previous)
      const key = previous.paragraphs[1].hash
      await store.writeTrans(paper.id, { entries: { [key]: { zh: '实测准确率为百分之九十一。' } } })
      const translations = JSON.stringify(await store.readTrans(paper.id))
      const f = await fixture('?embed=1&native=1', async (url, init) => {
        const method = String(url).split('/api/')[1]
        const args = init.body ? JSON.parse(init.body) : {}
        if (method === 'doc.get') return response({ doc: await store.readDoc(paper.id), trans: await store.readTrans(paper.id), annotations: await store.readAnnotations(paper.id), studyNotes: [] })
        if (method?.startsWith('annotations.')) return response(await annotationApi[method](args))
      })
      await f.open()
      f.select(shared, ['para-p2'])
      await f.api.createRichAnnotation('comment', 'yellow', 'Evaluation on page 3')
      f.clearSelection()
      const saved = await store.readAnnotations(paper.id)
      assert.equal(saved.length, 1)
      assert.equal(saved[0].page, 3)
      assert.equal(saved[0].blockId, 'b-two')
      assert.equal(saved[0].sectionId, 's2')
      assert.deepEqual(marked(f), ['para-p2'], 'new annotation paints only the selected occurrence')
      if (mode === 'rebuilt-duplicate') {
        let before = previous
        for (const revision of ['revision-after', 'revision-latest']) {
          const rebuilt = makeDoc(revision, true)
          await model.writeRebuiltDoc(paper.id, before, rebuilt)
          assert.deepEqual(rebuilt.annotationReview, [{ id: saved[0].id, revision: 'revision-before', reason: 'ambiguous' }])
          before = rebuilt
        }
        await f.open()
        assert.deepEqual(JSON.parse(JSON.stringify(f.api.state.doc.annotationReview)), before.annotationReview, 'reader receives persisted review')
        assert.equal(f.api.state.annotations[0].id, saved[0].id)
        assert.deepEqual(marked(f), [], 'review blocks painting every candidate')
      }
      f.api.state.tab = 'notes'; f.api.render(true)
      const card = f.document.querySelector('.ann-note-card')
      assert.match(card.textContent, /Evaluation on page 3/)
      assert.match(card.textContent, /The measured accuracy is 91 percent/)
      await f.button('跳回原文').emit('click')
      await f.settle()
      if (mode === 'rebuilt-duplicate') {
        assert.equal(f.api.state.tab, 'page')
        assert.equal(f.api.state.page, 3)
        assert.match(f.toast.textContent, /复核/)
        assert.deepEqual(marked(f), [])
      } else {
        assert.equal(f.api.state.tab, 'compare')
        assert.ok(f.document.getElementById('para-p2').scrolled)
        assert.ok(!f.document.getElementById('para-p1').scrolled)
        assert.deepEqual(marked(f), ['para-p2'])
      }
      assert.equal(JSON.stringify(await store.readAnnotations(paper.id)), JSON.stringify(saved))
      assert.equal(JSON.stringify(await store.readTrans(paper.id)), translations, 'content translation keys remain unchanged')
    })
  }
  await check('duplicate occurrence painting, translation repaint and clear stay scoped to their location', async () => {
    await store.clearAnnotations(paper.id)
    const current = makeDoc('revision-scoped', true)
    // Same page, different block and section: page alone cannot distinguish them.
    current.paragraphs[1].page = 1
    const key = current.paragraphs[1].hash
    await store.writeDoc(paper.id, current)
    const zh = '实测准确率为百分之九十一。'
    await store.writeTrans(paper.id, { entries: { [key]: { zh } } })
    const originals = [0, 1].flatMap(index => ['orig', 'zh'].map(target => ({
      ...annotation(`scoped-${index}-${target}`, key, target === 'zh' ? zh : shared, `Note ${index} ${target}`),
      target, page: 1, blockId: current.paragraphs[index].blockId, sectionId: current.paragraphs[index].section,
    })))
    await store.saveAnnotations(paper.id, originals)
    const f = await fixture('?embed=1&native=1', async (url, init) => {
      const method = String(url).split('/api/')[1], args = init.body ? JSON.parse(init.body) : {}
      if (method === 'doc.get') return response({ doc: await store.readDoc(paper.id), trans: await store.readTrans(paper.id), annotations: await store.readAnnotations(paper.id), studyNotes: [] })
      if (method?.startsWith('annotations.')) return response(await annotationApi[method](args))
    })
    await f.open()
    for (let pass = 0; pass < 2; pass++) {
      f.api.render(true) // includes the real paintAllTranslations path
      for (const index of [0, 1]) {
        const para = f.document.getElementById('para-p' + (index + 1))
        assert.deepEqual([...new Set(para.querySelectorAll('[data-ann-id]').map(node => node.getAttribute('data-ann-id')))].sort(), [`scoped-${index}-orig`, `scoped-${index}-zh`])
      }
    }
    const left = f.document.getElementById('para-p1')
    await left.querySelectorAll('button').find(button => button.textContent === '清除标注').emit('click')
    assert.deepEqual(ids(await store.readAnnotations(paper.id)), ['scoped-1-orig', 'scoped-1-zh'])
    await f.api.clearParagraphAnnotations(key, { paragraphKey: key, blockId: 'b-two', sectionId: 's2', page: 1, target: 'orig', startOffset: 1000, endOffset: 1001 })
    assert.deepEqual(ids(await store.readAnnotations(paper.id)), ['scoped-1-orig', 'scoped-1-zh'], 'nonoverlapping selection must not clear the whole paragraph')
    for (const [identity, expected] of [
      [{ blockId: 'b-gone', page: 1, sectionId: 's2' }, []],
      [{ page: 1 }, []],
      [{ page: 1, sectionId: 's2' }, ['para-p2']],
    ]) {
      f.api.state.annotations = [{ ...originals[1], id: 'legacy-location', blockId: null, sectionId: null, ...identity }]
      f.api.render(true)
      assert.deepEqual(marked(f), expected, 'missing or ambiguous identity must not guess an instance')
    }
  })
  await check('review button uses saved English target, preserving real residual-English warnings for Chinese', async () => {
    const cfg = await store.getConfig()
    const body = structuredClone(doc)
    body.paragraphs[0].text = '第一段中文原文。'
    body.paragraphs[1].text = '第二段中文原文。'
    const entries = {
      'hash-one': 'The first section describes the method and the assumptions used in the experiment.',
      'hash-two': 'The second section explains the observed results and outlines several limitations.',
    }
    try {
      await store.writeDoc(paper.id, body)
      const japanese = { 'hash-one': '実験の方法と前提を説明します。', 'hash-two': '結果と限界を示します。' }
      for (const [target, selection, savedEntries, expected] of [
        ['en-GB', 'zh', entries, []], ['zh', 'en', entries, ['english-left', 'english-left']], ['ja', 'en', japanese, []],
      ]) {
        await store.setConfig({ ai: { ...cfg.ai, target: selection } })
        await store.writeTrans(paper.id, { target, entries: savedEntries })
        const before = await store.readTrans(paper.id)
        const f = await fixture('?embed=1&native=1', async (url, init) => {
          const args = init.body ? JSON.parse(init.body) : {}
          if (String(url).endsWith('/doc.get')) return response({
            doc: await store.readDoc(args.id), trans: await store.readTrans(args.id), annotations: [], studyNotes: [],
          })
          if (String(url).endsWith('/review.run')) return response(await annotationApi['review.run'](args))
        })
        await f.open(paper.id)
        await f.button('译文自检').emit('click')
        await f.settle()
        const saved = (await annotationApi['review.get']({ id: paper.id })).review
        assert.equal(saved.stats.checked, 2)
        assert.deepEqual(saved.issues.map(issue => issue.code), expected)
        assert.deepEqual(Array.from(f.api.state.review.issues, issue => issue.code), expected)
        assert.match(f.toast.textContent, expected.length ? /2 处可疑/ : /自检通过/)
        assert.deepEqual(await store.readTrans(paper.id), before)
        const child = spawnSync(process.execPath, ['--input-type=module', '-e', `
          import { createApi } from './lib/index.js'
          const api = createApi()
          const id = process.argv[1]
          const { review: before } = await api['review.get']({ id })
          const { review: after } = await api['review.run']({ id, mode: 'static' })
          const codes = review => review.issues.map(issue => issue.code)
          console.log(JSON.stringify({ before: codes(before), after: codes(after) }))
        `, paper.id], {
          cwd: new URL('..', import.meta.url),
          env: { ...childEnvironment({}), DSH_PAPER_WORKBENCH_DATA: dataRoot, PB_DB_ENGINE: process.env.PB_DB_ENGINE || '' },
          encoding: 'utf8', windowsHide: true, timeout: 15000,
        })
        assert.equal(child.status, 0, child.stderr || String(child.error || '冷进程自检失败'))
        assert.deepEqual(JSON.parse(child.stdout), { before: expected, after: expected })
      }

      // A partial retranslation can leave rows in different languages.
      await store.writeTrans(paper.id, { target: 'zh', entries: { 'hash-one': entries['hash-one'] } })
      await store.mergeTrans(paper.id, { target: 'en', entries: { 'hash-two': entries['hash-two'] } })
      const snapshot = await store.readTrans(paper.id)
      assert.equal(snapshot.target, 'en')
      assert.ok(!Object.hasOwn(snapshot, 'entryTargets'), 'ordinary reader adapters keep their existing shape')
      const { review } = await annotationApi['review.run']({ id: paper.id, mode: 'static' })
      assert.equal(review.stats.checked, 2)
      assert.deepEqual(review.issues.map(issue => [issue.key, issue.code]), [['hash-one', 'english-left']])
      const detailed = await store.readTrans(paper.id, { includeEntryTargets: true })
      assert.deepEqual(detailed.entryTargets, { 'hash-one': 'zh', 'hash-two': 'en' })
      const child = spawnSync(process.execPath, ['--input-type=module', '-e', `
        import { createApi } from './lib/index.js'
        const api = createApi(), id = process.argv[1]
        for (const mode of ['static', 'both']) {
          const { review } = await api['review.run']({ id, mode, target: 'en' })
          console.log(JSON.stringify(review.issues.map(issue => [issue.key, issue.code])))
        }
      `, paper.id], {
        cwd: new URL('..', import.meta.url),
        env: { ...childEnvironment({}), DSH_PAPER_WORKBENCH_DATA: dataRoot, PB_DB_ENGINE: process.env.PB_DB_ENGINE || '' },
        encoding: 'utf8', windowsHide: true, timeout: 15000,
      })
      assert.equal(child.status, 0, child.stderr || '混合目标冷进程自检失败')
      assert.deepEqual(child.stdout.trim().split(/\r?\n/).map(line => JSON.parse(line)), [
        [['hash-one', 'english-left']], [['hash-one', 'english-left']],
      ])
    } finally {
      await store.setConfig({ ai: cfg.ai })
    }
  })
  for (const navigation of ['switch', 'aba', 'reopen']) {
    for (const fail of [false, true]) {
      await check(`review ${navigation}/${fail ? 'failure' : 'success'} releases only its generation busy`, async () => {
        const pending = []
        const f = await fixture('?embed=1&native=1', async (url, init) => {
          const args = init.body ? JSON.parse(init.body) : {}
          if (String(url).endsWith('/doc.get')) return response({
            doc: await store.readDoc(args.id), trans: await store.readTrans(args.id), annotations: [], studyNotes: [],
          })
          if (!String(url).endsWith('/review.run')) return undefined
          // Execute the production static reviewer and persist against the captured paper.
          const value = await annotationApi['review.run'](args)
          return new Promise((resolve, reject) => pending.push({ id: args.id, value, resolve, reject }))
        })
        await store.writeDoc(paper.id, doc)
        await store.writeDoc(other.id, { ...doc, revision: 'revision-b' })
        for (const id of [paper.id, other.id]) await store.writeTrans(id, { entries: { 'hash-one': `论文 ${id} 的译文`, 'hash-two': '第二段。' } })
        const storedTranslations = JSON.stringify(await Promise.all([store.readTrans(paper.id), store.readTrans(other.id)]))
        const otherReport = JSON.stringify(await store.readReview(other.id))
        await f.open(paper.id)
        const start = async () => {
          const count = pending.length
          const button = f.button('译文自检')
          assert.ok(!button.disabled, 'new generation must be able to start review')
          const request = button.emit('click')
          for (let i = 0; pending.length === count && i < 200; i++) await new Promise(resolve => setTimeout(resolve, 1))
          assert.equal(pending.length, count + 1)
          assert.equal(f.api.state.reviewBusy, true)
          return { request, held: pending.at(-1) }
        }
        const old = await start()
        assert.equal(old.held.id, paper.id)
        assert.equal(JSON.stringify(await store.readReview(other.id)), otherReport, 'A review must not persist on B')
        if (navigation !== 'reopen') await f.open(other.id)
        if (navigation !== 'switch') await f.open(paper.id)
        assert.equal(f.api.state.reviewBusy, false, 'navigation must release the old busy state')
        const translationBefore = JSON.stringify(f.api.state.trans)
        const current = await start()
        const before = { toast: f.toast.textContent, review: f.api.state.review }
        if (fail) old.held.reject(new Error('synthetic old review failure'))
        else old.held.resolve(response(old.held.value))
        await old.request
        assert.equal(f.api.state.reviewBusy, true, 'old finally must not release current review')
        assert.equal(f.toast.textContent, before.toast)
        assert.equal(f.api.state.review, before.review)
        assert.equal(JSON.stringify(f.api.state.trans), translationBefore)
        current.held.resolve(response(current.held.value))
        await current.request
        assert.equal(f.api.state.reviewBusy, false)
        assert.ok(f.api.state.review)
        assert.match(f.toast.textContent, /自检通过|自检发现/)
        assert.ok(!f.button('译文自检').disabled)
        assert.ok(await store.readReview(paper.id), 'original report remains persisted on A')
        assert.equal(JSON.stringify(await Promise.all([store.readTrans(paper.id), store.readTrans(other.id)])), storedTranslations)
      })
    }
  }
  async function mutationCase(operation, timing, fail = false) {
    await store.clearAnnotations(paper.id)
    await store.clearAnnotations(other.id)
    await store.saveAnnotations(paper.id, annA)
    await store.saveAnnotations(other.id, annB)
    let release, reached
    const gate = new Promise(resolve => { release = resolve })
    const started = new Promise(resolve => { reached = resolve })
    let held = false
    const f = await fixture('?embed=1&native=1', async (url, init) => {
      const method = String(url).split('/api/')[1]
      const args = init.body ? JSON.parse(init.body) : {}
      if (method === 'doc.get') return response({
        doc: args.id === other.id ? { ...doc, revision: 'revision-b', paragraphs: [{ ...doc.paragraphs[0], hash: 'hash-b-unrelated', text: 'Unrelated paper B content.' }] } : structuredClone(doc),
        trans: { entries: {} }, annotations: await store.readAnnotations(args.id), studyNotes: [],
      })
      if (!method?.startsWith('annotations.')) return undefined
      const hold = !held && args.id === paper.id
      if (hold) held = true
      // Include an in-flight request that executes only after navigation.
      if (hold && timing === 'execute-after-switch') { reached(); await gate }
      const failed = fail && args.id === paper.id
      const value = failed ? null : await annotationApi[method](args)
      if (hold && timing !== 'execute-after-switch') { reached(); await gate }
      if (failed) throw new Error('synthetic annotation failure')
      return response(value)
    })
    await f.open(paper.id)
    let pending
    if (operation === 'save') {
      f.api.openAnnotationPopover({ ...annA, note: 'A saved note' })
      pending = f.button('保存').emit('click')
    } else if (operation === 'delete') pending = f.api.deleteAnnotationById(annA.id)
    else if (operation === 'paragraph') pending = f.api.clearParagraphAnnotations(annA.paragraphKey)
    else pending = f.api.clearAllAnnotations()
    await started
    if (timing !== 'same-paper') await f.open(other.id)
    if (timing === 'reopen') {
      await store.saveAnnotations(paper.id, annotation('ann-a-new', 'hash-two', 'Second', 'A newer generation note'))
      await f.open(paper.id)
    }
    f.api.state.tab = 'notes'
    f.api.render(true)
    const before = ids(f.api.state.annotations)
    const bodyBefore = f.app.textContent
    const toastBefore = f.toast.textContent
    f.api.openAnnotationPopover(timing === 'same-paper' || timing === 'reopen' ? annA : annB)
    const popover = f.document.querySelector('.ann-popover')
    release()
    await pending
    await f.settle()
    const savedA = await store.readAnnotations(paper.id)
    const savedB = await store.readAnnotations(other.id)
    assert.deepEqual(ids(savedB), ['ann-b'], 'B persistence must never contain A annotations')
    assert.equal(savedB[0].note, 'B original note')
    if (timing !== 'same-paper') {
      assert.deepEqual(ids(f.api.state.annotations), before, `${operation}: old completion must not replace current annotations (${timing})`)
      assert.equal(f.app.textContent, bodyBefore, 'old response must not repaint current source or notes')
      assert.equal(f.document.querySelector('.ann-popover'), popover, 'current popover must survive old response')
      assert.equal(f.toast.textContent, toastBefore, 'old operation must not overwrite current feedback')
      if (timing !== 'reopen') {
        const cards = f.document.querySelectorAll('.ann-note-card')
        assert.equal(cards.length, 1)
        assert.match(cards[0].textContent, /Unrelated.*B original note/)
        assert.doesNotMatch(cards[0].textContent, /First|A private|A saved/)
        // Edit the actual visible B card, then verify its real write cannot copy A to B.
        f.api.closeAnnotationPopover()
        await f.button('编辑').emit('click')
        await f.document.querySelector('.ann-popover textarea').emit('input', { target: { value: 'B edited note' } })
        // Failure cases keep the fault only for A, so B's own operation stays available.
        await f.button('保存').emit('click')
        const editedB = await store.readAnnotations(other.id)
        assert.deepEqual(ids(editedB), ['ann-b'])
        assert.equal(editedB[0].note, 'B edited note')
        assert.equal(editedB[0].paragraphKey, 'hash-b-unrelated')
      }
    } else {
      assert.deepEqual(ids(f.api.state.annotations), fail || operation === 'save' ? ['ann-a'] : [])
      assert.match(f.toast.textContent, fail ? /失败/ : /已/)
      if (operation === 'save' && !fail) assert.equal(f.api.state.annotations[0].note, 'A saved note')
    }
    assert.deepEqual(ids(savedA), [...(fail || operation === 'save' ? ['ann-a'] : []), ...(timing === 'reopen' ? ['ann-a-new'] : [])].sort())
    if (!fail && operation === 'save') assert.equal(savedA.find(item => item.id === 'ann-a').note, 'A saved note')
    if (timing !== 'same-paper') {
      await f.open(paper.id)
      assert.deepEqual(ids(f.api.state.annotations), ids(savedA), 'returning to A loads its completed operation')
    }
  }
  // Removing the paper/generation guard should break the corresponding visible-state assertion.
  for (const operation of ['save', 'delete', 'paragraph', 'all']) {
    for (const timing of ['same-paper', 'switch', 'reopen']) {
      for (const fail of [false, true]) await check(`annotation ${operation}: ${timing}, ${fail ? 'failure' : 'success'} preserves paper ownership`, () => mutationCase(operation, timing, fail))
    }
  }
  await check('annotation submitted save executes against original paper after switching', () => mutationCase('save', 'execute-after-switch'))
  await check('Markdown archive rejects study-note EIO and the real export button reports failure without a download', async () => {
    const id = paper.id
    await annotationApi['studyNotes.save']({ id, note: { id: 'export-note', title: '实验总结', markdown: '初稿', page: 2 } })
    const edited = await annotationApi['studyNotes.save']({ id, note: { id: 'export-note', title: '实验总结', markdown: '修订结论 42', page: 2 } })
    assert.equal(edited.studyNotes.length, 1, 'same ID edits the saved note')
    await store.clearAnnotations(id)
    await annotationApi['annotations.save']({ id, annotation: annotation('export-ann', 'hash-one', 'First', '归档批注') })
    await assert.rejects(annotationApi['paper.exportMarkdown']({}), /缺少 id/)
    const normal = await annotationApi['paper.exportMarkdown']({ id, includeTrans: false })
    assert.match(normal.markdown, /修订结论 42/)
    assert.match(normal.markdown, /归档批注/)
    const backend = await store.getDbBackend()
    const original = backend.studyNoteList
    let injected = 0
    const failOnce = () => {
      backend.studyNoteList = async () => {
        backend.studyNoteList = original
        injected++
        throw Object.assign(new Error('合成的单次研读笔记读取失败'), { code: 'EIO' })
      }
    }
    try {
      const f = await fixture('?embed=1&native=1', async (url, init) => {
        const method = url.split('/api/')[1]
        const args = init.body ? JSON.parse(init.body) : {}
        if (method === 'doc.get') return response({ doc: await store.readDoc(id), trans: await store.readTrans(id), annotations: await store.readAnnotations(id), studyNotes: await store.readStudyNotes(id) })
        if (method === 'paper.exportMarkdown') {
          try { return response(await annotationApi[method](args)) }
          catch (error) { return { ok: true, json: async () => ({ ok: false, error: error.message }) } }
        }
      })
      await f.open()
      f.api.state.tab = 'notes'; f.api.render(true)
      assert.match(f.document.querySelector('.study-note-body').textContent, /修订结论 42/)
      await f.button('导出 Markdown').emit('click'); await f.settle()
      assert.equal(f.downloads.length, 1)
      assert.match(await f.downloads[0].blob.text(), /修订结论 42/)
      assert.match(f.toast.textContent, /已发起文件下载/)
      failOnce()
      let exportError
      try { await annotationApi['paper.exportMarkdown']({ id, includeTrans: false }) } catch (error) { exportError = error }
      failOnce()
      await f.button('导出 Markdown').emit('click'); await f.settle()
      const failedUi = { downloads: f.downloads.length, toast: f.toast.textContent }
      assert.equal((await store.readStudyNotes(id))[0].markdown, '修订结论 42', 'failed export must preserve source notes')
      assert.match(f.document.querySelector('.study-note-body').textContent, /修订结论 42/)
      await f.button('导出 Markdown').emit('click'); await f.settle()
      assert.match(await f.downloads.at(-1).blob.text(), /修订结论 42/)
      assert.match(f.toast.textContent, /已发起文件下载/)
      const retry = await annotationApi['paper.exportMarkdown']({ id, includeTrans: false })
      assert.equal(retry.markdown, normal.markdown)
      await annotationApi['studyNotes.clear']({ id })
      const empty = await annotationApi['paper.exportMarkdown']({ id, includeTrans: false })
      assert.doesNotMatch(empty.markdown, /AI 讲解与研读笔记/)
      assert.match(empty.markdown, /归档批注/)
      assert.equal(injected, 2)
      console.log('EXPORT_EIO ' + JSON.stringify({ directError: exportError?.message || null, ...failedUi, retryDownloads: f.downloads.length }))
      assert.equal(exportError?.code, 'EIO', 'failed note read must reject a complete archive')
      assert.equal(failedUi.downloads, 1, 'failed export must not create a second download')
      assert.match(failedUi.toast, /导出失败：.*单次研读笔记读取失败/)
    } finally { backend.studyNoteList = original }
  })
  for (const boundary of ['annList', 'transAll', 'notes.json', 'doc.json']) {
    await check(`complete Markdown archive rejects ${boundary} EIO at the real download handler`, async () => {
      const id = paper.id
      const fsp = (await import('node:fs/promises')).default
      const originalText = 'Synthetic archive original must survive every failed export.'
      await store.writeTextCache(id, { pages: [{ page: 1, w: 600, h: 800, blocks: [{ type: 'text', text: originalText, bbox: [30, 30, 560, 60] }] }] })
      await store.clearAnnotations(id)
      await store.clearDocCache(id)
      const built = await model.getDoc(id)
      const paragraph = built.doc.paragraphs.find(p => p.text.includes(originalText))
      assert.ok(paragraph, 'normal fixture must contain the intended source paragraph')
      await store.mergeTrans(id, { entries: { [paragraph.hash]: { zh: '归档正文译文 114' } } })
      await store.writeNotes(id, { highlights: [{ text: '归档高亮 114', note: '高亮笔记', page: 1 }] })
      await store.saveAnnotations(id, annotation('archive-boundary', paragraph.hash, originalText, '归档独立批注 114'))
      await store.saveStudyNote(id, { id: 'archive-study', title: '研读', markdown: '归档研读笔记 114' })
      const normal = await annotationApi['paper.exportMarkdown']({ id })
      const contents = [originalText, '归档正文译文 114', '归档高亮 114', '归档独立批注 114', '归档研读笔记 114']
      for (const text of contents) assert.ok(normal.markdown.includes(text), text)
      const snapshot = async () => JSON.stringify(await Promise.all([store.readNotes(id), store.readDoc(id), store.readTrans(id), store.readAnnotations(id), store.readStudyNotes(id), store.readAnnotations(other.id), store.readTrans(other.id), store.readStudyNotes(other.id)]))
      const before = await snapshot()
      const backend = await store.getDbBackend()
      const original = boundary.endsWith('.json') ? fsp.readFile : backend[boundary]
      const message = '合成单次归档读取失败 ' + boundary
      let injected = 0
      const restore = () => { if (boundary.endsWith('.json')) fsp.readFile = original; else backend[boundary] = original }
      const failOnce = () => {
        const fail = () => { restore(); injected++; throw Object.assign(new Error(message), { code: 'EIO' }) }
        if (boundary.endsWith('.json')) fsp.readFile = async (file, ...args) => path.resolve(String(file)) === path.resolve(store.paperFile(id, boundary)) ? fail() : original(file, ...args)
        else backend[boundary] = async (...args) => args[0] === id ? fail() : original.apply(backend, args)
      }
      try {
        const f = await fixture('?embed=1&native=1', async (url, init) => {
          const method = url.split('/api/')[1]
          const args = init.body ? JSON.parse(init.body) : {}
          if (method === 'doc.get') return response({ doc: await store.readDoc(id), trans: await store.readTrans(id), annotations: await store.readAnnotations(id), studyNotes: await store.readStudyNotes(id) })
          if (method === 'paper.exportMarkdown') {
            try { return response(await annotationApi[method](args)) }
            catch (error) { return { ok: true, json: async () => ({ ok: false, error: error.message }) } }
          }
        })
        await f.open()
        f.api.state.tab = 'notes'; f.api.render(true)
        await f.button('导出 Markdown').emit('click'); await f.settle()
        assert.equal(f.downloads.length, 1)
        for (const text of contents) assert.ok((await f.downloads[0].blob.text()).includes(text), text)
        failOnce()
        let apiError
        try { await annotationApi['paper.exportMarkdown']({ id }) } catch (error) { apiError = error }
        failOnce()
        await f.button('导出 Markdown').emit('click'); await f.settle()
        const failedUi = { downloads: f.downloads.length, toast: f.toast.textContent }
        restore()
        await f.button('导出 Markdown').emit('click'); await f.settle()
        const retry = await annotationApi['paper.exportMarkdown']({ id })
        assert.equal(retry.markdown, normal.markdown, 'retry must recover the actual complete contents')
        assert.equal(await snapshot(), before, 'source records and the other paper must remain intact')
        assert.equal(injected, 2, 'direct API and UI must each reach the intended real boundary')
        console.log('ARCHIVE_EIO ' + JSON.stringify({ boundary, error: apiError?.message || null, ...failedUi, retryDownloads: f.downloads.length }))
        assert.equal(apiError?.code, 'EIO')
        assert.equal(failedUi.downloads, 1, 'failed export must not download incomplete content')
        assert.equal(failedUi.toast, '导出失败：' + message)
        assert.equal(f.downloads.length, 2)
        assert.equal(await f.downloads[1].blob.text(), normal.markdown)
      } finally { restore() }
    })
  }
  for (const boundary of ['text.json', 'ocr.md', 'layout.json', 'layout-data/current.json', 'layout-data/revisions/source.json']) {
    await check(`complete archive propagates ${boundary} source EIO when rebuilding a missing document`, async () => {
      const id = paper.id
      const fsp = (await import('node:fs/promises')).default
      const originalRead = fsp.readFile
      const originalText = 'Supported rebuild source retains this complete archive body.'
      await store.clearDocCache(id)
      await store.clearTrans(id)
      await fsp.unlink(store.paperFile(id, 'text.json')).catch(error => { if (error.code !== 'ENOENT') throw error })
      if (boundary === 'ocr.md') await store.writeOcr(id, originalText)
      else {
        await store.writeOcr(id, '')
        await store.writeTextCache(id, { pages: [{ page: 1, w: 600, h: 800, blocks: [{ type: 'text', text: originalText, bbox: [30, 30, 560, 60] }] }] })
      }
      const target = store.paperFile(id, boundary)
      if (boundary.startsWith('layout')) {
        await fsp.mkdir(path.dirname(target), { recursive: true })
        if (boundary.includes('/revisions/')) await fsp.writeFile(store.paperFile(id, 'layout-data/current.json'), JSON.stringify({ revision: 'source' }))
        await fsp.writeFile(target, JSON.stringify(boundary.endsWith('current.json') ? { cleared: true } : { version: 1, blocks: [] }))
      }
      const built = await model.getDoc(id)
      const paragraph = built.doc.paragraphs.find(p => p.text.includes(originalText))
      assert.ok(paragraph, 'normal source must supply the actual exported body')
      await store.mergeTrans(id, { entries: { [paragraph.hash]: { zh: '重建来源完整译文 114' } } })
      const normal = await annotationApi['paper.exportMarkdown']({ id })
      assert.ok(normal.markdown.includes(originalText) && normal.markdown.includes('重建来源完整译文 114'))
      const sourceBytes = await originalRead(target)
      const records = async () => JSON.stringify(await Promise.all([store.readNotes(id), store.readTrans(id), store.readAnnotations(id), store.readStudyNotes(id), store.readTrans(other.id), store.readStudyNotes(other.id)]))
      const before = await records()
      const f = await fixture('?embed=1&native=1', async (url, init) => {
        const method = url.split('/api/')[1], args = init.body ? JSON.parse(init.body) : {}
        if (method === 'doc.get') return response(await annotationApi[method](args))
        if (method === 'paper.exportMarkdown') {
          try { return response(await annotationApi[method](args)) }
          catch (error) { return { ok: true, json: async () => ({ ok: false, error: error.message }) } }
        }
      })
      await f.open(); f.api.state.tab = 'notes'; f.api.render(true)
      const click = async () => { await f.button('导出 Markdown').emit('click'); await f.settle() }
      await click()
      assert.equal(f.downloads.length, 1)
      assert.equal(await f.downloads[0].blob.text(), normal.markdown)
      await store.clearDocCache(id)
      const message = '正文重建源读取失败 ' + boundary
      let reads = 0
      fsp.readFile = async (file, ...args) => {
        if (path.resolve(String(file)) === path.resolve(target)) { reads++; throw Object.assign(new Error(message), { code: 'EIO' }) }
        return originalRead(file, ...args)
      }
      try {
        let error
        try { await annotationApi['paper.exportMarkdown']({ id }) } catch (caught) { error = caught }
        await click()
        const failedUi = { downloads: f.downloads.length, toast: f.toast.textContent }
        fsp.readFile = originalRead
        assert.deepEqual(await originalRead(target), sourceBytes)
        assert.equal(await records(), before)
        const retry = await annotationApi['paper.exportMarkdown']({ id })
        await click()
        assert.equal(retry.markdown, normal.markdown)
        assert.equal(await f.downloads.at(-1).blob.text(), normal.markdown)
        console.log('REBUILD_ARCHIVE ' + JSON.stringify({ boundary, error: error?.message, reads, ...failedUi, retryDownloads: f.downloads.length }))
        assert.equal(error?.code, 'EIO')
        assert.equal(reads, 2)
        assert.equal(failedUi.downloads, 1)
        assert.equal(failedUi.toast, '导出失败：' + message)
        assert.equal(f.downloads.length, 2)
      } finally {
        fsp.readFile = originalRead
        if (boundary.startsWith('layout')) await fsp.unlink(target)
        if (boundary.includes('/revisions/')) await fsp.unlink(store.paperFile(id, 'layout-data/current.json'))
      }
    })
  }
  for (const failure of ['EIO', 'JSON']) {
    await check(`legacy translation ${failure} rejects the real archive download and preserves the migration source`, async () => {
      const id = paper.id
      const fsp = (await import('node:fs/promises')).default
      const backend = await store.getDbBackend()
      const originalRead = fsp.readFile
      const file = store.paperFile(id, 'trans.json')
      const migrated = store.paperFile(id, 'trans.json.migrated')
      const migrationMarker = store.paperFile(id, 'trans-db.json')
      const originalText = 'Legacy source original must survive an incomplete archive.'
      await store.writeTextCache(id, { pages: [{ page: 1, w: 600, h: 800, blocks: [{ type: 'text', text: originalText, bbox: [30, 30, 560, 60] }] }] })
      await store.clearDocCache(id)
      await store.clearAnnotations(id)
      const built = await model.getDoc(id)
      const paragraph = built.doc.paragraphs.find(p => p.text.includes(originalText))
      assert.ok(paragraph)
      await store.writeNotes(id, { highlights: [{ text: '旧格式高亮 114' }] })
      await store.saveAnnotations(id, annotation('legacy-ann', paragraph.hash, originalText, '旧格式批注 114'))
      await store.saveStudyNote(id, { id: 'legacy-study', markdown: '旧格式研读笔记 114' })
      const legacy = JSON.stringify({ version: 1, target: 'zh', entries: { [paragraph.hash]: { zh: '旧格式正文译文 114' } } })
      await backend.transClear(id)
      // Rebuild a pre-migration installation, including the absence of its durable receipt.
      await fsp.rm(migrationMarker, { force: true })
      await fsp.writeFile(file, legacy)
      const normal = await annotationApi['paper.exportMarkdown']({ id })
      for (const text of [originalText, '旧格式正文译文 114', '旧格式高亮 114', '旧格式批注 114', '旧格式研读笔记 114']) assert.ok(normal.markdown.includes(text), text)
      const snapshot = async () => JSON.stringify(await Promise.all([store.readNotes(id), store.readDoc(id), store.readAnnotations(id), store.readStudyNotes(id), store.readAnnotations(other.id), store.readTrans(other.id), store.readStudyNotes(other.id)]))
      const before = await snapshot()
      const f = await fixture('?embed=1&native=1', async (url, init) => {
        const method = url.split('/api/')[1]
        const args = init.body ? JSON.parse(init.body) : {}
        if (method === 'doc.get') return response(await annotationApi[method](args))
        if (method === 'paper.exportMarkdown') {
          try { return response(await annotationApi[method](args)) }
          catch (error) { return { ok: true, json: async () => ({ ok: false, error: error.message }) } }
        }
      })
      await f.open()
      f.api.state.tab = 'notes'; f.api.render(true)
      const click = async () => { await f.button('导出 Markdown').emit('click'); await f.settle() }
      await click()
      assert.equal(f.downloads.length, 1)
      assert.equal(await f.downloads[0].blob.text(), normal.markdown)
      await backend.transClear(id)
      await fsp.unlink(migrated)
      await fsp.unlink(migrationMarker)
      const sourceBytes = failure === 'JSON' ? '{invalid legacy JSON' : legacy
      await fsp.writeFile(file, sourceBytes)
      let reads = 0
      fsp.readFile = async (target, ...args) => {
        if (path.resolve(String(target)) === path.resolve(file)) {
          reads++
          if (failure === 'EIO') throw Object.assign(new Error('旧格式译文源读取失败'), { code: 'EIO' })
        }
        return originalRead(target, ...args)
      }
      try {
        // Ordinary readers keep their compatibility fallback; complete archives must not inherit it.
        assert.deepEqual((await store.readTrans(id)).entries, {})
        const skippedReads = reads
        const withoutTrans = await annotationApi['paper.exportMarkdown']({ id, includeTrans: false })
        assert.ok(withoutTrans.markdown.includes('旧格式研读笔记 114'))
        assert.equal(reads, skippedReads, 'includeTrans=false must not read the translation source')
        let apiError
        try { await annotationApi['paper.exportMarkdown']({ id }) } catch (error) { apiError = error }
        await click()
        const failedUi = { downloads: f.downloads.length, toast: f.toast.textContent }
        assert.equal(await originalRead(file, 'utf8'), sourceBytes, 'failed reads must never clear the source')
        await assert.rejects(fsp.access(migrated), { code: 'ENOENT' }, 'failed reads must not mark migration complete')
        await assert.rejects(fsp.access(migrationMarker), { code: 'ENOENT' }, 'failed reads must not create a migration receipt')
        assert.deepEqual((await backend.transAll(id)).entries, {}, 'no partial migration may be committed')
        assert.equal(await snapshot(), before, 'source records and other paper must remain unchanged')
        assert.equal(reads, 3, 'ordinary reader, direct API and UI must reach the actual file boundary')
        fsp.readFile = originalRead
        await fsp.writeFile(file, legacy)
        const retry = await annotationApi['paper.exportMarkdown']({ id })
        await click()
        assert.equal(retry.markdown, normal.markdown)
        assert.equal(await f.downloads.at(-1).blob.text(), normal.markdown)
        assert.equal(await fsp.readFile(migrated, 'utf8'), legacy)
        assert.equal((await store.readTrans(id)).entries[paragraph.hash].zh, '旧格式正文译文 114')
        assert.equal(await snapshot(), before)
        console.log('LEGACY_ARCHIVE ' + JSON.stringify({ failure, error: apiError?.message, code: apiError?.code, ...failedUi, retryDownloads: f.downloads.length }))
        assert.ok(failure === 'JSON' ? apiError instanceof SyntaxError : apiError?.code === 'EIO', 'complete archive must preserve the source error')
        assert.equal(failedUi.downloads, 1, 'failed complete archive must not create a success download')
        assert.equal(failedUi.toast, '导出失败：' + apiError.message)
        assert.equal(f.downloads.length, 2)
      } finally { fsp.readFile = originalRead }
    })
  }
  await check('legacy translation absence and empty entries succeed; populated DB ignores unrelated legacy I/O', async () => {
    const id = paper.id
    const fsp = (await import('node:fs/promises')).default
    const backend = await store.getDbBackend()
    const file = store.paperFile(id, 'trans.json')
    await backend.transClear(id)
    for (const source of [null, { version: 1, entries: {} }]) {
      if (source) await fsp.writeFile(file, JSON.stringify(source))
      else await fsp.unlink(file).catch(error => { if (error.code !== 'ENOENT') throw error })
      const empty = await annotationApi['paper.exportMarkdown']({ id })
      assert.ok(empty.markdown.includes('旧格式研读笔记 114'))
      assert.doesNotMatch(empty.markdown, /双语对照存档/)
      assert.deepEqual((await backend.transAll(id)).entries, {})
    }
    const paragraph = (await store.readDoc(id)).paragraphs.find(p => p.text.includes('Legacy source original'))
    await store.mergeTrans(id, { entries: { [paragraph.hash]: { zh: '数据库正文译文 114' } } })
    await fsp.writeFile(file, '{irrelevant invalid legacy source')
    const originalRead = fsp.readFile
    let reads = 0
    fsp.readFile = async (target, ...args) => {
      if (path.resolve(String(target)) === path.resolve(file)) { reads++; throw Object.assign(new Error('无关旧文件 EIO'), { code: 'EIO' }) }
      return originalRead(target, ...args)
    }
    try {
      const populated = await annotationApi['paper.exportMarkdown']({ id })
      assert.ok(populated.markdown.includes('数据库正文译文 114'))
      assert.equal(reads, 0, 'authoritative DB translations must not depend on an unused legacy file')
      assert.equal(await originalRead(file, 'utf8'), '{irrelevant invalid legacy source')
    } finally { fsp.readFile = originalRead }
  })
  await check('strict archive cannot join an in-flight lenient document read', async () => {
    const id = paper.id
    const fsp = (await import('node:fs/promises')).default
    const original = fsp.readFile
    let release, markRead, reads = 0
    const held = new Promise(resolve => { release = resolve })
    const started = new Promise(resolve => { markRead = resolve })
    fsp.readFile = async (file, ...args) => {
      if (path.resolve(String(file)) === path.resolve(store.paperFile(id, 'doc.json'))) {
        reads++
        if (reads === 1) { markRead(); await held }
        else throw Object.assign(new Error('严格归档读取失败'), { code: 'EIO' })
      }
      return original(file, ...args)
    }
    try {
      const lenient = annotationApi['doc.get']({ id })
      await started
      const exported = annotationApi['paper.exportMarkdown']({ id }).then(value => ({ value }), error => ({ error }))
      // Always release the ordinary reader: a broken shared key must fail, not hang.
      await new Promise(resolve => setTimeout(resolve, 50))
      release()
      const result = await exported
      assert.ok((await lenient).doc.paragraphs.length)
      assert.equal(result.error?.code, 'EIO', 'a lenient in-flight result cannot hide the strict read failure')
      assert.equal(reads, 2)
    } finally { release(); fsp.readFile = original }
  })
  await check('complete Markdown archive accepts legitimately absent notes, translations and document cache', async () => {
    await store.addPaper({ id: 'archive-empty', title: '合法空归档' })
    const empty = await annotationApi['paper.exportMarkdown']({ id: 'archive-empty' })
    assert.match(empty.markdown, /合法空归档/)
    assert.doesNotMatch(empty.markdown, /AI 讲解与研读笔记|原文标注与高亮|双语对照存档/)
    assert.equal(empty.filename, 'archive-empty-notes.md')
  })
  const { checkGlossaryCapSettings } = await import('./fixtures/glossary-cap.mjs')
  await checkGlossaryCapSettings(check, fixture, annotationApi, store)
  const { checkLibraryRemoveFocus } = await import('./fixtures/library-remove-focus.mjs')
  await checkLibraryRemoveFocus(check, fixture, store, annotationApi)
  const { checkFeedSubscriptionState } = await import('./fixtures/feed-subscription-state.mjs')
  await checkFeedSubscriptionState(check, fixture, store, createApi)
  const { checkSessionSave } = await import('./fixtures/session-save.mjs')
  await checkSessionSave(check, fixture, store, annotationApi)
  const { checkReaderPageNumber } = await import('./fixtures/reader-page-number.mjs')
  await checkReaderPageNumber(check, fixture, Element, store, annotationApi)
  const { checkExportDelivery } = await import('./fixtures/export-delivery.mjs')
  await checkExportDelivery(check, fixture)
} finally {
  closeDb()
  const relative = path.relative(os.tmpdir(), dataRoot)
  assert.ok(relative && !relative.startsWith('..') && !path.isAbsolute(relative))
  await rm(dataRoot, { recursive: true, force: true })
}

console.log(`\nPASS ${passed} / FAIL ${failed}`)
process.exitCode = failed ? 1 : 0
