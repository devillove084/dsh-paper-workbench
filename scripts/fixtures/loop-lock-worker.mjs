// Real process fixture: coordinate filesystem calls, never replace the lock implementation.
import fs from 'node:fs'
import path from 'node:path'
import { claimIssue, readState, withLock } from '../loop/v4.mjs'

const [dir, mode, role = 'A', issue = '41'] = process.argv.slice(2)
const marker = name => path.join(dir, name)
const signal = name => fs.writeFileSync(marker(name), '')
const pause = () => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5)
function wait(name) {
  const until = Date.now() + 10000
  while (!fs.existsSync(marker(name))) {
    if (Date.now() > until) throw new Error(`Timeout waiting for ${name}`)
    pause()
  }
}
if (mode === 'read') {
  console.log(JSON.stringify({ ...readState(dir), readerPid: process.pid }))
} else if (mode === 'hold') {
  withLock(dir, () => { signal('held'); wait('release') })
  console.log(JSON.stringify({ ok: true }))
} else {
  if (mode === 'reclaimer-race' || mode === 'empty-race') {
    const read = fs.readdirSync.bind(fs), rename = fs.renameSync.bind(fs), rmdir = fs.rmdirSync.bind(fs)
    let first = true
    if (mode === 'empty-race' && role === 'A') wait('B-empty')
    fs.readdirSync = (file, ...args) => {
      const result = read(file, ...args)
      if (mode === 'reclaimer-race' && file === marker('lock.json.recovery') && first) {
        first = false
        signal(`${role}-dead`)
        wait(`${role === 'A' ? 'B' : 'A'}-dead`)
        if (role === 'B') wait('A-recovering')
      }
      return result
    }
    fs.rmdirSync = (file, ...args) => {
      if (mode === 'empty-race' && role === 'B' && file === marker('lock.json.recovery') && first) {
        first = false; signal('B-empty'); wait('A-recovering')
      }
      return rmdir(file, ...args)
    }
    fs.renameSync = (file, target, ...args) => {
      const result = rename(file, target, ...args)
      if (role === 'A' && target === marker('lock.json.recovery')) {
        signal('A-recovering'); wait('B-attempted')
      }
      return result
    }
  }
  if (mode === 'interrupt') {
    const phase = role
    const stop = () => { signal('held'); wait('release') }
    for (const method of ['mkdirSync', 'writeFileSync', 'renameSync', 'linkSync', 'unlinkSync', 'rmdirSync']) {
      const original = fs[method].bind(fs)
      fs[method] = (file, ...args) => {
        const result = original(file, ...args)
        const target = String(file)
        if ((phase === 'prepare' && method === 'mkdirSync' && target.startsWith(marker('lock.json.recovery.')))
          || (phase === 'gate' && ((method === 'renameSync' && args[0] === marker('lock.json.recovery'))
            || (method === 'mkdirSync' && file === marker('lock.json.recovery'))))
          || (phase === 'unlink' && method === 'unlinkSync' && file === marker('lock.json'))
          || (phase === 'publish' && method === 'linkSync' && args[0] === marker('lock.json'))
          || (phase === 'empty-gate' && method === 'unlinkSync' && path.dirname(target) === marker('lock.json.recovery'))
          || (phase === 'release-gate' && method === 'rmdirSync' && file === marker('lock.json.recovery'))
          || (phase === 'commit' && method === 'renameSync' && args[0] === marker('state.json')))
          stop()
        return result
      }
    }
  }
  if (mode === 'race' || mode === 'gate-race') {
    const read = fs.readFileSync.bind(fs)
    const unlink = fs.unlinkSync.bind(fs)
    const mkdir = fs.mkdirSync.bind(fs)
    const rename = fs.renameSync.bind(fs)
    let first = true
    fs.readFileSync = (file, ...args) => {
      const value = read(file, ...args)
      if (file === marker('lock.json') && first) {
        first = false
        signal(`${role}-read-stale`)
        wait(`${role === 'A' ? 'B' : 'A'}-read-stale`)
        if (role === 'B') wait(mode === 'gate-race' ? 'A-recovering' : 'A-entered')
      }
      if (file === marker('state.json') && role === 'A' && !fs.existsSync(marker('A-entered'))) {
        signal('A-entered')
        wait('B-attempted')
      }
      return value
    }
    fs.mkdirSync = (file, ...args) => {
      const result = mkdir(file, ...args)
      if (mode === 'gate-race' && role === 'A' && file === marker('lock.json.recovery')) {
        signal('A-recovering')
        wait('B-attempted')
      }
      return result
    }
    fs.renameSync = (file, target, ...args) => {
      const result = rename(file, target, ...args)
      if (mode === 'gate-race' && role === 'A' && target === marker('lock.json.recovery')) {
        signal('A-recovering')
        wait('B-attempted')
      }
      return result
    }
    fs.unlinkSync = (file, ...args) => {
      if (file === marker('lock.json') && role === 'B' && fs.existsSync(marker('A-entered'))) {
        const owner = JSON.parse(read(file, 'utf8'))
        if (owner.pid !== process.pid) signal('replacement-removed')
      }
      return unlink(file, ...args)
    }
  }
  let result, blocked = 0
  const until = Date.now() + 10000
  while (!result) {
    try {
      result = claimIssue(dir, { issue: Number(issue), roundId: `round-${role}` })
    } catch (err) {
      if (/already claimed/.test(err.message)) {
        result = { ok: false, error: err.message }
      } else if (/locked|recovery in progress|Failed to acquire/.test(err.message) && Date.now() < until) {
        blocked++
        if (role === 'B') signal('B-attempted')
        pause()
      } else throw err
    }
    if (role === 'B') signal('B-attempted')
  }
  if (role === 'A') signal('A-committed')
  console.log(JSON.stringify({ ...result, blocked, pid: process.pid }))
}
