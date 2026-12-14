import { randomUUID } from 'node:crypto'
import { promises as fs } from 'node:fs'
import { RESTART_PAUSED_REASON } from './translate-jobs.js'
import { BILINGUAL_MODES, normalizeMinFontSize, normalizeMode } from './zhpdf.js'

export const ZHPDF_JOB_FILE = 'zhpdf.job.json'

function jobFileFor(mode = 'zh-only') {
  const normalized = normalizeMode(mode)
  return normalized === 'zh-only' ? ZHPDF_JOB_FILE : `zhpdf-${normalized}.job.json`
}

function jobKey(id, mode = 'zh-only') {
  return `${id}\0${normalizeMode(mode)}`
}

export function createZhPdfJobManager({ store, doc, zhpdf, translateJobs }) {
  const records = new Map()
  const runs = new Map()
  const chains = new Map()
  const foreground = new Set()
  let loading

  function parseIdAndOptions(rawIdOrOpts, maybeOptions) {
    if (rawIdOrOpts && typeof rawIdOrOpts === 'object') {
      return { id: store.assertId(rawIdOrOpts.id), options: rawIdOrOpts }
    }
    return { id: store.assertId(rawIdOrOpts), options: maybeOptions || {} }
  }

  function snapshot(record) {
    return record ? structuredClone(record) : null
  }

  async function save(record, patch) {
    Object.assign(record, patch, { updatedAt: new Date().toISOString() })
    await store.writeJsonAtomic(store.paperFile(record.paperId, jobFileFor(record.mode)), record)
    return snapshot(record)
  }

  function checkSource(record, check) {
    if (record.sourceHash && record.sourceHash !== check.sourceHash || record.docHash && record.docHash !== check.docHash) {
      throw new Error('源 PDF 或文档在生成流程中发生变化，请检查论文后重新生成中文版')
    }
  }

  async function inspect(record) {
    const built = await doc.getDoc(record.paperId)
    const check = await zhpdf.inspect(record.paperId, built.doc)
    checkSource(record, check)
    if (record.phase === 'generating' && record.transHash && record.transHash !== check.transHash) throw new Error('生成期间译文已更新，请重新生成中文版')
    const { missingKeys, ...coverage } = check
    await save(record, coverage)
    if (check.issues.length) {
      throw new Error(check.issues.slice(0, 8).map(issue => '第 ' + (issue.page || '?') + ' 页 ' + issue.reason).join('，'))
    }
    if (!check.readyBlocks && !check.missingKeys.length) throw new Error('没有可生成的文字，请检查文档与版面解析')
    return { check, document: built.doc }
  }

  function launch(record, resumeTranslation = false) {
    const mode = normalizeMode(record.mode)
    const autoFit = record.autoFit === undefined ? true : Boolean(record.autoFit)
    const minFontSize = normalizeMinFontSize(record.minFontSize)
    const key = jobKey(record.paperId, mode)
    if (runs.has(key)) return
    const controller = new AbortController()
    const active = { controller, promise: null }
    runs.set(key, active)
    active.promise = (async () => {
      try {
        let { check, document } = await inspect(record)
        controller.signal.throwIfAborted()
        if (check.missingKeys.length) {
          let translation = await translateJobs.status(record.paperId)
          controller.signal.throwIfAborted()
          if (translation?.status === 'paused') {
            if (resumeTranslation || translation.purpose === 'zhpdf' && translation.error === RESTART_PAUSED_REASON) translation = await translateJobs.resumeJob(translation.id, {}, translation.purpose === 'zhpdf' ? { signal: controller.signal } : {})
            else {
              await save(record, { status: 'paused', phase: 'translating', translationJobId: translation.id, error: '本篇翻译已暂停，点击继续生成中文版以接续' })
              return
            }
          }
          if (!translation || !['running', 'paused'].includes(translation.status)) {
            translation = await translateJobs.startJob({ id: record.paperId, keys: check.missingKeys, titles: true, purpose: 'zhpdf', target: 'zh', ...(record.requestedModel ? { model: record.requestedModel } : {}) }, { signal: controller.signal })
            record.ownsTranslation = translation.purpose === 'zhpdf'
          } else record.ownsTranslation = translation.purpose === 'zhpdf'
          await save(record, { phase: 'translating', translationJobId: translation.id, model: translation.model || record.model || '' })
          controller.signal.throwIfAborted()
          for await (const frame of translateJobs.stream(translation.id, { signal: controller.signal })) {
            if (frame.data?.model) record.model = frame.data.model
            if (frame.event === 'paused') {
              await save(record, { status: 'paused', error: '翻译已暂停，可继续生成中文版' })
              return
            }
            if (frame.event === 'error' && frame.data?.fatal) throw new Error(frame.data.message || '模型翻译失败，请检查设置中的翻译模型')
          }
          controller.signal.throwIfAborted()
          const latest = await inspect(record)
          check = latest.check
          document = latest.document
          if (check.missingKeys.length) {
            const pending = await translateJobs.status(record.paperId)
            controller.signal.throwIfAborted()
            if (pending?.status !== 'done') throw new Error('本篇翻译尚未完成，请继续翻译后重试')
            const extra = await translateJobs.startJob({ id: record.paperId, keys: check.missingKeys, titles: true, purpose: 'zhpdf', target: 'zh', ...(record.requestedModel ? { model: record.requestedModel } : {}) }, { signal: controller.signal })
            await save(record, { translationJobId: extra.id, ownsTranslation: extra.purpose === 'zhpdf' })
            controller.signal.throwIfAborted()
            for await (const frame of translateJobs.stream(extra.id, { signal: controller.signal })) {
              if (frame.data?.model) record.model = frame.data.model
              if (frame.event === 'paused') {
                await save(record, { status: 'paused', error: '翻译已暂停，可继续生成中文版' })
                return
              }
              if (frame.event === 'error' && frame.data?.fatal) throw new Error(frame.data.message || '模型翻译失败')
            }
            controller.signal.throwIfAborted()
            const final = await inspect(record)
            check = final.check
            document = final.document
            if (check.missingKeys.length) throw new Error('仍有 ' + check.missingKeys.length + ' 项缺译，请检查翻译任务后重试')
          }
        }
        controller.signal.throwIfAborted()
        await save(record, { phase: 'generating', error: '' })
        const result = await zhpdf.build(record.paperId, {
          doc: document,
          mode,
          autoFit,
          minFontSize,
          sourceHash: record.sourceHash,
          docHash: record.docHash,
          transHash: record.transHash,
          signal: controller.signal,
        })
        const published = await zhpdf.status(record.paperId, { mode })
        if (!published.exists || published.stale) throw new Error('中文版产物校验失败，请重新生成')
        await save(record, {
          status: 'done',
          phase: 'done',
          result: {
            mode,
            blocks: result.blocks,
            writtenBlocks: result.writtenBlocks ?? result.blocks,
            skipped: 0,
            pages: result.pages,
            autoScaledBlocks: result.autoScaledBlocks || 0,
            overflowBlocks: Array.isArray(result.overflowBlocks) ? result.overflowBlocks : [],
          },
          missingCount: 0,
          error: '',
        })
      } catch (error) {
        const overflowPatch = Array.isArray(error?.overflowBlocks) ? { overflowBlocks: error.overflowBlocks } : {}
        await save(record, { status: controller.signal.aborted ? 'paused' : 'error', error: controller.signal.aborted ? '已暂停，可继续生成中文版' : error.message, ...overflowPatch }).catch(persistError => {
          record.status = 'error'
          record.error = '任务状态保存失败，请检查磁盘权限 ' + persistError.message
        })
      } finally {
        if (runs.get(key) === active) runs.delete(key)
      }
    })()
  }

  async function loadRecord(id, mode = 'zh-only') {
    const normalized = normalizeMode(mode)
    const key = jobKey(id, normalized)
    if (records.has(key)) return records.get(key)
    let record
    try { record = JSON.parse(await fs.readFile(store.paperFile(id, jobFileFor(normalized)), 'utf8')) }
    catch (error) { if (error.code === 'ENOENT') return null; throw error }
    if (record.version !== 1 || record.paperId !== id || record.purpose !== 'zhpdf') return null
    if (normalizeMode(record.mode) !== normalized) return null
    records.set(key, record)
    return record
  }

  async function requirePaper(id, mode = 'zh-only') {
    if (!(await store.listPapers()).some(paper => paper.id === id)) throw new Error('论文不存在：' + id)
    await loadRecord(id, mode)
  }

  async function ready() {
    if (!loading) loading = (async () => {
      const papers = await store.listPapers()
      for (const paper of papers) {
        const id = store.assertId(paper.id)
        for (const mode of BILINGUAL_MODES) {
          const record = await loadRecord(id, mode)
          if (record?.status === 'running') launch(record)
        }
      }
    })()
    return loading
  }

  function serialize(id, operation) {
    const previous = chains.get(id) || Promise.resolve()
    const next = previous.catch(() => {}).then(operation)
    chains.set(id, next)
    void next.finally(() => { if (chains.get(id) === next) chains.delete(id) }).catch(() => {})
    return next
  }

  async function prepare(rawIdOrOpts, maybeOptions = {}) {
    const { id, options } = parseIdAndOptions(rawIdOrOpts, maybeOptions)
    const mode = normalizeMode(options.mode)
    const autoFit = options.autoFit === undefined ? true : Boolean(options.autoFit)
    const minFontSize = normalizeMinFontSize(options.minFontSize)
    const key = jobKey(id, mode)
    await ready()
    return serialize(id, async () => {
      await requirePaper(id, mode)
      const current = records.get(key)
      if (runs.has(key) || current?.status === 'paused') return snapshot(current)
      if (current?.status === 'done' && (current.autoFit === undefined ? true : Boolean(current.autoFit)) === autoFit && (current.minFontSize ?? 5.5) === minFontSize) {
        const published = await zhpdf.status(id, { mode })
        if (published.exists && !published.stale) return snapshot(current)
      }
      const record = {
        version: 1,
        id: 'zj-' + randomUUID(),
        paperId: id,
        purpose: 'zhpdf',
        mode,
        autoFit,
        minFontSize,
        status: 'running',
        phase: 'checking',
        model: '',
        ...(options.model ? { requestedModel: options.model } : {}),
        createdAt: new Date().toISOString(),
        error: '',
      }
      await save(record)
      records.set(key, record)
      launch(record)
      return snapshot(record)
    })
  }

  async function status(rawIdOrOpts, maybeOptions = {}) {
    await ready()
    const { id, options } = parseIdAndOptions(rawIdOrOpts, maybeOptions)
    const mode = normalizeMode(options.mode)
    const key = jobKey(id, mode)
    return serialize(id, async () => {
      if (!(await store.listPapers()).some(paper => paper.id === id)) return null
      await loadRecord(id, mode)
      const record = snapshot(records.get(key))
      if (record?.status === 'running' && record.translationJobId && record.phase === 'translating') {
        const translation = await translateJobs.status(record.translationJobId)
        if (translation) Object.assign(record, { model: translation.model || record.model, completed: translation.completed, total: translation.total })
      }
      return record
    })
  }

  async function pauseMode(id, mode) {
    const key = jobKey(id, mode)
    await loadRecord(id, mode)
    const record = records.get(key)
    if (!record || record.status !== 'running') return snapshot(record)
    const active = runs.get(key)
    active?.controller.abort()
    if (record.ownsTranslation && record.translationJobId) await translateJobs.pauseJob(record.translationJobId)
    await active?.promise
    // Startup may hand over ownership after the initial abort; pause returns only after that child settles.
    if (record.ownsTranslation && record.translationJobId) await translateJobs.pauseJob(record.translationJobId)
    if (record.status === 'done') return snapshot(record)
    return save(record, { status: 'paused', error: '已暂停，可继续生成中文版' })
  }

  async function pause(rawIdOrOpts, maybeOptions = {}) {
    const { id, options } = parseIdAndOptions(rawIdOrOpts, maybeOptions)
    await ready()
    return serialize(id, async () => {
      if (options.all === true) {
        const results = {}
        for (const mode of BILINGUAL_MODES) {
          const paused = await pauseMode(id, mode)
          if (paused) results[mode] = paused
        }
        return results['zh-only'] || Object.values(results)[0] || null
      }
      return pauseMode(id, normalizeMode(options.mode))
    })
  }

  async function resume(rawIdOrOpts, maybeOptions = {}) {
    const { id, options } = parseIdAndOptions(rawIdOrOpts, maybeOptions)
    const mode = normalizeMode(options.mode)
    const key = jobKey(id, mode)
    await ready()
    return serialize(id, async () => {
      await requirePaper(id, mode)
      const record = records.get(key)
      if (!record) throw new Error('没有待继续的中文版任务，请点击生成中文版')
      if (runs.has(key)) return snapshot(record)
      await inspect(record)
      await save(record, { status: 'running', error: '' })
      launch(record, true)
      return snapshot(record)
    })
  }

  function assertIdle(id, includeQueued = false) {
    const hasRun = [...BILINGUAL_MODES].some(mode => runs.has(jobKey(id, mode)))
    if (hasRun || foreground.has(id) || includeQueued && chains.has(id)) throw new Error('中文版任务正在运行，请等待完成或暂停后再移出/重试')
  }

  // The same queue protects startup/resume and the whole removal transaction.
  // Busy rejection keeps every awaited read, translation and publication inside
  // the original paper lifetime, including terminal-state persistence.
  async function withIdle(rawId, operation) {
    const id = store.assertId(rawId)
    await ready()
    assertIdle(id, true)
    return serialize(id, async () => {
      assertIdle(id)
      await requirePaper(id)
      foreground.add(id)
      try { return await operation() } finally { foreground.delete(id) }
    })
  }

  async function remove(rawId, operation) {
    const id = store.assertId(rawId)
    return withIdle(id, async () => {
      const result = await operation()
      for (const mode of BILINGUAL_MODES) records.delete(jobKey(id, mode))
      return result
    })
  }

  async function clear(rawIdOrOpts, maybeOptions = {}) {
    const { id, options } = parseIdAndOptions(rawIdOrOpts, maybeOptions)
    const clearAll = options.all === true || options.mode === 'all'
    const targets = clearAll ? [...BILINGUAL_MODES] : [normalizeMode(options.mode)]
    return withIdle(id, async () => {
      const result = await zhpdf.clear(id, options)
      for (const mode of targets) {
        records.delete(jobKey(id, mode))
        await fs.rm(store.paperFile(id, jobFileFor(mode)), { force: true }).catch(() => {})
      }
      return result
    })
  }

  return { prepare, start: prepare, pause, resume, status, ready, withIdle, remove, clear }
}
