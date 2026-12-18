/**
 * 每日热门论文：Hugging Face Daily Papers（按社区点赞排序）。
 * 默认走 hf-mirror.com（ppu 上 huggingface.co 不可直连），可用 DSH_HF_BASE_URL 覆盖。
 */
const HF_BASES = [
  process.env.DSH_HF_BASE_URL,
  'https://hf-mirror.com',
  'https://huggingface.co',
].filter(Boolean)

const ARXIV_RE = /^\d{4}\.\d{4,5}(?:v\d+)?$/

let cache = { key: '', at: 0, value: null }
const CACHE_MS = 10 * 60 * 1000

function beijingDate(offsetDays = 0) {
  const now = new Date(Date.now() + offsetDays * 86_400_000)
  const shifted = new Date(now.getTime() + 8 * 3600_000)
  const y = shifted.getUTCFullYear()
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0')
  const d = String(shifted.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

async function fetchJson(url) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 20000)
  try {
    const response = await fetch(url, {
      headers: { accept: 'application/json', 'user-agent': 'Mozilla/5.0 dsh-paper-workbench' },
      signal: controller.signal,
    })
    if (!response.ok) throw new Error('HTTP ' + response.status)
    return await response.json()
  } finally {
    clearTimeout(timer)
  }
}

function normalizeItem(raw) {
  const paper = (raw && raw.paper) || {}
  const id = String(paper.id || raw.id || '').trim()
  const arxivId = ARXIV_RE.test(id) ? id : ''
  const authors = Array.isArray(paper.authors)
    ? paper.authors
        .map((author) => (typeof author === 'string' ? author : author && author.name))
        .filter(Boolean)
    : []
  const publishedAt = String(paper.publishedAt || raw.publishedAt || '')
  const hfUrl = id ? `https://huggingface.co/papers/${id}` : ''
  const absUrl = arxivId ? `https://arxiv.org/abs/${arxivId}` : hfUrl
  return {
    id,
    arxivId,
    title: String(paper.title || raw.title || id || '未命名论文'),
    authors,
    year: publishedAt ? Number(publishedAt.slice(0, 4)) || '' : '',
    publishedAt,
    submittedOnDailyAt: String(paper.submittedOnDailyAt || raw.submittedOnDailyAt || ''),
    abstract: String(paper.summary || raw.summary || ''),
    aiSummary: String(paper.ai_summary || ''),
    keywords: Array.isArray(paper.ai_keywords)
      ? paper.ai_keywords.map(String).filter(Boolean).slice(0, 8)
      : [],
    organization: String(
      (raw.organization && raw.organization.name) ||
        (paper.organization && paper.organization.name) ||
        '',
    ),
    upvotes: Number(paper.upvotes || 0),
    comments: Number(raw.numComments || 0),
    pdfUrl: arxivId ? `https://export.arxiv.org/pdf/${arxivId}` : '',
    absUrl,
    url: absUrl,
    hfUrl,
    source: 'HF Daily',
  }
}

async function fetchDailyForDate(date) {
  let lastError = null
  for (const base of HF_BASES) {
    try {
      const url = `${base.replace(/\/+$/, '')}/api/daily_papers?date=${encodeURIComponent(date)}`
      const data = await fetchJson(url)
      if (!Array.isArray(data)) continue
      return data.map(normalizeItem).sort((left, right) => right.upvotes - left.upvotes)
    } catch (error) {
      lastError = error
    }
  }
  if (lastError) throw new Error('获取 Hugging Face Daily Papers 失败：' + lastError.message)
  return []
}

export async function fetchDaily({ date } = {}) {
  const requested = /^\d{4}-\d{2}-\d{2}$/.test(String(date || '')) ? String(date) : ''
  const key = requested || 'latest'
  if (cache.value && cache.key === key && Date.now() - cache.at < CACHE_MS) {
    return cache.value
  }
  const candidates = requested
    ? [requested]
    : [0, -1, -2, -3].map((offset) => beijingDate(offset))
  let usedDate = ''
  let items = []
  for (const day of candidates) {
    items = await fetchDailyForDate(day)
    if (items.length > 0) {
      usedDate = day
      break
    }
    usedDate = day
  }
  const value = {
    source: 'Hugging Face Daily Papers',
    date: usedDate,
    count: items.length,
    items,
  }
  cache = { key, at: Date.now(), value }
  return value
}
