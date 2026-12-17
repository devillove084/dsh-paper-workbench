/**
 * 论文沉淀库：把一篇论文的"一句话结论 + 结构化理解 + 工作台研读笔记"
 * 写成 Markdown，落到学习仓库（默认 /root/study/learning/papers），
 * 同时生成可直接复制分享的分享稿与索引。
 */
import { promises as fsp } from 'node:fs'
import path from 'node:path'

import { getMeta, readStudyNotes, updateMeta } from './store.js'

export const NOTES_REPO = process.env.DSH_PAPER_NOTES_REPO || '/root/study/learning/papers'
export const NOTES_DIR = path.join(NOTES_REPO, 'notes')
export const INDEX_FILE = path.join(NOTES_REPO, 'index.json')
export const README_FILE = path.join(NOTES_REPO, 'README.md')

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/https?:\/\//g, '')
    .replace(/[^a-z0-9._\-\u4e00-\u9fff]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function slugFor(meta) {
  const base = slugify(meta.arxivId || meta.id || meta.title)
  return (base || 'paper').slice(0, 80)
}

function yamlString(value) {
  return JSON.stringify(String(value ?? ''))
}

function yamlList(list) {
  const items = Array.isArray(list) ? list.filter(Boolean) : []
  return '[' + items.map((item) => yamlString(item)).join(', ') + ']'
}

function readIndex() {
  return fsp
    .readFile(INDEX_FILE, 'utf8')
    .then((text) => {
      const parsed = JSON.parse(text)
      const entries = Array.isArray(parsed?.entries) ? parsed.entries : []
      return { version: 1, updatedAt: parsed?.updatedAt || '', entries }
    })
    .catch(() => ({ version: 1, updatedAt: '', entries: [] }))
}

function indexMarkdown(index) {
  const entries = (index.entries || []).slice().sort((a, b) =>
    String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')),
  )
  const lines = ['# 论文沉淀库', '', `> 从论文工作台沉淀下来的精读笔记，共 ${entries.length} 篇。`, '']
  if (entries.length === 0) {
    lines.push('还没有沉淀；在论文工作台读完论文后点「写沉淀」。', '')
    return lines.join('\n')
  }
  lines.push('| 日期 | 论文 | 一句话结论 |', '| --- | --- | --- |')
  for (const entry of entries) {
    const date = String(entry.updatedAt || entry.depositedAt || '').slice(0, 10)
    const title = String(entry.title || entry.paperId).replace(/\|/g, '\\|')
    const oneLiner = String(entry.oneLiner || '').replace(/\|/g, '\\|').replace(/\n+/g, ' ')
    const file = String(entry.file || '').replace(/^notes\//, 'notes/')
    lines.push(`| ${date} | [${title}](${file}) | ${oneLiner} |`)
  }
  lines.push('')
  return lines.join('\n')
}

async function writeIndexAndReadme(index) {
  const next = {
    version: 1,
    updatedAt: new Date().toISOString(),
    entries: (index.entries || []).slice().sort((a, b) =>
      String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')),
    ),
  }
  await fsp.mkdir(NOTES_DIR, { recursive: true })
  await fsp.writeFile(INDEX_FILE, JSON.stringify(next, null, 2) + '\n', 'utf8')
  await fsp.writeFile(README_FILE, indexMarkdown(next), 'utf8')
  return next
}

function section(title, body) {
  const text = String(body || '').trim()
  if (!text) return []
  return [`## ${title}`, '', text, '']
}

function buildShareDraft(meta, fields) {
  if (fields.shareDraft) return fields.shareDraft
  const lines = [`【论文分享】${meta.title || meta.id}`]
  if (fields.oneLiner) lines.push('', fields.oneLiner)
  if (fields.method) lines.push('', `核心方法：${fields.method.replace(/\n+/g, ' ')}`)
  else if (fields.problem) lines.push('', `核心问题：${fields.problem.replace(/\n+/g, ' ')}`)
  const takeaway = fields.reusable || fields.insight
  if (takeaway) lines.push('', `我的收获：${takeaway.replace(/\n+/g, ' ')}`)
  if (fields.questions) lines.push('', `还想弄懂：${fields.questions.replace(/\n+/g, ' ')}`)
  const link = meta.arxivId
    ? `https://arxiv.org/abs/${meta.arxivId}`
    : meta.url || meta.doi || ''
  if (link) lines.push('', `原文：${link}`)
  return lines.join('\n').trim()
}

function buildMarkdown(meta, fields, studyNotes, tags, timestamps) {
  const lines = [
    '---',
    `title: ${yamlString(meta.title || meta.id)}`,
    `paper_id: ${yamlString(meta.id)}`,
    `arxiv: ${yamlString(meta.arxivId || '')}`,
    `doi: ${yamlString(meta.doi || '')}`,
    `url: ${yamlString(meta.arxivId ? 'https://arxiv.org/abs/' + meta.arxivId : meta.url || '')}`,
    `tags: ${yamlList(tags)}`,
    `deposited_at: ${yamlString(timestamps.depositedAt)}`,
    `updated_at: ${yamlString(timestamps.updatedAt)}`,
    '---',
    '',
    `# ${meta.title || meta.id}`,
    '',
  ]
  const metaBits = []
  if (Array.isArray(meta.authors) && meta.authors.length) metaBits.push(meta.authors.join(', '))
  if (meta.year) metaBits.push(String(meta.year))
  if (meta.arxivId) metaBits.push('arXiv:' + meta.arxivId)
  if (metaBits.length) lines.push('> ' + metaBits.join(' · '), '')

  lines.push(...section('一句话结论', fields.oneLiner))
  lines.push(...section('核心问题', fields.problem))
  lines.push(...section('方法与关键设计', fields.method))
  lines.push(...section('我的理解', fields.insight))
  lines.push(...section('可复用点', fields.reusable))
  lines.push(...section('还没搞懂的 / 后续问题', fields.questions))

  const notes = Array.isArray(studyNotes) ? studyNotes : []
  if (notes.length > 0) {
    lines.push('## 研读笔记（来自工作台）', '')
    for (const note of notes) {
      lines.push(`### ${note.title || '研读笔记'}（p.${note.page || 1}）`, '')
      if (note.anchorQuote) lines.push('> ' + String(note.anchorQuote).replace(/\n+/g, ' '), '')
      lines.push(String(note.markdown || '').trim(), '')
    }
  }

  lines.push(...section('分享稿', fields.shareDraft))
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n'
}

export async function listDeposits() {
  const index = await readIndex()
  return {
    repo: NOTES_REPO,
    count: index.entries.length,
    entries: index.entries,
  }
}

export async function readDeposit(args = {}) {
  const index = await readIndex()
  const paperId = String(args.paperId || args.id || '')
  const slug = String(args.slug || '')
  const entry =
    index.entries.find((item) => item.paperId === paperId) ||
    index.entries.find((item) => item.slug === slug) ||
    null
  if (!entry) throw new Error('没有找到对应的沉淀笔记')
  const markdown = await fsp.readFile(path.join(NOTES_REPO, entry.file), 'utf8')
  return { entry, markdown, repo: NOTES_REPO }
}

export async function saveDeposit(args = {}) {
  const id = String(args.id || args.paperId || '')
  if (!id) throw new Error('缺少论文 id')
  const meta = await getMeta(id)
  const oneLiner = String(args.oneLiner || '').trim()
  if (!oneLiner) throw new Error('请先写一句话结论，再沉淀')
  const fields = {
    oneLiner,
    problem: String(args.problem || '').trim(),
    method: String(args.method || '').trim(),
    insight: String(args.insight || '').trim(),
    reusable: String(args.reusable || '').trim(),
    questions: String(args.questions || '').trim(),
    shareDraft: '',
  }
  fields.shareDraft = buildShareDraft(meta, fields)
  const tags = Array.isArray(args.tags)
    ? args.tags.map((tag) => String(tag).trim()).filter(Boolean)
    : Array.isArray(meta.tags)
      ? meta.tags
      : []
  const index = await readIndex()
  const existing = index.entries.find((item) => item.paperId === id) || null
  let slug = existing?.slug || slugFor(meta)
  if (!existing && index.entries.some((item) => item.slug === slug)) {
    slug = `${slug}-${id.slice(-6)}`
  }
  const now = new Date().toISOString()
  const timestamps = {
    depositedAt: existing?.depositedAt || now,
    updatedAt: now,
  }
  let studyNotes = []
  if (args.includeStudyNotes !== false) {
    studyNotes = await readStudyNotes(id).catch(() => [])
  }
  const markdown = buildMarkdown(meta, fields, studyNotes, tags, timestamps)
  const relative = path.posix.join('notes', `${slug}.md`)
  const filePath = path.join(NOTES_REPO, relative)
  await fsp.mkdir(NOTES_DIR, { recursive: true })
  const tmp = `${filePath}.tmp-${process.pid}-${Date.now().toString(36)}`
  await fsp.writeFile(tmp, markdown, 'utf8')
  await fsp.rename(tmp, filePath)

  const entry = {
    paperId: id,
    slug,
    file: relative,
    title: meta.title || id,
    arxivId: meta.arxivId || '',
    url: meta.arxivId ? `https://arxiv.org/abs/${meta.arxivId}` : meta.url || '',
    oneLiner,
    problem: fields.problem,
    method: fields.method,
    insight: fields.insight,
    reusable: fields.reusable,
    questions: fields.questions,
    tags,
    depositedAt: timestamps.depositedAt,
    updatedAt: timestamps.updatedAt,
    shareDraft: fields.shareDraft,
  }
  index.entries = index.entries.filter((item) => item.paperId !== id)
  index.entries.push(entry)
  const saved = await writeIndexAndReadme(index)
  if (args.markRead !== false) {
    await updateMeta(id, { status: 'read' }).catch(() => {})
  }
  return {
    entry,
    markdown,
    path: filePath,
    repo: NOTES_REPO,
    entries: saved.entries,
  }
}

export async function deleteDeposit(args = {}) {
  const paperId = String(args.paperId || args.id || '')
  if (!paperId) throw new Error('缺少 paperId')
  const index = await readIndex()
  const entry = index.entries.find((item) => item.paperId === paperId)
  if (!entry) return { removed: false, entries: index.entries }
  index.entries = index.entries.filter((item) => item.paperId !== paperId)
  const saved = await writeIndexAndReadme(index)
  await fsp.unlink(path.join(NOTES_REPO, entry.file)).catch(() => {})
  return { removed: true, entries: saved.entries }
}
