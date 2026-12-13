import assert from 'node:assert/strict'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { childEnvironment } from './loop/env.mjs'

const script = fileURLToPath(import.meta.url)
const cold = process.argv[2] === '--cold'
const data = cold ? process.env.DSH_PAPER_WORKBENCH_DATA : await fs.mkdtemp(path.join(os.tmpdir(), 'pb-download-'))
Object.assign(process.env, {
  DSH_PAPER_WORKBENCH_DATA: data, PYTHONUTF8: '1', PB_FORCE_SYNTH_SAMPLE: '1', PADDLE_OCR_TOKEN: '',
  PB_DB_ENGINE: 'json', PB_DB_PATH: path.join(data, 'workbench.json'),
})
const { downloadPdf } = await import('../lib/arxiv.js')
const store = await import('../lib/store.js')
const pdf = await import('../lib/pdf.js')
const { createApi } = await import('../lib/index.js')
const api = createApi()
const stats = { pass: 0, fail: 0 }
const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
async function check(name, fn) {
  try { await fn(); stats.pass++; console.log('PASS ' + name) }
  catch (error) { stats.fail++; console.error('FAIL ' + name + ': ' + error.message.split('\n')[0]) }
}

// Valid two-page synthetic PDF with xref/trailer; no user library or external service.
function makePdf(label = '') {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R 5 0 R] /Count 2 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 7 0 R >> >> /Contents 4 0 R >>', '',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 7 0 R >> >> /Contents 6 0 R >>', '',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  for (const [index, text] of [[3, 'Synthetic first page with readable reliability reference text for this regression.'], [5, 'Synthetic second page with independent reliability reference text for this regression.']]) {
    const stream = `BT /F1 12 Tf 40 720 Td (${text} ${label}) Tj ET\n`
    objects[index] = `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}endstream`
  }
  let out = '%PDF-1.7\n%synthetic\n'
  const offsets = [0]
  for (let i = 0; i < objects.length; i++) {
    offsets.push(Buffer.byteLength(out))
    out += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`
  }
  const xref = Buffer.byteLength(out)
  out += `xref\n0 ${offsets.length}\n0000000000 65535 f \n`
  for (const n of offsets.slice(1)) out += `${String(n).padStart(10, '0')} 00000 n \n`
  return Buffer.from(out + `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`)
}
let source = makePdf(cold ? process.argv[6] : '')
const originalOpen = fs.open
const originalRename = fs.rename
let server
try {
  if (cold) {
    const id = process.argv[3]
    const meta = await store.getMeta(id)
    assert.deepEqual(await fs.readFile(meta.srcPath), source)
    const retry = await api['search.import']({ item: { title: meta.title, doi: meta.doi, pdfUrl: process.argv[4] } })
    assert.equal(retry.meta.id, id)
    assert.equal(retry.existed, true)
    assert.equal((await store.listPapers()).length, Number(process.argv[5]))
    assert.deepEqual(await fs.readFile(retry.meta.srcPath), source)
    assert.equal((await pdf.info(retry.meta.srcPath)).pages, 2)
    assert.deepEqual(await fs.readdir(path.join(data, '.tmp')), [])
    console.log('COLD identity, deduplication, complete bytes, PDF pages and temporary cleanup verified')
  } else {
    await store.setConfig({ network: { mode: 'direct' }, storage: 'copy' })
    await fs.writeFile(path.join(data, 'source.pdf'), source)
    await fs.writeFile(path.join(data, 'neighbor.bin'), 'retained synthetic neighbor')
    await check('synthetic source is a real readable two-page PDF', async () => {
      assert.equal((await pdf.info(path.join(data, 'source.pdf'))).pages, 2)
    })
    server = http.createServer(async (req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Length': source.length })
      if (req.url === '/hold') {
        res.write(source.subarray(0, 64))
        const deadline = setTimeout(() => res.destroy(), 1400)
        res.on('close', () => clearTimeout(deadline))
        return
      }
      if (req.url === '/chunks') {
        for (let i = 0; i < source.length && !res.destroyed; i += 200) {
          res.write(source.subarray(i, i + 200))
          await pause(10)
        }
        res.end()
      } else res.end(source)
    })
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
    const base = `http://127.0.0.1:${server.address().port}`
    const dest = path.join(data, 'download.pdf')
    const old = Buffer.from('%PDF-existing target must survive incomplete downloads\n')

    function inject(mode, controller, target = dest) {
      const observed = { writes: [], handles: [], publications: 0, complete: true }
      fs.open = async function(file, ...args) {
        const handle = await originalOpen.call(this, file, ...args)
        if (!String(file).startsWith(data + path.sep) || !String(file).endsWith('.pdf.tmp')) return handle
        observed.handles.push(handle)
        const write = handle.write.bind(handle)
        const close = handle.close.bind(handle)
        handle.close = async () => {
          await close()
          if (mode === 'close') throw Object.assign(new Error('synthetic close EIO'), { code: 'EIO' })
          if (mode === 'close-cancel') controller.abort(new Error('synthetic cancellation'))
          if (mode === 'close-timeout') await pause(1100)
        }
        handle.write = async buffer => {
          if (target) assert.deepEqual(await fs.readFile(target), old, 'old target survives each partial write')
          const call = observed.writes.length
          if (mode === 'eio' && call === 1) throw Object.assign(new Error('synthetic write EIO'), { code: 'EIO' })
          if ((mode === 'zero' || mode === 'short-zero') && call > 2) throw new Error('fixture bounded a zero-progress loop')
          const zero = mode === 'zero' || (mode === 'short-zero' && call > 0)
          const short = mode === 'continuous' || mode === 'eio' || mode === 'short-zero' || (mode === 'once' && call === 0)
          const part = zero ? buffer.subarray(0, 0) : short ? buffer.subarray(0, 17) : buffer
          const written = await write(part)
          observed.writes.push({ requested: buffer.length, actual: written.bytesWritten })
          if (mode === 'late-timeout' && call === 0) await pause(1100)
          if (mode === 'late-cancel' && call === 0) controller.abort(new Error('synthetic cancellation'))
          return { ...written, buffer }
        }
        return handle
      }
      fs.rename = async function(from, to, ...args) {
        if (String(from).startsWith(data + path.sep) && String(from).endsWith('.pdf.tmp')) {
          if (mode === 'rename') throw Object.assign(new Error('synthetic rename EACCES'), { code: 'EACCES' })
          observed.complete &&= (await fs.readFile(from)).equals(source)
          if (target) assert.deepEqual(await fs.readFile(target), old)
          observed.publications++
        }
        return originalRename.call(this, from, to, ...args)
      }
      return observed
    }
    function restore() { fs.open = originalOpen; fs.rename = originalRename }
    const cases = [
      ['normal', '/single'], ['normal', '/chunks'], ['once', '/single'], ['once', '/chunks'],
      ['continuous', '/single'], ['continuous', '/chunks'], ['zero', '/single'], ['short-zero', '/single'],
      ['eio', '/chunks'], ['rename', '/single'], ['close', '/single'], ['timeout', '/hold'],
      ['cancel', '/hold'], ['late-cancel', '/single'], ['late-timeout', '/single'], ['preabort', '/single'],
      ['close-cancel', '/single'], ['close-timeout', '/single'],
    ]
    for (const [mode, route] of cases) await check(`download ${mode} ${route}: bytes, publication, cleanup, retry`, async () => {
      await fs.writeFile(dest, old)
      const controller = new AbortController()
      if (mode === 'preabort') controller.abort(new Error('synthetic cancellation'))
      const observed = inject(mode, controller)
      const timer = mode === 'cancel' ? setTimeout(() => controller.abort(new Error('synthetic cancellation')), 50) : null
      let value, error
      try { value = await downloadPdf(base + route, dest, { signal: controller.signal, timeoutMs: mode.includes('timeout') ? 1000 : 10000, networkConfig: { mode: 'direct' } }) }
      catch (err) { error = err }
      finally { clearTimeout(timer); restore() }
      assert.ok(observed.handles.every(handle => handle.fd === -1), 'every real file handle is closed')
      await assert.rejects(fs.stat(dest + '.tmp'), { code: 'ENOENT' })
      if (['normal', 'once', 'continuous'].includes(mode)) {
        assert.ifError(error)
        assert.equal(value.bytes, (await fs.stat(dest)).size)
        assert.equal(value.bytes, source.length)
        assert.deepEqual(await fs.readFile(dest), source)
        assert.equal(observed.publications, 1)
        assert.equal(observed.complete, true, 'only complete bytes may be published')
        if (mode !== 'normal') assert.ok(observed.writes.some(w => w.actual < w.requested))
        if (mode === 'continuous') assert.ok(observed.writes.filter(w => w.actual < w.requested).length > 2)
      } else {
        assert.match(error?.message || '', /下载失败/)
        if (mode.includes('zero')) assert.match(error.message, /写入.*(进展|字节)/)
        if (mode.includes('timeout')) assert.match(error.message, /超时/)
        if (mode.includes('cancel') || mode === 'preabort') assert.match(error.message, /cancellation|取消/)
        assert.equal(observed.publications, 0)
        assert.deepEqual(await fs.readFile(dest), old)
      }
      const retry = await downloadPdf(base + '/single', dest, { networkConfig: { mode: 'direct' } })
      assert.equal(retry.bytes, source.length)
      assert.deepEqual(await fs.readFile(dest), source)
      assert.equal((await pdf.info(dest)).pages, 2)
    })

    for (const mode of ['normal', 'once', 'continuous', 'zero', 'short-zero', 'eio', 'rename', 'cancel']) {
      await check(`public search.import ${mode}: warm/cold identity and complete copy`, async () => {
        source = makePdf(mode)
        const item = { title: 'Synthetic downloaded paper ' + mode, doi: '10.356/' + mode, pdfUrl: base + (mode === 'cancel' ? '/hold' : '/chunks') }
        const before = (await store.listPapers()).length
        const controller = new AbortController()
        const observed = inject(mode, controller, null)
        const timer = mode === 'cancel' ? setTimeout(() => controller.abort(new Error('synthetic cancellation')), 50) : null
        let imported, error
        try { imported = await api['search.import']({ item }, { signal: controller.signal }) }
        catch (err) { error = err }
        finally { clearTimeout(timer); restore() }
        assert.ok(observed.handles.every(handle => handle.fd === -1))
        assert.equal(observed.complete, true, 'public import never publishes incomplete bytes')
        assert.deepEqual(await fs.readdir(path.join(data, '.tmp')), [])
        if (['zero', 'short-zero', 'eio', 'rename', 'cancel'].includes(mode)) {
          assert.match(error?.message || '', /下载失败/)
          if (mode === 'cancel') assert.match(error.message, /cancellation|取消/)
          assert.equal((await store.listPapers()).length, before)
          imported = await api['search.import']({ item: { ...item, pdfUrl: base + '/single' } })
        } else assert.ifError(error)
        assert.equal(imported.existed, false)
        assert.deepEqual(await fs.readFile(imported.meta.srcPath), source)
        assert.equal(imported.meta.pageCount, 2)
        assert.equal(imported.meta.hasText, true)
        const retry = await api['search.import']({ item: { ...item, pdfUrl: base + '/single' } })
        assert.equal(retry.existed, true)
        assert.equal(retry.meta.id, imported.meta.id)
        assert.equal((await store.listPapers()).length, before + 1)
        assert.deepEqual(await fs.readFile(retry.meta.srcPath), source)
        await store.closeDb()
        pdf.shutdownWorker()
        const env = childEnvironment({}, [], process.env)
        for (const key of ['DSH_PAPER_WORKBENCH_DATA', 'PYTHONUTF8', 'PB_FORCE_SYNTH_SAMPLE', 'PADDLE_OCR_TOKEN', 'DSH_PAPER_PYTHON']) {
          if (process.env[key] !== undefined) env[key] = process.env[key]
        }
        const result = await new Promise((resolve, reject) => {
          const child = spawn(process.execPath, [script, '--cold', imported.meta.id, base + '/single', String(before + 1), mode], { env, windowsHide: true })
          let output = ''
          const deadline = setTimeout(() => { child.kill(); reject(new Error('cold process timeout')) }, 20000)
          child.stdout.on('data', chunk => { output += chunk })
          child.stderr.on('data', chunk => { output += chunk })
          child.on('error', reject)
          child.on('close', code => { clearTimeout(deadline); resolve({ code, output }) })
        })
        assert.equal(result.code, 0, result.output)
        assert.match(result.output, /COLD identity/)
      })
    }
    await check('source and neighboring synthetic file remain unchanged', async () => {
      assert.deepEqual(await fs.readFile(path.join(data, 'source.pdf')), makePdf())
      assert.equal(await fs.readFile(path.join(data, 'neighbor.bin'), 'utf8'), 'retained synthetic neighbor')
    })
    console.log(`PDF download: ${stats.pass} PASS / ${stats.fail} FAIL / 0 SKIP`)
    if (stats.fail) process.exitCode = 1
  }
} finally {
  fs.open = originalOpen; fs.rename = originalRename
  pdf.shutdownWorker()
  await store.closeDb()
  if (server) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)) }
  if (!cold) await fs.rm(data, { recursive: true, force: true })
}
