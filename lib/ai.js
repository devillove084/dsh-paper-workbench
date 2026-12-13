/**
 * v2 内置 AI 引擎：模型清单、逐段翻译、侧边对话。
 *
 * 为什么这样拆：
 *   - 解析器、提示词、范围计算全是纯函数。模型返回的 JSON 是整条链里最容易坏的一环，
 *     拿固定样例就能断言，不需要真的调 LLM；
 *   - 网络/流式调用统一经 getServices() 注入的 llm 走，测试里换成假 llm 即可，
 *     所以整个模块在没有 DSH 宿主的机器上也能跑；
 *   - 事件形状严格按 docs/v2-contracts.md §7.2，SSE 层（lib/sse.js）只做转发。
 *
 * 翻译的落盘策略：trans.json 的键是段落/标题 hash，和页码解耦；写盘按节 + 1 秒节流，
 * 中断时把已经翻好的部分 flush 掉，绝不覆盖旧译文。
 */

import {
  composeAdhocPrompt,
  composeChatPrompt,
  composeTitlePrompt,
  composeTranslatePrompt,
  normalizeTargetLanguage,
} from './prompts.js'

export const EMPTY_MODEL_MESSAGE = '没有可用的模型：请先在 DSH 设置里配置模型适配器'
export const NO_DOC_MESSAGE = '这篇论文还没有文档模型：先在工作台打开一次（或点「重建文档模型」）'
export const DEFAULT_TRANSLATE_CONCURRENCY = 10
export const MAX_TRANSLATE_CONCURRENCY = 100
export const BATCH_MODES = Object.freeze({
  standard: Object.freeze({ mode: 'standard', maxChars: 2000, maxItems: 6 }),
  fast: Object.freeze({ mode: 'fast', maxChars: 4000, maxItems: 12 }),
})

export function resolveBatchSizing(batchMode) {
  return batchMode === 'fast' ? BATCH_MODES.fast : BATCH_MODES.standard
}

const MAX_SELECTION_PARAGRAPHS = 400
const FLUSH_INTERVAL_MS = 1000
const RETRY_DELAYS_MS = [2000, 4000, 8000]
const MAX_TOKENS_CAP = 16384
const MAX_HISTORY_MESSAGES = 12
const MAX_HISTORY_CHARS = 2000
const SECTION_CONTEXT_CHARS = 6000
const PAPER_CONTEXT_CHARS = 8000
const GLOSSARY_ABSTRACT_MAX_CHARS = 600
const GLOSSARY_MAX_TERMS = 24
const GLOSSARY_MAX_HEADINGS = 12

const ACRONYM_STOPWORDS = new Set([
  'II', 'III', 'IV', 'VI', 'VII', 'VIII', 'IX', 'XI', 'XII',
  'FIG', 'FIGS', 'TAB', 'TABS', 'TABLE', 'TABLES', 'EQ', 'EQS', 'SEC', 'SECS', 'ALG', 'ALGS',
  'THE', 'AND', 'FOR', 'WITH', 'FROM', 'THIS', 'THAT', 'OUR', 'ARE', 'WAS', 'WERE', 'NOT',
  'ALL', 'CAN', 'MAY', 'USE', 'USED', 'USING', 'NEW', 'TWO', 'ONE', 'SIX', 'TEN', 'TOP',
  'PRO', 'CON', 'VIA', 'PER', 'NON', 'SUB', 'PRE', 'POST', 'END', 'SET', 'LET', 'HOW', 'WHY',
  'ABSTRACT', 'INTRODUCTION', 'BACKGROUND', 'PRELIMINARIES', 'METHOD', 'METHODS', 'METHODOLOGY',
  'APPROACH', 'EXPERIMENTS', 'EVALUATION', 'RESULTS', 'DISCUSSION', 'CONCLUSION', 'CONCLUSIONS',
  'LIMITATIONS', 'REFERENCES', 'BIBLIOGRAPHY', 'APPENDIX', 'SUPPLEMENTARY', 'ACKNOWLEDGMENTS',
  'ACKNOWLEDGEMENTS', 'IEEE', 'ACM', 'ICML', 'ICLR', 'NEURIPS', 'NIPS', 'CVPR', 'ICCV', 'ECCV',
  'ACL', 'EMNLP', 'NAACL', 'AAAI', 'IJCAI', 'KDD', 'SIGIR', 'WWW', 'OSDI', 'SOSP', 'USENIX',
  'PDF', 'URL', 'DOI', 'ISSN', 'ISBN', 'USA', 'UK', 'EU', 'MIT', 'CC', 'BY', 'ET', 'AL',
])

const MIXED_TERM_STOPWORDS = new Set([
  'PhD', 'MSc', 'BSc', 'LaTeX', 'BibTeX', 'arXiv', 'GitHub', 'macOS', 'JavaScript', 'TypeScript',
  'McCulloch', 'MacBook', 'PowerPoint', 'YouTube', 'LinkedIn',
])

function messageOf(error) {
  return error && error.message ? error.message : String(error)
}

function abortError() {
  const error = new Error('已取消')
  error.name = 'AbortError'
  return error
}

function isAbort(error) {
  return Boolean(error && (error.name === 'AbortError' || error.aborted === true))
}

function throwIfAborted(signal) {
  if (signal && signal.aborted) throw abortError()
}

function labelOf(model) {
  return model ? model.provider + '/' + model.model : ''
}

function truncate(text, max) {
  const value = String(text === undefined || text === null ? '' : text)
  return value.length > max ? value.slice(0, max) : value
}

/** 配置里允许 `{provider, model}` 或 `"provider/model"` 两种写法，统一成对象。 */
function normalizeModel(value) {
  if (!value) return null
  if (typeof value === 'string') {
    const text = value.trim()
    const slash = text.indexOf('/')
    if (slash > 0 && slash < text.length - 1) {
      return { provider: text.slice(0, slash), model: text.slice(slash + 1) }
    }
    return null
  }
  if (typeof value === 'object') {
    const provider = String(value.provider || value.providerId || '').trim()
    const model = String(value.model || value.id || '').trim()
    if (!provider || !model) return null
    const out = { provider, model }
    if (value.reasoningEffort) out.reasoningEffort = String(value.reasoningEffort)
    return out
  }
  return null
}

function readServices(getServices) {
  try {
    const value = typeof getServices === 'function' ? getServices() : null
    return value && typeof value === 'object' ? value : {}
  } catch {
    // 宿主服务在启动早期可能还没注入，按「没有模型」处理即可，不要炸掉面板
    return {}
  }
}

function followSelection(agentDefaultModel) {
  if (!agentDefaultModel || typeof agentDefaultModel.currentSelection !== 'function') return null
  try {
    return normalizeModel(agentDefaultModel.currentSelection())
  } catch {
    return null
  }
}

/** 段落键：doc.json 里的 paragraph.hash，统一小写（契约要求键大小写不敏感）。 */
export function paragraphKey(paragraph) {
  const hash = paragraph && typeof paragraph === 'object' ? paragraph.hash : paragraph
  return String(hash === undefined || hash === null ? '' : hash).trim().toLowerCase()
}

/** 标题键：`t:` + sections[].hash，和段落键区分开，避免同一个 hash 撞车。 */
export function titleKey(section) {
  const hash = section && typeof section === 'object' ? section.hash : section
  const value = String(hash === undefined || hash === null ? '' : hash).trim().toLowerCase()
  return value ? 't:' + value : ''
}

/**
 * 由字符数估算输出 token 预算：中文大约 1 字 ≈ 1.8 token。
 * 夹在 [min, max] 之间，避免 0 段或超长段落把请求参数弄坏。
 */
export function clampMaxTokens(chars, { min = 512, max = 8192, factor = 1.8 } = {}) {
  const value = Number(chars)
  if (!Number.isFinite(value) || value <= 0) return min
  return Math.min(max, Math.max(min, Math.round(value * factor)))
}

/**
 * 把段落分批：同节相邻、每批 ≤ maxItems 段且 ≤ maxChars 字符。
 * 分批是为了：① 一次请求能对齐更多上下文；② 单批失败时兜底成本可控。
 * 单段超过 maxChars 时独占一批，不能把它拆开（拆开会切断句子）。
 */
export function chunkItems(items, { maxChars = 2000, maxItems = 6 } = {}) {
  const charLimit = Math.max(1, Number(maxChars) || 2000)
  const itemLimit = Math.max(1, Number(maxItems) || 6)
  const chunks = []
  let current = []
  let chars = 0
  const flush = () => {
    if (!current.length) return
    chunks.push(current)
    current = []
    chars = 0
  }
  for (const item of items || []) {
    if (!item) continue
    const text = String(item.text || '')
    const section = String(item.section || '')
    const sectionChanged = current.length > 0 && String(current[0].section || '') !== section
    if (current.length > 0 && (sectionChanged || current.length >= itemLimit || chars + text.length > charLimit)) {
      flush()
    }
    current.push(item)
    chars += text.length
  }
  flush()
  return chunks
}

function formatGlossaryBlock(glossary) {
  if (!glossary) return ''
  if (typeof glossary === 'string') return glossary.trim()
  if (typeof glossary !== 'object') return ''
  if (typeof glossary.glossaryBlock === 'string' && glossary.glossaryBlock.trim()) {
    return glossary.glossaryBlock.trim()
  }
  const lines = []
  const abs = typeof glossary.abstract === 'string' ? glossary.abstract.trim() : ''
  const terms = Array.isArray(glossary.terms) ? glossary.terms.filter(Boolean) : []
  const headings = Array.isArray(glossary.headings) ? glossary.headings.filter((h) => h && h.en && h.zh) : []
  if (abs) lines.push('- 论文摘要概览：' + truncateCleanly(abs, GLOSSARY_ABSTRACT_MAX_CHARS))
  if (terms.length > 0) {
    lines.push('- 核心术语/缩写（专有模型名与缩写保留英文，其余术语全篇译法严格统一）：' + terms.slice(0, GLOSSARY_MAX_TERMS).join(', '))
  }
  if (headings.length > 0) {
    lines.push(
      '- 已译章节标题术语锚点（正文遇到相同概念须与节标题译法保持一致）：' +
        headings
          .slice(0, GLOSSARY_MAX_HEADINGS)
          .map((h) => h.en + ' -> ' + h.zh)
          .join('；'),
    )
  }
  if (lines.length === 0) return ''
  return ['全篇背景与术语表（仅供统一译法与消歧参考，请勿翻译或输出本背景块）：', ...lines].join('\n')
}

function truncateCleanly(value, maxChars = GLOSSARY_ABSTRACT_MAX_CHARS) {
  const clean = String(value === undefined || value === null ? '' : value)
    .replace(/\s+/g, ' ')
    .trim()
  if (!clean || clean.length <= maxChars) return clean
  const budget = Math.max(1, maxChars - 1)
  let cut = clean.slice(0, budget)
  const boundary = Math.max(
    cut.lastIndexOf('. '),
    cut.lastIndexOf('。'),
    cut.lastIndexOf('; '),
    cut.lastIndexOf(', '),
    cut.lastIndexOf(' '),
  )
  if (boundary >= Math.floor(budget * 0.75)) {
    cut = cut.slice(0, boundary).replace(/[,;:\s]+$/, '')
  }
  return cut + '…'
}

/** 翻译 prompt：交由 lib/prompts.js 统一拼装（Prefix-Cache 排布 + 协议壳锁定 + 多语言与术语表合并）。 */
export function buildTranslatePrompt({ paper, section, items, glossary, abstract, target, prompts } = {}) {
  const { system, user } = composeTranslatePrompt({
    paper,
    section,
    items,
    glossary,
    abstract,
    target,
    prompts,
  })
  return { system, user }
}

/**
 * 公式卫生：模型偶尔会把行内公式写坏（MathML 标签、\(…\) 与 $…$ 双写、公式里换行）。
 * 只做「不改变数学含义」的清理；拿不准的地方原样保留，宁可少改。
 */
export function tidyMath(text) {
  let out = String(text === undefined || text === null ? '' : text)
  if (!out) return ''
  // MathML / 富文本残留
  out = out.replace(
    /<\/?(?:math|semantics|annotation|mrow|mi|mn|mo|msup|msub|msqrt|mfrac|mtext|mspace|mtable|mtr|mtd)\b[^>]*>/gi,
    '',
  )
  // \[ ... \] 与 \( ... \) → $ ... $
  out = out.replace(/\\\[([\s\S]*?)\\\]/g, (_, body) => '$' + String(body).trim() + '$')
  out = out.replace(/\\\(([\s\S]*?)\\\)/g, (_, body) => '$' + String(body).trim() + '$')
  // 正文里的 $$...$$ 收成行内 $...$
  out = out.replace(/\$\$([^$\n]+?)\$\$/g, (_, body) => '$' + String(body).trim() + '$')
  // 行内公式内部不换行（不允许跨越空行分段）。开 $ 后必须紧跟非空白、闭 $ 前也必须是非空白：
  // 否则「价格是 $5，公式 $x+y$」会把 "5，公式 " 当成公式内容配对。
  out = out.replace(/\$(?=\S)((?:(?!\n\s*\n)[^$]){1,400}?)(?<=\S)\$/g, (_, body) => '$' + String(body).replace(/\s*\n\s*/g, ' ').trim() + '$')
  // 三个以上的 $ 收成两个（JS 替换串里的 $$ 是字面量 $，这里要写成 $$$$）
  out = out.replace(/\${3,}/g, '$$$$')
  // 中文标点两侧的多余空格
  out = out.replace(/[ \t]+([，。；：！？）】」』])/g, '$1').replace(/([（【「『])[ \t]+/g, '$1')
  return out.trim()
}

/**
 * 从可能带前言/代码块的回复里抠出 JSON 文本。
 *
 * 不能用「第一个 open 到最后一个 close」：模型常在 JSON 后面补一句带方括号的说明
 * （「（[12] 是原文引用）」），那样切出来的串包含尾注、JSON.parse 直接失败，
 * 整批翻译会退化成逐段请求。这里按括号深度找第一个真正闭合的位置。
 */
function extractJson(text, open, close) {
  let raw = String(text === undefined || text === null ? '' : text).trim()
  const fence = raw.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fence) raw = fence[1].trim()
  const start = raw.indexOf(open)
  if (start < 0) return ''
  let depth = 0
  let inString = false
  let escaped = false
  for (let index = start; index < raw.length; index += 1) {
    const char = raw[index]
    if (inString) {
      if (escaped) escaped = false
      else if (char === '\\') escaped = true
      else if (char === '"') inString = false
      continue
    }
    if (char === '"') inString = true
    else if (char === open) depth += 1
    else if (char === close) {
      depth -= 1
      if (depth === 0) return raw.slice(start, index + 1)
    }
  }
  // 没闭合（回复被截断）：退回「到最后一个 close」，让解析器报错走逐段兜底
  const end = raw.lastIndexOf(close)
  return end > start ? raw.slice(start, end + 1) : ''
}

/**
 * 解析批量翻译回复，返回 { 段落 id: 中文 }。
 * 坏 JSON、不是数组、缺任意一个预期的 id、译文为空 → 返回 null，
 * 让调用方走「逐段兜底」，而不是把半截结果写进 trans.json。
 */
export function parseTranslateReply(text, expectedIds) {
  const ids = (expectedIds || []).map((id) => String(id))
  if (!ids.length) return null
  const raw = extractJson(text, '[', ']')
  if (!raw) return null
  let data
  try {
    data = JSON.parse(raw)
  } catch {
    return null
  }
  if (!Array.isArray(data)) return null
  const found = new Map()
  for (const row of data) {
    if (!row || typeof row !== 'object') continue
    const id = String(row.id === undefined || row.id === null ? '' : row.id).trim()
    const zh = typeof row.zh === 'string' ? tidyMath(row.zh) : ''
    if (id && zh) found.set(id, zh)
  }
  const out = {}
  for (const id of ids) {
    const zh = found.get(id)
    if (!zh) return null
    out[id] = zh
  }
  return out
}

/** 标题翻译回复：JSON 对象 { 原标题: 中文 }；缺任意一个标题同样返回 null。 */
function parseTitleReply(text, titles) {
  const raw = extractJson(text, '{', '}')
  if (!raw) return null
  let data
  try {
    data = JSON.parse(raw)
  } catch {
    return null
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null
  const map = new Map()
  for (const [from, to] of Object.entries(data)) {
    if (typeof to === 'string' && to.trim()) map.set(String(from).trim(), tidyMath(to))
  }
  const out = {}
  for (const title of titles) {
    const key = String(title === undefined || title === null ? '' : title).trim()
    const zh = map.get(key)
    if (!zh) return null
    out[key] = zh
  }
  return out
}

export function buildTitlePrompt({ doc, sections, target, prompts, glossary } = {}) {
  const { system, user } = composeTitlePrompt({ doc, sections, target, prompts, glossary })
  return { system, user }
}

function paragraphsOfSection(doc, sectionId) {
  const paragraphs = Array.isArray(doc && doc.paragraphs) ? doc.paragraphs : []
  return paragraphs.filter((paragraph) => paragraph && String(paragraph.section || '') === String(sectionId))
}

function findSection(doc, sectionId) {
  const sections = Array.isArray(doc && doc.sections) ? doc.sections : []
  return sections.find((section) => section && String(section.id) === String(sectionId)) || null
}

/** 结论节：优先按标题找，找不到就退化成最后一节（论文结构千奇百怪，不能死认 Conclusion）。 */
function pickConclusionSection(doc) {
  const sections = Array.isArray(doc && doc.sections) ? doc.sections : []
  const pattern = /(conclusion|conclusions|讨论|结论|总结|discussion|summary|limitations)/i
  for (let index = sections.length - 1; index >= 0; index -= 1) {
    if (sections[index] && pattern.test(String(sections[index].title || ''))) return sections[index]
  }
  return sections.length ? sections[sections.length - 1] : null
}

/**
 * 对话上下文（纯函数）：
 *   - section 范围：本节正文 ≤ maxChars（默认 6000），选中文字附在最后；
 *   - paper 范围：摘要 + 全部节标题 + 结论节正文，总长 ≤ maxChars（默认 8000）。
 * 超长直接截断加省略号：宁可少给一点，也不要把整本 PDF 塞进 prompt 把模型撑爆。
 */
export function buildChatContext({ doc, meta, sectionId, page, selection, scope, maxChars } = {}) {
  const paperScope = scope === 'paper'
  const limit = Number(maxChars) > 0 ? Number(maxChars) : paperScope ? PAPER_CONTEXT_CHARS : SECTION_CONTEXT_CHARS
  const parts = []
  if (paperScope) {
    if (meta && meta.abstract) parts.push('【摘要】\n' + String(meta.abstract))
    const sections = Array.isArray(doc && doc.sections) ? doc.sections : []
    const titles = sections.map((section) => section && section.title).filter(Boolean)
    if (titles.length) parts.push('【章节】\n' + titles.join('\n'))
    const conclusion = pickConclusionSection(doc)
    if (conclusion) {
      const body = paragraphsOfSection(doc, conclusion.id).map((paragraph) => paragraph.text).filter(Boolean).join('\n')
      if (body) parts.push('【' + (conclusion.title || '结论') + '】\n' + body)
    }
  } else {
    const section = findSection(doc, sectionId)
    if (section) {
      const body = paragraphsOfSection(doc, section.id).map((paragraph) => paragraph.text).filter(Boolean).join('\n')
      parts.push('【' + (section.title || '本节') + '】\n' + body)
    } else if (doc && page) {
      const paragraphs = Array.isArray(doc.paragraphs) ? doc.paragraphs : []
      const body = paragraphs
        .filter((paragraph) => paragraph && Number(paragraph.page) === Number(page))
        .map((paragraph) => paragraph.text)
        .filter(Boolean)
        .join('\n')
      if (body) parts.push('【第 ' + page + ' 页】\n' + body)
    }
  }
  // 选中文字单独留预算：先截断正文再拼它，否则用户选中一句问「这段什么意思」，
  // 模型根本拿不到那句（正文已经吃掉全部预算）。
  const selected = selection ? String(selection).trim() : ''
  const selectionPart = selected ? '【选中原文】\n' + selected : ''
  const body = parts.join('\n\n')
  const room = selectionPart ? Math.max(600, limit - selectionPart.length - 8) : limit
  const clipped = body.length > room ? body.slice(0, room) + '…' : body
  const text = selectionPart ? clipped + '\n\n' + selectionPart : clipped
  return text.length > limit + selectionPart.length ? text.slice(0, limit + selectionPart.length) : text
}

/**
 * 组装发给 llm.stream 的 messages：最近 12 条历史（每条截断 2000 字符）+ 本轮问题。
 * 历史太长会把上下文挤掉，太短又接不上；12 条是「一问一答」翻页阅读的经验值。
 */
export function buildChatMessages({ meta, context, history, question } = {}) {
  const messages = []
  const list = Array.isArray(history) ? history.slice(-MAX_HISTORY_MESSAGES) : []
  for (const item of list) {
    if (!item) continue
    const text = truncate(item.content, MAX_HISTORY_CHARS).trim()
    if (!text) continue
    messages.push({ role: item.role === 'assistant' ? 'assistant' : 'user', content: [{ type: 'text', text }] })
  }
  const head = []
  if (meta && meta.title) head.push('论文：' + String(meta.title))
  if (context) head.push(context)
  head.push('问题：' + String(question === undefined || question === null ? '' : question))
  messages.push({ role: 'user', content: [{ type: 'text', text: head.join('\n\n') }] })
  return messages
}

/** 选模型：工作台配置优先，null 表示跟随 DSH 当前模型；都没有就是 null。 */
const SKIP_TRANSLATE_KINDS = new Set(['formula', 'figure', 'table'])

/**
 * 作者/机构行：不该当正文翻译。
 *
 * PP-StructureV3 会把「标题下半句 + 作者行」并成一个 text 块，模型收到这种块往往原样
 * 返回英文，前端就会在原文下面再贴一遍英文。这里按三个特征认：带 †/‡/∗ 之类的署名
 * 符号、逗号很多、没有句末标点（真段落几乎总是以句号结束）。
 */
export function looksLikeByline(text) {
  const value = String(text === undefined || text === null ? '' : text).trim()
  if (!value || value.length > 1500) return false
  if (/[。！？!?]$/.test(value)) return false
  if (/[†‡∗§¶]/.test(value)) return true
  const commas = (value.match(/[,，]/g) || []).length
  if (commas < 4) return false
  // 有谓语/功能词就可能是真句子（"We show that, ..."），别误伤
  return !/\b(is|are|was|were|be|we|our|this|that|these|those|with|from|by|for|and|the)\b/i.test(value)
}

/** 纯编号、纯数字、纯标点或纯符号块（不含任何自然语言字母/文字）：零成本预跳过，不浪费模型请求。 */
export function isTrivialUntranslatable(text) {
  const value = String(text === undefined || text === null ? '' : text).trim()
  if (!value) return true
  return !/\p{L}/u.test(value)
}

/** 归一化后比较两段文字是否相同（去掉空白、标点、大小写差异）。 */
export function sameText(a, b) {
  const flat = (value) => String(value === undefined || value === null ? '' : value)
    .toLowerCase()
    .replace(/[\s　]+/g, '')
    .replace(/[.,;:!?、，。；：！？"'“”‘’()（）\[\]【】—-]/g, '')
  const left = flat(a)
  const right = flat(b)
  if (!left || !right) return false
  return left === right
}

export function resolveModel(configAi, follow, kind) {
  const ai = configAi && typeof configAi === 'object' ? configAi : {}
  const configured = kind === 'chat' ? ai.chatModel : ai.translateModel
  return normalizeModel(configured) || normalizeModel(follow)
}

function stripLatexForTermScan(text) {
  return String(text || '')
    .replace(/\$\$[\s\S]*?\$\$/g, ' ')
    .replace(/\$[^$\n]{1,300}\$/g, ' ')
    .replace(/\\[a-zA-Z]+/g, ' ')
}

function extractOpeningSummary(doc, meta) {
  if (meta && typeof meta.abstract === 'string' && meta.abstract.trim()) {
    return truncateCleanly(meta.abstract, GLOSSARY_ABSTRACT_MAX_CHARS)
  }
  const sections = Array.isArray(doc && doc.sections) ? doc.sections : []
  const paragraphs = Array.isArray(doc && doc.paragraphs) ? doc.paragraphs : []
  const validBody = (p) =>
    Boolean(
      p &&
      typeof p.text === 'string' &&
      p.text.trim() &&
      !SKIP_TRANSLATE_KINDS.has(p.kind || 'body') &&
      p.kind !== 'heading' &&
      p.kind !== 'caption' &&
      p.kind !== 'footnote' &&
      !looksLikeByline(p.text),
    )

  // 优先查找显式 Abstract / 摘要 小节
  const absSection = sections.find((s) => s && /^(?:\d+(?:\.\d+)*\.?\s*)?(?:abstract|摘要|summary)\b/i.test(String(s.title || '').trim()))
  if (absSection) {
    const absParas = paragraphs.filter((p) => validBody(p) && String(p.section || '') === String(absSection.id)).slice(0, 2)
    if (absParas.length > 0) {
      return truncateCleanly(absParas.map((p) => p.text.trim()).join(' '), GLOSSARY_ABSTRACT_MAX_CHARS)
    }
  }

  // 检查前几段是否自带 Abstract: 前缀或 abstract kind
  const explicitAbsPara = paragraphs.slice(0, 4).find(
    (p) => p && (p.kind === 'abstract' || /^(?:abstract|摘要)\s*[:：.—-]/i.test(String(p.text || '').trim())),
  )
  if (explicitAbsPara && !looksLikeByline(explicitAbsPara.text)) {
    const cleaned = String(explicitAbsPara.text || '').replace(/^(?:abstract|摘要)\s*[:：.—-]\s*/i, '').trim()
    if (cleaned) return truncateCleanly(cleaned, GLOSSARY_ABSTRACT_MAX_CHARS)
  }

  // 退回开篇第 1 节前 1-2 段（仅在真实篇幅文档且段落足够充实时启用，避免短小合成测试样本把正文塞进背景块）
  if (paragraphs.length >= 4 && sections.length > 0) {
    const firstSec = sections[0]
    const opening = paragraphs
      .filter((p) => validBody(p) && String(p.section || '') === String(firstSec.id) && p.text.trim().length >= 80)
      .slice(0, 2)
    if (opening.length > 0) {
      return truncateCleanly(opening.map((p) => p.text.trim()).join(' '), GLOSSARY_ABSTRACT_MAX_CHARS)
    }
  }
  return ''
}

function extractTechnicalTerms(doc, title, summary) {
  const paragraphs = Array.isArray(doc && doc.paragraphs) ? doc.paragraphs : []
  const bodyChunks = []
  if (title) bodyChunks.push(String(title))
  if (summary) bodyChunks.push(String(summary))
  let bodyParaCount = 0
  for (const p of paragraphs) {
    if (!p || typeof p.text !== 'string') continue
    const kind = p.kind || 'body'
    if (SKIP_TRANSLATE_KINDS.has(kind) || kind === 'heading' || looksLikeByline(p.text)) continue
    const raw = p.text.trim()
    if (!raw) continue
    // 跳过全大写标题式短行，避免把 RELATED WORK 等全大写英文普通词当成缩写
    if (raw.length > 8 && !/[a-z]/.test(raw) && raw.includes(' ')) continue
    bodyChunks.push(stripLatexForTermScan(raw))
    bodyParaCount += 1
  }
  if (bodyChunks.length === 0) return []

  const fullText = bodyChunks.join('\n')
  const stats = new Map()
  let seq = 0

  const recordTerm = (rawToken, isSpecial) => {
    const token = String(rawToken || '').replace(/^[-(]+|[-.,;:)]+$/g, '').trim()
    if (token.length < 2 || token.length > 28) return
    if (MIXED_TERM_STOPWORDS.has(token)) return
    const upper = token.toUpperCase()
    if (ACRONYM_STOPWORDS.has(upper)) return
    if (token.endsWith('s') && token.length >= 3 && ACRONYM_STOPWORDS.has(upper.slice(0, -1))) return

    const canonicalKey = token.endsWith('s') && /^[A-Z]{2,}s$/.test(token) ? token.slice(0, -1) : token
    const existing = stats.get(canonicalKey)
    if (existing) {
      existing.count += 1
      if (isSpecial) existing.special = true
    } else {
      stats.set(canonicalKey, { term: canonicalKey, count: 1, special: Boolean(isSpecial), order: seq++ })
    }
  }

  // 1) CamelCase / 大小写混合模型与算法专名（如 FlashAttention, DeepSeek, LoRA, RoPE, AdamW, PyTorch, SwiGLU, QLoRA）
  const mixedRe = /\b(?:[A-Z][a-z]+[A-Z][A-Za-z0-9]*(?:-[A-Za-z0-9.]+)*|[A-Z]{2,}[a-z]+[A-Z][A-Za-z0-9]*(?:-[A-Za-z0-9.]+)*)\b/g
  let m
  while ((m = mixedRe.exec(fullText)) !== null) {
    recordTerm(m[0], true)
  }

  // 2) 带版本号/位宽/硬件代号的专有标识（如 GPT-4, ResNet-50, Llama-3, FP16, BF16, INT8, A100, H100）
  const specRe = /\b(?:[A-Z]{2,}-\d+[A-Za-z0-9.]*|[A-Z][a-z]{2,}-\d+[A-Za-z0-9.]*|(?:FP|BF|INT|TF)\d{1,2}|[AHV]\d{2,3})\b/g
  while ((m = specRe.exec(fullText)) !== null) {
    recordTerm(m[0], true)
  }

  // 3) 大写技术缩写（如 HBM, SRAM, KV, MHA, GQA, MLA, MoE, RLHF, DPO, SOTA, FLOPs, TFLOPs, GSM8K）
  const acronymRe = /\b[A-Z]{2,}[0-9a-z-]*\b/g
  while ((m = acronymRe.exec(fullText)) !== null) {
    const tok = m[0]
    // 纯大写字母无数字/小写后缀时限制在 2..6 字符，过滤超长全大写普通英文单词
    if (/^[A-Z]+$/.test(tok) && tok.length > 6) continue
    const hasMixedOrDigit = /[0-9a-z-]/.test(tok)
    recordTerm(tok, hasMixedOrDigit && /[a-z0-9]/.test(tok) && !/^[A-Z]+s$/.test(tok))
  }

  const minAcronymHits = bodyParaCount >= 4 ? 2 : 1
  const candidates = [...stats.values()].filter((item) => item.special || item.count >= minAcronymHits)
  candidates.sort((a, b) => {
    const scoreA = (a.special ? 4 : 0) + Math.min(a.count, 10) * 2
    const scoreB = (b.special ? 4 : 0) + Math.min(b.count, 10) * 2
    return (scoreB - scoreA) || (a.order - b.order)
  })
  return candidates.slice(0, GLOSSARY_MAX_TERMS).map((item) => item.term)
}

function extractTranslatedHeadings(doc, trans) {
  const sections = Array.isArray(doc && doc.sections) ? doc.sections : []
  if (!sections.length || !trans || typeof trans !== 'object') return []
  const rawEntries = trans.entries && typeof trans.entries === 'object' ? trans.entries : trans
  const byLower = new Map()
  for (const [k, v] of Object.entries(rawEntries)) {
    const key = String(k || '').trim().toLowerCase()
    if (!key.startsWith('t:')) continue
    const zh = typeof v === 'string' ? v.trim() : v && typeof v.zh === 'string' ? v.zh.trim() : ''
    if (zh) byLower.set(key, zh)
  }
  if (byLower.size === 0) return []
  const out = []
  for (const sec of sections) {
    if (!sec || !sec.title || !sec.hash) continue
    const key = titleKey(sec)
    const zh = key ? byLower.get(key) : ''
    const en = String(sec.title).trim()
    if (!en || !zh || sameText(en, zh)) continue
    out.push({ en, zh })
    if (out.length >= GLOSSARY_MAX_HEADINGS) break
  }
  return out
}

/**
 * 零额外 LLM 调用、纯确定性提取整篇论文翻译上下文与术语锚点（< 5ms）：
 *   a) 论文标题；
 *   b) 精简摘要/开篇概览（<= 600 字符）；
 *   c) 高置信度技术缩写与模型/算法专名（<= 24 个）；
 *   d) 已翻译章节标题锚点 `英文标题 -> 中文标题`（<= 12 条）。
 */
export function buildPaperGlossary({ doc, meta, trans } = {}) {
  const title = String((meta && meta.title) || (doc && doc.title) || '').trim()
  const abstract = extractOpeningSummary(doc, meta)
  const terms = extractTechnicalTerms(doc, title, abstract)
  const headings = extractTranslatedHeadings(doc, trans)
  const glossaryBlock = formatGlossaryBlock({ abstract, terms, headings })
  return {
    title,
    abstract,
    terms,
    headings,
    glossaryBlock,
    text: glossaryBlock,
  }
}

/**
 * 组装划词/选段一次性翻译提示词：
 *   - 交由 lib/prompts.js 统一拼装（兼容旧契约，支持多语言、自定义模板与术语表）。
 */
export function buildAdhocTranslatePrompt({ text, contextText, paperTitle, target, prompts } = {}) {
  const { system, user } = composeAdhocPrompt({ text, contextText, paperTitle, target, prompts })
  return { system, user }
}

// ---------------------------------------------------------------- 流式调用小工具

function finishError(reason) {
  const failure = (reason && reason.failure) || {}
  const error = new Error(failure.message || '模型调用失败：没有返回原因')
  if (failure.code) error.code = failure.code
  if (failure.status) error.status = failure.status
  return error
}

function isRateLimitOrOverload(error) {
  if (!error) return false
  const status = Number(error.status) || Number(error.code) || 0
  if (status === 429 || status === 502 || status === 503 || status === 504 || status === 529) return true
  return /rate.?limit|too many requests|\b(?:429|502|503|504|529)\b|overloaded|bad gateway|service unavailable|gateway timeout|throttl/i.test(
    messageOf(error),
  )
}

function isRetryable(error) {
  if (!error) return false
  if (isRateLimitOrOverload(error)) return true
  const code = String(error.code || '').toUpperCase()
  if (['ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'ECONNABORTED'].includes(code)) return true
  return /fetch failed|network|socket hang up|terminated/i.test(messageOf(error))
}

/** 按 index 聚合 text-delta；reasoning-delta 不进正文（避免把思考过程当译文）。 */
async function collectStream(llm, options) {
  const signal = options && options.signal
  throwIfAborted(signal)
  const parts = []
  let finish = null
  let usage = null
  const stream = llm.stream(options)
  const iterator = stream[Symbol.asyncIterator]()
  let onAbort = null
  const abortPromise = signal
    ? new Promise((_, reject) => {
        if (signal.aborted) {
          reject(abortError())
          return
        }
        onAbort = () => reject(abortError())
        signal.addEventListener('abort', onAbort, { once: true })
      })
    : null
  if (abortPromise) abortPromise.catch(() => {})
  try {
    for (;;) {
      throwIfAborted(signal)
      const nextPromise = iterator.next()
      nextPromise.catch(() => {})
      const step = abortPromise ? await Promise.race([nextPromise, abortPromise]) : await nextPromise
      if (step.done) break
      const chunk = step.value
      if (!chunk) continue
      if (chunk.type === 'text-delta') {
        const index = Number.isInteger(chunk.index) ? chunk.index : 0
        parts[index] = (parts[index] || '') + String(chunk.text || '')
      } else if (chunk.type === 'usage') {
        usage = chunk.usage || usage
      } else if (chunk.type === 'finish') {
        finish = chunk.reason || null
      }
    }
  } catch (error) {
    if (typeof iterator.return === 'function') {
      try {
        const closing = iterator.return()
        if (closing && typeof closing.catch === 'function') closing.catch(() => {})
      } catch {
        /* 忽略清理阶段异常 */
      }
    }
    throw error
  } finally {
    if (signal && onAbort && typeof signal.removeEventListener === 'function') {
      signal.removeEventListener('abort', onAbort)
    }
  }
  const text = parts.map((part) => part || '').join('')
  return { text, finish, usage }
}

/**
 * 将并发度约束在 1..MAX_TRANSLATE_CONCURRENCY（1..100）之间；
 * 未传或非数值时采用 fallback（任务/配置默认 10，底层单次调用可传 1）。
 */
export function clampConcurrency(value, fallback = DEFAULT_TRANSLATE_CONCURRENCY) {
  const fbRaw = Math.floor(Number(fallback))
  const safeFallback =
    Number.isFinite(fbRaw) && fbRaw >= 1
      ? Math.min(MAX_TRANSLATE_CONCURRENCY, fbRaw)
      : DEFAULT_TRANSLATE_CONCURRENCY
  if (value === undefined || value === null || value === '') return safeFallback
  const num = Number(value)
  if (!Number.isFinite(num)) return safeFallback
  const n = Math.floor(num)
  if (n < 1) return 1
  return Math.min(MAX_TRANSLATE_CONCURRENCY, n)
}

/** 轻量异步 push/pull 队列：并发 worker 边产出边流式吐给调用方，不阻塞其它在途批次。 */
function createEventQueue() {
  const items = []
  const waiters = []
  let closed = false

  function push(event) {
    if (closed) return
    if (waiters.length > 0) {
      const resolve = waiters.shift()
      resolve({ value: event, done: false })
    } else {
      items.push(event)
    }
  }

  function close() {
    if (closed) return
    closed = true
    while (waiters.length > 0) {
      const resolve = waiters.shift()
      resolve({ value: undefined, done: true })
    }
  }

  async function next() {
    if (items.length > 0) return { value: items.shift(), done: false }
    if (closed) return { value: undefined, done: true }
    return new Promise((resolve) => {
      waiters.push(resolve)
    })
  }

  return { push, close, next }
}

function defaultSleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal && signal.aborted) {
      reject(abortError())
      return
    }
    const onAbort = () => {
      clearTimeout(timer)
      reject(abortError())
    }
    const timer = setTimeout(() => {
      if (signal && typeof signal.removeEventListener === 'function') signal.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    if (signal && typeof signal.addEventListener === 'function') signal.addEventListener('abort', onAbort, { once: true })
  })
}

/**
 * 一次模型调用 + 429/502/503/504/过载/瞬时网络错误指数退避重试（2000ms -> 4000ms -> 8000ms，可注入 sleepImpl 方便测试）。
 * finish.reason.kind==='max-tokens' 不在这里重试：那要由调用方加倍 maxTokens 重发。
 */
async function streamWithRetry(llm, options, { signal, sleep, onRateLimit } = {}) {
  let attempt = 0
  for (;;) {
    throwIfAborted(signal)
    let result
    try {
      result = await collectStream(llm, { ...options, signal })
    } catch (error) {
      if (isAbort(error) || (signal && signal.aborted)) throw abortError()
      if (attempt < RETRY_DELAYS_MS.length && isRetryable(error)) {
        const waitMs = RETRY_DELAYS_MS[attempt]
        attempt += 1
        if (onRateLimit && isRateLimitOrOverload(error)) onRateLimit(error, attempt, waitMs)
        await sleep(waitMs, signal)
        continue
      }
      throw error
    }
    if (result.finish && result.finish.kind === 'aborted') throw abortError()
    if (result.finish && result.finish.kind === 'error') {
      const error = finishError(result.finish)
      if (attempt < RETRY_DELAYS_MS.length && isRetryable(error)) {
        const waitMs = RETRY_DELAYS_MS[attempt]
        attempt += 1
        if (onRateLimit && isRateLimitOrOverload(error)) onRateLimit(error, attempt, waitMs)
        await sleep(waitMs, signal)
        continue
      }
      throw error
    }
    const truncated = Boolean(result.finish && result.finish.kind === 'max-tokens')
    return { ...result, truncated }
  }
}

function extractUsageDelta(usage, durationMs, { kind, model } = {}) {
  const u = usage && typeof usage === 'object' ? usage : {}
  const toNonNeg = (v) => {
    const n = Number(v)
    return Number.isFinite(n) && n > 0 ? Math.round(n) : 0
  }
  const inputTokens = toNonNeg(u.inputTokens ?? u.promptTokens ?? u.input_tokens ?? u.prompt_tokens)
  const outputTokens = toNonNeg(u.outputTokens ?? u.completionTokens ?? u.output_tokens ?? u.completion_tokens)
  const rawTotal = toNonNeg(u.totalTokens ?? u.total_tokens)
  const totalTokens = rawTotal || inputTokens + outputTokens
  const ms = toNonNeg(durationMs)
  return {
    inputTokens,
    outputTokens,
    totalTokens,
    durationMs: ms,
    calls: 1,
    ...(kind ? { kind } : {}),
    ...(model ? { model } : {}),
  }
}

function recordUsageSafe(store, paperId, delta) {
  if (!store || typeof store.recordUsageStats !== 'function') return
  if (!delta) return
  try {
    const res = store.recordUsageStats(paperId || '', delta)
    if (res && typeof res.catch === 'function') res.catch(() => {})
  } catch {
    /* 统计落盘失败绝不阻断翻译或对话主流程 */
  }
}

// ---------------------------------------------------------------- 工厂

/**
 * 创建 AI 引擎。runtime 由 lead 注入：
 *   { store, getServices: () => ({ llm, agentDefaultModel }), sleepImpl? }
 * store 用 lib/store.js；getServices 在宿主里返回 ctx.llm / ctx.agentDefaultModel，测试里给假实现。
 */
export function createAi({ store, getServices, sleepImpl } = {}) {
  if (!store) throw new Error('createAi 缺少 store：无法读写论文数据')
  const defaultSleepImpl = typeof sleepImpl === 'function' ? sleepImpl : defaultSleep

  async function readFullConfig() {
    try {
      const config = await store.getConfig()
      return {
        ai: (config && config.ai) || {},
        prompts: (config && config.prompts) || null,
      }
    } catch {
      return { ai: {}, prompts: null }
    }
  }

  async function aiConfig() {
    const { ai } = await readFullConfig()
    return ai
  }

  /** 模型清单：提供方 / 每个提供方的模型 / DSH 当前模型，以及能不能用（ready + 下一步提示）。 */
  async function models() {
    const warnings = []
    const ai = await aiConfig()
    const services = readServices(getServices)
    const llm = services.llm || null
    const follow = followSelection(services.agentDefaultModel)
    let providers = []
    if (llm && typeof llm.listProviders === 'function') {
      try {
        const raw = llm.listProviders()
        providers = (Array.isArray(raw) ? raw : [])
          .map((item) => ({
            id: String((item && item.id) || ''),
            name: String((item && (item.name || item.id)) || ''),
          }))
          .filter((item) => item.id)
      } catch (error) {
        warnings.push('读取模型提供方失败：' + messageOf(error))
      }
    }
    const list = []
    if (llm && providers.length) {
      if (typeof llm.listModels !== 'function') {
        // 老版本宿主没有 listModels：给一条「手填模型名」占位，设置面板仍能用
        for (const provider of providers) list.push({ provider: provider.id, id: '', name: '手填模型名' })
      } else {
        await Promise.all(
          providers.map(async (provider) => {
            try {
              const rows = await llm.listModels(provider.id)
              const modelsOfProvider = Array.isArray(rows) ? rows : []
              for (const row of modelsOfProvider) {
                const id = String((row && row.id) || '')
                if (!id) continue
                list.push({
                  provider: String((row && row.provider) || provider.id),
                  id,
                  name: String((row && row.name) || id),
                })
              }
              if (!modelsOfProvider.length) warnings.push('提供方「' + (provider.name || provider.id) + '」没有可用模型')
            } catch (error) {
              // 单个提供方失败不拖垮整个清单（例如某个适配器暂时没启动）
              warnings.push('读取模型列表失败（' + provider.id + '）：' + messageOf(error))
            }
          }),
        )
      }
    }
    const translateModel = resolveModel(ai, follow, 'translate')
    const chatModel = resolveModel(ai, follow, 'chat')
    const ready = Boolean(llm && providers.length && list.length && (translateModel || chatModel))
    let reason = ''
    if (!ready) {
      if (!llm) reason = '当前 DSH 没有提供 llm 服务，无法调用模型；请确认 DSH 版本后重启。'
      else if (!providers.length) reason = '没有可用的模型提供方：请先在 DSH 设置里配置模型适配器。'
      else if (!list.length) reason = '没有可用的模型：请先在 DSH 设置里配置模型适配器。'
      else reason = '还没有选中模型：请在 DSH 设置里选一个当前模型，或在工作台设置里指定翻译/对话模型。'
    }
    return {
      providers,
      models: list,
      follow,
      translateModel,
      chatModel,
      ready,
      warnings,
      ...(reason ? { reason } : {}),
    }
  }

  /**
   * 逐段翻译（AsyncIterable<{event,data}>）。
   *
   * 请求顺序：缓存的段落直接 done(cached:true) → 待翻译段落按节/长度分批 → 批失败或
   * 解析不出来时整批退化为逐段（每段只兜底一次）。写盘在「换节」或「距上次 ≥1s」时发生，
   * 中断时也会 flush，所以用户中途关页面不会白翻。
   * concurrency > 1（1..100）时启用严格 FIFO 并发池 + AIMD 限流退避保护 + 串行写盘互斥锁。
   */
  async function* translate(body = {}, options = {}) {
    const opts =
      options && typeof AbortSignal !== 'undefined' && options instanceof AbortSignal
        ? { signal: options }
        : options || {}
    const signal = opts.signal
    const sleep = typeof opts.sleepImpl === 'function' ? opts.sleepImpl : defaultSleepImpl
    const id = body && body.id
    const { ai, prompts: storedPrompts } = await readFullConfig()
    const promptsConfig = body && body.prompts !== undefined ? body.prompts : storedPrompts
    const services = readServices(getServices)
    const llm = services.llm
    const model = normalizeModel(body.model) || resolveModel(ai, followSelection(services.agentDefaultModel), 'translate')
    if (!model || !llm || typeof llm.stream !== 'function') throw new Error(EMPTY_MODEL_MESSAGE)

    const target = normalizeTargetLanguage(body.target || ai.target || 'zh')
    const batchMode = (body.batchMode || ai.batchMode) === 'fast' ? 'fast' : 'standard'
    const batchSizing = resolveBatchSizing(batchMode)
    const temperature = Number.isFinite(Number(ai.temperature)) ? Number(ai.temperature) : 0.2
    const modelLabel = labelOf(model)
    const explicitConcurrency =
      body.concurrency !== undefined && body.concurrency !== null
        ? body.concurrency
        : opts.concurrency !== undefined && opts.concurrency !== null
          ? opts.concurrency
          : null
    const concurrency = explicitConcurrency !== null ? clampConcurrency(explicitConcurrency, 1) : 1
    const emitProgress = concurrency > 1 || opts.emitProgress === true
    const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null
    const onRateLimitHook = typeof opts.onRateLimit === 'function' ? opts.onRateLimit : null

    // 划词翻译是一个独立的翻译小工具：不读 trans.json、不写盘、不进对话历史，
    // 每次调用都是一次全新的模型请求（可选附带所在段落只读消歧上下文）。
    const adhocText = typeof body.text === 'string' ? body.text.trim() : ''
    if (adhocText) {
      const rawContextText =
        typeof body.contextText === 'string'
          ? body.contextText
          : body.context && typeof body.context === 'object' && typeof body.context.text === 'string'
            ? body.context.text
            : typeof body.context === 'string'
              ? body.context
              : ''
      let adhocTitle = typeof body.paperTitle === 'string' ? body.paperTitle.trim() : ''
      if (!adhocTitle && rawContextText.trim() && id) {
        const adhocMeta = await store.getMeta(id).catch(() => null)
        if (adhocMeta && adhocMeta.title) adhocTitle = String(adhocMeta.title).trim()
      }
      yield* translateAdhoc(adhocText, { contextText: rawContextText, paperTitle: adhocTitle })
      return
    }

    if (!id) throw new Error('缺少论文 id：无法确定要翻译哪篇论文')
    const doc = await store.readDoc(id)
    if (!doc) throw new Error(NO_DOC_MESSAGE)
    const retranslate = body.retranslate === true
    // Only the persistent manager supplies write-ahead results, never public RPC bodies.
    const reusable = (key, hit) => hit && hit.zh && (!retranslate || opts.retranslatedEntries?.get(key) === hit.zh)
    const modelPayload = { provider: model.provider, model: model.model }
    const meta = await store.getMeta(id).catch(() => null)
    const paperTitle = (meta && meta.title) || doc.title || ''

    const trans = await store.readTrans(id)
    const entries = { ...(trans.entries || {}) }
    let paperGlossary = body.glossary || buildPaperGlossary({ doc, meta, trans: { entries } })
    let dirtyEntries = {}
    let dirty = false
    let lastFlush = Date.now()
    let flushChain = Promise.resolve()
    const state = { done: 0, failed: 0, skipped: 0 }

    async function flush(force = false) {
      // 并发 worker 完成时机不可预测，通过异步互斥链串行化 flush，防止脏快照竞争覆盖
      const run = flushChain.then(async () => {
        if (!dirty) return
        if (!force && Date.now() - lastFlush < FLUSH_INTERVAL_MS) return
        const pendingPatch = dirtyEntries
        dirtyEntries = {}
        dirty = false
        try {
          if (typeof opts.beforePersist === 'function') await opts.beforePersist(pendingPatch)
          await store.mergeTrans(id, { target, model: modelPayload, entries: pendingPatch })
          lastFlush = Date.now()
        } catch (error) {
          dirtyEntries = { ...pendingPatch, ...dirtyEntries }
          dirty = Object.keys(dirtyEntries).length > 0
          throw error
        }
      })
      flushChain = run.then(
        () => undefined,
        () => undefined,
      )
      return run
    }

    async function safeFlush() {
      try {
        await flush(true)
      } catch (error) {
        console.error('[paper-workbench] 保存译文失败：' + messageOf(error))
      }
    }

    function storeEntry(key, zh) {
      if (!key || !zh) return false
      const old = entries[key]
      // 除非用户明确要求重译，否则绝不覆盖已有译文（模型偶发抽风不能毁掉旧结果）
      if (old && old.zh && !retranslate) return false
      const record = { zh, at: new Date().toISOString(), model: modelLabel }
      entries[key] = record
      dirtyEntries[key] = record
      dirty = true
      return true
    }

    const paragraphs = Array.isArray(doc.paragraphs) ? doc.paragraphs : []
    const sections = Array.isArray(doc.sections) ? doc.sections : []
    const titlesWanted =
      body.titles === true || (Array.isArray(body.sectionIds) && body.sectionIds.includes('*titles'))
    const sectionIds = Array.isArray(body.sectionIds)
      ? body.sectionIds.map(String).filter((sectionId) => sectionId !== '*titles')
      : null
    const keyList = Array.isArray(body.keys) ? body.keys.map((key) => String(key).toLowerCase()) : null

    let pool
    let selectionTruncated = false
    if (keyList) {
      // keys 优先：前端重试单段时只传这一段的 hash
      const byHash = new Map()
      for (const paragraph of paragraphs) {
        if (paragraph && paragraph.hash) byHash.set(paragraphKey(paragraph), paragraph)
      }
      pool = keyList.map((key) => byHash.get(key)).filter(Boolean)
    } else if (sectionIds) {
      const wanted = new Set(sectionIds)
      pool = paragraphs.filter((paragraph) => paragraph && wanted.has(String(paragraph.section || '')))
      if (pool.length > MAX_SELECTION_PARAGRAPHS) {
        pool = pool.slice(0, MAX_SELECTION_PARAGRAPHS)
        selectionTruncated = true
      }
    } else {
      // 只翻目录标题时（titles:true）不该顺手把整篇段落也翻一遍
      pool = titlesWanted ? [] : paragraphs.slice()
    }
    // 图表/公式不翻译：图块只有占位文字，表格正文是行数据，翻出来没人看还费 token
    // 作者/机构行与纯编号/标点/符号块也不翻：模型通常原样返回，翻译面板会出现重复或浪费 token
    pool = pool.filter((paragraph) => paragraph && paragraph.hash &&
      !SKIP_TRANSLATE_KINDS.has(paragraph.kind || 'body') &&
      !looksLikeByline(paragraph.text) &&
      !isTrivialUntranslatable(paragraph.text))

    const sectionOf = (paragraph) =>
      sections.find((section) => section && String(section.id) === String(paragraph.section)) || {
        id: paragraph.section,
        title: '',
      }

    async function requestOnce(prompt, maxTokens, activeSignal = signal, onRateLimit = null, usageKind = 'translate') {
      const startedAt = performance.now()
      const result = await streamWithRetry(
        llm,
        {
          provider: model.provider,
          model: model.model,
          ...(model.reasoningEffort ? { reasoningEffort: model.reasoningEffort } : {}),
          system: prompt.system,
          temperature,
          maxTokens,
          messages: [{ role: 'user', content: [{ type: 'text', text: prompt.user }] }],
        },
        { signal: activeSignal, sleep, onRateLimit },
      )
      const durationMs = Math.max(0, Math.round(performance.now() - startedAt))
      recordUsageSafe(store, id, extractUsageDelta(result.usage, durationMs, { kind: usageKind, model: modelLabel }))
      return { ...result, durationMs }
    }

    /**
     * 划词翻译：一次请求只翻这一小段，流式回传；不读缓存、不写 trans.json、不进 chat.json。
     * key 固定为 'selection'，前端按它把译文贴到选区所在段落下面。
     */
    async function* translateAdhoc(text, adhocContext = {}) {
      const key = 'selection'
      yield { event: 'start', data: { key, kind: 'selection', cached: false, model: modelLabel } }
      let full = ''
      let adhocUsage = null
      const startedAt = performance.now()
      try {
        throwIfAborted(signal)
        const adhocPrompt = buildAdhocTranslatePrompt({
          text,
          contextText: adhocContext.contextText,
          paperTitle: adhocContext.paperTitle,
          target,
          prompts: promptsConfig,
        })
        const stream = llm.stream({
          provider: model.provider,
          model: model.model,
          ...(model.reasoningEffort ? { reasoningEffort: model.reasoningEffort } : {}),
          system: adhocPrompt.system,
          temperature,
          maxTokens: clampMaxTokens(text.length, { min: 512 }),
          messages: [{ role: 'user', content: [{ type: 'text', text: adhocPrompt.user }] }],
          signal,
        })
        for await (const chunk of stream) {
          if (!chunk) continue
          if (chunk.type === 'text-delta') {
            const piece = String(chunk.text || '')
            if (!piece) continue
            full += piece
            yield { event: 'delta', data: { key, text: piece } }
          } else if (chunk.type === 'usage') {
            adhocUsage = chunk.usage || adhocUsage
          } else if (chunk.type === 'finish') {
            const kind = chunk.reason && chunk.reason.kind
            if (kind === 'error') throw finishError(chunk.reason)
            if (kind === 'aborted') throw abortError()
          }
        }
        const durationMs = Math.max(0, Math.round(performance.now() - startedAt))
        recordUsageSafe(store, id, extractUsageDelta(adhocUsage, durationMs, { kind: 'adhoc', model: modelLabel }))
        const stripped = full.replace(/^\s*【待译片段(?:译文)?】\s*[：:]?\s*/, '')
        const zh = tidyMath(stripped)
        if (zh.trim() === '') throw new Error('模型没有返回内容（空回复）')
        yield { event: 'done', data: { key, text: zh, model: modelLabel, cached: false } }
        yield { event: 'end', data: { ok: true, done: 1, failed: 0, model: modelLabel } }
      } catch (error) {
        if (isAbort(error) || (signal && signal.aborted)) {
          yield { event: 'end', data: { ok: false, aborted: true, done: 0, failed: 0, model: modelLabel } }
          return
        }
        yield { event: 'error', data: { key, message: messageOf(error) } }
        yield { event: 'end', data: { ok: false, done: 0, failed: 1, model: modelLabel } }
      }
    }

    /** 一批请求：遇到 max-tokens 截断就把预算翻倍重发一次（上限 16384）。 */
    async function translateBatch(items, section, maxTokens, activeSignal = signal, onRateLimit = null) {
      const prompt = buildTranslatePrompt({
        paper: { title: paperTitle, id },
        section,
        items,
        glossary: paperGlossary,
        target,
        prompts: promptsConfig,
      })
      let result = await requestOnce(prompt, maxTokens, activeSignal, onRateLimit, 'translate')
      if (result.truncated) {
        const bigger = Math.min(MAX_TOKENS_CAP, maxTokens * 2)
        if (bigger > maxTokens) result = await requestOnce(prompt, bigger, activeSignal, onRateLimit, 'translate')
      }
      return result
    }

    /** 批请求失败 / JSON 不可用时的兜底：每段单独请求一次，仍失败才 emit error。 */
    async function* fallback(items, section, activeSignal = signal, onRateLimit = null) {
      for (const paragraph of items) {
        throwIfAborted(activeSignal)
        const key = paragraphKey(paragraph)
        try {
          const maxTokens = clampMaxTokens(String(paragraph.text || '').length)
          const result = await translateBatch([paragraph], section, maxTokens, activeSignal, onRateLimit)
          const parsed = result.truncated ? null : parseTranslateReply(result.text, [String(paragraph.id || '')])
          if (parsed && parsed[String(paragraph.id || '')]) {
            const zh = parsed[String(paragraph.id || '')]
            if (sameText(zh, paragraph.text)) {
              state.skipped += 1
              yield { event: 'skipped', data: { key, reason: '译文和原文一样（人名/符号），已跳过' } }
              await flush()
              continue
            }
            storeEntry(key, zh)
            yield { event: 'done', data: { key, text: zh, model: modelLabel, cached: false } }
            state.done += 1
            await flush()
            continue
          }
          state.failed += 1
          yield {
            event: 'error',
            data: { key, message: result.truncated ? '模型输出被截断（max-tokens）' : '模型返回格式不正确' },
          }
        } catch (error) {
          if (isAbort(error) || (activeSignal && activeSignal.aborted)) throw error
          state.failed += 1
          yield { event: 'error', data: { key, message: messageOf(error) } }
        }
      }
    }

    /** 串行模式的单批生成器（fast 模式遇到持久 max-tokens 截断时自动对半拆批）。 */
    async function* processChunk(chunk, activeSignal = signal, onRateLimit = null, emitStart = true) {
      const first = chunk[0]
      const section = sectionOf(first)
      if (emitStart) {
        for (const paragraph of chunk) {
          yield { event: 'start', data: { key: paragraphKey(paragraph), kind: paragraph.kind || 'body', cached: false } }
        }
      }
      const chars = chunk.reduce((sum, paragraph) => sum + String(paragraph.text || '').length, 0)
      const baseTokens = clampMaxTokens(chars)
      let result = null
      try {
        result = await translateBatch(chunk, section, baseTokens, activeSignal, onRateLimit)
      } catch (error) {
        if (isAbort(error) || (activeSignal && activeSignal.aborted)) throw error
        yield* fallback(chunk, section, activeSignal, onRateLimit)
        return
      }
      if (result.truncated) {
        if (batchMode === 'fast' && chunk.length > 1) {
          const mid = Math.ceil(chunk.length / 2)
          yield* processChunk(chunk.slice(0, mid), activeSignal, onRateLimit, false)
          yield* processChunk(chunk.slice(mid), activeSignal, onRateLimit, false)
          return
        }
        for (const paragraph of chunk) {
          state.failed += 1
          yield {
            event: 'error',
            data: { key: paragraphKey(paragraph), message: '模型输出被截断（max-tokens），这一段没翻完' },
          }
        }
        return
      }
      const expected = chunk.map((paragraph) => String(paragraph.id || ''))
      const parsed = parseTranslateReply(result.text, expected)
      if (!parsed) {
        yield* fallback(chunk, section, activeSignal, onRateLimit)
        return
      }
      for (const paragraph of chunk) {
        const key = paragraphKey(paragraph)
        const zh = parsed[String(paragraph.id || '')]
        if (sameText(zh, paragraph.text)) {
          state.skipped += 1
          yield { event: 'skipped', data: { key, reason: '译文和原文一样（人名/符号），已跳过' } }
          continue
        }
        if (!storeEntry(key, zh)) continue
        yield { event: 'done', data: { key, text: zh, model: modelLabel, cached: false } }
        state.done += 1
      }
      await flush()
    }

    /**
     * 并发池专用的单批执行器：用同步 emit 替代在 llm.stream 前多次 yield 微任务，
     * 保证即使相邻批次段落数不同（如节尾 2 段 vs 常规 6 段），请求发起顺序也 100% 严格 FIFO。
     */
    async function runChunkConcurrent(chunk, activeSignal, emit, onRateLimit, emitStart = true) {
      const first = chunk[0]
      const section = sectionOf(first)
      if (emitStart) {
        for (const paragraph of chunk) {
          emit({ event: 'start', data: { key: paragraphKey(paragraph), kind: paragraph.kind || 'body', cached: false } })
        }
      }
      const chars = chunk.reduce((sum, paragraph) => sum + String(paragraph.text || '').length, 0)
      const baseTokens = clampMaxTokens(chars)
      let result = null
      try {
        result = await translateBatch(chunk, section, baseTokens, activeSignal, onRateLimit)
      } catch (error) {
        if (isAbort(error) || (activeSignal && activeSignal.aborted)) throw error
        for await (const ev of fallback(chunk, section, activeSignal, onRateLimit)) {
          emit(ev)
        }
        return
      }
      if (result.truncated) {
        if (batchMode === 'fast' && chunk.length > 1) {
          const mid = Math.ceil(chunk.length / 2)
          await runChunkConcurrent(chunk.slice(0, mid), activeSignal, emit, onRateLimit, false)
          await runChunkConcurrent(chunk.slice(mid), activeSignal, emit, onRateLimit, false)
          return
        }
        for (const paragraph of chunk) {
          state.failed += 1
          emit({
            event: 'error',
            data: { key: paragraphKey(paragraph), message: '模型输出被截断（max-tokens），这一段没翻完' },
          })
        }
        return
      }
      const expected = chunk.map((paragraph) => String(paragraph.id || ''))
      const parsed = parseTranslateReply(result.text, expected)
      if (!parsed) {
        for await (const ev of fallback(chunk, section, activeSignal, onRateLimit)) {
          emit(ev)
        }
        return
      }
      for (const paragraph of chunk) {
        const key = paragraphKey(paragraph)
        const zh = parsed[String(paragraph.id || '')]
        if (sameText(zh, paragraph.text)) {
          state.skipped += 1
          emit({ event: 'skipped', data: { key, reason: '译文和原文一样（人名/符号），已跳过' } })
          continue
        }
        if (!storeEntry(key, zh)) continue
        emit({ event: 'done', data: { key, text: zh, model: modelLabel, cached: false } })
        state.done += 1
      }
      await flush()
    }

    const cachedParagraphs = []
    const pending = []
    for (const paragraph of pool) {
      const key = paragraphKey(paragraph)
      const hit = entries[key]
      if (reusable(key, hit)) {
        cachedParagraphs.push({
          key,
          kind: paragraph.kind || 'body',
          zh: hit.zh,
          model: hit.model || '',
        })
        continue
      }
      pending.push(paragraph)
    }

    // keys 里带 t:<hash> 的是「重试某一个标题」：只翻这些，别把整本目录重翻一遍。
    // 注意：keys 是空数组（目录翻译按钮就是这么发的）或全是段落 hash 时，必须当「没指定」，
    // 否则 filter 出来是 []、titles 全被排除 —— 任务立刻「完成」但一条标题都没翻。
    const hasTitleKeys = keyList !== null && keyList.some((key) => key.startsWith('t:'))
    const titleKeys = hasTitleKeys ? keyList.filter((key) => key.startsWith('t:')) : null
    const titleSections = titlesWanted
      ? sections.filter(
          (section) =>
            section &&
            section.hash &&
            section.title &&
            (sectionIds === null || sectionIds.includes(String(section.id))) &&
            (titleKeys === null || titleKeys.includes(String(titleKey(section)))),
        )
      : []

    const cachedTitles = []
    const pendingTitles = []
    for (const section of titleSections) {
      const key = titleKey(section)
      if (!key) continue
      const hit = entries[key]
      if (reusable(key, hit)) cachedTitles.push({ key, zh: hit.zh, model: hit.model || '' })
      else pendingTitles.push({ key, section })
    }

    const chunks = chunkItems(pending, { maxChars: batchSizing.maxChars, maxItems: batchSizing.maxItems })
    const already = cachedParagraphs.length + cachedTitles.length
    const pendingCount = pending.length + pendingTitles.length
    const total = already + pendingCount
    const totalChunks = chunks.length + (pendingTitles.length > 0 ? 1 : 0)
    let completedChunks = 0

    function buildProgressData(section, extra = null) {
      return {
        kind: 'progress',
        concurrency,
        completedChunks,
        totalChunks,
        completed: state.done,
        done: state.done,
        failed: state.failed,
        skipped: state.skipped,
        total,
        already,
        pending: pendingCount,
        sectionId: section && section.id ? String(section.id) : '',
        sectionTitle: section && section.title ? String(section.title) : '',
        ...(extra || {}),
      }
    }

    async function* translateChunksSerial(chunkList) {
      let lastSectionId = null
      for (const chunk of chunkList) {
        throwIfAborted(signal)
        const first = chunk[0]
        const section = sectionOf(first)
        const sectionId = String(first.section || '')
        if (lastSectionId !== null && sectionId !== lastSectionId) await flush(true)
        lastSectionId = sectionId
        yield* processChunk(chunk, signal, onRateLimitHook
          ? (err, attempt, waitMs) => onRateLimitHook({ activeLimit: 1, concurrency: 1, attempt, waitMs, message: messageOf(err) })
          : null)
        completedChunks += 1
        const progressData = buildProgressData(section)
        if (onProgress) onProgress(progressData)
        if (emitProgress) yield { event: 'progress', data: progressData }
      }
    }

    async function* translateChunksConcurrent(chunkList) {
      if (!chunkList.length) return
      const queue = createEventQueue()
      const workerController = new AbortController()
      const workerSignal = workerController.signal

      let nextIndex = 0
      let inFlight = 0
      let activeLimit = concurrency
      let cleanStreak = 0
      let rateLimitedWorkers = 0
      let abortedError = null
      let unexpectedError = null
      let settled = false
      const slotWaiters = []
      const workerCount = Math.min(concurrency, chunkList.length)

      const wakeWaiters = () => {
        while (slotWaiters.length > 0) {
          if (workerSignal.aborted || abortedError || unexpectedError || nextIndex >= chunkList.length) {
            slotWaiters.shift()()
            continue
          }
          if (inFlight < activeLimit) {
            slotWaiters.shift()()
          } else {
            break
          }
        }
      }

      const onParentAbort = () => {
        if (!workerController.signal.aborted) workerController.abort()
        wakeWaiters()
      }
      if (signal) {
        if (signal.aborted) workerController.abort()
        else if (typeof signal.addEventListener === 'function') {
          signal.addEventListener('abort', onParentAbort, { once: true })
        }
      }

      const acquireSlot = async () => {
        while (!workerSignal.aborted && !abortedError && !unexpectedError) {
          if (nextIndex >= chunkList.length) return -1
          if (inFlight < activeLimit) {
            // 在确认槽位空闲的同一同步帧内原子递增 nextIndex 与 inFlight，严格保证 FIFO 0,1,2...
            const index = nextIndex
            nextIndex += 1
            inFlight += 1
            return index
          }
          await new Promise((resolve) => {
            slotWaiters.push(resolve)
          })
        }
        return -1
      }

      const runWorker = async () => {
        for (;;) {
          const index = await acquireSlot()
          if (index < 0) return
          const chunk = chunkList[index]
          const section = sectionOf(chunk[0])
          let hitRateLimit = false
          const handleChunkRateLimit = (err, attempt, waitMs) => {
            if (!hitRateLimit) {
              hitRateLimit = true
              rateLimitedWorkers += 1
            }
            cleanStreak = 0
            activeLimit = Math.max(1, Math.floor(activeLimit / 2))
            if (onRateLimitHook) {
              onRateLimitHook({
                activeLimit,
                concurrency,
                attempt,
                waitMs,
                chunkIndex: index,
                message: messageOf(err),
              })
            }
          }
          try {
            await runChunkConcurrent(chunk, workerSignal, (event) => queue.push(event), handleChunkRateLimit)
            if (!hitRateLimit && rateLimitedWorkers === 0) {
              cleanStreak += 1
              if (cleanStreak >= activeLimit) {
                cleanStreak = 0
                if (activeLimit < concurrency) {
                  activeLimit = Math.min(concurrency, activeLimit + 1)
                }
              }
            }
            completedChunks += 1
            const progressData = buildProgressData(section, { activeConcurrency: activeLimit })
            if (onProgress) onProgress(progressData)
            if (emitProgress) queue.push({ event: 'progress', data: progressData })
          } catch (error) {
            if (isAbort(error) || (signal && signal.aborted)) {
              if (!abortedError) abortedError = abortError()
              if (!workerController.signal.aborted) workerController.abort()
              return
            }
            if (!unexpectedError) unexpectedError = error
            if (!workerController.signal.aborted) workerController.abort()
            return
          } finally {
            if (hitRateLimit) rateLimitedWorkers = Math.max(0, rateLimitedWorkers - 1)
            inFlight -= 1
            wakeWaiters()
          }
        }
      }

      const workersPromise = Promise.all(
        Array.from({ length: workerCount }, () => runWorker()),
      ).finally(() => {
        settled = true
        wakeWaiters()
        queue.close()
      })

      try {
        for (;;) {
          const step = await queue.next()
          if (step.done) break
          yield step.value
        }
        await workersPromise
        // A sibling's internal abort must not replace the write error that stopped the pool.
        if (unexpectedError) throw unexpectedError
        if (abortedError || (signal && signal.aborted)) throw abortedError || abortError()
      } finally {
        if (signal && typeof signal.removeEventListener === 'function') {
          signal.removeEventListener('abort', onParentAbort)
        }
        if (!settled && !workerController.signal.aborted) {
          workerController.abort()
          wakeWaiters()
        }
      }
    }

    async function* translateTitles() {
      for (const row of cachedTitles) {
        yield { event: 'start', data: { key: row.key, kind: 'title', cached: true } }
        yield { event: 'done', data: { key: row.key, text: row.zh, model: row.model, cached: true } }
        state.done += 1
      }
      if (!pendingTitles.length) return
      throwIfAborted(signal)
      for (const row of pendingTitles) {
        yield { event: 'start', data: { key: row.key, kind: 'title', cached: false } }
      }
      // 契约要求标题「合成一次请求」：标题很短，全部节标题放进一个 JSON 对象一次翻完；
      // 失败时整批报错，不拆成多次请求（标题量小，拆开只会更慢）。
      const group = pendingTitles
      const titles = group.map((row) => String(row.section.title || ''))
      const prompt = buildTitlePrompt({
        doc,
        sections: group.map((row) => row.section),
        target,
        prompts: promptsConfig,
      })
      try {
        const chars = titles.reduce((sum, title) => sum + title.length, 0)
        const result = await requestOnce(prompt, clampMaxTokens(chars, { min: 256 }), signal, null, 'title')
        const parsed = result.truncated ? null : parseTitleReply(result.text, titles)
        if (!parsed) throw new Error('模型返回格式不正确或输出被截断')
        for (const row of group) {
          const zh = parsed[String(row.section.title || '')]
          if (!storeEntry(row.key, zh)) continue
          yield { event: 'done', data: { key: row.key, text: zh, model: modelLabel, cached: false } }
          state.done += 1
        }
        await flush()
        completedChunks += 1
        const progressData = buildProgressData(group[0] && group[0].section)
        if (onProgress) onProgress(progressData)
        if (emitProgress) yield { event: 'progress', data: progressData }
      } catch (error) {
        if (isAbort(error) || (signal && signal.aborted)) throw error
        for (const row of group) {
          state.failed += 1
          yield { event: 'error', data: { key: row.key, message: messageOf(error) } }
        }
        completedChunks += 1
        const progressData = buildProgressData(group[0] && group[0].section)
        if (onProgress) onProgress(progressData)
        if (emitProgress) yield { event: 'progress', data: progressData }
      }
    }

    const firstPendingSection = pending.length ? sectionOf(pending[0]) : null
    const startPayload = {
      kind: 'start',
      total,
      already,
      pending: pendingCount,
      concurrency,
      model: modelLabel,
      paperId: id,
      totalChunks,
      completedChunks: 0,
      sectionId: firstPendingSection && firstPendingSection.id ? String(firstPendingSection.id) : '',
      sectionTitle: firstPendingSection && firstPendingSection.title ? String(firstPendingSection.title) : '',
      ...(selectionTruncated ? { truncated: true } : {}),
    }
    if (onProgress) onProgress(startPayload)
    if (emitProgress) yield { event: 'start', data: startPayload }

    for (const cached of cachedParagraphs) {
      yield { event: 'start', data: { key: cached.key, kind: cached.kind, cached: true } }
      yield { event: 'done', data: { key: cached.key, text: cached.zh, model: cached.model, cached: true } }
      state.done += 1
    }

    try {
      if (titleSections.length) {
        yield* translateTitles()
        if (!body.glossary) {
          paperGlossary = buildPaperGlossary({ doc, meta, trans: { entries } })
        }
      }
      if (concurrency > 1) yield* translateChunksConcurrent(chunks)
      else yield* translateChunksSerial(chunks)
      try {
        await flush(true)
      } catch (error) {
        yield { event: 'error', data: { message: '译文写盘失败：' + messageOf(error) } }
        yield {
          event: 'end',
          data: {
            ok: false,
            done: state.done,
            failed: state.failed,
            skipped: state.skipped,
            concurrency,
            completedChunks,
            totalChunks,
            model: modelLabel,
          },
        }
        return
      }
      yield {
        event: 'end',
        data: {
          ok: state.failed === 0,
          done: state.done,
          failed: state.failed,
          skipped: state.skipped,
          concurrency,
          completedChunks,
          totalChunks,
          model: modelLabel,
          ...(selectionTruncated ? { truncated: true } : {}),
        },
      }
    } catch (error) {
      if (isAbort(error) || (signal && signal.aborted)) {
        await safeFlush()
        yield {
          event: 'end',
          data: {
            ok: false,
            aborted: true,
            done: state.done,
            failed: state.failed,
            skipped: state.skipped,
            concurrency,
            completedChunks,
            totalChunks,
            model: modelLabel,
          },
        }
        return
      }
      await safeFlush()
      yield { event: 'error', data: { message: messageOf(error) } }
      yield {
        event: 'end',
        data: {
          ok: false,
          done: state.done,
          failed: state.failed,
          skipped: state.skipped,
          concurrency,
          completedChunks,
          totalChunks,
          model: modelLabel,
        },
      }
    } finally {
      // 消费者提前 return()（例如浏览器断连）时也把已得部分串行落盘
      if (dirty && Object.keys(dirtyEntries).length > 0) {
        await safeFlush()
      }
    }
  }

  /**
   * 侧边对话（AsyncIterable<{event,data}>）：上下文 + 最近 12 条历史 → 流式回答。
   * 成功时把本轮 user/assistant 追加进 chat.json（store.writeChat 自动裁剪到 200 条）。
   */
  async function* chat(body = {}, options = {}) {
    const signal = options.signal
    const id = body && body.id
    if (!id) throw new Error('缺少论文 id：无法确定在哪篇论文里对话')
    const { ai, prompts: storedPrompts } = await readFullConfig()
    const promptsConfig = body && body.prompts !== undefined ? body.prompts : storedPrompts
    const target = normalizeTargetLanguage(body.target || ai.target || 'zh')
    const { system: chatSystem } = composeChatPrompt({ target, prompts: promptsConfig })
    const services = readServices(getServices)
    const llm = services.llm
    const follow = followSelection(services.agentDefaultModel)
    const model = normalizeModel(body.model) || resolveModel(ai, follow, 'chat')
    if (!model || !llm || typeof llm.stream !== 'function') throw new Error(EMPTY_MODEL_MESSAGE)

    const incoming = Array.isArray(body.messages) ? body.messages : []
    const question = String(
      (body.question !== undefined && body.question !== null ? body.question : '') ||
        (incoming.length ? incoming[incoming.length - 1].content : '') ||
        '',
    ).trim()
    if (!question) throw new Error('请输入问题')
    const replaceFromId = String((body && body.replaceFromId) || '')
    const expectedTailId = String((body && body.expectedTailId) || '')
    let history
    let branchSnapshot = null
    let historyReadError = null
    let stored
    try {
      stored = await store.readChat(id, { strict: true })
    } catch (error) {
      historyReadError = error
    }
    if (replaceFromId) {
      try {
        if (historyReadError) throw historyReadError
        const storedMessages = Array.isArray(stored.messages) ? stored.messages : []
        const targetIndex = storedMessages.findIndex((message) => message && message.id === replaceFromId && message.role === 'user')
        if (!/^m\d+$/.test(replaceFromId) || targetIndex < 0) throw new Error('重新生成目标已不在当前对话历史中，请重新打开后再试')
        if (!expectedTailId || storedMessages.at(-1)?.id !== expectedTailId) throw new Error('对话历史已变化，请重新打开后再生成')
        history = storedMessages.slice(0, targetIndex)
        branchSnapshot = { replaceFromId, expectedTailId, messages: storedMessages, branchId: stored.branchId }
      } catch (error) {
        yield { event: 'error', data: { message: messageOf(error) } }
        yield { event: 'end', data: { ok: false } }
        return
      }
    } else {
      // 模型上下文和保存期望必须来自同一次生成前读取，客户端可能仍带退役历史。
      history = Array.isArray(stored?.messages) ? stored.messages : []
      if (!historyReadError) branchSnapshot = { messages: history, branchId: stored.branchId }
    }

    const meta = await store.getMeta(id).catch(() => null)
    const doc = await store.readDoc(id).catch(() => null)
    const rawContext = body.context && typeof body.context === 'object' ? body.context : {}
    const scope = body.scope === 'paper' ? 'paper' : 'section'
    const context = buildChatContext({
      doc,
      meta,
      sectionId: rawContext.sectionId,
      page: rawContext.page,
      selection: rawContext.selection,
      scope,
    })
    const messages = buildChatMessages({ meta, context, history, question })
    const temperature = Number.isFinite(Number(ai.temperature)) ? Number(ai.temperature) : 0.2
    const modelLabel = labelOf(model)
    const modelPayload = { provider: model.provider, model: model.model }

    let text = ''
    let usage = null
    let truncated = false
    const startedAt = performance.now()
    try {
      throwIfAborted(signal)
      const stream = llm.stream({
        provider: model.provider,
        model: model.model,
        ...(model.reasoningEffort ? { reasoningEffort: model.reasoningEffort } : {}),
        system: chatSystem,
        temperature,
        messages,
        signal,
      })
      for await (const chunk of stream) {
        throwIfAborted(signal)
        if (!chunk) continue
        if (chunk.type === 'text-delta') {
          const piece = String(chunk.text || '')
          if (piece) {
            text += piece
            yield { event: 'delta', data: { text: piece } }
          }
        } else if (chunk.type === 'usage') {
          usage = chunk.usage || usage
        } else if (chunk.type === 'finish') {
          if (chunk.reason && chunk.reason.kind === 'error') throw finishError(chunk.reason)
          if (chunk.reason && chunk.reason.kind === 'aborted') throw abortError()
          if (chunk.reason && chunk.reason.kind === 'max-tokens') truncated = true
        }
      }
      const durationMs = Math.max(0, Math.round(performance.now() - startedAt))
      recordUsageSafe(store, id, extractUsageDelta(usage, durationMs, { kind: 'chat', model: modelLabel }))
      if (text.trim() === '') throw new Error('模型没有返回内容（空回复）')
      let historyStatus = {}
      try {
        if (historyReadError) throw historyReadError
        historyStatus = await appendChatRound({
          store,
          id,
          question,
          answer: text,
          model: modelPayload,
          modelLabel,
          context: rawContext,
          branchSnapshot,
        })
      } catch (error) {
        // 回答已流给用户；生成成功与保存失败分别报告。
        historyStatus = { historySaved: false }
        console.error('[paper-workbench] 保存对话失败：' + messageOf(error))
      }
      yield { event: 'done', data: { text, model: modelLabel, usage, ...historyStatus, ...(truncated ? { truncated: true } : {}) } }
      yield { event: 'end', data: { ok: true, ...historyStatus } }
    } catch (error) {
      if (isAbort(error) || (signal && signal.aborted)) {
        yield { event: 'end', data: { ok: false, aborted: true, text } }
        return
      }
      yield { event: 'error', data: { message: messageOf(error) } }
      yield { event: 'end', data: { ok: false, text } }
    }
  }

  return { models, translate, chat }
}

/** 保存一轮对话；重新生成时，以原用户消息为边界替换其后的历史。 */
async function appendChatRound({ store, id, question, answer, model, modelLabel, context, branchSnapshot }) {
  const replacing = Boolean(branchSnapshot.replaceFromId)
  const saved = await store.writeChat(id, (current) => {
    const list = Array.isArray(current.messages) ? current.messages.slice() : []
    let targetId = ''
    if (replacing) {
      const { replaceFromId, expectedTailId, messages: expectedMessages } = branchSnapshot
      if (JSON.stringify(list) !== JSON.stringify(expectedMessages)) throw new Error('对话历史在生成期间已变化，请重新打开后再生成')
      if (list.at(-1)?.id !== expectedTailId) throw new Error('对话历史已变化，请重新打开后再生成')
      const targetIndex = list.findIndex((message) => message && message.id === replaceFromId && message.role === 'user')
      if (targetIndex < 0) throw new Error('重新生成目标已不在当前对话历史中，请重新打开后再试')
      targetId = replaceFromId
      list.length = targetIndex
    }
    let seq = 0
    for (const item of list) {
      const match = /^m(\d+)$/.exec(String((item && item.id) || ''))
      if (match) seq = Math.max(seq, Number(match[1]))
    }
    if (targetId) {
      const targetSeq = /^m(\d+)$/.exec(targetId)
      if (targetSeq) seq = Math.max(seq, Number(targetSeq[1]))
    }
    const userMessageId = targetId || 'm' + (seq + 1)
    const userMessage = {
      id: userMessageId,
      role: 'user',
      content: question,
      at: new Date().toISOString(),
    }
    const contextPayload = {}
    if (context && context.sectionId) contextPayload.sectionId = context.sectionId
    if (context && context.page) contextPayload.page = context.page
    if (context && context.selection) contextPayload.selection = context.selection
    if (Object.keys(contextPayload).length) userMessage.context = contextPayload
    const assistantMessage = {
      id: 'm' + (seq + (targetId ? 1 : 2)),
      role: 'assistant',
      content: answer,
      at: new Date().toISOString(),
      model: modelLabel,
    }
    list.push(userMessage, assistantMessage)
    return { model, messages: list }
  }, {
    expectedMessages: branchSnapshot.messages,
    expectedBranchId: branchSnapshot.branchId,
    allowAppend: !replacing,
    replaceBranch: replacing,
  })
  return { userMessageId: saved.messages.at(-2).id, assistantMessageId: saved.messages.at(-1).id }
}
