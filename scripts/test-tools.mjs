#!/usr/bin/env node
/**
 * 工具层测试：不启动 DSH，直接 import createApi() + createTools() 调用 10 个工具，
 * 验证 agent 真正会拿到的返回值（而不只是 HTTP 接口）。
 *
 *   node scripts/test-tools.mjs
 * 会隔离在临时目录（DSH_PAPER_WORKBENCH_DATA）运行，若无本地样例 PDF 则自动生成合成 PDF。
 */
import { execFileSync } from 'node:child_process'
import fs, { promises as fsp } from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'

const ownTmp = !process.env.DSH_PAPER_WORKBENCH_DATA
const tmpRoot = ownTmp
  ? fs.mkdtempSync(path.join(os.tmpdir(), 'pb-tools-test-'))
  : process.env.DSH_PAPER_WORKBENCH_DATA
if (ownTmp) process.env.DSH_PAPER_WORKBENCH_DATA = tmpRoot

const { createApi } = await import('../lib/index.js')
const { createTools, parsePages, registerTools } = await import('../lib/tools.js')
const { findPython } = await import('../lib/pdf.js')

const api = createApi()
const tools = new Map(createTools(api).map((tool) => [tool.name, tool]))
const LOCAL_SAMPLE = 'G:\\笔记\\LLM知识体系论文\\加速训练\\FlashAttention.pdf'

async function resolveSamplePdf() {
  if (process.env.PB_FORCE_SYNTH_SAMPLE !== '1' && fs.existsSync(LOCAL_SAMPLE)) return { path: LOCAL_SAMPLE, synthetic: false }
  const py = await findPython()
  if (!py || !py.python) throw new Error('CI / 离线样例生成需要可用的 Python + PyMuPDF')
  const outPdf = path.join(tmpRoot, 'FlashAttention-synth.pdf')
  const pyScript = [
    'import fitz, sys',
    'doc = fitz.open()',
    'p1 = doc.new_page()',
    'p1.insert_text((72, 72), "FlashAttention: Fast and Memory-Efficient Exact Attention", fontsize=16)',
    'p1.insert_text((72, 110), "1 Introduction", fontsize=13)',
    'p1.insert_text((72, 138), "We propose FlashAttention, an IO-aware exact attention algorithm that tiles Q, K, V matrices in SRAM.", fontsize=10.5)',
    'p2 = doc.new_page()',
    'p2.insert_text((72, 72), "2 Method", fontsize=13)',
    'p2.insert_text((72, 100), "As illustrated in Figure 1, tiling avoids reading and writing the N x N attention matrix to HBM.", fontsize=10.5)',
    'p2.insert_text((72, 130), "Figure 1: Tiled attention block diagram across SRAM and HBM.", fontsize=9.5)',
    'doc.save(sys.argv[1])',
  ].join('\n')
  execFileSync(py.python, ['-c', pyScript, outPdf], { stdio: 'pipe' })
  return { path: outPdf, synthetic: true }
}

let pass = 0
let fail = 0

function check(name, ok, detail) {
  if (ok) {
    pass += 1
    console.log('PASS  ' + name + (detail ? '  ' + detail : ''))
  } else {
    fail += 1
    console.log('FAIL  ' + name + (detail ? '  ' + detail : ''))
  }
}

async function call(name, args) {
  const tool = tools.get(name)
  if (!tool) throw new Error('没有这个工具：' + name)
  return tool.execute(args || {}, {})
}

function body(result) {
  return result && typeof result.text === 'string' ? result.text : ''
}

async function checkReadPages() {
  const store = await import('../lib/store.js')
  const py = await findPython()
  const layouts = ['native-scan', 'scan-native', 'native-native', 'scan-scan']
  execFileSync(py.python, ['-c', [
    'import fitz, os, sys',
    'for layout in sys.argv[2:]:',
    '    doc = fitz.open()',
    '    for n, kind in enumerate(layout.split("-"), 1):',
    '        page = doc.new_page()',
    '        page.insert_text((72, 150), f"COMPLETE BODY OF PAGE {n}.")',
    '        if kind == "scan":',
    '            image = page.get_pixmap().tobytes("png")',
    '            doc.delete_page(-1)',
    '            page = doc.new_page()',
    '            page.insert_image(page.rect, stream=image)',
    '    doc.save(os.path.join(sys.argv[1], layout + ".pdf"))',
  ].join('\n'), tmpRoot, ...layouts], { stdio: 'pipe' })

  const ocrCalls = []
  const read = createTools({
    'library.get': api['library.get'],
    'pdf.text': api['pdf.text'],
    'ocr.text': (args) => {
      ocrCalls.push(args.pages)
      return api['ocr.text'](args)
    },
  }).find(tool => tool.name === 'paper_read')
  for (const layout of layouts) {
    const id = 'p-' + layout
    const srcPath = path.join(tmpRoot, layout + '.pdf')
    const pdf = await fsp.readFile(srcPath)
    await store.addPaper({ id, srcPath, title: layout, pageCount: 2 })
    const kinds = layout.split('-')
    const scanned = n => kinds[n - 1] === 'scan'
    const marker = n => `COMPLETE BODY OF PAGE ${n}.`
    const section = n => `### [p.${n}](/paper-workbench/app?paper=${id}&page=${n})\n${marker(n)}`
    if (layout === 'native-scan') {
      const partial = await read.execute({ id, pages: 'all' })
      check('paper_read 缺少 OCR 时仅列已读页并明确缺口', !partial.isError && partial.text.includes('本次读取 1\n') &&
        partial.text.includes(section(1)) && partial.text.includes('第 2 页缺少正文') && !partial.text.includes('[p.2]'))
    }
    // 缓存故意逆序，并给有文本层的页提供不同正文，验证按页号合并和原生优先级。
    const ocr = [2, 1].map(n => `## p.${n}\n${scanned(n) ? marker(n) : 'OCR ALTERNATE'}`).join('\n\n')
    await store.writeOcr(id, ocr)
    await store.writeOcrJob(id, { state: 'done', pages: 2, totalPages: 2 })
    const job = await fsp.readFile(store.paperFile(id, 'ocr.json'))
    for (const pages of ['1', '2', '1-2', 'all', undefined]) {
      const label = `paper_read ${layout} ${pages || 'default'}`
      const wanted = pages === '1' || pages === '2' ? [Number(pages)] : [1, 2]
      const fallback = wanted.filter(scanned)
      ocrCalls.length = 0
      const result = await read.execute(pages === undefined ? { id } : { id, pages })
      const [header, source = ''] = result.text.split('\n')
      const expectedBody = wanted.map(section).join('\n\n')
      check(label + ' 完整正文、顺序和引用', result.isError === false &&
        result.text.slice(result.text.indexOf('\n\n') + 2) === expectedBody, header)
      check(label + ' 只查询缺失页的缓存', JSON.stringify(ocrCalls) === JSON.stringify(fallback.length ? [fallback] : []), JSON.stringify(ocrCalls))
      const native = wanted.filter(n => !scanned(n))
      const mixed = native.length > 0 && fallback.length > 0
      check(label + ' 已读页和来源', header.endsWith('本次读取 ' + wanted.join(',')) &&
        source.includes('PDF 文本层') === (native.length > 0) && source.includes('OCR') === (fallback.length > 0) &&
        (!mixed || source === `来源：PDF 文本层（第 ${native[0]} 页）、OCR 文本（第 ${fallback[0]} 页）`), source)
    }
    check(`paper_read ${layout} 保留 PDF、OCR 和任务记录`, pdf.equals(await fsp.readFile(srcPath)) &&
      ocr === await store.readOcr(id) && job.equals(await fsp.readFile(store.paperFile(id, 'ocr.json'))))
    if (layout === 'scan-scan') {
      await store.writeOcr(id, '## p.1\n  \n## p.2\n' + marker(2))
      const partial = await read.execute({ id })
      check('paper_read 忽略空白 OCR 并保留后页', partial.text.includes('本次读取 2\n') && partial.text.includes('第 1 页缺少正文') &&
        !partial.text.includes('[p.1]') && partial.text.includes(section(2)))
      const empty = await read.execute({ id, pages: '1' })
      check('paper_read 全部缺失时提示 OCR 且不虚报来源', empty.text.includes('第 1 页缺少正文') && empty.text.includes('paper_ocr') &&
        !empty.text.includes('本次读取 1') && !empty.text.includes('来源：'))
    }
  }
}

async function checkDocPageLimit() {
  const store = await import('../lib/store.js')
  const py = await findPython()
  const pdfPath = path.join(tmpRoot, 'page-limit-synth.pdf')
  execFileSync(py.python, ['-c', [
    'import fitz, sys',
    'doc = fitz.open()',
    'for n in range(1, 202):',
    '    page = doc.new_page()',
    '    page.insert_text((72, 138), "LIMIT REGRESSION CONTENT PAGE " + str(n) + ".", fontsize=10.5)',
    'doc.save(sys.argv[1])',
  ].join('\n'), pdfPath], { stdio: 'pipe' })

  for (const fallback of [false, true]) {
    const id = fallback ? 'p-limit-build' : 'p-limit-get'
    const source = path.join(tmpRoot, id + '.pdf')
    await fsp.copyFile(pdfPath, source)
    await store.addPaper({ id, srcPath: source, title: 'Synthetic page limit', pageCount: 201 })
    const contentCalls = []
    const docTool = createTools({
      ...api,
      'doc.get': async (args) => {
        contentCalls.push('doc.get')
        if (fallback && contentCalls.length === 1) throw new Error('Synthetic missing document')
        return api['doc.get'](args)
      },
      'doc.build': async (args) => {
        contentCalls.push('doc.build')
        return api['doc.build'](args)
      },
    }).find((tool) => tool.name === 'paper_doc')
    const label = fallback ? 'doc.build 回退' : '冷 doc.get'
    const rejected = await docTool.execute({ id, pages: '1-100,51-201' })
    check('paper_doc ' + label + ' 拒绝 201 个唯一页', rejected.isError === true && /200.*本次未读取任何页/.test(body(rejected)))
    check('paper_doc ' + label + ' 超限前不获取或构建正文', contentCalls.length === 0, JSON.stringify(contentCalls))
    const cached = await store.readTextCache(id)
    check('paper_doc ' + label + ' 超限不写正文缓存', !cached || !cached.pages?.length, 'cachedPages=' + (cached?.pages?.length || 0))

    const positive = await docTool.execute({ id, pages: '1-2' })
    check('paper_doc ' + label + ' 合法范围可正常读取', positive.isError === false && body(positive).includes('CONTENT PAGE 1.') && body(positive).includes('[p.2]') && !body(positive).includes('[p.3]'))
    const boundary = await docTool.execute({ id, pages: '1-100,51-200,200', maxChars: 160000 })
    check('paper_doc ' + label + ' 去重后 200 页仍可读取', boundary.isError === false && body(boundary).includes('[p.200]') && !body(boundary).includes('[p.201]'))
  }

  for (const pages of ['all', '1-201']) {
    const result = await call('paper_read', { id: 'p-limit-get', pages })
    check('paper_read 拒绝超限 ' + pages, result.isError && /200.*本次未读取任何页/.test(result.text))
  }
  const read = await call('paper_read', { id: 'p-limit-get', pages: '1-100,51-200,200' })
  check('paper_read 去重后 200 页仍可读取', !read.isError && read.text.includes('[p.200]') && !read.text.includes('[p.201]'))

  const doc = {
    pdf: { pages: 2 },
    sections: [{ id: 's1', page: 1, title: 'Synthetic section' }],
    paragraphs: [{ section: 's1', page: 1, text: 'STRUCTURE PAGE COUNT FALLBACK' }],
  }
  const fallbackTool = createTools({
    'library.get': async () => ({ meta: { title: 'Synthetic structure', pageCount: 0 } }),
    'doc.get': async () => ({ doc }),
  }).find((tool) => tool.name === 'paper_doc')
  const all = await fallbackTool.execute({ id: 'p-structure', pages: ' ALL ' })
  check('paper_doc all 保留文档页数回退', all.isError === false && body(all).includes('STRUCTURE PAGE COUNT FALLBACK'))
}

async function checkNotesRequiredText() {
  const store = await import('../lib/store.js')
  const id = 'p-notes-required-text'
  await store.addPaper({ id, title: 'Synthetic notes validation', pageCount: 2 })
  const region = { page: 1, text: '', note: '区域批注', rects: [{ x: 10, y: 20, width: 30, height: 40 }], color: 'note' }
  const seed = { highlights: [region], updatedAt: '2000-01-01T00:00:00.000Z' }
  let saves = 0
  const registered = new Map()
  const disposers = registerTools({ tools: { register(tool) {
    registered.set(tool.name, tool)
    return () => registered.delete(tool.name)
  } } }, { ...api, 'notes.save': async (args) => { saves++; return api['notes.save'](args) } })
  const tool = registered.get('paper_notes')
  const file = store.paperFile(id, 'notes.json')
  try {
    check('paper_notes 注册 schema 保留操作级可选 text', tool.parameters.required.join(',') === 'id' && tool.parameters.properties.text.type === 'string')
    for (const [label, args] of [
      ['漏传', {}], ['空串', { text: '' }], ['仅备注', { note: '不能替代正文' }],
      ['undefined', { text: undefined }], ['null', { text: null }], ['零', { text: 0 }],
      ['数字', { text: 42 }], ['布尔', { text: false }], ['对象', { text: {} }], ['数组', { text: ['quote'] }],
    ]) {
      await store.writeNotes(id, seed)
      const before = await fsp.readFile(file)
      const beforeStat = await fsp.stat(file, { bigint: true })
      saves = 0
      const result = await tool.execute({ id, action: 'add', ...args })
      check('paper_notes add 拒绝' + label, result.isError === true && /add.*text/.test(body(result)), JSON.stringify(result))
      check('paper_notes add ' + label + ' 不调用保存', saves === 0, 'saves=' + saves)
      const after = await api['notes.get']({ id })
      const afterStat = await fsp.stat(file, { bigint: true })
      check('paper_notes add ' + label + ' 字节/内容/更新时间不变', before.equals(await fsp.readFile(file)) && JSON.stringify(after) === JSON.stringify(seed) && beforeStat.mtimeNs === afterStat.mtimeNs)
    }
    await store.writeNotes(id, seed)
    for (const [label, text, note] of [
      ['有效正文', '  中文摘录\n公式 x = y  ', '保留备注'],
      ['省略备注', 'SECOND QUOTE', undefined],
      ['空白串现行契约', ' \t\n', undefined],
    ]) {
      const before = await api['notes.get']({ id })
      saves = 0
      const result = await tool.execute({ id, action: 'add', text, page: 2, ...(note === undefined ? {} : { note }) })
      const after = await api['notes.get']({ id })
      const added = after.highlights.at(-1)
      check('paper_notes add ' + label + ' 正常追加且保留原字面值', result.isError === false && saves === 1 && added.text === text && added.note === (note || '') && added.page === 2 && JSON.stringify(after.highlights.slice(0, -1)) === JSON.stringify(before.highlights))
    }
    const notes = await api['notes.get']({ id })
    check('notes.save 仍允许无正文区域标注', JSON.stringify(notes.highlights[0]) === JSON.stringify(region))
    for (const action of [undefined, 'list', 'list_annotations', 'list_study_notes']) {
      const result = await tool.execute({ id, ...(action ? { action } : {}) })
      check('paper_notes ' + (action || '默认 list') + ' 无需 text', result.isError === false)
    }
    const saved = await tool.execute({ id, action: 'save_study_note', title: '独立研读笔记', markdown: '- 无需 add 正文' })
    const study = await api['studyNotes.list']({ id })
    check('paper_notes save_study_note 无需 text', saved.isError === false && study.studyNotes.length === 1)
    const deleted = await tool.execute({ id, action: 'delete_study_note', noteId: study.studyNotes[0].id })
    check('paper_notes delete_study_note 无需 text', deleted.isError === false && (await api['studyNotes.list']({ id })).studyNotes.length === 0)
    const missingId = await tool.execute({ id, action: 'delete_study_note' })
    const unknown = await tool.execute({ id, action: 'unknown' })
    check('paper_notes 保留其他 action 错误', missingId.isError === true && /noteId/.test(body(missingId)) && unknown.isError === true && /未知 action/.test(body(unknown)))
  } finally {
    for (const dispose of disposers) dispose()
  }
}

async function checkNetworkProxyPassthrough() {
  const store = await import('../lib/store.js')
  const netMod = await import('../lib/net.js')
  const prevDisableSys = process.env.PB_DISABLE_SYSTEM_PROXY
  process.env.PB_DISABLE_SYSTEM_PROXY = '1'
  const prevConfig = await store.getConfig()

  const httpRequests = []
  const connectTargets = []
  const synthPdf = Buffer.from('%PDF-1.4\n% proxy-test-pdf\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n', 'latin1')
  const proxyServer = http.createServer((req, res) => {
    httpRequests.push(req.url)
    if (String(req.url || '').includes('proxy-pass-test.invalid/paper.pdf')) {
      res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Length': String(synthPdf.length) })
      res.end(synthPdf)
      return
    }
    res.writeHead(404)
    res.end('not found')
  })
  proxyServer.on('connect', (req, clientSocket) => {
    connectTargets.push(req.url)
    clientSocket.end('HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\n\r\n')
  })
  await new Promise((resolve) => proxyServer.listen(0, '127.0.0.1', resolve))

  try {
    const proxyPort = proxyServer.address().port
    await store.setConfig({
      network: { mode: 'custom', proxyUrl: `http://127.0.0.1:${proxyPort}` },
    })
    // 强制默认 getter 返回 direct：若 search.import 或 paper_import 未显式传 networkConfig，则不会走自定义代理
    netMod.setDefaultNetworkConfigGetter(() => ({ mode: 'direct' }))

    const imported = await api['search.import']({
      item: {
        title: 'Proxied Download Paper',
        pdfUrl: 'http://proxy-pass-test.invalid/paper.pdf',
        year: '2026',
      },
      topic: '代理回归测试',
    })
    check(
      'search.import 显式透传 networkConfig 走自定义代理下载 PDF',
      Boolean(imported && imported.meta && imported.meta.id) &&
        httpRequests.some((u) => String(u).includes('proxy-pass-test.invalid/paper.pdf')),
      JSON.stringify(httpRequests),
    )

    const byArxiv = await call('paper_import', { arxivId: '2307.08691', topic: '代理回归测试' })
    check(
      'paper_import(arxivId) 显式透传 networkConfig 经自定义代理访问 arXiv',
      byArxiv.isError === true && connectTargets.some((t) => String(t).startsWith('export.arxiv.org:')),
      JSON.stringify(connectTargets),
    )

    const byDoi = await call('paper_import', { doi: '10.48550/arXiv.2307.08691', topic: '代理回归测试' })
    check(
      'paper_import(doi) 显式透传 networkConfig 经自定义代理访问 OpenAlex',
      byDoi.isError === true && connectTargets.some((t) => String(t).startsWith('api.openalex.org:')),
      JSON.stringify(connectTargets),
    )
  } finally {
    netMod.setDefaultNetworkConfigGetter(async () => {
      try {
        const cfg = await store.getConfig()
        return cfg && cfg.network ? cfg.network : null
      } catch {
        return null
      }
    })
    await store.setConfig({ network: prevConfig && prevConfig.network ? prevConfig.network : { mode: 'auto', proxyUrl: '' } }).catch(() => {})
    if (prevDisableSys === undefined) delete process.env.PB_DISABLE_SYSTEM_PROXY
    else process.env.PB_DISABLE_SYSTEM_PROXY = prevDisableSys
    await new Promise((resolve) => proxyServer.close(resolve))
  }
}

async function main() {
  await checkNotesRequiredText()
  await checkReadPages()
  await checkDocPageLimit()
  await checkNetworkProxyPassthrough()
  const sampleInfo = await resolveSamplePdf()
  const SAMPLE = sampleInfo.path
  check(
    '注册了 13 个工具',
    tools.size === 13 &&
      tools.has('paper_doc') &&
      tools.has('paper_explain') &&
      tools.has('paper_citations') &&
      tools.has('paper_search_library') &&
      tools.has('paper_citation_graph'),
    [...tools.keys()].join(', '),
  )
  check('parsePages "1-3,5"', JSON.stringify(parsePages('1-3,5', 10)) === '[1,2,3,5]')
  check('parsePages all 上限', parsePages('all', 10).length === 10)

  const imported = await call('paper_import', { path: SAMPLE, topic: '加速训练' })
  check('paper_import 按路径入库', imported.isError === false && body(imported).includes('"id"'), body(imported).split('\n')[0])
  const id = JSON.parse(body(imported)).id

  const list = await call('paper_library', { action: 'list' })
  check('paper_library 列表', list.isError === false && JSON.parse(body(list)).papers.some((p) => p.id === id))

  const meta = await call('paper_read', { id, mode: 'meta' })
  check('paper_read meta', body(meta).includes('"pageCount"'), 'pageCount=' + JSON.parse(body(meta)).pageCount)

  const text = await call('paper_read', { id, pages: '1-1' })
  check('paper_read 文本', text.isError === false && body(text).includes('FlashAttention'), body(text).split('\n')[0])

  const outline = await call('paper_read', { id, mode: 'outline' })
  check('paper_read 目录', outline.isError === false && body(outline).includes('p.1'))

  const bad = await call('paper_read', { id: 'no-such-paper-000' })
  check('错误 id 返回 isError', bad.isError === true && body(bad).includes('失败'))

  const docText = await call('paper_doc', { id, maxChars: 4000 })
  const docBody = body(docText)
  check(
    'paper_doc 返回按节的段落文本',
    docText.isError === false && docBody.includes('节清单') && docBody.includes('[p.'),
    docBody.split('\n')[0],
  )

  const explained = await call('paper_explain', { id, mode: 'paper' })
  const explainBody = body(explained)
  check(
    'paper_explain 返回整篇上下文与引用格式',
    explained.isError === false && explainBody.includes('FlashAttention') && explainBody.includes('[p.') && explainBody.includes('[R0'),
  )

  if (!sampleInfo.synthetic) {
    const online = await call('paper_search_online', { query: 'prompt tuning', limit: 3 })
    check('paper_search_online', online.isError === false && JSON.parse(body(online)).items.length > 0)
  } else {
    console.log('PASS  跳过外网 paper_search_online（CI 合成样本模式）')
    pass += 1
  }

  const notes = await call('paper_notes', { id, action: 'add', text: '工具测试高亮', page: 2, note: '' })
  check('paper_notes 追加高亮', notes.isError === false && body(notes).includes('已保存'))
  const studySaved = await call('paper_notes', { id, action: 'save_study_note', title: '工具测试精读', page: 1, markdown: '- 测试研读摘要' })
  check('paper_notes 保存研读笔记', studySaved.isError === false && body(studySaved).includes('"total": 1'))
  const notesList = await call('paper_notes', { id, action: 'list' })
  check('paper_notes 读回', body(notesList).includes('工具测试高亮'))

  const cited = await call('paper_citations', { id, format: 'bibtex' })
  const citedObj = JSON.parse(body(cited) || '{}')
  check('paper_citations 导出 BibTeX', cited.isError === false && citedObj.format === 'bibtex' && citedObj.count === 1 && /@/.test(citedObj.text || ''))

  const searched = await call('paper_search_library', { query: '测试研读摘要', scope: 'notes' })
  const searchedObj = JSON.parse(body(searched) || '{}')
  check(
    'paper_search_library 命中研读笔记并带 citationRef',
    searched.isError === false && searchedObj.total >= 1 && Array.isArray(searchedObj.hits) && /\[.+\s\/\sp\.\d+/.test(searchedObj.hits[0]?.citationRef || ''),
  )

  const graphTool = createTools({
    ...api,
    'graph.build': async (gArgs) => ({
      rootId: 'W1',
      rootTitle: 'FlashAttention',
      nodes: [{ id: 'W1', title: 'FlashAttention', inLibrary: true, paperId: gArgs.id }],
      edges: [],
      truncated: false,
      cached: false,
    }),
  }).find((tool) => tool.name === 'paper_citation_graph')
  const graphed = await graphTool.execute({ id, depth: 1, maxNodes: 10 }, {})
  check('paper_citation_graph 返回引文图谱', graphed.isError === false && JSON.parse(body(graphed)).rootId === 'W1')

  const translated = await call('paper_translate', { id, page: 1, markdown: '这是第 1 页的中文译文（工具测试）。', mode: 'replace' })
  check('paper_translate 写入', translated.isError === false && body(translated).includes('p.1'))

  const vault = await call('paper_obsidian', { action: 'status' })
  if (body(vault).includes('"ok": true')) {
    check('paper_obsidian 状态', vault.isError === false)
    const search = await call('paper_obsidian', { action: 'search', query: 'FlashAttention' })
    check('paper_obsidian 检索', search.isError === false && JSON.parse(body(search)).hits.length > 0)
  } else {
    console.log('SKIP  paper_obsidian 状态与检索（当前环境未配置 Obsidian vault）')
  }

  console.log('')
  console.log('结果：PASS ' + pass + ' / FAIL ' + fail)
  if (fail > 0) process.exitCode = 1
}

main()
  .catch((error) => {
    console.error('工具测试异常：' + (error && error.stack ? error.stack : error))
    process.exitCode = 1
  })
  .finally(async () => {
    const store = await import('../lib/store.js').catch(() => null)
    const rag = await import('../lib/rag.js').catch(() => null)
    if (rag && typeof rag.closeRagIndex === 'function') rag.closeRagIndex()
    if (store && typeof store.closeDb === 'function') await store.closeDb().catch(() => {})
    if (ownTmp) await fsp.rm(tmpRoot, { recursive: true, force: true }).catch(() => {})
  })
