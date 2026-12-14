/**
 * 本地存储：配置、文献索引、每篇论文的目录。
 *
 * 设计要点：
 *   - 元数据/文档模型/笔记落普通文件（用户能自己看、能拷走）；
 *   - 逐段译文、任务日志、自检结果落 SQLite（`lib/db.js`），量大、要按 key 查、要能增量写；
 *   - index.json 的读改写串行化，写用 tmp+rename 原子替换，并留一份 .bak；
 *   - 论文 id 只允许 [a-z0-9._-]，防止拼路径时被 ../ 逃逸；
 *   - 默认不复制 PDF（storage:'link' 只记原路径），省磁盘也省得搬运大文件。
 */
import { existsSync, promises as fsp, realpathSync } from 'node:fs'
import { createHash, randomUUID } from 'node:crypto'
import os from 'node:os'
import path from 'node:path'

import {
  MAX_ATTACHMENTS,
  makeConversation,
  mergeConversation,
  normalizeChats,
  normalizeConversation,
  normalizePaperIds,
} from './conv.js'
import { setDefaultNetworkConfigGetter } from './net.js'

export const DATA_ROOT = process.env.DSH_PAPER_WORKBENCH_DATA
  ? path.resolve(process.env.DSH_PAPER_WORKBENCH_DATA)
  : path.join(os.homedir(), '.dsh', 'paper-workbench')
export const PAPERS_DIR = path.join(DATA_ROOT, 'papers')
export const PAGES_DIR = path.join(DATA_ROOT, '.pages')
export const TRASH_DIR = path.join(DATA_ROOT, '.trash')
export const CONFIG_FILE = path.join(DATA_ROOT, 'config.json')
export const INDEX_FILE = path.join(DATA_ROOT, 'index.json')
export const CHATS_FILE = path.join(DATA_ROOT, 'chats.json')
export const CHATS_DIR = path.join(DATA_ROOT, 'chats')
export const USAGE_STATS_FILE = path.join(DATA_ROOT, 'usage-stats.json')

const ID_RE = /^[a-z0-9][a-z0-9._-]{0,79}$/
const CLIP_ID_RE = /^clip-[a-z0-9_-]{8,64}$/

const DEFAULT_CONFIG = {
  version: 1,
  // link: 库里只记原路径；copy: 把 PDF 复制进 papers/<id>/paper.pdf
  storage: 'link',
  // 留空则自动探测（Anaconda → python → py）
  python: '',
  // 留空则自动从 Obsidian 配置里找 open 的 vault 与「论文知识库」目录
  vault: '',
  kb: '',
  // 扫描件 OCR：调 PaddleOCR 云端（AISTUDIO）接口。token 只存在本机配置文件里，
  // 不写进仓库、不进日志、不回给客户端明文（settings.get 只回掩码）。
  ocr: {
    token: '',
    model: 'PaddleOCR-VL-1.6',
    // 提交任务时附带的版面选项，与官方示例一致（默认全关，避免额外耗时）
    orient: false,
    unwarp: false,
    chart: false,
  },
  // v2 内置 AI：null 表示跟随 DSH 当前模型（agentDefaultModel.currentSelection）。
  // 翻译与对话各自可选一个模型；target 留字段是为以后加别的目标语言。
  ai: {
    translateModel: null,
    chatModel: null,
    target: 'zh',
    concurrency: 10,
    temperature: 0.2,
  },
  // 面板偏好，客户端读写
  ui: { tab: 'library', zoom: 'fit-width' },
  // 原生会话的归属工作区：侧栏里所有「论文工作台」的会话都放在这个工作区下。
  // path 留空 = <数据根>/论文；标题默认「论文」。改完重开插件生效。
  workspace: { title: '论文', path: '' },
  // Obsidian 联动默认按需开启（已有 vault/kb 配置的老用户自动迁移为 true）
  obsidian: { enabled: false, syncStatus: true },
  // 网络代理：auto 自动探测配置/环境变量/系统代理；custom 手动指定 HTTP/SOCKS5；direct 直连
  network: { mode: 'auto', proxyUrl: '' },
  // 存储后端：默认内置 SQLite（Node < 22.5 自动降级 JSON），支持切换 MySQL / PostgreSQL
  database: {
    driver: 'sqlite',
    tablePrefix: 'pb_',
    host: '127.0.0.1',
    port: 3306,
    user: '',
    password: '',
    database: 'paper_workbench',
    ssl: false,
  },
  // 在线检索页关注方向与最新论文 Feed
  topics: {
    subscribed: ['llm-agents', 'multimodal-ocr', 'efficient-training'],
    custom: [],
    feedSource: 'arxiv',
  },
  // 可配置提示词、学科预设与术语表（由 lib/prompts.js 规范化）
  prompts: {},
}

/** 深合并一层：只用于 config 这种扁平对象，避免把默认值整个覆盖掉。 */
function mergeShallow(base, patch) {
  const out = { ...base }
  for (const [key, value] of Object.entries(patch || {})) {
    if (value === undefined) continue
    if (value && typeof value === 'object' && !Array.isArray(value) && base[key] && typeof base[key] === 'object') {
      out[key] = { ...base[key], ...value }
    } else {
      out[key] = value
    }
  }
  return out
}

export async function ensureDirs() {
  await fsp.mkdir(DATA_ROOT, { recursive: true })
  await fsp.mkdir(PAPERS_DIR, { recursive: true })
  await fsp.mkdir(PAGES_DIR, { recursive: true })
}

export async function readJson(file, fallback, { strict = false } = {}) {
  try {
    const text = await fsp.readFile(file, 'utf8')
    return JSON.parse(text)
  } catch (error) {
    if (error && error.code === 'ENOENT') return fallback
    if (strict) throw error
    // 坏文件不要静默吞掉：留给调用方决定，这里只在控制台提示一次
    console.error('[paper-workbench] 读取 JSON 失败 ' + file + '：' + (error && error.message))
    return fallback
  }
}

/** 原子写：同目录 tmp → rename；rename 在 Windows 上覆盖已存在文件是安全的。 */
export async function writeFileAtomic(file, data, options) {
  await fsp.mkdir(path.dirname(file), { recursive: true })
  const tmp = file + '.tmp-' + process.pid + '-' + Date.now().toString(36) +
    '-' + Math.random().toString(36).slice(2, 8)
  await fsp.writeFile(tmp, data, options)
  await fsp.rename(tmp, file)
}

export async function writeJsonAtomic(file, value, options) {
  await writeFileAtomic(file, JSON.stringify(value, null, 2) + '\n', options)
}

// ---------------------------------------------------------------- 配置

// index.js 重载插件时用 `?load=<tag>` 重新加载兄弟模块，进程里可能同时存在两份本模块；
// 配置缓存必须共用一份，否则设置页改了模型、ai.js 那份仍按旧缓存跑。
const SHARED = (globalThis.__pbStoreShared ||= {
  config: null,
  indexChain: Promise.resolve(),
  indexWriting: 0,
  indexCache: null,
  metaCache: new Map(),
  docCache: new Map(),
  chatChain: Promise.resolve(),
  paperChatChains: new Map(),
  usageChain: Promise.resolve(),
  dbBackend: null,
  dbBackendPromise: null,
})
SHARED.indexChain ||= Promise.resolve()
SHARED.indexWriting ||= 0
if (SHARED.indexCache === undefined) SHARED.indexCache = null
SHARED.metaCache ||= new Map()
SHARED.docCache ||= new Map()
SHARED.chatChain ||= Promise.resolve()
SHARED.paperChatChains ||= new Map()
SHARED.usageChain ||= Promise.resolve()
SHARED.configChain ||= Promise.resolve()
SHARED.annotationChains ||= new Map()
SHARED.translationChains ||= new Map()

const META_CACHE_MAX = 512
const DOC_CACHE_MAX = 8
const USAGE_PAPERS_MAX = 500

// 同篇标注的 DB、迁移标记和 notes 镜像必须作为一个操作完成；不同论文互不阻塞。
function withAnnotations(id, task) {
  const key = paperDir(id)
  const run = (SHARED.annotationChains.get(key) || Promise.resolve()).then(task)
  const tail = run.then(() => undefined, () => undefined)
  SHARED.annotationChains.set(key, tail)
  tail.then(() => { if (SHARED.annotationChains.get(key) === tail) SHARED.annotationChains.delete(key) })
  return run
}

/** 配置读取、合并、原子落盘和缓存提交共用同一队列，兼容模块重载。 */
function withConfig(task) {
  const run = SHARED.configChain.then(task, task)
  SHARED.configChain = run.then(() => undefined, () => undefined)
  return run
}

function migrateNetworkProxy(raw) {
  if (!raw || typeof raw !== 'object' || !Object.hasOwn(raw, 'proxy')) return raw
  const { proxy, ...network } = raw
  return { ...network, proxyUrl: network.proxyUrl || proxy || '' }
}

async function readConfig() {
  if (SHARED.config !== null) return SHARED.config
  await ensureDirs()
  const stored = await readJson(CONFIG_FILE, {})
  const merged = mergeShallow(DEFAULT_CONFIG, stored)
  merged.network = migrateNetworkProxy(merged.network)
  // 兼容升级：旧用户若显式配置过 vault 或 kb 且未设置 obsidian 开关，默认维持开启
  if (stored && typeof stored === 'object' && stored.obsidian === undefined) {
    const hasVault = Boolean((stored.vault && String(stored.vault).trim()) || (stored.kb && String(stored.kb).trim()))
    if (hasVault) merged.obsidian = { ...merged.obsidian, enabled: true }
  }
  SHARED.config = merged
  return SHARED.config
}

export function getConfig() {
  return withConfig(readConfig)
}

/** 函数 patch 在队列内根据当前配置构造；回调不应再调用 getConfig/setConfig。 */
export function setConfig(patch) {
  return withConfig(async () => {
    const current = await readConfig()
    const next = mergeShallow(current, typeof patch === 'function' ? await patch(current) : patch)
    next.network = migrateNetworkProxy(next.network)
    // 临时文件创建时即收紧权限，避免原子替换重新放宽含凭据配置。
    await writeJsonAtomic(CONFIG_FILE, next, { mode: 0o600 })
    SHARED.config = next
    return next
  })
}

setDefaultNetworkConfigGetter(async () => {
  const cfg = await getConfig().catch(() => null)
  return (cfg && cfg.network) || { mode: 'auto', proxyUrl: '' }
})

// ---------------------------------------------------------------- 索引

export function assertId(id) {
  const value = String(id || '')
  if (!ID_RE.test(value)) throw new Error('非法的论文 id：' + value)
  return value
}

/** 串行执行索引的读改写，避免两个请求同时写坏 index.json。 */
function withIndex(task) {
  SHARED.indexWriting = (SHARED.indexWriting || 0) + 1
  const run = SHARED.indexChain.then(task, task)
  SHARED.indexChain = run.then(
    () => undefined,
    () => undefined,
  )
  return run.finally(() => {
    SHARED.indexWriting = Math.max(0, (SHARED.indexWriting || 1) - 1)
  })
}

const META_UPDATE_FILE = path.join(DATA_ROOT, '.meta-update.json')
const PAPER_ADD_FILE = path.join(DATA_ROOT, '.paper-add.json')
const TRASH_RESTORE_FILE = path.join(DATA_ROOT, '.trash-restore.json')
const TRASH_PURGE_DIR = path.join(DATA_ROOT, '.trash-purge')

function cacheMetaEntry(id, file, stat, data) {
  if (!stat || !data) return
  SHARED.metaCache.delete(id)
  SHARED.metaCache.set(id, { file, mtimeMs: stat.mtimeMs, size: stat.size, data })
  while (SHARED.metaCache.size > META_CACHE_MAX) {
    const oldest = SHARED.metaCache.keys().next().value
    SHARED.metaCache.delete(oldest)
  }
}

function buildIndexEntry(papers, stat) {
  const list = Array.isArray(papers) ? papers : []
  const byId = new Map()
  for (const item of list) {
    if (item && typeof item.id === 'string') byId.set(item.id, item)
  }
  return {
    file: INDEX_FILE,
    mtimeMs: stat ? stat.mtimeMs : 0,
    size: stat ? stat.size : 0,
    data: { version: 1, papers: list },
    byId,
  }
}

async function hasMetaUpdateFile() {
  try {
    await fsp.access(META_UPDATE_FILE)
    return true
  } catch (error) {
    if (error && error.code === 'ENOENT') return false
    throw error
  }
}

// 新入库只在 index 原子替换后可见。日志先于任何新文件；冷读回滚未提交目录。
async function readPaperAdd() {
  return readJson(PAPER_ADD_FILE, null, { strict: true })
}

async function paperAddDirectoryIdentity(dir) {
  try {
    const stat = await fsp.lstat(dir, { bigint: true })
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('入库恢复路径不是普通目录：' + dir)
    return { dev: String(stat.dev), ino: String(stat.ino), birthtimeNs: String(stat.birthtimeNs) }
  } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  }
}

async function recoverPaperAdd() {
  const pending = await readPaperAdd()
  if (!pending) return
  const id = assertId(pending.id)
  if (pending.record?.id !== id || !/^add-[a-f0-9-]{36}$/.test(pending.stage)) throw new Error('入库恢复日志不合法')
  SHARED.indexCache = null
  SHARED.metaCache.delete(id)
  const index = await readJson(INDEX_FILE, null, { strict: true })
  if (index && !Array.isArray(index.papers)) throw new Error('入库恢复时无法确认索引提交状态')
  const committed = index?.papers?.find(item => item.id === id)
  const stage = path.join(DATA_ROOT, '.imports', pending.stage)
  // 两个路径均由本次日志独占创建；绝不清理已有论文目录。
  if (!committed) {
    const identity = await paperAddDirectoryIdentity(paperDir(id))
    const meta = await readJson(paperFile(id, 'meta.json'), null, { strict: true })
    if (meta && JSON.stringify(meta) !== JSON.stringify(pending.record)) throw new Error('入库恢复目录身份冲突，请保留现场重试')
    if (identity) {
      if (pending.rollback) {
        if (JSON.stringify(identity) !== JSON.stringify(pending.rollback)) throw new Error('入库恢复目录身份冲突，请保留现场重试')
      } else {
        if (!meta) throw new Error('入库恢复目录身份未知，请保留现场重试')
        // meta 会被递归删除；先在目录外保存已验证的实体身份，部分删除/退出仍可继续。
        await writeJsonAtomic(PAPER_ADD_FILE, { ...pending, rollback: identity })
      }
      await fsp.rm(paperDir(id), { recursive: true, force: true })
    }
  }
  else if (JSON.stringify(committed) !== JSON.stringify(pending.record)) throw new Error('入库恢复身份冲突，请保留现场重试')
  await restoreDirectoryStat(stage)
  await fsp.rm(stage, { recursive: true, force: true })
  await fsp.unlink(PAPER_ADD_FILE)
}

// 索引原子替换是提交点。提交前失败/中断恢复旧 meta；提交后清理失败则保留新值。
// 恢复失败保留日志并向外抛错，后续读写（含新进程）先恢复，绝不静默返回两种版本。
async function recoverMetaUpdate() {
  let pending
  try { pending = JSON.parse(await fsp.readFile(META_UPDATE_FILE, 'utf8')) }
  catch (error) { if (error.code === 'ENOENT') return; throw error }
  SHARED.indexCache = null
  const id = assertId(pending.id)
  SHARED.metaCache.delete(id)
  if (pending.before?.id !== id || pending.next?.id !== id) throw new Error('元信息恢复日志不合法')
  let index
  try { index = JSON.parse(await fsp.readFile(INDEX_FILE, 'utf8')) }
  catch (error) { if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error }
  const committed = index?.papers?.find(item => item.id === id)
  const record = JSON.stringify(committed) === JSON.stringify(pending.next) ? pending.next : pending.before
  const file = paperFile(id, 'meta.json')
  if (JSON.stringify(await readJson(file, null)) !== JSON.stringify(record)) await writeJsonAtomic(file, record)
  await fsp.unlink(META_UPDATE_FILE)
}

async function getIndexEntry({ locked = false } = {}) {
  if (!locked) {
    while (SHARED.indexWriting > 0) {
      await SHARED.indexChain
    }
    if (await readPaperAdd() || await hasMetaUpdateFile() || await readTrashRestore()) {
      return withIndex(() => getIndexEntry({ locked: true }))
    }
  } else {
    await recoverPaperAdd()
    await recoverTrashRestore()
    await recoverMetaUpdate()
  }

  let stat = null
  try {
    stat = await fsp.stat(INDEX_FILE)
  } catch {
    stat = null
  }
  const cached = SHARED.indexCache
  if (stat && cached && cached.file === INDEX_FILE && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
    return cached
  }

  const data = await readJson(INDEX_FILE, null)
  if (data && Array.isArray(data.papers)) {
    const entry = buildIndexEntry(data.papers, stat)
    if (stat && (locked || SHARED.indexWriting === 0)) {
      SHARED.indexCache = entry
    }
    return entry
  }

  SHARED.indexCache = null
  // 首次使用或文件损坏：从 papers/*/meta.json 重建，尽最大努力救回数据
  const papers = []
  let entries = []
  try {
    entries = await fsp.readdir(PAPERS_DIR, { withFileTypes: true })
  } catch {
    entries = []
  }
  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    const meta = await readJson(path.join(PAPERS_DIR, entry.name, 'meta.json'), null)
    if (meta && meta.id) papers.push(meta)
  }
  return buildIndexEntry(papers, null)
}

async function readIndex() {
  const entry = await getIndexEntry({ locked: true })
  return { version: 1, papers: entry.data.papers.slice() }
}

async function writeIndex(index) {
  const snapshot = { version: 1, papers: index.papers.slice() }
  SHARED.indexCache = null
  // 保留上一版，坏写不会把整个库弄丢。当前 index.json 自己就坏掉时不要复制，
  // 否则重建路径会把唯一的备份也毁成坏文件。
  try {
    JSON.parse(await fsp.readFile(INDEX_FILE, 'utf8'))
    await fsp.copyFile(INDEX_FILE, INDEX_FILE + '.bak')
  } catch {
    /* 第一次写 / 旧文件已损坏：忽略 */
  }
  await writeJsonAtomic(INDEX_FILE, snapshot)
  try {
    const stat = await fsp.stat(INDEX_FILE)
    SHARED.indexCache = buildIndexEntry(snapshot.papers, stat)
  } catch {
    SHARED.indexCache = null
  }
}

export async function listPapers() {
  const entry = await getIndexEntry({ locked: false })
  return entry.data.papers.slice().sort((a, b) => String(b.addedAt || '').localeCompare(String(a.addedAt || '')))
}

export async function getMeta(id) {
  const safe = assertId(id)
  const entry = await getIndexEntry({ locked: false })
  const metaFile = path.join(PAPERS_DIR, safe, 'meta.json')
  let metaStat = null
  try {
    metaStat = await fsp.stat(metaFile)
  } catch {
    metaStat = null
  }
  if (metaStat) {
    const cached = SHARED.metaCache.get(safe)
    if (cached && cached.file === metaFile && cached.mtimeMs === metaStat.mtimeMs && cached.size === metaStat.size) {
      return cached.data
    }
    const meta = await readJson(metaFile, null)
    if (meta && meta.id === safe) {
      cacheMetaEntry(safe, metaFile, metaStat, meta)
      return meta
    }
  } else {
    SHARED.metaCache.delete(safe)
  }
  const found = entry.byId.get(safe)
  if (!found) throw new Error('论文不存在：' + safe)
  return found
}

export function paperDir(id) {
  return path.join(PAPERS_DIR, assertId(id))
}

export function paperFile(id, name) {
  return path.join(paperDir(id), name)
}

export function assertClipId(clipId) {
  const value = String(clipId || '')
  if (!CLIP_ID_RE.test(value)) throw new Error('非法的截图 id：' + value)
  return value
}

export function clipsDir(id) {
  return path.join(paperDir(id), 'clips')
}

function assertWithinDir(dir, target, expectedName) {
  const resolvedDir = path.resolve(dir)
  const resolvedTarget = path.resolve(target)
  const rel = path.relative(resolvedDir, resolvedTarget)
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel) || rel !== expectedName) {
    throw new Error('截图路径越界')
  }
}

function resolveClipFile(id, clipId, ext = '.png') {
  const safeId = assertId(id)
  const safeClipId = assertClipId(clipId)
  const fileName = safeClipId + ext
  const baseDir = path.resolve(PAPERS_DIR)
  const pDir = path.resolve(paperDir(safeId))
  assertWithinDir(baseDir, pDir, safeId)
  const dir = path.resolve(clipsDir(safeId))
  assertWithinDir(pDir, dir, 'clips')
  const target = path.resolve(dir, fileName)
  assertWithinDir(dir, target, fileName)
  if (existsSync(dir)) {
    const realDir = realpathSync(dir)
    if (existsSync(pDir)) {
      const realPaper = realpathSync(pDir)
      if (path.relative(realPaper, realDir) !== 'clips') throw new Error('截图目录越界')
    }
    if (existsSync(target)) {
      assertWithinDir(realDir, realpathSync(target), fileName)
    }
  }
  return { safeId, safeClipId, dir, target }
}

export function clipPath(id, clipId) {
  return resolveClipFile(id, clipId, '.png').target
}

export async function writeClip(id, clipId, pngBuffer, meta = null) {
  const buf = Buffer.isBuffer(pngBuffer)
    ? pngBuffer
    : ArrayBuffer.isView(pngBuffer)
      ? Buffer.from(pngBuffer.buffer, pngBuffer.byteOffset, pngBuffer.byteLength)
      : null
  if (!buf || buf.length === 0) throw new Error('截图内容不能为空')
  const { safeId, safeClipId, target } = resolveClipFile(id, clipId, '.png')
  await writeFileAtomic(target, buf)
  const createdAt = (meta && typeof meta.createdAt === 'string' && meta.createdAt) || new Date().toISOString()
  if (meta && typeof meta === 'object') {
    const metaTarget = resolveClipFile(safeId, safeClipId, '.json').target
    await writeJsonAtomic(metaTarget, {
      ...meta,
      id: safeId,
      clipId: safeClipId,
      size: buf.length,
      createdAt,
    })
  }
  return { id: safeId, clipId: safeClipId, path: target, size: buf.length, createdAt }
}

export async function readClipMeta(id, clipId) {
  const { safeId, safeClipId, target } = resolveClipFile(id, clipId, '.png')
  let stat = null
  try {
    stat = await fsp.stat(target)
  } catch (error) {
    if (error && error.code === 'ENOENT') return null
    throw error
  }
  if (!stat.isFile()) return null
  const metaTarget = resolveClipFile(safeId, safeClipId, '.json').target
  const sidecar = await readJson(metaTarget, null)
  return {
    ...(sidecar && typeof sidecar === 'object' ? sidecar : {}),
    id: safeId,
    clipId: safeClipId,
    path: target,
    size: stat.size,
    mtimeMs: stat.mtimeMs,
    createdAt: (sidecar && sidecar.createdAt) || stat.mtime.toISOString(),
  }
}

export async function listClips(id) {
  const safeId = assertId(id)
  const dir = clipsDir(safeId)
  let entries = []
  try {
    entries = await fsp.readdir(dir, { withFileTypes: true })
  } catch (error) {
    if (error && error.code === 'ENOENT') return []
    throw error
  }
  const out = []
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.png')) continue
    const clipId = entry.name.slice(0, -4)
    if (!CLIP_ID_RE.test(clipId)) continue
    const meta = await readClipMeta(safeId, clipId)
    if (meta) out.push(meta)
  }
  out.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')) || String(b.clipId).localeCompare(String(a.clipId)))
  return out
}

export async function deleteClip(id, clipId) {
  const { safeId, safeClipId, target } = resolveClipFile(id, clipId, '.png')
  const metaTarget = resolveClipFile(safeId, safeClipId, '.json').target
  let existed = false
  try {
    const stat = await fsp.stat(target)
    existed = stat.isFile()
  } catch (error) {
    if (!error || error.code !== 'ENOENT') throw error
  }
  await fsp.rm(target, { force: true })
  await fsp.rm(metaTarget, { force: true }).catch(() => {})
  return { id: safeId, clipId: safeClipId, removed: existed }
}

/** 生成稳定、可读、可当目录名的 id：arXiv 号优先，其次 DOI，最后标题摘要。 */
export function makeId(meta) {
  const base =
    (meta.arxivId && String(meta.arxivId)) ||
    (meta.doi && String(meta.doi)) ||
    (meta.title && String(meta.title)) ||
    'paper'
  let slug = String(base)
    .toLowerCase()
    .replace(/https?:\/\//g, '')
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  if (!slug || !/^[a-z0-9]/.test(slug)) slug = 'paper-' + slug.replace(/[^a-z0-9]/g, '')
  const hash = createHash('sha1')
    .update(String(meta.title || '') + String(meta.srcPath || '') + String(Date.now()) + String(Math.random()))
    .digest('hex')
    .slice(0, 6)
  return (slug + '-' + hash).slice(0, 80)
}

/**
 * 统一查重匹配：按路径、内容指纹、arXiv ID、DOI 判断论文是否已入库；
 * 可选 matchTitleYear=true 时对无路径/DOI/arXiv 的纯元数据记录按标准化标题+年份防重。
 */
export function matchExistingPaper(papers, candidate, { matchTitleYear = false } = {}) {
  if (!Array.isArray(papers) || !candidate || typeof candidate !== 'object') return undefined
  const target = candidate.srcPath ? path.resolve(String(candidate.srcPath)).toLowerCase() : ''
  const normTitle = matchTitleYear ? String(candidate.title || '').replace(/\s+/g, ' ').trim().toLowerCase() : ''
  const normYear = matchTitleYear ? String(candidate.year || '').trim() : ''
  return papers.find((item) => {
    if (!item || typeof item !== 'object') return false
    if (target && item.srcPath && path.resolve(item.srcPath).toLowerCase() === target) return true
    if (target && item.originPath && path.resolve(item.originPath).toLowerCase() === target) return true
    // 同一份 PDF 被复制成两个文件名、放进两个目录时 srcPath 挡不住，只能比内容指纹
    if (candidate.contentHash && item.contentHash && item.contentHash === candidate.contentHash) return true
    if (candidate.arxivId && item.arxivId && String(item.arxivId) === String(candidate.arxivId)) return true
    if (candidate.doi && item.doi && String(item.doi).toLowerCase() === String(candidate.doi).toLowerCase()) return true
    if (
      matchTitleYear &&
      !target &&
      !candidate.doi &&
      !candidate.arxivId &&
      normTitle &&
      String(item.title || '').replace(/\s+/g, ' ').trim().toLowerCase() === normTitle &&
      (!normYear || !item.year || String(item.year) === normYear)
    ) {
      return true
    }
    return false
  })
}

/**
 * 入库：写 papers/<id>/meta.json 并更新索引。
 * 同一篇（srcPath 相同，或 arxivId/doi 相同）不重复入库，返回已有记录。
 */
export async function addPaper(meta, { copyFrom } = {}) {
  await ensureDirs()
  const normalized = { ...meta }
  normalized.srcPath = normalized.srcPath ? path.resolve(String(normalized.srcPath)) : ''

  const id = normalized.id && ID_RE.test(normalized.id) ? normalized.id : makeId(normalized)
  const now = new Date().toISOString()
  const record = {
    id,
    title: normalized.title || '未命名论文',
    authors: Array.isArray(normalized.authors) ? normalized.authors : [],
    year: normalized.year || '',
    venue: normalized.venue || '',
    arxivId: normalized.arxivId || '',
    doi: normalized.doi || '',
    abstract: normalized.abstract || '',
    url: normalized.url || '',
    topics: Array.isArray(normalized.topics) ? normalized.topics : [],
    tags: Array.isArray(normalized.tags) ? normalized.tags : [],
    status: normalized.status || 'unread',
    priority: normalized.priority || 'normal',
    storage: normalized.storage || 'link',
    srcPath: normalized.srcPath,
    originPath: normalized.originPath || normalized.srcPath,
    pageCount: normalized.pageCount || 0,
    hasText: normalized.hasText !== false,
    vaultCard: normalized.vaultCard || '',
    contentHash: normalized.contentHash || '',
    lastReadPage: normalized.lastReadPage || 1,
    zhPages: normalized.zhPages || 0,
    addedAt: normalized.addedAt || now,
    updatedAt: now,
  }

  // 查重 + 建目录 + 写索引必须在同一个临界区里：
  // 并行导入同一个 PDF 时，分成两段「先读后写」会各插一条（2026-11-11 实测重复了 31 对）。
  return withIndex(async () => {
    const index = await readIndex()
    const found = matchExistingPaper(index.papers, normalized)
    if (found) return { meta: found, existed: true }

    const dir = paperDir(record.id)
    const metaFile = path.join(dir, 'meta.json')
    // 纯元数据/link 记录沿用原路径；事务只拥有本次 copy 新建的目录。
    if (record.storage !== 'copy' || !copyFrom) {
      await fsp.mkdir(dir, { recursive: true })
      await writeJsonAtomic(metaFile, record)
      index.papers = index.papers.filter(item => item.id !== record.id)
      index.papers.push(record)
      await writeIndex(index)
      try { cacheMetaEntry(record.id, metaFile, await fsp.stat(metaFile), record) } catch { SHARED.metaCache.delete(record.id) }
      return { meta: record, existed: false }
    }
    // 不覆盖未被索引收录的用户目录，也不接管历史缺副本记录。
    try { await fsp.lstat(dir); throw new Error('论文目录已存在，请检查后重试：' + record.id) }
    catch (error) { if (error.code !== 'ENOENT') throw error }
    const stageName = 'add-' + randomUUID()
    const stage = path.join(DATA_ROOT, '.imports', stageName)
    record.srcPath = path.join(dir, 'paper.pdf')
    await writeJsonAtomic(PAPER_ADD_FILE, { id: record.id, record, stage: stageName })
    try {
      await fsp.mkdir(stage, { recursive: true })
      const temp = path.join(stage, 'paper.pdf.tmp')
      await fsp.copyFile(copyFrom, temp)
      if (!(await fsp.stat(temp)).size) throw new Error('PDF 副本为空，请检查源文件后重试')
      await fsp.rename(temp, path.join(stage, 'paper.pdf'))
      await writeJsonAtomic(path.join(stage, 'meta.json'), record)
      await fsp.rename(stage, dir)
      index.papers.push(record)
      await writeIndex(index)
    } catch (error) {
      try { await recoverPaperAdd() }
      catch (recoveryError) { throw new AggregateError([error, recoveryError], '入库失败且恢复未完成，请重试；已保留恢复日志') }
      throw error
    }
    // 提交后的日志清理失败不把已完成入库误报为失败；下一次读写继续清理。
    await recoverPaperAdd().catch(() => {})
    try { cacheMetaEntry(record.id, metaFile, await fsp.stat(metaFile), record) } catch { SHARED.metaCache.delete(record.id) }
    return { meta: record, existed: false }
  })
}

export async function updateMeta(id, patch) {
  const safe = assertId(id)
  return withIndex(async () => {
    const index = await readIndex()
    const position = index.papers.findIndex((item) => item.id === safe)
    if (position < 0) throw new Error('论文不存在：' + safe)
    const allowed = [
      'title', 'authors', 'year', 'venue', 'arxivId', 'doi', 'abstract', 'url',
      'topics', 'tags', 'status', 'priority', 'storage', 'srcPath', 'originPath', 'outline',
      'pageCount', 'hasText', 'vaultCard', 'lastReadPage', 'zhPages', 'contentHash',
    ]
    const next = { ...index.papers[position] }
    for (const key of allowed) {
      if (patch && patch[key] !== undefined) next[key] = patch[key]
    }
    next.updatedAt = new Date().toISOString()
    await writeJsonAtomic(META_UPDATE_FILE, { id: safe, before: index.papers[position], next })
    index.papers[position] = next
    const metaFile = path.join(PAPERS_DIR, safe, 'meta.json')
    SHARED.metaCache.delete(safe)
    try {
      await writeJsonAtomic(metaFile, next)
      await writeIndex(index)
    } catch (error) {
      try { await recoverMetaUpdate() }
      catch (recoveryError) { throw new AggregateError([error, recoveryError], '元信息保存失败且恢复未完成，保留恢复日志') }
      throw error
    }
    await fsp.unlink(META_UPDATE_FILE)
    try { cacheMetaEntry(safe, metaFile, await fsp.stat(metaFile), next) } catch { SHARED.metaCache.delete(safe) }
    return next
  })
}

/** 删除 = 移进 .trash（目录整体搬家），索引里移除。 */
export async function removePaper(id) {
  const safe = assertId(id)
  return withIndex(async () => {
    const index = await readIndex()
    const record = index.papers.find((item) => item.id === safe)
    if (!record) throw new Error('论文不存在：' + safe)
    await fsp.mkdir(TRASH_DIR, { recursive: true })
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    const target = path.join(TRASH_DIR, safe + '-' + stamp)
    let moved = false
    try {
      await fsp.rename(paperDir(safe), target)
      moved = true
    } catch (error) {
      // 目录不存在也算删除成功（索引脏数据）
      if (!error || error.code !== 'ENOENT') throw error
    }
    index.papers = index.papers.filter((item) => item.id !== safe)
    SHARED.metaCache.delete(safe)
    SHARED.docCache.delete(paperFile(safe, 'doc.json'))
    try {
      await writeIndex(index)
    } catch (error) {
      // 在同一索引锁内只补写一次；持续失败则搬回目录，避免索引指向缺失文件。
      try {
        await writeIndex(index)
      } catch (repairError) {
        if (moved) {
          try {
            await fsp.rename(target, paperDir(safe))
          } catch (rollbackError) {
            throw new AggregateError([error, repairError, rollbackError], '移出失败且目录回滚失败，论文文件保留在回收站：' + target)
          }
        }
      }
      throw error
    }
    return { id: safe, trashed: target }
  })
}

// ---------------------------------------------------------------- 每篇论文的文件

export function pdfPathOf(meta) {
  const local = paperFile(meta.id, 'paper.pdf')
  return { local, src: meta.srcPath ? path.resolve(meta.srcPath) : '' }
}

/** 找可用的 PDF：优先库内副本，其次原路径。 */
export async function resolvePdf(id) {
  const meta = await getMeta(id)
  const { local, src } = pdfPathOf(meta)
  for (const candidate of [local, src]) {
    if (!candidate) continue
    try {
      const stat = await fsp.stat(candidate)
      if (stat.isFile() && stat.size > 0) return { path: candidate, meta }
    } catch {
      /* 换下一个候选 */
    }
  }
  throw new Error('找不到 PDF 文件：' + (src || local) + '（可能已被移动或删除）')
}

export async function readTextCache(id, options) {
  return readJson(paperFile(id, 'text.json'), null, options)
}

export async function writeTextCache(id, value) {
  await writeJsonAtomic(paperFile(id, 'text.json'), value)
}

export async function readNotes(id, options) {
  return readJson(paperFile(id, 'notes.json'), { highlights: [] }, options)
}

export async function writeNotes(id, notes) {
  return withAnnotations(id, async () => {
    const existing = await readNotes(id).catch(() => ({ highlights: [] }))
    const next = { ...(notes && typeof notes === 'object' ? notes : { highlights: [] }) }
    if (next.annotations === undefined && Array.isArray(existing.annotations)) {
      next.annotations = existing.annotations
    }
    await writeJsonAtomic(paperFile(id, 'notes.json'), next)
  })
}

export async function readZh(id) {
  try {
    return await fsp.readFile(paperFile(id, 'zh.md'), 'utf8')
  } catch {
    return ''
  }
}

export async function writeZh(id, markdown) {
  await writeFileAtomic(paperFile(id, 'zh.md'), markdown)
}

export async function writeZhAppend(id, chunk) {
  const file = paperFile(id, 'zh.md')
  await fsp.mkdir(path.dirname(file), { recursive: true })
  await fsp.appendFile(file, chunk, 'utf8')
}

// ---------------------------------------------------------------- OCR（扫描件）

/** OCR 任务状态：papers/<id>/ocr.json；失败留错误信息，便于界面显示原因。 */
export async function readOcrJob(id) {
  return readJson(paperFile(id, 'ocr.json'), null)
}

export async function writeOcrJob(id, value) {
  await writeJsonAtomic(paperFile(id, 'ocr.json'), value)
}

/** OCR 正文：papers/<id>/ocr.md，按 `## p.N` 分段（与 zh.md 同一约定）。 */
export async function readOcr(id, { strict = false } = {}) {
  try {
    return await fsp.readFile(paperFile(id, 'ocr.md'), 'utf8')
  } catch (error) {
    if (strict && error.code !== 'ENOENT') throw error
    return ''
  }
}

export async function writeOcr(id, markdown) {
  await writeFileAtomic(paperFile(id, 'ocr.md'), markdown)
}

// ---------------------------------------------------------------- v2：文档模型 / 译文 / 对话

/** 文档模型：papers/<id>/doc.json（由 lib/doc.js 生成，可随时重建）。 */
export async function readDoc(id, options) {
  const file = paperFile(id, 'doc.json')
  if (options && options.strict) {
    SHARED.docCache.delete(file)
    const value = await readJson(file, null, options)
    return value && typeof value === 'object' ? value : null
  }
  let stat
  try {
    stat = await fsp.stat(file)
  } catch (error) {
    SHARED.docCache.delete(file)
    if (error && error.code === 'ENOENT') return null
    console.error('[paper-workbench] 读取 JSON 失败 ' + file + '：' + (error && error.message))
    return null
  }
  const hit = SHARED.docCache.get(file)
  if (hit && hit.mtimeMs === stat.mtimeMs && hit.size === stat.size) {
    SHARED.docCache.delete(file)
    SHARED.docCache.set(file, hit)
    return hit.value
  }
  const value = await readJson(file, null, options)
  if (!value || typeof value !== 'object') {
    SHARED.docCache.delete(file)
    return null
  }
  SHARED.docCache.delete(file)
  SHARED.docCache.set(file, { mtimeMs: stat.mtimeMs, size: stat.size, value })
  while (SHARED.docCache.size > DOC_CACHE_MAX) {
    const oldest = SHARED.docCache.keys().next().value
    SHARED.docCache.delete(oldest)
  }
  return value
}

export async function writeDoc(id, doc) {
  const file = paperFile(id, 'doc.json')
  SHARED.docCache.delete(file)
  await writeJsonAtomic(file, doc)
  return doc
}

/** 删掉 doc.json 缓存，让下次 getDoc 重新建模（OCR 完成、重新解析后用）。 */
export async function clearDocCache(id) {
  const safe = assertId(id)
  const file = paperFile(safe, 'doc.json')
  SHARED.docCache.delete(file)
  await fsp.rm(file, { force: true })
}

export async function removeDoc(id) {
  const file = paperFile(id, 'doc.json')
  SHARED.docCache.delete(file)
  await fsp.rm(file, { force: true }).catch(() => {})
}

/**
 * 逐段译文：SQLite（`lib/db.js` 的 translations 表）。
 *
 * entries 以「段落 hash」或「t:<标题 hash>」为键，和页号、段落顺序解耦：
 * PDF 重新导入但文字没变时，旧译文仍然命中。
 * 老版本的 `papers/<id>/trans.json` 会在第一次读取时自动导进库，之后不再写文件。
 */
let dbModule = null
async function loadDb() {
  if (!dbModule) dbModule = await import('./db.js')
  return dbModule
}

export async function getDbBackend() {
  if (SHARED.dbBackend) return SHARED.dbBackend
  if (!SHARED.dbBackendPromise) {
    SHARED.dbBackendPromise = import('./db-backend.js')
      .then((m) => {
        SHARED.dbBackend = m.createDbBackend({ getConfig: () => getConfig(), withImport: withTranslationImport })
        return SHARED.dbBackend
      })
      .finally(() => {
        SHARED.dbBackendPromise = null
      })
  }
  return SHARED.dbBackendPromise
}

/**
 * 关掉 SQLite 与外部数据库连接。WAL 模式会在库旁边留 -wal/-shm 文件，
 * 测试清理临时目录、备份或恢复数据库之前必须先调它，否则 Windows 上会 EBUSY。
 */
export async function closeDb() {
  let closed = false
  if (SHARED.dbBackend) {
    try {
      closed = (await SHARED.dbBackend.close()) || closed
    } catch {
      /* 忽略关闭异常 */
    }
    SHARED.dbBackend = null
  }
  if (dbModule) {
    try {
      closed = dbModule.closeDb() || closed
    } catch {
      /* 忽略 */
    }
  }
  return closed
}

function modelToDb(model) {
  if (!model) return ''
  if (typeof model === 'string') return model
  try {
    return JSON.stringify(model)
  } catch {
    return ''
  }
}

function modelFromDb(text) {
  if (!text) return null
  if (typeof text !== 'string') return text
  if (text.startsWith('{')) {
    try {
      const value = JSON.parse(text)
      return value && typeof value === 'object' ? value : text
    } catch {
      return text
    }
  }
  return text
}

// 同篇迁移、完成标记和删除串行；提交后中断时，下一次修改先补齐标记再删除行。
function withTranslations(id, task) {
  const key = paperDir(id)
  const run = (SHARED.translationChains.get(key) || Promise.resolve()).then(task)
  const tail = run.then(() => undefined, () => undefined)
  SHARED.translationChains.set(key, tail)
  tail.then(() => { if (SHARED.translationChains.get(key) === tail) SHARED.translationChains.delete(key) })
  return run
}

function withTranslationImport(entries, mode, task) {
  // 固定顺序持有整批译文队列；迁移准备先保全旧源，再进入后端原有的整批事务。
  const ids = entries.filter(([, data]) => mode === 'replace' || Object.keys(data.translations?.entries || {}).length)
    .map(([id]) => id).sort()
  const run = async index => {
    if (index === ids.length) return task()
    const id = ids[index]
    return withTranslations(id, async () => {
      await prepareTranslations(id, await getDbBackend(), { strict: true }, true)
      return run(index + 1)
    })
  }
  return run(0)
}

async function prepareTranslations(safe, db, options, writing = false) {
  const marker = paperFile(safe, 'trans-db.json')
  try { await fsp.access(marker); return }
  catch (error) { if (error.code !== 'ENOENT') throw error }
  const value = await db.transAll(safe)
  const entries = value && value.entries && typeof value.entries === 'object' ? value.entries : {}
  let imported = false
  if (!Object.keys(entries).length) {
    const legacy = await readJson(paperFile(safe, 'trans.json'), null, options)
    const legacyEntries = legacy && legacy.entries && typeof legacy.entries === 'object' ? legacy.entries : null
    if (legacyEntries && Object.keys(legacyEntries).length) {
      await db.migrateTransJson(safe, legacy)
      imported = true
    } else if (!writing) return
  }
  // 行数只能帮助恢复尚未落盘的标记，不能代表迁移身份。先持久化身份再退役源或删行。
  // 标记失败必须抛错：保留已提交行与旧源，后续调用可安全补齐，不放行破坏性修改。
  await writeJsonAtomic(marker, { version: 1 })
  if (imported) {
    const legacyFile = paperFile(safe, 'trans.json')
    try {
      await fsp.rename(legacyFile, paperFile(safe, 'trans.json.migrated'))
    } catch (error) {
      await writeJsonAtomic(legacyFile, { version: 1, target: 'zh', entries: {} }).catch(() => {
        console.warn('[paper-workbench] 老译文文件改名失败，且清空失败：' + (error && error.message))
      })
    }
  }
}

export async function readTrans(id, options) {
  const safe = assertId(id)
  return withTranslations(safe, async () => {
    const db = await getDbBackend()
    await prepareTranslations(safe, db, options)
    return readTranslationsFromDb(safe, db, options)
  })
}

async function readTranslationsFromDb(safe, db, options) {
  const value = await db.transAll(safe, options?.includeEntryTargets ? { includeEntryTargets: true } : undefined)
  const entries = value && value.entries
  // 库里每个 key 只存纯文本；客户端一直读 entry.zh，这里统一成 { zh, model } 形状
  const shaped = {}
  for (const [key, raw] of Object.entries(entries || {})) {
    if (typeof raw === 'string') shaped[key] = { zh: raw, model: null }
    else if (raw && typeof raw === 'object') shaped[key] = { zh: typeof raw.zh === 'string' ? raw.zh : '', model: raw.model || null }
  }
  return {
    version: 1,
    target: (value && value.target) || 'zh',
    model: modelFromDb(value && value.model),
    updatedAt: (value && value.updatedAt) || null,
    entries: shaped,
    ...(options?.includeEntryTargets && value?.entryTargets ? { entryTargets: value.entryTargets } : {}),
  }
}

export async function writeTrans(id, trans) {
  const safe = assertId(id)
  return withTranslations(safe, async () => {
    const db = await getDbBackend()
    const entries = (trans && trans.entries) || {}
    const target = (trans && trans.target) || 'zh'
    const model = modelToDb(trans && trans.model)
    // 调用方传的是「完整快照」：upsert + 删掉快照外的旧 key 必须在同一个事务里，
    // 拆成两次写的话两路并发翻译会各自把对方的 key 当 stale 删掉。
    await prepareTranslations(safe, db, { strict: true }, true)
    await db.transReplace(safe, entries, { target, model })
    return {
      version: 1,
      target,
      model: modelFromDb(model),
      updatedAt: new Date().toISOString(),
      entries: { ...entries },
    }
  })
}

/**
 * 增量合并译文（只 upsert，不删别的 key）。
 */
export async function mergeTrans(id, trans) {
  const safe = assertId(id)
  return withTranslations(safe, async () => {
    const db = await getDbBackend()
    const entries = (trans && trans.entries) || {}
    const target = (trans && trans.target) || 'zh'
    const model = modelToDb(trans && trans.model)
    await prepareTranslations(safe, db, { strict: true }, true)
    await db.transMerge(safe, entries, { target, model })
    const current = await readTranslationsFromDb(safe, db)
    return { ...current, entries: { ...current.entries }, updatedAt: new Date().toISOString() }
  })
}

/** 删掉指定 key 的译文（`trans.clear` 只清指定段落时用）。 */
export async function deleteTransKeys(id, keys) {
  const safe = assertId(id)
  const list = Array.isArray(keys) ? keys.filter((key) => typeof key === 'string' && key) : []
  if (!list.length) return 0
  return withTranslations(safe, async () => {
    const db = await getDbBackend()
    await prepareTranslations(safe, db, { strict: true }, true)
    return db.transDelete(safe, list)
  })
}

/** 清空这篇论文的全部译文。 */
export async function clearTrans(id) {
  const safe = assertId(id)
  return withTranslations(safe, async () => {
    const db = await getDbBackend()
    await prepareTranslations(safe, db, { strict: true }, true)
    return db.transClear(safe)
  })
}

async function mirrorAnnotationsToNotes(id, annotations) {
  try {
    // 镜像是读改写；只有 ENOENT 可初始化，读取/解析失败不能覆盖已有页高亮。
    const existing = await readNotes(id, { strict: true })
    await writeJsonAtomic(paperFile(id, 'notes.json'), {
      ...(existing && typeof existing === 'object' ? existing : { highlights: [] }),
      highlights: Array.isArray(existing && existing.highlights) ? existing.highlights : [],
      annotations: Array.isArray(annotations) ? annotations : [],
      updatedAt: new Date().toISOString(),
    })
  } catch (cause) {
    // 所有调用方均已提交 DB；不能伪称回滚，也不能将镜像故障报告为全部成功。
    const error = new Error('富标注变更已提交数据库，但笔记镜像同步失败；请在故障解除后重试。', { cause })
    error.code = 'ANNOTATION_MIRROR_FAILED'
    error.partial = true
    error.committed = true
    throw error
  }
}

async function prepareAnnotations(safe, db) {
  const marker = paperFile(safe, 'annotations-db.json')
  try { await fsp.access(marker); return }
  catch (error) { if (error.code !== 'ENOENT') throw error }
  const rows = await db.annList(safe)
  if (!rows.length) {
    // 只有确实不存在可当作空笔记；临时读失败/坏 JSON 不能永久记成已迁移。
    let notes
    try { notes = JSON.parse(await fsp.readFile(paperFile(safe, 'notes.json'), 'utf8')) }
    catch (error) { if (error.code !== 'ENOENT') throw error }
    const fallback = notes && Array.isArray(notes.annotations) ? notes.annotations : []
    if (fallback.length > 0) {
      await db.annReplacePaper(safe, fallback)
    }
  }
  // 不能以「零行」判定未迁移；独立标记也不会被旧 notes 写入覆盖。
  await writeJsonAtomic(marker, { version: 1 })
}

export async function readAnnotations(id) {
  const safe = assertId(id)
  return withAnnotations(safe, async () => {
    const db = await getDbBackend()
    await prepareAnnotations(safe, db)
    return db.annList(safe)
  })
}

export async function saveAnnotations(id, itemOrList, { replace = false } = {}) {
  const safe = assertId(id)
  return withAnnotations(safe, async () => {
    const db = await getDbBackend()
    await prepareAnnotations(safe, db)
    if (replace) {
      await db.annReplacePaper(safe, Array.isArray(itemOrList) ? itemOrList : [])
    } else {
      await db.annUpsert(safe, itemOrList)
    }
    const all = await db.annList(safe)
    await mirrorAnnotationsToNotes(safe, all)
    return all
  })
}

export async function deleteAnnotations(id, ids) {
  const safe = assertId(id)
  return withAnnotations(safe, async () => {
    const db = await getDbBackend()
    await prepareAnnotations(safe, db)
    const removed = await db.annDelete(safe, ids)
    const all = await db.annList(safe)
    await mirrorAnnotationsToNotes(safe, all)
    return { removed, annotations: all }
  })
}

export async function clearAnnotations(id) {
  const safe = assertId(id)
  return withAnnotations(safe, async () => {
    const db = await getDbBackend()
    await prepareAnnotations(safe, db)
    const removed = await db.annClear(safe)
    await mirrorAnnotationsToNotes(safe, [])
    return removed
  })
}

export async function readStudyNotes(id) {
  const safe = assertId(id)
  const db = await getDbBackend()
  return db.studyNoteList(safe)
}

export async function saveStudyNote(id, noteOrList) {
  const safe = assertId(id)
  const db = await getDbBackend()
  const saved = await db.studyNoteUpsert(safe, noteOrList)
  const all = await db.studyNoteList(safe)
  return { saved, studyNotes: all }
}

export async function deleteStudyNotes(id, ids) {
  const safe = assertId(id)
  const db = await getDbBackend()
  const removed = await db.studyNoteDelete(safe, ids)
  const all = await db.studyNoteList(safe)
  return { removed, studyNotes: all }
}

export async function clearStudyNotes(id) {
  const safe = assertId(id)
  const db = await getDbBackend()
  return db.studyNoteClear(safe)
}

/** 侧边对话历史：papers/<id>/chat.json；写入时保留最近 200 条。 */
export async function readChat(id, options) {
  const value = await readJson(paperFile(id, 'chat.json'), null, options)
  const empty = { version: 1, model: null, branchId: null, messages: [] }
  if (!value || typeof value !== 'object') return empty
  return {
    version: 1,
    model: value.model && typeof value.model === 'object' ? value.model : null,
    branchId: typeof value.branchId === 'string' ? value.branchId : null,
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : null,
    messages: Array.isArray(value.messages) ? value.messages : [],
  }
}

function withPaperChat(id, task) {
  const safe = assertId(id)
  const previous = SHARED.paperChatChains.get(safe) || Promise.resolve()
  const run = previous.then(task, task)
  const tail = run.then(() => undefined, () => undefined)
  SHARED.paperChatChains.set(safe, tail)
  void tail.then(() => {
    if (SHARED.paperChatChains.get(safe) === tail) SHARED.paperChatChains.delete(safe)
  })
  return run
}

/** 快照替换或当前值变换共用同篇队列；allowAppend 只接受预期快照之后的新轮次。 */
export async function writeChat(id, chat, { expectedMessages, expectedBranchId, allowAppend = false, replaceBranch = false } = {}) {
  const safe = assertId(id)
  return withPaperChat(safe, async () => {
    const current = expectedMessages !== undefined || expectedBranchId !== undefined || typeof chat === 'function'
      ? await readChat(safe, { strict: true })
      : null
    if (expectedBranchId !== undefined && current.branchId !== expectedBranchId) {
      throw new Error('对话历史在生成期间已变化，请重新打开后再生成')
    }
    if (expectedMessages !== undefined) {
      if (!Array.isArray(expectedMessages)) throw new TypeError('expectedMessages must be an array')
      const compared = allowAppend ? current.messages.slice(0, expectedMessages.length) : current.messages
      if (JSON.stringify(compared) !== JSON.stringify(expectedMessages)) {
        throw new Error('对话历史在生成期间已变化，请重新打开后再生成')
      }
    }
    // 操作基于队列内严格读取的当前值；返回 null 表示无需写回。
    const value = typeof chat === 'function' ? await chat(current) : chat
    if (value === null && typeof chat === 'function') return current
    const next = {
      version: 1,
      model: (value && value.model) || null,
      // 全量替换（含空历史清空）及重生成换分支；普通追加和旧翻译清理保留身份。
      branchId: typeof chat !== 'function' || replaceBranch ? randomUUID() : current.branchId,
      updatedAt: new Date().toISOString(),
      messages: (value && Array.isArray(value.messages) ? value.messages : []).slice(-200),
    }
    await writeJsonAtomic(paperFile(safe, 'chat.json'), next)
    return next
  })
}

/**
 * 界面状态（当前论文 / 页签 / 页码 / 滚动位置 / 三栏宽度）。
 * 存服务端而不只是 localStorage：桌面端每次重启端口会变，浏览器把它当不同站点，
 * localStorage 就丢了——用户会以为「退出再进又变成新的」。
 */
export async function readUiState(options) {
  const value = await readJson(path.join(DATA_ROOT, 'ui.json'), null, options)
  if (!value || typeof value !== 'object') return {}
  return value
}

export async function writeUiState(state) {
  const safe = state && typeof state === 'object' ? state : {}
  const next = { ...safe, updatedAt: new Date().toISOString() }
  await writeJsonAtomic(path.join(DATA_ROOT, 'ui.json'), next)
  return next
}

// ---------------------------------------------------------------- v3：自检结果 / 回收站

/** 翻译自检结果（SQLite reviews 表）。 */
export async function readReview(id) {
  const safe = assertId(id)
  const db = await getDbBackend()
  return db.reviewGet(safe)
}

export async function writeReview(id, review) {
  const safe = assertId(id)
  const db = await getDbBackend()
  const payload = {
    ...(review && typeof review === 'object' ? review : {}),
    at: (review && review.at) || new Date().toISOString(),
  }
  await db.reviewPut(safe, payload)
  return payload
}

/** 回收站目录名形如 `<id>-2026-11-11T06-42-44-123Z`；id 本身也可能带 -，优先读 meta.json。 */
function trashStamp(name) {
  const match = /-(\d{4}-\d{2}-\d{2}T[\d-]+Z?)$/.exec(name)
  return match ? match[1] : ''
}

async function readTrashRestore() {
  const pending = await readJson(TRASH_RESTORE_FILE, null, { strict: true })
  if (!pending) return null
  assertTrashName(pending.name)
  const id = assertId(pending.id)
  if (pending.record?.id !== id) throw new Error('回收站恢复日志不合法')
  return pending
}

async function restoreDirectoryStat(dir) {
  try {
    const stat = await fsp.lstat(dir)
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('恢复路径不是普通目录：' + dir)
    return stat
  } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  }
}

// 与元信息更新共用索引队列。索引替换为提交点，未提交则搬回原回收站条目；
// 回滚受阻时保留日志，由列表暴露待恢复条目，下次读写/新进程继续恢复。
async function recoverTrashRestore() {
  const pending = await readTrashRestore()
  if (!pending) return null
  const dir = path.join(TRASH_DIR, pending.name), target = paperDir(pending.id)
  SHARED.indexCache = null
  SHARED.metaCache.delete(pending.id)
  SHARED.docCache.delete(paperFile(pending.id, 'doc.json'))
  try {
    const index = await readJson(INDEX_FILE, null, { strict: true })
    if (!Array.isArray(index?.papers)) throw new Error('恢复时无法确认索引提交状态')
    const indexed = index.papers.find(item => item.id === pending.id)
    const committed = JSON.stringify(indexed) === JSON.stringify(pending.record)
    if (indexed && !committed) throw new Error('库里已经有同 id 的其他论文')
    const sourceStat = await restoreDirectoryStat(dir), targetStat = await restoreDirectoryStat(target)
    if (sourceStat && targetStat) throw new Error('恢复源与目标目录同时存在，拒绝覆盖')
    const location = committed ? target : sourceStat ? dir : target
    if (!(committed ? targetStat : sourceStat || targetStat)) throw new Error('恢复目录缺失')
    const meta = await readJson(path.join(location, 'meta.json'), null, { strict: true })
    if (JSON.stringify(meta) !== JSON.stringify(pending.record)) throw new Error('恢复目录元信息不匹配')
    if (!committed && targetStat) await fsp.rename(target, dir)
    await fsp.unlink(TRASH_RESTORE_FILE)
    return { ...pending, committed }
  } catch (error) {
    throw new Error('回收站恢复尚未完成，保留恢复日志；请重试。目录：' + dir + '；' + target, { cause: error })
  }
}

export async function listTrash() {
  let names = []
  try {
    names = await fsp.readdir(TRASH_DIR)
  } catch {
    // 即使 .trash 暂不可读，也继续检查搬出后保留的恢复日志。
  }
  const out = []
  for (const name of names) {
    const dir = path.join(TRASH_DIR, name)
    let stat = null
    try {
      stat = await fsp.stat(dir)
    } catch {
      continue
    }
    if (!stat.isDirectory()) continue
    const meta = await readJson(path.join(dir, 'meta.json'), null)
    const id = meta && meta.id ? meta.id : name.slice(0, Math.max(0, name.length - trashStamp(name).length - 1))
    out.push({
      name,
      id,
      title: (meta && meta.title) || '',
      pages: (meta && (Number(meta.pageCount) || Number(meta.pages))) || 0,
      addedAt: (meta && meta.addedAt) || null,
      trashedAt: stat.mtime.toISOString(),
      bytes: 0,
    })
  }
  const pending = await readTrashRestore()
  if (pending && !out.some(item => item.name === pending.name)) {
    const stat = await restoreDirectoryStat(paperDir(pending.id))
    if (stat) {
      out.push({
        name: pending.name, id: pending.id, title: pending.record.title || '',
        pages: Number(pending.record.pageCount) || Number(pending.record.pages) || 0,
        addedAt: pending.record.addedAt || null, trashedAt: stat.mtime.toISOString(),
        bytes: 0, pendingRestore: true,
      })
    }
  }
  let purges = []
  try { purges = await fsp.readdir(TRASH_PURGE_DIR) }
  catch (error) { if (error.code !== 'ENOENT') throw error }
  for (const file of purges.filter(file => file.endsWith('.json'))) {
    const purge = await readTrashPurge(file.slice(0, -5))
    if (!purge) continue
    const item = out.find(item => item.name === purge.name)
    const status = {
      name: purge.name, id: purge.id, title: purge.meta?.title || '',
      pages: Number(purge.meta?.pageCount) || Number(purge.meta?.pages) || 0,
      addedAt: purge.meta?.addedAt || null, trashedAt: purge.startedAt,
      bytes: 0, pendingPurge: true,
    }
    if (item) Object.assign(item, status)
    else out.push(status)
  }
  out.sort((a, b) => String(b.trashedAt).localeCompare(String(a.trashedAt)))
  return out
}

/** 从回收站恢复：目录搬回 papers/<id>，索引条目按 meta.json 重建。 */
export async function restoreTrash(name) {
  const safeName = assertTrashName(name)
  const dir = path.join(TRASH_DIR, safeName)
  return withIndex(async () => {
    const recovered = await recoverTrashRestore()
    if (recovered?.committed && recovered.name === safeName) return { id: recovered.id, restored: true }
    if (await readTrashPurge(safeName)) throw new Error('这一项已开始彻底删除，请重试彻底删除，不能恢复')
    const index = await readIndex()
    const meta = await readJson(path.join(dir, 'meta.json'), null, { strict: true })
    if (!meta || !meta.id) throw new Error('回收站里这一项没有 meta.json，无法恢复')
    const id = assertId(meta.id)
    if (index.papers.some((item) => item.id === id)) throw new Error('库里已经有同 id 的论文，先删掉它再恢复')
    const target = paperDir(id)
    try {
      await fsp.lstat(target)
      throw new Error('papers/' + id + ' 已存在，先删掉它再恢复')
    } catch (error) {
      if (error && error.code !== 'ENOENT') throw error
    }
    await restoreDirectoryStat(dir)
    const record = { ...meta, id }
    await writeJsonAtomic(TRASH_RESTORE_FILE, { name: safeName, id, record })
    try {
      await fsp.rename(dir, target)
      SHARED.metaCache.delete(id)
      SHARED.docCache.delete(paperFile(id, 'doc.json'))
      index.papers.push(record)
      await writeIndex(index)
    } catch (error) {
      try { await recoverTrashRestore() }
      catch (recoveryError) {
        throw new AggregateError([error, recoveryError], '恢复失败且回滚未完成，文件保留在 ' + target + '；回收站条目：' + safeName)
      }
      throw error
    }
    try { await fsp.unlink(TRASH_RESTORE_FILE) }
    catch (error) {
      throw new Error('论文已恢复，恢复日志清理失败；请重试恢复：' + safeName, { cause: error })
    }
    return { id, restored: true }
  })
}

/** 回收站条目名必须是一个普通文件名；`.`/`..`/带分隔符的名字会把删除范围扩大到数据根。 */
function assertTrashName(name) {
  const raw = String(name === undefined || name === null ? '' : name)
  if (raw === '' || raw === '.' || raw === '..') throw new Error('回收站条目名不合法')
  if (raw !== path.basename(raw) || /[\\/]/.test(raw) || raw.includes('\u0000')) {
    throw new Error('回收站条目名不合法')
  }
  return raw
}

async function readTrashPurge(name) {
  const safeName = assertTrashName(name)
  const pending = await readJson(path.join(TRASH_PURGE_DIR, safeName + '.json'), null, { strict: true })
  if (!pending) return null
  if (pending.name !== safeName || typeof pending.id !== 'string' ||
      (pending.id && (assertId(pending.id) !== pending.meta?.id))) {
    throw new Error('回收站删除记录不合法')
  }
  return pending
}

/** 彻底删除回收站条目（不可恢复），同时清掉库里的译文/任务日志/自检结果。 */
export async function purgeTrash(name) {
  const safeName = assertTrashName(name)
  return withIndex(async () => {
    const index = await readIndex()
    const dir = path.join(TRASH_DIR, safeName)
    // 双保险：任何情况下都不许删数据根本身（历史上 '..' 曾折叠成 DATA_ROOT，把整库删光）
    if (path.resolve(dir) === path.resolve(DATA_ROOT) || path.resolve(TRASH_DIR) === path.resolve(dir)) {
      throw new Error('回收站条目名不合法')
    }
    let pending = await readTrashPurge(safeName)
    if (!pending) {
      // 持久身份必须在任何破坏性操作前落盘；递归删除可能先删掉 meta.json 再失败。
      await restoreDirectoryStat(dir)
      const meta = await readJson(path.join(dir, 'meta.json'), null, { strict: true })
      const id = meta?.id ? assertId(meta.id) : ''
      pending = { name: safeName, id, meta, startedAt: new Date().toISOString() }
      await writeJsonAtomic(path.join(TRASH_PURGE_DIR, safeName + '.json'), pending)
    }
    const id = pending.id
    try {
      if (id && !index.papers.some(item => item.id === id)) {
        await (await getDbBackend()).deletePaperData(id)
        let activeMeta = null
        try { activeMeta = await fsp.stat(paperFile(id, 'meta.json')) }
        catch (error) { if (error.code !== 'ENOENT') throw error }
        if (!activeMeta) {
          await fsp.rm(clipsDir(id), { recursive: true, force: true })
          let remaining = null
          try { remaining = await fsp.readdir(paperDir(id)) }
          catch (error) { if (error.code !== 'ENOENT') throw error }
          if (remaining?.length === 0) await fsp.rmdir(paperDir(id))
        }
      }
      await fsp.rm(dir, { recursive: true, force: true })
      // 收尾失败也保留入口；冷启动重试上述幂等步骤后再移除记录。
      await fsp.unlink(path.join(TRASH_PURGE_DIR, safeName + '.json'))
    } catch (error) {
      throw new Error('彻底删除尚未完成，已保留重试条目；请重试：' + error.message, { cause: error })
    }
    return { name: safeName, removed: true, id }
  })
}

/* ------------------------------------------------------------------ 对话（多篇论文的范围 + 附件） */

/**
 * chats.json 只存「对话的范围」：标题、包含哪几篇、附件清单、对应的宿主会话 id。
 * 对话内容本身在 DSH 的会话里（原生会话），这里不重复存一份历史。
 */
export async function readChats({ strict = false } = {}) {
  // Only ENOENT means an empty registry during read-modify-write. Keep the
  // existing read-only startup fallback without broadening readJson's contract.
  let raw
  if (!strict) raw = await readJson(CHATS_FILE, null)
  else {
    try { raw = JSON.parse(await fsp.readFile(CHATS_FILE, 'utf8')) }
    catch (error) {
      if (error?.code !== 'ENOENT') throw new Error('读取对话索引失败，请重试；原有对话未修改：' + error.message, { cause: error })
      raw = null
    }
  }
  return normalizeChats(raw)
}

// chats.json 的读改写必须串行：并发 attach 会各自读到旧快照，后写的把前一批附件清单覆盖掉
// （文件已落盘、清单里却没有，agent 读不到）。
function withChats(task) {
  const run = SHARED.chatChain.then(task, task)
  SHARED.chatChain = run.then(
    () => undefined,
    () => undefined,
  )
  return run
}

export async function writeChats(data) {
  const next = normalizeChats(data)
  await writeJsonAtomic(CHATS_FILE, next)
  return next
}

export async function listConversations() {
  return readChats()
}

export async function getConversation(id) {
  const safeId = assertId(id)
  const data = await readChats()
  return data.items.find((item) => item.id === safeId) || null
}

export async function createConversation(input = {}) {
  return withChats(async () => {
  const conv = makeConversation({
    title: input.title,
    paperIds: normalizePaperIds(input.paperIds),
  })
  const data = await readChats({ strict: true })
  data.items.unshift(conv)
  data.activeId = conv.id
  await writeJsonAtomic(CHATS_FILE, data)
  return conv
  })
}

export async function updateConversation(id, patch = {}) {
  return withChats(async () => {
  const safeId = assertId(id)
  const data = await readChats({ strict: true })
  const index = data.items.findIndex((item) => item.id === safeId)
  if (index < 0) throw new Error('对话不存在：' + safeId)
  const next = mergeConversation(data.items[index], patch)
  if (!next) throw new Error('对话数据不合法：' + safeId)
  data.items[index] = next
  await writeJsonAtomic(CHATS_FILE, data)
  return next
  })
}

export async function removeConversation(id) {
  return withChats(async () => {
  const safeId = assertId(id)
  const data = await readChats({ strict: true })
  const before = data.items.length
  data.items = data.items.filter((item) => item.id !== safeId)
  if (data.items.length === before) throw new Error('对话不存在：' + safeId)
  if (data.activeId === safeId) data.activeId = data.items.length > 0 ? data.items[0].id : null
  await writeJsonAtomic(CHATS_FILE, data)
  await fsp.rm(path.join(CHATS_DIR, safeId), { recursive: true, force: true }).catch(() => {})
  return { id: safeId, removed: true, activeId: data.activeId }
  })
}

export async function setActiveConversation(id) {
  return withChats(async () => {
    const safeId = assertId(id)
    const data = await readChats({ strict: true })
    if (!data.items.some((item) => item.id === safeId)) throw new Error('对话不存在：' + safeId)
    data.activeId = safeId
    await writeJsonAtomic(CHATS_FILE, data)
    return { activeId: safeId }
  })
}

/** 附件名去掉路径与危险字符，重名自动加 (2)(3)。 */
function safeFileName(name) {
  const base = path.basename(String(name || '')).replace(/[\u0000-\u001f<>:"/\\|?*]+/g, '-').trim()
  const cleaned = base.replace(/^\.+/, '')
  return (cleaned === '' ? 'attachment' : cleaned).slice(0, 120)
}

async function uniqueFilePath(dir, name) {
  const ext = path.extname(name)
  const stem = ext === '' ? name : name.slice(0, -ext.length)
  for (let n = 1; n <= 99; n += 1) {
    const candidate = n === 1 ? name : stem + ' (' + n + ')' + ext
    try {
      await fsp.stat(path.join(dir, candidate))
    } catch (error) {
      if (error && error.code === 'ENOENT') return candidate
      throw error
    }
  }
  throw new Error('同名附件太多，换个名字再传')
}

/** 把上传的字节落到 chats/<id>/files/，并记进会话的附件清单。 */
export async function attachToConversation(id, { name, data } = {}) {
  const safeId = assertId(id)
  return withChats(async () => {
  const data0 = await readChats({ strict: true })
  const conv = data0.items.find((item) => item.id === safeId)
  if (!conv) throw new Error('对话不存在：' + safeId)
  if (conv.attachments.length >= MAX_ATTACHMENTS) {
    throw new Error('一个对话最多挂 ' + MAX_ATTACHMENTS + ' 个附件')
  }
  const bytes = data && typeof data.length === 'number' ? data : Buffer.from([])
  if (bytes.length === 0) throw new Error('附件是空的')
  const dir = path.join(CHATS_DIR, safeId, 'files')
  await fsp.mkdir(dir, { recursive: true })
  const fileName = await uniqueFilePath(dir, safeFileName(name))
  const target = path.join(dir, fileName)
  await fsp.writeFile(target, bytes)
  const attachment = {
    name: fileName,
    path: target,
    size: bytes.length,
    at: new Date().toISOString(),
  }
  conv.attachments = [...conv.attachments, attachment]
  conv.updatedAt = attachment.at
  await writeJsonAtomic(CHATS_FILE, data0)
  return { conversation: conv, attachment }
  })
}

/** 从清单里去掉附件并删文件；path 必须在 chats/<id>/ 下面，防止被当成任意文件删除器。 */
export async function detachFromConversation(id, attachmentPath) {
  return withChats(async () => {
  const safeId = assertId(id)
  const data = await readChats({ strict: true })
  const conv = data.items.find((item) => item.id === safeId)
  if (!conv) throw new Error('对话不存在：' + safeId)
  const root = path.join(CHATS_DIR, safeId)
  const target = path.resolve(String(attachmentPath || ''))
  const rel = path.relative(root, target)
  if (rel === '' || rel.startsWith('..') || path.isAbsolute(rel)) throw new Error('附件路径不在这个对话的目录里')
  const before = conv.attachments.length
  conv.attachments = conv.attachments.filter((item) => path.resolve(item.path) !== target)
  if (conv.attachments.length === before) throw new Error('这个对话里没有这个附件')
  conv.updatedAt = new Date().toISOString()
  await writeJsonAtomic(CHATS_FILE, data)
  await fsp.rm(target, { force: true }).catch(() => {})
  return { conversation: conv, removed: true }
  })
}

/* ------------------------------------------------------------------ Token 与耗时用量统计 */

function withUsage(task) {
  const run = SHARED.usageChain.then(task, task)
  SHARED.usageChain = run.then(() => undefined, () => undefined)
  return run
}

function toNonNegInt(value) {
  const n = Number(value)
  if (!Number.isFinite(n) || n <= 0) return 0
  return Math.floor(n)
}

function emptyUsageTotals() {
  return { inputTokens: 0, outputTokens: 0, totalTokens: 0, durationMs: 0, calls: 0 }
}

function normalizeUsageTotals(raw) {
  const src = raw && typeof raw === 'object' ? raw : {}
  const inputTokens = toNonNegInt(src.inputTokens)
  const outputTokens = toNonNegInt(src.outputTokens)
  const totalTokens = toNonNegInt(src.totalTokens) || (inputTokens + outputTokens)
  return {
    inputTokens,
    outputTokens,
    totalTokens,
    durationMs: toNonNegInt(src.durationMs),
    calls: toNonNegInt(src.calls),
  }
}

function normalizeUsageStats(raw) {
  const src = raw && typeof raw === 'object' ? raw : {}
  const byPaper = {}
  if (src.byPaper && typeof src.byPaper === 'object' && !Array.isArray(src.byPaper)) {
    for (const [id, entry] of Object.entries(src.byPaper)) {
      if (!id || !entry || typeof entry !== 'object') continue
      byPaper[id] = {
        ...normalizeUsageTotals(entry),
        lastModel: typeof entry.lastModel === 'string' && entry.lastModel ? entry.lastModel : null,
        updatedAt: typeof entry.updatedAt === 'string' ? entry.updatedAt : null,
      }
    }
  }
  const byKind = {}
  if (src.byKind && typeof src.byKind === 'object' && !Array.isArray(src.byKind)) {
    for (const [kind, entry] of Object.entries(src.byKind)) {
      if (!kind || !entry || typeof entry !== 'object') continue
      byKind[kind] = normalizeUsageTotals(entry)
    }
  }
  return {
    version: 1,
    totals: normalizeUsageTotals(src.totals),
    byPaper,
    byKind,
    updatedAt: typeof src.updatedAt === 'string' ? src.updatedAt : null,
  }
}

function trimUsagePapers(byPaper) {
  const keys = Object.keys(byPaper)
  if (keys.length <= USAGE_PAPERS_MAX) return byPaper
  keys.sort((a, b) => String(byPaper[a].updatedAt || '').localeCompare(String(byPaper[b].updatedAt || '')))
  const drop = keys.length - USAGE_PAPERS_MAX
  for (let i = 0; i < drop; i += 1) delete byPaper[keys[i]]
  return byPaper
}

/** 读取本地 Token 与耗时用量统计（可选传入 paperId 附带该篇摘要）。 */
export async function readUsageStats(paperId) {
  const stats = normalizeUsageStats(await readJson(USAGE_STATS_FILE, null))
  if (typeof paperId === 'string' && paperId.trim() !== '') {
    const key = paperId.trim().slice(0, 80)
    const paper = stats.byPaper[key] || { ...emptyUsageTotals(), lastModel: null, updatedAt: null }
    return { ...stats, paper }
  }
  return stats
}

/** 原子累加一次 LLM 调用的 Token 与耗时统计到 usage-stats.json。 */
export async function recordUsageStats(paperId, delta = {}) {
  const src = delta && typeof delta === 'object' ? delta : {}
  const inputTokens = toNonNegInt(src.inputTokens ?? src.promptTokens)
  const outputTokens = toNonNegInt(src.outputTokens ?? src.completionTokens)
  const totalTokens = toNonNegInt(src.totalTokens) || (inputTokens + outputTokens)
  const durationMs = toNonNegInt(src.durationMs)
  const rawCalls = src.calls !== undefined ? src.calls : src.requests
  const calls = rawCalls !== undefined
    ? toNonNegInt(rawCalls)
    : (inputTokens > 0 || outputTokens > 0 || totalTokens > 0 || durationMs > 0 ? 1 : 0)
  if (inputTokens === 0 && outputTokens === 0 && totalTokens === 0 && durationMs === 0 && calls === 0) {
    return readUsageStats(paperId)
  }
  const kind = typeof src.kind === 'string' ? src.kind.trim().slice(0, 40) : ''
  const model = typeof src.model === 'string' ? src.model.trim().slice(0, 120) : ''
  const safePaperId = typeof paperId === 'string' ? paperId.trim().slice(0, 80) : ''

  return withUsage(async () => {
    const current = normalizeUsageStats(await readJson(USAGE_STATS_FILE, null))
    const now = new Date().toISOString()
    current.totals.inputTokens += inputTokens
    current.totals.outputTokens += outputTokens
    current.totals.totalTokens += totalTokens
    current.totals.durationMs += durationMs
    current.totals.calls += calls
    if (safePaperId) {
      const prev = current.byPaper[safePaperId] || { ...emptyUsageTotals(), lastModel: null, updatedAt: null }
      prev.inputTokens += inputTokens
      prev.outputTokens += outputTokens
      prev.totalTokens += totalTokens
      prev.durationMs += durationMs
      prev.calls += calls
      if (model) prev.lastModel = model
      prev.updatedAt = now
      current.byPaper[safePaperId] = prev
      trimUsagePapers(current.byPaper)
    }
    if (kind) {
      const prev = current.byKind[kind] || emptyUsageTotals()
      prev.inputTokens += inputTokens
      prev.outputTokens += outputTokens
      prev.totalTokens += totalTokens
      prev.durationMs += durationMs
      prev.calls += calls
      current.byKind[kind] = prev
    }
    current.updatedAt = now
    await writeJsonAtomic(USAGE_STATS_FILE, current)
    return current
  })
}

