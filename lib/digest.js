/**
 * 阶段性汇总：按周/月汇总学习仓库里的论文沉淀，生成可回看/可分享的 Markdown。
 *   沉淀索引：<NOTES_REPO>/index.json
 *   汇总目录：<NOTES_REPO>/digests/<period-id>.md
 */
import { promises as fsp } from 'node:fs'
import path from 'node:path'

import { NOTES_REPO, listDeposits } from './deposit.js'

export const DIGEST_DIR = path.join(NOTES_REPO, 'digests')
export const DIGEST_INDEX = path.join(DIGEST_DIR, 'index.json')

const DEFAULT_BASE_URL =
  'https://ws-92rt5di7u8x3g6hh.cn-beijing.maas.aliyuncs.com/compatible-mode/v1'
const DEFAULT_MODEL = 'deepseek-v4.1-flash-1214'

function beijingParts(date) {
  const shifted = new Date(date.getTime() + 8 * 3600_000)
  return {
    y: shifted.getUTCFullYear(),
    m: shifted.getUTCMonth(),
    d: shifted.getUTCDate(),
    dow: shifted.getUTCDay() || 7,
  }
}

/** 本周（周一起）/ 本月（1 日起），按北京时间。 */
export function rangeFor(period = 'week') {
  const now = new Date()
  const { y, m, d, dow } = beijingParts(now)
  let startMs
  let label
  if (period === 'month') {
    startMs = Date.UTC(y, m, 1) - 8 * 3600_000
    label = `${y}-${String(m + 1).padStart(2, '0')}`
  } else {
    const mondayDay = d - (dow - 1)
    startMs = Date.UTC(y, m, mondayDay) - 8 * 3600_000
    const thursday = new Date(Date.UTC(y, m, mondayDay))
    thursday.setUTCDate(thursday.getUTCDate() + 4 - (thursday.getUTCDay() || 7))
    const yearStart = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 1))
    const week = Math.ceil(((thursday - yearStart) / 86_400_000 + 1) / 7)
    label = `${thursday.getUTCFullYear()}-W${String(week).padStart(2, '0')}`
  }
  return {
    period: period === 'month' ? 'month' : 'week',
    from: new Date(startMs).toISOString(),
    to: now.toISOString(),
    label,
  }
}

async function readIndex() {
  try {
    const parsed = JSON.parse(await fsp.readFile(DIGEST_INDEX, 'utf8'))
    return { version: 1, entries: Array.isArray(parsed?.entries) ? parsed.entries : [] }
  } catch {
    return { version: 1, entries: [] }
  }
}

async function writeIndex(index) {
  await fsp.mkdir(DIGEST_DIR, { recursive: true })
  index.entries = (index.entries || []).slice().sort((left, right) =>
    String(right.createdAt || '').localeCompare(String(left.createdAt || '')),
  )
  await fsp.writeFile(DIGEST_INDEX, JSON.stringify(index, null, 2) + '\n', 'utf8')
  return index
}

function oneLine(text, max = 200) {
  return String(text || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
}

function fallbackDigest(range, items) {
  const lines = [
    '## 本期概览',
    '',
    `本期（${range.from.slice(0, 10)} → ${range.to.slice(0, 10)}）共沉淀 ${items.length} 篇论文。`,
    '',
    '## 每篇一句话',
    '',
  ]
  for (const item of items) {
    lines.push(`- **${item.entry.title}**：${oneLine(item.entry.oneLiner, 160) || '（未写一句话结论）'}`)
    if (item.entry.reusable) lines.push(`  - 可复用：${oneLine(item.entry.reusable, 160)}`)
    if (item.entry.questions) lines.push(`  - 待弄懂：${oneLine(item.entry.questions, 160)}`)
  }
  lines.push('', '## 下一步', '', '- 回看「还没搞懂的问题」，挑 1–2 个补读或做小实验。', '')
  return lines.join('\n')
}

async function callModel(prompt) {
  const apiKey =
    process.env.DSH_DIGEST_API_KEY ||
    process.env.OPENAI_API_KEY ||
    process.env.DPH_COMPLETION_API_KEY ||
    ''
  if (!apiKey) return ''
  const base = (
    process.env.DSH_DIGEST_BASE_URL || DEFAULT_BASE_URL
  ).replace(/\/+$/, '')
  const model = process.env.DSH_DIGEST_MODEL || DEFAULT_MODEL
  const response = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        {
          role: 'system',
          content: '你是一位务实的中文论文学习助手，擅长把零散的论文笔记整理成清晰的阶段汇总。',
        },
        { role: 'user', content: prompt },
      ],
      max_tokens: 1600,
      temperature: 0.5,
      stream: false,
      enable_thinking: false,
    }),
  })
  if (!response.ok) {
    const detail = await response.text().catch(() => '')
    throw new Error(
      `汇总模型请求失败（HTTP ${response.status}）${detail ? '：' + detail.slice(0, 160) : ''}`,
    )
  }
  const data = await response.json()
  return String(data?.choices?.[0]?.message?.content || '').trim()
}

export async function listDigests() {
  const index = await readIndex()
  return { repo: NOTES_REPO, count: index.entries.length, entries: index.entries }
}

export async function readDigest({ id } = {}) {
  const safe = String(id || '')
  const index = await readIndex()
  const entry = index.entries.find((item) => item.id === safe)
  if (!entry) throw new Error('没有找到这份汇总')
  const markdown = await fsp.readFile(path.join(NOTES_REPO, entry.file), 'utf8')
  return { entry, markdown, repo: NOTES_REPO }
}

export async function generateDigest({ period = 'week' } = {}) {
  const range = rangeFor(period)
  const { entries } = await listDeposits()
  const fromMs = Date.parse(range.from)
  const toMs = Date.parse(range.to)
  const selected = entries.filter((entry) => {
    const ts = Date.parse(entry.updatedAt || entry.depositedAt || '')
    return Number.isFinite(ts) && ts >= fromMs && ts <= toMs
  })
  if (selected.length === 0) {
    throw new Error('这个时间段还没有沉淀笔记：先在「阅读」里读完并写一篇沉淀')
  }
  const items = []
  for (const entry of selected) {
    let markdown = ''
    try {
      markdown = await fsp.readFile(path.join(NOTES_REPO, entry.file), 'utf8')
    } catch {
      markdown = ''
    }
    items.push({ entry, markdown: markdown.slice(0, 5000) })
  }
  const notesText = items
    .map((item, index) => {
      const e = item.entry
      return [
        `### ${index + 1}. ${e.title}`,
        `- 一句话：${e.oneLiner || ''}`,
        e.problem ? `- 核心问题：${oneLine(e.problem, 300)}` : '',
        e.method ? `- 方法：${oneLine(e.method, 400)}` : '',
        e.insight ? `- 理解：${oneLine(e.insight, 400)}` : '',
        e.reusable ? `- 可复用：${oneLine(e.reusable, 300)}` : '',
        e.questions ? `- 待弄懂：${oneLine(e.questions, 300)}` : '',
        e.tags?.length ? `- 标签：${e.tags.join('、')}` : '',
      ]
        .filter(Boolean)
        .join('\n')
    })
    .join('\n\n')
  const prompt = [
    '请基于下面这段时间的论文沉淀笔记，写一份中文阶段性汇总（Markdown），包含：',
    '1. 本期主题脉络（2–3 段，说明这些论文之间的联系与演进）；',
    '2. 最值得记住的 5 个结论（简洁、可复述）；',
    '3. 每篇论文一句话回顾；',
    '4. 还没弄懂的问题与下一步学习/实践建议。',
    '不要编造笔记里没有的内容；直接输出 Markdown 正文，不要重复一级标题。',
    '',
    `时间范围：${range.from.slice(0, 10)} → ${range.to.slice(0, 10)}（共 ${items.length} 篇）`,
    '',
    notesText,
  ].join('\n')
  let body = ''
  try {
    body = await callModel(prompt)
  } catch {
    body = ''
  }
  if (!body) body = fallbackDigest(range, items)
  body = body.replace(/^#\s+.*\n+/, '').trim()
  const title =
    (range.period === 'month' ? '月度汇总' : '周度汇总') + ' · ' + range.label
  const markdown = [
    `# ${title}`,
    '',
    `> ${range.from.slice(0, 10)} → ${range.to.slice(0, 10)} · 共 ${items.length} 篇沉淀`,
    '',
    body,
    '',
  ].join('\n')
  const id = `${range.period}-${range.label}`
  const file = path.posix.join('digests', `${id}.md`)
  await fsp.mkdir(DIGEST_DIR, { recursive: true })
  await fsp.writeFile(path.join(NOTES_REPO, file), markdown, 'utf8')
  const index = await readIndex()
  const entry = {
    id,
    title,
    period: range.period,
    label: range.label,
    from: range.from,
    to: range.to,
    count: items.length,
    paperIds: items.map((item) => item.entry.paperId),
    createdAt: new Date().toISOString(),
    file,
    summary: oneLine(
      markdown
        .split('\n')
        .find(
          (line) =>
            line.trim() && !line.trim().startsWith('#') && !line.trim().startsWith('>'),
        ) || '',
      180,
    ),
  }
  index.entries = index.entries.filter((item) => item.id !== id)
  index.entries.push(entry)
  await writeIndex(index)
  return { entry, markdown, repo: NOTES_REPO }
}

export async function deleteDigest({ id } = {}) {
  const safe = String(id || '')
  const index = await readIndex()
  const entry = index.entries.find((item) => item.id === safe)
  if (!entry) return { removed: false, entries: index.entries }
  index.entries = index.entries.filter((item) => item.id !== safe)
  await writeIndex(index)
  await fsp.unlink(path.join(NOTES_REPO, entry.file)).catch(() => {})
  return { removed: true, entries: index.entries }
}
