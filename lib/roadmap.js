/**
 * LLMZeroToHero 论文路线：解析仓库 README + translated 目录，生成路线清单，
 * 并与本地文献库的阅读状态对齐；支持按阶段/单篇一键入库（link 模式，不复制 PDF）。
 */
import { promises as fsp } from 'node:fs'
import path from 'node:path'

import { DATA_ROOT, addPaper, listPapers, readJson, writeJsonAtomic } from './store.js'

export const ROADMAP_DIR = path.join(DATA_ROOT, 'roadmap')
export const MANIFEST_FILE = path.join(ROADMAP_DIR, 'llm-zero-to-hero.json')
export const REPO_URL = 'https://github.com/devillove084/LLMZeroToHero'
export const DEFAULT_REPO_DIR =
  process.env.DSH_LLM_ZERO_TO_HERO_DIR || '/root/study/learning/llm-zero-to-hero'

const NON_ARXIV_URLS = {
  d016c04c: 'https://www.usenix.org/conference/osdi22/presentation/yu',
}

const STAGE_RE =
  /<details[^>]*>\s*<summary><b>阶段\s*(\d+)\s*·\s*(.*?)<\/b>[\s\S]*?<code>([^<]+)<\/code>[\s\S]*?(\d+)\s*篇<\/summary>([\s\S]*?)<\/details>/g
const ROW_RE = /^\|\s*(\d+)\s*\|\s*(★)?\s*`([^`]+)`\s*\|\s*(.*?)\s*\|\s*(.*?)\s*\|\s*$/gm
const ARXIV_RE = /^\d{4}\.\d{4,5}(?:v\d+)?$/

function cleanTitle(raw) {
  return String(raw || '').replace(/[_\s]+/g, ' ').trim()
}

function titleFromFilename(name) {
  const base = String(name)
    .replace(/\.zh\.dual\.pdf$/i, '')
    .replace(/\.pdf$/i, '')
  const separator = base.indexOf('__')
  if (separator < 0) return { id: base.trim(), title: cleanTitle(base) }
  return {
    id: base.slice(0, separator).trim(),
    title: cleanTitle(base.slice(separator + 2)),
  }
}

function arxivOf(key) {
  return ARXIV_RE.test(String(key || '')) ? String(key) : ''
}

function yearOf(arxivId) {
  if (!arxivId) return ''
  const yy = Number(String(arxivId).slice(0, 2))
  return Number.isFinite(yy) ? String(2000 + yy) : ''
}

function arxivKey(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/v\d+$/, '')
}

function paperUrlOf(paper, fallback = '') {
  if (!paper) return fallback
  if (paper.url) return String(paper.url)
  if (paper.arxivId) return `https://arxiv.org/abs/${paper.arxivId}`
  if (NON_ARXIV_URLS[paper.key]) return NON_ARXIV_URLS[paper.key]
  return fallback
}

function normalizeTitle(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, ' ')
    .trim()
}

async function scanTranslated(root) {
  const translated = path.join(root, 'translated')
  const categories = new Map()
  let entries = []
  try {
    entries = await fsp.readdir(translated, { withFileTypes: true })
  } catch {
    return categories
  }
  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    const categoryId = entry.name
    const dir = path.join(translated, categoryId)
    let files = []
    try {
      files = await fsp.readdir(dir, { withFileTypes: true })
    } catch {
      continue
    }
    const items = []
    for (const file of files) {
      if (!file.isFile() || !file.name.toLowerCase().endsWith('.pdf')) continue
      const { id, title } = titleFromFilename(file.name)
      if (!id) continue
      let bytes = 0
      try {
        bytes = (await fsp.stat(path.join(dir, file.name))).size
      } catch {
        bytes = 0
      }
      items.push({
        id,
        title,
        file: path.posix.join('translated', categoryId, file.name),
        category: categoryId,
        bytes,
      })
    }
    items.sort((left, right) => left.id.localeCompare(right.id))
    categories.set(categoryId, items)
  }
  return categories
}

/** 从 README 的 11 个阶段 + translated 目录重建完整清单（含未列入精读表的目录补充论文）。 */
export async function buildManifest({ root = DEFAULT_REPO_DIR } = {}) {
  const repoRoot = path.resolve(String(root || DEFAULT_REPO_DIR))
  const readme = await fsp.readFile(path.join(repoRoot, 'README.md'), 'utf8')
  const filesByCategory = await scanTranslated(repoRoot)
  const fileById = new Map()
  for (const files of filesByCategory.values()) {
    for (const file of files) {
      if (!fileById.has(file.id)) fileById.set(file.id, file)
    }
  }
  const stageBlocks = [...readme.matchAll(STAGE_RE)]
  const listedIds = new Set()
  for (const match of stageBlocks) {
    for (const row of String(match[5] || '').matchAll(ROW_RE)) listedIds.add(row[3])
  }
  const stages = []
  let total = 0
  let listedTotal = 0
  let mustReadTotal = 0

  for (const match of stageBlocks) {
    const [, indexText, shortTitle, categoryRaw, , body] = match
    const index = Number(indexText)
    const categoryId = String(categoryRaw || '')
      .replace(/\/+$/, '')
      .trim()
    const short = String(shortTitle || '').trim()
    const files = filesByCategory.get(categoryId) || []
    const papers = []
    for (const row of body.matchAll(ROW_RE)) {
      const [, order, star, id, title, guide] = row
      const file = fileById.get(id)
      const arxivId = arxivOf(id)
      papers.push({
        key: id,
        order: Number(order),
        arxivId,
        url: paperUrlOf({ key: id, arxivId }),
        title: String(title || file?.title || id).trim(),
        guide: String(guide || '').trim(),
        mustRead: Boolean(star),
        listed: true,
        file: file ? file.file : '',
        bytes: file ? file.bytes : 0,
      })
      total += 1
      listedTotal += 1
      if (star) mustReadTotal += 1
    }
    for (const file of files) {
      if (listedIds.has(file.id)) continue
      const arxivId = arxivOf(file.id)
      papers.push({
        key: file.id,
        order: papers.length + 1,
        arxivId,
        url: paperUrlOf({ key: file.id, arxivId }),
        title: file.title || file.id,
        guide: '',
        mustRead: false,
        listed: false,
        file: file.file,
        bytes: file.bytes,
      })
      total += 1
    }
    stages.push({
      id: `stage-${index}`,
      index,
      title: `阶段 ${index} · ${short}`,
      shortTitle: short,
      categoryId,
      count: papers.length,
      listedCount: papers.filter((paper) => paper.listed).length,
      mustReadCount: papers.filter((paper) => paper.mustRead).length,
      papers,
    })
  }

  for (const [categoryId, files] of filesByCategory.entries()) {
    if (stages.some((stage) => stage.categoryId === categoryId)) continue
    const papers = files.map((file, position) => {
      const arxivId = arxivOf(file.id)
      return {
        key: file.id,
        order: position + 1,
        arxivId,
        url: paperUrlOf({ key: file.id, arxivId }),
        title: file.title || file.id,
        guide: '',
        mustRead: false,
        listed: false,
        file: file.file,
        bytes: file.bytes,
      }
    })
    total += papers.length
    stages.push({
      id: `stage-extra-${categoryId}`,
      index: 900 + stages.length,
      title: `补充 · ${categoryId}`,
      shortTitle: categoryId,
      categoryId,
      count: papers.length,
      listedCount: 0,
      mustReadCount: 0,
      papers,
    })
  }

  stages.sort((left, right) => left.index - right.index)
  return {
    version: 1,
    id: 'llm-zero-to-hero',
    title: 'LLMZeroToHero · AI Infra 论文路线',
    subtitle: '按论文把大模型的技术脉络完整重看一遍 · 中英对照',
    source: REPO_URL,
    root: repoRoot,
    generatedAt: new Date().toISOString(),
    total,
    listedTotal,
    mustReadTotal,
    stages,
    categories: stages.map((stage) => ({
      id: stage.categoryId,
      name: stage.shortTitle,
      count: stage.count,
    })),
  }
}

export async function readManifest() {
  return readJson(MANIFEST_FILE, null)
}

export async function syncManifest(args = {}) {
  const existing = await readManifest()
  const root = String(args.root || existing?.root || DEFAULT_REPO_DIR)
  const manifest = await buildManifest({ root })
  await writeJsonAtomic(MANIFEST_FILE, manifest)
  return {
    available: true,
    total: manifest.total,
    listed: manifest.listedTotal,
    mustRead: manifest.mustReadTotal,
    stages: manifest.stages.length,
    root: manifest.root,
    generatedAt: manifest.generatedAt,
  }
}

function buildPaperIndex(papers) {
  const byArxiv = new Map()
  const byPath = new Map()
  const byTitle = new Map()
  for (const paper of papers || []) {
    if (paper.arxivId) byArxiv.set(arxivKey(paper.arxivId), paper)
    for (const candidate of [paper.srcPath, paper.originPath]) {
      if (candidate) byPath.set(path.resolve(String(candidate)).toLowerCase(), paper)
    }
    const titleKey = normalizeTitle(paper.title)
    if (titleKey && !byTitle.has(titleKey)) byTitle.set(titleKey, paper)
  }
  return { byArxiv, byPath, byTitle }
}

function findInIndex(index, paper, absPath) {
  if (paper.arxivId) {
    const hit = index.byArxiv.get(arxivKey(paper.arxivId))
    if (hit) return hit
  }
  if (absPath) {
    const hit = index.byPath.get(absPath.toLowerCase())
    if (hit) return hit
  }
  return index.byTitle.get(normalizeTitle(paper.title)) || null
}

/** 路线视图数据：阶段/论文 + 本地文献库状态 + 下一本推荐。 */
export async function getRoadmap({ papers, deposits } = {}) {
  const manifest = await readManifest()
  if (!manifest) {
    return {
      available: false,
      source: REPO_URL,
      hint: '还没有生成路线清单：请在论文工作台执行「刷新路线」，或把 LLMZeroToHero 克隆到 ' + DEFAULT_REPO_DIR,
    }
  }
  const index = buildPaperIndex(papers || (await listPapers()))
  const depositIds = new Set(
    (Array.isArray(deposits) ? deposits : []).map((entry) => String(entry?.paperId || '')),
  )
  const overall = {
    total: 0,
    imported: 0,
    converted: 0,
    translated: 0,
    deposited: 0,
    unread: 0,
    reading: 0,
    read: 0,
    mustRead: 0,
    mustReadRead: 0,
  }
  const stages = []
  for (const stage of manifest.stages || []) {
    const stageStats = {
      total: 0,
      imported: 0,
      converted: 0,
      translated: 0,
      deposited: 0,
      unread: 0,
      reading: 0,
      read: 0,
      mustRead: 0,
      mustReadRead: 0,
    }
    const stagePapers = []
    for (const paper of stage.papers || []) {
      const absPath = paper.file ? path.resolve(manifest.root, paper.file) : ''
      const hit = findInIndex(index, paper, absPath)
      const status = hit ? hit.status || 'unread' : 'none'
      const tags = hit && Array.isArray(hit.tags) ? hit.tags : []
      const translated = Boolean(hit && tags.includes('pdfnext已译'))
      const deposited = Boolean(hit && depositIds.has(String(hit.id)))
      stagePapers.push({
        key: paper.key,
        arxivId: paper.arxivId || '',
        url: paperUrlOf(paper, ''),
        title: paper.title || '',
        guide: paper.guide || '',
        mustRead: Boolean(paper.mustRead),
        listed: paper.listed !== false,
        hasFile: Boolean(paper.file),
        libraryId: hit ? hit.id : '',
        status,
        translated,
        deposited,
        converted: Boolean(hit && tags.includes('已转对照')),
      })
      stageStats.total += 1
      overall.total += 1
      if (hit && tags.includes('已转对照')) {
        stageStats.converted += 1
        overall.converted += 1
      }
      if (translated) {
        stageStats.translated += 1
        overall.translated += 1
      }
      if (deposited) {
        stageStats.deposited += 1
        overall.deposited += 1
      }
      if (hit) {
        stageStats.imported += 1
        overall.imported += 1
        if (status === 'read') {
          stageStats.read += 1
          overall.read += 1
        } else if (status === 'reading') {
          stageStats.reading += 1
          overall.reading += 1
        } else {
          stageStats.unread += 1
          overall.unread += 1
        }
      }
      if (paper.mustRead) {
        stageStats.mustRead += 1
        overall.mustRead += 1
        if (status === 'read') {
          stageStats.mustReadRead += 1
          overall.mustReadRead += 1
        }
      }
    }
    stages.push({
      id: stage.id,
      index: stage.index,
      title: stage.title,
      shortTitle: stage.shortTitle,
      categoryId: stage.categoryId,
      count: stage.count,
      listedCount: stage.listedCount,
      mustReadCount: stage.mustReadCount,
      stats: stageStats,
      papers: stagePapers,
    })
  }
  const flat = stages.flatMap((stage) =>
    stage.papers.map((paper) => ({ ...paper, stageTitle: stage.shortTitle })),
  )
  const next =
    flat.find((paper) => paper.mustRead && paper.status === 'reading') ||
    flat.find((paper) => paper.mustRead && paper.status !== 'read') ||
    flat.find((paper) => paper.status !== 'read') ||
    null
  return {
    available: true,
    title: manifest.title,
    subtitle: manifest.subtitle,
    source: manifest.source,
    root: manifest.root,
    generatedAt: manifest.generatedAt,
    total: manifest.total,
    listedTotal: manifest.listedTotal,
    mustReadTotal: manifest.mustReadTotal,
    stats: overall,
    stages,
    next,
  }
}

/** 把路线中的论文按 link 模式入库（不复制 PDF）；返回每篇的 key -> libraryId。 */
export async function importPapers(args = {}) {
  const manifest = await readManifest()
  if (!manifest) throw new Error('还没有生成 LLMZeroToHero 路线清单，请先刷新路线')
  const stageKey =
    args.stage !== undefined && args.stage !== null && args.stage !== ''
      ? String(args.stage)
      : ''
  const wantedKeys = Array.isArray(args.keys)
    ? new Set(args.keys.map((value) => String(value)))
    : null
  const selected = []
  for (const stage of manifest.stages || []) {
    if (
      stageKey &&
      String(stage.index) !== stageKey &&
      String(stage.id) !== stageKey &&
      String(stage.categoryId) !== stageKey
    ) {
      continue
    }
    for (const paper of stage.papers || []) {
      if (wantedKeys && !wantedKeys.has(String(paper.key))) continue
      selected.push({ ...paper, stageTitle: stage.shortTitle })
    }
  }
  const existing = await listPapers()
  const index = buildPaperIndex(existing)
  const imported = []
  const existed = []
  const failed = []
  for (const paper of selected) {
    const absPath = paper.file ? path.resolve(manifest.root, paper.file) : ''
    if (!absPath) {
      failed.push({ key: paper.key, error: '清单里没有对应的 PDF 文件' })
      continue
    }
    try {
      const stat = await fsp.stat(absPath)
      if (!stat.isFile()) throw new Error('不是文件')
    } catch {
      failed.push({ key: paper.key, error: 'PDF 不存在：' + absPath })
      continue
    }
    const known = findInIndex(index, paper, absPath)
    if (known) {
      existed.push({ key: paper.key, id: known.id })
      continue
    }
    try {
      const result = await addPaper({
        title: paper.title,
        arxivId: paper.arxivId || '',
        year: yearOf(paper.arxivId),
        url: paper.arxivId ? `https://arxiv.org/abs/${paper.arxivId}` : manifest.source,
        abstract: '',
        topics: [paper.stageTitle || 'LLMZeroToHero'],
        tags: [
          'LLMZeroToHero',
          '中英对照',
          paper.mustRead ? '★必读' : '',
          paper.listed === false ? '目录补充' : '精读',
        ].filter(Boolean),
        status: 'unread',
        priority: paper.mustRead ? 'high' : 'normal',
        storage: 'link',
        srcPath: absPath,
        originPath: absPath,
        hasText: true,
      })
      const record = result.meta
      if (record) {
        if (record.arxivId) index.byArxiv.set(arxivKey(record.arxivId), record)
        if (record.srcPath) index.byPath.set(path.resolve(record.srcPath).toLowerCase(), record)
        const titleKey = normalizeTitle(record.title)
        if (titleKey) index.byTitle.set(titleKey, record)
      }
      if (result.existed) existed.push({ key: paper.key, id: result.meta.id })
      else imported.push({ key: paper.key, id: result.meta.id })
    } catch (error) {
      failed.push({
        key: paper.key,
        error: error && error.message ? error.message : String(error),
      })
    }
  }
  return {
    total: selected.length,
    imported: imported.length,
    existed: existed.length,
    failed,
    items: [...imported, ...existed],
  }
}
