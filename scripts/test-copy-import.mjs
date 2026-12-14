import assert from 'node:assert/strict'
import { promises as fs } from 'node:fs'
import { spawnSync } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { childEnvironment } from './loop/env.mjs'
import { checkCopyRollback } from './fixtures/copy-rollback.mjs'

const cold = process.argv[2] === '--cold'
const interrupt = process.argv[2] === '--interrupt'
const root = cold || interrupt ? process.env.DSH_PAPER_WORKBENCH_DATA : await fs.mkdtemp(path.join(os.tmpdir(), 'pb-copy-import-'))
process.env.DSH_PAPER_WORKBENCH_DATA = root
const store = await import('../lib/store.js')
const { createApi } = await import('../lib/index.js')
const api = createApi()
let passed = 0, failed = 0
async function check(name, run) {
  try { await run(); passed++; console.log('PASS ' + name) }
  catch (error) { failed++; console.error('FAIL ' + name, error) }
}
function pdf(label) {
  const stream = `BT /F1 14 Tf 40 720 Td (Synthetic independent study ${label} with readable text.) Tj ET`
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`]
  let text = '%PDF-1.4\n'; const offsets = [0]
  for (const [i, object] of objects.entries()) { offsets.push(Buffer.byteLength(text)); text += `${i + 1} 0 obj\n${object}\nendobj\n` }
  const at = Buffer.byteLength(text)
  text += `xref\n0 ${offsets.length}\n0000000000 65535 f \n` + offsets.slice(1).map(n => String(n).padStart(10, '0') + ' 00000 n \n').join('')
  return Buffer.from(text + `trailer\n<< /Root 1 0 R /Size ${offsets.length} >>\nstartxref\n${at}\n%%EOF\n`)
}
async function verifyCopies(papers) {
  const index = JSON.parse(await fs.readFile(store.INDEX_FILE, 'utf8')).papers
  for (const meta of papers) {
    assert.deepEqual(await store.getMeta(meta.id), index.find(p => p.id === meta.id))
    assert.equal(meta.srcPath, store.paperFile(meta.id, 'paper.pdf'))
    const source = await fs.readFile(meta.originPath)
    assert.ok(source.length)
    assert.deepEqual(await fs.readFile(meta.srcPath), source)
    assert.deepEqual((await fs.readdir(store.paperDir(meta.id))).sort(), ['meta.json', 'paper.pdf'])
  }
}
function restart(dir, imported, before, data = root) {
  const env = { ...childEnvironment({}), DSH_PAPER_WORKBENCH_DATA: data, PYTHONUTF8: '1', PB_FORCE_SYNTH_SAMPLE: '1', PADDLE_OCR_TOKEN: '' }
  const child = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--cold', dir, String(imported), JSON.stringify(before)], { env, encoding: 'utf8', timeout: 60000, windowsHide: true })
  assert.equal(child.status, 0, child.stdout + child.stderr)
  console.log(child.stdout.trim())
}
try {
  if (cold) {
    const before = await store.listPapers()
    assert.deepEqual(before.map(p => p.id).sort(), JSON.parse(process.argv[5]).sort())
    const result = await api['library.importDir']({ dir: process.argv[3], storage: 'copy' })
    assert.equal(result.imported.length, Number(process.argv[4]))
    await verifyCopies(await store.listPapers())
    const again = await api['library.importDir']({ dir: process.argv[3], storage: 'copy' })
    assert.equal(again.imported.length, 0)
    assert.equal(again.skipped.length, 2)
    console.log('COLD verified independent PID, count, identities, exact bytes, metadata/index, cleanup and duplicate retry')
  } else if (interrupt) {
    await store.setConfig({ storage: 'copy', database: { driver: 'json' }, obsidian: { enabled: false } })
    const dir = path.join(root, 'inputs'); await fs.mkdir(dir)
    const a = path.join(dir, 'A.pdf'), b = path.join(dir, 'B.pdf')
    await fs.writeFile(a, pdf('crash A')); await fs.writeFile(b, pdf('crash B'))
    await api['library.importPath']({ path: b, storage: 'copy' })
    await fs.writeFile(path.join(root, 'before.json'), JSON.stringify((await store.listPapers()).map(p => p.id)))
    const point = process.argv[3], rename = fs.rename, copy = fs.copyFile
    fs.copyFile = async (...args) => { await copy(...args); if (point === 'copy') process.exit(77) }
    fs.rename = async (from, to, ...args) => {
      await rename(from, to, ...args)
      if ((point === 'journal' && String(to).endsWith('.paper-add.json')) ||
        (point === 'pdf' && String(to).endsWith('paper.pdf')) ||
        (point === 'metadata' && String(to).endsWith('meta.json')) ||
        (point === 'directory' && path.dirname(String(to)) === store.PAPERS_DIR) ||
        (point === 'index' && to === store.INDEX_FILE)) process.exit(77)
    }
    await api['library.importPath']({ path: a, storage: 'copy' })
    assert.fail('interruption boundary was not reached')
  } else {
    await checkCopyRollback(check)
    await store.setConfig({ storage: 'copy', database: { driver: 'json' }, obsidian: { enabled: false } })
    const original = { copyFile: fs.copyFile, rename: fs.rename, writeFile: fs.writeFile, rm: fs.rm }
    for (const point of ['journal', 'copy', 'pdf', 'metadata', 'directory', 'index']) await check(`abrupt process exit after ${point}: first cold read recovers and retry completes`, async () => {
      const data = path.join(root, 'crash-' + point)
      const env = { ...childEnvironment({}), DSH_PAPER_WORKBENCH_DATA: data, PYTHONUTF8: '1', PB_FORCE_SYNTH_SAMPLE: '1', PADDLE_OCR_TOKEN: '' }
      const child = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--interrupt', point], { env, encoding: 'utf8', timeout: 60000, windowsHide: true })
      assert.equal(child.status, 77, child.stdout + child.stderr)
      const before = JSON.parse(await fs.readFile(path.join(data, 'before.json'), 'utf8'))
      const pending = JSON.parse(await fs.readFile(path.join(data, '.paper-add.json'), 'utf8'))
      if (point === 'index') before.push(pending.id)
      restart(path.join(data, 'inputs'), point === 'index' ? 0 : 1, before, data)
      await assert.rejects(fs.stat(path.join(data, '.paper-add.json')), { code: 'ENOENT' })
      assert.deepEqual(await fs.readdir(path.join(data, '.imports')).catch(error => error.code === 'ENOENT' ? [] : Promise.reject(error)), [])
    })
    await check('empty and missing directories leave an empty library', async () => {
      const dir = path.join(root, 'empty'); await fs.mkdir(dir)
      assert.equal((await api['library.importDir']({ dir })).scanned, 0)
      await assert.rejects(api['library.importDir']({ dir: dir + '-missing' }), /目录不存在/)
      assert.deepEqual(await store.listPapers(), [])
    })
    for (const fault of ['copy', 'rename', 'meta-write', 'meta-rename', 'index-write', 'index-rename', 'directory-rename', 'rollback']) {
      for (const retry of ['warm', 'cold']) await check(`${fault}: batch continues, no false record, ${retry} retry preserves neighbor`, async () => {
        const label = fault + '-' + retry
        const dir = path.join(root, label); await fs.mkdir(dir)
        const a = path.join(dir, 'A.pdf'), b = path.join(dir, 'B.pdf')
        await fs.writeFile(a, pdf(label + ' A')); await fs.writeFile(b, pdf(label + ' B'))
        const before = await store.listPapers()
        let injected = 0, cleanupFault = 0
        const trip = () => { injected++; throw Object.assign(new Error('SYNTHETIC_' + fault), { code: 'ENOSPC' }) }
        fs.copyFile = async (from, to, ...args) => {
          if (!injected && (fault === 'copy') && from === a && String(to).endsWith('paper.pdf.tmp')) trip()
          return original.copyFile(from, to, ...args)
        }
        fs.writeFile = async (file, ...args) => {
          if (!injected && ((fault === 'meta-write' && String(file).includes('meta.json.tmp-')) ||
            (['index-write', 'rollback'].includes(fault) && String(file).startsWith(store.INDEX_FILE + '.tmp-')))) trip()
          return original.writeFile(file, ...args)
        }
        fs.rename = async (from, to, ...args) => {
          if (!injected && ((fault === 'rename' && String(to).endsWith('paper.pdf')) ||
            (fault === 'meta-rename' && String(to).endsWith('meta.json')) ||
            (fault === 'index-rename' && to === store.INDEX_FILE) ||
            (fault === 'directory-rename' && path.dirname(String(to)) === store.PAPERS_DIR))) trip()
          return original.rename(from, to, ...args)
        }
        fs.rm = async (file, ...args) => {
          if (fault === 'rollback' && injected && cleanupFault++ === 0) throw Object.assign(new Error('SYNTHETIC_ROLLBACK_EACCES'), { code: 'EACCES' })
          return original.rm(file, ...args)
        }
        let result
        try { result = await api['library.importDir']({ dir, storage: 'copy' }) }
        finally { Object.assign(fs, original) }
        assert.equal(injected, 1)
        assert.equal(result.imported.length, 1)
        assert.equal(result.skipped.length, 1)
        const first = await store.listPapers()
        assert.equal(first.length, before.length + 1)
        const neighbor = result.imported[0]
        assert.equal(neighbor.originPath, b)
        await verifyCopies(first)
        if (retry === 'cold') restart(dir, 1, first.map(p => p.id))
        else {
          const again = await api['library.importDir']({ dir, storage: 'copy' })
          assert.equal(again.imported.length, 1); assert.equal(again.skipped.length, 1)
          assert.equal(again.imported[0].originPath, a)
        }
        const after = await store.listPapers()
        assert.equal(after.length, before.length + 2)
        assert.deepEqual(after.find(p => p.id === neighbor.id), neighbor)
        assert.deepEqual(await fs.readFile(a), pdf(label + ' A'))
        assert.deepEqual(await fs.readFile(b), pdf(label + ' B'))
        await verifyCopies(after)
        assert.deepEqual(await fs.readdir(path.join(root, '.imports')), [])
        restart(dir, 0, after.map(p => p.id))
      })
    }
    await check('normal copy/link, same path and equal content deduplicate without overwriting source', async () => {
      const source = path.join(root, 'healthy.pdf'); await fs.writeFile(source, pdf('healthy'))
      const first = await api['library.importPath']({ path: source, storage: 'copy' })
      const same = await api['library.importPath']({ path: source, storage: 'copy' })
      assert.equal(same.existed, true); assert.equal(same.meta.id, first.meta.id)
      const renamed = path.join(root, 'renamed.pdf'); await fs.copyFile(source, renamed)
      const duplicate = await api['library.importPath']({ path: renamed, storage: 'copy' })
      assert.equal(duplicate.existed, true); assert.equal(duplicate.meta.id, first.meta.id)
      const linked = path.join(root, 'linked.pdf'); await fs.writeFile(linked, pdf('linked'))
      const link = await api['library.importPath']({ path: linked, storage: 'link' })
      assert.equal(link.meta.srcPath, linked)
      await assert.rejects(fs.stat(store.paperFile(link.meta.id, 'paper.pdf')), { code: 'ENOENT' })
      const again = await api['library.importPath']({ path: linked, storage: 'link' })
      assert.equal(again.meta.id, link.meta.id)
      assert.deepEqual(await fs.readFile(linked), pdf('linked'))
    })
    await check('empty copy input fails without a published record; unrelated existing directory is preserved', async () => {
      const file = path.join(root, 'zero.pdf'); await fs.writeFile(file, '')
      const before = await store.listPapers()
      await assert.rejects(api['library.importPath']({ path: file, storage: 'copy' }), /副本为空/)
      assert.deepEqual(await store.listPapers(), before)
      const dir = store.paperDir('reserved'); await fs.mkdir(dir); await fs.writeFile(path.join(dir, 'user.txt'), 'retain')
      await assert.rejects(store.addPaper({ id: 'reserved', title: 'different', storage: 'copy' }, { copyFrom: file }), /目录已存在/)
      assert.equal(await fs.readFile(path.join(dir, 'user.txt'), 'utf8'), 'retain')
    })
    await check('parallel copy callers publish one complete record and preserve legacy missing-copy identity', async () => {
      const file = path.join(root, 'parallel.pdf'); await fs.writeFile(file, pdf('parallel'))
      const before = await store.listPapers()
      const results = await Promise.all(Array.from({ length: 4 }, () => api['library.importPath']({ path: file, storage: 'copy' })))
      assert.equal(results.filter(result => !result.existed).length, 1)
      assert.equal(new Set(results.map(result => result.meta.id)).size, 1)
      assert.equal((await store.listPapers()).length, before.length + 1)
      await verifyCopies([results[0].meta])
      const legacyFile = path.join(root, 'legacy.pdf'); await fs.writeFile(legacyFile, pdf('legacy'))
      const legacy = await store.addPaper({ id: 'legacy-copy', title: 'legacy', srcPath: legacyFile, storage: 'copy' })
      const raw = await fs.readFile(store.paperFile(legacy.meta.id, 'meta.json'))
      const again = await api['library.importPath']({ path: legacyFile, storage: 'copy' })
      assert.equal(again.existed, true); assert.equal(again.meta.id, legacy.meta.id)
      assert.deepEqual(await fs.readFile(store.paperFile(legacy.meta.id, 'meta.json')), raw)
      await assert.rejects(fs.stat(store.paperFile(legacy.meta.id, 'paper.pdf')), { code: 'ENOENT' })
      assert.deepEqual(await fs.readFile(legacyFile), pdf('legacy'))
    })
  }
} finally {
  await store.closeDb()
  if (!cold && !interrupt) {
    const rel = path.relative(os.tmpdir(), root)
    assert.ok(rel && !rel.startsWith('..') && !path.isAbsolute(rel))
    await fs.rm(root, { recursive: true, force: true })
  }
}
console.log(`PASS ${passed} / FAIL ${failed}`)
process.exitCode = failed ? 1 : 0
