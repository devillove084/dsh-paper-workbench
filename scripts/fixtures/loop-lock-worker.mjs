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
  console.log(JSON.stringify(readState(dir)))
} else if (mode === 'hold') {
  withLock(dir, () => { signal('held'); wait('release') })
  console.log(JSON.stringify({ ok: true }))
} else {
  if (mode === 'race' || mode === 'gate-race') {
    const read = fs.readFileSync.bind(fs)
    const unlink = fs.unlinkSync.bind(fs)
    const mkdir = fs.mkdirSync.bind(fs)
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
  console.log(JSON.stringify({ ...result, blocked }))
}
