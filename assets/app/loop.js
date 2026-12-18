const API = '/paper-workbench/api/'
const NATIVE = window.parent && window.parent !== window

const state = {
  view: 'discover',
  papers: [],
  papersLoaded: false,
  paperQuery: '',
  selectedPaperId: '',
  pdfKind: 'orig',
  pdfNonce: 0,
  pdfStatus: {},
  readBuilt: false,
  lastPdfSrc: '',
  search: { q: '', source: 'both', items: [], loading: false, error: '', queried: false },
  daily: { loaded: false, loading: false, date: '', items: [], error: '', mode: 'daily' },
  discoverBuilt: false,
  roadmap: {
    loaded: false,
    loading: false,
    data: null,
    error: '',
    scope: 'must',
    query: '',
    expanded: new Set(),
    autoOpened: false,
  },
  roadmapBuilt: false,
  deposits: { loaded: false, loading: false, entries: [], repo: '', selectedId: '', markdown: '', error: '' },
  digests: { loaded: false, loading: false, entries: [], selectedId: '', markdown: '', generating: '', error: '' },
  modal: null,
  busy: '',
  pollTimer: null,
}

const $ = (selector) => document.querySelector(selector)

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]))
}

async function rpc(method, args = {}) {
  const response = await fetch(API + method, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify(args),
  })
  const data = await response.json().catch(() => ({ ok: false, error: 'HTTP ' + response.status }))
  if (!data || data.ok !== true) throw new Error((data && data.error) || '请求失败（HTTP ' + response.status + '）')
  return data.value
}

let toastTimer = null
function toast(text) {
  const node = $('#toast')
  if (!node) return
  node.textContent = String(text || '')
  node.hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    node.hidden = true
  }, 3200)
}

function copyText(text, success = '已复制') {
  const content = String(text || '')
  if (!content) return
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard
      .writeText(content)
      .then(() => toast(success))
      .catch(() => toast('复制失败，请手动选择复制'))
  } else {
    toast('当前环境不支持剪贴板，请手动选择复制')
  }
}

function downloadText(filename, text) {
  const blob = new Blob([String(text || '')], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}

function postNative(type, fields = {}) {
  if (!NATIVE) return
  window.parent.postMessage({ __pb: true, v: 2, type, ...fields }, window.location.origin)
}

function postReaderState(paper) {
  postNative('reader-state', {
    paper: paper
      ? { id: paper.id, title: paper.title || '', revision: '', page: 1, sectionId: null }
      : null,
  })
}

const HOST_THEME_VARS = [
  '--dsw-alias-bg-base',
  '--dsw-alias-bg-layer-1',
  '--dsw-alias-bg-layer-2',
  '--dsw-alias-bg-layer-3',
  '--dsw-alias-bg-overlay',
  '--dsw-alias-card-fill',
  '--dsw-alias-card-fill-hover',
  '--dsw-alias-interactive-bg-hover',
  '--dsw-alias-interactive-bg-active',
  '--dsw-alias-border-l1',
  '--dsw-alias-border-l2',
  '--dsw-alias-border-l3',
  '--dsw-alias-border-l4',
  '--dsw-alias-label-primary',
  '--dsw-alias-label-secondary',
  '--dsw-alias-label-tertiary',
  '--dsw-alias-label-caption',
  '--dsw-alias-button-primary-fill',
  '--dsw-alias-button-primary-hover',
  '--dsw-alias-button-ghost-active-fill',
  '--dsw-alias-brand-primary',
  '--dsw-alias-brand-text',
  '--dsw-alias-label-primary-inverted',
  '--dsw-alias-state-success-primary',
  '--dsw-alias-state-error-primary',
  '--dsw-alias-state-warning-primary',
  '--dsw-alias-bg-mask-1',
  '--dsw-shadow-lv1',
  '--dsw-font-family',
  '--dsw-radius-sm',
  '--dsw-radius-md',
  '--dsw-radius-lg',
]

/** 把 DSH 宿主的主题令牌同步进 iframe，保持配色/字体/圆角与整体界面一致。 */
function installHostTheme() {
  if (!NATIVE) return
  let parentDoc
  let parentWin
  try {
    parentDoc = window.parent.document
    parentWin = window.parent
  } catch {
    return
  }
  const apply = () => {
    try {
      const cs = parentWin.getComputedStyle(parentDoc.body)
      const style = document.documentElement.style
      for (const name of HOST_THEME_VARS) {
        const value = cs.getPropertyValue(name).trim()
        if (value) style.setProperty(name, value)
      }
      document.documentElement.classList.add('host-sync')
    } catch {
      /* 宿主主题读取失败时退回本地变量 */
    }
  }
  apply()
  try {
    const observer = new MutationObserver(apply)
    observer.observe(parentDoc.documentElement, { attributes: true })
    if (parentDoc.body) observer.observe(parentDoc.body, { attributes: true })
    window.addEventListener('focus', apply)
  } catch {
    /* ignore */
  }
}

function pdfUrl(id, kind) {
  return `/paper-workbench/api/pdf?id=${encodeURIComponent(id)}&kind=${encodeURIComponent(kind)}`
}

/** 简易 Markdown 渲染（标题/列表/引用/代码/粗体/链接），先转义 HTML。 */
function renderMarkdown(text) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n')
  let html = ''
  let inCode = false
  const codeBuf = []
  const inline = (line) =>
    esc(line)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>')
  for (const raw of lines) {
    if (/^```/.test(raw.trim())) {
      if (inCode) {
        html += '<pre><code>' + esc(codeBuf.join('\n')) + '</code></pre>'
        inCode = false
        codeBuf.length = 0
      } else {
        inCode = true
      }
      continue
    }
    if (inCode) {
      codeBuf.push(raw)
      continue
    }
    const line = raw
    if (/^#{1,4}\s/.test(line)) {
      const level = line.match(/^#+/)[0].length
      html += `<h${level}>${inline(line.replace(/^#+\s*/, ''))}</h${level}>`
    } else if (/^\s*[-*]\s+/.test(line)) {
      html += `<div class="md-li">• ${inline(line.replace(/^\s*[-*]\s+/, ''))}</div>`
    } else if (/^\s*>\s?/.test(line)) {
      html += `<blockquote>${inline(line.replace(/^\s*>\s?/, ''))}</blockquote>`
    } else if (line.trim() === '') {
      html += '<div class="md-gap"></div>'
    } else {
      html += `<p>${inline(line)}</p>`
    }
  }
  if (inCode) html += '<pre><code>' + esc(codeBuf.join('\n')) + '</code></pre>'
  return html
}

function stripFrontMatter(text) {
  return String(text || '').replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '')
}

/* ------------------------------------------------------------ 数据加载 */

async function loadLibrary(force = false) {
  if (state.papersLoaded && !force) return
  try {
    const value = await rpc('library.list')
    state.papers = Array.isArray(value.items) ? value.items : []
    state.papersLoaded = true
  } catch (error) {
    toast('读取文库失败：' + error.message)
  }
}

async function loadDeposits(force = false) {
  const d = state.deposits
  if (d.loaded && !force) return
  d.loading = true
  d.error = ''
  try {
    const value = await rpc('deposit.list')
    d.entries = Array.isArray(value.entries) ? value.entries : []
    d.repo = value.repo || ''
    d.loaded = true
  } catch (error) {
    d.error = error.message || String(error)
  } finally {
    d.loading = false
  }
}

async function loadDigests(force = false) {
  const d = state.digests
  if (d.loaded && !force) return
  d.loading = true
  d.error = ''
  try {
    const value = await rpc('digest.list')
    d.entries = Array.isArray(value.entries) ? value.entries : []
    d.loaded = true
  } catch (error) {
    d.error = error.message || String(error)
  } finally {
    d.loading = false
  }
}

function currentPaper() {
  return state.papers.find((paper) => paper.id === state.selectedPaperId) || null
}

/* ------------------------------------------------------------ 顶部导航 */

const VIEWS = [
  ['discover', '发现'],
  ['roadmap', '路线'],
  ['read', '阅读'],
  ['deposit', '沉淀'],
  ['digest', '汇总'],
]

const PRESET_PROMPTS = [
  {
    id: 'overview',
    label: '全文导读',
    desc: '3 句话概括 + 分章节阅读路线',
    prompt:
      '请对这个论文做一次全文导读：先用 3 句话概括研究问题、核心方法和关键结论，再给出分章节的阅读路线与重点；关键结论请标注页码。',
  },
  {
    id: 'contributions',
    label: '核心贡献',
    desc: '最重要的 3–5 个贡献与证据',
    prompt:
      '这篇论文最重要的 3–5 个贡献是什么？每个贡献分别对应哪部分方法或实验证据？请用简洁中文列出。',
  },
  {
    id: 'method',
    label: '方法拆解',
    desc: '输入输出、关键模块、公式与动机',
    prompt:
      '请拆解这篇论文的方法设计：输入输出、关键模块、公式含义与设计动机，尽量用我能复述的方式讲清楚。',
  },
  {
    id: 'experiments',
    label: '实验结论',
    desc: '主要结果、消融与证据强度',
    prompt:
      '总结这篇论文的实验设置、主要结果与消融结论；指出哪些结论证据充分、哪些还需要进一步验证。',
  },
  {
    id: 'limits',
    label: '局限改进',
    desc: '局限性、改进方向与可迁移点',
    prompt:
      '这篇论文的局限性是什么？有哪些可能的改进方向，或者可以迁移到其他场景的点？',
  },
  {
    id: 'check',
    label: '读懂检查',
    desc: '出 5 道检查题，答完再点评',
    prompt:
      '请针对这篇论文出 5 道由浅入深的检查题（先只出题，不给答案）；等我回答后再逐题点评，指出我哪里还没真正读懂。',
  },
  {
    id: 'deposit',
    label: '沉淀草稿',
    desc: '按沉淀模板生成笔记草稿',
    prompt:
      '请按以下模板输出一段可直接粘贴到「写沉淀」的中文 Markdown：\n## 一句话结论\n## 核心问题\n## 方法与关键设计\n## 我的理解\n## 可复用点\n## 还没搞懂的问题\n每节 1–3 句，具体、准确、不要空话。',
  },
]

function renderNav() {
  const nav = $('#nav')
  if (!nav) return
  nav.innerHTML = VIEWS.map(
    ([key, label]) =>
      `<button type="button" data-nav="${key}" class="${state.view === key ? 'active' : ''}">${label}</button>`,
  ).join('')
}

async function setView(view) {
  state.view = ['discover', 'roadmap', 'read', 'deposit', 'digest'].includes(view) ? view : 'discover'
  if (state.view === 'roadmap') {
    await loadRoadmap(true)
  } else if (state.view === 'read') {
    await loadLibrary()
    if (!state.selectedPaperId && state.papers.length > 0) {
      state.selectedPaperId = state.papers[0].id
    }
    if (state.selectedPaperId) await ensurePdfStatus(state.selectedPaperId)
  } else if (state.view === 'deposit') {
    await loadLibrary()
    await loadDeposits()
    if (!state.deposits.selectedId && state.deposits.entries.length > 0) {
      state.deposits.selectedId = state.deposits.entries[0].paperId
      await loadDepositDetail(state.deposits.selectedId)
    }
  } else if (state.view === 'digest') {
    await loadDigests()
    if (!state.digests.selectedId && state.digests.entries.length > 0) {
      state.digests.selectedId = state.digests.entries[0].id
      await loadDigestDetail(state.digests.selectedId)
    }
  }
  render()
  if (state.view === 'read' && state.selectedPaperId) {
    const paper = currentPaper()
    if (paper) postReaderState(paper)
    const st = state.pdfStatus[state.selectedPaperId]
    if (st && st.state === 'running') pollTranslate(state.selectedPaperId)
  }
}

/* ------------------------------------------------------------ 发现 */

function discoverHTML() {
  return `
    <div class="discover">
      <div class="discover-inner">
        <div>
          <h1>发现论文</h1>
          <p class="lead">先看每天的热门论文，或搜索 arXiv / OpenAlex / Crossref / 中文学术；导入后用 pdfnext 翻译再阅读。</p>
        </div>
        <div class="seg" role="group" aria-label="发现方式">
          <button type="button" data-discover-mode="daily" class="${state.daily.mode === 'daily' ? 'active' : ''}">今日热门</button>
          <button type="button" data-discover-mode="search" class="${state.daily.mode === 'search' ? 'active' : ''}">搜索论文</button>
        </div>
        <div id="daily-panel">
          <div class="search-bar daily-bar">
            <input id="daily-date" type="date" value="${esc(state.daily.date || '')}" aria-label="日期" />
            <button type="button" class="btn sm" data-action="daily-load">查看这一天</button>
            <button type="button" class="btn ghost sm" data-action="daily-today">最近一天</button>
            <span id="daily-meta" class="muted"></span>
          </div>
          <div id="daily-list" class="result-list"></div>
        </div>
        <div id="search-panel" hidden>
          <div class="search-bar">
            <input id="search-input" type="search" placeholder="输入关键词、arXiv ID 或 DOI，例如：PagedAttention / 2309.06180" value="${esc(state.search.q)}" />
            <select id="search-source" aria-label="检索源">
              ${[
                ['both', 'arXiv + OpenAlex'],
                ['all', '全源聚合（5 源）'],
                ['arxiv', '仅 arXiv'],
                ['openalex', '仅 OpenAlex'],
                ['crossref', 'Crossref'],
                ['cn', '中文学术 / 知网'],
              ]
                .map(([value, label]) => `<option value="${value}" ${state.search.source === value ? 'selected' : ''}>${label}</option>`)
                .join('')}
            </select>
            <button type="button" class="btn primary" data-action="search" ${state.search.loading ? 'disabled' : ''}>${state.search.loading ? '搜索中…' : '搜索'}</button>
          </div>
          <div id="search-results" class="result-list"></div>
        </div>
        <div class="muted">经典书单参考：<a href="https://github.com/devillove084/LLMZeroToHero" target="_blank" rel="noreferrer">LLMZeroToHero · AI Infra 论文路线 ↗</a> · <button type="button" class="link-like" data-nav="roadmap">打开 ★ 必读路线 →</button></div>
      </div>
    </div>
  `
}

function findLibraryMatch(item) {
  const arxivId = String(item.arxivId || '').toLowerCase()
  if (arxivId) {
    const hit = state.papers.find((paper) => String(paper.arxivId || '').toLowerCase() === arxivId)
    if (hit) return hit
  }
  const norm = (text) => String(text || '').toLowerCase().replace(/\s+/g, ' ').trim()
  const title = norm(item.title)
  if (!title) return null
  return state.papers.find((paper) => norm(paper.title) === title) || null
}

function setDiscoverMode(mode) {
  state.daily.mode = mode === 'search' ? 'search' : 'daily'
  const dailyPanel = $('#daily-panel')
  const searchPanel = $('#search-panel')
  if (dailyPanel) dailyPanel.hidden = state.daily.mode !== 'daily'
  if (searchPanel) searchPanel.hidden = state.daily.mode !== 'search'
  document.querySelectorAll('[data-discover-mode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.discoverMode === state.daily.mode)
  })
  if (state.daily.mode === 'daily' && !state.daily.loaded && !state.daily.loading) {
    void loadDaily()
  }
}

async function loadDaily(date) {
  const d = state.daily
  if (d.loading) return
  d.loading = true
  d.error = ''
  renderDaily()
  try {
    const value = await rpc('daily.papers', date ? { date } : {})
    d.date = value.date || ''
    d.items = Array.isArray(value.items) ? value.items : []
    d.loaded = true
    const input = $('#daily-date')
    if (input && d.date) input.value = d.date
  } catch (error) {
    d.error = error.message || String(error)
  } finally {
    d.loading = false
    renderDaily()
  }
}

function renderDaily() {
  const box = $('#daily-list')
  if (!box) return
  const d = state.daily
  const meta = $('#daily-meta')
  if (meta) {
    meta.textContent = d.loading
      ? '读取 Hugging Face Daily Papers…'
      : d.date
        ? `${d.date} · ${d.items.length} 篇 · 按社区点赞排序`
        : ''
  }
  if (d.error) {
    box.innerHTML = `<div class="empty-hint">读取热门论文失败：${esc(d.error)}</div>`
    return
  }
  if (d.loading && d.items.length === 0) {
    box.innerHTML = '<div class="empty-hint">读取今日热门论文…</div>'
    return
  }
  if (d.items.length === 0) {
    box.innerHTML = '<div class="empty-hint">这一天没有热门论文数据，换个日期试试</div>'
    return
  }
  box.innerHTML = d.items
    .map((item, index) => {
      const hit = findLibraryMatch(item)
      const busy = state.busy === 'import-daily:' + index
      const authorList = item.authors || []
      const authors =
        authorList.slice(0, 4).join(', ') + (authorList.length > 4 ? ' 等' : '')
      const metaBits = [
        `<span class="pill hot">🔥 ${item.upvotes || 0}</span>`,
        item.comments ? `<span class="pill">💬 ${item.comments}</span>` : '',
        item.year ? `<span>${esc(item.year)}</span>` : '',
        item.organization ? `<span>${esc(item.organization)}</span>` : '',
        authors ? `<span>${esc(authors)}</span>` : '',
      ]
        .filter(Boolean)
        .join('')
      const summary = item.aiSummary || item.abstract || ''
      const actions = hit
        ? `<button type="button" class="btn primary" data-action="open-paper" data-paper-id="${esc(hit.id)}">打开</button>`
        : `<button type="button" class="btn primary" data-action="import-daily" data-index="${index}" ${!item.pdfUrl || busy ? 'disabled' : ''}>${busy ? '导入中…' : item.pdfUrl ? '导入并翻译' : '无开放 PDF'}</button>`
      const links = [
        item.hfUrl
          ? `<a class="btn ghost sm" href="${esc(item.hfUrl)}" target="_blank" rel="noreferrer">HF 讨论 ↗</a>`
          : '',
        item.arxivId
          ? `<a class="btn ghost sm" href="${esc(item.absUrl)}" target="_blank" rel="noreferrer">arXiv ↗</a>`
          : '',
      ].join('')
      return `
        <div class="result-card">
          <div class="result-title"><span class="rank">#${index + 1}</span> ${esc(item.title)}</div>
          <div class="result-meta">${metaBits}</div>
          ${summary ? `<div class="result-abs">${esc(summary)}</div>` : ''}
          <div class="result-actions">${actions}${links}</div>
        </div>`
    })
    .join('')
}

function renderSearchResults() {
  const box = $('#search-results')
  if (!box) return
  const s = state.search
  if (s.error) {
    box.innerHTML = `<div class="empty-hint">搜索失败：${esc(s.error)}</div>`
    return
  }
  if (s.loading && s.items.length === 0) {
    box.innerHTML = '<div class="empty-hint">搜索中…</div>'
    return
  }
  if (!s.queried) {
    box.innerHTML = '<div class="empty-hint">输入关键词或 arXiv ID 开始搜索</div>'
    return
  }
  if (s.items.length === 0) {
    box.innerHTML = '<div class="empty-hint">没有搜到结果，换个关键词 / 检索源试试</div>'
    return
  }
  box.innerHTML = s.items
    .map((item, index) => {
      const hit = findLibraryMatch(item)
      const busy = state.busy === 'import:' + index
      const meta = [
        item.source ? `<span class="pill">${esc(item.source)}</span>` : '',
        item.year ? `<span>${esc(item.year)}</span>` : '',
        item.venue ? `<span>${esc(item.venue)}</span>` : '',
        Array.isArray(item.authors) && item.authors.length ? `<span>${esc(item.authors.slice(0, 4).join(', '))}${item.authors.length > 4 ? ' 等' : ''}</span>` : '',
        Number.isInteger(item.citations) && item.citations > 0 ? `<span>被引 ${item.citations}</span>` : '',
      ]
        .filter(Boolean)
        .join('')
      const actions = hit
        ? `<button type="button" class="btn primary" data-action="open-paper" data-paper-id="${esc(hit.id)}">打开</button>`
        : `<button type="button" class="btn primary" data-action="import" data-index="${index}" ${!item.pdfUrl || busy ? 'disabled' : ''}>${busy ? '导入中…' : item.pdfUrl ? '导入并翻译' : '无开放 PDF'}</button>`
      const links = [
        item.url || item.absUrl ? `<a class="btn ghost sm" href="${esc(item.url || item.absUrl)}" target="_blank" rel="noreferrer">原文页 ↗</a>` : '',
        item.pdfUrl ? `<a class="btn ghost sm" href="${esc(item.pdfUrl)}" target="_blank" rel="noreferrer">PDF ↗</a>` : '',
      ].join('')
      return `
        <div class="result-card">
          <div class="result-title">${esc(item.title || '未命名论文')}</div>
          <div class="result-meta">${meta}</div>
          ${item.abstract ? `<div class="result-abs">${esc(item.abstract)}</div>` : ''}
          <div class="result-actions">${actions}${links}</div>
        </div>`
    })
    .join('')
}

async function doSearch() {
  const input = $('#search-input')
  const query = String((input && input.value) || state.search.q || '').trim()
  if (!query) {
    toast('请输入关键词、arXiv ID 或 DOI')
    return
  }
  state.search.q = query
  state.search.loading = true
  state.search.error = ''
  state.search.items = []
  state.search.queried = true
  renderSearchResults()
  const searchBtn = document.querySelector('[data-action="search"]')
  if (searchBtn) {
    searchBtn.disabled = true
    searchBtn.textContent = '搜索中…'
  }
  try {
    const value = await rpc('search.online', { query, source: state.search.source, limit: 30 })
    state.search.items = Array.isArray(value.items) ? value.items : []
  } catch (error) {
    state.search.error = error.message || String(error)
  } finally {
    state.search.loading = false
    const btn = document.querySelector('[data-action="search"]')
    if (btn) {
      btn.disabled = false
      btn.textContent = '搜索'
    }
    renderSearchResults()
  }
}

async function importPaperItem(item, busyKey) {
  if (state.busy) return
  if (!item) return
  if (!item.pdfUrl) {
    toast('这条结果没有开放获取 PDF')
    return
  }
  state.busy = busyKey
  if (busyKey.startsWith('import-daily:')) renderDaily()
  else renderSearchResults()
  try {
    const value = await rpc('search.import', { item })
    const id = value.meta && value.meta.id
    await loadLibrary(true)
    state.busy = ''
    if (!id) throw new Error('导入没有返回论文 id')
    state.selectedPaperId = id
    state.pdfKind = 'orig'
    state.pdfNonce += 1
    state.view = 'read'
    render()
    postReaderState(currentPaper())
    await startTranslation(id)
  } catch (error) {
    state.busy = ''
    toast('导入失败：' + error.message)
    if (busyKey.startsWith('import-daily:')) renderDaily()
    else renderSearchResults()
  }
}

async function importSearchItem(index) {
  await importPaperItem(state.search.items[index], 'import:' + index)
}

async function importDailyItem(index) {
  await importPaperItem(state.daily.items[index], 'import-daily:' + index)
}

/* ------------------------------------------------------------ 路线 */

async function loadRoadmap(force = false) {
  const rm = state.roadmap
  if ((rm.loaded && !force) || rm.loading) return
  rm.loading = true
  rm.error = ''
  try {
    const data = await rpc('roadmap.get')
    rm.data = data
    rm.loaded = Boolean(data && data.available)
    if (data && data.available && !rm.autoOpened) {
      rm.autoOpened = true
      const nextKey = data.next && data.next.key
      const focus = (data.stages || []).find((stage) =>
        (stage.papers || []).some((paper) => paper.mustRead && paper.key === nextKey),
      )
      if (focus) rm.expanded.add(focus.id)
    }
  } catch (error) {
    rm.error = error.message || String(error)
  } finally {
    rm.loading = false
  }
}

function findRoadmapPaper(key) {
  const data = state.roadmap.data
  if (!data || !data.available) return null
  for (const stage of data.stages || []) {
    const hit = (stage.papers || []).find((paper) => paper.key === key)
    if (hit) return { ...hit, stageId: stage.id, stageTitle: stage.shortTitle || stage.title }
  }
  return null
}

function roadmapHTML() {
  return `
    <div class="discover roadmap">
      <div class="discover-inner roadmap-inner">
        <div class="roadmap-head">
          <div>
            <h1>论文路线</h1>
            <p class="lead">LLMZeroToHero 核心必读 · 按阶段推进；点一篇直接走「导入 → 翻译 → 阅读 → 沉淀」。</p>
          </div>
          <div class="seg" role="group" aria-label="路线范围">
            <button type="button" data-roadmap-scope="must" class="active">★ 必读</button>
            <button type="button" data-roadmap-scope="all">全部</button>
          </div>
        </div>
        <div class="search-bar">
          <input id="roadmap-search" type="search" placeholder="筛选标题 / arXiv / 导读…" value="${esc(state.roadmap.query)}" />
          <button type="button" class="btn ghost sm" data-action="roadmap-reload">刷新</button>
        </div>
        <div id="roadmap-summary"></div>
        <div id="roadmap-list" class="rm-list"></div>
      </div>
    </div>`
}

function roadmapScopeStats() {
  const data = state.roadmap.data
  const scope = state.roadmap.scope
  const stats = { total: 0, imported: 0, read: 0, reading: 0, translated: 0, deposited: 0 }
  for (const stage of (data && data.stages) || []) {
    for (const paper of stage.papers || []) {
      if (scope === 'must' && !paper.mustRead) continue
      stats.total += 1
      if (paper.libraryId) stats.imported += 1
      if (paper.status === 'read') stats.read += 1
      if (paper.status === 'reading') stats.reading += 1
      if (paper.translated || paper.converted) stats.translated += 1
      if (paper.deposited) stats.deposited += 1
    }
  }
  return stats
}

function filteredRoadmapStages() {
  const data = state.roadmap.data
  if (!data || !data.available) return []
  const scope = state.roadmap.scope
  const query = state.roadmap.query.trim().toLowerCase()
  const out = []
  for (const stage of data.stages || []) {
    let papers = (stage.papers || []).filter((paper) => scope === 'all' || paper.mustRead)
    if (query) {
      papers = papers.filter((paper) =>
        [paper.title, paper.arxivId, paper.guide, stage.shortTitle, stage.title]
          .join(' ')
          .toLowerCase()
          .includes(query),
      )
    }
    if (papers.length === 0) continue
    out.push({ ...stage, papers })
  }
  return out
}

function roadmapStatusMeta(paper) {
  if (!paper.libraryId) return { text: '未入库', cls: 'none' }
  if (paper.status === 'read') return { text: '已读', cls: 'read' }
  if (paper.status === 'reading') return { text: '阅读中', cls: 'reading' }
  return { text: '已入库', cls: 'unread' }
}

function roadmapRowHTML(paper) {
  const st = roadmapStatusMeta(paper)
  const busy = state.busy === 'roadmap:' + paper.key
  const title = paper.url
    ? `<a class="rm-title" href="${esc(paper.url)}" target="_blank" rel="noreferrer">${esc(paper.title)}</a>`
    : `<span class="rm-title">${esc(paper.title)}</span>`
  const badges = [
    paper.translated || paper.converted ? '<span class="pill ok">已翻译</span>' : '',
    paper.deposited ? '<span class="pill ok">已沉淀</span>' : '',
  ].join('')
  const openLabel = busy ? '处理中…' : paper.libraryId ? '打开' : paper.arxivId ? '导入并翻译' : '导入本地'
  return `
    <div class="rm-row${paper.status === 'read' ? ' is-read' : ''}">
      <div class="rm-row-main">
        <div class="rm-row-title">
          ${paper.mustRead ? '<span class="rm-star" title="★ 必读">★</span>' : ''}
          ${title}
        </div>
        <div class="rm-meta">
          ${paper.arxivId ? `<span class="pill">arXiv:${esc(paper.arxivId)}</span>` : '<span class="pill">本地 PDF</span>'}
          ${paper.guide ? `<span class="rm-guide">${esc(paper.guide)}</span>` : ''}
        </div>
      </div>
      <div class="rm-row-actions">
        ${badges}
        <span class="rm-status ${st.cls}">${st.text}</span>
        <button type="button" class="btn ${paper.libraryId ? 'soft' : 'primary'} sm" data-action="roadmap-open" data-key="${esc(paper.key)}" ${busy ? 'disabled' : ''}>${openLabel}</button>
        ${paper.libraryId ? `<button type="button" class="btn ghost sm" data-action="roadmap-read" data-lib="${esc(paper.libraryId)}" data-next="${paper.status === 'read' ? 'unread' : 'read'}">${paper.status === 'read' ? '标回未读' : '标记已读'}</button>` : ''}
      </div>
    </div>`
}

function renderRoadmap() {
  const summary = $('#roadmap-summary')
  const list = $('#roadmap-list')
  if (!summary || !list) return
  const rm = state.roadmap
  const data = rm.data
  const mustBtn = document.querySelector('[data-roadmap-scope="must"]')
  const allBtn = document.querySelector('[data-roadmap-scope="all"]')
  if (mustBtn) mustBtn.textContent = data && data.available ? `★ 必读 ${data.mustReadTotal || ''}`.trim() : '★ 必读'
  if (allBtn) allBtn.textContent = data && data.available ? `全部 ${data.total || ''}`.trim() : '全部'
  if (rm.loading && !data) {
    summary.innerHTML = '<div class="empty-hint">读取论文路线中…</div>'
    list.innerHTML = ''
    return
  }
  if (rm.error && !data) {
    summary.innerHTML = `<div class="empty-hint">读取路线失败：${esc(rm.error)}</div>`
    list.innerHTML = ''
    return
  }
  if (!data || !data.available) {
    summary.innerHTML = `
      <div class="card">
        <h2>还没有路线清单</h2>
        <p class="muted">${esc((data && data.hint) || rm.error || '请刷新路线')}</p>
      </div>`
    list.innerHTML = ''
    return
  }
  const stats = roadmapScopeStats()
  const pct = stats.total ? Math.round((stats.read / stats.total) * 100) : 0
  const next = data.next && (rm.scope === 'all' || data.next.mustRead) ? data.next : null
  const nextBusy = next && state.busy === 'roadmap:' + next.key
  summary.innerHTML = `
    <div class="card rm-summary">
      <div class="rm-summary-top">
        <strong>${rm.scope === 'must' ? '★ 核心必读路线' : '全部论文清单'}</strong>
        <span class="muted">${stats.total} 篇 · 已读 ${stats.read}/${stats.total} · 已入库 ${stats.imported} · 已翻译 ${stats.translated} · 已沉淀 ${stats.deposited}</span>
        <span class="rm-pct">${pct}%</span>
      </div>
      <div class="rm-bar"><span style="width:${pct}%"></span></div>
      ${next ? `
        <div class="rm-next">
          <div class="rm-next-main">
            <div class="muted">${next.status === 'reading' ? '继续阅读' : '下一本'} · ${esc(next.stageTitle || '')}${next.mustRead ? ' · ★ 必读' : ''}</div>
            <div class="rm-next-title">${esc(next.title)}</div>
            ${next.guide ? `<div class="muted">${esc(next.guide)}</div>` : ''}
          </div>
          <button type="button" class="btn primary sm" data-action="roadmap-open" data-key="${esc(next.key)}" ${nextBusy ? 'disabled' : ''}>${nextBusy ? '处理中…' : next.libraryId ? '继续阅读' : next.arxivId ? '导入并翻译' : '导入并阅读'}</button>
        </div>` : ''}
      <div class="muted">来源：<a href="${esc(data.source || 'https://github.com/devillove084/LLMZeroToHero')}" target="_blank" rel="noreferrer">LLMZeroToHero</a></div>
    </div>`
  const stages = filteredRoadmapStages()
  if (stages.length === 0) {
    list.innerHTML = '<div class="empty-hint">没有匹配的论文，换个关键词试试</div>'
    return
  }
  const allStages = data.stages || []
  list.innerHTML = stages
    .map((stage) => {
      const scoped = (allStages.find((item) => item.id === stage.id)?.papers || []).filter(
        (paper) => rm.scope === 'all' || paper.mustRead,
      )
      const total = scoped.length
      const read = scoped.filter((paper) => paper.status === 'read').length
      const spct = total ? Math.round((read / total) * 100) : 0
      const open = rm.expanded.has(stage.id) || Boolean(rm.query.trim())
      return `
        <section class="rm-stage">
          <button type="button" class="rm-stage-head" data-action="roadmap-toggle" data-stage="${esc(stage.id)}" aria-expanded="${open}">
            <span class="rm-caret">${open ? '▾' : '▸'}</span>
            <span class="rm-stage-title">${esc(stage.title)}</span>
            <span class="rm-stage-meta">${total} 篇 · 已读 ${read}/${total}</span>
            <span class="rm-stage-bar"><span style="width:${spct}%"></span></span>
          </button>
          ${open ? `<div class="rm-stage-body">${stage.papers.map(roadmapRowHTML).join('')}</div>` : ''}
        </section>`
    })
    .join('')
}

function toggleRoadmapStage(id) {
  const rm = state.roadmap
  if (!id) return
  if (rm.expanded.has(id)) rm.expanded.delete(id)
  else rm.expanded.add(id)
  renderRoadmap()
}

async function openRoadmapPaper(key) {
  if (!key || state.busy) return
  const paper = findRoadmapPaper(key)
  if (!paper) return
  state.busy = 'roadmap:' + key
  renderRoadmap()
  try {
    let id = paper.libraryId
    if (!id) {
      if (paper.arxivId) {
        const value = await rpc('search.import', {
          item: {
            title: paper.title,
            arxivId: paper.arxivId,
            url: paper.url || `https://arxiv.org/abs/${paper.arxivId}`,
            pdfUrl: `https://arxiv.org/pdf/${paper.arxivId}.pdf`,
            year: '20' + paper.arxivId.slice(0, 2),
          },
          topic: paper.stageTitle || 'LLMZeroToHero',
        })
        id = value && value.meta && value.meta.id
      } else {
        const value = await rpc('roadmap.import', { keys: [paper.key] })
        const hit = (value.items || []).find((item) => item.key === paper.key) || (value.items || [])[0]
        id = hit && hit.id
      }
      await loadLibrary(true)
    }
    if (!id) throw new Error('没有拿到论文 id')
    state.busy = ''
    state.selectedPaperId = id
    state.pdfKind = 'orig'
    state.pdfNonce += 1
    state.lastPdfSrc = ''
    await setView('read')
    await selectPaper(id)
    const st = await ensurePdfStatus(id)
    const needsTranslate = Boolean(paper.arxivId) && !(st && (st.mono || st.dual || st.state === 'running'))
    if (needsTranslate) await startTranslation(id)
  } catch (error) {
    state.busy = ''
    toast('打开失败：' + error.message)
    renderRoadmap()
  }
}

async function toggleRoadmapRead(id, next) {
  if (!id) return
  try {
    await rpc('library.update', { id, patch: { status: next === 'read' ? 'read' : 'unread' } })
    await loadLibrary(true)
    await loadRoadmap(true)
    renderRoadmap()
    toast(next === 'read' ? '已标记为已读' : '已标回未读')
  } catch (error) {
    toast('更新状态失败：' + error.message)
  }
}

/* ------------------------------------------------------------ 阅读 */

function readSkeletonHTML() {
  return `
    <div class="read-layout">
      <aside class="lib-pane">
        <div class="lib-search"><input id="lib-search-input" type="search" placeholder="筛选文库…" value="${esc(state.paperQuery)}" /></div>
        <div id="lib-list" class="lib-list"></div>
      </aside>
      <section class="reader-pane">
        <div id="reader-head" class="reader-head"></div>
        <div id="reader-notice" class="reader-notice" hidden></div>
        <div class="pdf-wrap">
          <iframe id="pdf-frame" class="pdf-frame" title="PDF 阅读"></iframe>
          <div id="pdf-empty" class="pdf-empty" hidden>
            <h3>选择一篇论文开始阅读</h3>
            <p>或去「发现」搜索并导入新论文</p>
          </div>
        </div>
      </section>
    </div>`
}

function renderLibraryList() {
  const list = $('#lib-list')
  if (!list) return
  const query = state.paperQuery.trim().toLowerCase()
  const items = state.papers.filter((paper) => {
    if (!query) return true
    return [paper.title, paper.arxivId, (paper.tags || []).join(' '), (paper.topics || []).join(' ')]
      .join(' ')
      .toLowerCase()
      .includes(query)
  })
  if (items.length === 0) {
    list.innerHTML = `<div class="empty-hint">${state.papers.length ? '没有匹配的论文' : '还没有论文，去「发现」搜索并导入吧'}</div>`
    return
  }
  list.innerHTML = items
    .map((paper) => {
      const translated = (paper.tags || []).includes('pdfnext已译')
      const meta = [paper.year || '', translated ? '已翻译' : '未翻译', paper.status === 'read' ? '已读' : '']
        .filter(Boolean)
        .join(' · ')
      return `<button type="button" class="paper-item${paper.id === state.selectedPaperId ? ' active' : ''}" data-paper-id="${esc(paper.id)}">
        <span class="paper-title">${esc(paper.title || paper.id)}</span>
        <span class="paper-meta">${esc(meta)}</span>
      </button>`
    })
    .join('')
}

async function ensurePdfStatus(id, force = false) {
  if (!id) return null
  if (!force && state.pdfStatus[id]) return state.pdfStatus[id]
  try {
    const st = await rpc('pdfnext.status', { id })
    state.pdfStatus[id] = st
    return st
  } catch {
    return null
  }
}

function updateReaderHead() {
  const head = $('#reader-head')
  if (!head) return
  const paper = currentPaper()
  if (!paper) {
    head.innerHTML = '<div class="reader-head-row"><span class="reader-title">阅读</span></div>'
    return
  }
  const st = state.pdfStatus[paper.id] || { state: 'idle', mono: false, dual: false }
  const hasZh = Boolean(st.mono) || (paper.tags || []).includes('pdfnext已译')
  const hasDual = Boolean(st.dual)
  const kindBtn = (kind, label, enabled) =>
    `<button type="button" data-kind="${kind}" class="${state.pdfKind === kind ? 'active' : ''}" ${enabled ? '' : 'disabled'}>${label}</button>`
  let translateBtn
  if (st.state === 'running') {
    translateBtn = '<button type="button" class="btn soft" disabled>翻译中…</button>'
  } else if (hasZh) {
    translateBtn = '<button type="button" class="btn ghost sm" data-action="translate" data-force="1">重新翻译</button>'
  } else if (st.state === 'error') {
    translateBtn = '<button type="button" class="btn primary" data-action="translate" data-force="1">重试翻译</button>'
  } else {
    translateBtn = '<button type="button" class="btn primary" data-action="translate">用 pdfnext 翻译</button>'
  }
  const meta = [
    paper.year ? esc(paper.year) : '',
    paper.arxivId ? `arXiv:${esc(paper.arxivId)}` : '',
    (paper.authors || []).slice(0, 4).map(esc).join(', '),
  ]
    .filter(Boolean)
    .join(' · ')
  head.innerHTML = `
    <div class="reader-head-row">
      <span class="reader-title" title="${esc(paper.title)}">${esc(paper.title || paper.id)}</span>
      <div class="reader-actions">
        <div class="seg" role="group" aria-label="PDF 版本">
          ${kindBtn('orig', '原文', true)}
          ${kindBtn('zh', '中文', hasZh)}
          ${kindBtn('dual', '双语', hasDual)}
        </div>
        ${translateBtn}
        <button type="button" class="btn soft" data-action="write-deposit" data-paper-id="${esc(paper.id)}">写沉淀</button>
        <a class="btn ghost sm" href="${esc(pdfUrl(paper.id, state.pdfKind))}" target="_blank" rel="noreferrer">新窗口 ↗</a>
      </div>
    </div>
    <div class="reader-sub">${meta ? esc(meta) : '<span class="muted">（无更多元信息）</span>'}</div>
    <div class="ai-bar">
      <span class="ai-label">AI 精读</span>
      <div class="ai-chips">
        ${PRESET_PROMPTS.map(
          (preset) =>
            `<button type="button" class="ai-chip" data-action="ask-preset" data-preset="${preset.id}" title="${esc(preset.desc)}">${esc(preset.label)}</button>`,
        ).join('')}
      </div>
      <div class="ask-row">
        <input id="ask-input" type="text" placeholder="自定义问题…" />
        <button type="button" class="btn sm" data-action="ask">发送</button>
      </div>
    </div>`
}

function updateReaderNotice() {
  const notice = $('#reader-notice')
  if (!notice) return
  const paper = currentPaper()
  const st = paper ? state.pdfStatus[paper.id] : null
  if (st && st.state === 'running') {
    const started = st.startedAt ? Date.parse(st.startedAt) : Date.now()
    const seconds = Math.max(0, Math.round((Date.now() - started) / 1000))
    notice.hidden = false
    notice.className = 'reader-notice'
    notice.innerHTML = `pdfnext 正在翻译（已用时 ${seconds}s）… 可以先看原文；完成后会自动切到中文`
    return
  }
  if (st && st.state === 'error' && st.error) {
    notice.hidden = false
    notice.className = 'reader-notice error'
    notice.textContent = '翻译失败：' + String(st.error).slice(0, 240)
    return
  }
  notice.hidden = true
  notice.innerHTML = ''
}

function updatePdfFrame(force = false) {
  const frame = $('#pdf-frame')
  const empty = $('#pdf-empty')
  if (!frame || !empty) return
  const paper = currentPaper()
  if (!paper) {
    if (state.lastPdfSrc !== '') {
      state.lastPdfSrc = ''
      frame.removeAttribute('src')
    }
    empty.hidden = false
    return
  }
  empty.hidden = true
  const src = pdfUrl(paper.id, state.pdfKind) + `&t=${state.pdfNonce}`
  if (force || state.lastPdfSrc !== src) {
    state.lastPdfSrc = src
    frame.src = src
  }
}

function updateReader(forceFrame = false) {
  renderLibraryList()
  updateReaderHead()
  updateReaderNotice()
  updatePdfFrame(forceFrame)
}

async function selectPaper(id) {
  if (!id) return
  state.selectedPaperId = id
  state.pdfKind = 'orig'
  state.pdfNonce += 1
  state.lastPdfSrc = ''
  const paper = currentPaper()
  if (paper && paper.status === 'unread') {
    paper.status = 'reading'
    rpc('library.update', { id, patch: { status: 'reading' } }).catch(() => {})
  }
  renderLibraryList()
  updateReaderHead()
  const st = await ensurePdfStatus(id)
  if (st && (st.mono || st.dual)) {
    state.pdfKind = st.mono ? 'zh' : 'dual'
    state.pdfNonce += 1
  }
  updateReader()
  postReaderState(paper)
  if (st && st.state === 'running') pollTranslate(id)
}

function setPdfKind(kind) {
  if (!['orig', 'zh', 'dual'].includes(kind)) return
  state.pdfKind = kind
  state.pdfNonce += 1
  updateReaderHead()
  updatePdfFrame()
}

function stopTranslatePoll() {
  if (state.pollTimer) {
    clearInterval(state.pollTimer)
    state.pollTimer = null
  }
}

function pollTranslate(id) {
  stopTranslatePoll()
  const tick = async () => {
    const st = await ensurePdfStatus(id, true)
    if (!st) return
    if (state.selectedPaperId === id) {
      updateReaderHead()
      updateReaderNotice()
    }
    if (st.state === 'running') return
    stopTranslatePoll()
    if (st.state === 'done') {
      await loadLibrary(true)
      if (state.roadmap.loaded) {
        loadRoadmap(true).then(() => {
          if (state.view === 'roadmap') renderRoadmap()
        })
      }
      if (state.selectedPaperId === id) {
        if (st.mono) state.pdfKind = 'zh'
        else if (st.dual) state.pdfKind = 'dual'
        state.pdfNonce += 1
        state.lastPdfSrc = ''
        updateReader()
      }
      toast('翻译完成')
    } else if (st.state === 'error') {
      toast('翻译失败：' + String(st.error || '').slice(0, 120))
    }
  }
  state.pollTimer = setInterval(tick, 2500)
  void tick()
}

async function startTranslation(id, force = false) {
  if (!id) return
  try {
    const st = await rpc('pdfnext.translate', { id, force })
    state.pdfStatus[id] = st
    if (state.selectedPaperId === id) {
      updateReaderHead()
      updateReaderNotice()
    }
    if (st.state === 'running') {
      toast('已开始用 pdfnext 翻译')
      pollTranslate(id)
    } else if (st.state === 'done') {
      await loadLibrary(true)
      if (state.selectedPaperId === id) {
        if (st.mono) state.pdfKind = 'zh'
        else if (st.dual) state.pdfKind = 'dual'
        state.pdfNonce += 1
        state.lastPdfSrc = ''
        updateReader()
      }
      toast('已存在译文 PDF')
    }
  } catch (error) {
    toast('启动翻译失败：' + error.message)
  }
}

function askAI(text, { source = 'custom' } = {}) {
  const paper = currentPaper()
  if (!paper) {
    toast('先选择一篇论文')
    return
  }
  const body = String(text || '').trim()
  if (!body) {
    toast('请输入问题，或点上面的预设按钮')
    return
  }
  if (!NATIVE) {
    toast('请在 DSH 面板中打开，右侧对话可直接提问')
    return
  }
  // 先同步 reader-state，避免宿主因错过初始状态而报「阅读中的论文已切换」
  postReaderState(paper)
  const fullPrompt = `请基于这篇论文《${paper.title || paper.id}》的原文：\n${body}`
  const requestId = 'req-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8)
  setTimeout(() => {
    postNative('paper-ask', {
      requestId,
      text: fullPrompt,
      scope: 'paper',
      paperId: paper.id,
      page: 1,
      sectionId: null,
      blockId: null,
      revision: null,
    })
  }, 220)
  toast(source === 'preset' ? '已发送 AI 精读请求' : '已发送到右侧 AI 对话')
}

function sendAsk() {
  const input = $('#ask-input')
  const text = String((input && input.value) || '').trim()
  if (!text) {
    toast('请输入问题，或点上面的预设按钮')
    return
  }
  askAI(text, { source: 'custom' })
  if (input) input.value = ''
}

function sendPreset(id) {
  const preset = PRESET_PROMPTS.find((item) => item.id === id)
  if (!preset) return
  askAI(preset.prompt, { source: 'preset' })
}

/* ------------------------------------------------------------ 沉淀 */

function depositHTML() {
  return `
    <div class="two-col">
      <aside class="col-pane">
        <div class="col-head">
          <h2>沉淀与分享</h2>
          <div class="muted">写到 ${esc(state.deposits.repo || '/root/study/learning/papers')}</div>
          <div class="card-actions">
            <button type="button" class="btn primary sm" data-action="write-deposit">写沉淀</button>
            <button type="button" class="btn ghost sm" data-action="reload-deposits">刷新</button>
          </div>
        </div>
        <div id="deposit-list" class="col-body"></div>
      </aside>
      <section class="detail-pane"><div id="deposit-detail" class="detail-inner"></div></section>
    </div>`
}

function renderDepositList() {
  const box = $('#deposit-list')
  if (!box) return
  const d = state.deposits
  if (d.loading && !d.loaded) {
    box.innerHTML = '<div class="empty-hint">读取沉淀库…</div>'
    return
  }
  if (d.error) {
    box.innerHTML = `<div class="empty-hint">读取失败：${esc(d.error)}</div>`
    return
  }
  const entries = d.entries || []
  const deposited = new Set(entries.map((entry) => entry.paperId))
  const pending = state.papers.filter((paper) => !deposited.has(paper.id)).slice(0, 12)
  const listHtml = entries.length
    ? entries
        .map(
          (entry) => `<button type="button" class="deposit-item${entry.paperId === d.selectedId ? ' active' : ''}" data-action="deposit-select" data-id="${esc(entry.paperId)}">
            <span class="item-title">${esc(entry.title || entry.paperId)}</span>
            <span class="item-sub">${esc(String(entry.updatedAt || entry.depositedAt || '').slice(0, 10))} · ${esc(entry.oneLiner || '')}</span>
          </button>`,
        )
        .join('')
    : '<div class="empty-hint">还没有沉淀；读完论文后点「写沉淀」</div>'
  box.innerHTML = `
    <div class="section-label">已沉淀（${entries.length}）</div>
    ${listHtml}
    <div class="section-label">待沉淀（${Math.max(0, state.papers.length - entries.length)}）</div>
    ${
      pending.length
        ? pending
            .map(
              (paper) => `<div class="pending-row">
                <span class="item-title" title="${esc(paper.title)}">${esc(paper.title || paper.id)}</span>
                <button type="button" class="btn soft sm" data-action="write-deposit" data-paper-id="${esc(paper.id)}">写沉淀</button>
              </div>`,
            )
            .join('')
        : '<div class="empty-hint">文库里的论文都已沉淀</div>'
    }`
}

function renderDepositDetail() {
  const box = $('#deposit-detail')
  if (!box) return
  const d = state.deposits
  const entry = (d.entries || []).find((item) => item.paperId === d.selectedId)
  if (!entry) {
    box.innerHTML = '<div class="empty-hint">选择左侧的沉淀笔记查看</div>'
    return
  }
  box.innerHTML = `
    <div class="card">
      <h2>${esc(entry.title || entry.paperId)}</h2>
      <div class="oneliner">${esc(entry.oneLiner || '')}</div>
      <div class="reader-sub">
        ${(entry.tags || []).slice(0, 8).map((tag) => `<span class="pill">${esc(tag)}</span>`).join('')}
        <span>${esc(String(entry.updatedAt || entry.depositedAt || '').slice(0, 10))}</span>
        <span>${esc(entry.file || '')}</span>
      </div>
      <div class="card-actions">
        <button type="button" class="btn primary sm" data-action="deposit-copy">复制分享稿</button>
        <button type="button" class="btn sm" data-action="deposit-edit">编辑</button>
        <button type="button" class="btn sm" data-action="open-paper" data-paper-id="${esc(entry.paperId)}">打开论文</button>
        <button type="button" class="btn ghost sm" data-action="deposit-download">下载 Markdown</button>
        <button type="button" class="btn danger sm" data-action="deposit-delete">删除</button>
      </div>
    </div>
    <div class="card markdown">${renderMarkdown(stripFrontMatter(d.markdown || ''))}</div>`
}

async function loadDepositDetail(paperId) {
  if (!paperId) return
  try {
    const value = await rpc('deposit.read', { paperId })
    state.deposits.selectedId = paperId
    state.deposits.markdown = value.markdown || ''
  } catch (error) {
    toast('读取沉淀失败：' + error.message)
  }
}

async function selectDeposit(paperId) {
  await loadDepositDetail(paperId)
  renderDepositList()
  renderDepositDetail()
}

async function deleteDeposit(paperId) {
  if (!paperId) return
  if (!window.confirm('从学习仓库删除这篇沉淀笔记？（论文不受影响）')) return
  try {
    await rpc('deposit.delete', { paperId })
    state.deposits.selectedId = ''
    state.deposits.markdown = ''
    await loadDeposits(true)
    if (state.deposits.entries.length) {
      await loadDepositDetail(state.deposits.entries[0].paperId)
    }
    renderDepositList()
    renderDepositDetail()
    toast('已删除沉淀')
  } catch (error) {
    toast('删除失败：' + error.message)
  }
}

function openDepositModal(paperId) {
  const entries = state.deposits.entries || []
  let entry = entries.find((item) => item.paperId === paperId) || null
  if (!paperId) {
    if (state.selectedPaperId) paperId = state.selectedPaperId
    else if (state.papers.length === 1) paperId = state.papers[0].id
  }
  if (paperId) entry = entries.find((item) => item.paperId === paperId) || null
  const paper = state.papers.find((item) => item.id === paperId) || null
  state.modal = {
    type: 'deposit',
    paperId: paperId || '',
    title: (entry && entry.title) || (paper && paper.title) || '',
    form: {
      oneLiner: (entry && entry.oneLiner) || '',
      problem: (entry && entry.problem) || '',
      method: (entry && entry.method) || '',
      insight: (entry && entry.insight) || '',
      reusable: (entry && entry.reusable) || '',
      questions: (entry && entry.questions) || '',
      shareDraft: (entry && entry.shareDraft) || '',
      markRead: true,
    },
    busy: false,
    error: '',
  }
  renderModal()
}

function closeModal() {
  if (state.modal && state.modal.busy) return
  state.modal = null
  renderModal()
}

function renderModal() {
  const root = $('#modal-root')
  if (!root) return
  const modal = state.modal
  if (!modal) {
    root.innerHTML = ''
    return
  }
  const paperOptions = state.papers
    .map(
      (paper) =>
        `<option value="${esc(paper.id)}" ${paper.id === modal.paperId ? 'selected' : ''}>${esc(paper.title || paper.id)}</option>`,
    )
    .join('')
  const field = (name, label, placeholder, rows) => `
    <label>${esc(label)}
      <textarea rows="${rows || 3}" placeholder="${esc(placeholder)}" data-deposit-field="${name}">${esc(modal.form[name] || '')}</textarea>
    </label>`
  root.innerHTML = `
    <div class="overlay" data-action="modal-backdrop">
      <div class="modal" role="dialog" aria-modal="true" aria-label="写沉淀">
        <div class="modal-head">
          <strong>写沉淀</strong>
          <span class="pill">${esc(modal.title || '选择论文')}</span>
          <span class="spacer"></span>
          <button type="button" class="btn ghost sm" data-action="deposit-close">关闭</button>
        </div>
        ${modal.error ? `<div class="error" role="alert">${esc(modal.error)}</div>` : ''}
        <div class="form">
          ${
            modal.paperId
              ? ''
              : `<label>论文<select id="deposit-paper-select">${paperOptions}</select></label>`
          }
          ${field('oneLiner', '一句话结论（必填）', '这篇论文到底解决了什么、怎么解决、结果如何？', 2)}
          ${field('problem', '核心问题', '它面对的真实问题 / 现有方法的痛点')}
          ${field('method', '方法与关键设计', '核心思路、关键算法、系统设计或实验设计')}
          ${field('insight', '我的理解', '用自己的话讲清楚，确认自己真的看懂')}
          ${field('reusable', '可复用点（值得分享）', '哪些方法/设计/结论能用到自己的项目或学习里')}
          ${field('questions', '还没搞懂的 / 后续问题', '记录卡点，之后回头补')}
          ${field('shareDraft', '分享稿（可选，留空自动生成）', '用于群聊/组会分享的短文', 3)}
          <label class="check"><input type="checkbox" data-deposit-check="markRead" ${modal.form.markRead ? 'checked' : ''} /> 同时标记为已读</label>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn" data-action="deposit-close" ${modal.busy ? 'disabled' : ''}>取消</button>
          <button type="button" class="btn primary" data-action="deposit-save" ${modal.busy ? 'disabled' : ''}>${modal.busy ? '保存中…' : '保存沉淀'}</button>
        </div>
      </div>
    </div>`
}

async function saveDeposit() {
  const modal = state.modal
  if (!modal || modal.busy) return
  const paperId = modal.paperId || ($('#deposit-paper-select') && $('#deposit-paper-select').value) || ''
  if (!paperId) {
    modal.error = '请选择一篇论文'
    renderModal()
    return
  }
  if (!String(modal.form.oneLiner || '').trim()) {
    modal.error = '请先写一句话结论'
    renderModal()
    return
  }
  modal.busy = true
  modal.error = ''
  renderModal()
  try {
    await rpc('deposit.save', {
      id: paperId,
      oneLiner: modal.form.oneLiner,
      problem: modal.form.problem,
      method: modal.form.method,
      insight: modal.form.insight,
      reusable: modal.form.reusable,
      questions: modal.form.questions,
      shareDraft: modal.form.shareDraft,
      markRead: Boolean(modal.form.markRead),
      includeStudyNotes: false,
    })
    state.modal = null
    renderModal()
    await loadDeposits(true)
    if (state.view === 'deposit') {
      state.deposits.selectedId = paperId
      await loadDepositDetail(paperId)
      renderDepositList()
      renderDepositDetail()
    }
    await loadLibrary(true)
    if (state.view === 'read') renderLibraryList()
    toast('已沉淀到学习仓库')
  } catch (error) {
    modal.busy = false
    modal.error = error.message || String(error)
    renderModal()
  }
}

/* ------------------------------------------------------------ 汇总 */

function digestHTML() {
  return `
    <div class="two-col">
      <aside class="col-pane">
        <div class="col-head">
          <h2>阶段汇总</h2>
          <div class="muted">把一段时间内的沉淀整理成可回看 / 可分享的总结</div>
          <div class="card-actions">
            <button type="button" class="btn primary sm" data-action="digest-generate" data-period="week" ${state.digests.generating ? 'disabled' : ''}>${state.digests.generating === 'week' ? '生成中…' : '生成本周汇总'}</button>
            <button type="button" class="btn sm" data-action="digest-generate" data-period="month" ${state.digests.generating ? 'disabled' : ''}>${state.digests.generating === 'month' ? '生成中…' : '生成本月汇总'}</button>
          </div>
        </div>
        <div id="digest-list" class="col-body"></div>
      </aside>
      <section class="detail-pane"><div id="digest-detail" class="detail-inner"></div></section>
    </div>`
}

function renderDigestList() {
  const box = $('#digest-list')
  if (!box) return
  const d = state.digests
  if (d.loading && !d.loaded) {
    box.innerHTML = '<div class="empty-hint">读取汇总…</div>'
    return
  }
  if (d.error) {
    box.innerHTML = `<div class="empty-hint">读取失败：${esc(d.error)}</div>`
    return
  }
  const entries = d.entries || []
  if (!entries.length) {
    box.innerHTML = '<div class="empty-hint">还没有汇总；点上方「生成本周汇总」</div>'
    return
  }
  box.innerHTML = entries
    .map(
      (entry) => `<button type="button" class="digest-item${entry.id === d.selectedId ? ' active' : ''}" data-action="digest-select" data-id="${esc(entry.id)}">
        <span class="item-title">${esc(entry.title || entry.id)}</span>
        <span class="item-sub">${esc(String(entry.createdAt || '').slice(0, 10))} · ${esc(entry.count || 0)} 篇</span>
      </button>`,
    )
    .join('')
}

function renderDigestDetail() {
  const box = $('#digest-detail')
  if (!box) return
  const d = state.digests
  const entry = (d.entries || []).find((item) => item.id === d.selectedId)
  if (!entry) {
    box.innerHTML = '<div class="empty-hint">选择左侧的汇总查看，或先生成一份新的</div>'
    return
  }
  box.innerHTML = `
    <div class="card">
      <h2>${esc(entry.title || entry.id)}</h2>
      <div class="reader-sub">
        <span>${esc(String(entry.from || '').slice(0, 10))} → ${esc(String(entry.to || '').slice(0, 10))}</span>
        <span>${esc(entry.count || 0)} 篇</span>
        <span>${esc(entry.file || '')}</span>
      </div>
      <div class="card-actions">
        <button type="button" class="btn primary sm" data-action="digest-copy">复制 Markdown</button>
        <button type="button" class="btn ghost sm" data-action="digest-download">下载</button>
        <button type="button" class="btn danger sm" data-action="digest-delete">删除</button>
      </div>
    </div>
    <div class="card markdown">${renderMarkdown(d.markdown || '')}</div>`
}

async function loadDigestDetail(id) {
  if (!id) return
  try {
    const value = await rpc('digest.read', { id })
    state.digests.selectedId = id
    state.digests.markdown = value.markdown || ''
  } catch (error) {
    toast('读取汇总失败：' + error.message)
  }
}

async function selectDigest(id) {
  await loadDigestDetail(id)
  renderDigestList()
  renderDigestDetail()
}

async function generateDigest(period) {
  if (state.digests.generating) return
  state.digests.generating = period
  state.digests.error = ''
  renderDigestList()
  const header = document.querySelector('[data-action="digest-generate"][data-period="' + period + '"]')
  if (header) header.textContent = '生成中…'
  try {
    const value = await rpc('digest.generate', { period })
    await loadDigests(true)
    state.digests.selectedId = value.entry.id
    state.digests.markdown = value.markdown || ''
    toast('汇总已生成')
  } catch (error) {
    state.digests.error = error.message || String(error)
    toast('生成汇总失败：' + error.message)
  } finally {
    state.digests.generating = ''
    renderDigestList()
    renderDigestDetail()
    const btn = document.querySelector('[data-action="digest-generate"][data-period="' + period + '"]')
    if (btn) btn.textContent = period === 'month' ? '生成本月汇总' : '生成本周汇总'
  }
}

async function deleteDigest() {
  const id = state.digests.selectedId
  if (!id) return
  if (!window.confirm('删除这份汇总？')) return
  try {
    await rpc('digest.delete', { id })
    state.digests.selectedId = ''
    state.digests.markdown = ''
    await loadDigests(true)
    if (state.digests.entries.length) await loadDigestDetail(state.digests.entries[0].id)
    renderDigestList()
    renderDigestDetail()
    toast('已删除汇总')
  } catch (error) {
    toast('删除失败：' + error.message)
  }
}

/* ------------------------------------------------------------ 渲染入口 */

function render() {
  renderNav()
  const view = $('#view')
  if (!view) return
  if (state.view === 'discover') {
    state.readBuilt = false
    state.roadmapBuilt = false
    if (!state.discoverBuilt) {
      view.innerHTML = discoverHTML()
      state.discoverBuilt = true
    }
    setDiscoverMode(state.daily.mode)
    renderDaily()
    renderSearchResults()
    return
  }
  state.discoverBuilt = false
  if (state.view === 'roadmap') {
    state.readBuilt = false
    if (!state.roadmapBuilt) {
      view.innerHTML = roadmapHTML()
      state.roadmapBuilt = true
    }
    renderRoadmap()
    return
  }
  state.roadmapBuilt = false
  if (state.view === 'read') {
    if (!state.readBuilt) {
      view.innerHTML = readSkeletonHTML()
      state.readBuilt = true
      state.lastPdfSrc = ''
    }
    updateReader()
    return
  }
  state.readBuilt = false
  if (state.view === 'deposit') {
    view.innerHTML = depositHTML()
    renderDepositList()
    renderDepositDetail()
    return
  }
  if (state.view === 'digest') {
    view.innerHTML = digestHTML()
    renderDigestList()
    renderDigestDetail()
  }
}

/* ------------------------------------------------------------ 事件委托 */

document.addEventListener('click', async (event) => {
  const target = event.target.closest('[data-nav],[data-action],[data-paper-id],[data-kind],[data-discover-mode],[data-roadmap-scope]')
  if (!target) return
  if (target.dataset.nav) {
    await setView(target.dataset.nav)
    return
  }
  if (target.dataset.roadmapScope) {
    state.roadmap.scope = target.dataset.roadmapScope === 'all' ? 'all' : 'must'
    document.querySelectorAll('[data-roadmap-scope]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.roadmapScope === state.roadmap.scope)
    })
    renderRoadmap()
    return
  }
  if (target.dataset.discoverMode) {
    setDiscoverMode(target.dataset.discoverMode)
    return
  }
  if (target.dataset.kind) {
    setPdfKind(target.dataset.kind)
    return
  }
  if (target.dataset.paperId && !target.dataset.action) {
    if (state.view !== 'read') await setView('read')
    await selectPaper(target.dataset.paperId)
    return
  }
  const action = target.dataset.action
  if (!action) return
  if (action === 'search') await doSearch()
  else if (action === 'import') await importSearchItem(Number(target.dataset.index))
  else if (action === 'import-daily') await importDailyItem(Number(target.dataset.index))
  else if (action === 'daily-load') await loadDaily(($('#daily-date') && $('#daily-date').value) || '')
  else if (action === 'daily-today') await loadDaily('')
  else if (action === 'open-paper') {
    await setView('read')
    await selectPaper(target.dataset.paperId)
  } else if (action === 'roadmap-open') await openRoadmapPaper(target.dataset.key)
  else if (action === 'roadmap-read') await toggleRoadmapRead(target.dataset.lib, target.dataset.next)
  else if (action === 'roadmap-toggle') toggleRoadmapStage(target.dataset.stage)
  else if (action === 'roadmap-reload') {
    await loadRoadmap(true)
    renderRoadmap()
  } else if (action === 'translate') {
    if (state.selectedPaperId) await startTranslation(state.selectedPaperId, target.dataset.force === '1')
  } else if (action === 'write-deposit') {
    openDepositModal(target.dataset.paperId || state.selectedPaperId || '')
  } else if (action === 'ask') sendAsk()
  else if (action === 'ask-preset') sendPreset(target.dataset.preset)
  else if (action === 'deposit-select') await selectDeposit(target.dataset.id)
  else if (action === 'deposit-edit') openDepositModal(state.deposits.selectedId)
  else if (action === 'deposit-copy') {
    const entry = (state.deposits.entries || []).find((item) => item.paperId === state.deposits.selectedId)
    copyText(entry && entry.shareDraft ? entry.shareDraft : state.deposits.markdown, '分享稿已复制')
  } else if (action === 'deposit-download') {
    const entry = (state.deposits.entries || []).find((item) => item.paperId === state.deposits.selectedId)
    downloadText((entry && entry.slug ? entry.slug : 'paper') + '.md', state.deposits.markdown || '')
  } else if (action === 'deposit-delete') await deleteDeposit(state.deposits.selectedId)
  else if (action === 'deposit-save') await saveDeposit()
  else if (action === 'deposit-close' || action === 'modal-backdrop') {
    if (action === 'modal-backdrop' && event.target !== target) return
    closeModal()
  } else if (action === 'reload-deposits') {
    await loadDeposits(true)
    renderDepositList()
  } else if (action === 'digest-generate') await generateDigest(target.dataset.period)
  else if (action === 'digest-select') await selectDigest(target.dataset.id)
  else if (action === 'digest-copy') copyText(state.digests.markdown, '汇总已复制')
  else if (action === 'digest-download') {
    const entry = (state.digests.entries || []).find((item) => item.id === state.digests.selectedId)
    downloadText((entry ? entry.id : 'digest') + '.md', state.digests.markdown || '')
  } else if (action === 'digest-delete') await deleteDigest()
})

document.addEventListener('input', (event) => {
  const el = event.target
  if (!el) return
  if (el.id === 'search-input') state.search.q = el.value
  else if (el.id === 'roadmap-search') {
    state.roadmap.query = el.value
    renderRoadmap()
  }
  else if (el.id === 'lib-search-input') {
    state.paperQuery = el.value
    renderLibraryList()
  } else if (el.dataset && el.dataset.depositField && state.modal && state.modal.form) {
    state.modal.form[el.dataset.depositField] = el.value
  }
})

document.addEventListener('change', (event) => {
  const el = event.target
  if (!el) return
  if (el.id === 'search-source') state.search.source = el.value
  else if (el.dataset && el.dataset.depositCheck && state.modal && state.modal.form) {
    state.modal.form[el.dataset.depositCheck] = Boolean(el.checked)
  } else if (el.id === 'deposit-paper-select' && state.modal) {
    state.modal.paperId = el.value
    const paper = state.papers.find((item) => item.id === el.value)
    state.modal.title = (paper && paper.title) || ''
  }
})

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter') return
  if (event.target && event.target.id === 'search-input') {
    event.preventDefault()
    void doSearch()
  } else if (event.target && event.target.id === 'ask-input') {
    event.preventDefault()
    sendAsk()
  } else if (event.target && event.target.tagName === 'TEXTAREA' && (event.ctrlKey || event.metaKey)) {
    if (state.modal && state.modal.type === 'deposit') {
      event.preventDefault()
      void saveDeposit()
    }
  }
})

/* ------------------------------------------------------------ 启动 */

async function boot() {
  installHostTheme()
  await loadLibrary()
  if (state.papers.length > 0) {
    state.view = 'read'
    state.selectedPaperId = state.papers[0].id
    await ensurePdfStatus(state.selectedPaperId)
    const st = state.pdfStatus[state.selectedPaperId]
    if (st && (st.mono || st.dual)) state.pdfKind = st.mono ? 'zh' : 'dual'
  }
  render()
  if (state.view === 'read' && state.selectedPaperId) {
    postReaderState(currentPaper())
    const st = state.pdfStatus[state.selectedPaperId]
    if (st && st.state === 'running') pollTranslate(state.selectedPaperId)
  }
}

void boot()
