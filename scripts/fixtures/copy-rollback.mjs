import assert from 'node:assert/strict'
import { promises as fs } from 'node:fs'
import { spawnSync } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { childEnvironment } from '../loop/env.mjs'

const self = fileURLToPath(import.meta.url)
const scenarios = ['warm', 'cold', 'read', 'meta-read', 'write', 'rename', 'stage', 'unlink', 'conflict', 'unknown', 'symlink',
  'exit-intent', 'exit-partial', 'exit-removed', 'exit-stage']

export async function checkCopyRollback(check) {
  for (const scenario of scenarios) await check(`partial copy rollback ${scenario}: healthy library and retry survive`, async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'pb-copy-rollback-'))
    const env = { ...childEnvironment({}), DSH_PAPER_WORKBENCH_DATA: root, PYTHONUTF8: '1', PB_FORCE_SYNTH_SAMPLE: '1', PADDLE_OCR_TOKEN: '' }
    try {
      for (const phase of ['inject', 'recover', 'recover']) {
        const child = spawnSync(process.execPath, [self, scenario, phase], { env, encoding: 'utf8', timeout: 60000, windowsHide: true })
        assert.equal(child.status, phase === 'inject' && scenario.startsWith('exit-') ? 77 : 0, child.stdout + child.stderr)
      }
    } finally {
      const rel = path.relative(os.tmpdir(), root)
      assert.ok(rel && !rel.startsWith('..') && !path.isAbsolute(rel))
      await fs.rm(root, { recursive: true, force: true })
    }
  })
}

async function worker(scenario, phase) {
  const store = await import('../../lib/store.js')
  const { createApi } = await import('../../lib/index.js')
  const api = createApi(), root = store.DATA_ROOT, journal = path.join(root, '.paper-add.json')
  const a = path.join(root, 'A.pdf'), b = path.join(root, 'B.pdf')
  const original = { rename: fs.rename, rm: fs.rm, readFile: fs.readFile, writeFile: fs.writeFile, unlink: fs.unlink }
  // The API tolerates absent PDF metadata; these bytes are only copy-integrity fixtures.
  const bytes = name => Buffer.from('%PDF-1.4\nSynthetic rollback ' + name + '\n%%EOF\n')
  const preserve = async () => {
    const saved = JSON.parse(await fs.readFile(path.join(root, 'healthy.json'), 'utf8'))
    assert.equal(await fs.readFile(store.INDEX_FILE, 'utf8'), saved.index)
    assert.equal(await fs.readFile(store.paperFile(saved.meta.id, 'meta.json'), 'utf8'), saved.raw)
    assert.deepEqual(await fs.readFile(saved.meta.srcPath), bytes('B'))
    assert.deepEqual(await fs.readFile(a), bytes('A'))
    assert.deepEqual(await fs.readFile(b), bytes('B'))
    return saved.meta
  }
  async function recover() {
    const before = JSON.parse(await fs.readFile(path.join(root, 'healthy.json'), 'utf8'))
    const papers = await store.listPapers()
    assert.ok(papers.some(p => p.id === before.meta.id))
    assert.equal(await fs.readFile(store.paperFile(before.meta.id, 'meta.json'), 'utf8'), before.raw)
    if (papers.length === 1) assert.equal(await fs.readFile(store.INDEX_FILE, 'utf8'), before.index)
    const result = await api['library.importPath']({ path: a, storage: 'copy' })
    assert.deepEqual(await fs.readFile(result.meta.srcPath), bytes('A'))
    assert.equal((await store.listPapers()).length, 2)
    assert.equal((await api['library.importPath']({ path: a, storage: 'copy' })).meta.id, result.meta.id)
    assert.deepEqual(await fs.readFile(before.meta.srcPath), bytes('B'))
    assert.deepEqual(await fs.readFile(a), bytes('A'))
    assert.deepEqual(await fs.readFile(b), bytes('B'))
    await assert.rejects(fs.stat(journal), { code: 'ENOENT' })
    assert.deepEqual(await fs.readdir(path.join(root, '.imports')), [])
  }
  try {
    if (phase !== 'inject') { await recover(); return }
    await store.setConfig({ storage: 'copy', database: { driver: 'json' }, obsidian: { enabled: false } })
    await fs.writeFile(a, bytes('A')); await fs.writeFile(b, bytes('B'))
    const healthy = (await api['library.importPath']({ path: b, storage: 'copy' })).meta
    await fs.writeFile(path.join(root, 'healthy.json'), JSON.stringify({ meta: healthy,
      raw: await fs.readFile(store.paperFile(healthy.id, 'meta.json'), 'utf8'), index: await fs.readFile(store.INDEX_FILE, 'utf8') }))
    let indexFault = 0, partialFault = 0, exitReached = false
    const stop = () => { exitReached = true; process.exit(77) }
    const fail = label => { throw Object.assign(new Error('SYNTHETIC_ROLLBACK_' + label), { code: 'EACCES' }) }
    fs.rename = async (from, to, ...args) => {
      if (to === store.INDEX_FILE && !indexFault++) fail('INDEX')
      if (indexFault && to === journal && scenario === 'rename') fail('RENAME')
      const value = await original.rename(from, to, ...args)
      if (indexFault && to === journal && scenario === 'exit-intent') stop()
      return value
    }
    fs.writeFile = async (file, ...args) => {
      if (indexFault && scenario === 'write' && String(file).startsWith(journal + '.tmp-')) fail('WRITE')
      return original.writeFile(file, ...args)
    }
    fs.rm = async (file, ...args) => {
      if (indexFault && path.dirname(String(file)) === store.PAPERS_DIR) {
        partialFault++
        await original.unlink(path.join(file, 'meta.json'))
        if (scenario === 'exit-partial') stop()
        if (['exit-removed', 'exit-stage'].includes(scenario)) {
          await original.rm(file, ...args)
          if (scenario === 'exit-removed') stop()
          return
        }
        fail('PARTIAL')
      }
      const value = await original.rm(file, ...args)
      if (indexFault && scenario === 'exit-stage') stop()
      return value
    }
    await assert.rejects(api['library.importPath']({ path: a, storage: 'copy' }), /入库失败且恢复未完成/)
    Object.assign(fs, original)
    assert.equal(exitReached, false)
    assert.equal(indexFault, 1); assert.equal(partialFault, ['write', 'rename'].includes(scenario) ? 0 : 1)
    await preserve()
    const pending = JSON.parse(await fs.readFile(journal, 'utf8'))
    const target = store.paperDir(pending.id), savedJournal = await fs.readFile(journal)
    if (!['write', 'rename'].includes(scenario)) await assert.rejects(fs.stat(path.join(target, 'meta.json')), { code: 'ENOENT' })
    if (['read', 'meta-read', 'write', 'rename', 'stage', 'unlink'].includes(scenario)) {
      // Retry must reject real recovery I/O failures, preserve the journal and permit a later cold retry.
      if (scenario === 'read') fs.readFile = async (file, ...args) => { if (file === store.INDEX_FILE) fail('READ'); return original.readFile(file, ...args) }
      if (scenario === 'meta-read') fs.readFile = async (file, ...args) => { if (file === path.join(target, 'meta.json')) fail('META_READ'); return original.readFile(file, ...args) }
      if (scenario === 'unlink') fs.unlink = async file => { if (file === journal) fail('UNLINK'); return original.unlink(file) }
      if (scenario === 'stage') fs.rm = async (file, ...args) => { if (path.basename(String(file)) === pending.stage) fail('STAGE'); return original.rm(file, ...args) }
      if (['write', 'rename'].includes(scenario)) {
        // The failed identity checkpoint must leave the verified metadata intact.
        assert.deepEqual(JSON.parse(await fs.readFile(path.join(target, 'meta.json'), 'utf8')), pending.record)
        if (scenario === 'write') fs.writeFile = async (file, ...args) => { if (String(file).startsWith(journal + '.tmp-')) fail('WRITE'); return original.writeFile(file, ...args) }
        else fs.rename = async (from, to, ...args) => { if (to === journal) fail('RENAME'); return original.rename(from, to, ...args) }
      }
      const retained = await original.readFile(journal)
      await assert.rejects(store.listPapers(), /SYNTHETIC_ROLLBACK_/)
      Object.assign(fs, original)
      assert.deepEqual(await fs.readFile(journal), retained)
      if (['write', 'rename'].includes(scenario)) assert.deepEqual(JSON.parse(await fs.readFile(path.join(target, 'meta.json'), 'utf8')), pending.record)
      await preserve()
    }
    if (['conflict', 'unknown', 'symlink'].includes(scenario)) {
      const holding = path.join(root, 'held-original')
      if (scenario === 'unknown') { delete pending.rollback; await fs.writeFile(journal, JSON.stringify(pending)) }
      else {
        await fs.rename(target, holding)
        if (scenario === 'symlink') await fs.symlink(holding, target, process.platform === 'win32' ? 'junction' : 'dir')
        else { await fs.mkdir(target); await fs.writeFile(path.join(target, 'user.txt'), 'retain foreign directory') }
      }
      await assert.rejects(store.listPapers(), /身份|普通目录/)
      await preserve()
      if (scenario !== 'unknown') {
        if (scenario === 'conflict') assert.equal(await fs.readFile(path.join(target, 'user.txt'), 'utf8'), 'retain foreign directory')
        await fs.rm(target, { recursive: true, force: true })
        await fs.rename(holding, target)
      }
      await fs.writeFile(journal, savedJournal)
    }
    if (scenario === 'warm') await recover()
    console.log('preserved healthy ID/index/source bytes; recovery remains retryable')
  } finally { Object.assign(fs, original); await store.closeDb() }
}

if (process.argv[1] === self) await worker(process.argv[2], process.argv[3])
