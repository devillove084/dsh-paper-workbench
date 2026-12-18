/**
 * 双栏对照 PDF（左英右中，如 LLMZeroToHero / BabelDOC 产物）转换：
 *   - 用 PyMuPDF 拆出左半页 → 单栏英文 PDF（覆盖库内 paper.pdf，原文页可读、doc 模型干净）
 *   - 把右栏中文块按 页 + y/x 坐标 对齐到英文段落，写入工作台译文库
 * 这样工作台「对照」视图直接显示 英文段落 + 中文译文，无需 OCR 或重新翻译。
 */
import { promises as fsp } from 'node:fs'

import { getDoc, invalidateDocCache, titleHash } from './doc.js'
import { callTool, outline as pdfOutline } from './pdf.js'
import { getMeta, listPapers, mergeTrans, paperFile, resolvePdf, updateMeta } from './store.js'

export const DUAL_TAG = '已转对照'
const DUAL_MODEL = 'dual-pdf'
const CONTROL_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b-\u200f\u2060\ufeff]/g

function hasCjk(text) {
  return /[\u3400-\u9fff]/.test(String(text || ''))
}

function normTitle(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

/** 连接多行/多块文本：中文直接相连，两端都是 ASCII 字母数字时补空格。 */
function joinTexts(parts) {
  let text = ''
  for (const part of parts) {
    const clean = String(part || '')
      .split(/\r?\n/)
      .map((line) =>
        line
          .replace(CONTROL_RE, '')
          .replace(/<\/?[a-z]*style[^>]{0,60}>/gi, '')
          .replace(/<\/?样式[^>]{0,60}>/g, '')
          .replace(/\u00a0/g, ' ')
          .replace(/[ \t]+/g, ' ')
          .trim(),
      )
      .filter(Boolean)
      .reduce((acc, line) => {
        if (!acc) return line
        const asciiEnd = /[A-Za-z0-9]$/.test(acc)
        const asciiStart = /^[A-Za-z0-9]/.test(line)
        return acc + (asciiEnd && asciiStart ? ' ' : '') + line
      }, '')
    if (!clean) continue
    const asciiEnd = /[A-Za-z0-9]$/.test(text)
    const asciiStart = /^[A-Za-z0-9]/.test(clean)
    text += (text && asciiEnd && asciiStart ? ' ' : '') + clean
  }
  return text
}

export function isDualCandidate(meta) {
  const tags = Array.isArray(meta?.tags) ? meta.tags : []
  if (tags.includes(DUAL_TAG)) return false
  const source = String(meta?.originPath || meta?.srcPath || '').toLowerCase()
  return source.endsWith('.zh.dual.pdf') || source.endsWith('.dual.pdf')
}

/** 把右栏中文块对齐到英文段落（先看 y 重叠，再用 x 范围区分并排小块）。 */
export function matchParagraphTranslations(paragraphs, pages) {
  const used = new Map()
  const matched = new Map()
  for (const paragraph of paragraphs || []) {
    if (!paragraph || !paragraph.bbox || !paragraph.text) continue
    if (paragraph.kind === 'figure' || paragraph.kind === 'table') continue
    const page = Number(paragraph.page) || 1
    const blocks = pages[page - 1] || []
    let usedSet = used.get(page)
    if (!usedSet) used.set(page, (usedSet = new Set()))
    const [x0, y0, x1, y1] = paragraph.bbox
    const candidates = []
    blocks.forEach((block, index) => {
      if (usedSet.has(index)) return
      const height = Math.min(y1 - y0, block.y1 - block.y0)
      if (height <= 0) return
      const overlap = Math.min(y1, block.y1) - Math.max(y0, block.y0)
      const center = (block.y0 + block.y1) / 2
      const yOk = overlap / height >= 0.25 || (center >= y0 - 6 && center <= y1 + 6)
      if (!yOk) return
      const xOverlap = Math.min(x1, block.x1) - Math.max(x0, block.x0)
      const xRatio = xOverlap / Math.max(1, Math.min(x1 - x0, block.x1 - block.x0))
      candidates.push({ index, xRatio, y0: block.y0, x0: block.x0 })
    })
    const xAware = candidates.filter((item) => item.xRatio > 0.15)
    const hits = (xAware.length ? xAware : candidates)
      .sort((left, right) => left.y0 - right.y0 || left.x0 - right.x0)
      .map((item) => item.index)
    if (hits.length === 0) continue
    for (const index of hits) usedSet.add(index)
    const zh = joinTexts(hits.map((index) => blocks[index].text))
    // 没有中文的行（作者名、参考文献等未翻译内容）不写入译文，避免对照视图重复英文
    if (!zh || !hasCjk(zh)) continue
    const hash = String(paragraph.hash || '').toLowerCase()
    if (hash) matched.set(hash, zh)
  }
  return matched
}

/** 章节标题译文：key 形如 `t:<section.hash>`，与工作台对照视图的 data-zh 约定一致。 */
export function sectionTranslations(doc, paragraphs, matched) {
  const entries = {}
  for (const section of (doc && doc.sections) || []) {
    if (!section || section.synthetic) continue
    const target = normTitle(section.title)
    if (!target) continue
    const page = Number(section.page) || 1
    const candidates = []
    for (const paragraph of paragraphs || []) {
      if (!paragraph || !paragraph.text || !paragraph.bbox) continue
      const pPage = Number(paragraph.page) || 0
      if (pPage < page || pPage > page + 1) continue
      const raw = String(paragraph.text).trim()
      const numbered = /^\s*\d+(?:\.\d+)*\.?\s+/.test(raw)
      const stripped = normTitle(raw.replace(/^\s*\d+(?:\.\d+)*\.?\s+/, ''))
      if (
        !stripped ||
        !(stripped === target || stripped.includes(target) || target.includes(stripped))
      ) {
        continue
      }
      if (raw.length > Math.max(160, target.length * 3 + 40)) continue
      const score =
        (paragraph.kind === 'heading' ? -3 : 0) +
        (numbered ? -2 : 0) +
        (paragraph.section === section.id ? -1 : 0) +
        Math.abs(pPage - page)
      candidates.push({ paragraph, score })
    }
    candidates.sort(
      (left, right) =>
        left.score - right.score ||
        (left.paragraph.bbox?.[1] || 0) - (right.paragraph.bbox?.[1] || 0),
    )
    const hit = candidates[0]?.paragraph || null
    if (!hit) continue
    const zh = matched.get(String(hit.hash || '').toLowerCase())
    if (!zh) continue
    const key = 't:' + String(section.hash || titleHash(section.title || '')).toLowerCase()
    entries[key] = zh
  }
  return entries
}

/**
 * 处理一篇双栏 PDF：生成单栏 paper.pdf + 写入逐段译文。
 * 已是「已转对照」的论文默认跳过；force=true 时重跑。
 */
export async function processPaper(id, { force = false } = {}) {
  const safeId = String(id || '')
  if (!safeId) throw new Error('缺少论文 id')
  const meta = await getMeta(safeId)
  const tags = Array.isArray(meta.tags) ? meta.tags : []
  if (!force && tags.includes(DUAL_TAG)) {
    return { id: safeId, skipped: true, reason: '已转对照' }
  }
  const resolved = await resolvePdf(safeId)
  let sourcePath = resolved.path
  const splitPath = paperFile(safeId, 'paper.pdf')
  const original = String(meta.originPath || meta.srcPath || '')
  if (/\.dual\.pdf$/i.test(original)) {
    const exists = await fsp
      .stat(original)
      .then((stat) => stat.isFile() && stat.size > 0)
      .catch(() => false)
    if (exists) sourcePath = original
  } else if (sourcePath === splitPath) {
    const backupPath = paperFile(safeId, 'paper.dual.pdf')
    const exists = await fsp
      .stat(backupPath)
      .then((stat) => stat.isFile() && stat.size > 0)
      .catch(() => false)
    if (exists) sourcePath = backupPath
  }
  // 如果是库内副本本身（copy 模式）且尚未拆分，先留一份原双栏 PDF 备份
  let backup = false
  if (sourcePath === splitPath) {
    const backupPath = paperFile(safeId, 'paper.dual.pdf')
    const exists = await fsp
      .stat(backupPath)
      .then(() => true)
      .catch(() => false)
    if (!exists) {
      await fsp.copyFile(sourcePath, backupPath)
      backup = true
    }
  }
  const split = await callTool(
    'dual_split',
    { path: sourcePath, out: splitPath },
    { timeoutMs: 120000 },
  )
  if (!split || split.dual !== true) {
    return { id: safeId, skipped: true, reason: '不是左右双栏 PDF' }
  }
  await fsp
    .writeFile(
      paperFile(safeId, 'dual.json'),
      JSON.stringify(
        {
          version: 1,
          pageCount: Number(split.pageCount) || 0,
          pages: split.pages || [],
          at: new Date().toISOString(),
        },
        null,
        2,
      ) + '\n',
    )
    .catch(() => {})
  let outline = Array.isArray(meta.outline) ? meta.outline : []
  if (outline.length === 0) {
    try {
      const value = await pdfOutline(splitPath)
      outline = (value.items || []).map((item) => ({
        level: item.level,
        title: item.title,
        page: item.page,
      }))
    } catch {
      outline = []
    }
  }
  await updateMeta(safeId, {
    pageCount: Number(split.pageCount) || meta.pageCount || 0,
    tags: [...new Set([...tags, DUAL_TAG])],
    ...(outline.length > 0 ? { outline } : {}),
  })
  invalidateDocCache(safeId, { dropDoc: true })
  const built = await getDoc(safeId, { rebuild: true })
  const doc = built && built.doc ? built.doc : built
  const paragraphs = (doc && doc.paragraphs) || []
  const matched = matchParagraphTranslations(paragraphs, split.pages || [])
  const entries = {}
  for (const [hash, zh] of matched.entries()) entries[hash] = zh
  Object.assign(entries, sectionTranslations(doc || {}, paragraphs, matched))
  if (Object.keys(entries).length > 0) {
    await mergeTrans(safeId, { entries, target: 'zh', model: DUAL_MODEL })
  }
  return {
    id: safeId,
    processed: true,
    backup,
    pages: Number(split.pageCount) || 0,
    paragraphs: paragraphs.length,
    matched: matched.size,
    translations: Object.keys(entries).length,
  }
}

/** 读取/补齐右栏中文块缓存（dual.json）：优先现成缓存，其次从原始双栏 PDF 重抽（不重写 PDF）。 */
export async function ensureDualBlocks(id) {
  const safeId = String(id || '')
  const meta = await getMeta(safeId)
  const file = paperFile(safeId, 'dual.json')
  try {
    const parsed = JSON.parse(await fsp.readFile(file, 'utf8'))
    if (Array.isArray(parsed.pages) && parsed.pages.length) return parsed
  } catch {
    /* 需要重建 */
  }
  const candidates = []
  for (const candidate of [meta.originPath, meta.srcPath]) {
    if (candidate && /\.dual\.pdf$/i.test(String(candidate))) candidates.push(String(candidate))
  }
  candidates.push(paperFile(safeId, 'paper.dual.pdf'))
  for (const source of candidates) {
    const exists = await fsp
      .stat(source)
      .then((stat) => stat.isFile() && stat.size > 0)
      .catch(() => false)
    if (!exists) continue
    const split = await callTool(
      'dual_split',
      { path: source },
      { timeoutMs: 120000 },
    )
    if (split && split.dual === true) {
      const saved = {
        version: 1,
        pageCount: Number(split.pageCount) || 0,
        pages: split.pages || [],
        at: new Date().toISOString(),
      }
      await fsp.writeFile(file, JSON.stringify(saved, null, 2) + '\n').catch(() => {})
      return saved
    }
  }
  throw new Error('找不到原始双栏 PDF，无法重建中文块缓存')
}

/** 用已缓存的右栏中文块重建译文（含 outline 章节标题），不重拆 PDF。 */
export async function rederivePaper(id) {
  const safeId = String(id || '')
  if (!safeId) throw new Error('缺少论文 id')
  const meta = await getMeta(safeId)
  const blocks = await ensureDualBlocks(safeId)
  let outline = Array.isArray(meta.outline) ? meta.outline : []
  if (outline.length === 0) {
    try {
      const value = await pdfOutline(paperFile(safeId, 'paper.pdf'))
      outline = (value.items || []).map((item) => ({
        level: item.level,
        title: item.title,
        page: item.page,
      }))
      if (outline.length > 0) await updateMeta(safeId, { outline })
    } catch {
      /* 没有 outline 也能用启发式分节 */
    }
  }
  invalidateDocCache(safeId, { dropDoc: true })
  const built = await getDoc(safeId, { rebuild: true })
  const doc = built && built.doc ? built.doc : built
  const paragraphs = (doc && doc.paragraphs) || []
  const matched = matchParagraphTranslations(paragraphs, blocks.pages || [])
  const entries = {}
  for (const [hash, zh] of matched.entries()) entries[hash] = zh
  Object.assign(entries, sectionTranslations(doc || {}, paragraphs, matched))
  if (Object.keys(entries).length > 0) {
    await mergeTrans(safeId, { entries, target: 'zh', model: DUAL_MODEL })
  }
  return {
    id: safeId,
    paragraphs: paragraphs.length,
    matched: matched.size,
    translations: Object.keys(entries).length,
  }
}

/** 批量处理：ids 指定论文；否则处理所有疑似双栏（*.zh.dual.pdf）且未转对照的论文。 */
export async function processMany({ ids, all = false, force = false, limit = 0 } = {}) {
  const papers = await listPapers()
  const wanted = Array.isArray(ids) && ids.length > 0 ? new Set(ids.map(String)) : null
  let targets = papers
  if (wanted) targets = papers.filter((paper) => wanted.has(paper.id))
  else targets = papers.filter((paper) => force || (all ? true : isDualCandidate(paper)))
  if (limit > 0) targets = targets.slice(0, limit)
  const result = { total: targets.length, processed: 0, skipped: 0, failed: [], items: [] }
  for (const paper of targets) {
    try {
      const value = await processPaper(paper.id, { force })
      if (value.processed) result.processed += 1
      else result.skipped += 1
      result.items.push(value)
    } catch (error) {
      result.failed.push({
        id: paper.id,
        error: error && error.message ? error.message : String(error),
      })
    }
  }
  return result
}
