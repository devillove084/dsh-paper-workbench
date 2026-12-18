/**
 * PDFMathTranslate-next（pdf2zh_next）翻译任务：
 *   - 用 pdf2zh_next 生成 中文单语（mono）与 中英双语（dual）PDF
 *   - 产物落到 papers/<id>/pdfnext.zh.mono.pdf 与 pdfnext.zh.dual.pdf
 *   - 异步执行，状态落盘 papers/<id>/pdfnext.json，前端轮询
 */
import { spawn } from 'node:child_process'
import { promises as fsp } from 'node:fs'
import path from 'node:path'

import { DATA_ROOT, getMeta, paperFile, resolvePdf, updateMeta } from './store.js'

const DEFAULT_BASE_URL =
  'https://ws-92rt5di7u8x3g6hh.cn-beijing.maas.aliyuncs.com/compatible-mode/v1'
const DEFAULT_MODEL = 'deepseek-v4.1-flash-1214'

/** 运行中的任务（进程内）；持久状态见 papers/<id>/pdfnext.json */
const jobs = new Map()

function binPath() {
  return process.env.DSH_PDFNEXT_BIN || '/root/.dsh/pdf-translate/venv/bin/pdf2zh_next'
}

function llmConfig() {
  return {
    baseUrl: (process.env.DSH_PDFNEXT_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, ''),
    model: process.env.DSH_PDFNEXT_MODEL || DEFAULT_MODEL,
    apiKey:
      process.env.DSH_PDFNEXT_API_KEY ||
      process.env.OPENAI_API_KEY ||
      process.env.DPH_COMPLETION_API_KEY ||
      '',
  }
}

function safeId(value) {
  const id = String(value || '').trim()
  if (!id) throw new Error('缺少论文 id')
  return id
}

async function exists(file) {
  try {
    const stat = await fsp.stat(file)
    return stat.isFile() && stat.size > 0
  } catch {
    return false
  }
}

function monoFile(id) {
  return paperFile(id, 'pdfnext.zh.mono.pdf')
}

function dualFile(id) {
  return paperFile(id, 'pdfnext.zh.dual.pdf')
}

function statusFile(id) {
  return paperFile(id, 'pdfnext.json')
}

function workDir(id) {
  return path.join(DATA_ROOT, '.pdfnext', id)
}

function safeName(meta) {
  const base = String(meta?.title || meta?.id || 'paper')
    .replace(/[\\/:*?"<>|\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100)
  return base || 'paper'
}

async function readStatusDisk(id) {
  try {
    return JSON.parse(await fsp.readFile(statusFile(id), 'utf8'))
  } catch {
    return null
  }
}

async function writeStatusDisk(id, value) {
  await fsp
    .writeFile(statusFile(id), JSON.stringify(value, null, 2) + '\n', 'utf8')
    .catch(() => {})
}

/** 解析一篇论文要展示哪个 PDF：orig=原文，zh=pdfnext 中文单语，dual=pdfnext 双语 */
export async function pdfFile({ id, kind } = {}) {
  const safe = safeId(id)
  const meta = await getMeta(safe)
  const wanted = ['orig', 'zh', 'dual'].includes(String(kind)) ? String(kind) : 'orig'
  const name = safeName(meta)
  if (wanted === 'zh') {
    if (await exists(monoFile(safe))) {
      return { path: monoFile(safe), kind: 'zh', filename: name + '.zh.pdf' }
    }
    if (await exists(paperFile(safe, 'paper-zh.pdf'))) {
      return { path: paperFile(safe, 'paper-zh.pdf'), kind: 'zh', filename: name + '.zh.pdf' }
    }
  }
  if (wanted === 'dual') {
    if (await exists(dualFile(safe))) {
      return { path: dualFile(safe), kind: 'dual', filename: name + '.dual.pdf' }
    }
    if (await exists(paperFile(safe, 'paper-zh.pdf'))) {
      return { path: paperFile(safe, 'paper-zh.pdf'), kind: 'zh', filename: name + '.zh.pdf' }
    }
  }
  const resolved = await resolvePdf(safe)
  return { path: resolved.path, kind: 'orig', filename: name + '.pdf' }
}

export async function status(id) {
  const safe = safeId(id)
  const job = jobs.get(safe)
  const disk = await readStatusDisk(safe)
  const mono = await exists(monoFile(safe))
  const dual = await exists(dualFile(safe))
  const state = job?.state || disk?.state || (mono || dual ? 'done' : 'idle')
  return {
    id: safe,
    state: state === 'running' && !job ? 'error' : state,
    startedAt: job?.startedAt || disk?.startedAt || null,
    finishedAt: job?.finishedAt || disk?.finishedAt || null,
    error: job?.error || disk?.error || '',
    log: job?.logTail || disk?.logTail || '',
    mono,
    dual,
  }
}

export async function cancel(id) {
  const safe = safeId(id)
  const job = jobs.get(safe)
  if (job && job.child) {
    try {
      job.child.kill('SIGTERM')
    } catch {
      /* ignore */
    }
    job.state = 'error'
    job.error = '已取消'
    job.finishedAt = new Date().toISOString()
    await writeStatusDisk(safe, { state: 'error', startedAt: job.startedAt, finishedAt: job.finishedAt, error: '已取消' })
  }
  return status(safe)
}

/** 启动 pdfnext 翻译任务（异步；立即返回 running 状态）。 */
export async function translate(id, { force = false } = {}) {
  const safe = safeId(id)
  const running = jobs.get(safe)
  if (running && running.state === 'running') return status(safe)
  if (!force && (await exists(monoFile(safe)))) return status(safe)
  const meta = await getMeta(safe)
  const resolved = await resolvePdf(safe)
  const config = llmConfig()
  if (!config.apiKey) throw new Error('没有配置模型密钥（OPENAI_API_KEY），无法调用 pdfnext')
  if (!(await exists(binPath()))) {
    throw new Error('找不到 pdf2zh_next：' + binPath() + '（可设 DSH_PDFNEXT_BIN 覆盖）')
  }
  const dir = workDir(safe)
  await fsp.rm(dir, { recursive: true, force: true })
  await fsp.mkdir(dir, { recursive: true })
  const input = path.join(dir, 'paper.pdf')
  await fsp.copyFile(resolved.path, input)
  const startedAt = new Date().toISOString()
  const state = {
    state: 'running',
    startedAt,
    finishedAt: null,
    error: '',
    logTail: '',
    child: null,
  }
  jobs.set(safe, state)
  await writeStatusDisk(safe, { state: 'running', startedAt, model: config.model })

  const logFile = path.join(dir, 'pdfnext.log')
  const logHandle = await fsp.open(logFile, 'a').catch(() => null)
  const args = [
    input,
    '--output', dir,
    '--lang-in', process.env.DSH_PDFNEXT_LANG_IN || 'auto',
    '--lang-out', 'zh',
    '--ignore-cache',
    '--no-auto-extract-glossary',
    '--report-interval', '1',
    '--qps', String(process.env.DSH_PDFNEXT_QPS || 8),
    '--pool-max-workers', String(process.env.DSH_PDFNEXT_WORKERS || 8),
    '--openaicompatible',
    '--openai-compatible-base-url', config.baseUrl,
    '--openai-compatible-api-key', config.apiKey,
    '--openai-compatible-model', config.model,
  ]
  const child = spawn(binPath(), args, {
    cwd: dir,
    env: { ...process.env },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  state.child = child
  const onData = (chunk) => {
    const text = String(chunk || '')
    state.logTail = (state.logTail + text).slice(-4000)
    if (logHandle) logHandle.write(text).catch(() => {})
  }
  child.stdout.on('data', onData)
  child.stderr.on('data', onData)
  const finish = async (code, spawnError) => {
    state.finishedAt = new Date().toISOString()
    state.child = null
    if (logHandle) await logHandle.close().catch(() => {})
    if (state.error === '已取消') {
      await writeStatusDisk(safe, {
        state: 'error',
        startedAt,
        finishedAt: state.finishedAt,
        error: '已取消',
      })
      return
    }
    if (spawnError) {
      state.state = 'error'
      state.error = '启动 pdfnext 失败：' + (spawnError.message || String(spawnError))
      await writeStatusDisk(safe, {
        state: 'error',
        startedAt,
        finishedAt: state.finishedAt,
        error: state.error,
        logTail: state.logTail,
      })
      return
    }
    let files = []
    try {
      files = await fsp.readdir(dir)
    } catch {
      files = []
    }
    const mono = files.find((name) => /\.mono\.pdf$/i.test(name))
    const dual = files.find((name) => /\.dual\.pdf$/i.test(name))
    if ((!mono && !dual) || (code !== 0 && !mono && !dual)) {
      state.state = 'error'
      state.error = `pdfnext 退出码 ${code}：` + (state.logTail.slice(-500) || '没有产出译文 PDF')
      await writeStatusDisk(safe, {
        state: 'error',
        startedAt,
        finishedAt: state.finishedAt,
        error: state.error,
        logTail: state.logTail,
      })
      return
    }
    try {
      if (mono) await fsp.copyFile(path.join(dir, mono), monoFile(safe))
      if (dual) await fsp.copyFile(path.join(dir, dual), dualFile(safe))
    } catch (error) {
      state.state = 'error'
      state.error = '保存译文 PDF 失败：' + (error.message || String(error))
      await writeStatusDisk(safe, {
        state: 'error',
        startedAt,
        finishedAt: state.finishedAt,
        error: state.error,
      })
      return
    }
    state.state = 'done'
    const tags = [...new Set([...(meta.tags || []), 'pdfnext已译'])]
    await updateMeta(safe, { tags }).catch(() => {})
    await writeStatusDisk(safe, {
      state: 'done',
      startedAt,
      finishedAt: state.finishedAt,
      model: config.model,
      mono: Boolean(mono),
      dual: Boolean(dual),
    })
  }
  child.on('error', (error) => {
    void finish(-1, error)
  })
  child.on('close', (code) => {
    void finish(code ?? -1, null)
  })
  return status(safe)
}
