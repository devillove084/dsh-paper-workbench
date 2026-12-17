/**
 * arXiv / OpenAlex 在线检索 + PDF 下载。
 *
 * 为什么这样实现：
 *   - 只用 Node 内置的 fetch / URL / AbortSignal / fs 能力，不引依赖、不抓 HTML：
 *     两个源都有官方结构化接口（arXiv Atom、OpenAlex JSON），解析网页既脆又没必要。
 *   - 纯函数与网络分开：解析器只吃字符串/对象，测试脚本可以直接喂固定 fixture，
 *     不发任何请求；网络函数只负责拼 URL、超时与中文错误包装。
 *   - Atom 用正则而不是 XML 库：arXiv 的 Atom 结构固定且只有一层文本，
 *     为它引一个 XML 解析器不划算。但 <link> 的属性顺序不固定（实测 href/rel/type
 *     与 rel/type/href 两种都出现过），所以先把整条标签的属性抓成对象再判断，
 *     而不是按固定顺序匹配字符串。
 */
import { promises as fsp } from 'node:fs'
import { createHash } from 'node:crypto'
import { AsyncLocalStorage } from 'node:async_hooks'
import path from 'node:path'

import { proxyFetch } from './net.js'

/** 官方接口都要求带可识别的 UA；arXiv 对不带 UA 的脚本请求会直接 403。 */
const USER_AGENT = 'dsh-paper-workbench/2.0 (+https://github.com/qianxi-00/dsh-paper-workbench)'
const ARXIV_API = 'https://export.arxiv.org/api/query'
const OPENALEX_API = 'https://api.openalex.org'
const CROSSREF_API = 'https://api.crossref.org'
const PUBMED_API = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils'
const SEMANTIC_SCHOLAR_API = 'https://api.semanticscholar.org/graph/v1'
const CNKI_SEARCH_BASE = 'https://kns.cnki.net/kns8s/defaultresult/index?kw='
const CJK_TITLE_RE = /[\u3400-\u4dbf\u4e00-\u9fff]/
const DEFAULT_SEARCH_TIMEOUT = 20000
const DEFAULT_DOWNLOAD_TIMEOUT = 120000
const DEFAULT_MAX_BYTES = 200 * 1024 * 1024

/**
 * arXiv 官方要求脚本串行礼貌访问（≈1 次/3 秒）。订阅页会并发拉多个主题/学科，
 * 不加闸就会批量撞上 429 —— 这是「检索不到」的主要来源。
 */
const ARXIV_MIN_GAP_MS = 3200
/** 429 / 5xx / 超时 / 连接抖动都是瞬时错误：退避重试，别把第一次失败直接抛给界面。 */
const RETRYABLE_STATUS = new Set([408, 425, 429, 500, 502, 503, 504])
const RETRY_DELAYS_MS = [2000, 5000]
const RETRY_DELAY_CAP_MS = 10000

/** arXiv 新式编号（2007-04 起）：YYMM.NNNN[N]。 */
const RE_NEW_ARXIV_ID = /^\d{4}\.\d{4,5}$/
/** arXiv 旧式编号：archive[.subclass]/YYMMNNN，例如 hep-th/9901001、math.GT/0309136。 */
const RE_OLD_ARXIV_ID = /^[a-z][a-z-]*(?:\.[a-z][a-z-]*)?\/\d{7}$/i
/** DOI：10.<4-9 位注册号>/<后缀>，后缀里不允许空白。 */
const RE_DOI = /^10\.\d{4,9}\/\S+$/

function messageOf(error) {
  return error && error.message ? error.message : String(error)
}

/** 把数字参数收敛到 [min, max]；非法值回落到 fallback，避免把 NaN 拼进 URL。 */
function clampInt(value, fallback, min, max) {
  const n = Math.floor(Number(value))
  if (!Number.isFinite(n)) return fallback
  return Math.min(Math.max(n, min), max)
}

const PAGE_CURSOR_MAX_LENGTH = 16384
const FEED_PAGE_CONTEXT = new AsyncLocalStorage()

function redactUserInfo(value) {
  return String(value || '').replace(/\b((?:https?|socks5h?):\/\/)[^/\s@]+@/gi, '$1[redacted]@')
}

function stableJson(value) {
  if (Array.isArray(value)) return '[' + value.map(stableJson).join(',') + ']'
  if (value && typeof value === 'object') {
    return '{' + Object.keys(value).sort().map((key) => JSON.stringify(key) + ':' + stableJson(value[key])).join(',') + '}'
  }
  const json = JSON.stringify(value)
  return json === undefined ? 'null' : json
}

function openAlexCount(payload) {
  const raw = payload && payload.meta && payload.meta.count
  const count = Number(raw)
  return raw === null || raw === undefined || !Number.isFinite(count) ? null : count
}

function fingerprint(value) {
  return createHash('sha256').update(stableJson(value)).digest('hex')
}

function encodePageCursor(value) {
  const cursor = 'v1.' + Buffer.from(JSON.stringify(value), 'utf8').toString('base64url')
  if (cursor.length > PAGE_CURSOR_MAX_LENGTH) throw new Error('检索失败：分页状态过长，请缩小订阅范围后重试')
  return cursor
}

function decodePageCursor(raw, kind) {
  if (typeof raw !== 'string' || raw.length < 4 || raw.length > PAGE_CURSOR_MAX_LENGTH || !raw.startsWith('v1.')) {
    throw new Error('检索失败：分页游标无效或超出长度限制，请重新检索')
  }
  let value
  try {
    const encoded = raw.slice(3)
    value = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'))
    if (Buffer.from(JSON.stringify(value), 'utf8').toString('base64url') !== encoded) throw new Error('bad cursor')
  } catch {
    throw new Error('检索失败：分页游标格式无效，请重新检索')
  }
  if (!value || typeof value !== 'object' || value.v !== 1 || value.kind !== kind) {
    throw new Error('检索失败：分页游标版本或用途不匹配，请重新检索')
  }
  return value
}

function safeErrorMessage(error) {
  return redactUserInfo(messageOf(error))
}

/** arXiv 接口返回的链接仍是 http，统一升到 https，避免明文下载与多余重定向。 */
function toHttps(url) {
  return typeof url === 'string' ? url.replace(/^http:\/\//i, 'https://') : null
}

/**
 * XML 实体反转义。
 * 用一次扫描 + 回调完成（而不是连续 replace），否则 `&amp;lt;` 这类内容会被二次解码。
 */
function decodeXmlEntities(text) {
  return String(text).replace(/&(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);/g, (whole, name) => {
    switch (name) {
      case 'amp':
        return '&'
      case 'lt':
        return '<'
      case 'gt':
        return '>'
      case 'quot':
        return '"'
      case 'apos':
        return "'"
      default: {
        const code = name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10)
        if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return whole
        return String.fromCodePoint(code)
      }
    }
  })
}

/** 抓某标签的第一段内部文本；只用于 Atom 里没有嵌套标签的字段。 */
function pickTag(block, tag) {
  const match = new RegExp('<' + tag + '\\b[^>]*>([\\s\\S]*?)</' + tag + '>').exec(block)
  return match ? match[1] : ''
}

/** arXiv 的 title/summary 里有换行与缩进，先反转义再压成单个空格。 */
function cleanAtomText(raw) {
  // 捕获组保留 CDATA 原文；只解码段间普通 XML 文本，拼接后不再反转义。
  return String(raw).split(/<!\[CDATA\[([\s\S]*?)\]\]>/)
    .map((text, index) => index % 2 === 1 ? text : decodeXmlEntities(text))
    .join('').replace(/\s+/g, ' ').trim()
}

/** 把一条 <link ...> 的属性拆成对象；属性顺序不固定，所以不能按顺序匹配。 */
function parseAtomLinks(block) {
  const links = []
  const linkRe = /<link\b([^>]*?)\/?>/g
  let match
  while ((match = linkRe.exec(block)) !== null) {
    const attrs = {}
    const attrRe = /([a-zA-Z:_-]+)="([^"]*)"/g
    let attr
    while ((attr = attrRe.exec(match[1])) !== null) attrs[attr[1]] = decodeXmlEntities(attr[2])
    links.push(attrs)
  }
  return links
}

/** 每个 <author> 块里的 <name>；不直接全局匹配 <name>，避免把别的字段混进来。 */
function parseAtomAuthors(block) {
  const names = []
  const authorRe = /<author\b[^>]*>([\s\S]*?)<\/author>/g
  let match
  while ((match = authorRe.exec(block)) !== null) {
    const name = cleanAtomText(pickTag(match[1], 'name'))
    if (name !== '') names.push(name)
  }
  return names
}

/** 提取所有 <category term="..." /> 的分类名（不依赖属性顺序）。 */
function parseAtomCategories(block, primaryCategory) {
  const seen = new Set()
  const categories = []
  const push = (cat) => {
    const clean = decodeXmlEntities(String(cat || '')).trim()
    if (clean === '' || seen.has(clean)) return
    seen.add(clean)
    categories.push(clean)
  }
  if (primaryCategory) push(primaryCategory)
  const catRe = /<category\b([^>]*?)\/?>/g
  let match
  while ((match = catRe.exec(block)) !== null) {
    const term = /\bterm="([^"]*)"/.exec(match[1])
    if (term) push(term[1])
  }
  return categories
}

/**
 * 解析 arXiv Atom 响应。
 * 纯函数（导出是为了让测试脚本能直接喂 fixture）。
 * 只遍历 <entry>，因此 feed 级别的 <title> 不会被误抓成论文标题。
 */
export function parseArxivAtom(xml) {
  const items = []
  const entryRe = /<entry\b[^>]*>([\s\S]*?)<\/entry>/g
  let match
  while ((match = entryRe.exec(String(xml || ''))) !== null) {
    const block = match[1]
    const rawId = cleanAtomText(pickTag(block, 'id'))
    // 无效 id 时 arXiv 仍然返回 200，但会塞一个 id 为 /api/errors#... 的错误条目。
    if (rawId.includes('/api/errors#')) {
      const reason = cleanAtomText(pickTag(block, 'summary'))
      throw new Error('检索失败：arXiv 返回错误：' + (reason || rawId))
    }
    const arxivId = normalizeArxivId(rawId)
    const links = parseAtomLinks(block)
    const pdfLink = links.find((link) => link.rel === 'related' && link.type === 'application/pdf')
    const doiLink = links.find((link) => link.title === 'doi' && typeof link.href === 'string')
    const primary = /<arxiv:primary_category\b[^>]*?\bterm="([^"]*)"/.exec(block)
    const primaryCategory = primary ? decodeXmlEntities(primary[1]) : null
    const published = cleanAtomText(pickTag(block, 'published'))
    const updated = cleanAtomText(pickTag(block, 'updated'))
    const dateSource = published || updated
    const year = /^\d{4}/.test(dateSource) ? Number(dateSource.slice(0, 4)) : null
    const rawDoi = cleanAtomText(pickTag(block, 'arxiv:doi')) || (doiLink ? doiLink.href : '')
    items.push({
      arxivId,
      doi: normalizeDoi(rawDoi),
      title: cleanAtomText(pickTag(block, 'title')),
      authors: parseAtomAuthors(block),
      year,
      published: published === '' ? null : published,
      publishedAt: published === '' ? null : published,
      updatedAt: updated === '' ? null : updated,
      abstract: cleanAtomText(pickTag(block, 'summary')) || null,
      // 少数老论文没有 pdf link，用编号兜底拼一个稳定地址。
      pdfUrl: pdfLink ? toHttps(pdfLink.href) : arxivId === null ? null : 'https://arxiv.org/pdf/' + arxivId,
      absUrl: rawId === '' ? null : toHttps(rawId),
      primaryCategory,
      categories: parseAtomCategories(block, primaryCategory),
    })
  }
  return items
}

/**
 * 归一化 arXiv 编号，非法返回 null。
 *
 * 支持：2103.10385、arXiv:2103.10385v2、arxiv.org 的 abs/pdf 链接、hep-th/9901001。
 * 统一去掉版本号：同一个编号的不同版本是同一篇论文，入库/去重都按裸编号更稳；
 * 需要具体版本时 pdfUrl/absUrl 里仍带着接口返回的版本号。
 */
export function normalizeArxivId(input) {
  if (typeof input !== 'string') return null
  let text = input.trim()
  if (text === '') return null
  if (/^https?:\/\//i.test(text)) {
    let url
    try {
      url = new URL(text)
    } catch {
      return null
    }
    // 只认 arxiv.org 及其子域，避免把随便一个 /abs/xxx 的网址误判成论文。
    if (!/(^|\.)arxiv\.org$/i.test(url.hostname)) return null
    const match = /^\/(?:abs|pdf|html)\/(.+)$/i.exec(url.pathname)
    if (!match) return null
    text = match[1]
  }
  text = text.replace(/^arxiv:\s*/i, '')
  text = text.replace(/[?#].*$/, '')
  text = text.replace(/\/+$/, '')
  text = text.replace(/\.pdf$/i, '')
  text = text.replace(/v\d+$/i, '')
  text = text.trim()
  return RE_NEW_ARXIV_ID.test(text) || RE_OLD_ARXIV_ID.test(text) ? text : null
}

/**
 * 归一化 DOI，非法返回 null。
 * 支持 10.1000/xyz、doi:10.1000/xyz、https://doi.org/10.1000/xyz。
 * 不改写大小写：DOI 虽不区分大小写，但保留发布方的写法能减少无谓的差异。
 */
export function normalizeDoi(input) {
  if (typeof input !== 'string') return null
  let text = input.trim()
  if (text === '') return null
  if (/^https?:\/\//i.test(text)) {
    let url
    try {
      url = new URL(text)
    } catch {
      return null
    }
    if (!/(^|\.)(doi\.org|dx\.doi\.org)$/i.test(url.hostname)) return null
    text = url.pathname.replace(/^\/+/, '')
    try {
      text = decodeURIComponent(text)
    } catch {
      /* 百分号编码坏了就按原文继续校验 */
    }
  }
  text = text.replace(/^doi:\s*/i, '').trim()
  return RE_DOI.test(text) ? text : null
}

/** 可被 AbortSignal 打断的 sleep。 */
function delayWithSignal(ms, signal) {
  if (signal && signal.aborted) return Promise.reject(new Error('检索失败：请求已取消'))
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      if (signal) signal.removeEventListener('abort', onAbort)
      resolve()
    }, Math.max(0, ms))
    const onAbort = () => {
      clearTimeout(timer)
      reject(new Error('检索失败：请求已取消'))
    }
    if (signal) signal.addEventListener('abort', onAbort, { once: true })
  })
}

let arxivQueueTail = Promise.resolve()
let arxivLastStartedAt = 0

/** 所有 arXiv 请求串成一条队列，并保证相邻两次发起至少间隔 ARXIV_MIN_GAP_MS。 */
function throughArxivQueue(signal, task) {
  const run = arxivQueueTail.then(async () => {
    if (signal && signal.aborted) throw new Error('检索失败：请求已取消')
    const wait = arxivLastStartedAt + ARXIV_MIN_GAP_MS - Date.now()
    if (wait > 0) await delayWithSignal(wait, signal)
    arxivLastStartedAt = Date.now()
    return task()
  })
  arxivQueueTail = run.then(
    () => {},
    () => {},
  )
  return run
}

/** 统一的文本请求：带 UA、跟随重定向、整段（含读 body）计入超时，默认走代理感知的 proxyFetch，错误转中文。
 * 瞬时错误（429/5xx/超时/网络抖动）按 RETRY_DELAYS_MS 退避重试；arXiv 请求串行且间隔 3s 以上。 */
async function fetchText(
  url,
  { timeoutMs = DEFAULT_SEARCH_TIMEOUT, accept = '*/*', fetchImpl, networkConfig, signal } = {},
) {
  const timeout = clampInt(timeoutMs, DEFAULT_SEARCH_TIMEOUT, 1000, 600000)
  const useCustomFetch = typeof fetchImpl === 'function'
  const isArxiv = String(url).startsWith(ARXIV_API)

  const requestOnce = async () => {
    const controller = new AbortController()
    const forwardAbort = () => controller.abort(signal && signal.reason)
    if (signal) {
      if (signal.aborted) forwardAbort()
      else signal.addEventListener('abort', forwardAbort, { once: true })
    }
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      controller.abort()
    }, timeout)
    try {
      const res = useCustomFetch
        ? await fetchImpl(url, {
            headers: { 'User-Agent': USER_AGENT, Accept: accept },
            redirect: 'follow',
            signal: controller.signal,
          })
        : await proxyFetch(url, {
            headers: { 'User-Agent': USER_AGENT, Accept: accept },
            redirect: 'follow',
            signal: controller.signal,
            timeoutMs: timeout,
            proxyConfig: networkConfig,
          })
      if (!res.ok) {
        const failure = new Error('检索失败：HTTP ' + res.status)
        failure.retryable = RETRYABLE_STATUS.has(res.status)
        const retryAfter = typeof res.headers?.get === 'function' ? res.headers.get('retry-after') : null
        const retryAfterMs = retryAfter === null || retryAfter === '' ? null : Number(retryAfter) * 1000
        failure.retryAfterMs = Number.isFinite(retryAfterMs) && retryAfterMs > 0 ? retryAfterMs : null
        throw failure
      }
      return await res.text()
    } catch (error) {
      if (signal && signal.aborted && !timedOut) throw new Error('检索失败：请求已取消')
      const message = safeErrorMessage(error)
      if (message.startsWith('检索失败')) throw error
      const failure = new Error(
        timedOut ? '检索失败：请求超时（' + timeout + 'ms）' : '检索失败：网络错误（' + message + '）',
      )
      failure.retryable = true
      throw failure
    } finally {
      clearTimeout(timer)
      if (signal) signal.removeEventListener('abort', forwardAbort)
    }
  }

  const runOnce = () => (isArxiv ? throughArxivQueue(signal, requestOnce) : requestOnce())

  for (let attempt = 1; ; attempt += 1) {
    try {
      return await runOnce()
    } catch (error) {
      const retryable = Boolean(error && error.retryable)
      if (!retryable || attempt > RETRY_DELAYS_MS.length || (signal && signal.aborted)) throw error
      const base = error.retryAfterMs || RETRY_DELAYS_MS[attempt - 1]
      await delayWithSignal(Math.min(base, RETRY_DELAY_CAP_MS) + Math.floor(Math.random() * 300), signal)
    }
  }
}

/**
 * 检索 arXiv。
 * 传了 id 就按 id_list 查（优先于 query），否则 search_query=all:<query>；
 * query 先 encodeURIComponent，多词保持原样交给 all:（空格 = AND）。
 */
export async function searchArxiv({
  query,
  id,
  limit = 10,
  timeoutMs = DEFAULT_SEARCH_TIMEOUT,
  fetchImpl,
  networkConfig,
  signal,
  start,
} = {}) {
  const max = clampInt(limit, 10, 1, 2000)
  const hasId = id !== undefined && id !== null && String(id).trim() !== ''
  const arxivId = hasId ? normalizeArxivId(id) : null
  if (hasId && arxivId === null) throw new Error('检索失败：无效的 arXiv ID（' + redactUserInfo(id) + '）')
  const keyword = typeof query === 'string' ? query.trim() : ''
  if (arxivId === null && keyword === '') throw new Error('检索失败：需要 query 或 id')
  const params =
    arxivId === null ? 'search_query=all:' + encodeURIComponent(keyword) : 'id_list=' + encodeURIComponent(arxivId)
  const startParam = start === undefined || start === null ? '' : '&start=' + clampInt(start, 0, 0, 2147483647)
  const xml = await fetchText(ARXIV_API + '?' + params + startParam + '&max_results=' + max, {
    timeoutMs,
    accept: 'application/atom+xml, application/xml;q=0.9, */*;q=0.8',
    fetchImpl,
    networkConfig,
    signal,
  })
  return { source: 'arxiv', items: parseArxivAtom(xml) }
}

/**
 * 把 OpenAlex 的 abstract_inverted_index 还原成文本。
 * 该字段是「词 → 它在摘要中的位置列表」，位置是全文词序号，与对象键顺序无关，
 * 所以必须按 position 填槽位、再按槽位顺序拼接。
 */
function abstractFromInvertedIndex(index) {
  if (!index || typeof index !== 'object' || Array.isArray(index)) return null
  const slots = []
  for (const [word, positions] of Object.entries(index)) {
    if (!Array.isArray(positions)) continue
    for (const position of positions) {
      const at = Number(position)
      if (Number.isInteger(at) && at >= 0) slots[at] = word
    }
  }
  const text = slots.filter((word) => typeof word === 'string').join(' ').trim()
  return text === '' ? null : text
}

/** 外部书目字段只接受非空字符串，不能让对象穿透或阻断合法备用字段。 */
function openAlexString(value) {
  return typeof value === 'string' && value.trim() !== '' ? value : null
}

/** 期刊/会议名：优先 primary_location.source，旧响应里可能是 host_venue。 */
function pickVenue(work) {
  return openAlexString(work.primary_location?.source?.display_name) || openAlexString(work.host_venue?.display_name)
}

/** 从 OpenAlex work 尽力还原 arXiv 编号，便于与 arXiv 源精确跨源去重。 */
function extractOpenAlexArxivId(work, normalizedDoi) {
  const candidates = []
  if (work.ids && typeof work.ids.arxiv === 'string') candidates.push(work.ids.arxiv)
  if (normalizedDoi && /^10\.48550\/arxiv\./i.test(normalizedDoi)) {
    candidates.push(normalizedDoi.replace(/^10\.48550\/arxiv\./i, ''))
  }
  const best = work.best_oa_location
  const primary = work.primary_location
  if (best && best.pdf_url) candidates.push(best.pdf_url)
  if (best && best.landing_page_url) candidates.push(best.landing_page_url)
  if (primary && primary.pdf_url) candidates.push(primary.pdf_url)
  if (primary && primary.landing_page_url) candidates.push(primary.landing_page_url)
  for (const candidate of candidates) {
    const id = normalizeArxivId(candidate)
    if (id !== null) return id
  }
  return null
}

/**
 * 解析 OpenAlex 响应（搜索结果 { results: [...] } 或单条 work 对象）。
 * 纯函数（导出是为了让测试脚本能直接喂 fixture）。
 */
export function parseOpenAlexWorks(payload) {
  if (!payload || typeof payload !== 'object') return []
  const works = Array.isArray(payload.results) ? payload.results : [payload]
  return works
    .filter(
      (work) =>
        work &&
        typeof work === 'object' &&
        (typeof work.id === 'string' || typeof work.doi === 'string' || typeof work.title === 'string'),
    )
    .map((work) => {
      const best = work.best_oa_location
      const primary = work.primary_location
      const rawId = openAlexString(work.id)
      const openalexId = /W\d+$/.exec(rawId || '')
      const doi = normalizeDoi(openAlexString(work.doi))
      const published =
        typeof work.publication_date === 'string' && work.publication_date.trim() !== ''
          ? work.publication_date.trim()
          : null
      const updatedAt =
        typeof work.updated_date === 'string' && work.updated_date.trim() !== '' ? work.updated_date.trim() : null
      const year = Number.isInteger(work.publication_year)
        ? work.publication_year
        : published && /^\d{4}/.test(published)
          ? Number(published.slice(0, 4))
          : null
      return {
        // OpenAlex 的 work.id 是 https://openalex.org/W123 形式，返回裸 ID 更方便当键用。
        id: openalexId ? openalexId[0] : rawId,
        arxivId: extractOpenAlexArxivId(work, doi),
        doi,
        title: openAlexString(work.title) || openAlexString(work.display_name),
        authors: Array.isArray(work.authorships)
          ? work.authorships.map((entry) => openAlexString(entry?.author?.display_name)).filter(Boolean)
          : [],
        year,
        published,
        publishedAt: published,
        updatedAt,
        venue: pickVenue(work),
        abstract: abstractFromInvertedIndex(work.abstract_inverted_index),
        // 有 OA 版本时优先 best_oa_location 的 PDF；没有就是 null。
        pdfUrl: openAlexString(best?.pdf_url) || openAlexString(primary?.pdf_url),
        url:
          openAlexString(best?.landing_page_url) ||
          openAlexString(primary?.landing_page_url) ||
          openAlexString(work.doi) || rawId,
      }
    })
}

/** DOI 允许出现斜杠，斜杠必须留在路径分隔位，所以逐段编码后再拼。 */
function encodeDoiPath(doi) {
  return doi
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/')
}

/** 检索 OpenAlex；传 doi 查单条（/works/https://doi.org/<doi>），否则按关键词搜。 */
export async function searchOpenAlex({
  query,
  doi,
  limit = 10,
  timeoutMs = DEFAULT_SEARCH_TIMEOUT,
  fetchImpl,
  networkConfig,
  signal,
  page,
  includePageMetadata = false,
} = {}) {
  const max = clampInt(limit, 10, 1, 200)
  const hasDoi = doi !== undefined && doi !== null && String(doi).trim() !== ''
  const normalizedDoi = hasDoi ? normalizeDoi(doi) : null
  if (hasDoi && normalizedDoi === null) throw new Error('检索失败：无效的 DOI（' + redactUserInfo(doi) + '）')
  const keyword = typeof query === 'string' ? query.trim() : ''
  if (normalizedDoi === null && keyword === '') throw new Error('检索失败：需要 query 或 doi')
  const pageParam = page === undefined || page === null ? '' : '&page=' + clampInt(page, 1, 1, 1000)
  const url =
    normalizedDoi === null
      ? OPENALEX_API + '/works?search=' + encodeURIComponent(keyword) + '&per-page=' + max + pageParam
      : OPENALEX_API + '/works/https://doi.org/' + encodeDoiPath(normalizedDoi)
  const body = await fetchText(url, { timeoutMs, accept: 'application/json', fetchImpl, networkConfig, signal })
  let payload
  try {
    payload = JSON.parse(body)
  } catch {
    throw new Error('检索失败：OpenAlex 返回的不是合法 JSON')
  }
  return {
    source: 'openalex',
    items: parseOpenAlexWorks(payload),
    ...(includePageMetadata ? { totalCount: openAlexCount(payload) } : {}),
  }
}

export function buildCnkiSearchUrl(queryOrTitle) {
  const q = String(queryOrTitle || '').trim()
  return q ? CNKI_SEARCH_BASE + encodeURIComponent(q) : 'https://kns.cnki.net/kns8s/'
}

function stripJatsXml(raw) {
  if (typeof raw !== 'string' || raw.trim() === '') return null
  const text = decodeXmlEntities(raw.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim()
  return text || null
}

function crossrefDateOf(work) {
  for (const field of ['published-print', 'published-online', 'published', 'issued', 'created']) {
    const parts = work?.[field]?.['date-parts']?.[0]
    if (Array.isArray(parts) && Number.isInteger(parts[0]) && parts[0] > 0) {
      const y = String(parts[0]).padStart(4, '0')
      const m = Number.isInteger(parts[1]) && parts[1] >= 1 && parts[1] <= 12 ? String(parts[1]).padStart(2, '0') : null
      const d = Number.isInteger(parts[2]) && parts[2] >= 1 && parts[2] <= 31 ? String(parts[2]).padStart(2, '0') : null
      return {
        year: parts[0],
        published: m ? (d ? `${y}-${m}-${d}` : `${y}-${m}`) : y,
      }
    }
  }
  return { year: null, published: null }
}

/** 解析 Crossref API 响应（列表或单条 DOI work）。纯函数，便于离线测试。 */
export function parseCrossrefWorks(payload) {
  if (!payload || typeof payload !== 'object') return []
  const msg = payload.message && typeof payload.message === 'object' ? payload.message : payload
  const works = Array.isArray(msg.items) ? msg.items : msg.DOI || msg.title ? [msg] : []
  return works
    .filter((work) => work && typeof work === 'object' && (work.DOI || (Array.isArray(work.title) && work.title[0]) || typeof work.title === 'string'))
    .map((work) => {
      const titleRaw = Array.isArray(work.title) ? work.title[0] : work.title
      const title = typeof titleRaw === 'string' ? decodeXmlEntities(titleRaw).replace(/\s+/g, ' ').trim() : ''
      const doi = normalizeDoi(typeof work.DOI === 'string' ? work.DOI : '')
      const authors = Array.isArray(work.author)
        ? work.author
            .map((a) => {
              if (!a || typeof a !== 'object') return ''
              if (a.name) return String(a.name).trim()
              return [a.given, a.family].filter(Boolean).join(' ').trim()
            })
            .filter(Boolean)
        : []
      const { year, published } = crossrefDateOf(work)
      const venueRaw = Array.isArray(work['container-title']) ? work['container-title'][0] : work['container-title']
      const venue = typeof venueRaw === 'string' && venueRaw.trim() ? venueRaw.trim() : (typeof work.publisher === 'string' ? work.publisher.trim() : null)
      const links = Array.isArray(work.link) ? work.link : []
      const pdfLink = links.find((l) => l && typeof l.URL === 'string' && /pdf/i.test(String(l['content-type'] || '')))
      const url = (typeof work.URL === 'string' && work.URL.trim()) || (doi ? 'https://doi.org/' + encodeDoiPath(doi) : null)
      return {
        id: doi ? 'cr:' + doi : 'cr:' + fingerprint(title + '|' + (year || '')),
        arxivId: null,
        doi,
        title,
        authors,
        year,
        published,
        publishedAt: published,
        updatedAt: null,
        venue,
        abstract: stripJatsXml(work.abstract),
        pdfUrl: pdfLink ? toHttps(pdfLink.URL.trim()) : null,
        url: url ? toHttps(url) : null,
        citations: Number.isInteger(work['is-referenced-by-count']) ? work['is-referenced-by-count'] : null,
        source: 'crossref',
        sources: ['crossref'],
        ...(CJK_TITLE_RE.test(title) ? { cnkiUrl: buildCnkiSearchUrl(title) } : {}),
      }
    })
    .filter((item) => item.title !== '')
}

/** 检索 Crossref（全球期刊/会议及中文 DOI 期刊，免 Key 零依赖）。 */
export async function searchCrossref({
  query,
  doi,
  limit = 10,
  offset = 0,
  timeoutMs = DEFAULT_SEARCH_TIMEOUT,
  fetchImpl,
  networkConfig,
  signal,
  includePageMetadata = false,
} = {}) {
  const max = clampInt(limit, 10, 1, 100)
  const hasDoi = doi !== undefined && doi !== null && String(doi).trim() !== ''
  const normalizedDoi = hasDoi ? normalizeDoi(doi) : null
  if (hasDoi && normalizedDoi === null) throw new Error('检索失败：无效的 DOI（' + redactUserInfo(doi) + '）')
  const keyword = typeof query === 'string' ? query.trim() : ''
  if (normalizedDoi === null && keyword === '') throw new Error('检索失败：需要 query 或 doi')
  const safeOffset = clampInt(offset, 0, 0, 10000)
  const url = normalizedDoi
    ? CROSSREF_API + '/works/' + encodeDoiPath(normalizedDoi)
    : CROSSREF_API + '/works?query=' + encodeURIComponent(keyword) + '&rows=' + max + '&offset=' + safeOffset
  const body = await fetchText(url, { timeoutMs, accept: 'application/json', fetchImpl, networkConfig, signal })
  let payload
  try {
    payload = JSON.parse(body)
  } catch {
    throw new Error('检索失败：Crossref 返回的不是合法 JSON')
  }
  const rawTotal = payload?.message?.['total-results']
  const totalCount = Number.isInteger(rawTotal) && rawTotal >= 0 ? rawTotal : null
  return {
    source: 'crossref',
    items: parseCrossrefWorks(payload),
    ...(includePageMetadata ? { totalCount } : {}),
  }
}

/** 解析 PubMed esummary JSON 响应。纯函数，便于离线测试。 */
export function parsePubMedSummary(payload, idOrder = null) {
  const result = payload && typeof payload === 'object' ? payload.result : null
  if (!result || typeof result !== 'object') return []
  const uids = Array.isArray(idOrder) && idOrder.length > 0
    ? idOrder.map((id) => String(id))
    : Array.isArray(result.uids)
      ? result.uids.map((id) => String(id))
      : []
  const items = []
  for (const uid of uids) {
    const rec = result[uid]
    if (!rec || typeof rec !== 'object') continue
    const title = decodeXmlEntities(String(rec.title || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()).replace(/\.$/, '')
    if (!title) continue
    const authors = Array.isArray(rec.authors)
      ? rec.authors.map((a) => (a && typeof a.name === 'string' ? a.name.trim() : '')).filter(Boolean)
      : []
    const articleIds = Array.isArray(rec.articleids) ? rec.articleids : []
    const doiEntry = articleIds.find((e) => e && String(e.idtype || '').toLowerCase() === 'doi' && e.value)
    const pmcEntry = articleIds.find((e) => e && String(e.idtype || '').toLowerCase() === 'pmc' && e.value)
    const doi = doiEntry ? normalizeDoi(String(doiEntry.value)) : null
    const pmcid = pmcEntry ? String(pmcEntry.value).trim() : null
    const pubDateStr = String(rec.pubdate || rec.epubdate || '').trim()
    const yearMatch = /\b((?:19|20)\d{2})\b/.exec(pubDateStr)
    const year = yearMatch ? Number(yearMatch[1]) : null
    const venue = String(rec.fulljournalname || rec.source || '').trim() || null
    items.push({
      id: 'pmid:' + uid,
      pmid: uid,
      pmcid,
      arxivId: null,
      doi,
      title,
      authors,
      year,
      published: pubDateStr || (year ? String(year) : null),
      publishedAt: pubDateStr || (year ? String(year) : null),
      updatedAt: null,
      venue,
      abstract: null,
      pdfUrl: pmcid && /^PMC\d+$/i.test(pmcid) ? `https://pmc.ncbi.nlm.nih.gov/articles/${pmcid.toUpperCase()}/pdf/` : null,
      url: `https://pubmed.ncbi.nlm.nih.gov/${encodeURIComponent(uid)}/`,
      source: 'pubmed',
      sources: ['pubmed'],
      ...(CJK_TITLE_RE.test(title) ? { cnkiUrl: buildCnkiSearchUrl(title) } : {}),
    })
  }
  return items
}

/** 检索 PubMed（NCBI E-utilities 官方免费接口，免 Key，覆盖生物医学与 PMC 开放 PDF）。 */
export async function searchPubMed({
  query,
  limit = 10,
  offset = 0,
  timeoutMs = DEFAULT_SEARCH_TIMEOUT,
  fetchImpl,
  networkConfig,
  signal,
  includePageMetadata = false,
} = {}) {
  const keyword = typeof query === 'string' ? query.trim() : ''
  if (keyword === '') throw new Error('检索失败：需要 query')
  const max = clampInt(limit, 10, 1, 100)
  const safeOffset = clampInt(offset, 0, 0, 9999)
  const searchUrl =
    PUBMED_API +
    '/esearch.fcgi?db=pubmed&term=' +
    encodeURIComponent(keyword) +
    '&retmode=json&retmax=' +
    max +
    '&retstart=' +
    safeOffset
  const searchBody = await fetchText(searchUrl, { timeoutMs, accept: 'application/json', fetchImpl, networkConfig, signal })
  let searchPayload
  try {
    searchPayload = JSON.parse(searchBody)
  } catch {
    throw new Error('检索失败：PubMed 返回的不是合法 JSON')
  }
  const es = searchPayload?.esearchresult || {}
  const searchError = searchPayload?.ERROR || searchPayload?.error || es.ERROR || es.error
  if (searchError) throw new Error('检索失败：PubMed ESearch：' + String(searchError))
  const idList = Array.isArray(es.idlist) ? es.idlist.map((v) => String(v)).filter(Boolean) : []
  const rawCount = Number(es.count)
  const totalCount = Number.isInteger(rawCount) && rawCount >= 0 ? rawCount : null
  if (idList.length === 0) {
    return {
      source: 'pubmed',
      items: [],
      ...(includePageMetadata ? { totalCount, fetchedCount: 0 } : {}),
    }
  }
  const summaryUrl =
    PUBMED_API + '/esummary.fcgi?db=pubmed&id=' + encodeURIComponent(idList.join(',')) + '&retmode=json'
  const summaryBody = await fetchText(summaryUrl, { timeoutMs, accept: 'application/json', fetchImpl, networkConfig, signal })
  let summaryPayload
  try {
    summaryPayload = JSON.parse(summaryBody)
  } catch {
    throw new Error('检索失败：PubMed 摘要接口返回的不是合法 JSON')
  }
  const summaryError = summaryPayload?.ERROR || summaryPayload?.error || summaryPayload?.result?.ERROR || summaryPayload?.result?.error
  if (summaryError) throw new Error('检索失败：PubMed ESummary：' + String(summaryError))
  // Commit the source page only when every requested UID has a summary. On failure,
  // the shared paginator retains this page's position and publishes no partial items.
  for (const uid of idList) {
    const record = summaryPayload?.result?.[uid]
    if (!record || typeof record !== 'object' || record.ERROR || record.error) {
      throw new Error('检索失败：PubMed ESummary UID ' + uid + '：' + String(record?.ERROR || record?.error || '缺少摘要记录'))
    }
  }
  return {
    source: 'pubmed',
    items: parsePubMedSummary(summaryPayload, idList),
    ...(includePageMetadata ? { totalCount, fetchedCount: idList.length } : {}),
  }
}

/** 解析 Semantic Scholar Graph API 响应。纯函数，便于离线测试。 */
export function parseSemanticScholarWorks(payload) {
  if (!payload || typeof payload !== 'object') return []
  const works = Array.isArray(payload.data) ? payload.data : payload.paperId || payload.title ? [payload] : []
  return works
    .filter((w) => w && typeof w === 'object' && typeof w.title === 'string' && w.title.trim() !== '')
    .map((w) => {
      const title = w.title.trim()
      const ext = w.externalIds && typeof w.externalIds === 'object' ? w.externalIds : {}
      const doi = normalizeDoi(ext.DOI || '')
      const arxivId = normalizeArxivId(ext.ArXiv || '')
      const year = Number.isInteger(w.year) ? w.year : null
      const published = typeof w.publicationDate === 'string' && w.publicationDate.trim() ? w.publicationDate.trim() : (year ? String(year) : null)
      const pdfUrl = w.openAccessPdf && typeof w.openAccessPdf.url === 'string' && w.openAccessPdf.url.trim()
        ? toHttps(w.openAccessPdf.url.trim())
        : arxivId
          ? `https://arxiv.org/pdf/${arxivId}.pdf`
          : null
      return {
        id: w.paperId ? 's2:' + String(w.paperId) : 's2:' + fingerprint(title + '|' + (year || '')),
        arxivId,
        doi,
        title,
        authors: Array.isArray(w.authors) ? w.authors.map((a) => (a && typeof a.name === 'string' ? a.name.trim() : '')).filter(Boolean) : [],
        year,
        published,
        publishedAt: published,
        updatedAt: null,
        venue: typeof w.venue === 'string' && w.venue.trim() ? w.venue.trim() : null,
        abstract: typeof w.abstract === 'string' && w.abstract.trim() ? w.abstract.trim() : null,
        pdfUrl,
        url: typeof w.url === 'string' && w.url.trim() ? toHttps(w.url.trim()) : (doi ? 'https://doi.org/' + encodeDoiPath(doi) : null),
        citations: Number.isInteger(w.citationCount) ? w.citationCount : null,
        source: 'semanticscholar',
        sources: ['semanticscholar'],
        ...(CJK_TITLE_RE.test(title) ? { cnkiUrl: buildCnkiSearchUrl(title) } : {}),
      }
    })
}

/** 检索 Semantic Scholar Graph API（带引用数与 Open Access PDF，未鉴权限流时上层优雅降级）。 */
export async function searchSemanticScholar({
  query,
  limit = 10,
  offset = 0,
  timeoutMs = DEFAULT_SEARCH_TIMEOUT,
  fetchImpl,
  networkConfig,
  signal,
  includePageMetadata = false,
} = {}) {
  const keyword = typeof query === 'string' ? query.trim() : ''
  if (keyword === '') throw new Error('检索失败：需要 query')
  const max = clampInt(limit, 10, 1, 100)
  const safeOffset = clampInt(offset, 0, 0, 9999)
  const fields = 'paperId,title,authors,year,venue,abstract,url,externalIds,openAccessPdf,citationCount,publicationDate'
  const url =
    SEMANTIC_SCHOLAR_API +
    '/paper/search?query=' +
    encodeURIComponent(keyword) +
    '&limit=' +
    max +
    '&offset=' +
    safeOffset +
    '&fields=' +
    fields
  const body = await fetchText(url, { timeoutMs, accept: 'application/json', fetchImpl, networkConfig, signal })
  let payload
  try {
    payload = JSON.parse(body)
  } catch {
    throw new Error('检索失败：Semantic Scholar 返回的不是合法 JSON')
  }
  const totalCount = Number.isInteger(payload?.total) && payload.total >= 0 ? payload.total : null
  return {
    source: 'semanticscholar',
    items: parseSemanticScholarWorks(payload),
    ...(includePageMetadata ? { totalCount } : {}),
  }
}

/**
 * 检索中文学术索引（OpenAlex 中文文献专库 filter=language:zh），覆盖知网/万方/维普收录中文期刊，
 * 并自动为每条中文论文附加知网合规直达查全文链接（不绕过知网验证码/付费墙）。
 */
export async function searchChineseAcademic({
  query,
  limit = 10,
  page = 1,
  timeoutMs = DEFAULT_SEARCH_TIMEOUT,
  fetchImpl,
  networkConfig,
  signal,
  includePageMetadata = false,
} = {}) {
  const keyword = typeof query === 'string' ? query.trim() : ''
  if (keyword === '') throw new Error('检索失败：需要 query')
  const max = clampInt(limit, 10, 1, 200)
  const safePage = clampInt(page, 1, 1, 1000)
  const url =
    OPENALEX_API +
    '/works?search=' +
    encodeURIComponent(keyword) +
    '&filter=language:zh&per-page=' +
    max +
    '&page=' +
    safePage
  const body = await fetchText(url, { timeoutMs, accept: 'application/json', fetchImpl, networkConfig, signal })
  let payload
  try {
    payload = JSON.parse(body)
  } catch {
    throw new Error('检索失败：中文学术索引（OpenAlex）返回的不是合法 JSON')
  }
  const items = parseOpenAlexWorks(payload).map((item) => ({
    ...item,
    source: 'cn',
    sources: ['cn'],
    cnkiUrl: buildCnkiSearchUrl(item.title || keyword),
  }))
  return {
    source: 'cn',
    items,
    ...(includePageMetadata ? { totalCount: openAlexCount(payload) } : {}),
  }
}

/** 合并去重键：标题压成小写单空格 + 年份。 */
function dedupeKey(item) {
  const title = String((item && item.title) || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
  if (title === '') return ''
  const year = item.year === null || item.year === undefined ? '' : String(item.year)
  return title + '|' + year
}

/**
 * 并行检索两个源并合并去重。
 * 交错合并（arxiv[0], openalex[0], arxiv[1], ...）：如果直接拼接，arXiv 命中多时
 * 会把 limit 全占满，OpenAlex 特意找的 OA PDF 一条都看不到。
 * 单源失败不影响结果；两个都失败才抛错。
 */
export async function searchBoth({
  query,
  limit = 8,
  timeoutMs = DEFAULT_SEARCH_TIMEOUT,
  fetchImpl,
  networkConfig,
} = {}) {
  const keyword = typeof query === 'string' ? query.trim() : ''
  if (keyword === '') throw new Error('检索失败：需要 query')
  const max = clampInt(limit, 8, 1, 50)
  const settled = await Promise.allSettled([
    searchArxiv({ query: keyword, limit: max, timeoutMs, fetchImpl, networkConfig }),
    searchOpenAlex({ query: keyword, limit: max, timeoutMs, fetchImpl, networkConfig }),
  ])
  if (settled.every((entry) => entry.status === 'rejected')) {
    const reasons = settled.map((entry) => (entry.status === 'rejected' ? messageOf(entry.reason) : ''))
    throw new Error('检索失败：arXiv 与 OpenAlex 均不可用（' + reasons.join('；') + '）')
  }
  const arxivItems = settled[0].status === 'fulfilled' ? settled[0].value.items : []
  const openalexItems = settled[1].status === 'fulfilled' ? settled[1].value.items : []
  // 单源失败不能静默：否则界面只会「结果变少」，用户看不出是 OpenAlex 限流了
  const warnings = []
  if (settled[0].status === 'rejected') warnings.push('arXiv 不可用：' + messageOf(settled[0].reason))
  if (settled[1].status === 'rejected') warnings.push('OpenAlex 不可用：' + messageOf(settled[1].reason))
  const merged = []
  const rounds = Math.max(arxivItems.length, openalexItems.length)
  for (let i = 0; i < rounds; i += 1) {
    if (arxivItems[i]) merged.push(arxivItems[i])
    if (openalexItems[i]) merged.push(openalexItems[i])
  }
  const seen = new Set()
  const items = []
  for (const item of merged) {
    const key = dedupeKey(item)
    if (key !== '' && seen.has(key)) continue
    if (key !== '') seen.add(key)
    items.push(item)
    if (items.length >= max) break
  }
  return warnings.length > 0 ? { items, warnings } : { items }
}

const ONLINE_SOURCE_LABELS = Object.freeze({
  arxiv: 'arXiv',
  openalex: 'OpenAlex',
  crossref: 'Crossref',
  pubmed: 'PubMed',
  semanticscholar: 'Semantic Scholar',
  cn: '中文学术（OpenAlex 中文）',
})

const VALID_ONLINE_SOURCES = new Set([
  'both',
  'all',
  'cn',
  'cnki',
  'arxiv',
  'openalex',
  'crossref',
  'pubmed',
  'semanticscholar',
])

const PAGE_BASED_PROVIDERS = new Set(['openalex', 'cn'])

function expectedProviderPageSize(providers, provider, max) {
  if (providers.length <= 1) return max
  if (providers.length === 2) {
    const half = Math.ceil(max / 2)
    return provider === providers[0] ? half : Math.max(1, max - half)
  }
  const idx = providers.indexOf(provider)
  const base = Math.floor(max / providers.length)
  const extra = idx >= 0 && idx < max % providers.length ? 1 : 0
  return Math.max(1, base + extra)
}

function maxProviderPosition(provider, pageSize) {
  if (PAGE_BASED_PROVIDERS.has(provider)) return Math.min(1000, Math.floor(10000 / pageSize))
  if (provider === 'crossref') return 10000
  if (provider === 'pubmed' || provider === 'semanticscholar') return 9999
  return 2147483647
}

/** 分页在线检索。游标绑定规范化查询和来源；每个来源独立推进，失败源保留位置供重试。 */
export async function searchOnlinePage({
  query,
  id,
  doi,
  source = 'both',
  limit = 100,
  cursor,
  timeoutMs = DEFAULT_SEARCH_TIMEOUT,
  signal,
  fetchImpl,
  networkConfig,
} = {}) {
  const keyword = typeof query === 'string' ? query.trim().replace(/\s+/g, ' ') : ''
  const rawSource = String(source === undefined ? 'both' : source).trim().toLowerCase()
  if (!VALID_ONLINE_SOURCES.has(rawSource)) {
    throw new Error('检索失败：不支持的数据源（' + redactUserInfo(rawSource) + '）')
  }
  const requestedSource = rawSource === 'cnki' ? 'cn' : rawSource
  const max = clampInt(limit, 100, 1, 100)
  const normalizedId = id ? normalizeArxivId(String(id)) : normalizeArxivId(keyword)
  const normalizedDoi = doi ? normalizeDoi(String(doi)) : normalizeDoi(keyword)
  if (id && !normalizedId) throw new Error('检索失败：无效的 arXiv ID（' + redactUserInfo(id) + '）')
  if (doi && !normalizedDoi) throw new Error('检索失败：无效的 DOI（' + redactUserInfo(doi) + '）')
  if (!normalizedId && !normalizedDoi && !keyword) throw new Error('检索失败：需要 query、arXiv ID 或 DOI')

  const exact = Boolean(normalizedId || normalizedDoi)
  const providers = normalizedDoi
    ? [requestedSource === 'crossref' ? 'crossref' : 'openalex']
    : normalizedId
      ? ['arxiv']
      : requestedSource === 'both'
        ? ['arxiv', 'openalex']
        : requestedSource === 'all'
          ? ['arxiv', 'openalex', 'crossref', 'pubmed', 'semanticscholar']
          : requestedSource === 'cn'
            ? ['cn', 'crossref']
            : [requestedSource]
  const binding = fingerprint({
    query: keyword.toLocaleLowerCase(),
    id: normalizedId || null,
    doi: normalizedDoi || null,
    source: requestedSource,
    providers,
  })
  let state
  if (cursor !== undefined && cursor !== null) {
    state = decodePageCursor(cursor, 'search')
    if (state.binding !== binding || state.limit !== max || !state.providers || typeof state.providers !== 'object') {
      throw new Error('检索失败：分页游标与当前查询/来源/每页数量不匹配，请重新检索')
    }
    if (state.nextProvider !== undefined && (!Number.isInteger(state.nextProvider) || state.nextProvider < 0 || state.nextProvider >= providers.length)) {
      throw new Error('检索失败：分页游标来源队列无效，请重新检索')
    }
    for (const provider of providers) {
      const entry = state.providers[provider]
      const expectedPageSize = expectedProviderPageSize(providers, provider, max)
      const maxPosition = maxProviderPosition(provider, expectedPageSize)
      if (!entry || !Number.isInteger(entry.position) || entry.position < 0 || entry.position > maxPosition || typeof entry.done !== 'boolean' || entry.pageSize !== expectedPageSize) {
        throw new Error('检索失败：分页游标位置无效，请重新检索')
      }
    }
  } else {
    state = {
      v: 1,
      kind: 'search',
      binding,
      limit: max,
      providers: Object.fromEntries(providers.map((provider) => [provider, {
        position: PAGE_BASED_PROVIDERS.has(provider) ? 1 : 0,
        done: false,
        pageSize: expectedProviderPageSize(providers, provider, max),
      }])),
    }
  }

  const partialErrors = []
  const warnings = []
  // A small budget cannot consume more sources than max: rotate without advancing unrequested sources.
  let activeProviders = providers
  if (providers.length > max) {
    activeProviders = []
    for (let checked = 0; checked < providers.length && activeProviders.length < max; checked += 1) {
      const index = state.nextProvider ?? 0
      state.nextProvider = (index + 1) % providers.length
      if (!state.providers[providers[index]].done) activeProviders.push(providers[index])
    }
  }
  const fetched = await Promise.all(activeProviders.map(async (provider) => {
    const current = state.providers[provider]
    if (current.done) return { provider, items: [] }
    if (signal && signal.aborted) return { provider, error: new Error('检索失败：请求已取消') }
    try {
      let result
      if (provider === 'arxiv') {
        result = await searchArxiv({ query: keyword, id: normalizedId || undefined, limit: current.pageSize, start: current.position, timeoutMs, signal, fetchImpl, networkConfig })
      } else if (provider === 'openalex') {
        result = await searchOpenAlex({ query: keyword, doi: normalizedDoi || undefined, limit: current.pageSize, page: current.position, includePageMetadata: true, timeoutMs, signal, fetchImpl, networkConfig })
      } else if (provider === 'cn') {
        result = await searchChineseAcademic({ query: keyword, limit: current.pageSize, page: current.position, includePageMetadata: true, timeoutMs, signal, fetchImpl, networkConfig })
      } else if (provider === 'crossref') {
        result = await searchCrossref({ query: keyword, doi: normalizedDoi || undefined, limit: current.pageSize, offset: current.position, includePageMetadata: true, timeoutMs, signal, fetchImpl, networkConfig })
      } else if (provider === 'pubmed') {
        result = await searchPubMed({ query: keyword, limit: current.pageSize, offset: current.position, includePageMetadata: true, timeoutMs, signal, fetchImpl, networkConfig })
      } else if (provider === 'semanticscholar') {
        result = await searchSemanticScholar({ query: keyword, limit: current.pageSize, offset: current.position, includePageMetadata: true, timeoutMs, signal, fetchImpl, networkConfig })
      } else {
        throw new Error('不支持的数据源：' + provider)
      }
      const count = Number.isInteger(result.fetchedCount) ? result.fetchedCount : result.items.length
      if (exact || count < current.pageSize) {
        current.done = true
      } else if (PAGE_BASED_PROVIDERS.has(provider)) {
        const nextPosition = current.position + 1
        const maxPage = maxProviderPosition(provider, current.pageSize)
        const totalCount = result.totalCount
        current.done = totalCount !== null && totalCount !== undefined && current.position * current.pageSize >= totalCount
        if (!current.done && current.position >= maxPage) {
          current.done = true
          warnings.push((ONLINE_SOURCE_LABELS[provider] || provider) + ' 已到达分页上限（最多 1000 页/10000 条），可能仍有更多结果。')
        } else if (!current.done) {
          current.position = nextPosition
        }
      } else {
        const nextPosition = current.position + current.pageSize
        const maxPos = maxProviderPosition(provider, current.pageSize)
        const totalCount = result.totalCount
        if (totalCount !== null && totalCount !== undefined && nextPosition >= totalCount) {
          current.done = true
        } else if (nextPosition > maxPos) {
          current.done = true
        } else {
          current.position = nextPosition
        }
      }
      return { provider, items: result.items }
    } catch (error) {
      return { provider, error }
    }
  }))
  const all = []
  for (const result of fetched) {
    if (result.error) {
      const message = safeErrorMessage(result.error)
      partialErrors.push({ source: result.provider, message })
      warnings.push((ONLINE_SOURCE_LABELS[result.provider] || result.provider) + ' 暂不可用：' + message)
    } else {
      all.push(...result.items.map((item) => ({
        ...item,
        source: item.source || result.provider,
        sources: item.sources || [result.provider],
        ...(!item.cnkiUrl && CJK_TITLE_RE.test(String(item.title || '')) ? { cnkiUrl: buildCnkiSearchUrl(item.title) } : {}),
      })))
    }
  }
  const items = mergeFeedItems(all, { limit: max })
  const hasMore = !exact && providers.some((provider) => !state.providers[provider].done)
  return {
    items,
    nextCursor: hasMore ? encodePageCursor(state) : null,
    hasMore,
    warnings: [...new Set(warnings)],
    partialErrors,
  }
}

/** 超限提示：默认 200MB 时显示整数，非整数上限保留一位小数。 */
function pdfTooLarge(maxBytes) {
  const mb = maxBytes / (1024 * 1024)
  return 'PDF 超过 ' + (Number.isInteger(mb) ? String(mb) : mb.toFixed(1)) + 'MB 上限'
}

/** 本地写盘错误（权限/磁盘满/路径不存在）与网络错误区分开，提示才有意义。 */
function isFileWriteError(error) {
  const code = String((error && error.code) || '')
  return ['EACCES', 'EPERM', 'ENOSPC', 'ENOENT', 'EBUSY', 'EEXIST', 'EISDIR', 'ENOTDIR'].includes(code)
}

function toDownloadError(error, timedOut, timeoutMs) {
  const message = messageOf(error)
  if (message.startsWith('下载失败') || message === '下载内容不是 PDF' || message.startsWith('PDF 超过')) return error
  if (timedOut) return new Error('下载失败：超时（' + timeoutMs + 'ms）')
  if (isFileWriteError(error)) return new Error('下载失败：写入文件失败（' + message + '）')
  return new Error('下载失败：网络错误（' + message + '）')
}

async function removeQuietly(file) {
  try {
    await fsp.unlink(file)
  } catch {
    /* 临时文件不存在就没什么可删的 */
  }
}

/**
 * 流式下载 PDF 到 destPath。
 *
 * 先写 destPath.tmp，成功后再 rename：中途失败/超时不会留下一个「看起来像论文」
 * 的半截文件。HTTP 200 不代表内容是 PDF（例如反爬页、登录页），所以校验前 5 字节
 * 的 %PDF-；content-length 明显超限时提前拒绝，避免白下载几百 MB。
 */
export async function downloadPdf(
  url,
  destPath,
  { timeoutMs = DEFAULT_DOWNLOAD_TIMEOUT, maxBytes = DEFAULT_MAX_BYTES, fetchImpl, networkConfig, signal } = {},
) {
  let target
  try {
    target = new URL(String(url))
  } catch {
    throw new Error('下载失败：无效的链接')
  }
  if (target.protocol !== 'http:' && target.protocol !== 'https:') throw new Error('下载失败：只支持 http(s) 链接')
  if (
    (target.hostname === 'arxiv.org' || target.hostname === 'www.arxiv.org') &&
    target.pathname.startsWith('/pdf/')
  ) {
    target.protocol = 'https:'
    target.hostname = 'export.arxiv.org'
  }
  if (typeof destPath !== 'string' || destPath.trim() === '') throw new Error('下载失败：保存路径无效')
  const filePath = path.resolve(destPath)
  const tmpPath = filePath + '.tmp'
  const limit = clampInt(maxBytes, DEFAULT_MAX_BYTES, 1, Number.MAX_SAFE_INTEGER)
  const timeout = clampInt(timeoutMs, DEFAULT_DOWNLOAD_TIMEOUT, 1000, 3600000)
  const useCustomFetch = typeof fetchImpl === 'function'
  await fsp.mkdir(path.dirname(filePath), { recursive: true })

  const controller = new AbortController()
  const forwardAbort = () => controller.abort(signal.reason)
  let timedOut = false
  let timer = null
  let handle = null
  let bytes = 0
  try {
    if (signal) {
      if (signal.aborted) forwardAbort()
      else signal.addEventListener('abort', forwardAbort, { once: true })
    }
    controller.signal.throwIfAborted()
    timer = setTimeout(() => {
      timedOut = true
      controller.abort()
    }, timeout)
    const res = useCustomFetch
      ? await fetchImpl(target, {
          headers: { 'User-Agent': USER_AGENT, Accept: 'application/pdf, */*' },
          redirect: 'follow',
          signal: controller.signal,
        })
      : await proxyFetch(target, {
          headers: { 'User-Agent': USER_AGENT, Accept: 'application/pdf, */*' },
          redirect: 'follow',
          signal: controller.signal,
          timeoutMs: timeout,
          proxyConfig: networkConfig,
        })
    if (!res.ok) throw new Error('下载失败：HTTP ' + res.status)
    // 只拒绝「https 被降级成 http」；本来就给的是 http 链接时放行（arXiv 老链接常见）
    if (target.protocol === 'https:' && String(res.url || '').startsWith('http://')) {
      throw new Error('下载失败：链接被重定向到明文 http，已拒绝')
    }
    const declared = Number(res.headers.get('content-length'))
    if (Number.isFinite(declared) && declared > limit) throw new Error(pdfTooLarge(limit))
    if (!res.body) throw new Error('下载失败：响应没有内容')

    handle = await fsp.open(tmpPath, 'w')
    let head = Buffer.alloc(0)
    for await (const chunk of res.body) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
      if (head.length < 5) {
        head = Buffer.concat([head, buffer])
        // 已经攒够 5 字节仍不是 %PDF-，多半是 HTML 错误页，立刻停，别下完整个站点。
        if (head.length >= 5 && head.toString('latin1', 0, 5) !== '%PDF-') throw new Error('下载内容不是 PDF')
      }
      if (bytes + buffer.length > limit) throw new Error(pdfTooLarge(limit))
      let offset = 0
      while (offset < buffer.length) {
        controller.signal.throwIfAborted()
        const { bytesWritten } = await handle.write(buffer.subarray(offset))
        if (!Number.isSafeInteger(bytesWritten) || bytesWritten <= 0 || bytesWritten > buffer.length - offset) {
          throw new Error('下载失败：写入文件没有有效字节进展')
        }
        offset += bytesWritten
        bytes += bytesWritten
      }
    }
    controller.signal.throwIfAborted()
    if (head.length < 5 || head.toString('latin1', 0, 5) !== '%PDF-') throw new Error('下载内容不是 PDF')
    await handle.close()
    handle = null
    controller.signal.throwIfAborted()
    await fsp.rename(tmpPath, filePath)
    return { bytes, path: filePath }
  } catch (error) {
    if (handle !== null) {
      try {
        await handle.close()
      } catch {
        /* 句柄可能已经失效 */
      }
    }
    await removeQuietly(tmpPath)
    throw toDownloadError(error, timedOut, timeout)
  } finally {
    if (timer !== null) clearTimeout(timer)
    if (signal) signal.removeEventListener('abort', forwardAbort)
  }
}

/**
 * 按 arXiv 编号取单条元数据；编号非法或查不到返回 null。
 * 网络错误继续抛（它不等于「这篇论文不存在」）。
 */
export async function fetchArxivMeta(arxivId, { timeoutMs = DEFAULT_SEARCH_TIMEOUT, fetchImpl, networkConfig } = {}) {
  const id = normalizeArxivId(arxivId)
  if (id === null) return null
  const result = await searchArxiv({ id, limit: 1, timeoutMs, fetchImpl, networkConfig })
  return result.items.length > 0 ? result.items[0] : null
}

// --- 科研主题订阅与最新论文 Feed -------------------------------------------

const DEFAULT_FEED_LIMIT = 18
const DEFAULT_LATEST_LIMIT = 15
const DEFAULT_OPENALEX_WINDOW_DAYS = 90
const RE_ARXIV_CATEGORY = /^[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)?$/

/**
 * 预设科研主题目录。
 * 每项提供双源检索条件，避免纯分类查询被宽泛子领域淹没。
 */
export const PRESET_TOPICS = Object.freeze([
  Object.freeze({
    id: 'llm-agents',
    label: '大模型与智能体',
    desc: '大语言模型自主智能体、多智能体协同、工具调用与任务规划',
    arxivCategories: Object.freeze(['cs.CL', 'cs.AI', 'cs.MA']),
    arxivQuery: '("LLM agent" OR "multi-agent" OR "tool use" OR "autonomous agent")',
    openalexQuery: 'large language model autonomous agent tool use',
  }),
  Object.freeze({
    id: 'multimodal-ocr',
    label: '多模态与文档版面 / OCR',
    desc: '视觉语言模型、文档版面分析、表格结构解析与端到端 OCR',
    arxivCategories: Object.freeze(['cs.CV', 'cs.CL']),
    arxivQuery: '("document layout" OR "OCR" OR "document understanding" OR "vision-language model")',
    openalexQuery: 'multimodal document understanding OCR layout',
  }),
  Object.freeze({
    id: 'efficient-training',
    label: '推理加速 / 量化 / 注意力',
    desc: '模型量化、KV Cache 压缩、投机采样与高效注意力机制',
    arxivCategories: Object.freeze(['cs.LG', 'cs.DC']),
    arxivQuery: '("quantization" OR "speculative decoding" OR "KV cache" OR "efficient attention")',
    openalexQuery: 'LLM inference quantization speculative decoding attention',
  }),
  Object.freeze({
    id: 'rag-retrieval',
    label: '检索增强与知识系统',
    desc: '检索增强生成（RAG）、稠密检索、知识图谱与长上下文记忆',
    arxivCategories: Object.freeze(['cs.IR', 'cs.CL']),
    arxivQuery: '("retrieval-augmented" OR "RAG" OR "dense retrieval" OR "knowledge graph")',
    openalexQuery: 'retrieval-augmented generation dense retrieval knowledge',
  }),
  Object.freeze({
    id: 'alignment-eval',
    label: '对齐 / 安全 / 评测 / 幻觉',
    desc: '偏好对齐、幻觉抑制、安全护栏、越狱防御与基准评测',
    arxivCategories: Object.freeze(['cs.CL', 'cs.AI']),
    arxivQuery: '("alignment" OR "hallucination" OR "LLM safety" OR "benchmark evaluation")',
    openalexQuery: 'large language model alignment safety hallucination evaluation',
  }),
  Object.freeze({
    id: 'robotics-vla',
    label: '具身智能与视觉语言动作模型',
    desc: '具身智能体、视觉-语言-动作（VLA）策略、灵巧操作与仿真迁移',
    arxivCategories: Object.freeze(['cs.RO', 'cs.CV']),
    arxivQuery: '("vision-language-action" OR "embodied AI" OR "robot manipulation" OR "VLA")',
    openalexQuery: 'vision-language-action embodied robot manipulation',
  }),
  Object.freeze({
    id: 'rl-reasoning',
    label: '强化学习与慢思考推理',
    desc: '强化学习微调、测试时计算扩展、思维链推理与自我博弈',
    arxivCategories: Object.freeze(['cs.LG', 'cs.AI']),
    arxivQuery: '("reinforcement learning" OR "reasoning model" OR "chain-of-thought" OR "test-time compute")',
    openalexQuery: 'reinforcement learning reasoning language model test-time',
  }),
  Object.freeze({
    id: 'systems-infra',
    label: 'AI 基础设施与分布式系统',
    desc: '分布式训练调度、推理服务引擎、GPU 集群通信与异构并行',
    arxivCategories: Object.freeze(['cs.DC', 'cs.PF']),
    arxivQuery: '("distributed training" OR "LLM serving" OR "inference serving" OR "GPU cluster")',
    openalexQuery: 'distributed LLM training inference serving system',
  }),
])

const PRESET_TOPIC_MAP = new Map(PRESET_TOPICS.map((topic) => [topic.id, topic]))

function freezeDomain(domain) {
  return Object.freeze({
    ...domain,
    categories: Object.freeze(domain.categories.map((c) => Object.freeze({ ...c }))),
  })
}

/**
 * arXiv 官方 8 大学科领域分类目录（与 arXiv 首页一致）。
 * 每项结构：{ id, label, labelEn, categories: [{ code, label }] }。
 */
export const ARXIV_DOMAINS = Object.freeze([
  freezeDomain({
    id: 'cs',
    label: '计算机科学',
    labelEn: 'Computer Science',
    categories: [
      { code: 'cs.AI', label: '人工智能' },
      { code: 'cs.CL', label: '计算与语言/NLP' },
      { code: 'cs.CV', label: '计算机视觉' },
      { code: 'cs.LG', label: '机器学习' },
      { code: 'cs.IR', label: '信息检索' },
      { code: 'cs.RO', label: '机器人' },
      { code: 'cs.SE', label: '软件工程' },
      { code: 'cs.CR', label: '密码与安全' },
      { code: 'cs.DB', label: '数据库' },
      { code: 'cs.DC', label: '分布式与并行计算' },
      { code: 'cs.HC', label: '人机交互' },
    ],
  }),
  freezeDomain({
    id: 'physics',
    label: '物理学',
    labelEn: 'Physics',
    categories: [
      { code: 'quant-ph', label: '量子物理' },
      { code: 'cond-mat', label: '凝聚态物理' },
      { code: 'astro-ph', label: '天体物理' },
      { code: 'hep-th', label: '高能物理-理论' },
      { code: 'hep-ph', label: '高能物理-唯象' },
      { code: 'gr-qc', label: '广义相对论与量子宇宙学' },
      { code: 'physics.optics', label: '光学' },
    ],
  }),
  freezeDomain({
    id: 'math',
    label: '数学',
    labelEn: 'Mathematics',
    categories: [
      { code: 'math.OC', label: '优化与控制' },
      { code: 'math.PR', label: '概率论' },
      { code: 'math.NA', label: '数值分析' },
      { code: 'math.ST', label: '统计理论' },
      { code: 'math.CO', label: '组合数学' },
      { code: 'math.AG', label: '代数几何' },
    ],
  }),
  freezeDomain({
    id: 'stat',
    label: '统计学',
    labelEn: 'Statistics',
    categories: [
      { code: 'stat.ML', label: '统计机器学习' },
      { code: 'stat.ME', label: '统计方法' },
      { code: 'stat.TH', label: '统计理论' },
      { code: 'stat.AP', label: '统计应用' },
    ],
  }),
  freezeDomain({
    id: 'eess',
    label: '电气与系统科学',
    labelEn: 'EESS',
    categories: [
      { code: 'eess.AS', label: '音频与语音处理' },
      { code: 'eess.IV', label: '图像与视频处理' },
      { code: 'eess.SP', label: '信号处理' },
      { code: 'eess.SY', label: '系统与控制' },
    ],
  }),
  freezeDomain({
    id: 'q-bio',
    label: '定量生物学',
    labelEn: 'Quantitative Biology',
    categories: [
      { code: 'q-bio.NC', label: '神经元与认知' },
      { code: 'q-bio.GN', label: '基因组学' },
      { code: 'q-bio.BM', label: '生物分子' },
      { code: 'q-bio.QM', label: '定量方法' },
    ],
  }),
  freezeDomain({
    id: 'q-fin',
    label: '定量金融',
    labelEn: 'Quantitative Finance',
    categories: [
      { code: 'q-fin.CP', label: '计算金融' },
      { code: 'q-fin.PM', label: '投资组合管理' },
      { code: 'q-fin.ST', label: '统计金融' },
      { code: 'q-fin.TR', label: '交易与市场微观结构' },
    ],
  }),
  freezeDomain({
    id: 'econ',
    label: '经济学',
    labelEn: 'Economics',
    categories: [
      { code: 'econ.EM', label: '计量经济学' },
      { code: 'econ.TH', label: '经济理论' },
      { code: 'econ.GN', label: '一般经济学' },
    ],
  }),
])

const ARXIV_DOMAIN_MAP = new Map(ARXIV_DOMAINS.map((d) => [d.id, d]))
const CATEGORY_META_MAP = new Map()
for (const domain of ARXIV_DOMAINS) {
  for (const cat of domain.categories) {
    CATEGORY_META_MAP.set(cat.code, {
      code: cat.code,
      label: cat.label,
      domainId: domain.id,
      domainLabel: domain.label,
      domainLabelEn: domain.labelEn,
    })
  }
}

const DEFAULT_SEED_SUBSCRIBED = ['llm-agents', 'multimodal-ocr', 'efficient-training']
const LEGACY_PRESET_ALIASES = new Map([['efficient-sys', 'efficient-training']])

function canonicalPresetId(id) {
  const clean = String(id || '').trim()
  return LEGACY_PRESET_ALIASES.get(clean) || clean
}

function inferDomainFromCategories(categories, explicitDomain = '') {
  const rawDom = typeof explicitDomain === 'string' ? explicitDomain.trim() : ''
  if (rawDom && (ARXIV_DOMAIN_MAP.has(rawDom) || rawDom === 'custom')) return rawDom
  for (const cat of categories || []) {
    const meta = CATEGORY_META_MAP.get(cat)
    if (meta) return meta.domainId
    const prefix = String(cat).split('.')[0]
    if (ARXIV_DOMAIN_MAP.has(prefix)) return prefix
    if (/^(quant-ph|cond-mat|astro-ph|hep-|gr-qc|nucl-|nlin|physics)/i.test(cat)) return 'physics'
  }
  return rawDom || 'custom'
}

function parseKeywordsInput(input) {
  if (input === undefined || input === null) return []
  const rawList = Array.isArray(input) ? input : String(input).split(/[,，;\r\n]+/)
  const seen = new Set()
  const out = []
  for (const raw of rawList) {
    if (typeof raw !== 'string' && typeof raw !== 'number') continue
    const clean = cleanArxivTerm(raw)
    const lower = clean.toLowerCase()
    if (clean === '' || seen.has(lower)) continue
    seen.add(lower)
    out.push(clean)
  }
  return out
}

function makeUniqueTopicId(rawId, label, index, seenIds) {
  let base = String(rawId || '').trim()
  if (!base) {
    const slug = String(label || '')
      .toLowerCase()
      .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40)
    base = 'topic-' + (slug || String(index + 1))
  }
  let candidate = base
  let suffix = 2
  while (seenIds.has(candidate)) {
    candidate = base + '-' + suffix
    suffix += 1
  }
  seenIds.add(candidate)
  return candidate
}

function subscribeArxivTarget(items, seenIds, target) {
  const domain = ARXIV_DOMAIN_MAP.get(target?.domainId)
  if (!domain) throw new Error('未知的订阅学科')
  const { category = '' } = target
  const cat = domain.categories.find(entry => entry.code === category)
  if (category !== '' && !cat) throw new Error('订阅方向与学科不匹配')
  const categories = cat ? [cat.code] : domain.categories.map(entry => entry.code)
  const existing = items.find(item => item.categories.length === categories.length &&
    item.categories.every(code => categories.includes(code)))
  if (existing) {
    existing.enabled = true
    return
  }
  const label = cat ? `${cat.label} (${cat.code})` : domain.label
  const baseId = 'sub-' + (category || domain.id).replace(/[^a-zA-Z0-9_-]+/g, '-').toLowerCase()
  const id = makeUniqueTopicId(baseId, label, 0, seenIds)
  items.unshift({ id, label, domain: domain.id, categories, keywords: [], enabled: true })
}

/**
 * 归一化科研关注主题配置（兼顾旧版 subscribed/custom 迁移与新版可编辑 items 列表）。
 *
 * 返回结构：
 * {
 *   items: [{ id, label, domain, categories: string[], keywords: string[], enabled: boolean }],
 *   customKeywords: string[],
 *   subscribed: string[],
 *   feedSource: 'arxiv' | 'both' | 'openalex',
 * }
 */
export function normalizeTopicsConfig(raw, { quickSubscribe } = {}) {
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  const rawSource = String(obj.feedSource ?? obj.source ?? 'arxiv').trim()
  const feedSource = rawSource === 'both' || rawSource === 'openalex' || rawSource === 'arxiv' ? rawSource : 'arxiv'

  const rawCustom = obj.customKeywords !== undefined ? obj.customKeywords : obj.custom
  const customKeywords = []
  const seenCustomKw = new Set()
  for (const entry of Array.isArray(rawCustom) ? rawCustom : rawCustom ? [rawCustom] : []) {
    if (typeof entry !== 'string' && typeof entry !== 'number') continue
    const clean = cleanArxivTerm(entry)
    const lower = clean.toLowerCase()
    if (!clean || seenCustomKw.has(lower)) continue
    seenCustomKw.add(lower)
    customKeywords.push(clean)
  }

  const items = []
  const seenIds = new Set()

  if (Array.isArray(obj.items)) {
    for (let i = 0; i < obj.items.length; i += 1) {
      const rawItem = obj.items[i]
      if (!rawItem || typeof rawItem !== 'object') continue

      const candidateId = typeof rawItem.id === 'string' ? rawItem.id.trim() : ''
      const preset = candidateId ? PRESET_TOPIC_MAP.get(canonicalPresetId(candidateId)) : null

      let categories = toStringList(rawItem.categories ?? rawItem.arxivCategories, true).filter((c) =>
        RE_ARXIV_CATEGORY.test(c),
      )
      let keywords =
        rawItem.keywords !== undefined
          ? parseKeywordsInput(rawItem.keywords)
          : typeof rawItem.arxivQuery === 'string'
            ? parseTopicArxivTerms(rawItem.arxivQuery)
            : []

      if (categories.length === 0 && keywords.length === 0 && preset) {
        categories = [...preset.arxivCategories]
        keywords = parseTopicArxivTerms(preset.arxivQuery)
      }
      if (categories.length === 0 && keywords.length === 0) continue

      const label = String(
        rawItem.label || rawItem.name || (preset && preset.label) || keywords[0] || categories.join(', ') || candidateId,
      ).trim()
      if (!label) continue

      const id = makeUniqueTopicId(candidateId, label, i, seenIds)
      const domain = inferDomainFromCategories(categories, rawItem.domain || (preset ? 'cs' : ''))
      const enabled = Boolean(rawItem.enabled)

      items.push({
        id,
        label,
        domain,
        categories,
        keywords,
        enabled,
      })
    }
  } else {
    // 初次使用或从旧版 { subscribed, custom } 配置平滑迁移：用 PRESET_TOPICS 初始化可编辑列表
    const rawSub =
      obj.subscribed === undefined
        ? DEFAULT_SEED_SUBSCRIBED
        : Array.isArray(obj.subscribed)
          ? obj.subscribed
          : toStringList(obj.subscribed, true)

    const enabledSet = new Set()
    const extraLegacyObjects = []
    for (const subEntry of rawSub) {
      if (typeof subEntry === 'string') {
        const mapped = canonicalPresetId(subEntry)
        if (mapped) enabledSet.add(mapped)
      } else if (subEntry && typeof subEntry === 'object') {
        if (typeof subEntry.id === 'string' && PRESET_TOPIC_MAP.has(canonicalPresetId(subEntry.id))) {
          enabledSet.add(canonicalPresetId(subEntry.id))
        } else {
          extraLegacyObjects.push(subEntry)
        }
      }
    }

    for (const preset of PRESET_TOPICS) {
      seenIds.add(preset.id)
      items.push({
        id: preset.id,
        label: preset.label,
        domain: 'cs',
        categories: [...preset.arxivCategories],
        keywords: parseTopicArxivTerms(preset.arxivQuery),
        enabled: enabledSet.has(preset.id),
      })
    }

    for (let i = 0; i < extraLegacyObjects.length; i += 1) {
      const extra = extraLegacyObjects[i]
      const categories = toStringList(extra.categories ?? extra.arxivCategories, true).filter((c) =>
        RE_ARXIV_CATEGORY.test(c),
      )
      const keywords = parseKeywordsInput(extra.keywords ?? extra.query)
      if (categories.length === 0 && keywords.length === 0) continue
      const label = String(extra.label || keywords[0] || categories.join(', ')).trim()
      if (!label) continue
      const id = makeUniqueTopicId(extra.id, label, i, seenIds)
      items.push({
        id,
        label,
        domain: inferDomainFromCategories(categories, extra.domain),
        categories,
        keywords,
        enabled: extra.enabled === undefined ? true : Boolean(extra.enabled),
      })
    }
  }

  // 只对本次显式操作生效。先迁移历史配置、保留所有已有 ID，再派生已启用列表。
  if (quickSubscribe !== undefined) subscribeArxivTarget(items, seenIds, quickSubscribe)
  const subscribed = items.filter((item) => item.enabled).map((item) => item.id)
  return {
    items,
    customKeywords,
    subscribed,
    feedSource,
  }
}

function buildResolvedTopicDescriptor(item) {
  const preset = PRESET_TOPIC_MAP.get(item.id)
  const defaultPresetTerms = preset ? parseTopicArxivTerms(preset.arxivQuery) : []
  const sameKeywordsAsPreset =
    Boolean(preset) &&
    defaultPresetTerms.length === item.keywords.length &&
    defaultPresetTerms.every((t, idx) => t === item.keywords[idx])

  const openalexQuery = sameKeywordsAsPreset
    ? preset.openalexQuery
    : item.keywords.length > 0
      ? item.keywords.join(' ')
      : ''

  return {
    id: item.id,
    label: item.label,
    ...(preset && preset.desc ? { desc: preset.desc } : {}),
    domain: item.domain || inferDomainFromCategories(item.categories),
    kind: preset ? 'preset' : 'custom',
    categories: [...item.categories],
    arxivCategories: [...item.categories],
    keywords: [...item.keywords],
    openalexQuery,
    enabled: Boolean(item.enabled),
  }
}

/**
 * 解析当前已启用的所有订阅主题（含可编辑 items 中 enabled 项与 customKeywords）。
 */
export function resolveSubscribedTopics(topicsConfig) {
  const cfg = normalizeTopicsConfig(topicsConfig)
  const active = []
  const seenIds = new Set()

  for (const item of cfg.items) {
    if (!item.enabled) continue
    seenIds.add(item.id.toLowerCase())
    active.push(buildResolvedTopicDescriptor(item))
  }

  for (const kw of cfg.customKeywords) {
    const id = 'custom:' + kw
    if (seenIds.has(id.toLowerCase())) continue
    seenIds.add(id.toLowerCase())
    active.push({
      id,
      label: kw,
      domain: 'custom',
      kind: 'customKeyword',
      categories: [],
      arxivCategories: [],
      keywords: [kw],
      openalexQuery: kw,
      enabled: true,
    })
  }

  return active
}

function isoNow(now) {
  if (now === undefined || now === null) return new Date().toISOString()
  const ms = typeof now === 'number' ? now : Date.parse(String(now))
  return Number.isFinite(ms) ? new Date(ms).toISOString() : new Date().toISOString()
}

function toStringList(input, splitComma = false) {
  if (input === undefined || input === null) return []
  const rawList = Array.isArray(input)
    ? input
    : splitComma
      ? String(input).split(/[\s,]+/)
      : [input]
  const seen = new Set()
  const out = []
  for (const item of rawList) {
    if (typeof item !== 'string' && typeof item !== 'number') continue
    const text = String(item).trim()
    if (text === '' || seen.has(text)) continue
    seen.add(text)
    out.push(text)
  }
  return out
}

/** 剥除可能破坏 all:"..." 引号边界的字符（引号、反斜杠、换行控制符）。 */
function cleanArxivTerm(raw) {
  return String(raw || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/["\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** 从预设主题的 arxivQuery 提取引号词组；若无引号则返回原文本。 */
function parseTopicArxivTerms(arxivQuery) {
  const raw = String(arxivQuery || '').trim()
  if (raw === '') return []
  const terms = []
  const re = /"([^"]+)"/g
  let match
  while ((match = re.exec(raw)) !== null) {
    const clean = cleanArxivTerm(match[1])
    if (clean !== '') terms.push(clean)
  }
  if (terms.length > 0) return terms
  const fallback = cleanArxivTerm(raw)
  return fallback === '' ? [] : [fallback]
}

/**
 * 构建规范的 arXiv search_query 表达式（纯函数）。
 * 分类只放行合法 arXiv category，关键词统一转义并包裹为 all:"..."。
 */
export function buildArxivLatestQuery({ categories, keywords } = {}) {
  const validCats = []
  const seenCats = new Set()
  for (const rawCat of toStringList(categories, true)) {
    if (!RE_ARXIV_CATEGORY.test(rawCat) || seenCats.has(rawCat)) continue
    seenCats.add(rawCat)
    validCats.push(rawCat)
  }

  const validTerms = []
  const seenTerms = new Set()
  for (const rawKw of toStringList(keywords, false)) {
    const clean = cleanArxivTerm(rawKw)
    if (clean === '' || seenTerms.has(clean)) continue
    seenTerms.add(clean)
    validTerms.push(clean)
  }

  if (validCats.length === 0 && validTerms.length === 0) {
    throw new Error('检索失败：需要 categories 或 keywords')
  }

  const catPart =
    validCats.length === 0
      ? ''
      : validCats.length === 1
        ? 'cat:' + validCats[0]
        : '(' + validCats.map((c) => 'cat:' + c).join(' OR ') + ')'

  const kwPart =
    validTerms.length === 0
      ? ''
      : validTerms.length === 1
        ? 'all:"' + validTerms[0] + '"'
        : '(' + validTerms.map((t) => 'all:"' + t + '"').join(' OR ') + ')'

  if (catPart !== '' && kwPart !== '') return catPart + ' AND ' + kwPart
  return catPart || kwPart
}

/** 构建带 submittedDate 降序排序的 arXiv API 请求 URL（纯函数）。 */
export function buildArxivLatestUrl({ categories, keywords, limit = DEFAULT_LATEST_LIMIT, start = 0 } = {}) {
  const max = clampInt(limit, DEFAULT_LATEST_LIMIT, 1, 2000)
  const offset = clampInt(start, 0, 0, 2147483647)
  const searchQuery = buildArxivLatestQuery({ categories, keywords })
  return (
    ARXIV_API +
    '?search_query=' +
    encodeURIComponent(searchQuery) +
    '&sortBy=submittedDate&sortOrder=descending&start=' +
    offset +
    '&max_results=' +
    max
  )
}

/** 构建 OpenAlex search 参数串（纯函数）。 */
export function buildOpenAlexLatestQuery({ keywords, topicQueries } = {}) {
  const parts = []
  const seen = new Set()
  for (const raw of [...toStringList(topicQueries, false), ...toStringList(keywords, false)]) {
    const clean = raw
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/["\\]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    if (clean === '' || seen.has(clean)) continue
    seen.add(clean)
    parts.push(clean)
  }
  if (parts.length === 0) throw new Error('检索失败：需要 keywords 或 topicQueries')
  if (parts.length === 1) return parts[0]
  return parts.map((p) => '(' + p + ')').join(' OR ')
}

/** 构建近 N 天（默认 90 天）OpenAlex 最新论文查询 URL（纯函数）。 */
export function buildOpenAlexLatestUrl({
  keywords,
  topicQueries,
  limit = DEFAULT_LATEST_LIMIT,
  days = DEFAULT_OPENALEX_WINDOW_DAYS,
  now = Date.now(),
  page,
} = {}) {
  const max = clampInt(limit, DEFAULT_LATEST_LIMIT, 1, 200)
  const windowDays = clampInt(days, DEFAULT_OPENALEX_WINDOW_DAYS, 1, 3650)
  const baseMs = typeof now === 'number' && Number.isFinite(now) ? now : Date.parse(String(now))
  const anchorMs = Number.isFinite(baseMs) ? baseMs : Date.now()
  const sinceDate = new Date(anchorMs - windowDays * 86400 * 1000).toISOString().slice(0, 10)
  const search = buildOpenAlexLatestQuery({ keywords, topicQueries })
  return (
    OPENALEX_API +
    '/works?search=' +
    encodeURIComponent(search) +
    '&filter=from_publication_date:' +
    sinceDate +
    '&sort=publication_date:desc&per-page=' +
    max +
    (page === undefined || page === null ? '' : '&page=' + clampInt(page, 1, 1, 1000))
  )
}

/** 归一化论文标题用于跨源去重（纯函数）。 */
export function normalizeTitle(title) {
  return String(title || '')
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

function parseDateValue(raw) {
  if (raw === null || raw === undefined || raw === '') return null
  if (typeof raw === 'number') {
    if (Number.isInteger(raw) && raw >= 1000 && raw <= 9999) return Date.UTC(raw, 0, 1)
    return Number.isFinite(raw) ? raw : null
  }
  const text = String(raw).trim()
  if (text === '') return null
  if (/^\d{4}$/.test(text)) return Date.UTC(Number(text), 0, 1)
  if (/^\d{4}-\d{2}$/.test(text)) {
    const [y, m] = text.split('-').map(Number)
    return Date.UTC(y, m - 1, 1)
  }
  const ms = Date.parse(text)
  return Number.isFinite(ms) ? ms : null
}

/** 按 publishedAt || published || updatedAt || year 提取用于倒序排序的时间戳（纯函数）。 */
export function getItemTimestamp(item) {
  if (!item || typeof item !== 'object') return -Infinity
  for (const candidate of [item.publishedAt, item.published, item.updatedAt, item.year]) {
    const ts = parseDateValue(candidate)
    if (ts !== null) return ts
  }
  return -Infinity
}

function sortFeedItems(items) {
  return [...items].sort((a, b) => {
    const diff = getItemTimestamp(b) - getItemTimestamp(a)
    if (diff !== 0) return diff
    const ua = parseDateValue(a && a.updatedAt) ?? -Infinity
    const ub = parseDateValue(b && b.updatedAt) ?? -Infinity
    if (ub !== ua) return ub - ua
    return 0
  })
}

function mergeStringArray(a, b) {
  const seen = new Set()
  const out = []
  for (const list of [a, b]) {
    if (!Array.isArray(list)) continue
    for (const v of list) {
      if (typeof v !== 'string') continue
      const s = v.trim()
      if (s === '' || seen.has(s)) continue
      seen.add(s)
      out.push(s)
    }
  }
  return out
}

function pickRicherDate(d1, d2) {
  const s1 = typeof d1 === 'string' ? d1.trim() : ''
  const s2 = typeof d2 === 'string' ? d2.trim() : ''
  if (!s1) return s2 || null
  if (!s2) return s1
  const hasTime1 = /[T:]/.test(s1)
  const hasTime2 = /[T:]/.test(s2)
  if (hasTime1 !== hasTime2) return hasTime1 ? s1 : s2
  return s1.length >= s2.length ? s1 : s2
}

function pickNewerOrRicherDate(d1, d2) {
  const s1 = typeof d1 === 'string' ? d1.trim() : ''
  const s2 = typeof d2 === 'string' ? d2.trim() : ''
  if (!s1) return s2 || null
  if (!s2) return s1
  const t1 = parseDateValue(s1) ?? -Infinity
  const t2 = parseDateValue(s2) ?? -Infinity
  if (t1 !== t2) return t1 > t2 ? s1 : s2
  return pickRicherDate(s1, s2)
}

function titleQualityScore(s) {
  let score = 100
  const hasUpper = /[A-Z]/.test(s)
  const hasLower = /[a-z]/.test(s)
  if (hasUpper && !hasLower) score -= 20 // 全大写标题扣分
  if (!hasUpper && hasLower) score -= 15 // 全小写英文标题扣分
  if (/[.!]\s*$/.test(s)) score -= 5 // 常见抓取脏末尾句号/叹号扣分
  return score
}

function pickBetterTitle(t1, t2) {
  const s1 = typeof t1 === 'string' ? t1.trim() : ''
  const s2 = typeof t2 === 'string' ? t2.trim() : ''
  if (!s1) return s2 || null
  if (!s2) return s1
  const q1 = titleQualityScore(s1)
  const q2 = titleQualityScore(s2)
  if (q1 !== q2) return q1 > q2 ? s1 : s2
  return s1.length >= s2.length ? s1 : s2
}

function pickBetterPdfUrl(u1, u2) {
  const s1 = typeof u1 === 'string' ? u1.trim() : ''
  const s2 = typeof u2 === 'string' ? u2.trim() : ''
  if (!s1) return s2 || null
  if (!s2) return s1
  const isArxiv1 = /arxiv\.org\/pdf\//i.test(s1)
  const isArxiv2 = /arxiv\.org\/pdf\//i.test(s2)
  if (isArxiv1 !== isArxiv2) return isArxiv1 ? s1 : s2
  return s1
}

function cloneNormalizedItem(item) {
  const arxivId = normalizeArxivId(item.arxivId) || (item.arxivId ? String(item.arxivId).trim() : null)
  const doi = normalizeDoi(item.doi) || (item.doi ? String(item.doi).trim() : null)
  const published = typeof item.published === 'string' && item.published.trim() !== '' ? item.published.trim() : null
  const publishedAt =
    typeof item.publishedAt === 'string' && item.publishedAt.trim() !== '' ? item.publishedAt.trim() : published
  const updatedAt = typeof item.updatedAt === 'string' && item.updatedAt.trim() !== '' ? item.updatedAt.trim() : null
  const topics = mergeStringArray(
    Array.isArray(item.topics) ? item.topics : item.topic ? [item.topic] : [],
    [],
  )
  const sources = mergeStringArray(
    Array.isArray(item.sources) ? item.sources : item.source ? [item.source] : [],
    [],
  )
  const categories = mergeStringArray(
    item.primaryCategory ? [item.primaryCategory] : [],
    Array.isArray(item.categories) ? item.categories : [],
  )
  return {
    ...item,
    arxivId: arxivId || null,
    id: item.id || null,
    doi: doi || null,
    title: typeof item.title === 'string' ? item.title.trim() : item.title || null,
    authors: Array.isArray(item.authors) ? item.authors.filter(Boolean) : [],
    year: Number.isInteger(item.year) ? item.year : null,
    published,
    publishedAt,
    updatedAt,
    venue: item.venue || null,
    abstract: typeof item.abstract === 'string' && item.abstract.trim() !== '' ? item.abstract.trim() : null,
    pdfUrl: item.pdfUrl || null,
    absUrl: item.absUrl || null,
    url: item.url || item.absUrl || null,
    primaryCategory: item.primaryCategory || null,
    categories,
    ...(topics.length > 0 ? { topics } : {}),
    ...(sources.length > 0 ? { sources, source: item.source || sources[0] } : {}),
  }
}

function mergeTwoItems(a, b) {
  const authorsA = Array.isArray(a.authors) ? a.authors : []
  const authorsB = Array.isArray(b.authors) ? b.authors : []
  const absA = typeof a.abstract === 'string' ? a.abstract : ''
  const absB = typeof b.abstract === 'string' ? b.abstract : ''
  const topics = mergeStringArray(a.topics, b.topics)
  const sources = mergeStringArray(a.sources, b.sources)
  const categories = mergeStringArray(a.categories, b.categories)
  const published = pickRicherDate(a.published, b.published)
  const publishedAt = pickRicherDate(a.publishedAt || a.published, b.publishedAt || b.published)
  const updatedAt = pickNewerOrRicherDate(a.updatedAt, b.updatedAt)
  return {
    ...b,
    ...a,
    arxivId: a.arxivId || b.arxivId || null,
    id: a.id || b.id || null,
    doi: a.doi || b.doi || null,
    title: pickBetterTitle(a.title, b.title),
    authors: authorsB.length > authorsA.length ? authorsB : authorsA,
    year: Number.isInteger(a.year) ? a.year : Number.isInteger(b.year) ? b.year : null,
    published,
    publishedAt,
    updatedAt,
    venue: a.venue || b.venue || null,
    abstract: absB.length > absA.length ? absB : absA || null,
    pdfUrl: pickBetterPdfUrl(a.pdfUrl, b.pdfUrl),
    absUrl: a.absUrl || b.absUrl || null,
    url: a.url || b.url || a.absUrl || b.absUrl || null,
    primaryCategory: a.primaryCategory || b.primaryCategory || null,
    categories,
    ...(topics.length > 0 ? { topics } : {}),
    ...(sources.length > 0 ? { sources, source: a.source || b.source || sources[0] } : {}),
  }
}

/**
 * 合并来自多个查询/数据源的论文条目（纯函数）：
 * - 按 arxivId / doi / 归一化标题去重，合并保留最丰富的元信息（如 arXiv 摘要+分类 与 OpenAlex venue+DOI）；
 * - 按 publishedAt || published || updatedAt || year 从新到旧排序。
 */
export function mergeFeedItems(rawItems, { limit } = {}) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) return []
  const entries = []
  const byArxiv = new Map()
  const byDoi = new Map()
  const byTitle = new Map()

  const registerKeys = (slot, entry) => {
    if (entry.arxivId) byArxiv.set(entry.arxivId.toLowerCase(), slot)
    if (entry.doi) byDoi.set(entry.doi.toLowerCase(), slot)
    const titleKey = normalizeTitle(entry.title)
    if (titleKey) byTitle.set(titleKey, slot)
  }

  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object') continue
    const item = cloneNormalizedItem(raw)
    const hitSlots = new Set()
    if (item.arxivId) {
      const s = byArxiv.get(item.arxivId.toLowerCase())
      if (s !== undefined) hitSlots.add(s)
    }
    if (item.doi) {
      const s = byDoi.get(item.doi.toLowerCase())
      if (s !== undefined) hitSlots.add(s)
    }
    const titleKey = normalizeTitle(item.title)
    if (titleKey) {
      const s = byTitle.get(titleKey)
      if (s !== undefined) hitSlots.add(s)
    }

    if (hitSlots.size === 0) {
      const slot = entries.length
      entries.push(item)
      registerKeys(slot, item)
      continue
    }

    const slots = [...hitSlots].sort((x, y) => x - y)
    const primarySlot = slots[0]
    let merged = mergeTwoItems(entries[primarySlot], item)
    for (let i = 1; i < slots.length; i += 1) {
      const extraSlot = slots[i]
      if (entries[extraSlot]) {
        merged = mergeTwoItems(merged, entries[extraSlot])
        entries[extraSlot] = null
      }
    }
    entries[primarySlot] = merged
    registerKeys(primarySlot, merged)
  }

  const sorted = sortFeedItems(entries.filter(Boolean))
  if (limit === undefined || limit === null) return sorted
  const max = clampInt(limit, sorted.length, 1, 10000)
  return sorted.slice(0, max)
}

/** 按发布时间倒序检索最新 arXiv 论文。 */
export async function searchArxivLatest({
  categories,
  keywords,
  limit = DEFAULT_LATEST_LIMIT,
  timeoutMs = DEFAULT_SEARCH_TIMEOUT,
  now,
  fetchImpl,
  networkConfig,
  start,
  signal,
} = {}) {
  const pageContext = FEED_PAGE_CONTEXT.getStore()
  if (pageContext) {
    limit = pageContext.pageSize
    start = pageContext.position
    signal = pageContext.signal
  }
  const url = buildArxivLatestUrl({ categories, keywords, limit, start })
  const xml = await fetchText(url, {
    timeoutMs,
    accept: 'application/atom+xml, application/xml;q=0.9, */*;q=0.8',
    fetchImpl,
    networkConfig,
    signal,
  })
  const items = sortFeedItems(parseArxivAtom(xml))
  return { source: 'arxiv', items, fetchedAt: isoNow(now) }
}

/** 按近 90 天发布时间倒序检索最新 OpenAlex 论文。 */
export async function searchOpenAlexLatest({
  keywords,
  topicQueries,
  limit = DEFAULT_LATEST_LIMIT,
  timeoutMs = DEFAULT_SEARCH_TIMEOUT,
  days = DEFAULT_OPENALEX_WINDOW_DAYS,
  now,
  fetchImpl,
  networkConfig,
  page,
  signal,
} = {}) {
  const pageContext = FEED_PAGE_CONTEXT.getStore()
  if (pageContext) {
    limit = pageContext.pageSize
    page = pageContext.position
    signal = pageContext.signal
  }
  const url = buildOpenAlexLatestUrl({ keywords, topicQueries, limit, days, now, page })
  const body = await fetchText(url, {
    timeoutMs,
    accept: 'application/json',
    fetchImpl,
    networkConfig,
    signal,
  })
  let payload
  try {
    payload = JSON.parse(body)
  } catch {
    throw new Error('检索失败：OpenAlex 返回的不是合法 JSON')
  }
  const items = sortFeedItems(parseOpenAlexWorks(payload))
  const pageMeta = FEED_PAGE_CONTEXT.getStore() ? {
    totalCount: openAlexCount(payload),
  } : {}
  return { source: 'openalex', items, fetchedAt: isoNow(now), ...pageMeta }
}

async function mapSettledWithConcurrency(items, concurrency, worker) {
  const results = new Array(items.length)
  let next = 0
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (true) {
      const index = next++
      if (index >= items.length) return
      try {
        results[index] = { status: 'fulfilled', value: await worker(items[index], index) }
      } catch (reason) {
        results[index] = { status: 'rejected', reason }
      }
    }
  })
  await Promise.all(runners)
  return results
}

function matchCustomTopicIds(item, customEntries) {
  if (customEntries.length === 1) return [customEntries[0].id]
  const haystack = [item.title || '', item.abstract || '', ...(item.authors || [])].join(' ').toLowerCase()
  const matched = customEntries.filter((entry) => haystack.includes(entry.keyword.toLowerCase())).map((e) => e.id)
  return matched.length > 0 ? matched : customEntries.map((e) => e.id)
}

/**
 * 拉取科研订阅 Feed（支持全部已启用主题、单主题 topicId、8 大领域 domainId、具体子分类 category）：
 * - 单任务/单源失败不阻塞其余结果，出错详情记入 partialErrors；
 * - 结果按 arxivId / doi / 归一化标题去重合并，并按发布日期从新到旧排序。
 */
export async function fetchTopicFeed({
  subscribed,
  custom,
  customKeywords: rawCustomKeywords,
  items: rawItems,
  topicsConfig,
  topicId,
  domainId,
  category,
  source,
  feedSource,
  limit = DEFAULT_FEED_LIMIT,
  timeoutMs = DEFAULT_SEARCH_TIMEOUT,
  days = DEFAULT_OPENALEX_WINDOW_DAYS,
  now,
  fetchImpl,
  networkConfig,
  _pageRequest,
} = {}) {
  const rawSrc =
    source !== undefined && source !== null && String(source).trim() !== ''
      ? String(source).trim()
      : feedSource !== undefined && feedSource !== null && String(feedSource).trim() !== ''
        ? String(feedSource).trim()
        : topicsConfig && typeof topicsConfig.feedSource === 'string' && topicsConfig.feedSource.trim() !== ''
          ? topicsConfig.feedSource.trim()
          : 'arxiv'

  const src = rawSrc
  if (src !== 'arxiv' && src !== 'openalex' && src !== 'both') {
    throw new Error('订阅拉取失败：不支持的数据源（' + src + '）')
  }

  const max = clampInt(limit, DEFAULT_FEED_LIMIT, 1, _pageRequest ? 100 : 200)
  const fetchedAt = isoNow(now)
  const partialErrors = []
  const topics = []
  const useArxiv = src === 'arxiv' || src === 'both'
  const useOpenAlex = src === 'openalex' || src === 'both'

  const tasks = []
  const pushTask = (taskSource, taskTopicId, label, runSearch, resolveTopics) => {
    tasks.push({
      source: taskSource,
      topicId: taskTopicId,
      label,
      run: async (pageState) => {
        const execute = () => runSearch()
        const res = pageState ? await FEED_PAGE_CONTEXT.run(pageState, execute) : await execute()
        const items = res.items.map((item) => ({
          ...item,
          source: taskSource,
          sources: [taskSource],
          topics: resolveTopics(item),
        }))
        return pageState ? { items, count: res.items.length, totalCount: res.totalCount } : items
      },
    })
  }

  const executeTasks = async () => {
    if (tasks.length === 0) {
      return { topics, items: [], fetchedAt, partialErrors, ...( _pageRequest ? { nextCursor: null, hasMore: false, warnings: [] } : {}) }
    }
    if (!_pageRequest) {
      const settled = await mapSettledWithConcurrency(tasks, 3, (task) => task.run())
      const collected = []
      for (let i = 0; i < settled.length; i += 1) {
        const result = settled[i]
        const task = tasks[i]
        if (result.status === 'fulfilled') {
          collected.push(...result.value)
        } else {
          partialErrors.push({
            source: task.source,
            topicId: task.topicId,
            label: task.label,
            message: safeErrorMessage(result.reason),
          })
        }
      }
      return {
        topics,
        items: mergeFeedItems(collected, { limit: max }),
        fetchedAt,
        partialErrors,
      }
    }

    const taskKeys = tasks.map((task, index) => `${index}:${task.source}`)
    let pageState
    if (_pageRequest.cursor) {
      pageState = decodePageCursor(_pageRequest.cursor, 'feed')
      if (pageState.binding !== _pageRequest.binding || pageState.limit !== max || typeof pageState.anchorNow !== 'number' || !Number.isFinite(pageState.anchorNow) || !Array.isArray(pageState.tasks) || pageState.tasks.length !== tasks.length || pageState.tasks.some((entry, index) => entry.key !== taskKeys[index])) {
        throw new Error('订阅分页失败：游标与当前主题、来源或每页数量不匹配，请重新拉取')
      }
      for (const [index, entry] of pageState.tasks.entries()) {
        const expectedPageSize = tasks.length > max ? 1 : Math.floor(max / tasks.length) + (index < max % tasks.length ? 1 : 0)
        const maxPosition = tasks[index].source === 'openalex' ? Math.min(1000, Math.floor(10000 / expectedPageSize)) : 2147483647
        if (!Number.isInteger(entry.position) || entry.position < 0 || entry.position > maxPosition || entry.pageSize !== expectedPageSize || typeof entry.done !== 'boolean') {
          throw new Error('订阅分页失败：游标位置无效，请重新拉取')
        }
      }
      if (!Number.isInteger(pageState.nextTask) || pageState.nextTask < 0 || pageState.nextTask >= tasks.length) {
        throw new Error('订阅分页失败：游标任务队列无效，请重新拉取')
      }
    } else {
      const base = Math.floor(max / tasks.length)
      const remainder = max % tasks.length
      pageState = {
        v: 1,
        kind: 'feed',
        binding: _pageRequest.binding,
        anchorNow: _pageRequest.anchorNow,
        limit: max,
        nextTask: 0,
        tasks: tasks.map((task, index) => ({
          key: taskKeys[index],
          position: task.source === 'openalex' ? 1 : 0,
          pageSize: tasks.length <= max ? base + (index < remainder ? 1 : 0) : 1,
          done: false,
        })),
      }
    }

    const warnings = []
    const activeIndexes = []
    for (let checked = 0; checked < tasks.length && activeIndexes.length < max; checked += 1) {
      const index = pageState.nextTask
      pageState.nextTask = (index + 1) % tasks.length
      if (!pageState.tasks[index].done) activeIndexes.push(index)
    }
    const settled = await mapSettledWithConcurrency(activeIndexes, 3, (index) => {
      const task = tasks[index]
      const state = pageState.tasks[index]
      return task.run({ position: state.position, pageSize: state.pageSize, signal: _pageRequest.signal })
    })
    const collected = []
    for (let i = 0; i < settled.length; i += 1) {
      const index = activeIndexes[i]
      const result = settled[i]
      const task = tasks[index]
      const state = pageState.tasks[index]
      if (result.status === 'rejected') {
        const message = safeErrorMessage(result.reason)
        partialErrors.push({ source: task.source, topicId: task.topicId, label: task.label, message })
        warnings.push((task.source === 'arxiv' ? 'arXiv' : 'OpenAlex') + ' 暂不可用：' + message)
        continue
      }
      collected.push(...result.value.items)
      const { count, totalCount } = result.value
      if (count < state.pageSize) {
        state.done = true
      } else if (task.source === 'openalex') {
        const maxPage = Math.min(1000, Math.floor(10000 / state.pageSize))
        if (totalCount !== null && totalCount !== undefined) state.done = state.position * state.pageSize >= totalCount
        if (!state.done && state.position >= maxPage) {
          state.done = true
          warnings.push('OpenAlex 已到达 10000 条分页边界，可能仍有更多结果。')
        } else if (!state.done) state.position += 1
      } else {
        state.position += state.pageSize
      }
    }
    const hasMore = pageState.tasks.some((entry) => !entry.done)
    return {
      topics,
      items: mergeFeedItems(collected, { limit: max }),
      fetchedAt,
      partialErrors,
      nextCursor: hasMore ? encodePageCursor(pageState) : null,
      hasMore,
      warnings,
    }
  }

  // 解析 topicId 中可能携带的 cat: / domain: 前缀
  let effectiveCategory = typeof category === 'string' ? category.trim() : ''
  let effectiveDomainId = typeof domainId === 'string' ? domainId.trim() : ''
  let effectiveTopicId = typeof topicId === 'string' ? topicId.trim() : ''

  if (!effectiveCategory && effectiveTopicId.startsWith('cat:')) {
    effectiveCategory = effectiveTopicId.slice(4).trim()
    effectiveTopicId = ''
  } else if (!effectiveDomainId && effectiveTopicId.startsWith('domain:')) {
    effectiveDomainId = effectiveTopicId.slice(7).trim()
    effectiveTopicId = ''
  }

  // 1. 按具体 arXiv 分类拉取（如 'quant-ph'、'cs.CV'）
  if (effectiveCategory) {
    if (!RE_ARXIV_CATEGORY.test(effectiveCategory)) {
      throw new Error('订阅拉取失败：无效的 arXiv 分类（' + effectiveCategory + '）')
    }
    const meta = CATEGORY_META_MAP.get(effectiveCategory)
    const topicKey = 'cat:' + effectiveCategory
    const label = meta ? meta.label + ' (' + effectiveCategory + ')' : effectiveCategory
    topics.push({
      id: topicKey,
      code: effectiveCategory,
      label,
      domain: meta ? meta.domainId : inferDomainFromCategories([effectiveCategory]),
      kind: 'category',
      categories: [effectiveCategory],
      arxivCategories: [effectiveCategory],
    })
    if (useArxiv) {
      pushTask(
        'arxiv',
        topicKey,
        label,
        () =>
          searchArxivLatest({
            categories: [effectiveCategory],
            limit: max,
            timeoutMs,
            now,
            fetchImpl,
            networkConfig,
          }),
        () => [topicKey],
      )
    }
    if (useOpenAlex) {
      pushTask(
        'openalex',
        topicKey,
        label,
        () =>
          searchOpenAlexLatest({
            topicQueries: meta ? meta.label : effectiveCategory,
            limit: max,
            timeoutMs,
            days,
            now,
            fetchImpl,
            networkConfig,
          }),
        () => [topicKey],
      )
    }
    return executeTasks()
  }

  // 2. 按 8 大学科领域拉取（如 'physics'、'q-fin'、'cs'）
  if (effectiveDomainId) {
    const domain = ARXIV_DOMAIN_MAP.get(effectiveDomainId)
    if (!domain) {
      throw new Error('订阅拉取失败：未知的学科领域（' + effectiveDomainId + '）')
    }
    const domainCats = domain.categories.map((c) => c.code)
    const topicKey = 'domain:' + domain.id
    topics.push({
      id: topicKey,
      domainId: domain.id,
      label: domain.label,
      labelEn: domain.labelEn,
      kind: 'domain',
      categories: domainCats,
      arxivCategories: domainCats,
    })
    if (useArxiv) {
      pushTask(
        'arxiv',
        topicKey,
        domain.label,
        () =>
          searchArxivLatest({
            categories: domainCats,
            limit: max,
            timeoutMs,
            now,
            fetchImpl,
            networkConfig,
          }),
        () => [topicKey],
      )
    }
    if (useOpenAlex) {
      pushTask(
        'openalex',
        topicKey,
        domain.label,
        () =>
          searchOpenAlexLatest({
            topicQueries: domain.labelEn,
            limit: max,
            timeoutMs,
            days,
            now,
            fetchImpl,
            networkConfig,
          }),
        () => [topicKey],
      )
    }
    return executeTasks()
  }

  // 3. 按单个指定主题 ID 拉取（支持自定义可编辑 items、custom:<kw> 与预设主题）
  if (effectiveTopicId) {
    const mergedCfg = normalizeTopicsConfig(
      topicsConfig || {
        items: rawItems,
        customKeywords: rawCustomKeywords ?? custom,
        subscribed,
        feedSource: src,
      },
    )
    const matchedItem = mergedCfg.items.find(
      (it) => it.id === effectiveTopicId || it.id === canonicalPresetId(effectiveTopicId),
    )

    let targetDesc = null
    if (matchedItem) {
      targetDesc = buildResolvedTopicDescriptor({ ...matchedItem, enabled: true })
    } else if (effectiveTopicId.startsWith('custom:')) {
      const kw = cleanArxivTerm(effectiveTopicId.slice(7))
      if (kw) {
        targetDesc = {
          id: 'custom:' + kw,
          label: kw,
          domain: 'custom',
          kind: 'custom',
          categories: [],
          arxivCategories: [],
          keywords: [kw],
          openalexQuery: kw,
        }
      }
    } else {
      const preset = PRESET_TOPIC_MAP.get(canonicalPresetId(effectiveTopicId))
      if (preset) {
        targetDesc = buildResolvedTopicDescriptor({
          id: preset.id,
          label: preset.label,
          domain: 'cs',
          categories: [...preset.arxivCategories],
          keywords: parseTopicArxivTerms(preset.arxivQuery),
          enabled: true,
        })
      }
    }

    if (!targetDesc) {
      throw new Error('订阅拉取失败：未找到主题（' + effectiveTopicId + '）')
    }

    topics.push({
      id: targetDesc.id,
      label: targetDesc.label,
      ...(targetDesc.desc ? { desc: targetDesc.desc } : {}),
      domain: targetDesc.domain,
      kind: targetDesc.kind === 'customKeyword' ? 'custom' : targetDesc.kind,
      categories: [...targetDesc.categories],
      arxivCategories: [...targetDesc.arxivCategories],
    })

    if (useArxiv) {
      pushTask(
        'arxiv',
        targetDesc.id,
        targetDesc.label,
        () =>
          searchArxivLatest({
            categories: targetDesc.categories,
            keywords: targetDesc.keywords,
            limit: max,
            timeoutMs,
            now,
            fetchImpl,
            networkConfig,
          }),
        () => [targetDesc.id],
      )
    }
    if (useOpenAlex && (targetDesc.openalexQuery || targetDesc.keywords.length > 0 || src === 'openalex')) {
      pushTask(
        'openalex',
        targetDesc.id,
        targetDesc.label,
        () =>
          searchOpenAlexLatest({
            ...(targetDesc.openalexQuery
              ? { topicQueries: targetDesc.openalexQuery }
              : targetDesc.keywords.length > 0
                ? { keywords: targetDesc.keywords }
                : { topicQueries: targetDesc.label }),
            limit: max,
            timeoutMs,
            days,
            now,
            fetchImpl,
            networkConfig,
          }),
        () => [targetDesc.id],
      )
    }
    return executeTasks()
  }

  // 4a. 新版可编辑主题列表模式（传了 items 或 topicsConfig）
  const hasStructuredTopics =
    (Array.isArray(rawItems) && rawItems.length > 0) ||
    Boolean(topicsConfig && typeof topicsConfig === 'object')

  if (hasStructuredTopics) {
    const normCfg = normalizeTopicsConfig(
      topicsConfig
        ? {
            ...topicsConfig,
            ...(rawItems !== undefined ? { items: rawItems } : {}),
            ...(rawCustomKeywords !== undefined
              ? { customKeywords: rawCustomKeywords }
              : custom !== undefined
                ? { custom }
                : {}),
          }
        : {
            items: rawItems,
            customKeywords: rawCustomKeywords ?? custom,
            subscribed,
            feedSource: src,
          },
    )
    const activeTopics = resolveSubscribedTopics(normCfg)
    if (activeTopics.length === 0) {
      return executeTasks()
    }

    const structuredItems = activeTopics.filter((t) => t.kind !== 'customKeyword')
    const keywordOnlyItems = activeTopics.filter((t) => t.kind === 'customKeyword')

    for (const t of activeTopics) {
      topics.push({
        id: t.id,
        label: t.label,
        ...(t.desc ? { desc: t.desc } : {}),
        domain: t.domain,
        kind: t.kind === 'customKeyword' ? 'custom' : t.kind,
        categories: [...t.categories],
        arxivCategories: [...t.arxivCategories],
      })
    }

    const unitCount = structuredItems.length + (keywordOnlyItems.length > 0 ? 1 : 0)
    const perLimit = clampInt(unitCount <= 1 ? max : Math.max(8, Math.ceil((max * 1.5) / unitCount)), max, 1, 50)

    for (const t of structuredItems) {
      if (useArxiv) {
        pushTask(
          'arxiv',
          t.id,
          t.label,
          () =>
            searchArxivLatest({
              categories: t.categories,
              keywords: t.keywords,
              limit: perLimit,
              timeoutMs,
              now,
              fetchImpl,
              networkConfig,
            }),
          () => [t.id],
        )
      }
      if (useOpenAlex && (t.openalexQuery || t.keywords.length > 0 || src === 'openalex')) {
        pushTask(
          'openalex',
          t.id,
          t.label,
          () =>
            searchOpenAlexLatest({
              ...(t.openalexQuery
                ? { topicQueries: t.openalexQuery }
                : t.keywords.length > 0
                  ? { keywords: t.keywords }
                  : { topicQueries: t.label }),
              limit: perLimit,
              timeoutMs,
              days,
              now,
              fetchImpl,
              networkConfig,
            }),
          () => [t.id],
        )
      }
    }

    if (keywordOnlyItems.length > 0) {
      const customEntries = keywordOnlyItems.map((k) => ({ id: k.id, keyword: k.keywords[0] }))
      const kwList = customEntries.map((c) => c.keyword)
      const labelText = kwList.join(', ')
      const mapTopics = (item) => matchCustomTopicIds(item, customEntries)
      if (useArxiv) {
        pushTask(
          'arxiv',
          customEntries[0].id,
          labelText,
          () => searchArxivLatest({ keywords: kwList, limit: perLimit, timeoutMs, now, fetchImpl, networkConfig }),
          mapTopics,
        )
      }
      if (useOpenAlex) {
        pushTask(
          'openalex',
          customEntries[0].id,
          labelText,
          () =>
            searchOpenAlexLatest({
              keywords: kwList,
              limit: perLimit,
              timeoutMs,
              days,
              now,
              fetchImpl,
              networkConfig,
            }),
          mapTopics,
        )
      }
    }

    return executeTasks()
  }

  // 4b. 兼容旧版调用方式：{ subscribed, custom, customKeywords, source }
  const presets = []
  const seenPresetIds = new Set()
  const effectiveSub = subscribed === undefined ? [] : subscribed
  const subscribedList = Array.isArray(effectiveSub) ? effectiveSub : effectiveSub ? [effectiveSub] : []
  for (const entry of subscribedList) {
    const rawId =
      typeof entry === 'string' ? entry.trim() : entry && typeof entry.id === 'string' ? entry.id.trim() : ''
    if (!rawId) continue
    const id = canonicalPresetId(rawId)
    if (seenPresetIds.has(id)) continue
    seenPresetIds.add(id)
    const preset = PRESET_TOPIC_MAP.get(id)
    if (!preset) {
      partialErrors.push({
        source: 'preset',
        topicId: rawId,
        label: rawId,
        message: '未知预设主题：' + rawId,
      })
      continue
    }
    presets.push(preset)
    topics.push({
      id: preset.id,
      label: preset.label,
      desc: preset.desc,
      kind: 'preset',
      arxivCategories: [...preset.arxivCategories],
    })
  }

  const customKeywords = []
  const customObjects = []
  const seenCustom = new Set()
  const combinedCustomInput = [
    ...(Array.isArray(custom) ? custom : custom ? [custom] : []),
    ...(Array.isArray(rawCustomKeywords) ? rawCustomKeywords : rawCustomKeywords ? [rawCustomKeywords] : []),
  ]
  for (const entry of combinedCustomInput) {
    if (typeof entry === 'string') {
      const kw = entry.trim()
      const key = kw.toLowerCase()
      if (!kw || seenCustom.has(key)) continue
      seenCustom.add(key)
      const customId = 'custom:' + kw
      customKeywords.push({ id: customId, keyword: kw })
      topics.push({ id: customId, label: kw, kind: 'custom' })
    } else if (entry && typeof entry === 'object') {
      const kws = parseKeywordsInput(entry.keywords ?? entry.query)
      const cats = toStringList(entry.categories ?? entry.arxivCategories, true).filter((c) =>
        RE_ARXIV_CATEGORY.test(c),
      )
      if (kws.length === 0 && cats.length === 0) continue
      const label = String(entry.label || kws[0] || cats.join(',')).trim()
      const customId = String(entry.id || 'custom:' + label).trim()
      if (seenCustom.has(customId.toLowerCase())) continue
      seenCustom.add(customId.toLowerCase())
      customObjects.push({ id: customId, label, keywords: kws, categories: cats })
      topics.push({ id: customId, label, kind: 'custom' })
    }
  }

  if (presets.length === 0 && customKeywords.length === 0 && customObjects.length === 0) {
    return executeTasks()
  }

  const unitCount = presets.length + (customKeywords.length > 0 ? 1 : 0) + customObjects.length
  const perLimit = clampInt(unitCount <= 1 ? max : Math.max(8, Math.ceil((max * 1.5) / unitCount)), max, 1, 50)

  for (const preset of presets) {
    if (useArxiv) {
      pushTask(
        'arxiv',
        preset.id,
        preset.label,
        () =>
          searchArxivLatest({
            categories: preset.arxivCategories,
            keywords: parseTopicArxivTerms(preset.arxivQuery),
            limit: perLimit,
            timeoutMs,
            now,
            fetchImpl,
            networkConfig,
          }),
        () => [preset.id],
      )
    }
    if (useOpenAlex) {
      pushTask(
        'openalex',
        preset.id,
        preset.label,
        () =>
          searchOpenAlexLatest({
            topicQueries: preset.openalexQuery,
            limit: perLimit,
            timeoutMs,
            days,
            now,
            fetchImpl,
            networkConfig,
          }),
        () => [preset.id],
      )
    }
  }

  if (customKeywords.length > 0) {
    const kwList = customKeywords.map((c) => c.keyword)
    const labelText = kwList.join(', ')
    const mapTopics = (item) => matchCustomTopicIds(item, customKeywords)
    if (useArxiv) {
      pushTask(
        'arxiv',
        customKeywords[0].id,
        labelText,
        () => searchArxivLatest({ keywords: kwList, limit: perLimit, timeoutMs, now, fetchImpl, networkConfig }),
        mapTopics,
      )
    }
    if (useOpenAlex) {
      pushTask(
        'openalex',
        customKeywords[0].id,
        labelText,
        () =>
          searchOpenAlexLatest({
            keywords: kwList,
            limit: perLimit,
            timeoutMs,
            days,
            now,
            fetchImpl,
            networkConfig,
          }),
        mapTopics,
      )
    }
  }

  for (const obj of customObjects) {
    if (useArxiv) {
      pushTask(
        'arxiv',
        obj.id,
        obj.label,
        () =>
          searchArxivLatest({
            categories: obj.categories,
            keywords: obj.keywords,
            limit: perLimit,
            timeoutMs,
            now,
            fetchImpl,
            networkConfig,
          }),
        () => [obj.id],
      )
    }
    if (useOpenAlex && obj.keywords.length > 0) {
      pushTask(
        'openalex',
        obj.id,
        obj.label,
        () =>
          searchOpenAlexLatest({
            keywords: obj.keywords,
            limit: perLimit,
            timeoutMs,
            days,
            now,
            fetchImpl,
            networkConfig,
          }),
        () => [obj.id],
      )
    }
  }

  return executeTasks()
}

/** 分页科研 Feed；每个主题/来源任务用固定容量与独立位置续拉。 */
export async function fetchTopicFeedPage(options = {}) {
  const input = options && typeof options === 'object' ? options : {}
  const limit = clampInt(input.limit, 100, 1, 100)
  const configuredSource = input.topicsConfig && input.topicsConfig.feedSource
  const requestedSource = String(
    input.source !== undefined && input.source !== null
      ? input.source
      : input.feedSource !== undefined && input.feedSource !== null
        ? input.feedSource
        : configuredSource || 'arxiv',
  ).trim()
  if (!['arxiv', 'openalex', 'both'].includes(requestedSource)) {
    throw new Error('订阅拉取失败：不支持的数据源（' + redactUserInfo(requestedSource) + '）')
  }
  const filters = {
    subscribed: input.subscribed,
    custom: input.custom,
    customKeywords: input.customKeywords,
    items: input.items,
    topicsConfig: input.topicsConfig,
    topicId: input.topicId,
    domainId: input.domainId,
    category: input.category,
    source: requestedSource,
    days: input.days === undefined ? DEFAULT_OPENALEX_WINDOW_DAYS : input.days,
  }
  let anchorNow = input.now === undefined ? Date.now() : input.now
  if (input.cursor !== undefined && input.cursor !== null) {
    const prior = decodePageCursor(input.cursor, 'feed')
    if (typeof prior.anchorNow !== 'number' || !Number.isFinite(prior.anchorNow)) {
      throw new Error('订阅分页失败：游标时间锚点无效，请重新拉取')
    }
    if (input.now !== undefined && prior.anchorNow !== input.now) {
      throw new Error('订阅分页失败：游标与当前时间范围不匹配，请重新拉取')
    }
    anchorNow = prior.anchorNow
  }
  const binding = fingerprint(filters)
  try {
    const result = await fetchTopicFeed({
      ...input,
      limit,
      now: anchorNow,
      _pageRequest: { cursor: input.cursor, binding, signal: input.signal, anchorNow },
    })
    result.partialErrors = result.partialErrors.map((error) => ({
      ...error,
      ...(error.topicId ? { topicId: redactUserInfo(error.topicId) } : {}),
      ...(error.label ? { label: redactUserInfo(error.label) } : {}),
      ...(error.message ? { message: redactUserInfo(error.message) } : {}),
    }))
    result.warnings = result.warnings.map(redactUserInfo)
    return result
  } catch (error) {
    throw new Error(safeErrorMessage(error))
  }
}
