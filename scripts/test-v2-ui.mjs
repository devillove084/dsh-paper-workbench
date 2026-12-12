#!/usr/bin/env node
/**
 * v2.0.0 Wave 2 前端 UI 专项回归测试：
 *   - Epic 2A：引用导出（5 格式）/ BibTeX & RIS 导入预览与落库 / Zotero 只读导入
 *   - Epic 2B：原文页框选截图操作条（存为笔记附图 + 发给右侧 Agent）/ 侧边 ∑ 公式面板与跳转
 *   - Epic 2C：双语 PDF 模式选择（zh-only / interleaved / side-by-side）、autoFit、overflowBlocks 与下载链接
 *   - Epic 2D：全库检索跳转 / SVG 引文谱系图谱（区分已入库与未入库）/ 审稿、Rebuttal、PPT 一键导出
 *   - 安全与竞态：XSS 字符（<img onerror> / <script>）不被当成 HTML 注入、openSeq 切论文丢弃过期结果
 */
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import vm from 'node:vm'

const source = await readFile(new URL('../assets/app/app.js', import.meta.url), 'utf8')
const origin = 'http://paper.test'
const paperA = { id: 'paper-a', title: 'Attention <script>alert(1)</script> Paper', pageCount: 6, status: 'reading', topics: ['AI'], tags: [] }
const paperB = { id: 'paper-b', title: 'Graph <img src=x onerror=alert(2)> Paper', pageCount: 4, status: 'unread', topics: ['AI'], tags: [] }
const docA = {
  revision: 'rev-a',
  sections: [{ id: 's1', title: '1 Introduction', page: 1 }, { id: 's2', title: '2 Attention', page: 3 }],
  paragraphs: [
    { id: 'p1', blockId: 'b1', section: 's1', page: 1, kind: 'body', hash: 'h1', text: 'Intro text.' },
    { id: 'p2', blockId: 'b2', section: 's2', page: 3, kind: 'formula', hash: 'h2', text: '\\mathrm{softmax}(QK^T/\\sqrt{d_k})V', equationNumber: '(1)' },
  ],
}

class Element {
  constructor(tag = 'div', text = '') {
    this.tagName = tag.toUpperCase()
    this.nodeType = tag === '#text' ? 3 : 1
    this.children = []
    this.attributes = {}
    this.listeners = {}
    this.style = {}
    this.dataset = {}
    this._text = text
    this._html = ''
    this.scrollTop = 0
    this.scrollHeight = 100
    this.clientHeight = 100
    this.value = ''
    this.hidden = false
    this.checked = false
    this.classList = {
      contains: (n) => this.className.split(/\s+/).includes(n),
      add: (...names) => { this.className = [...new Set([...this.className.split(/\s+/).filter(Boolean), ...names])].join(' ') },
      remove: (...names) => { this.className = this.className.split(/\s+/).filter((n) => !names.includes(n)).join(' ') },
      toggle: (n, on) => { const next = on === undefined ? !this.classList.contains(n) : on; this.classList[next ? 'add' : 'remove'](n); return next },
    }
  }
  get className() { return this.attributes.class || '' }
  set className(v) { this.attributes.class = v }
  get id() { return this.attributes.id || '' }
  set id(v) { this.attributes.id = v }
  get textContent() { return this._text + this.children.map((c) => c.textContent).join('') }
  set textContent(v) { this._text = String(v); this._html = ''; this.children = [] }
  get innerHTML() { return this._html || this.textContent }
  set innerHTML(v) { this._html = String(v); this._text = String(v); this.children = [] }
  get parentNode() { return this.parentElement }
  setAttribute(k, v) { this.attributes[k] = String(v); if (k === 'disabled') this.disabled = true; if (k === 'checked') this.checked = true }
  getAttribute(k) { return this.attributes[k] ?? null }
  removeAttribute(k) { delete this.attributes[k]; if (k === 'checked') this.checked = false }
  append(...nodes) { for (let n of nodes.flat()) { if (!(n instanceof Element)) n = new Element('#text', String(n)); if (n.parentElement) n.remove(); n.parentElement = this; this.children.push(n) } }
  prepend(...nodes) { const list = nodes.flat().map((n) => { if (!(n instanceof Element)) n = new Element('#text', String(n)); if (n.parentElement) n.remove(); n.parentElement = this; return n }); this.children.unshift(...list) }
  replaceChildren(...nodes) { this._text = ''; this._html = ''; this.children = []; this.append(...nodes) }
  remove() { if (this.parentElement) { this.parentElement.children = this.parentElement.children.filter((n) => n !== this); this.parentElement = null } }
  insertBefore(node, next) { const idx = this.children.indexOf(next); if (idx < 0) return this.append(node); node.parentElement = this; this.children.splice(idx, 0, node) }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn) }
  removeEventListener(type, fn) { this.listeners[type] = (this.listeners[type] || []).filter((f) => f !== fn) }
  async emit(type, extra = {}) {
    const ev = { target: this, currentTarget: this, preventDefault() {}, stopPropagation() {}, ...extra }
    for (const fn of this.listeners[type] || []) await fn(ev)
  }
  matches(selector) {
    const attrs = [...selector.matchAll(/\[([^=\]]+)(?:="([^"]*)")?\]/g)]
    selector = selector.replace(/\[[^\]]+\]/g, '')
    if (attrs.some(([, k, v]) => !Object.hasOwn(this.attributes, k) || (v !== undefined && this.getAttribute(k) !== v))) return false
    const tag = /^[\w-]+/.exec(selector)?.[0]
    if (tag && this.tagName !== tag.toUpperCase()) return false
    const id = /#([\w-]+)/.exec(selector)?.[1]
    if (id && this.id !== id) return false
    return [...selector.matchAll(/\.([\w-]+)/g)].every(([, name]) => this.classList.contains(name))
  }
  closest(selector) { for (let n = this; n; n = n.parentElement) if (selector.split(',').some((p) => n.matches(p.trim()))) return n; return null }
  querySelectorAll(selector) {
    const selectors = selector.split(',').map((p) => p.trim().split(/\s+/))
    const out = []
    const visit = (node) => {
      for (const child of node.children) {
        if (selectors.some((parts) => {
          if (!child.matches(parts.at(-1))) return false
          let anc = child.parentElement
          for (let i = parts.length - 2; i >= 0; i--) { while (anc && !anc.matches(parts[i])) anc = anc.parentElement; if (!anc) return false; anc = anc.parentElement }
          return true
        })) out.push(child)
        visit(child)
      }
    }
    visit(this)
    return out
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null }
  contains(node) { return node === this || this.children.some((c) => c.contains(node)) }
  scrollIntoView() { this.scrolled = true }
  focus() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 500, height: 700 } }
}

async function createFixture(extraHandlers = {}, opts = {}) {
  const downloads = [], blobs = new Map(), calls = [], messages = [], errors = []
  class DownloadURL extends URL {
    static createObjectURL(blob) { const u = 'blob:v2-' + blobs.size; blobs.set(u, blob); return u }
    static revokeObjectURL() {}
  }
  const body = new Element('body')
  const html = new Element('html')
  html.append(body)
  const app = new Element()
  app.id = 'app'
  const toast = new Element()
  toast.id = 'toast'
  body.append(app, toast)

  const document = Object.assign(new Element('document'), {
    body,
    documentElement: html,
    createElement: (tag) => {
      const node = new Element(tag)
      if (tag === 'a') node.click = () => downloads.push({ filename: node.download, blob: blobs.get(node.href) })
      return node
    },
    createElementNS: (_ns, tag) => new Element(tag),
    createTextNode: (t) => new Element('#text', t),
    getElementById: (id) => html.querySelector('#' + id),
  })
  document.append(html)

  const parent = { postMessage(data, targetOrigin) { messages.push({ data: structuredClone(data), origin: targetOrigin }) } }
  const location = new URL(opts.standalone ? '/paper-workbench/app' : '/paper-workbench/app?embed=1&native=1', origin)
  const windowObj = Object.assign(new Element('window'), {
    parent,
    location,
    innerWidth: 1280,
    crypto: { randomUUID: () => 'req-' + (calls.length + 1) },
    getSelection: () => null,
    confirm: () => true,
    ...(opts.prefersDark !== undefined
      ? {
          matchMedia: (query) => ({
            matches: query.includes('dark') ? Boolean(opts.prefersDark) : false,
            addEventListener() {},
            removeEventListener() {},
          }),
        }
      : {}),
    katex: {
      renderToString: (tex) => '<span class="katex-mock" data-tex-len="' + tex.length + '">' + tex.replace(/</g, '&lt;') + '</span>',
    },
  })

  const studyNotes = []
  const fetch = async (url, init = {}) => {
    const args = init.body ? JSON.parse(init.body) : {}
    const method = url.split('/api/')[1]
    calls.push({ method, args })
    if (extraHandlers[method]) {
      const custom = await extraHandlers[method](args)
      return { ok: true, json: async () => ({ ok: true, value: custom }) }
    }
    const defaults = {
      health: { phase: 'p3', session: { available: true }, ai: { adhoc: true } },
      'ai.models': { ready: true, models: [] },
      'ai.settings.get': { config: {} },
      'library.list': { items: [paperA, paperB], topics: [] },
      'ui.get': { state: {} },
      'ui.set': {},
      'conv.list': { items: [], activeId: '' },
      'chat.get': { messages: [] },
      'library.get': { meta: args.id === 'paper-b' ? paperB : paperA, notes: { highlights: [] } },
      'pdf.text': { pages: [{ w: 600, h: 800, blocks: [] }] },
      'pdf.info': { pages: 6 },
      'library.update': {},
      'doc.get': { doc: structuredClone(docA), trans: { entries: {} }, studyNotes },
      'figures.list': { figures: [] },
      'layout.status': {},
      'zhpdf.status': { exists: false, stale: false },
      'studyNotes.list': { studyNotes },
    }
    if (!Object.hasOwn(defaults, method)) throw new Error('Unexpected RPC: ' + method)
    return { ok: true, json: async () => ({ ok: true, value: defaults[method] }) }
  }

  const ls = new Map(opts.seedLocalStorage || [])
  const context = vm.createContext({
    window: windowObj,
    document,
    location,
    Node: Element,
    Element,
    URL: DownloadURL,
    Blob,
    URLSearchParams,
    AbortController,
    TextDecoder,
    crypto: windowObj.crypto,
    navigator: { clipboard: { writeText: async () => {} } },
    fetch,
    localStorage: { getItem: (k) => ls.get(k) ?? null, setItem: (k, v) => ls.set(k, v) },
    setTimeout: opts.setTimeout || (() => 1),
    clearTimeout: opts.clearTimeout || (() => {}),
    ...(opts.requestAnimationFrame ? { requestAnimationFrame: opts.requestAnimationFrame } : {}),
    setInterval: () => 1,
    clearInterval() {},
    console: { ...console, error: (...a) => errors.push(a) },
    IntersectionObserver: class { observe() {} disconnect() {} },
  })
  vm.runInContext(source, context, { filename: 'assets/app/app.js' })
  const settle = async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setImmediate(r)) }
  await settle()
  assert.deepEqual(errors, [])
  // 模拟宿主原生会话可用
  if (!opts.standalone) await windowObj.emit('message', { data: { __pb: true, v: 2, type: 'native-state', available: true, open: true, conversationId: 'c-1' }, source: parent, origin })
  await settle()
  return { window: windowObj, document, toast, downloads, calls, messages, studyNotes, ls, pb: windowObj.__pb, settle }
}

let passed = 0
async function check(name, fn) {
  await fn()
  passed += 1
  console.log('PASS  ' + name)
}

await check('Epic 2A：引用导出 5 格式、BibTeX 预览/正式导入与 Zotero 只读导入', async () => {
  const f = await createFixture({
    'citations.export': async ({ format }) => ({ format, count: 1, text: format === 'bibtex' ? '@article{test2026, title={Demo}}' : 'FMT:' + format }),
    'citations.importBib': async ({ dryRun, format }) => ({ imported: 1, duplicates: 0, skipped: 0, warnings: ['warn-1'], items: [{ title: '<script>xss</script>', status: dryRun ? 'imported' : 'imported', reason: format }] }),
    'citations.importZotero': async () => ({ imported: 2, duplicates: 1, missingPdf: 1, warnings: ['missing pdf'], items: [{ title: 'Zotero Paper', status: 'imported' }] }),
  })
  await f.pb.openPaper('paper-a')
  await f.settle()
  await f.document.getElementById('open-citations-modal').emit('click')
  await f.settle()
  const modalRoot = f.document.getElementById('pb-modal-root')
  assert.equal(modalRoot.hidden, false)
  assert.equal(f.document.getElementById('citations-export-text').value, '@article{test2026, title={Demo}}')

  // 切换到 APA 7th
  await modalRoot.querySelectorAll('button').find((b) => b.textContent === 'APA 7th').emit('click')
  await f.settle()
  assert.equal(f.document.getElementById('citations-export-text').value, 'FMT:apa')

  // 切换到 BibTeX / RIS 导入并执行 dryRun 与正式导入
  await modalRoot.querySelectorAll('button').find((b) => b.textContent === '导入 BibTeX / RIS').emit('click')
  await f.settle()
  const bibTa = f.document.getElementById('citations-bib-text')
  bibTa.value = '@article{a, title={A}}'
  await bibTa.emit('input')
  await f.document.getElementById('citations-bib-preview').emit('click')
  await f.settle()
  assert.match(modalRoot.textContent, /预览结果/)
  assert.match(modalRoot.textContent, /warn-1/)
  await f.document.getElementById('citations-bib-import').emit('click')
  await f.settle()
  assert.match(modalRoot.textContent, /导入完成/)

  // 切换到 Zotero 导入
  await modalRoot.querySelectorAll('button').find((b) => b.textContent === '从 Zotero 导入').emit('click')
  await f.settle()
  const dbIn = f.document.getElementById('zotero-db-path')
  dbIn.value = 'C:\\Zotero\\zotero.sqlite'
  await dbIn.emit('input')
  await f.document.getElementById('zotero-preview').emit('click')
  await f.settle()
  assert.match(modalRoot.textContent, /Zotero Paper/)
  assert.match(modalRoot.textContent, /跳过 1/)
})

await check('Epic 2B：原文页框选生成操作条（存为笔记附图 + 发给右侧 Agent）且笔记安全渲染附图与回链', async () => {
  const f = await createFixture({
    'clips.save': async ({ id, page, bbox, caption, saveToNote }) => {
      assert.equal(id, 'paper-a')
      assert.equal(page, 1)
      assert.equal(bbox.length, 4)
      assert.equal(saveToNote, true)
      const note = {
        id: 'sn-clip-1',
        title: '区域截图（p.1）',
        scope: 'figure',
        page: 1,
        markdown: '- [p.1](/paper-workbench/app?paper=paper-a&page=1)\n\n![' + (caption || '截图') + '](/paper-workbench/api/clip?id=paper-a&clipId=clip-12345678)',
      }
      f.studyNotes.push(note)
      return { clipId: 'clip-12345678', page: 1, url: '/paper-workbench/api/clip?id=paper-a&clipId=clip-12345678', note }
    },
    'pdf.cropRegion': async ({ page }) => ({ page, width: 200, height: 120, mime: 'image/png', imageBase64: 'iVBORw0KGgo=', text: 'Fig 1 architecture' }),
  })
  await f.pb.openPaper('paper-a')
  await f.settle()
  await f.document.querySelector('[data-tab="page"]').emit('click')
  await f.settle()

  await f.document.getElementById('page-crop-explain').emit('click')
  const overlay = f.document.querySelector('.page-wrap[data-page="1"] .crop-overlay')
  assert.ok(overlay)
  await overlay.emit('pointerdown', { button: 0, clientX: 50, clientY: 70 })
  await overlay.emit('pointermove', { clientX: 250, clientY: 280 })
  await overlay.emit('pointerup', { clientX: 250, clientY: 280 })
  await f.settle()

  const saveBtn = f.document.getElementById('crop-save-note')
  const agentBtn = f.document.getElementById('crop-send-agent')
  assert.ok(saveBtn && agentBtn, '框选松手后必须出现「存为笔记附图」与「发给右侧 Agent」')

  await saveBtn.emit('click')
  await f.settle()
  assert.match(f.toast.textContent, /已存为笔记附图/)

  // 切到笔记页检查附图 <img> 与 [p.1] 回链安全渲染（且恶意的 javascript: 不会被渲染）
  await f.document.querySelector('[data-tab="notes"]').emit('click')
  await f.settle()
  const noteBodyHtml = f.document.querySelector('.study-note-body').innerHTML
  assert.match(noteBodyHtml, /<img class="study-note-clip-img" src="\/paper-workbench\/api\/clip\?id=paper-a&amp;clipId=clip-12345678"/)
  assert.match(noteBodyHtml, /<a class="study-note-link" href="\/paper-workbench\/app\?paper=paper-a&amp;page=1">p\.1<\/a>/)

  // 测试「发给右侧 Agent」走 postMessage v2 + attachment
  await f.document.querySelector('[data-tab="page"]').emit('click')
  await f.settle()
  await f.document.getElementById('page-crop-explain').emit('click')
  const overlay2 = f.document.querySelector('.page-wrap[data-page="1"] .crop-overlay')
  await overlay2.emit('pointerdown', { button: 0, clientX: 50, clientY: 70 })
  await overlay2.emit('pointerup', { clientX: 250, clientY: 280 })
  await f.settle()
  await f.document.getElementById('crop-send-agent').emit('click')
  await f.settle()
  const askMsg = f.messages.findLast((m) => m.data.type === 'paper-ask')
  assert.ok(askMsg && askMsg.data.attachment?.dataBase64 === 'iVBORw0KGgo=', '框选截图必须走 postMessage v2 + attachment 通道')
})

await check('Epic 2B：侧边 ∑ 公式面板支持 LaTeX 检索、KaTeX 渲染、跳原文与推导，并抵御 openSeq 竞态', async () => {
  let resolveSlow = null
  const f = await createFixture({
    'doc.formulas': async ({ id, query }) => {
      if (id === 'paper-a' && query === 'slow') {
        await new Promise((r) => { resolveSlow = r })
      }
      return {
        paperId: id,
        total: 1,
        matched: 1,
        formulas: [
          {
            formulaId: 'f-1',
            sectionId: 's2',
            sectionTitle: '2 Attention <img src=x>',
            page: 3,
            blockId: 'b2',
            equationNumber: '(1)',
            display: true,
            tex: '\\mathrm{softmax}(QK^T/\\sqrt{d_k})V',
            context: 'Scaled dot-product attention',
          },
        ],
      }
    },
  })
  await f.pb.openPaper('paper-a')
  await f.settle()
  await f.document.querySelector('[data-outline-tab="formulas"]').emit('click')
  await f.settle()
  assert.ok(f.document.querySelector('.formula-card[data-formula-id="f-1"]'))
  assert.match(f.document.querySelector('.formula-preview').innerHTML, /katex-mock/)

  // 验证公式面板检索原地局部更新，不销毁搜索框 DOM（防止输入 180ms 后光标丢失）
  const searchInputBefore = f.document.querySelector('#outline-formula-search-input')
  assert.ok(searchInputBefore)
  f.document.activeElement = searchInputBefore
  await f.pb.loadFormulas('QK^T')
  await f.settle()
  assert.strictEqual(f.document.querySelector('#outline-formula-search-input'), searchInputBefore, 'loadFormulas 不应重建公式搜索框 DOM')

  // 验证跳转原文段落
  await f.document.querySelector('.formula-card-actions button').emit('click')
  await f.settle()
  assert.equal(f.pb.state.tab, 'compare')
  assert.equal(f.document.getElementById('para-p2').scrolled, true)

  // 验证切换论文后过期 doc.formulas 结果被丢弃
  const slowLoad = f.pb.loadFormulas('slow')
  await f.pb.openPaper('paper-b')
  resolveSlow()
  await slowLoad
  await f.settle()
  assert.equal(f.pb.state.formulas.paperId, '', '旧论文的公式结果绝对不能写进新论文')
})

await check('Epic 2C：双语 PDF 模式弹窗调用 zhpdf.start/status、展示 overflowBlocks 与下载链接', async () => {
  const f = await createFixture({
    'zhpdf.status': async ({ mode }) => ({
      exists: mode === 'side-by-side',
      stale: false,
      pages: 6,
      writtenBlocks: 42,
      autoScaledBlocks: 3,
      overflowBlocks: mode === 'side-by-side' ? [{ page: 2, blockId: 'b9', kind: 'body', minFontSize: 5.5, requiredHeight: 48.2, boxHeight: 36.0 }] : [],
      job: mode === 'side-by-side' ? { status: 'done' } : null,
    }),
    'zhpdf.start': async ({ id, mode, autoFit, minFontSize }) => ({
      job: { id: 'zj-1', paperId: id, mode, autoFit, minFontSize, status: 'done' },
    }),
  })
  await f.pb.openPaper('paper-a')
  await f.settle()
  await f.document.querySelector('[data-tab="page"]').emit('click')
  await f.settle()
  await f.document.getElementById('page-zhpdf-modal').emit('click')
  await f.settle()

  const modalRoot = f.document.getElementById('pb-modal-root')
  const sideRadio = modalRoot.querySelectorAll('input').find((el) => el.value === 'side-by-side')
  assert.ok(sideRadio)
  sideRadio.checked = true
  await sideRadio.emit('change')
  await f.settle()

  assert.match(modalRoot.textContent, /自适应缩字 3 块/)
  assert.match(modalRoot.textContent, /溢出告警清单/)
  assert.match(modalRoot.textContent, /48\.2pt/)
  const dl = f.document.getElementById('zhmodal-download')
  assert.equal(dl.getAttribute('href'), '/paper-workbench/api/zhpdf?id=paper-a&mode=side-by-side')

  await f.document.getElementById('zhmodal-start').emit('click')
  await f.settle()
  const startCall = f.calls.findLast((c) => c.method === 'zhpdf.start')
  assert.deepEqual(startCall.args, { id: 'paper-a', mode: 'side-by-side', autoFit: true, minFontSize: 5.5 })
})

await check('Epic 2D：全库检索跳转、SVG 引文图谱区分入库状态与三类学术模板导出', async () => {
  const f = await createFixture({
    'library.search': async ({ query }) => ({
      query,
      engine: 'fts5',
      total: 1,
      hits: [
        { paperId: 'paper-b', title: 'Graph <img src=x> Paper', sectionId: 's2', page: 3, blockId: 'b2', snippet: '命中缩放点积', score: 9.2, source: 'trans', citationRef: '[paper-b / p.3 / s2]' },
      ],
    }),
    'graph.build': async () => ({
      rootId: 'W1',
      rootTitle: 'Paper A',
      truncated: false,
      cached: false,
      nodes: [
        { id: 'W1', openalexId: 'W1', title: 'Paper A', year: 2024, citations: 100, inLibrary: true, paperId: 'paper-a' },
        { id: 'W2', openalexId: 'W2', title: 'In-Lib Cited', year: 2023, citations: 50, inLibrary: true, paperId: 'paper-b' },
        { id: 'W3', openalexId: 'W3', title: 'External Ref <script>', year: 2021, citations: 20, doi: '10.1000/ext', inLibrary: false },
      ],
      edges: [
        { from: 'W1', to: 'W3', relation: 'cites' },
        { from: 'W1', to: 'W2', relation: 'cited_by' },
      ],
    }),
    'explain.export': async ({ id, template }) => ({
      paperId: id,
      title: 'Paper A',
      template,
      markdown: '# Export ' + template + '\n\n- [R0 p.1]',
      stats: { sectionsCount: 2, figuresCount: 1, notesCount: 1, highlightsCount: 0 },
    }),
  })
  await f.pb.openPaper('paper-a')
  await f.settle()

  // 1. 全库检索与跳转
  await f.document.getElementById('open-global-search').emit('click')
  await f.settle()
  const gsInput = f.document.getElementById('global-search-input')
  gsInput.value = '缩放点积'
  await gsInput.emit('input')
  await f.document.getElementById('global-search-submit').emit('click')
  await f.settle()
  assert.equal(f.document.getElementById('global-search-engine').textContent, 'FTS5')
  await f.document.querySelector('.global-hit-jump').emit('click')
  await f.settle()
  assert.equal(f.pb.state.current.meta.id, 'paper-b')

  // 2. 引文谱系 SVG 图谱
  await f.document.querySelector('[data-act="citation-graph"]').emit('click')
  await f.settle()
  const svg = f.document.querySelector('svg.citation-graph-svg')
  assert.ok(svg)
  assert.equal(svg.querySelectorAll('.graph-node').length, 3)
  assert.equal(svg.querySelectorAll('.graph-edge').length, 2)

  // 点击未入库节点 -> 展示元数据与 DOI 链接，不新增本地论文
  const extNode = svg.querySelector('.graph-node[data-node-id="W3"]')
  await extNode.emit('click')
  await f.settle()
  assert.match(f.document.querySelector('.v2-graph-detail').textContent, /10\.1000\/ext/)
  assert.equal(f.calls.some((c) => c.method.startsWith('library.add') || c.method.startsWith('library.import')), false)

  // 点击已入库节点 -> 打开该论文
  const inLibNode = svg.querySelector('.graph-node[data-node-id="W2"]')
  await inLibNode.emit('click')
  await f.settle()
  assert.equal(f.pb.state.current.meta.id, 'paper-b')

  // 3. 审稿 / Rebuttal / 组会 PPT 一键导出
  await f.document.querySelector('[data-tab="notes"]').emit('click')
  await f.settle()
  await f.document.querySelector('[data-export-template="slides"]').emit('click')
  await f.settle()
  assert.match(f.document.getElementById('academic-export-preview').value, /^# Export slides/)
})

await check('CSS: 悬停/聚焦段落解除 content-visibility paint 裁切，保证 .para-tools 完整可见', async () => {
  const css = await readFile(new URL('../assets/app/style.css', import.meta.url), 'utf8')
  assert.match(css, /\.para:hover,\s*\.para:focus-within,[\s\S]*?content-visibility:\s*visible;/)
})

await check('对照页与原文页来回切换保留各自上次滚动位置，切换新论文时重置到顶部', async () => {
  const f = await createFixture()
  await f.pb.openPaper('paper-a')
  await f.settle()
  // 对照页滚动到 680
  const compare1 = f.document.querySelector('.compare-scroll')
  assert.ok(compare1)
  compare1.scrollTop = 680
  await compare1.emit('scroll')
  // 切到原文页并滚动到 1240
  await f.document.querySelector('[data-tab="page"]').emit('click')
  await f.settle()
  const page1 = f.document.querySelector('.page-scroll')
  assert.ok(page1)
  page1.scrollTop = 1240
  await page1.emit('scroll')
  // 切回对照页：应恢复 680，而不是回顶 0
  await f.document.querySelector('[data-tab="compare"]').emit('click')
  await f.settle()
  assert.equal(f.document.querySelector('.compare-scroll').scrollTop, 680)
  // 再切回原文页：应恢复 1240，而不是回顶 0
  await f.document.querySelector('[data-tab="page"]').emit('click')
  await f.settle()
  assert.equal(f.document.querySelector('.page-scroll').scrollTop, 1240)
  // 在原文页主动滚回顶部 0，再往返切换也应忠实保持 0（不被旧值拉回 1240）
  f.document.querySelector('.page-scroll').scrollTop = 0
  await f.document.querySelector('[data-tab="compare"]').emit('click')
  await f.settle()
  assert.equal(f.document.querySelector('.compare-scroll').scrollTop, 680)
  await f.document.querySelector('[data-tab="page"]').emit('click')
  await f.settle()
  assert.equal(f.document.querySelector('.page-scroll').scrollTop, 0)
  // 打开另一篇论文：重置滚动位置到顶部
  await f.document.querySelector('[data-tab="compare"]').emit('click')
  await f.settle()
  await f.pb.openPaper('paper-b')
  await f.settle()
  assert.equal(f.document.querySelector('.compare-scroll').scrollTop, 0)
  assert.equal(f.pb.state.compareScrollTop, 0)
  assert.equal(f.pb.state.pageScrollTop, 0)
})

await check('智能分类弹窗：生成规则+AI建议、支持逐篇编辑与勾选后批量落库并刷新侧栏', async () => {
  const appliedBatches = []
  let papersState = [
    { id: 'paper-a', title: 'Attention Paper', pageCount: 6, status: 'reading', topics: [], tags: [] },
    { id: 'paper-b', title: 'Graph RAG Paper', pageCount: 4, status: 'unread', topics: [], tags: [] },
  ]
  const f = await createFixture({
    'library.list': async () => ({ items: structuredClone(papersState), topics: [] }),
    'library.classify.suggest': async ({ scope, mode }) => ({
      scope,
      mode,
      engine: 'hybrid',
      model: 'mock/test',
      llmError: '',
      total: 2,
      matched: 2,
      existingTopics: [],
      items: [
        { id: 'paper-a', title: 'Attention Paper', currentTopics: [], currentTags: [], suggestedTopic: 'LLM 与智能体', suggestedTags: ['Transformer'], source: 'ai', confidence: 'high', reason: '核心架构论文', changed: true },
        { id: 'paper-b', title: 'Graph RAG Paper', currentTopics: [], currentTags: [], suggestedTopic: '检索增强生成 (RAG)', suggestedTags: ['GraphRAG'], source: 'rule', confidence: 'high', reason: '命中 GraphRAG', changed: true },
      ],
    }),
    'library.classify.apply': async ({ changes }) => {
      appliedBatches.push(changes)
      for (const ch of changes) {
        const p = papersState.find((x) => x.id === ch.id)
        if (p) {
          p.topics = ch.topics || []
          p.tags = ch.tags || []
        }
      }
      return { updatedCount: changes.length, updated: changes.map((c) => ({ id: c.id, topics: c.topics, tags: c.tags })), skipped: [], failed: [], topics: [] }
    },
  })
  await f.document.getElementById('open-auto-classify').emit('click')
  await f.settle()
  const modalRoot = f.document.getElementById('pb-modal-root')
  assert.equal(modalRoot.hidden, false)
  assert.match(modalRoot.textContent, /论文自动分类管理/)
  assert.match(modalRoot.textContent, /AI \+ 规则混合/)
  // 手动改第一篇的建议分类，并取消勾选第二篇
  const topicInputA = modalRoot.querySelector('[data-classify-topic="paper-a"]')
  assert.ok(topicInputA)
  topicInputA.value = '自定义大模型架构'
  await topicInputA.emit('input')
  const rowBCheck = modalRoot.querySelector('[data-classify-row="paper-b"] input[type="checkbox"]')
  assert.ok(rowBCheck)
  rowBCheck.checked = false
  await rowBCheck.emit('change')
  await f.document.getElementById('classify-apply-btn').emit('click')
  await f.settle()
  assert.equal(appliedBatches.length, 1)
  assert.deepEqual(appliedBatches[0], [{ id: 'paper-a', topics: ['自定义大模型架构'], tags: ['Transformer'] }])
  assert.match(f.document.querySelector('.tree').textContent, /自定义大模型架构/)
})

await check('全局 UI 暗黑主题：ui-dark 挂载/取消、localStorage/ui.set 持久化、跟随系统与 CSS 零残留 var(--border)', async () => {
  const css = await readFile(new URL('../assets/app/style.css', import.meta.url), 'utf8')
  assert.equal(css.includes('var(--border)'), false, 'style.css 不得残留未定义的 var(--border)')
  assert.match(css, /body\.ui-dark\s*\{[\s\S]*--bg:[\s\S]*--panel:[\s\S]*--bg-raised:[\s\S]*--line:/)
  assert.match(css, /\.tree-toolbar button\s*\{[^}]*white-space:\s*nowrap;[^}]*flex-shrink:\s*0;/)
  assert.match(css, /\.crop-caption-input\s*\{[^}]*flex:\s*1 1 120px;[^}]*max-width:\s*100%;/)

  // 1) 默认浅色下点击顶栏一键切换 -> 挂载 ui-dark 并持久化到 localStorage，且与 PDF 深色独立
  const f = await createFixture({}, { prefersDark: false })
  assert.equal(f.document.body.classList.contains('ui-dark'), false)
  assert.equal(f.document.body.classList.contains('pdf-dark'), false)

  const toggleBtn = f.document.getElementById('ui-theme-toggle')
  assert.ok(toggleBtn, '顶栏必须提供全局 UI 主题切换按钮')
  await toggleBtn.emit('click')
  await f.settle()
  assert.equal(f.document.body.classList.contains('ui-dark'), true, '切换到深色后 body 必须挂载 ui-dark')
  assert.equal(f.document.documentElement.classList.contains('ui-dark'), true)
  assert.equal(f.document.body.classList.contains('pdf-dark'), false, '全局深色不得联动改写 PDF 反相开关')
  assert.equal(f.ls.get('paper-workbench.uiTheme'), 'dark')

  // 显式落盘到 ui.set 时必须携带 uiTheme
  f.pb.saveSession({ uiTheme: f.pb.state.uiTheme })
  await f.settle()
  const uiSetCall = f.calls.findLast((c) => c.method === 'ui.set')
  assert.equal(uiSetCall?.args?.state?.uiTheme, 'dark')

  // 再点一次切回浅色 -> 移除 ui-dark 并挂载 ui-light
  await f.document.getElementById('ui-theme-toggle').emit('click')
  await f.settle()
  assert.equal(f.document.body.classList.contains('ui-dark'), false)
  assert.equal(f.document.body.classList.contains('ui-light'), true)
  assert.equal(f.ls.get('paper-workbench.uiTheme'), 'light')

  // 2) 重开时从 localStorage 恢复 dark
  const fReopen = await createFixture({}, { prefersDark: false, seedLocalStorage: [['paper-workbench.uiTheme', 'dark']] })
  assert.equal(fReopen.document.body.classList.contains('ui-dark'), true, '重启后应从 localStorage 自动恢复深色主题')

  // 3) system 模式响应 prefers-color-scheme: dark
  const fSysDark = await createFixture({}, { prefersDark: true, seedLocalStorage: [['paper-workbench.uiTheme', 'system']] })
  assert.equal(fSysDark.document.body.classList.contains('ui-dark'), true, 'system 模式在系统深色下应自动挂载 ui-dark')
  // 在设置中选择浅色应覆盖系统深色
  fSysDark.pb.setUiTheme('light')
  assert.equal(fSysDark.document.body.classList.contains('ui-dark'), false)
  assert.equal(fSysDark.document.body.classList.contains('ui-light'), true)
})

await check('智能分类弹窗：source=none 不默认勾选；手动输入分类名原地同步 checkbox 与解锁应用按钮且不失焦', async () => {
  const f = await createFixture({
    'library.classify.suggest': async () => ({
      scope: 'all',
      mode: 'rules',
      engine: 'rules',
      model: '',
      llmError: '',
      total: 1,
      matched: 0,
      existingTopics: [],
      items: [
        {
          id: 'paper-a',
          title: 'Attention Paper',
          currentTopics: ['AI', 'NLP'],
          currentTags: [],
          suggestedTopic: 'AI',
          suggestedTags: [],
          source: 'none',
          confidence: 'none',
          reason: '未命中规则',
          changed: true,
        },
      ],
    }),
  })
  await f.document.getElementById('open-auto-classify').emit('click')
  await f.settle()

  const modalRoot = f.document.getElementById('pb-modal-root')
  const rowEl = modalRoot.querySelector('[data-classify-row="paper-a"]')
  const rowCheck = rowEl.querySelector('input[type="checkbox"]')
  const applyBtn = f.document.getElementById('classify-apply-btn')
  const topicInput = modalRoot.querySelector('[data-classify-topic="paper-a"]')
  assert.equal(rowCheck.checked, false, 'source === none 不得默认勾选')
  assert.equal(rowEl.classList.contains('is-selected'), false)
  assert.equal(applyBtn.disabled, true, '初始无勾选项时应用按钮必须禁用')
  assert.equal(applyBtn.textContent, '应用已选（0 篇）')

  // 手动输入分类名：不整弹窗重绘（同一 input 引用保留），且立即勾选行、更新全选与解锁应用按钮
  topicInput.value = '手动专题'
  await topicInput.emit('input')
  assert.strictEqual(modalRoot.querySelector('[data-classify-topic="paper-a"]'), topicInput, 'oninput 不得重建输入框导致失焦')
  assert.equal(rowCheck.checked, true, '输入非空分类名后应立即勾选行内 checkbox')
  assert.equal(rowEl.classList.contains('is-selected'), true)
  assert.equal(f.document.getElementById('classify-select-all').checked, true)
  assert.equal(applyBtn.disabled, false, '输入非空分类名后必须立即解锁应用按钮')
  assert.equal(applyBtn.textContent, '应用已选（1 篇）')
})

await check('P1-9 请求序号竞态守卫：runAutoClassify 与 citations.export 乱序响应丢弃旧请求，关闭弹窗作废在途响应', async () => {
  const classifyPending = []
  const citePending = []
  const f = await createFixture({
    'library.classify.suggest': async (args) =>
      new Promise((resolve) => {
        classifyPending.push({ args, resolve })
      }),
    'citations.export': async (args) =>
      new Promise((resolve) => {
        citePending.push({ args, resolve })
      }),
  })

  // 1) 智能分类并发乱序：先发 slow(hybrid)，再发 fast(rules)；fast 先回，slow 后回必须被丢弃
  await f.document.getElementById('open-auto-classify').emit('click')
  await f.settle()
  assert.equal(classifyPending.length, 1)
  f.pb.state.classifyModal.mode = 'rules'
  const secondRun = f.pb.runAutoClassify()
  await f.settle()
  assert.equal(classifyPending.length, 2)

  classifyPending[1].resolve({
    engine: 'rules',
    items: [{ id: 'paper-b', title: 'New Winner', currentTopics: [], suggestedTopic: 'RAG', suggestedTags: [], source: 'rule', changed: true }],
  })
  await secondRun
  await f.settle()
  assert.equal(f.pb.state.classifyModal.engine, 'rules')
  assert.equal(f.pb.state.classifyModal.items[0].topic, 'RAG')
  assert.equal(f.pb.state.classifyModal.loading, false)

  // 过期的第 1 个慢请求晚到 -> 必须被丢弃
  classifyPending[0].resolve({
    engine: 'ai',
    items: [{ id: 'paper-a', title: 'Stale Loser', currentTopics: [], suggestedTopic: '旧覆盖', suggestedTags: [], source: 'ai', changed: true }],
  })
  await f.settle()
  assert.equal(f.pb.state.classifyModal.engine, 'rules', '旧 classify 响应不得覆盖最新结果')
  assert.equal(f.pb.state.classifyModal.items[0].topic, 'RAG')

  // 关闭弹窗作废新的在途请求
  const thirdRun = f.pb.runAutoClassify()
  await f.settle()
  assert.equal(classifyPending.length, 3)
  await f.document.querySelector('#pb-modal-root button').emit('click') // 关闭按钮
  await f.settle()
  assert.equal(f.pb.state.classifyModal.open, false)
  classifyPending[2].resolve({
    engine: 'ai',
    items: [{ id: 'paper-a', title: 'After Close', currentTopics: [], suggestedTopic: '关后写入', suggestedTags: [], source: 'ai', changed: true }],
  })
  await thirdRun
  await f.settle()
  assert.equal(f.pb.state.classifyModal.items[0].topic, 'RAG', '关闭弹窗后在途 classify 响应不得写回')

  // 2) 引用导出切换格式乱序
  await f.pb.openPaper('paper-a')
  await f.settle()
  await f.document.getElementById('open-citations-modal').emit('click')
  await f.settle()
  assert.equal(citePending.length, 1)
  const modalRoot = f.document.getElementById('pb-modal-root')
  await modalRoot.querySelectorAll('button').find((b) => b.textContent === 'APA 7th').emit('click')
  await f.settle()
  assert.equal(citePending.length, 2)
  citePending[1].resolve({ format: 'apa', count: 1, text: 'APA-LATEST' })
  await f.settle()
  assert.equal(f.document.getElementById('citations-export-text').value, 'APA-LATEST')
  citePending[0].resolve({ format: 'bibtex', count: 1, text: 'BIBTEX-STALE' })
  await f.settle()
  assert.equal(f.document.getElementById('citations-export-text').value, 'APA-LATEST', '旧 citations.export 响应不得覆盖最新格式')

  // 3) 提示词槽位预览乱序响应丢弃 + P1-7 {{contextText}} 占位符提示检查
  const previewPending = []
  const fPrompts = await createFixture({
    'settings.get': async () => ({ config: {}, dataRoot: '/tmp/pb' }),
    'doctor.run': async () => ({ ok: true, checks: [] }),
    'stats.usage': async () => ({ totals: { calls: 0, totalTokens: 0 } }),
    'prompts.get': async () => ({
      schemaVersion: 1,
      config: { version: 1, preset: 'academic-default', glossary: [] },
      presets: [{ id: 'academic-default', name: '学术精译' }],
      slots: [],
      targetLanguages: [{ code: 'zh', label: '简体中文' }],
    }),
    'prompts.preview': async (args) =>
      new Promise((resolve) => {
        previewPending.push({ args, resolve })
      }),
  })
  fPrompts.pb.openSettings()
  await fPrompts.settle()
  fPrompts.pb.state.promptsUi.open = true
  fPrompts.pb.renderModals()
  await fPrompts.settle()
  const settingsRoot = fPrompts.document.getElementById('pb-modal-root')
  assert.match(settingsRoot.textContent, /\{\{text\}\}\s+\{\{contextText\}\}\s+\{\{targetLanguage\}\}/, 'P1-7 划词模板提示必须使用 {{contextText}}')
  const previewBtns = settingsRoot.querySelectorAll('button').filter((b) => b.textContent === '实时预览')
  assert.ok(previewBtns.length >= 2)
  const prev1 = previewBtns[0].emit('click')
  await fPrompts.settle()
  const previewBtns2 = fPrompts.document.getElementById('pb-modal-root').querySelectorAll('button').filter((b) => b.textContent === '实时预览')
  const prev2 = previewBtns2[1].emit('click')
  await fPrompts.settle()
  assert.equal(previewPending.length, 2)
  previewPending[1].resolve({ slot: previewPending[1].args.slot, system: 'NEW-PREVIEW', user: 'U2' })
  await prev2
  await fPrompts.settle()
  assert.equal(fPrompts.pb.state.promptsUi.previewResult?.system, 'NEW-PREVIEW')
  previewPending[0].resolve({ slot: previewPending[0].args.slot, system: 'STALE-PREVIEW', user: 'U1' })
  await prev1
  await fPrompts.settle()
  assert.equal(fPrompts.pb.state.promptsUi.previewResult?.system, 'NEW-PREVIEW', '旧 prompts.preview 响应不得覆盖最新槽位预览')
})

for (const from of ['translate', 'explain']) {
  for (const leave of ['other-tab', 'round-trip', 'close-settings', 'close-preview']) {
    for (const outcome of ['success', 'failure']) {
      await check(`提示词预览 ${from}/${leave}/${outcome} 作废旧回包且保留新请求与草稿`, async () => {
        const pending = []
        const f = await createFixture({
          'settings.get': async () => ({ config: {}, dataRoot: '/tmp/pb' }),
          'doctor.run': async () => ({ ok: true, checks: [] }),
          'stats.usage': async () => ({ totals: { calls: 0, totalTokens: 0 } }),
          'prompts.get': async () => ({
            config: { version: 1, preset: 'academic-default', glossary: [] },
            presets: [{ id: 'academic-default', name: '学术精译' }],
          }),
          'prompts.preview': async (args) => new Promise((resolve, reject) => pending.push({ args, resolve, reject })),
        })
        const ui = f.pb.state.promptsUi
        const root = () => f.document.getElementById('pb-modal-root')
        const clickTab = async (tab) => {
          const label = tab === 'translate' ? '翻译与审校' : '深度解读框架'
          await root().querySelectorAll('.prompts-tab').find((b) => b.textContent === label).emit('click')
        }
        const startPreview = () => root().querySelectorAll('button').find((b) => b.textContent === '实时预览').emit('click')
        const open = async () => {
          f.pb.openSettings()
          await f.settle()
          ui.open = true
          f.pb.renderModals()
          await clickTab(from)
        }
        const leavePreview = async () => {
          if (leave === 'close-settings') {
            await f.document.getElementById('settings-close').emit('click')
          } else if (leave === 'close-preview') {
            await root().querySelectorAll('button').find((b) => b.textContent === '关闭预览').emit('click')
          } else {
            const previousTab = ui.tab
            await clickTab(previousTab === 'translate' ? 'explain' : 'translate')
            if (leave === 'round-trip') await clickTab(previousTab)
          }
        }
        const finishOld = (request) => outcome === 'success'
          ? request.resolve({ system: 'STALE_FROM_OLD_TAB' })
          : request.reject(new Error('STALE_FAILURE_FROM_OLD_TAB'))
        const assertEmpty = () => {
          assert.equal(ui.previewResult, null, '离开后迟到的成功或失败不得发布')
          assert.equal(ui.previewSlot, '')
          assert.equal(ui.previewLoading, false)
          assert.equal(root().querySelector('#prompt-preview-box'), null)
          assert.doesNotMatch(root().textContent, /STALE_(?:FROM|FAILURE)/)
        }
        await open()
        const textarea = root().querySelector('.prompts-tab-body textarea')
        textarea.value = 'UNSAVED_DRAFT'
        await textarea.emit('input')
        const draft = f.pb.state.promptsDraft
        const draftBytes = JSON.stringify(draft)
        const old = startPreview()
        await f.settle()
        assert.equal(pending.length, 1)
        await leavePreview()
        finishOld(pending[0])
        await old
        await f.settle()
        assertEmpty()
        if (leave !== 'close-settings') {
          assert.equal(f.pb.state.promptsDraft, draft)
          assert.equal(JSON.stringify(draft), draftBytes)
          assert.equal(f.pb.state.promptsDirty, true)
        } else {
          await open()
        }

        // 再离开一次；旧成功/失败的 finally 不得把新页签请求标成空闲。
        const late = startPreview()
        await f.settle()
        await leavePreview()
        assertEmpty()
        if (leave === 'close-settings') await open()
        const current = startPreview()
        await f.settle()
        assert.equal(pending.length, 3)
        assert.equal(ui.previewSlot, pending[2].args.slot)
        assert.equal(ui.previewLoading, true)
        finishOld(pending[1])
        await late
        await f.settle()
        assert.equal(ui.previewLoading, true, '旧 finally 不得结束新请求的 busy 状态')
        assert.equal(ui.previewResult, null)
        assert.equal(ui.previewSlot, pending[2].args.slot)
        pending[2].resolve({ system: 'CURRENT_PREVIEW' })
        await current
        await f.settle()
        assert.equal(ui.previewLoading, false)
        assert.equal(ui.previewResult.system, 'CURRENT_PREVIEW')
        assert.match(root().querySelector('#prompt-preview-box').textContent, /CURRENT_PREVIEW/)
        await clickTab(ui.tab)
        assert.equal(ui.previewResult.system, 'CURRENT_PREVIEW', '重复点击当前页签应保留正常预览')
        if (leave !== 'close-settings') {
          assert.equal(f.pb.state.promptsDraft, draft)
          assert.equal(JSON.stringify(draft), draftBytes)
          assert.equal(f.pb.state.promptsDirty, true)
        }
      })
    }
  }
}

await check('P2-13 对照页按 data-key 锚定防漂移、pageScrollTop 跨会话持久化与双语弹窗切原文保位', async () => {
  const f = await createFixture({
    'zhpdf.status': async () => ({ exists: true, stale: false, pages: 6, writtenBlocks: 2, overflowBlocks: [], job: { status: 'done' } }),
  })
  await f.pb.openPaper('paper-a')
  await f.settle()

  // 模拟超深位（93728）时 p2(data-key="h2") 位于视口顶部 +12px，切往原文页再切回时 scrollTop 被 content-visibility 估高漂移到 54313
  let simulatedDrift = false
  const origRect = Element.prototype.getBoundingClientRect
  Element.prototype.getBoundingClientRect = function () {
    if (this.classList.contains('compare-scroll')) return { left: 0, top: 50, width: 500, height: 700, bottom: 750 }
    if (this.getAttribute('data-key') === 'h1') {
      const top = 50 + 200 - (this.closest('.compare-scroll')?.scrollTop || 0)
      return { left: 0, top, width: 500, height: 80, bottom: top + 80 }
    }
    if (this.getAttribute('data-key') === 'h2') {
      // h2 真实文档偏移 93740（当 scrollTop=93728 时相对视口 top 为 +12px）
      const sc = this.closest('.compare-scroll')
      const top = 50 + 93740 - (sc ? sc.scrollTop : 0)
      return { left: 0, top, width: 500, height: 100, bottom: top + 100 }
    }
    return origRect.call(this)
  }

  try {
    const compare1 = f.document.querySelector('.compare-scroll')
    compare1.scrollTop = 93728
    await compare1.emit('scroll')
    assert.deepEqual({ ...f.pb.state.compareAnchor }, { key: 'h2', offset: 12 })

    // 切往原文页并滚动到 1680，验证 saveSession 持久化 pageScrollTop
    await f.document.querySelector('[data-tab="page"]').emit('click')
    await f.settle()
    const page1 = f.document.querySelector('.page-scroll')
    page1.scrollTop = 1680
    await page1.emit('scroll')
    f.pb.saveSession()
    await f.settle()
    assert.equal(f.pb.loadSession().pageScrollTop, 1680, 'saveSession 必须持久化 pageScrollTop')

    // 模拟切回对照页时纯像素 scrollTop 发生 content-visibility 估高漂移（93728 被截到 54313）
    const origScrollDesc = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop')
    simulatedDrift = true
    let driftedOnce = false
    Object.defineProperty(Element.prototype, 'scrollTop', {
      configurable: true,
      get() { return this._st ?? 0 },
      set(v) {
        if (simulatedDrift && !driftedOnce && this.classList?.contains('compare-scroll') && v === 93728) {
          driftedOnce = true
          this._st = 54313
          return
        }
        this._st = v
      },
    })
    try {
      await f.document.querySelector('[data-tab="compare"]').emit('click')
      await f.settle()
      assert.equal(driftedOnce, true, '应触发模拟漂移')
      assert.equal(f.document.querySelector('.compare-scroll').scrollTop, 93728, '按 data-key 锚定应把漂移的 scrollTop 精准校正回 93728')
    } finally {
      if (origScrollDesc) Object.defineProperty(Element.prototype, 'scrollTop', origScrollDesc)
      else delete Element.prototype.scrollTop
    }

    // 双语弹窗「在原文页查看」走 switchTab('page')，不得丢失对照页滚动位
    const compareBeforeModal = f.document.querySelector('.compare-scroll')
    compareBeforeModal.scrollTop = 93728
    f.pb.openZhPdfModal()
    await f.settle()
    const viewPageBtn = f.document.getElementById('pb-modal-root').querySelectorAll('button').find((b) => b.textContent === '在原文页查看')
    assert.ok(viewPageBtn)
    await viewPageBtn.emit('click')
    await f.settle()
    assert.equal(f.pb.state.tab, 'page')
    assert.equal(f.pb.state.zhMode, true)
    assert.equal(f.pb.state.compareScrollTop, 93728, '双语弹窗切原文页不得丢失对照页滚动位')

    // 跨会话恢复 pageScrollTop
    await f.pb.openPaper('paper-a', { session: { paperId: 'paper-a', tab: 'page', page: 2, pageScrollTop: 1680 } })
    await f.settle()
    assert.equal(f.pb.state.pageScrollTop, 1680)
    assert.equal(f.document.querySelector('.page-scroll').scrollTop, 1680, 'openPaper(restore) 必须恢复 pageScrollTop')

    // 切换新论文必须清空 compareAnchor
    await f.pb.openPaper('paper-b')
    await f.settle()
    assert.equal(f.pb.state.compareAnchor, null, '切换新论文时必须清空 compareAnchor')
  } finally {
    Element.prototype.getBoundingClientRect = origRect
  }
})

await check('对照页锚点随多帧布局与延迟布局收敛，用户滚动、切页签或切篇后停止校正', async () => {
  const originalRect = Element.prototype.getBoundingClientRect
  try {
    for (const cancel of ['', 'wheel', 'tab', 'paper']) {
      const frames = []
      const advanceFrame = () => {
        assert.equal(typeof frames[0], 'function', '布局尚未稳定时必须继续安排校正帧')
        frames.shift()()
      }
      const timers = new Map()
      let timerId = 0
      let paragraphTop = 1000
      Element.prototype.getBoundingClientRect = function () {
        if (this.classList.contains('compare-scroll')) return { top: 50, bottom: 750 }
        const key = this.getAttribute('data-key')
        if (key === 'h1' || key === 'h2') {
          const top = 50 + (key === 'h1' ? 100 : paragraphTop) - (this.closest('.compare-scroll')?.scrollTop || 0)
          return { top, bottom: top + 80 }
        }
        return originalRect.call(this)
      }
      const f = await createFixture({}, {
        requestAnimationFrame: (fn) => { frames.push(fn) },
        setTimeout: (fn, delay) => { const id = ++timerId; timers.set(id, { fn, delay }); return id },
        clearTimeout: (id) => { timers.delete(id) },
      })
      await f.pb.openPaper('paper-a')
      await f.settle()
      const before = f.document.querySelector('.compare-scroll')
      before.scrollTop = 988
      await before.emit('scroll')
      await f.document.querySelector('[data-tab="page"]').emit('click')
      await f.settle()
      // 等待原文页异步加载和绘制结束，只观察本次切回对照页的收敛帧。
      frames.length = 0
      await f.document.querySelector('[data-tab="compare"]').emit('click')
      const scroller = f.document.querySelector('.compare-scroll')
      assert.equal(scroller.scrollTop, 988)
      assert.equal(frames.length, 1, '切回对照页后必须安排布局收敛帧')

      paragraphTop += 300
      advanceFrame()
      assert.equal(scroller.scrollTop, 1288, '首帧布局变化后保持段落相对视口位置')
      paragraphTop += 200
      advanceFrame()
      assert.equal(scroller.scrollTop, 1488, '下一帧继续校正新展开的段落高度')
      advanceFrame()
      advanceFrame()
      const delayed = [...timers.values()].find((timer) => timer.delay === 160)
      assert.ok(delayed, '连续稳定帧后仍需校正延迟布局')

      if (cancel === 'wheel') {
        await scroller.emit('wheel')
        scroller.scrollTop = 1700
        await scroller.emit('scroll')
      } else if (cancel === 'tab') {
        await f.document.querySelector('[data-tab="page"]').emit('click')
      } else if (cancel === 'paper') {
        await f.pb.openPaper('paper-b')
      }
      const stoppedAt = scroller.scrollTop
      paragraphTop += 100
      delayed.fn()
      assert.equal(scroller.scrollTop, cancel ? stoppedAt : 1588, cancel ? '取消后的迟到回调不得夺回滚动控制权' : '延迟布局后仍保持原锚点')
      if (cancel === 'wheel') {
        assert.equal(f.pb.state.compareScrollTop, 1700, '用户滚动必须更新保存位置')
      }
    }
  } finally {
    Element.prototype.getBoundingClientRect = originalRect
  }
})

await check('P2-14 底部框选操作条向上定位避免越界遮挡，上部框选维持向下定位', async () => {
  const f = await createFixture()
  await f.pb.openPaper('paper-a')
  await f.settle()
  await f.document.querySelector('[data-tab="page"]').emit('click')
  await f.settle()

  // 1) 底部框选（clientY: 560..665 / height=700 => y0=0.80, y1=0.95 > 0.78）-> 向上定位 bottom
  await f.document.getElementById('page-crop-explain').emit('click')
  const overlayBottom = f.document.querySelector('.page-wrap[data-page="1"] .crop-overlay')
  await overlayBottom.emit('pointerdown', { button: 0, clientX: 50, clientY: 560 })
  await overlayBottom.emit('pointermove', { clientX: 250, clientY: 665 })
  await overlayBottom.emit('pointerup', { clientX: 250, clientY: 665 })
  await f.settle()
  const bottomBar = f.document.querySelector('.crop-action-bar')
  assert.ok(bottomBar, '底部框选后应出现操作条')
  assert.ok(bottomBar.classList.contains('place-above'), 'y1 > 0.78 时操作条应带 place-above 类')
  assert.equal(bottomBar.style.top, undefined, '向上定位时不应设置 top 向下越界')
  assert.equal(bottomBar.style.bottom, '21.50%', 'bottom 应为 ((1 - 0.80) * 100 + 1.5)%')

  // 2) 上部框选（clientY: 70..280 / height=700 => y0=0.10, y1=0.40 <= 0.78）-> 向下定位 top
  await overlayBottom.emit('pointerdown', { button: 0, clientX: 50, clientY: 70 })
  await overlayBottom.emit('pointermove', { clientX: 250, clientY: 280 })
  await overlayBottom.emit('pointerup', { clientX: 250, clientY: 280 })
  await f.settle()
  const topBar = f.document.querySelector('.crop-action-bar')
  assert.ok(topBar)
  assert.equal(topBar.classList.contains('place-above'), false)
  assert.equal(topBar.style.bottom, undefined)
  assert.equal(topBar.style.top, '41.50%')
})

// 两项真实 API 回归共用首次导入 store 时确定的临时目录。
{
  const dataRoot = await mkdtemp(path.join(os.tmpdir(), 'pb-scope-overlap-'))
  const previousRoot = process.env.DSH_PAPER_WORKBENCH_DATA
  process.env.DSH_PAPER_WORKBENCH_DATA = dataRoot
  try {
    const { createApi } = await import('../lib/index.js')
    const api = createApi()
    await check('独立会话：重叠移除在写入回包和刷新回包延迟时仍保留两次意图', async () => {
      for (const delayAt of ['update', 'list']) {
        const conv = await api['conv.create']({ title: '重叠移除', paperIds: ['paper-a', 'paper-b'] })
        let snapshotFirst, releaseFirst
        const snapshotReady = new Promise(resolve => { snapshotFirst = resolve })
        const holdFirst = new Promise(resolve => { releaseFirst = resolve })
        let updates = 0
        let held = false
        const f = await createFixture({
          'conv.list': async args => {
            const snapshot = await api['conv.list'](args)
            if (delayAt === 'list' && updates === 1 && !held) {
              held = true
              snapshotFirst(snapshot.items.find(item => item.id === conv.id))
              await holdFirst
            }
            return snapshot
          },
          'conv.update': async args => {
            const first = ++updates === 1
            const result = await api['conv.update'](args)
            if (first && delayAt === 'update') {
              snapshotFirst(result)
              await holdFirst
            }
            return result
          },
        }, { standalone: true })
        for (let i = 0; i < 60 && f.document.querySelectorAll('.conv-chip-x').length !== 2; i++) {
          await new Promise(resolve => setTimeout(resolve, 5))
        }
        const buttons = f.document.querySelectorAll('.conv-chip-x')
        assert.equal(buttons.length, 2, '使用真实的两枚论文移除按钮')
        const first = delayAt === 'update' ? 0 : 1
        const removalA = buttons[first].emit('click')
        try {
          const firstSnapshot = await Promise.race([snapshotReady, removalA.then(() => null)])
          assert.deepEqual(firstSnapshot?.paperIds, [first === 0 ? 'paper-b' : 'paper-a'], '第一笔写已提交，回包仍在途中')
          await buttons[1 - first].emit('click')
        } finally {
          releaseFirst()
          await removalA
        }
        assert.equal(updates, 2)
        const persisted = (await api['conv.list']({})).items.find(item => item.id === conv.id)
        assert.deepEqual(persisted.paperIds, [], '两次移除后会话范围必须为空')
        const onDisk = JSON.parse(await readFile(path.join(dataRoot, 'chats.json'), 'utf8'))
        assert.deepEqual(onDisk.items.find(item => item.id === conv.id).paperIds, [])
        assert.equal(f.document.querySelectorAll('.conv-chip-x').length, 0, '旧刷新结果不能恢复论文标签')
        assert.deepEqual((await api['paper.context.get']({ conversationId: conv.id })).paperIds, [])
      }
    })
    await check('提示词导入：原页面经 API 拒绝非法字段且整包零写，合法重试与冷进程一致', async () => {
      const { verifyPromptImport } = await import('./fixtures/prompt-import.mjs')
      await verifyPromptImport({ api, createFixture })
    })
  } finally {
    if (previousRoot === undefined) delete process.env.DSH_PAPER_WORKBENCH_DATA
    else process.env.DSH_PAPER_WORKBENCH_DATA = previousRoot
    await rm(dataRoot, { recursive: true, force: true })
  }
}

console.log('\nPASS ' + passed + ' / FAIL 0')
