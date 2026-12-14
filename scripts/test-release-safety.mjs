#!/usr/bin/env node
// 仅使用临时 DSH_HOME、真实 tar 包和本地命令桩；绝不访问网络或真实文献库。
import assert from 'node:assert/strict'
import { createHash, generateKeyPairSync } from 'node:crypto'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync, rmSync, chmodSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn, spawnSync } from 'node:child_process'

// Native named lists declare their count; each row has a stable native ID.
const nativeList = (field, rows) => ({ total_count: rows.length, [field]: rows.map((row, i) => ({ id: i + 1, ...row })) })
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const temp = mkdtempSync(path.join(os.tmpdir(), 'pb-release-safety-'))
process.env.DSH_PAPER_WORKBENCH_DATA = path.join(temp, 'data')
const bashCandidates = process.platform === 'win32'
  ? [...String(spawnSync('where.exe', ['git'], { encoding: 'utf8' }).stdout || '').trim().split(/\r?\n/).map(p => path.resolve(path.dirname(p), '../bin/bash.exe')), 'C:/Program Files/Git/bin/bash.exe']
  : ['bash']
const bash = bashCandidates.find(bin => spawnSync(bin, ['-c', 'printf ok'], { encoding: 'utf8' }).stdout === 'ok')
assert.ok(bash, '回归需要可用的 Git Bash / bash')
const ps = ['pwsh', ...(process.platform === 'win32' ? ['powershell'] : [])].find(bin => spawnSync(bin, ['-NoProfile', '-Command', 'exit 0']).status === 0)
const slash = p => p.replace(/\\/g, '/')
const quote = p => `'${slash(p).replace(/'/g, `'\\''`)}'`
const shellPath = p => slash(p).replace(/^([A-Za-z]):\//, (_, drive) => `/${drive.toLowerCase()}/`)
const psQuote = p => `'${p.replace(/'/g, "''")}'`
let passed = 0
let failed = 0
function check(name, fn) {
  try { fn(); passed++; console.log(`PASS ${name}`) }
  catch (error) { failed++; console.error(`FAIL ${name}: ${error.message}`) }
}
function run(bin, args, cwd, env = {}) {
  const result = spawnSync(bin, args, { cwd, env: { ...process.env, ...env }, encoding: 'utf8', timeout: 30000 })
  if (result.error) throw result.error
  return { ...result, output: result.stdout + result.stderr }
}
function runAsync(bin, args, cwd, env = {}) {
  return new Promise((resolve, reject) => {
    let stdout = ''
    let stderr = ''
    const child = spawn(bin, args, { cwd, env: { ...process.env, ...env }, windowsHide: true })
    const timer = setTimeout(() => { try { child.kill() } catch {} }, 30000)
    child.stdout?.setEncoding('utf8')
    child.stderr?.setEncoding('utf8')
    child.stdout?.on('data', chunk => { stdout += chunk })
    child.stderr?.on('data', chunk => { stderr += chunk })
    child.on('error', err => { clearTimeout(timer); reject(err) })
    child.on('close', status => { clearTimeout(timer); resolve({ status, stdout, stderr, output: stdout + stderr }) })
  })
}
async function checkAsyncPool(items, concurrency = 4) {
  let idx = 0
  const results = new Array(items.length)
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (idx < items.length) {
      const i = idx++
      const { name, fn } = items[i]
      try { await fn(); results[i] = { ok: true, name } }
      catch (error) { results[i] = { ok: false, name, error } }
    }
  }))
  for (const r of results) {
    if (r.ok) { passed++; console.log(`PASS ${r.name}`) }
    else { failed++; console.error(`FAIL ${r.name}: ${r.error.message}`) }
  }
}
function executable(file, text) { writeFileSync(file, text); chmodSync(file, 0o755) }
function stub(bin, name, source) {
  const js = path.join(bin, `${name}.cjs`)
  writeFileSync(js, source)
  executable(path.join(bin, name), `#!/usr/bin/env bash\nexec node ${quote(js)} "$@"\n`)
}
function fixture(name, version = '1.2.3') {
  const dir = path.join(temp, name)
  const home = path.join(dir, 'dsh')
  const bin = path.join(dir, 'bin')
  mkdirSync(bin, { recursive: true })
  const pkg = path.join(home, 'profiles/desktop/package.json')
  mkdirSync(path.dirname(pkg), { recursive: true })
  writeFileSync(pkg, '{"name":"fixture-profile","private":true}\n')
  for (const dest of ['plugins/dsh-paper-workbench', 'profiles/desktop/node_modules/dsh-paper-workbench']) {
    mkdirSync(path.join(home, dest), { recursive: true })
    writeFileSync(path.join(home, dest, 'keep.txt'), '旧版本必须保留')
  }
  const src = path.join(dir, 'src/package')
  mkdirSync(src, { recursive: true })
  writeFileSync(path.join(src, 'package.json'), JSON.stringify({ name: 'dsh-paper-workbench', version }))
  writeFileSync(path.join(src, 'payload.txt'), 'fixture'.repeat(1000))
  // 随机数据避免小包被 PowerShell 安装器的最小下载长度检查误拒绝。
  writeFileSync(path.join(src, 'padding.bin'), Buffer.from(Array.from({ length: 2048 }, () => Math.random() * 256)))
  const archive = path.join(dir, 'fixture.tgz')
  const tar = run(bash, ['-c', 'tar -czf fixture.tgz -C src package'], dir)
  assert.equal(tar.status, 0, tar.output)
  const log = path.join(dir, 'commands.jsonl')
  const env = { PB_FIXTURE: archive, PB_LOG: log, PB_MODE: 'ok', DSH_HOME: home, DSH_PAPER_WORKBENCH_DATA: path.join(dir, 'data'), NPM_CONFIG_USERCONFIG: path.join(dir, 'npmrc'), npm_config_userconfig: path.join(dir, 'npmrc') }
  stub(bin, 'curl', `const fs=require('node:fs'); const a=process.argv.slice(2); const u=a.at(-1); fs.appendFileSync(process.env.PB_LOG,JSON.stringify(a)+'\\n'); if(u.includes('/releases/latest')) { console.log(JSON.stringify({tag_name:'v1.2.3'})); process.exit(0) } if(process.env.PB_MODE==='missing'&&!u.includes('/heads/main')) process.exit(22); fs.copyFileSync(process.env.PB_FIXTURE,a[a.indexOf('-o')+1]);`)
  stub(bin, 'dsh', `require('node:fs').appendFileSync(process.env.PB_LOG,'"DSH CLI SHOULD NOT RUN"\\n'); process.exit(0)`)
  return { dir, home, bin, pkg, archive, log, env, original: readFileSync(pkg, 'utf8') }
}
function unchanged(f) {
  assert.equal(readFileSync(f.pkg, 'utf8'), f.original, '拒绝安装时 profile 必须保持原样')
  for (const dest of ['plugins/dsh-paper-workbench', 'profiles/desktop/node_modules/dsh-paper-workbench']) {
    assert.equal(readFileSync(path.join(f.home, dest, 'keep.txt'), 'utf8'), '旧版本必须保留')
  }
}
async function installAsync(kind, f, { version = 'v1.2.3', mode = 'ok', profile = 'desktop' } = {}) {
  const env = { ...f.env, PB_MODE: mode }
  if (kind === 'bash') {
    const args = [path.join(root, 'scripts/install.sh'), '--dsh-home', slash(f.home), '--profile', profile, '--skip-py-install', ...(version ? ['--version', version] : [])]
    return runAsync(bash, ['-c', `export PATH=${quote(shellPath(f.bin))}:$PATH; [ "$(command -v curl)" = ${quote(shellPath(path.join(f.bin, 'curl')))} ] || exit 97; exec bash "$@"`, 'fixture', ...args], root, env)
  }
  const wrapper = path.join(f.dir, 'invoke.ps1')
  writeFileSync(wrapper, `$ErrorActionPreference='Stop'; [Console]::OutputEncoding=[System.Text.UTF8Encoding]::new($false)\nfunction Invoke-RestMethod { @{tag_name='v1.2.3'} }\nfunction Invoke-WebRequest { param($Uri,$OutFile,$Headers,[switch]$UseBasicParsing,$TimeoutSec) Add-Content -LiteralPath $env:PB_LOG -Value $Uri; if ($env:PB_MODE -eq 'missing' -and $Uri -notlike '*/heads/main') { throw 'fixture download unavailable' }; Copy-Item -LiteralPath $env:PB_FIXTURE -Destination $OutFile }\nfunction dsh { Add-Content -LiteralPath $env:PB_LOG -Value 'DSH CLI SHOULD NOT RUN'; $global:LASTEXITCODE=0 }\n& ${psQuote(path.join(root, 'scripts/install.ps1'))} -DshHome ${psQuote(f.home)} -Profile ${profile} -SkipPyInstall ${version ? `-Version ${psQuote(version)}` : ''}\nexit $LASTEXITCODE\n`)
  return runAsync(ps, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', wrapper], root, env)
}

// Public Bash CLI: local substitutes stop downloads and staging even on RED.
async function argumentCaseAsync(name, args, expectedStatus, expectedOutput = null) {
  const dir = mkdtempSync(path.join(temp, 'arguments-'))
  const bin = path.join(dir, 'bin')
  const home = path.join(dir, 'user')
  const dshHome = path.join(home, '.dsh')
  const explicitHome = path.join(dir, 'explicit dsh')
  const stage = path.join(dir, 'stage')
  const log = path.join(dir, 'commands.log')
  for (const base of [dshHome, explicitHome]) {
    for (const profile of ['desktop', 'web']) {
      const dest = path.join(base, 'profiles', profile)
      mkdirSync(dest, { recursive: true })
      writeFileSync(path.join(dest, 'package.json'), '{"private":true,"dependencies":{}}\n')
      writeFileSync(path.join(dest, 'pnpm-workspace.yaml'), 'packages:\n  - .\n')
    }
  }
  mkdirSync(bin); mkdirSync(stage)
  for (const command of ['curl', 'wget', 'dsh', 'tar', 'mktemp']) {
    executable(path.join(bin, command), `#!/usr/bin/env bash\nprintf '%s\\n' ${quote(command)} >> "$PB_LOG"\nexit 22\n`)
  }
  for (const command of ['python', 'python3']) {
    executable(path.join(bin, command), `#!/usr/bin/env bash\nprintf '%s\\n' ${quote(command)} >> "$PB_LOG"\nprintf '1.26.0|3.12.0\\n'\n`)
  }
  executable(path.join(bin, 'node'), `#!/usr/bin/env bash\nprintf 'node\\n' >> "$PB_LOG"\nexec ${quote(process.execPath)} "$@"\n`)
  function snapshot(base) {
    return readdirSync(base, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).flatMap(entry => {
      const file = path.join(base, entry.name)
      return entry.isDirectory()
        ? [[entry.name + '/'], ...snapshot(file).map(row => [entry.name + '/' + row[0], ...row.slice(1)])]
        : [[entry.name, createHash('sha256').update(readFileSync(file)).digest('hex')]]
    })
  }
  const before = [snapshot(home), snapshot(explicitHome), snapshot(stage)]
  const argv = args.map(arg => arg.replace('<home>', explicitHome))
  const res = await runAsync(bash, ['-c', `export PATH=${quote(shellPath(bin))}:$PATH; for command in curl wget dsh tar mktemp node python python3; do [ "$(command -v "$command")" = ${quote(shellPath(bin))}/"$command" ] || exit 97; done; exec bash ${quote(path.join(root, 'scripts/install.sh'))} "$@"`, 'installer-test', ...argv], root, {
    HOME: home, USERPROFILE: home, DSH_HOME: dshHome, TMPDIR: shellPath(stage), PB_LOG: log,
  })
  const commands = existsSync(log) ? readFileSync(log, 'utf8').trim().split(/\r?\n/).filter(Boolean) : []
  const unchanged = JSON.stringify(before) === JSON.stringify([snapshot(home), snapshot(explicitHome), snapshot(stage)])
  console.log(`BASH_ARGS ${JSON.stringify({ name, args: argv, status: res.status, stdout: res.stdout, stderr: res.stderr, commands, unchanged })}`)
  assert.ok(unchanged, 'HOME / explicit DSH_HOME / staging directory changed')
  assert.deepEqual(commands.filter(command => !['node', 'python', 'python3'].includes(command)), [], 'download / install / staging command invoked')
  assert.equal(res.status, expectedStatus, `${res.stdout}\n${res.stderr}`)
  if (expectedStatus === 2) {
    assert.deepEqual(commands, [], 'invalid arguments must fail before environment probes')
    assert.match(res.stderr, /\[error\].*需要指定/)
    assert.equal(res.stdout, '')
  } else {
    assert.match(res.stdout, /dry-run/i)
    if (expectedOutput) assert.ok(res.stdout.includes(expectedOutput), res.stdout)
  }
}

try {
  const installerChecks = []
  for (const option of ['--profile', '--version', '--dsh-home']) {
    for (const args of [[option], ...['--dry-run', '--skip-py-install', '--help', '-h', '--version', '--profile', '--dsh-home', '', '--unknown'].map(next => [option, next])]) {
      installerChecks.push({ name: `Bash rejects missing value: ${JSON.stringify(args)}`, fn: () => argumentCaseAsync('missing-value', args, 2) })
    }
  }
  for (const profile of ['auto', 'desktop', 'web']) {
    installerChecks.push({ name: `Bash valid ${profile} dry-run preserves homes`, fn: () => argumentCaseAsync(profile, ['--profile', profile, '--dry-run', '--version', 'v1.2.3'], 0, `Target Profile : ${profile === 'auto' ? 'desktop' : profile}`) })
  }
  installerChecks.push({ name: 'Bash explicit DSH_HOME and dry-run before valued flags', fn: () => argumentCaseAsync('explicit-home', ['--dry-run', '--dsh-home', '<home>', '--profile', 'web', '--version', 'v1.2.3', '--skip-py-install'], 0, 'explicit dsh') })
  installerChecks.push({ name: 'Bash equals-valued flags remain supported', fn: () => argumentCaseAsync('equals', ['--profile=web', '--version=v1.2.3', '--dsh-home=<home>', '--dry-run'], 0, 'explicit dsh') })
  installerChecks.push({ name: 'Bash positional version remains supported', fn: () => argumentCaseAsync('positional-version', ['v1.2.3', '--dry-run'], 0, '/releases/download/v1.2.3/') })
  installerChecks.push({ name: 'Bash default dry-run remains offline', fn: () => argumentCaseAsync('default', ['--dry-run'], 0, 'Target Profile : desktop') })
  for (const kind of ['bash', ...(ps ? ['powershell'] : [])]) {
    installerChecks.push({
      name: `${kind}: 显式版本下载失败不回退 main，旧安装保持不变`,
      fn: async () => {
        const f = fixture(`${kind}-missing`)
        const result = await installAsync(kind, f, { mode: 'missing' })
        assert.notEqual(result.status, 0, result.output)
        unchanged(f)
        assert.doesNotMatch(readFileSync(f.log, 'utf8'), /heads\/main/, '不得请求 main')
      },
    })
    installerChecks.push({
      name: `${kind}: 下载版本不匹配必须在替换文件前失败`,
      fn: async () => {
        const f = fixture(`${kind}-mismatch`, '9.9.9')
        const result = await installAsync(kind, f)
        assert.notEqual(result.status, 0, result.output)
        assert.match(result.output, /版本|version/i)
        unchanged(f)
      },
    })
    installerChecks.push({
      name: `${kind}: v 前缀正常化后精确版本安装成功`,
      fn: async () => {
        const f = fixture(`${kind}-ok`, '1.2.3')
        const result = await installAsync(kind, f)
        assert.equal(result.status, 0, result.output)
        assert.equal(JSON.parse(readFileSync(path.join(f.home, 'plugins/dsh-paper-workbench/package.json'))).version, '1.2.3')
      },
    })
    installerChecks.push({
      name: `${kind}: 无版本自动下载仍允许回退 main`,
      fn: async () => {
        const f = fixture(`${kind}-auto`, '9.9.9')
        const result = await installAsync(kind, f, { version: '', mode: 'missing' })
        assert.equal(result.status, 0, result.output)
        assert.match(readFileSync(f.log, 'utf8'), /heads\/main/)
      },
    })
    installerChecks.push({
      name: `${kind}: 显式版本 web 安装同样先校验包版本`,
      fn: async () => {
        const f = fixture(`${kind}-web`, '9.9.9')
        const result = await installAsync(kind, f, { profile: 'web' })
        assert.notEqual(result.status, 0, result.output)
        assert.doesNotMatch(readFileSync(f.log, 'utf8'), /DSH CLI SHOULD NOT RUN/)
        unchanged(f)
      },
    })
  }
  await checkAsyncPool(installerChecks, 4)
  if (!ps) console.log('SKIP PowerShell 不可用；请在 Windows CI 运行 PowerShell 安装回归')

  const candidateModule = path.join(root, 'scripts/release-candidate.mjs')
  check('candidate: canonical gate 必须存在，未知/伪造 evidence 不能变成发布许可', () => {
    assert.ok(existsSync(candidateModule), '缺少可执行 canonical candidate validator')
  })
  if (existsSync(candidateModule)) {
    const rc = await import('./release-candidate.mjs')
    const qa = generateKeyPairSync('ed25519')
    const release = generateKeyPairSync('ed25519')
    const trustedKeys = {
      qa: { role: 'qa', publicKey: qa.publicKey.export({ type: 'spki', format: 'pem' }) },
      release: { role: 'release', publicKey: release.publicKey.export({ type: 'spki', format: 'pem' }) },
    }
    const sha = 'a'.repeat(40), tree = 'b'.repeat(40)
    const start = Date.parse('2026-01-01T00:00:00Z')
    const issuer = { repo: 'qianxi-00/dsh-paper-workbench', workflow: '.github/workflows/release.yml', runId: 123, runAttempt: 1, sha: 'c'.repeat(40) }
    const checks = { repo: issuer.repo, sha, tree, runId: 456, workflowPath: '.github/workflows/ci.yml', status: 'completed', conclusion: 'success', jobs: ['ubuntu-latest', 'windows-latest', 'macos-latest'].flatMap(os => ['20', '22'].map(v => ({ name: `${os} / Node ${v}`, status: 'completed', conclusion: 'success', headSha: sha }))) }
    const sign = (kind, payload, role = 'release') => rc.signEnvelope(kind, payload, { keyId: role, issuer, privateKey: role === 'qa' ? qa.privateKey : release.privateKey })
    const qaEvidence = () => sign('qa', { repo: issuer.repo, prodSha: sha, testedTree: tree, verdict: 'PASS', checks, commands: [{ command: 'npm test', exitCode: 0 }], observedAt: start - 1000 }, 'qa')
    const sri = 'sha512-' + Buffer.alloc(64, 1).toString('base64')
    const make = (formalVersion = '1.3.0', lastStableVersion = '1.2.0') => rc.createCandidate({ repo: issuer.repo, formalVersion, canaryVersion: `${formalVersion}-canary.1`, prodSha: sha, testedTree: tree, qaEvidence: qaEvidence(), packageIntegrity: { canary: sri, stable: sri }, businessDigest: 'd'.repeat(64), lastStable: { version: lastStableVersion, integrity: sri, sha: 'e'.repeat(40) } }, { keyId: 'release', issuer, privateKey: release.privateKey, trustedKeys, checks, now: start })
    const context = (phase, now) => ({ phase, repo: issuer.repo, prodSha: sha, testedTree: tree, trustedKeys, now, checks })
    const add = (state, at, extra = {}) => rc.appendEvidence(state, sign('probe', { candidateId: state.candidate.payload.id, sequence: state.events.length + 1, previousEventDigest: rc.envelopeDigest(state.events.at(-1) || state.candidate), observedAt: at, registryIntegrity: sri, install: true, windowsSmoke: true, platform: 'win32', status: 'healthy', ...extra }), context('probe', at))
    const mature = (formalVersion = '1.3.0', lastStableVersion = '1.2.0') => { let s = make(formalVersion, lastStableVersion); for (let h = 0; h <= 24; h += 2) s = add(s, start + h * 3600000); return s }
    check('Issue55: build metadata 连字符不是 prerelease', () => {
      assert.equal(rc.parseVersion('1.2.3+ci-42').prerelease, null)
      assert.equal(rc.parseVersion('1.2.0-beta.1').prerelease !== null, true)
      assert.equal(rc.parseVersion('1.2.3-canary.2+ci-42').prerelease, 'canary.2')
      assert.throws(() => rc.parseVersion('01.2.3'))
    })
    check('dispatch identity: operation marker 绑定所有输入，缺失/冲突不能复用', () => {
      const request = { operationId: '1'.repeat(64), phase: 'stable', ref: sha, candidate: '1.2.3-canary.1', qaRun: '', canaryNumber: '' }
      const identity = rc.dispatchIdentity(request)
      assert.match(identity.marker, /^orca-release\/v1:[a-f0-9]{64}$/)
      assert.deepEqual(rc.dispatchIdentity(identity), identity)
      for (const change of [{ phase: 'probe' }, { ref: 'f'.repeat(40) }, { candidate: '1.2.3-canary.2' }, { qaRun: '9' }, { canaryNumber: '9' }]) assert.throws(() => rc.dispatchIdentity({ ...identity, ...change }), /marker|operation|dispatch/)
      assert.throws(() => rc.dispatchIdentity({ ...request, operationId: '' }), /operation/)
    })
    check('candidate: signed QA 与 6 个原生 CI success 才可准入', () => {
      assert.equal(rc.validateReleaseEnvelope(make(), context('canary', start)).prodSha, sha)
      for (const conclusion of ['skipped', 'cancelled', 'failure', 'error', 'unknown', null]) {
        const bad = structuredClone(checks); bad.jobs[0].conclusion = conclusion
        assert.throws(() => rc.validateReleaseEnvelope(make(), { ...context('canary', start), checks: bad }), /CI/)
      }
    })
    check('PR/tag: 拒绝 tag-SHA 不符、stale merge head 与核心分支旁路', () => {
      assert.throws(() => rc.validateTag({ object: { type: 'commit', sha: 'f'.repeat(40) } }, sha), /tag\/SHA/)
      const mergeSha = '1'.repeat(40), baseSha = '2'.repeat(40)
      const pr = { merged: true, base: { ref: 'prod', sha: baseSha, repo: { full_name: issuer.repo } }, head: { ref: 'test', sha, repo: { full_name: issuer.repo } }, merge_commit_sha: mergeSha, headTree: tree }
      const expected = { base: 'prod', head: 'test', mergeSha, headSha: sha, testedTree: tree, mergeCommit: { sha: mergeSha, tree: { sha: tree }, parents: [{ sha: baseSha }, { sha }] }, headCommit: { sha, tree: { sha: tree } } }
      assert.equal(rc.validatePromotion(pr, expected).merge_commit_sha, mergeSha)
      assert.throws(() => rc.validatePromotion(pr, { ...expected, headSha: 'f'.repeat(40) }), /merge head/)
      assert.throws(() => rc.validatePromotion(pr, { ...expected, head: 'agent/bypass' }), /direction/)
    })
    check('candidate: 伪造、未知 key、错误 issuer 与旧 QA head 拒绝', () => {
      const forged = make(); forged.candidate.payload.prodSha = 'f'.repeat(40)
      assert.throws(() => rc.validateReleaseEnvelope(forged, context('canary', start)), /signature|签名/)
      assert.throws(() => rc.validateReleaseEnvelope(make(), { ...context('canary', start), trustedKeys: {} }), /trusted|可信/)
      assert.throws(() => rc.validateReleaseEnvelope(make(), { ...context('canary', start), prodSha: 'f'.repeat(40) }), /SHA|head/)
      const wrong = make(); wrong.candidate = rc.signEnvelope('candidate', wrong.candidate.payload, { keyId: 'release', privateKey: release.privateKey, issuer: { ...issuer, repo: 'attacker/fork' } })
      assert.throws(() => rc.validateReleaseEnvelope(wrong, context('canary', start)), /origin|来源/)
    })
    check('candidate: 未满 24h、unknown、unhealthy 和 probe gap 均阻止 stable', () => {
      assert.throws(() => rc.validateReleaseEnvelope(make(), context('stable', start + 25 * 3600000)), /probe|健康|unknown/)
      const early = add(make(), start)
      assert.throws(() => rc.validateReleaseEnvelope(early, context('stable', start + 23 * 3600000)), /24|probe|gap|健康/)
      const unhealthy = add(make(), start, { status: 'unhealthy', windowsSmoke: false })
      assert.throws(() => rc.validateReleaseEnvelope(unhealthy, context('stable', start + 25 * 3600000)), /unhealthy|健康/)
      let gap = add(make(), start); gap = add(gap, start + 4 * 3600000)
      assert.throws(() => rc.validateReleaseEnvelope(gap, context('stable', start + 25 * 3600000)), /gap|健康/)
      const s = mature()
      assert.equal(rc.validateReleaseEnvelope(s, context('stable', start + 24 * 3600000)).eligibleAt, start + 86400000)
      assert.throws(() => rc.validateReleaseEnvelope(s, context('stable', start + 24 * 3600000 + 300001)), /fresh|新鲜/)
    })
    check('candidate: 恢复幂等且拒绝证据分叉与倒时钟', () => {
      const s = add(make(), start), event = s.events[0]
      assert.deepEqual(rc.appendEvidence(s, event, context('probe', start)), s)
      assert.throws(() => add(s, start - 1), /time|时钟|顺序/)
      assert.equal(rc.validateReleaseEnvelope(JSON.parse(JSON.stringify(mature())), context('stable', start + 86400000)).health, 'healthy')
    })
    check('candidate: 分级 canary 策略 (patch 2h/75m vs minor/major 24h/135m)', () => {
      assert.equal(rc.PATCH_CANARY_WINDOW, 2 * 3600000)
      assert.equal(rc.PATCH_MAX_PROBE_GAP, 75 * 60000)
      assert.equal(rc.MINOR_CANARY_WINDOW, 86400000)
      assert.equal(rc.MAX_PROBE_GAP, 135 * 60000)
      assert.deepEqual(rc.canaryPolicyFor('1.3.1', '1.3.0'), { tier: 'patch', canaryWindowMs: rc.PATCH_CANARY_WINDOW, maxProbeGapMs: rc.PATCH_MAX_PROBE_GAP })
      assert.deepEqual(rc.canaryPolicyFor('1.4.0', '1.3.9'), { tier: 'minor', canaryWindowMs: rc.MINOR_CANARY_WINDOW, maxProbeGapMs: rc.MAX_PROBE_GAP })
      assert.deepEqual(rc.canaryPolicyFor('1.3.0', '1.2.0'), { tier: 'minor', canaryWindowMs: rc.MINOR_CANARY_WINDOW, maxProbeGapMs: rc.MAX_PROBE_GAP })
      assert.deepEqual(rc.canaryPolicyFor('2.0.0', '1.3.9'), { tier: 'major', canaryWindowMs: rc.MINOR_CANARY_WINDOW, maxProbeGapMs: rc.MAX_PROBE_GAP })
      for (const pair of [['1.3.0-canary.1', '1.2.0'], ['1.3.0', '1.2.0-rc.1'], ['1.3.0', '1.3.0'], ['1.2.9', '1.3.0']]) {
        assert.throws(() => rc.canaryPolicyFor(pair[0], pair[1]), /SemVer|release|exceed/)
      }

      // Patch 1.3.1 over 1.3.0: 2h with hourly probes passes; <2h or >75m gap fails.
      let patch = make('1.3.1', '1.3.0')
      for (let h = 0; h <= 2; h++) patch = add(patch, start + h * 3600000)
      const patchProj = rc.validateReleaseEnvelope(patch, context('stable', start + 2 * 3600000))
      assert.equal(patchProj.health, 'healthy')
      assert.equal(patchProj.eligibleAt, start + rc.PATCH_CANARY_WINDOW)
      assert.throws(() => rc.validateReleaseEnvelope(add(add(make('1.3.1', '1.3.0'), start), start + 3600000), context('stable', start + 3600000)), /2 hours/)
      const justBeforeTwoHours = add(add(add(make('1.3.1', '1.3.0'), start), start + 3600000), start + 2 * 3600000 - 1)
      assert.throws(() => rc.validateReleaseEnvelope(justBeforeTwoHours, context('stable', start + 2 * 3600000 - 1)), /2 hours/)
      assert.throws(() => rc.appendEvidence(justBeforeTwoHours, sign('stable-intent', {
        candidateId: justBeforeTwoHours.candidate.payload.id, sequence: justBeforeTwoHours.events.length + 1,
        previousEventDigest: rc.envelopeDigest(justBeforeTwoHours.events.at(-1)), observedAt: start + 2 * 3600000 - 1,
        operationId: rc.digest({ candidateId: justBeforeTwoHours.candidate.payload.id, phase: 'stable' }),
        registryBefore: { formalAbsent: true, latest: '1.3.0' }, packageIntegrity: sri, prodSha: sha, testedTree: tree, checks,
      }), context('probe', start + 2 * 3600000 - 1)), /2h/)

      let patch76Gap = add(make('1.3.1', '1.3.0'), start)
      patch76Gap = add(patch76Gap, start + 76 * 60000)
      patch76Gap = add(patch76Gap, start + 2 * 3600000)
      assert.throws(() => rc.validateReleaseEnvelope(patch76Gap, context('stable', start + 2 * 3600000)), /gap|健康/)
      const patchTailGap = add(add(make('1.3.1', '1.3.0'), start), start + 44 * 60000)
      assert.throws(() => rc.validateReleaseEnvelope(patchTailGap, context('stable', start + 2 * 3600000)), /gap|健康/)
      let patch75Ok = add(add(make('1.3.1', '1.3.0'), start), start + 75 * 60000)
      patch75Ok = add(patch75Ok, start + 2 * 3600000)
      assert.equal(rc.validateReleaseEnvelope(patch75Ok, context('stable', start + 2 * 3600000)).health, 'healthy')

      // Minor 1.4.0 over 1.3.x and 1.3.0 over 1.2.0 still enforce full 24h & 135m max probe gap.
      let minorEarly = make('1.4.0', '1.3.5')
      for (let h = 0; h <= 2; h++) minorEarly = add(minorEarly, start + h * 3600000)
      assert.throws(() => rc.validateReleaseEnvelope(minorEarly, context('stable', start + 2 * 3600000)), /24 hours/)
      assert.equal(rc.validateReleaseEnvelope(mature('1.4.0', '1.3.5'), context('stable', start + 86400000)).eligibleAt, start + 86400000)
      let minorGap = add(make('1.4.0', '1.3.5'), start)
      minorGap = add(minorGap, start + 136 * 60000)
      assert.throws(() => rc.validateReleaseEnvelope(minorGap, context('stable', start + 136 * 60000)), /gap|健康/)
      let baselineMinor135 = add(add(make('1.3.0', '1.2.0'), start), start + 135 * 60000)
      for (let t = start + 240 * 60000; t <= start + 86400000; t += 120 * 60000) baselineMinor135 = add(baselineMinor135, t)
      assert.equal(rc.validateReleaseEnvelope(baselineMinor135, context('stable', start + 86400000)).health, 'healthy')
    })
    check('close: 只有 stable registry/GitHub tag/release 与 prod-main PR 同步齐备才允许', () => {
      let state = mature()
      assert.throws(() => rc.validateReleaseEnvelope(state, context('close', start + 86400000)), /close/)
      const event = (kind, fields, at) => sign(kind, { candidateId: state.candidate.payload.id, sequence: state.events.length + 1, previousEventDigest: rc.envelopeDigest(state.events.at(-1)), observedAt: at, ...fields })
      const stable = { registryIntegrity: sri, businessDigest: 'd'.repeat(64), tagSha: sha, githubRelease: true, install: true, windowsSmoke: true }
      state = rc.appendEvidence(state, event('stable-intent', { operationId: rc.digest({ candidateId: state.candidate.payload.id, phase: 'stable' }), registryBefore: { formalAbsent: true, latest: '1.2.0' }, packageIntegrity: sri, prodSha: sha, testedTree: tree, checks }, start + 86400001), context('probe', start + 86400001))
      assert.throws(() => rc.appendEvidence(state, event('stable', { ...stable, tagSha: 'f'.repeat(40) }, start + 86400002), context('probe', start + 86400002)), /stable/)
      const stableAt = start + 3 * 86400000
      state = rc.appendEvidence(state, event('stable', { ...stable, intentDigest: rc.envelopeDigest(state.events.at(-1)) }, stableAt), context('probe', stableAt))
      assert.throws(() => rc.validateReleaseEnvelope(state, context('close', stableAt + 1)), /close/)
      const close = { registryIntegrity: sri, tagSha: sha, githubRelease: true, prodSha: sha, mainTree: tree, mainPrMerged: true }
      assert.throws(() => rc.appendEvidence(state, event('close', { ...close, mainPrMerged: false }, stableAt + 1), context('probe', stableAt + 1)), /close/)
      state = rc.appendEvidence(state, event('close', close, stableAt + 1), context('probe', stableAt + 1))
      assert.equal(rc.validateReleaseEnvelope(state, context('close', stableAt + 1)).closeReady, true)
    })
    check('npm: 缺凭据、非 E404、冲突均无发布副作用', () => {
      let publishes = 0
      const f = fixture('candidate-registry', '1.2.3-canary.1')
      const integrity = rc.packageIntegrity(readFileSync(f.archive))
      const runner = mode => (cmd, args) => {
        if (args[0] === 'view') return mode === 'same' ? { status: 0, stdout: JSON.stringify(integrity), stderr: '' } : { status: 1, stdout: JSON.stringify({ error: { code: mode } }), stderr: '' }
        publishes++; return { status: 0, stdout: '', stderr: '' }
      }
      assert.throws(() => rc.publishPackage({ file: f.archive, version: '1.2.3-canary.1', tag: 'canary', token: '', run: runner('E404') }), /NPM_TOKEN/)
      for (const code of ['E401', 'ECONNRESET']) assert.throws(() => rc.publishPackage({ file: f.archive, version: '1.2.3-canary.1', tag: 'canary', token: 'synthetic', run: runner(code) }), /registry/)
      assert.equal(publishes, 0)
      assert.throws(() => rc.publishPackage({ file: f.archive, version: '1.2.3', tag: 'latest', token: 'synthetic', run: runner('same') }), /version/)
      assert.equal(rc.publishPackage({ file: f.archive, version: '1.2.3-canary.1', tag: 'canary', token: 'synthetic', run: runner('same') }).existing, true)
      assert.equal(publishes, 0)
      for (const value of ['"sha512-wrong"', '', 'not-json']) assert.throws(() => rc.publishPackage({ file: f.archive, version: '1.2.3-canary.1', tag: 'canary', token: 'synthetic', run: () => ({ status: 0, stdout: value, stderr: '' }) }), /integrity/)
      const log = []
      rc.publishPackage({ file: f.archive, version: '1.2.3-canary.1', tag: 'canary', token: 'synthetic', run: (cmd, args) => { log.push(args); return runner('E404')(cmd, args) } })
      assert.equal(log.at(-1)[log.at(-1).indexOf('--tag') + 1], 'canary')
      assert.equal(log.filter(args => args[0] === 'publish').length, 1)
    })
    check('npm: publish 失败附带脱敏提示且不泄露 token/凭据', () => {
      const f = fixture('publish-error-sanitize', '1.3.1-canary.1')
      const longSecret = 'npm_SECRET_TOKEN_VALUE_123456'
      const runWithPublishError = publishResult => (cmd, args) => {
        if (args[0] === 'view') return { status: 1, stdout: JSON.stringify({ error: { code: 'E404' } }), stderr: '' }
        return publishResult
      }
      assert.throws(() => rc.publishPackage({
        file: f.archive, version: '1.3.1-canary.1', tag: 'canary', token: 'arg_secret_token_987654',
        run: runWithPublishError({
          status: 1,
          stdout: '',
          stderr: `npm error code E403\nnpm error 403 Forbidden - PUT https://user:npm_URL_SECRET_99@registry.npmjs.org/dsh-paper-workbench Authorization: Bearer bearerSecretValue123 _authToken=${longSecret} token=arg_secret_token_987654 ${'tail '.repeat(60)}`,
        }),
      }), err => {
        assert.ok(err.message.includes('npm publish failed; reconcile registry before retry'))
        assert.match(err.message, /E403/)
        assert.match(err.message, /exit 1/)
        for (const leaked of ['npm_SECRET', 'npm_URL_SECRET', 'bearerSecretValue123', 'arg_secret_token_987654', 'user:']) {
          assert.equal(err.message.includes(leaked), false, `must redact ${leaked}`)
        }
        const hintMatch = /reconcile registry before retry \((.+)\)$/.exec(err.message)
        assert.ok(hintMatch && hintMatch[1].length <= 200, `hint length ${hintMatch?.[1]?.length} exceeds 200`)
        return true
      })
      assert.throws(() => rc.publishPackage({
        file: f.archive, version: '1.3.1-canary.1', tag: 'canary', token: 'npm_SECRET_JSON',
        run: runWithPublishError({
          status: 1,
          stdout: JSON.stringify({ error: { code: 'EOTP', summary: 'One-time pass required for npm_SECRET_JSON' } }),
          stderr: '',
        }),
      }), err => {
        assert.ok(err.message.includes('npm publish failed; reconcile registry before retry'))
        assert.match(err.message, /EOTP/)
        assert.equal(err.message.includes('npm_SECRET_JSON'), false)
        return true
      })
    })
    check('npm: publishPackage 仅透传 provenance 所需 GitHub Actions 环境并隔离凭据', () => {
      const f = fixture('publish-provenance-env', '1.3.1-canary.1')
      let publishEnv = null
      rc.publishPackage({
        file: f.archive,
        version: '1.3.1-canary.1',
        tag: 'canary',
        token: 'synthetic-npm-token',
        env: {
          PATH: process.env.PATH,
          CI: 'true',
          RUNNER_ENVIRONMENT: 'github-hosted',
          GITHUB_EVENT_NAME: 'workflow_dispatch',
          GITHUB_REPOSITORY_VISIBILITY: 'public',
          GITHUB_WORKFLOW: 'Release',
          GITHUB_REF_NAME: 'main',
          GITHUB_REF_TYPE: 'branch',
          ACTIONS_ID_TOKEN_REQUEST_URL: 'https://oidc.example.invalid/token',
          ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'synthetic-oidc-req',
          RELEASE_PRIVATE_KEY: 'must-not-leak',
          RELEASE_QA_PRIVATE_KEY: 'must-not-leak',
          GH_TOKEN: 'must-not-leak',
          GITHUB_TOKEN: 'must-not-leak',
          NPM_TOKEN: 'must-not-leak',
        },
        run: (cmd, args, options) => {
          if (args[0] === 'view') return { status: 1, stdout: JSON.stringify({ error: { code: 'E404' } }), stderr: '' }
          publishEnv = options.env
          return { status: 0, stdout: '', stderr: '' }
        },
      })
      assert.ok(publishEnv)
      assert.equal(publishEnv.CI, 'true')
      assert.equal(publishEnv.RUNNER_ENVIRONMENT, 'github-hosted')
      assert.equal(publishEnv.GITHUB_EVENT_NAME, 'workflow_dispatch')
      assert.equal(publishEnv.GITHUB_REPOSITORY_VISIBILITY, 'public')
      assert.equal(publishEnv.GITHUB_WORKFLOW, 'Release')
      assert.equal(publishEnv.GITHUB_REF_NAME, 'main')
      assert.equal(publishEnv.GITHUB_REF_TYPE, 'branch')
      assert.equal(publishEnv.ACTIONS_ID_TOKEN_REQUEST_URL, 'https://oidc.example.invalid/token')
      assert.equal(publishEnv.ACTIONS_ID_TOKEN_REQUEST_TOKEN, 'synthetic-oidc-req')
      for (const secretKey of ['RELEASE_PRIVATE_KEY', 'RELEASE_QA_PRIVATE_KEY', 'GH_TOKEN', 'GITHUB_TOKEN', 'NPM_TOKEN']) {
        assert.equal(publishEnv[secretKey], undefined, `${secretKey} must be excluded from npm publish env`)
      }
    })
    check('payload: 实际 tgz 比较只允许 package.json version 差异', () => {
      const a = fixture('payload-a', '1.2.3'), b = fixture('payload-b', '1.2.3-canary.1')
      // 两个包使用相同的业务数据，mtime/gzip metadata 不属于业务内容。
      writeFileSync(path.join(b.dir, 'src/package/padding.bin'), readFileSync(path.join(a.dir, 'src/package/padding.bin')))
      assert.equal(run(bash, ['-c', 'tar -czf fixture.tgz -C src package'], b.dir).status, 0)
      assert.equal(rc.comparePayloads(readFileSync(a.archive), readFileSync(b.archive)).equal, true)
      writeFileSync(path.join(b.dir, 'src/package/payload.txt'), 'business drift')
      assert.equal(run(bash, ['-c', 'tar -czf fixture.tgz -C src package'], b.dir).status, 0)
      assert.throws(() => rc.comparePayloads(readFileSync(a.archive), readFileSync(b.archive)), /business|业务/)
    })
    const { createReleaseClient } = await import('./release-candidate-cli.mjs')
    check('durable candidate: 原生草稿/内容寻址资产恢复相同投影，分叉或来源伪造拒绝', () => {
      const state = mature()
      const canaryTag = `v${state.candidate.payload.canaryVersion}`
      const stored = { id: 77, name: `orca-rc:${state.candidate.payload.id}`, draft: true, prerelease: true, tag_name: canaryTag, body: JSON.stringify({ ...state, events: [] }) }
      const assets = state.events.map((e, i) => ({ id: i + 1, name: `e-${String(i + 1).padStart(6, '0')}-${rc.envelopeDigest(e)}.json`, size: 1000 }))
      let tamper = false, inventoryMode = 'single'
      const inventoryPages = []
      const client = createReleaseClient({ clock: () => start + 86400000, env: { GH_TOKEN: 'synthetic', RELEASE_TRUSTED_KEYS: JSON.stringify(trustedKeys) }, run: (bin, args) => {
        const endpoint = args[1]
        if (endpoint.includes('/git/ref/tags/')) return { status: 0, stdout: 'HTTP/2.0 200 OK\n\n' + JSON.stringify({ ref: `refs/tags/${canaryTag}`, object: { type: 'commit', sha } }) }
        const filler = Array.from({ length: inventoryMode === 'exact-full' ? 100 - assets.length : 100 }, (_, i) => ({ id: 1000 + i, name: `other-${i}`, size: 1 }))
        if (endpoint === `repos/${issuer.repo}/releases/77`) return { status: 0, stdout: JSON.stringify({ ...stored, assets: ['paged', 'exact-full'].includes(inventoryMode) ? [...filler, ...assets] : assets }) }
        if (endpoint.includes('/releases/77/assets?')) {
          const page = Number(new URL(`https://api.github.com/${endpoint}`).searchParams.get('page')); inventoryPages.push(page)
          let rows = inventoryMode === 'single' ? assets : [...filler, ...assets].slice((page - 1) * 100, page * 100)
          if (inventoryMode === 'missing-tail') rows = assets.slice(0, -1)
          if (inventoryMode === 'duplicate') rows = [...assets, assets[0]]
          if (inventoryMode === 'repeat' && page === 2) rows = filler
          if (inventoryMode === 'object') rows = { total_count: assets.length, assets }
          return { status: 0, stdout: JSON.stringify(rows) }
        }
        const id = Number(endpoint.split('/').at(-1))
        if (endpoint.includes('/releases/assets/')) { const e = structuredClone(state.events[id - 1]); if (tamper && id === 2) e.payload.status = 'unknown'; return { status: 0, stdout: JSON.stringify(e) } }
        throw new Error('Unexpected external command')
      } })
      const identity = { repo: issuer.repo, prodSha: sha, testedTree: tree, checks }
      assert.deepEqual(client.readCandidate(stored, identity), state)
      assert.deepEqual(client.readCandidate(stored, identity), state)
      for (inventoryMode of ['paged', 'exact-full']) {
        inventoryPages.length = 0
        assert.deepEqual(client.readCandidate(stored, identity), state)
        assert.deepEqual(inventoryPages, [1, 2])
      }
      for (inventoryMode of ['duplicate', 'repeat', 'object']) assert.throws(() => client.readCandidate(stored, identity), /GitHub/)
      inventoryMode = 'missing-tail'
      assert.throws(() => client.readCandidate(stored, identity), /incomplete.*inventory/)
      inventoryMode = 'single'
      tamper = true
      assert.throws(() => client.readCandidate(stored, identity), /content identity|signature/)
      assert.throws(() => client.readCandidate({ ...stored, draft: false }, identity), /origin/)
    })
    for (const mode of ['lightweight', 'annotated', 'nested', 'mismatch', 'annotated-mismatch', 'missing', 'wrong-ref', 'unknown', 'bad-sha', 'missing-object', 'annotation-mismatch', 'annotation-missing', 'annotation-error', 'unexpected-type', 'cycle', 'depth', 'moved', 'query-error']) check(`native tag identity: ${mode}`, () => {
      const state = make(), version = state.candidate.payload.canaryVersion, ref = `refs/tags/v${version}`
      const stored = { id: 77, name: `orca-rc:${state.candidate.payload.id}`, draft: true, prerelease: true, tag_name: `v${version}`, body: JSON.stringify(state) }
      const first = '1'.repeat(40), second = '2'.repeat(40)
      let object = { type: 'commit', sha }, reads = 0
      const annotations = new Map([[first, { sha: first, object: { type: 'commit', sha } }], [second, { sha: second, object: { type: 'commit', sha } }]])
      if (['annotated', 'nested', 'annotated-mismatch', 'annotation-mismatch', 'annotation-missing', 'annotation-error', 'unexpected-type', 'cycle', 'depth', 'moved'].includes(mode)) object = { type: 'tag', sha: first }
      if (mode === 'nested') annotations.get(first).object = { type: 'tag', sha: second }
      if (mode === 'mismatch') object.sha = 'f'.repeat(40)
      if (mode === 'annotated-mismatch') annotations.get(first).object.sha = 'f'.repeat(40)
      if (mode === 'unknown') object.type = 'tree'
      if (mode === 'bad-sha') object.sha = 'unknown'
      if (mode === 'missing-object') object = undefined
      if (mode === 'annotation-mismatch') annotations.get(first).sha = second
      if (mode === 'annotation-missing') annotations.delete(first)
      if (mode === 'unexpected-type') annotations.get(first).object.type = 'blob'
      if (mode === 'cycle') annotations.get(first).object = { type: 'tag', sha: first }
      if (mode === 'depth') for (let i = 1; i <= 10; i++) annotations.set(String(i).repeat(40).slice(0, 40), { sha: String(i).repeat(40).slice(0, 40), object: { type: 'tag', sha: String(i + 1).repeat(40).slice(0, 40) } })
      const client = createReleaseClient({ clock: () => start, env: { GH_TOKEN: 'synthetic', RELEASE_TRUSTED_KEYS: JSON.stringify(trustedKeys) }, run: (bin, args) => {
        assert.equal(bin, 'gh'); assert.equal(args[0], 'api')
        if (args.includes('--method')) assert.equal(args[args.indexOf('--method') + 1], 'GET', 'tag verification must never move/delete/create refs')
        const endpoint = args[1]
        if (endpoint === `repos/${issuer.repo}/git/ref/tags/v${version}`) {
          reads++
          if (mode === 'missing' || mode === 'query-error') return { status: 1, stdout: `HTTP/2.0 ${mode === 'missing' ? '404 Not Found' : '500 Unknown'}\n\n{}` }
          return { status: 0, stdout: 'HTTP/2.0 200 OK\n\n' + JSON.stringify({ ref: mode === 'wrong-ref' ? 'refs/tags/v9.9.9' : ref, object: mode === 'moved' && reads > 1 ? { type: 'commit', sha: 'f'.repeat(40) } : object }) }
        }
        if (endpoint.startsWith(`repos/${issuer.repo}/git/tags/`)) {
          if (mode === 'annotation-error') return { status: 1, stdout: '{"message":"unknown"}' }
          return { status: 0, stdout: JSON.stringify(annotations.get(endpoint.split('/').at(-1)) || null) }
        }
        if (endpoint === `repos/${issuer.repo}/releases/77`) return { status: 0, stdout: JSON.stringify({ ...stored, assets: [] }) }
        assert.equal(endpoint, `repos/${issuer.repo}/releases/77/assets?per_page=100&page=1`)
        return { status: 0, stdout: '[]' }
      } })
      const read = () => client.readCandidate(stored, { repo: issuer.repo, prodSha: sha, testedTree: tree, checks })
      if (['lightweight', 'annotated', 'nested'].includes(mode)) { assert.deepEqual(read(), state); assert.equal(reads, 2, 're-read exact ref after dereferencing') }
      else assert.throws(read, /tag|GitHub|JSON/, `unknown/mismatched ${mode} tag must fail closed`)
    })
  }
  const cli = path.join(root, 'scripts/release-candidate-cli.mjs')
  check('CLI: 无显式 phase/ref、凭据与可信来源必须失败', () => {
    assert.ok(existsSync(cli), '缺少生产 CLI')
    for (const args of [[], ['workflow'], ['workflow', '--phase', 'stable', '--ref', 'prod'], ['verify-state', '--state', path.join(temp, 'forged.json'), '--phase', 'stable', '--now', '9999999999999']]) {
      const result = run(process.execPath, [cli, ...args], temp, { GITHUB_TOKEN: '', GH_TOKEN: '', RELEASE_TRUSTED_KEYS: '', NPM_TOKEN: '' })
      assert.notEqual(result.status, 0)
    }
  })
  if (existsSync(cli)) {
    const { createReleaseClient, commandRun, extractChangelogSection, formatStableBody, isValidStableBody } = await import('./release-candidate-cli.mjs')
    let cachedHeadSnap = null
    const cachedHeadPacks = new Map()
    const getHeadSnap = () => {
      if (cachedHeadSnap) return cachedHeadSnap
      const dir = mkdtempSync(path.join(temp, 'head-snap-'))
      const snapshot = path.join(dir, 'snapshot'), archive = path.join(dir, 'source.tar')
      mkdirSync(snapshot)
      assert.equal(commandRun('git', ['archive', '--format=tar', '--output', archive, 'HEAD'], { cwd: root }).status, 0)
      assert.equal(commandRun('tar', ['-xf', archive, '-C', snapshot]).status, 0)
      for (const args of [['init', '--initial-branch=fixture'], ['add', '.'], ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-m', 'fixture']]) assert.equal(commandRun('git', args, { cwd: snapshot }).status, 0)
      const sha = commandRun('git', ['rev-parse', 'HEAD'], { cwd: snapshot }).stdout.trim()
      const tree = commandRun('git', ['rev-parse', 'HEAD^{tree}'], { cwd: snapshot }).stdout.trim()
      const formal = JSON.parse(readFileSync(path.join(snapshot, 'package.json'))).version
      cachedHeadSnap = { dir, snapshot, archive, sha, tree, formal }
      return cachedHeadSnap
    }
    const getHeadPack = canarySuffix => {
      const base = getHeadSnap()
      const canary = `${base.formal}-${canarySuffix}`
      if (cachedHeadPacks.has(canary)) return { ...base, canary, ...cachedHeadPacks.get(canary) }
      const build = mkdtempSync(path.join(base.dir, `pack-${canarySuffix}-`))
      const pack = createReleaseClient().packSnapshot(base.snapshot, { prodSha: base.sha, testedTree: base.tree }, canary, build)
      const entry = {
        pack,
        stableBytes: readFileSync(pack.files.stable),
        canaryBytes: readFileSync(pack.files.canary),
        stableName: path.basename(pack.files.stable),
        canaryName: path.basename(pack.files.canary),
      }
      cachedHeadPacks.set(canary, entry)
      return { ...base, canary, ...entry }
    }
    const interceptFastLocal = (bin, args, options, { sha, tree, snapshot, archive, canary, stableBytes, canaryBytes, stableName, canaryName }) => {
      const ok = value => ({ status: 0, stdout: typeof value === 'string' ? value : JSON.stringify(value), stderr: '' })
      if (bin === 'npm') {
        if (args[0] === 'pack' && !args[1]?.startsWith('dsh-paper-workbench@')) {
          const dest = args[args.indexOf('--pack-destination') + 1]
          const stageVer = JSON.parse(readFileSync(path.join(options.cwd, 'package.json'), 'utf8')).version
          const isCanary = stageVer === canary
          const outName = isCanary ? canaryName : stableName
          writeFileSync(path.join(dest, outName), isCanary ? canaryBytes : stableBytes)
          return ok([{ filename: outName }])
        }
        if (args[0] === 'install') {
          const prefix = args[args.indexOf('--prefix') + 1]
          const ver = path.basename(args.at(-1)).replace(/^dsh-paper-workbench-/, '').replace(/\.tgz$/, '')
          const modDir = path.join(prefix, 'node_modules', 'dsh-paper-workbench')
          mkdirSync(modDir, { recursive: true })
          writeFileSync(path.join(modDir, 'package.json'), JSON.stringify({ name: 'dsh-paper-workbench', version: ver }))
          return ok('')
        }
      }
      if (bin === 'git') {
        if (args[0] === 'rev-parse' && args[1] === 'HEAD') return ok(sha + '\n')
        if (args[0] === 'rev-parse' && args[1] === 'HEAD^{tree}') return ok(tree + '\n')
        if (args[0] === 'status') return ok('')
        if (args[0] === 'archive') { writeFileSync(args[args.indexOf('--output') + 1], readFileSync(archive)); return ok('') }
      }
      if (bin === 'tar' && args[0] === '-xf') {
        writeFileSync(path.join(args[args.indexOf('-C') + 1], 'package.json'), readFileSync(path.join(snapshot, 'package.json')))
        return ok('')
      }
      if (bin === process.execPath && args[0] === '--input-type=module') return ok('')
      if (bin === 'python' && args.includes('--self-test')) {
        return ok(JSON.stringify({ ok: true, checks: ['info:ok', 'text:ok', 'render:ok', 'outline:ok', 'page_lines:ok', 'zhpdf:ok'] }))
      }
      return null
    }
    check('release notes: CHANGELOG 分段提取与不可变候选尾注校验', () => {
      const sample = '# Changelog\n\n## [2.0.0] - 2026-12-11\n\n- **特性 A**：支持双语导出。\n- **特性 B**：支持多源检索。\n\n## [1.3.3] - 2026-12-10\n\n- **修复 C**：修复目录扫描。\n\n## [1x3x3] - 2026-01-01\n\n- 干扰项\n'
      assert.equal(extractChangelogSection(sample, '2.0.0'), '- **特性 A**：支持双语导出。\n- **特性 B**：支持多源检索。')
      assert.equal(extractChangelogSection(sample.replace(/\n/g, '\r\n'), '1.3.3'), '- **修复 C**：修复目录扫描。')
      assert.equal(extractChangelogSection(sample, '9.9.9'), '')
      assert.equal(extractChangelogSection('# Changelog\n\n## [1x3x3]\n\n- wrong\n', '1.3.3'), '')
      const p = { id: 'a'.repeat(64) }
      const bare = formatStableBody(p)
      const rich = formatStableBody(p, '- **特性 A**：支持双语导出。')
      assert.equal(isValidStableBody(p, bare), true)
      assert.equal(isValidStableBody(p, rich), true)
      assert.equal(isValidStableBody(p, rich, '- **特性 A**：支持双语导出。'), true)
      assert.equal(isValidStableBody(p, 'untrusted ' + rich), false)
      assert.equal(isValidStableBody(p, rich, '- 篡改内容'), false)
      assert.match(rich, /^## 更新内容\n\n- \*\*特性 A\*\*/)
      assert.equal(isValidStableBody({ id: 'b'.repeat(64) }, rich), false)
      assert.equal(isValidStableBody(p, 'forged body without separator'), false)
    })
    const awaitableReleaseModule = await import('./release-candidate.mjs')
    function promotionFixture(mutate = () => {}) {
      const rc = awaitableReleaseModule, heads = ['a', 'b', 'c', 'd'].map(s => s.repeat(40)), tree = 'e'.repeat(40)
      // dev -> test keeps content from the existing test baseline; prod must
      // preserve the resulting test candidate, not revert to the dev input.
      const trees = [tree, tree, 'f'.repeat(40), 'f'.repeat(40)], bases = ['1', '2', '3'].map(s => s.repeat(40)), reads = []
      const prs = ['prod', 'test', 'dev'].map((base, i) => ({ number: i + 1, merged: true, merged_at: '2026-01-01', merge_commit_sha: heads[i], base: { ref: base, sha: bases[i], repo: { full_name: rc.REPO } }, head: { ref: ['test', 'dev', 'agent/fixture'][i], sha: heads[i + 1], repo: { full_name: rc.REPO } } }))
      const client = createReleaseClient({ env: { GH_TOKEN: 'synthetic' }, run: (bin, args) => {
        assert.equal(bin, 'gh'); assert.equal(args[0], 'api'); assert.equal(args[args.indexOf('--method') + 1], 'GET')
        const route = args[1].split('?')[0].slice(`repos/${rc.REPO}/`.length)
        reads.push(route)
        let value
        if (route === 'git/ref/heads/prod') value = { object: { sha: heads[0] } }
        else if (route.startsWith('git/commits/')) {
          const i = heads.indexOf(route.split('/').at(-1)); assert.ok(i >= 0)
          value = { sha: heads[i], tree: { sha: trees[i] }, parents: i < 3 ? [bases[i], heads[i + 1]].map(sha => ({ sha })) : [{ sha: '4'.repeat(40) }] }
        } else if (route.startsWith('commits/') && route.endsWith('/pulls')) value = prs.filter(pr => pr.merge_commit_sha === route.split('/')[1])
        else if (route.startsWith('pulls/')) value = prs.find(pr => pr.number === Number(route.split('/')[1]))
        else if (route === 'actions/workflows/ci.yml/runs') value = nativeList('workflow_runs', [{ id: 9, head_sha: heads[0], head_branch: 'prod', event: 'push', repository: { full_name: rc.REPO }, path: '.github/workflows/ci.yml', status: 'completed', conclusion: 'success' }])
        else if (route === 'actions/runs/9/jobs') value = nativeList('jobs', rc.REQUIRED_CHECKS.map(name => ({ name, head_sha: heads[0], status: 'completed', conclusion: 'success' })))
        else throw new Error('unexpected native PR query')
        value = structuredClone(value); mutate(route, value, reads)
        return { status: 0, stdout: JSON.stringify(value) }
      } })
      return { client, heads, tree, reads }
    }
    check('native PR chain: 原生 merge parents 允许历史 dev/feature tree 不同于 test/prod', () => {
      const { client, heads, tree, reads } = promotionFixture()
      const identity = client.production(heads[0])
      assert.equal(identity.testedTree, tree); assert.deepEqual(identity.promotionChain, [1, 2, 3])
      for (const sha of heads) assert.ok(reads.includes(`git/commits/${sha}`))
      const featureMerge = promotionFixture((route, value) => { if (route === `git/commits/${heads[3]}`) value.tree.sha = '9'.repeat(40) })
      assert.equal(featureMerge.client.production(heads[0]).testedTree, tree)
    })
    check('native PR chain: 缺失/歧义/未合并 PR、方向、仓库、head 与 merge 身份均 fail closed', () => {
      for (let i = 0; i < 3; i++) {
        const { heads } = promotionFixture(), list = `commits/${heads[i]}/pulls`, detail = `pulls/${i + 1}`
        for (const [name, mutate] of [
          ['missing', (route, value) => { if (route === list) value.length = 0 }],
          ['ambiguous', (route, value) => { if (route === list) value.push({ ...value[0], number: 10 }) }],
          ['unmerged', (route, value) => { if (route === detail) value.merged = false }],
          ['wrong-source', (route, value) => { if (route === detail) value.head.ref = 'main' }],
          ['wrong-base', (route, value) => { if (route === detail) value.base.ref = 'main' }],
          ['foreign-head', (route, value) => { if (route === detail) value.head.repo.full_name = 'other/repo' }],
          ['foreign-base', (route, value) => { if (route === detail) value.base.repo.full_name = 'other/repo' }],
          ['wrong-head', (route, value) => { if (route === detail) value.head.sha = heads[i === 2 ? 1 : 3] }],
          ['wrong-merge', (route, value) => { if (route === detail) value.merge_commit_sha = heads[3] }],
          ['wrong-number', (route, value) => { if (route === detail) value.number = 99 }],
        ]) {
          const { client } = promotionFixture(mutate)
          assert.throws(() => client.production(heads[0]), /PR|parent|direction|commit/, `${name} stage ${i}`)
        }
      }
    })
    check('native PR chain: 精确原生 commit/parents/tree 与 prod 输出不接受自证字段', () => {
      for (let i = 0; i < 3; i++) {
        const { heads } = promotionFixture(), routeFor = `git/commits/${heads[i]}`
        for (const [name, mutate] of [
          ['wrong-base-parent', value => { value.parents[0].sha = '9'.repeat(40) }],
          ['wrong-head-parent', value => { value.parents[1].sha = '9'.repeat(40) }],
          ['swapped-parents', value => { value.parents.reverse() }],
          ['missing-head-parent', value => { value.parents.pop() }],
          ['extra-parent', value => { value.parents.push({ sha: '9'.repeat(40) }) }],
          ['no-parents', value => { delete value.parents }],
          ['wrong-commit', value => { value.sha = '9'.repeat(40) }],
          ['invalid-tree', value => { value.tree.sha = 'unknown' }],
        ]) {
          const { client } = promotionFixture((route, value) => { if (route === routeFor) mutate(value) })
          assert.throws(() => client.production(heads[0]), /PR|parent|tree|commit/, `${name} stage ${i}`)
        }
      }
      const { heads, tree } = promotionFixture()
      for (const changed of [heads[0], heads[1]]) {
        const { client } = promotionFixture((route, value) => {
          if (route === `git/commits/${changed}`) value.tree.sha = '9'.repeat(40)
          if (route.startsWith('pulls/')) Object.assign(value, { headTree: tree, parentVerified: true, independentlyTested: true })
        })
        assert.throws(() => client.production(heads[0]), /tree/, 'test -> prod must preserve the tested candidate tree')
      }
    })
    check('native production: pinned prod、最新六项精确 CI 缺失/失败/skipped 不被旧 success 覆盖', () => {
      const { heads } = promotionFixture(), observe = mutate => promotionFixture(mutate).client.production(heads[0])
      for (const duringRead of [false, true]) assert.throws(() => observe((route, value, reads) => { if (route === 'git/ref/heads/prod' && (!duringRead || reads.length > 1)) value.object.sha = heads[3] }), /prod|ref/)
      assert.throws(() => promotionFixture().client.production(heads[3]), /prod|ref/)
      for (const conclusion of ['failure', 'cancelled', 'skipped', 'unknown', null]) assert.throws(() => observe((route, value) => { if (route === 'actions/workflows/ci.yml/runs') { value.workflow_runs.unshift({ ...value.workflow_runs[0], id: 10, conclusion }); value.total_count++ } }), /CI|success/)
      for (const mutate of [
        value => value.jobs.pop(),
        value => value.jobs.push(value.jobs[0]),
        value => { value.jobs[0].head_sha = heads[3] },
        value => { value.jobs[0].status = 'in_progress' },
        ...['failure', 'skipped', 'cancelled', 'unknown', null].map(conclusion => value => { value.jobs[0].conclusion = conclusion }),
      ]) assert.throws(() => observe((route, value) => { if (route === 'actions/runs/9/jobs') { mutate(value); value.total_count = value.jobs.length } }), /CI|GitHub/)
    })
    check('workflow: 实际 CLI phase/ref 必须匹配已持久化 dispatch tuple', () => {
      const rc = awaitableReleaseModule, request = rc.dispatchIdentity({ operationId: '1'.repeat(64), phase: 'qa', ref: 'a'.repeat(40) })
      const client = createReleaseClient({ env: { RELEASE_OPERATION_ID: request.operationId, RELEASE_OPERATION_KEY: request.operationKey }, run: () => { throw new Error('must reject before native query') } })
      assert.throws(() => client.workflow({ phase: 'stable', ref: request.ref, candidate: '1.2.3-canary.1' }), /operation|dispatch/)
    })
    check('native dispatch recovery: 丢失回执唯一匹配；旧/未知/冲突 run 一律 UNKNOWN', () => {
      const rc = awaitableReleaseModule, request = rc.dispatchIdentity({ operationId: '1'.repeat(64), phase: 'stable', ref: 'a'.repeat(40), candidate: '1.2.3-canary.1', qaRun: '', canaryNumber: '' }), workflowSha = 'c'.repeat(40)
      let mode = 'unique'
      const row = () => ({ id: 123, repository: { full_name: mode === 'foreign' ? 'other/repo' : 'qianxi-00/dsh-paper-workbench' }, path: '.github/workflows/release.yml', event: 'workflow_dispatch', head_branch: 'main', head_sha: workflowSha, display_title: mode === 'missing' ? 'Release' : mode === 'marker-conflict' ? request.marker + '-x' : request.marker, created_at: mode === 'old' ? '2025-01-01T00:00:00Z' : '2026-01-01T00:00:01Z', status: mode === 'pending' ? 'queued' : mode === 'bad-status' ? 'unknown' : 'completed', conclusion: 'success' })
      const client = createReleaseClient({ env: { GH_TOKEN: 'synthetic' }, clock: () => Date.parse('2026-01-01T00:10:00Z'), run: (bin, args) => {
        if (args[0] === 'api' && args[1].includes('/workflows/release.yml/runs')) return { status: 0, stdout: JSON.stringify(nativeList('workflow_runs', mode === 'unknown' ? [] : mode === 'duplicate' ? [row(), { ...row(), id: 124 }] : [row()])) }
        if (args[0] === 'api' && args[1].endsWith('/runs/123')) return { status: 0, stdout: JSON.stringify(row()) }
        if (args[0] === 'api' && args[1].includes('/runs/123/jobs')) return { status: 0, stdout: JSON.stringify(nativeList('jobs', mode === 'pending' ? [] : [{ name: 'Validate explicit release request', status: 'completed', conclusion: mode === 'bad-guard' ? 'failure' : 'success' }])) }
        if (args[0] === 'run' && args[1] === 'download') { if (mode === 'missing-artifact') return { status: 1, stdout: '' }; const dir = args[args.indexOf('--dir') + 1]; writeFileSync(path.join(dir, 'release-request.json'), JSON.stringify(mode === 'conflict' ? { ...request, phase: 'probe' } : request)); return { status: 0, stdout: '' } }
        throw new Error('unexpected synthetic native request')
      } })
      const recover = () => client.recoverDispatch({ request, workflowSha, notBefore: '2026-01-01T00:00:00Z' })
      assert.equal(recover().status, 'CONFIRMED')
      assert.equal(client.recoverDispatch({ request, workflowSha, notBefore: '2026-01-01T00:00:01.123Z' }).status, 'CONFIRMED')
      mode = 'pending'; assert.deepEqual(recover(), { status: 'PENDING', runId: 123, marker: request.marker, authorized: false })
      for (mode of ['missing', 'old', 'unknown', 'duplicate', 'conflict', 'foreign', 'marker-conflict', 'bad-status', 'bad-guard', 'missing-artifact']) assert.throws(recover, /UNKNOWN/)
    })
    check('npm child isolation: 缓存只写受控临时目录并在退出后清理', () => {
      const result = commandRun('npm', ['config', 'get', 'cache'])
      assert.equal(result.status, 0)
      const cache = path.resolve(result.stdout.trim())
      assert.ok(cache.startsWith(path.join(os.tmpdir(), 'pb-release-npm-cache-')))
      assert.equal(existsSync(cache), false)
    })
    check('CLI native CI: 最新 run skipped/cancelled 不能由旧 success 覆盖', () => {
      const sha = 'a'.repeat(40), tree = 'b'.repeat(40)
      for (const conclusion of ['skipped', 'cancelled', 'failure', 'unknown']) {
        const client = createReleaseClient({ env: { GH_TOKEN: 'synthetic' }, run: (bin, args) => ({ status: 0, stdout: JSON.stringify(nativeList('workflow_runs', [{ id: 20, head_sha: sha, head_branch: 'prod', event: 'push', repository: { full_name: 'qianxi-00/dsh-paper-workbench' }, path: '.github/workflows/ci.yml', status: 'completed', conclusion }, { id: 19, head_sha: sha, head_branch: 'prod', event: 'push', repository: { full_name: 'qianxi-00/dsh-paper-workbench' }, path: '.github/workflows/ci.yml', status: 'completed', conclusion: 'success' }])) }) })
        assert.throws(() => client.currentChecks(sha, tree), /latest exact prod CI/)
      }
    })
    check('实际 npm pack 与 registry 安装路径: tar integrity + Windows shipped-package smoke', () => {
      const dir = path.join(temp, 'real-install-smoke'); mkdirSync(dir)
      const packed = commandRun('npm', ['pack', '--ignore-scripts', '--json', '--pack-destination', dir], { cwd: root })
      assert.equal(packed.status, 0, packed.stderr)
      const meta = JSON.parse(packed.stdout)[0], archive = path.join(dir, meta.filename), integrity = 'sha512-' + createHash('sha512').update(readFileSync(archive)).digest('base64')
      const version = JSON.parse(readFileSync(path.join(root, 'package.json'))).version
      let isolatedChild = false, pythonOutput = null
      const client = createReleaseClient({ env: { ...process.env, RELEASE_PRIVATE_KEY: 'synthetic-signing-key', NPM_TOKEN: 'synthetic-npm-token', GH_TOKEN: 'synthetic-gh-token' }, run: (bin, args, options) => {
        if (bin === 'npm' && args[0] === 'view') return { status: 0, stdout: JSON.stringify({ name: 'dsh-paper-workbench', version, dist: { integrity } }) }
        if (bin === 'npm' && args[0] === 'pack') { const dest = args[args.indexOf('--pack-destination') + 1]; writeFileSync(path.join(dest, meta.filename), readFileSync(archive)); return { status: 0, stdout: JSON.stringify([{ filename: meta.filename }]) } }
        if (args.includes('--input-type=module')) {
          assert.equal(options.env.RELEASE_PRIVATE_KEY, undefined, 'installed package must not inherit release signer')
          assert.equal(options.env.NPM_TOKEN, undefined, 'installed package must not inherit publisher credential')
          assert.equal(options.env.GH_TOKEN, undefined, 'installed package must not inherit GitHub writer credential')
          isolatedChild = true
        }
        if (bin === 'python') {
          assert.equal(options.env.RELEASE_PRIVATE_KEY, undefined)
          assert.equal(options.env.RELEASE_QA_PRIVATE_KEY, undefined)
          assert.equal(options.env.NPM_TOKEN, undefined)
          assert.equal(options.env.GH_TOKEN, undefined)
          if (pythonOutput !== null) return { status: 0, stdout: pythonOutput }
        }
        return commandRun(bin, args, options)
      } })
      if (process.platform === 'win32') { assert.equal(client.smoke(version, integrity).windowsSmoke, true); assert.equal(isolatedChild, true) }
      else assert.throws(() => client.smoke(version, integrity), /Windows/)
      assert.throws(() => client.smoke(version, 'sha512-wrong'), /integrity|Windows/)
      if (process.platform === 'win32') for (const output of ['not JSON', '{"ok":false,"error":"synthetic PDF failure"}', '{"ok":true}', '{"ok":true,"checks":[]}']) {
        pythonOutput = output
        assert.throws(() => client.smoke(version, integrity), /Python|PDF|self-test/)
      }
    })
    check('CLI npm 失败: 保留脱敏 exit/signal/error/stdout/stderr 且限制输出', () => {
      const f = fixture('npm-command-evidence'), snapshot = path.join(f.dir, 'src/package')
      for (const args of [['init', '--initial-branch=fixture'], ['add', '.'], ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-m', 'fixture']]) assert.equal(run('git', args, snapshot).status, 0)
      const identity = { prodSha: run('git', ['rev-parse', 'HEAD'], snapshot).stdout.trim(), testedTree: run('git', ['rev-parse', 'HEAD^{tree}'], snapshot).stdout.trim() }
      const credentials = { NPM_TOKEN: 'publisher-credential-281', GH_TOKEN: 'github-credential-281', RELEASE_PRIVATE_KEY: 'signer-credential-281' }
      const sensitive = `${Object.values(credentials).join(' ')} https://user:proxy-value@registry.npmjs.org Authorization: Bearer bearer-value; _authToken=config-value npm_synthetic281 ghp_synthetic281`
      const failures = [
        { status: 1, signal: null, stdout: 'public stdout', stderr: `npm error code E404\n${sensitive}` },
        { status: 1, signal: null, stdout: JSON.stringify({ error: { code: 'E403', summary: sensitive } }), stderr: '' },
        { status: null, signal: 'SIGTERM', error: { code: 'ETIMEDOUT', message: `spawn timed out ${sensitive}` }, stdout: '', stderr: '' },
        { status: 1, signal: null, stdout: 'x'.repeat(5000) + ' stdout-tail', stderr: 'x'.repeat(5000) + ` ${sensitive} stderr-tail` },
      ]
      failures.forEach((failure, i) => {
        const build = path.join(f.dir, `build-${i}`); mkdirSync(build)
        const client = createReleaseClient({ env: { ...process.env, ...credentials }, run: (bin, args, options) => {
          if (bin !== 'npm') return commandRun(bin, args, options)
          for (const name of Object.keys(credentials)) assert.equal(options.env[name], undefined)
          assert.equal(args[0], 'pack')
          return failure
        } })
        assert.throws(() => client.packSnapshot(snapshot, identity, '1.2.3-canary.1', build), err => {
          assert.match(err.message, /npm pack failed/)
          const match = /command evidence (\{.*\})$/.exec(err.message)
          assert.ok(match, 'failed command must expose sanitized process evidence')
          const evidence = JSON.parse(match[1])
          assert.equal(evidence.exit, failure.status)
          assert.equal(evidence.signal, failure.signal)
          assert.equal(evidence.error?.code, failure.error?.code)
          if (failure.error) assert.match(evidence.error.message, /spawn timed out/)
          if (i === 0) { assert.equal(evidence.stdout, 'public stdout'); assert.match(evidence.stderr, /E404/) }
          if (i === 1) assert.match(evidence.stdout, /E403/)
          if (i === 3) { assert.match(evidence.stdout, /stdout-tail$/); assert.match(evidence.stderr, /stderr-tail$/); assert.match(evidence.stdout, /truncated/) }
          for (const value of [...Object.values(credentials), 'user:proxy-value', 'bearer-value', 'config-value', 'npm_synthetic281', 'ghp_synthetic281']) assert.equal(err.message.includes(value), false, `must redact ${value}`)
          assert.ok(err.message.length <= 3000)
          return true
        })
      })
    })
    check('CLI npm 真实长输出: 完整脱敏后截断且及时返回', () => {
      const result = spawnSync(process.execPath, [path.join(root, 'scripts/fixtures/npm-long-output.mjs')], { cwd: root, env: { ...process.env }, encoding: 'utf8', timeout: 20000, windowsHide: true })
      assert.equal(result.error, undefined, `long-output child failed: ${result.error?.code}`)
      assert.equal(result.status, 0, result.stdout + result.stderr)
      assert.match(result.stdout, /PASS long-output redaction and credential coverage/)
      console.log(result.stdout.trim())
    })
    check('staged canary: 临时真实 Git snapshot 打包，prod formal version/业务树保持不变', () => {
      const f = fixture('stage-snapshot'), snapshot = path.join(f.dir, 'src/package')
      for (const args of [['init', '--initial-branch=fixture'], ['add', '.'], ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-m', 'fixture']]) assert.equal(run('git', args, snapshot).status, 0)
      const sha = run('git', ['rev-parse', 'HEAD'], snapshot).stdout.trim(), tree = run('git', ['rev-parse', 'HEAD^{tree}'], snapshot).stdout.trim()
      const build = path.join(f.dir, 'build'); mkdirSync(build)
      const client = createReleaseClient()
      const result = client.packSnapshot(snapshot, { prodSha: sha, testedTree: tree }, '1.2.3-canary.1', build)
      assert.equal(result.equal, true)
      assert.equal(JSON.parse(readFileSync(path.join(snapshot, 'package.json'))).version, '1.2.3')
      assert.equal(run('git', ['status', '--porcelain'], snapshot).stdout.trim(), '')
      writeFileSync(path.join(snapshot, 'payload.txt'), 'drift')
      assert.throws(() => client.packSnapshot(snapshot, { prodSha: sha, testedTree: tree }, '1.2.3-canary.1', build), /clean/)
    })
    if (process.platform === 'win32') check('生产 CLI/native 协议: existing tag + Release target_commitish main、stable 恢复/close 与原安全门禁', () => {
      const rc = awaitableReleaseModule
      // 预构建一份只读真实 Git 快照与 npm pack 产物，供 ~40 个状态机/故障注入夹具共享，
      // 同时在 baseline (fresh-canary) 与 draft-hidden (stable->close) 上保持真实全链路子进程执行，
      // 避免在 Windows 上重复 43 遍完全相同的 git init + npm pack + npm install + PyMuPDF 自检。
      const shared = getHeadPack('canary.91')
      function fixtureClient(mode, faults = {}, { realExec = false } = {}) {
        const { snapshot, sha, tree, formal, canary, pack } = shared
        const start = Date.parse('2026-01-01T00:00:00Z')
        const qa = generateKeyPairSync('ed25519'), releaseKey = generateKeyPairSync('ed25519'), issuer = { repo: 'qianxi-00/dsh-paper-workbench', workflow: '.github/workflows/release.yml', runId: 123, runAttempt: 1, sha: 'c'.repeat(40) }
        const trustedKeys = { qa: { role: 'qa', publicKey: qa.publicKey.export({ type: 'spki', format: 'pem' }) }, release: { role: 'release', publicKey: releaseKey.publicKey.export({ type: 'spki', format: 'pem' }) } }
        const checks = { repo: issuer.repo, sha, tree, runId: 456, workflowPath: '.github/workflows/ci.yml', status: 'completed', conclusion: 'success', jobs: ['ubuntu-latest', 'windows-latest', 'macos-latest'].flatMap(os => ['20', '22'].map(v => ({ name: `${os} / Node ${v}`, status: 'completed', conclusion: 'success', headSha: sha }))) }
        const signing = { keyId: 'release', issuer, privateKey: releaseKey.privateKey }
        const qaEvidence = rc.signEnvelope('qa', { repo: issuer.repo, prodSha: sha, testedTree: tree, verdict: 'PASS', checks, commands: [{ command: 'npm test', exitCode: 0 }], observedAt: start - 1 }, { keyId: 'qa', issuer: { ...issuer, runId: 124 }, privateKey: qa.privateKey })
        let state = rc.createCandidate({ repo: issuer.repo, prodSha: sha, testedTree: tree, formalVersion: formal, canaryVersion: canary, qaEvidence, packageIntegrity: pack.packageIntegrity, businessDigest: pack.businessDigest, lastStable: { version: '0.0.1', sha: 'e'.repeat(40), integrity: pack.packageIntegrity.stable } }, { ...signing, trustedKeys, checks, now: start })
        let candidate = { id: 10, tag_name: `v${canary}`, name: `orca-rc:${state.candidate.payload.id}`, target_commitish: 'main', draft: true, prerelease: true, body: JSON.stringify(state), assets: [] }
        let now = start + 86400000 + 1000, currentProd = sha, publishes = 0, lost = mode === 'lost-receipt', crashAfterRelease = mode === 'release-crash', nextAsset = 100, nextRelease = 20, stableCreates = 0
        const stored = new Map(), readback = new Set(), releases = [candidate], tags = new Map([[`v${canary}`, sha], ['v0.0.1', 'e'.repeat(40)]]), registry = new Map([[canary, { version: canary, name: 'dsh-paper-workbench', dist: { integrity: pack.packageIntegrity.canary } }], ['0.0.1', { version: '0.0.1', name: 'dsh-paper-workbench', dist: { integrity: pack.packageIntegrity.stable } }]])
        let latest = '0.0.1', tagWrites = 0, stableUploads = 0, stablePatches = 0
        const storeEvent = event => { const id = nextAsset++, name = `e-${String(event.payload.sequence).padStart(6, '0')}-${rc.envelopeDigest(event)}.json`, bytes = Buffer.from(JSON.stringify(event)); stored.set(id, bytes); candidate.assets.push({ id, name, size: bytes.length }) }
        for (let h = 0; h <= 24; h += 2) {
          const event = rc.signEnvelope('probe', { candidateId: state.candidate.payload.id, sequence: state.events.length + 1, previousEventDigest: rc.envelopeDigest(state.events.at(-1) || state.candidate), observedAt: start + h * 3600000, registryIntegrity: pack.packageIntegrity.canary, install: true, windowsSmoke: true, platform: 'win32', status: 'healthy' }, signing)
          state = rc.appendEvidence(state, event, { phase: 'probe', repo: issuer.repo, prodSha: sha, testedTree: tree, checks, trustedKeys, now }); storeEvent(event)
        }
        if (mode.startsWith('fresh-canary')) { releases.length = 0; tags.delete(`v${canary}`); registry.delete(canary) }
        if (mode === 'tag-conflict') tags.set(`v${formal}`, 'f'.repeat(40))
        const annotated = new Map(), mainSha = '9'.repeat(40)
        if (mode === 'annotated' || mode === 'fresh-canary-annotated') for (const [i, [name, commitSha]] of [...tags].entries()) {
          const id = String(i + 1).repeat(40)
          tags.set(name, { type: 'tag', sha: id }); annotated.set(id, { sha: id, object: { type: 'commit', sha: commitSha } })
        }
        const env = { ...process.env, GH_TOKEN: 'synthetic', NPM_TOKEN: 'synthetic', RELEASE_TRUSTED_KEYS: JSON.stringify(trustedKeys), RELEASE_KEY_ID: 'release', RELEASE_PRIVATE_KEY: releaseKey.privateKey.export({ type: 'pkcs8', format: 'pem' }), GITHUB_ACTIONS: 'true', GITHUB_REPOSITORY: issuer.repo, GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_REF: 'refs/heads/main', GITHUB_WORKFLOW_REF: `${issuer.repo}/.github/workflows/release.yml@refs/heads/main`, GITHUB_SHA: issuer.sha, GITHUB_RUN_ID: '123', GITHUB_RUN_ATTEMPT: '1' }
        const promotionHeads = [sha, 'a'.repeat(40), 'b'.repeat(40), 'd'.repeat(40)], promotionBases = ['prod', 'test', 'dev'], promotionSources = ['test', 'dev', 'agent/fixture'], promotionBaseHeads = ['1', '2', '3'].map(s => s.repeat(40))
        let dispatchRequest
        const selectPhase = (phase, extra = {}) => {
          dispatchRequest = rc.dispatchIdentity({ operationId: rc.digest({ mode, phase }), phase, ref: sha, candidate: phase === 'canary' ? '' : canary, qaRun: phase === 'canary' ? '123' : '', canaryNumber: phase === 'canary' ? '92' : '', ...extra })
          Object.assign(env, { RELEASE_OPERATION_ID: dispatchRequest.operationId, RELEASE_OPERATION_KEY: dispatchRequest.operationKey, RELEASE_PHASE: phase, RELEASE_REF: sha, RELEASE_CANDIDATE: dispatchRequest.candidate, RELEASE_QA_RUN: dispatchRequest.qaRun, RELEASE_CANARY_NUMBER: dispatchRequest.canaryNumber })
        }
        const nativeRun = () => ({ id: 123, repository: { full_name: issuer.repo }, path: issuer.workflow, event: 'workflow_dispatch', head_branch: 'main', head_sha: issuer.sha, run_attempt: 1, display_title: dispatchRequest.marker, created_at: '2026-01-01T00:00:00Z', status: 'in_progress', conclusion: null })
        const client = createReleaseClient({ env, clock: () => now, run: (bin, args, options = {}) => {
          const ok = value => ({ status: 0, stdout: Buffer.isBuffer(value) && options.encoding === null ? value : typeof value === 'string' ? value : JSON.stringify(value), stderr: '' })
          if (bin === 'gh') {
            if (args[0] === 'run' && args[1] === 'download') { const qaDownload = args[args.indexOf('--name') + 1] === 'release-qa'; writeFileSync(path.join(args[args.indexOf('--dir') + 1], qaDownload ? 'qa.json' : 'release-request.json'), JSON.stringify(qaDownload ? qaEvidence : dispatchRequest)); return ok('') }
            if (args[0] === 'release' && args[1] === 'upload') {
              const target = releases.find(r => r.tag_name === args[2]), file = args[3], bytes = readFileSync(file), id = nextAsset++, name = path.basename(file)
              assert.ok(target); assert.ok(!target.assets.some(a => a.name === name), 'asset must not be overwritten')
              if (!target.prerelease && stableUploads >= (faults.uploadLimit ?? Infinity)) return { status: 1, stdout: '', stderr: 'synthetic stable asset interruption' }
              if (target.prerelease && name.startsWith('e-') && JSON.parse(bytes).kind === 'stable' && faults.failStableEvidence) return { status: 1, stdout: '', stderr: 'synthetic stable evidence interruption' }
              stored.set(id, bytes); target.assets.push({ id, name, size: bytes.length })
              if (!target.prerelease) stableUploads++
              if (mode === 'stale-fresh' && name.startsWith('e-') && JSON.parse(bytes).kind === 'stable-intent') now += 600001
              return ok('')
            }
            assert.equal(args[0], 'api')
            const endpoint = args[1], url = endpoint.split('?')[0], method = args.includes('--method') ? args[args.indexOf('--method') + 1] : 'GET', body = options.input ? JSON.parse(options.input) : null
            let value
            if (url.endsWith('/git/ref/heads/prod')) value = { object: { sha: currentProd } }
            else if (url.endsWith('/git/ref/heads/main')) value = { object: { sha: mainSha } }
            else if (url.includes('/git/commits/')) { const commitSha = url.split('/').at(-1), i = promotionHeads.indexOf(commitSha); value = { sha: commitSha, tree: { sha: tree }, parents: (commitSha === mainSha ? ['8'.repeat(40), sha] : i >= 0 && i < 3 ? [promotionBaseHeads[i], promotionHeads[i + 1]] : ['4'.repeat(40)]).map(sha => ({ sha })) } }
            else if (url.endsWith(`/commits/${mainSha}/pulls`)) value = [{ number: 10, base: { ref: 'main' }, merge_commit_sha: mainSha, merged_at: '2026-01-02' }]
            else if (url.includes('/commits/') && url.endsWith('/pulls')) { const i = promotionHeads.indexOf(url.split('/').at(-2)); value = [{ number: 7 + i, base: { ref: promotionBases[i] }, merge_commit_sha: promotionHeads[i], merged_at: '2026-01-01' }] }
            else if (url.endsWith('/pulls/10')) value = { number: 10, merged: true, merge_commit_sha: mainSha, base: { ref: 'main', sha: '8'.repeat(40), repo: { full_name: issuer.repo } }, head: { ref: 'prod', sha, repo: { full_name: issuer.repo } } }
            else if (/\/pulls\/[789]$/.test(url)) { const i = Number(url.split('/').at(-1)) - 7; value = { number: 7 + i, merged: true, merge_commit_sha: promotionHeads[i], base: { ref: promotionBases[i], sha: promotionBaseHeads[i], repo: { full_name: issuer.repo } }, head: { ref: promotionSources[i], sha: promotionHeads[i + 1], repo: { full_name: issuer.repo } } } }
            else if (url.includes('/actions/workflows/ci.yml/runs')) value = nativeList('workflow_runs', [{ id: 456, head_sha: sha, head_branch: 'prod', event: 'push', repository: { full_name: issuer.repo }, path: '.github/workflows/ci.yml', status: 'completed', conclusion: 'success' }])
            else if (url.includes('/actions/workflows/release.yml/runs')) value = nativeList('workflow_runs', [nativeRun()])
            else if (url.endsWith('/actions/runs/456/jobs')) value = nativeList('jobs', checks.jobs.map(j => ({ ...j, head_sha: sha })))
            else if (url.endsWith('/actions/runs/123/jobs')) value = nativeList('jobs', [{ name: 'Validate explicit release request', status: 'completed', conclusion: 'success' }])
            else if (url.endsWith('/actions/runs/123')) value = nativeRun()
            else if (url.endsWith('/actions/runs/124')) value = { ...nativeRun(), id: 124, status: 'completed', conclusion: 'success' }
            else if (url.includes('/git/ref/tags/')) { const name = url.split('/tags/')[1], tagged = tags.get(name); value = tagged ? { ref: `refs/tags/${name}`, object: typeof tagged === 'string' ? { type: 'commit', sha: tagged } : tagged } : null }
            else if (url.includes('/git/tags/')) value = annotated.get(url.split('/').at(-1)) || null
            else if (url.endsWith('/git/refs') && method === 'POST') {
              const name = body.ref.replace('refs/tags/', ''); assert.ok(!tags.has(name))
              if (mode === 'annotated') { const id = '7'.repeat(40); tags.set(name, { type: 'tag', sha: id }); annotated.set(id, { sha: id, object: { type: 'commit', sha: body.sha } }) }
              else tags.set(name, body.sha)
              tagWrites++; value = { object: { type: 'commit', sha: body.sha } }
            }
            else if (url.includes('/releases/assets/')) { const id = Number(url.split('/').at(-1)), bytes = stored.get(id); readback.add(id); return ok(options.encoding === null ? bytes : bytes.toString('utf8')) }
            else if (/\/releases\/\d+\/assets$/.test(url)) value = releases.find(r => r.id === Number(url.split('/').at(-2))).assets
            else if (url.includes('/releases/tags/')) {
              if (faults.tagError) return { status: 1, stdout: `HTTP/2.0 ${faults.tagError}\n\n{}` }
              value = releases.find(r => r.tag_name === url.split('/tags/')[1] && !(mode.startsWith('draft-hidden') && r.draft)) || null
              if (value && !value.prerelease && crashAfterRelease) { crashAfterRelease = false; throw new Error('synthetic crash after stable release creation') }
            }
            else if (url.endsWith('/releases') && method === 'POST') {
              assert.equal(body.draft, true, 'assets must stage before publication')
              assert.ok(tags.has(body.tag_name), 'faithful native semantics: tag exists BEFORE Release POST')
              assert.equal(body.target_commitish, sha, 'controller requests exact SHA but GitHub ignores it for existing tag')
              value = { ...body, target_commitish: 'main', id: nextRelease++, assets: [] }; releases.push(value)
              if (body.prerelease) candidate = value; else stableCreates++
              if (!body.prerelease && faults.lostPost) return { status: 1, stdout: '', stderr: 'synthetic lost draft POST response' }
              if (!body.prerelease && faults.postResponse) value = { ...value, ...faults.postResponse }
            }
            else if (/\/releases\/\d+$/.test(url) && method === 'PATCH') { if (faults.failPatch) return { status: 1, stdout: '', stderr: 'synthetic draft publish interruption' }; value = releases.find(r => r.id === Number(url.split('/').at(-1))); assert.equal(value.assets.length, 2); assert.ok(value.assets.every(a => readback.has(a.id)), 'assets must be downloaded and verified before draft becomes public'); Object.assign(value, body); stablePatches++ }
            else if (/\/releases\/\d+$/.test(url)) value = releases.find(r => r.id === Number(url.split('/').at(-1))) || null
            else if (url.endsWith('/releases')) {
              if (faults.listError) return { status: 1, stdout: `HTTP/2.0 ${faults.listError}\n\n{}` }
              const inventory = [...(faults.padding || []), ...releases, ...(faults.extraReleases || [])], page = Number(new URL(`https://api.github.com/${endpoint}`).searchParams.get('page') || 1)
              value = inventory.slice((page - 1) * 100, page * 100)
              if (faults.listObject) value = { total_count: inventory.length, releases: value }
            }
            else throw new Error(`Unexpected synthetic GitHub endpoint ${endpoint}`)
            if (args.includes('--include')) return value === null ? { status: 1, stdout: 'HTTP/2.0 404 Not Found\n\n{}' } : ok('HTTP/2.0 200 OK\n\n' + JSON.stringify(value))
            return ok(value)
          }
          if (bin === 'npm') {
            if (args[0] === 'dist-tag') { assert.deepEqual(args.slice(0, 4), ['dist-tag', 'add', 'dsh-paper-workbench@0.0.1', 'latest']); latest = '0.0.1'; return ok('') }
            if (args[0] === 'view') {
              if (args.includes('dist-tags')) return ok({ latest: faults.reportOldLatest ? '0.0.1' : latest, canary })
              const version = args[1].split('@')[1], original = faults.reportAbsentFormal && version === formal ? null : registry.get(version), meta = original && version === formal && faults.registryConflict ? { ...original, dist: { integrity: pack.packageIntegrity.canary } } : original
              if (version === formal && faults.registryError) return { status: 1, stdout: '{"error":{"code":"E503"}}', stderr: '' }
              return !meta ? { status: 1, stdout: '{"error":{"code":"E404"}}', stderr: '' } : ok(args.includes('dist.integrity') ? JSON.stringify(meta.dist.integrity) : meta)
            }
            if (args[0] === 'publish') {
              if (args[args.indexOf('--tag') + 1] === 'canary') { assert.equal(JSON.parse(candidate.body).events.length, 0); assert.equal(latest, '0.0.1'); assert.equal(packageIntegrityForTest(readFileSync(args[1])), pack.packageIntegrity.canary); publishes++; registry.set(canary, { name: 'dsh-paper-workbench', version: canary, dist: { integrity: pack.packageIntegrity.canary } }); return ok('') }
              assert.ok(candidate.assets.some(a => JSON.parse(stored.get(a.id)).kind === 'stable-intent'), 'durable intent must precede npm latest')
              assert.equal(packageIntegrityForTest(readFileSync(args[1])), pack.packageIntegrity.stable)
              publishes++; latest = formal; registry.set(formal, { name: 'dsh-paper-workbench', version: formal, dist: { integrity: pack.packageIntegrity.stable } })
              if (lost) { lost = false; return { status: 1, stdout: '', stderr: 'synthetic lost acknowledgement' } }
              return ok('')
            }
            if (args[0] === 'pack' && args[1]?.startsWith('dsh-paper-workbench@')) {
              const version = args[1].split('@')[1], src = version === formal ? pack.files.stable : pack.files.canary, dest = args[args.indexOf('--pack-destination') + 1]
              writeFileSync(path.join(dest, path.basename(src)), readFileSync(src)); return ok([{ filename: path.basename(src) }])
            }
            if (args[0] === 'pack' && mode === 'moved-head') currentProd = 'f'.repeat(40)
          }
          if (!realExec) {
            const fast = interceptFastLocal(bin, args, options, shared)
            if (fast) return fast
          }
          return commandRun(bin, args, options)
        } })
        return { execute: () => { selectPhase('stable'); return client.workflow({ phase: 'stable', ref: sha, candidate: canary, snapshot }) }, newCanary: () => { selectPhase('canary', { canaryNumber: '91', qaRun: '124' }); return client.workflow({ phase: 'canary', ref: sha, snapshot, canaryNumber: '91', qaRun: '124' }) }, another: () => { selectPhase('canary'); return client.workflow({ phase: 'canary', ref: sha, snapshot, canaryNumber: '92', qaRun: '123' }) }, rollback: () => { selectPhase('rollback'); return client.workflow({ phase: 'rollback', ref: sha, candidate: canary, snapshot }) }, close: () => { selectPhase('verify-close'); return client.workflow({ phase: 'verify-close', ref: sha, candidate: canary, snapshot }) }, verifyClose: (state, phase = 'close') => client.verifyState(state, phase), conflict: () => tags.set(`v${formal}`, 'f'.repeat(40)), get publishes() { return publishes }, get stableCreates() { return stableCreates }, advance: () => { now += 3 * 86400000 }, get latest() { return latest }, formal, faults, remote: { releases, tags, stored, candidate }, effects: () => ({ publishes, stableCreates, tagWrites, stableUploads, stablePatches }) }
      }
      const packageIntegrityForTest = bytes => 'sha512-' + createHash('sha512').update(bytes).digest('base64')
      if (process.platform === 'win32') {
        const baseline = fixtureClient('fresh-canary', {}, { realExec: true }), first = baseline.newCanary()
        assert.equal(first.projection.health, 'healthy'); assert.equal(first.projection.eligibleAt - first.projection.canaryStartedAt, 86400000)
        assert.equal(baseline.latest, '0.0.1'); assert.equal(baseline.publishes, 1)
        assert.equal(baseline.newCanary().projection.canaryStartedAt, first.projection.canaryStartedAt, 'resume must preserve clock and immutable candidate')
        assert.equal(baseline.publishes, 1)
        assert.throws(() => baseline.execute(), /24 hours/)
        const annotatedBaseline = fixtureClient('fresh-canary-annotated').newCanary()
        assert.equal(annotatedBaseline.projection.lastStable.sha, 'e'.repeat(40), 'candidate records dereferenced previous stable commit, never annotated tag OID')
        const crash = fixtureClient('lost-receipt')
        assert.throws(() => crash.another(), /another pending/)
        assert.equal(crash.publishes, 0)
        assert.throws(() => crash.execute(), /publish failed|reconcile/)
        assert.equal(crash.publishes, 1)
        crash.advance()
        assert.equal(crash.execute().projection.stable.githubRelease, true)
        assert.equal(crash.publishes, 1, 'recovery must not publish same version again')
        assert.equal(crash.rollback().projection.rolledBack.latest, '0.0.1')
        assert.equal(crash.latest, '0.0.1')
        assert.equal(crash.publishes, 1, 'rollback must only restore a dist-tag')
        for (const mode of ['moved-head', 'stale-fresh', 'tag-conflict']) { const gate = fixtureClient(mode); assert.throws(() => gate.execute(), /head|fresh|新鲜|gap|expired|tag/); assert.equal(gate.publishes, 0) }
        for (const mode of ['draft-hidden', 'lightweight', 'annotated', 'release-crash']) {
          const gate = fixtureClient(mode, {}, { realExec: mode === 'draft-hidden' })
          if (mode === 'release-crash') { assert.throws(() => gate.execute(), /synthetic crash after stable release creation/); assert.equal(gate.publishes, 1); assert.equal(gate.stableCreates, 1); gate.advance() }
          assert.equal(gate.execute().projection.stable.githubRelease, true)
          assert.equal(gate.stableCreates, 1, 'recovery must reuse the exact existing Release, even when target_commitish is main')
          assert.equal(gate.publishes, 1, 'recovery must never republish stable')
          const closed = gate.close()
          assert.equal(closed.projection.closeReady, true)
          assert.equal(gate.verifyClose(closed.state).closeReady, true)
          assert.equal(gate.close().state.events.length, closed.state.events.length, 'close verification is idempotent')
          gate.conflict()
          assert.throws(() => gate.close(), /tag\/SHA/)
          assert.throws(() => gate.verifyClose(closed.state), /tag\/SHA/)
          assert.throws(() => gate.verifyClose(closed.state, 'stable'), /tag\/SHA/, 'verify-state stable must reconcile a completed stable effect')
          assert.throws(() => gate.execute(), /tag\/SHA/, 'completed stable recovery must still reconcile actual tag identity')
          assert.equal(gate.publishes, 1)
          if (mode === 'annotated') assert.equal(gate.rollback().projection.rolledBack.latest, '0.0.1', 'rollback validates annotated lastStable ref through the same resolver')
        }
        // All recovery cases cross workflow(), signed durable evidence, native
        // promotion/CI and real snapshot packing; only remote commands are fake.
        for (const uploaded of [0, 1, 2]) {
          const faults = { uploadLimit: uploaded, failPatch: uploaded === 2 }, gate = fixtureClient('draft-hidden-restart', faults)
          assert.throws(() => gate.execute(), /failed|missing\/mismatched/)
          const draft = gate.remote.releases.find(r => !r.prerelease)
          assert.equal(draft.draft, true); assert.equal(draft.assets.length, uploaded)
          const before = gate.effects(), ids = draft.assets.map(a => a.id)
          gate.advance(); faults.uploadLimit = Infinity; faults.failPatch = false
          // Re-entering workflow rereads the candidate from append-only assets.
          const recovered = gate.execute()
          assert.equal(recovered.projection.stable.githubRelease, true)
          assert.deepEqual(draft.assets.slice(0, uploaded).map(a => a.id), ids)
          assert.deepEqual(gate.effects(), { ...before, stableUploads: 2, stablePatches: 1 })
          const count = recovered.state.events.length, done = gate.effects()
          assert.equal(gate.execute().state.events.length, count)
          assert.deepEqual(gate.effects(), done, 'completed stable rerun performs no remote writes')
        }
        for (const faults of [{ lostPost: true }, { failStableEvidence: true }]) {
          const gate = fixtureClient('draft-hidden-uncertain', faults)
          if (faults.failStableEvidence) { assert.throws(() => gate.execute(), /uncertain/); faults.failStableEvidence = false; gate.advance() }
          assert.equal(gate.execute().projection.stable.githubRelease, true)
          assert.equal(gate.stableCreates, 1); assert.equal(gate.publishes, 1)
          assert.equal(gate.effects().stablePatches, 1)
        }
        const seedDraft = () => {
          const faults = { uploadLimit: 0 }, gate = fixtureClient('draft-hidden-seeded', faults)
          assert.throws(() => gate.execute(), /failed/)
          faults.uploadLimit = Infinity
          gate.advance()
          return { gate, faults, draft: gate.remote.releases.find(r => !r.prerelease) }
        }
        const history = gate => ({ body: gate.remote.candidate.body, assets: gate.remote.candidate.assets.map(a => ({ ...a, bytes: gate.remote.stored.get(a.id).toString('base64') })) })
        for (const tagOnly of [false, true]) {
          const { gate, faults, draft } = seedDraft()
          if (tagOnly) gate.remote.releases.splice(gate.remote.releases.indexOf(draft), 1)
          faults.reportAbsentFormal = true; faults.reportOldLatest = true
          const before = gate.effects(), signed = history(gate)
          assert.throws(() => gate.execute(), /registry\/GitHub.*conflict/, 'verified GitHub effects contradict absent formal registry, even after intent expires')
          assert.deepEqual(history(gate), signed, 'preserve the original signed intent and every durable event byte')
          assert.deepEqual(gate.effects(), before, 'contradiction must cause no publish, tag, release, asset or draft write')
          faults.reportAbsentFormal = false; faults.reportOldLatest = false
          const recovered = gate.execute(), intent = recovered.state.events.find(e => e.kind === 'stable-intent')
          assert.equal(recovered.projection.stable.githubRelease, true)
          assert.equal(rc.canonical(intent), Buffer.from(signed.assets.find(a => JSON.parse(Buffer.from(a.bytes, 'base64')).kind === 'stable-intent').bytes, 'base64').toString(), 'recovery keeps the original signed intent')
          const done = gate.effects(), count = recovered.state.events.length
          assert.equal(gate.execute().state.events.length, count); assert.deepEqual(gate.effects(), done)
        }
        {
          const { gate, faults } = seedDraft(), signed = history(gate), before = gate.effects()
          faults.registryError = true
          assert.throws(() => gate.execute(), /registry query failed/)
          assert.deepEqual(history(gate), signed); assert.deepEqual(gate.effects(), before)
        }
        {
          const gate = fixtureClient('stale-fresh')
          assert.throws(() => gate.execute(), /expired/)
          assert.equal(gate.publishes, 0)
          const events = gate.remote.candidate.assets.map(a => JSON.parse(gate.remote.stored.get(a.id)))
          assert.equal(events.at(-1).kind, 'stable-aborted', 'expired intent with no registry or GitHub effect still aborts')
          const signed = history(gate), before = gate.effects()
          assert.throws(() => gate.execute(), /aborted/)
          assert.deepEqual(history(gate), signed); assert.deepEqual(gate.effects(), before)
        }
        const padding = Array.from({ length: 100 }, (_, i) => ({ id: 10000 + i, tag_name: `v9.9.${i}`, name: 'unrelated release' }))
        {
          const { gate, faults } = seedDraft()
          faults.padding = padding
          assert.equal(gate.execute().projection.stable.githubRelease, true, 'draft after first full inventory page must resume')
          assert.equal(gate.stableCreates, 1); assert.equal(gate.publishes, 1)
        }
        const rejections = [
          ['candidate body', ({ draft }) => { draft.body = 'untrusted ' + draft.body }, /identity/],
          ['prerelease', ({ draft }) => { draft.prerelease = true; draft.name = 'conflicting prerelease' }, /identity/],
          ['tag prod', ({ gate }) => gate.conflict(), /tag\/SHA/],
          ['duplicate across pages', ({ faults, draft }) => { faults.padding = padding; faults.extraReleases = [{ ...draft, id: draft.id + 1 }] }, /ambiguous/],
          ['repeated inventory row', ({ faults, draft }) => { faults.padding = padding; faults.extraReleases = [draft] }, /GitHub.*duplicate/],
          ['object instead of native array', ({ faults }) => { faults.listObject = true }, /GitHub/],
          ['permission', ({ faults }) => { faults.listError = 403 }, /failed/],
          ['server', ({ faults }) => { faults.listError = 500 }, /failed/],
          ['tag permission', ({ faults }) => { faults.tagError = 403 }, /not explicit HTTP 404/],
          ['tag server', ({ faults }) => { faults.tagError = 503 }, /not explicit HTTP 404/],
          ['registry integrity', ({ faults }) => { faults.registryConflict = true }, /registry\/latest integrity/],
          ['unsigned intent', ({ gate }) => { const asset = gate.remote.candidate.assets.find(a => JSON.parse(gate.remote.stored.get(a.id)).kind === 'stable-intent'); const event = JSON.parse(gate.remote.stored.get(asset.id)); event.signature = 'unsigned'; gate.remote.stored.set(asset.id, Buffer.from(JSON.stringify(event))) }, /content identity|signature/],
          ['candidate origin', ({ gate }) => { gate.remote.candidate.draft = false }, /origin/],
          ['foreign asset', ({ draft }) => { draft.assets.push({ id: 700, name: 'foreign.txt', size: 1 }) }, /unknown\/duplicate/],
        ]
        for (const [name, mutate, pattern] of rejections) {
          const seeded = seedDraft(); mutate(seeded)
          const before = seeded.gate.effects()
          assert.throws(() => seeded.gate.execute(), pattern, name)
          assert.deepEqual(seeded.gate.effects(), before, `${name}: no remote writes on refusal`)
        }
        for (const assetKind of ['tarball', 'checksum', 'duplicate']) {
          const faults = { failPatch: true }, gate = fixtureClient('draft-hidden-assets', faults)
          assert.throws(() => gate.execute(), /missing\/mismatched/)
          faults.failPatch = false
          const draft = gate.remote.releases.find(r => !r.prerelease), before = gate.effects()
          if (assetKind === 'duplicate') draft.assets.push({ ...draft.assets[0], id: 9999 })
          else gate.remote.stored.set(draft.assets[assetKind === 'tarball' ? 0 : 1].id, Buffer.from('corrupt'))
          assert.throws(() => gate.execute(), /integrity|checksum|duplicate/, assetKind)
          assert.deepEqual(gate.effects(), before)
        }
        for (const postResponse of [{ id: -1 }, { tag_name: 'v9.9.9' }, { body: 'wrong candidate' }, { prerelease: true }]) {
          const gate = fixtureClient('draft-hidden-post-conflict', { postResponse })
          assert.throws(() => gate.execute(), /identity/)
          assert.equal(gate.effects().stableUploads, 0); assert.equal(gate.effects().stablePatches, 0)
          assert.equal(gate.stableCreates, 1)
        }
      }
    })
    else console.log('SKIP 生产 CLI/native installed-package end-to-end: requires Windows; pure gates and Windows rejection remain tested on this platform')
    check('native canary: POST 后 /releases 延迟可见时按次重试，普通读取不等待', () => {
      const rc = awaitableReleaseModule
      const retryShared = getHeadPack('canary.93')
      const runRetryFixture = ({ lagReads = 0, verifyFastFail = false } = {}) => {
        const { snapshot, sha, tree, formal, canary, pack } = retryShared
        const start = Date.parse('2026-01-01T00:00:00Z')
        const qa = generateKeyPairSync('ed25519'), releaseKey = generateKeyPairSync('ed25519'), issuer = { repo: rc.REPO, workflow: rc.WORKFLOW, runId: 123, runAttempt: 1, sha: 'c'.repeat(40) }
        const trustedKeys = { qa: { role: 'qa', publicKey: qa.publicKey.export({ type: 'spki', format: 'pem' }) }, release: { role: 'release', publicKey: releaseKey.publicKey.export({ type: 'spki', format: 'pem' }) } }
        const checks = { repo: issuer.repo, sha, tree, runId: 456, workflowPath: '.github/workflows/ci.yml', status: 'completed', conclusion: 'success', jobs: rc.REQUIRED_CHECKS.map(name => ({ name, status: 'completed', conclusion: 'success', headSha: sha })) }
        const qaEvidence = rc.signEnvelope('qa', { repo: issuer.repo, prodSha: sha, testedTree: tree, verdict: 'PASS', checks, commands: [{ command: 'npm test', exitCode: 0 }], observedAt: start - 1 }, { keyId: 'qa', issuer: { ...issuer, runId: 124 }, privateKey: qa.privateKey })
        const env = { ...process.env, GH_TOKEN: 'synthetic', NPM_TOKEN: 'synthetic', RELEASE_TRUSTED_KEYS: JSON.stringify(trustedKeys), RELEASE_KEY_ID: 'release', RELEASE_PRIVATE_KEY: releaseKey.privateKey.export({ type: 'pkcs8', format: 'pem' }), GITHUB_ACTIONS: 'true', GITHUB_REPOSITORY: issuer.repo, GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_REF: 'refs/heads/main', GITHUB_WORKFLOW_REF: `${issuer.repo}/.github/workflows/release.yml@refs/heads/main`, GITHUB_SHA: issuer.sha, GITHUB_RUN_ID: '123', GITHUB_RUN_ATTEMPT: '1' }
        const dispatchRequest = rc.dispatchIdentity({ operationId: rc.digest({ test: 'canary-retry', lagReads, verifyFastFail }), phase: 'canary', ref: sha, qaRun: '124', canaryNumber: '93' })
        Object.assign(env, { RELEASE_OPERATION_ID: dispatchRequest.operationId, RELEASE_OPERATION_KEY: dispatchRequest.operationKey, RELEASE_PHASE: 'canary', RELEASE_REF: sha, RELEASE_CANDIDATE: '', RELEASE_QA_RUN: '124', RELEASE_CANARY_NUMBER: '93' })
        const promotionHeads = [sha, 'a'.repeat(40), 'b'.repeat(40), 'd'.repeat(40)], promotionBases = ['prod', 'test', 'dev'], promotionSources = ['test', 'dev', 'agent/fixture'], promotionBaseHeads = ['1', '2', '3'].map(s => s.repeat(40))
        const releases = [], stored = new Map(), tags = new Map([['v0.0.1', 'e'.repeat(40)]]), registry = new Map([['0.0.1', { version: '0.0.1', name: 'dsh-paper-workbench', dist: { integrity: pack.packageIntegrity.stable } }]])
        const sleeps = []
        let postDone = false, postReads = 0, publishes = 0, nextAsset = 1
        const nativeRun = () => ({ id: 123, repository: { full_name: issuer.repo }, path: issuer.workflow, event: 'workflow_dispatch', head_branch: 'main', head_sha: issuer.sha, run_attempt: 1, display_title: dispatchRequest.marker, created_at: '2026-01-01T00:00:00Z', status: 'in_progress', conclusion: null })
        const client = createReleaseClient({ env, clock: () => start + 1000, sleep: ms => sleeps.push(ms), run: (bin, args, options = {}) => {
          const ok = value => ({ status: 0, stdout: typeof value === 'string' ? value : JSON.stringify(value), stderr: '' })
          if (bin === 'gh') {
            if (args[0] === 'run' && args[1] === 'download') { const qaDownload = args[args.indexOf('--name') + 1] === 'release-qa'; writeFileSync(path.join(args[args.indexOf('--dir') + 1], qaDownload ? 'qa.json' : 'release-request.json'), JSON.stringify(qaDownload ? qaEvidence : dispatchRequest)); return ok('') }
            if (args[0] === 'release' && args[1] === 'upload') {
              const target = releases.find(r => r.tag_name === args[2]), bytes = readFileSync(args[3]), id = nextAsset++, name = path.basename(args[3])
              stored.set(id, bytes); target.assets.push({ id, name, size: bytes.length }); return ok('')
            }
            const endpoint = args[1], url = endpoint.split('?')[0], method = args.includes('--method') ? args[args.indexOf('--method') + 1] : 'GET', body = options.input ? JSON.parse(options.input) : null
            let value
            if (url.endsWith('/git/ref/heads/prod')) value = { object: { sha } }
            else if (url.includes('/git/commits/')) { const commitSha = url.split('/').at(-1), i = promotionHeads.indexOf(commitSha); value = { sha: commitSha, tree: { sha: tree }, parents: (i >= 0 && i < 3 ? [promotionBaseHeads[i], promotionHeads[i + 1]] : ['4'.repeat(40)]).map(s => ({ sha: s })) } }
            else if (url.includes('/commits/') && url.endsWith('/pulls')) { const i = promotionHeads.indexOf(url.split('/').at(-2)); value = [{ number: 7 + i, base: { ref: promotionBases[i] }, merge_commit_sha: promotionHeads[i], merged_at: '2026-01-01' }] }
            else if (/\/pulls\/[789]$/.test(url)) { const i = Number(url.split('/').at(-1)) - 7; value = { number: 7 + i, merged: true, merge_commit_sha: promotionHeads[i], base: { ref: promotionBases[i], sha: promotionBaseHeads[i], repo: { full_name: issuer.repo } }, head: { ref: promotionSources[i], sha: promotionHeads[i + 1], repo: { full_name: issuer.repo } } } }
            else if (url.includes('/actions/workflows/ci.yml/runs')) value = nativeList('workflow_runs', [{ id: 456, head_sha: sha, head_branch: 'prod', event: 'push', repository: { full_name: issuer.repo }, path: '.github/workflows/ci.yml', status: 'completed', conclusion: 'success' }])
            else if (url.includes('/actions/workflows/release.yml/runs')) value = nativeList('workflow_runs', [nativeRun()])
            else if (url.endsWith('/actions/runs/456/jobs')) value = nativeList('jobs', checks.jobs.map(j => ({ ...j, head_sha: sha })))
            else if (url.endsWith('/actions/runs/123/jobs')) value = nativeList('jobs', [{ name: 'Validate explicit release request', status: 'completed', conclusion: 'success' }])
            else if (url.endsWith('/actions/runs/123')) value = nativeRun()
            else if (url.endsWith('/actions/runs/124')) value = { ...nativeRun(), id: 124, status: 'completed', conclusion: 'success' }
            else if (url.includes('/git/ref/tags/')) { const name = url.split('/tags/')[1], tagged = tags.get(name); value = tagged ? { ref: `refs/tags/${name}`, object: { type: 'commit', sha: tagged } } : null }
            else if (url.endsWith('/git/refs') && method === 'POST') { tags.set(body.ref.replace('refs/tags/', ''), body.sha); value = { object: { type: 'commit', sha: body.sha } } }
            else if (url.includes('/releases/assets/')) { const bytes = stored.get(Number(url.split('/').at(-1))); return ok(bytes.toString('utf8')) }
            else if (/\/releases\/\d+\/assets$/.test(url)) value = releases.find(r => r.id === Number(url.split('/').at(-2))).assets
            else if (url.endsWith('/releases') && method === 'POST') { value = { ...body, id: 99, assets: [] }; releases.push(value); postDone = true }
            else if (/\/releases\/\d+$/.test(url)) value = releases.find(r => r.id === Number(url.split('/').at(-1)))
            else if (url.endsWith('/releases')) { if (postDone) { postReads++; value = postReads <= lagReads ? [] : releases } else value = releases }
            else throw new Error(`Unexpected synthetic GitHub endpoint ${endpoint}`)
            if (args.includes('--include')) return value === null ? { status: 1, stdout: 'HTTP/2.0 404 Not Found\n\n{}' } : ok('HTTP/2.0 200 OK\n\n' + JSON.stringify(value))
            return ok(value)
          }
          if (bin === 'npm') {
            if (args[0] === 'view') {
              if (args.includes('dist-tags')) return ok({ latest: '0.0.1' })
              const version = args[1].split('@')[1], meta = registry.get(version)
              return !meta ? { status: 1, stdout: '{"error":{"code":"E404"}}', stderr: '' } : ok(args.includes('dist.integrity') ? JSON.stringify(meta.dist.integrity) : meta)
            }
            if (args[0] === 'publish') { publishes++; registry.set(canary, { name: 'dsh-paper-workbench', version: canary, dist: { integrity: pack.packageIntegrity.canary } }); return ok('') }
            if (args[0] === 'pack' && args[1]?.startsWith('dsh-paper-workbench@')) {
              const dest = args[args.indexOf('--pack-destination') + 1]
              writeFileSync(path.join(dest, path.basename(pack.files.canary)), readFileSync(pack.files.canary))
              return ok([{ filename: path.basename(pack.files.canary) }])
            }
          }
          const fast = interceptFastLocal(bin, args, options, retryShared)
          if (fast) return fast
          return commandRun(bin, args, options)
        } })
        if (verifyFastFail) {
          const fakeState = rc.createCandidate({ repo: issuer.repo, prodSha: sha, testedTree: tree, formalVersion: formal, canaryVersion: canary, qaEvidence, packageIntegrity: pack.packageIntegrity, businessDigest: pack.businessDigest, lastStable: { version: '0.0.1', sha: 'e'.repeat(40), integrity: pack.packageIntegrity.stable } }, { keyId: 'release', issuer, privateKey: releaseKey.privateKey, trustedKeys, checks, now: start })
          assert.throws(() => client.verifyState(fakeState, 'probe'), /unknown\/ambiguous candidate/)
          assert.deepEqual(sleeps, [])
          return
        }
        const runWorkflow = () => client.workflow({ phase: 'canary', ref: sha, snapshot, canaryNumber: '93', qaRun: '124' })
        if (lagReads >= 4) {
          assert.throws(runWorkflow, /unknown\/ambiguous candidate/)
          assert.equal(publishes, 0)
          assert.equal(postReads, 4)
          assert.deepEqual(sleeps, [1500, 1500, 1500])
          return
        }
        if (process.platform === 'win32') {
          const res = runWorkflow()
          assert.equal(res.projection.health, 'healthy')
        } else {
          assert.throws(runWorkflow, /canary registry\/install\/Windows smoke failed/)
        }
        assert.equal(publishes, 1)
        assert.equal(postReads, lagReads + 1)
        assert.deepEqual(sleeps, Array(lagReads).fill(1500))
      }
      runRetryFixture({ verifyFastFail: true })
      runRetryFixture({ lagReads: 1 })
      runRetryFixture({ lagReads: 2 })
      runRetryFixture({ lagReads: 4 })
    })
    check('native canary: 发布后 npm CDN 延迟可见时等待重试并通过冒烟，失败时透出原因且不泄露凭据', () => {
      const rc = awaitableReleaseModule
      const cdnShared = getHeadPack('canary.94')
      const runCdnLagFixture = ({ viewMisses = 0, packMisses = 0 } = {}) => {
        const { snapshot, sha, tree, formal, canary, pack } = cdnShared
        const start = Date.parse('2026-01-01T00:00:00Z')
        const qa = generateKeyPairSync('ed25519'), releaseKey = generateKeyPairSync('ed25519'), issuer = { repo: rc.REPO, workflow: rc.WORKFLOW, runId: 123, runAttempt: 1, sha: 'c'.repeat(40) }
        const trustedKeys = { qa: { role: 'qa', publicKey: qa.publicKey.export({ type: 'spki', format: 'pem' }) }, release: { role: 'release', publicKey: releaseKey.publicKey.export({ type: 'spki', format: 'pem' }) } }
        const checks = { repo: issuer.repo, sha, tree, runId: 456, workflowPath: '.github/workflows/ci.yml', status: 'completed', conclusion: 'success', jobs: rc.REQUIRED_CHECKS.map(name => ({ name, status: 'completed', conclusion: 'success', headSha: sha })) }
        const qaEvidence = rc.signEnvelope('qa', { repo: issuer.repo, prodSha: sha, testedTree: tree, verdict: 'PASS', checks, commands: [{ command: 'npm test', exitCode: 0 }], observedAt: start - 1 }, { keyId: 'qa', issuer: { ...issuer, runId: 124 }, privateKey: qa.privateKey })
        const env = { ...process.env, GH_TOKEN: 'synthetic', NPM_TOKEN: 'synthetic', RELEASE_TRUSTED_KEYS: JSON.stringify(trustedKeys), RELEASE_KEY_ID: 'release', RELEASE_PRIVATE_KEY: releaseKey.privateKey.export({ type: 'pkcs8', format: 'pem' }), GITHUB_ACTIONS: 'true', GITHUB_REPOSITORY: issuer.repo, GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_REF: 'refs/heads/main', GITHUB_WORKFLOW_REF: `${issuer.repo}/.github/workflows/release.yml@refs/heads/main`, GITHUB_SHA: issuer.sha, GITHUB_RUN_ID: '123', GITHUB_RUN_ATTEMPT: '1' }
        const dispatchRequest = rc.dispatchIdentity({ operationId: rc.digest({ test: 'cdn-lag', viewMisses, packMisses }), phase: 'canary', ref: sha, qaRun: '124', canaryNumber: '94' })
        Object.assign(env, { RELEASE_OPERATION_ID: dispatchRequest.operationId, RELEASE_OPERATION_KEY: dispatchRequest.operationKey, RELEASE_PHASE: 'canary', RELEASE_REF: sha, RELEASE_CANDIDATE: '', RELEASE_QA_RUN: '124', RELEASE_CANARY_NUMBER: '94' })
        const promotionHeads = [sha, 'a'.repeat(40), 'b'.repeat(40), 'd'.repeat(40)], promotionBases = ['prod', 'test', 'dev'], promotionSources = ['test', 'dev', 'agent/fixture'], promotionBaseHeads = ['1', '2', '3'].map(s => s.repeat(40))
        const releases = [], stored = new Map(), tags = new Map([['v0.0.1', 'e'.repeat(40)]]), registry = new Map([['0.0.1', { version: '0.0.1', name: 'dsh-paper-workbench', dist: { integrity: pack.packageIntegrity.stable } }]])
        const sleeps = []
        let viewPostPublish = 0, packPostPublish = 0, published = false, nextAsset = 1
        const nativeRun = () => ({ id: 123, repository: { full_name: issuer.repo }, path: issuer.workflow, event: 'workflow_dispatch', head_branch: 'main', head_sha: issuer.sha, run_attempt: 1, display_title: dispatchRequest.marker, created_at: '2026-01-01T00:00:00Z', status: 'in_progress', conclusion: null })
        const client = createReleaseClient({ env, clock: () => start + 1000, sleep: ms => sleeps.push(ms), run: (bin, args, options = {}) => {
          const ok = value => ({ status: 0, stdout: typeof value === 'string' ? value : JSON.stringify(value), stderr: '' })
          if (bin === 'gh') {
            if (args[0] === 'run' && args[1] === 'download') { const qaDownload = args[args.indexOf('--name') + 1] === 'release-qa'; writeFileSync(path.join(args[args.indexOf('--dir') + 1], qaDownload ? 'qa.json' : 'release-request.json'), JSON.stringify(qaDownload ? qaEvidence : dispatchRequest)); return ok('') }
            if (args[0] === 'release' && args[1] === 'upload') {
              const target = releases.find(r => r.tag_name === args[2]), bytes = readFileSync(args[3]), id = nextAsset++, name = path.basename(args[3])
              stored.set(id, bytes); target.assets.push({ id, name, size: bytes.length }); return ok('')
            }
            const endpoint = args[1], url = endpoint.split('?')[0], method = args.includes('--method') ? args[args.indexOf('--method') + 1] : 'GET', body = options.input ? JSON.parse(options.input) : null
            let value
            if (url.endsWith('/git/ref/heads/prod')) value = { object: { sha } }
            else if (url.includes('/git/commits/')) { const commitSha = url.split('/').at(-1), i = promotionHeads.indexOf(commitSha); value = { sha: commitSha, tree: { sha: tree }, parents: (i >= 0 && i < 3 ? [promotionBaseHeads[i], promotionHeads[i + 1]] : ['4'.repeat(40)]).map(s => ({ sha: s })) } }
            else if (url.includes('/commits/') && url.endsWith('/pulls')) { const i = promotionHeads.indexOf(url.split('/').at(-2)); value = [{ number: 7 + i, base: { ref: promotionBases[i] }, merge_commit_sha: promotionHeads[i], merged_at: '2026-01-01' }] }
            else if (/\/pulls\/[789]$/.test(url)) { const i = Number(url.split('/').at(-1)) - 7; value = { number: 7 + i, merged: true, merge_commit_sha: promotionHeads[i], base: { ref: promotionBases[i], sha: promotionBaseHeads[i], repo: { full_name: issuer.repo } }, head: { ref: promotionSources[i], sha: promotionHeads[i + 1], repo: { full_name: issuer.repo } } } }
            else if (url.includes('/actions/workflows/ci.yml/runs')) value = nativeList('workflow_runs', [{ id: 456, head_sha: sha, head_branch: 'prod', event: 'push', repository: { full_name: issuer.repo }, path: '.github/workflows/ci.yml', status: 'completed', conclusion: 'success' }])
            else if (url.includes('/actions/workflows/release.yml/runs')) value = nativeList('workflow_runs', [nativeRun()])
            else if (url.endsWith('/actions/runs/456/jobs')) value = nativeList('jobs', checks.jobs.map(j => ({ ...j, head_sha: sha })))
            else if (url.endsWith('/actions/runs/123/jobs')) value = nativeList('jobs', [{ name: 'Validate explicit release request', status: 'completed', conclusion: 'success' }])
            else if (url.endsWith('/actions/runs/123')) value = nativeRun()
            else if (url.endsWith('/actions/runs/124')) value = { ...nativeRun(), id: 124, status: 'completed', conclusion: 'success' }
            else if (url.includes('/git/ref/tags/')) { const name = url.split('/tags/')[1], tagged = tags.get(name); value = tagged ? { ref: `refs/tags/${name}`, object: { type: 'commit', sha: tagged } } : null }
            else if (url.endsWith('/git/refs') && method === 'POST') { tags.set(body.ref.replace('refs/tags/', ''), body.sha); value = { object: { type: 'commit', sha: body.sha } } }
            else if (url.includes('/releases/assets/')) { const bytes = stored.get(Number(url.split('/').at(-1))); return ok(bytes.toString('utf8')) }
            else if (/\/releases\/\d+\/assets$/.test(url)) value = releases.find(r => r.id === Number(url.split('/').at(-2))).assets
            else if (url.endsWith('/releases') && method === 'POST') { value = { ...body, id: 99, assets: [] }; releases.push(value) }
            else if (/\/releases\/\d+$/.test(url)) value = releases.find(r => r.id === Number(url.split('/').at(-1)))
            else if (url.endsWith('/releases')) value = releases
            else throw new Error(`Unexpected synthetic GitHub endpoint ${endpoint}`)
            if (args.includes('--include')) return value === null ? { status: 1, stdout: 'HTTP/2.0 404 Not Found\n\n{}' } : ok('HTTP/2.0 200 OK\n\n' + JSON.stringify(value))
            return ok(value)
          }
          if (bin === 'npm') {
            if (args[0] === 'view') {
              if (args.includes('dist-tags')) return ok({ latest: '0.0.1' })
              const version = args[1].split('@')[1], meta = registry.get(version)
              if (published && version === canary && ++viewPostPublish <= viewMisses) return { status: 1, stdout: '{"error":{"code":"E404"}}', stderr: '' }
              return !meta ? { status: 1, stdout: '{"error":{"code":"E404"}}', stderr: '' } : ok(args.includes('dist.integrity') ? JSON.stringify(meta.dist.integrity) : meta)
            }
            if (args[0] === 'publish') { published = true; registry.set(canary, { name: 'dsh-paper-workbench', version: canary, dist: { integrity: pack.packageIntegrity.canary } }); return ok('') }
            if (args[0] === 'pack' && args[1]?.startsWith('dsh-paper-workbench@')) {
              if (++packPostPublish <= packMisses) return { status: 1, signal: null, stdout: 'public-pack-stdout', stderr: 'context '.repeat(90) + `npm ERR! code E404 Not Found token=${env.NPM_TOKEN}` }
              const dest = args[args.indexOf('--pack-destination') + 1]
              writeFileSync(path.join(dest, path.basename(pack.files.canary)), readFileSync(pack.files.canary))
              return ok([{ filename: path.basename(pack.files.canary) }])
            }
          }
          if (bin === 'python') {
            const real = commandRun(bin, args, options)
            return real.status === 0 ? { ...real, stdout: 'PyMuPDF 2.2 advisory banner\n' + real.stdout } : real
          }
          return commandRun(bin, args, options)
        } })
        const runWorkflow = () => client.workflow({ phase: 'canary', ref: sha, snapshot, canaryNumber: '94', qaRun: '124' })
        if (viewMisses >= 30) {
          const expected = process.platform === 'win32'
            ? /canary registry\/install\/Windows smoke failed.*registry version missing/
            : /canary registry\/install\/Windows smoke failed.*real Windows install smoke required/
          assert.throws(runWorkflow, expected)
          return
        }
        if (process.platform === 'win32' && packMisses >= 12) {
          assert.throws(runWorkflow, err => {
            assert.match(err.message, /canary registry\/install\/Windows smoke failed; latest untouched, new canary version required/)
            assert.match(err.message, /"exit":1/)
            assert.match(err.message, /public-pack-stdout/)
            assert.match(err.message, /E404 Not Found/)
            assert.equal(err.message.includes(env.NPM_TOKEN), false)
            return true
          })
          assert.equal(packPostPublish, 12)
          assert.deepEqual(sleeps, Array(11).fill(10000))
          const events = [...stored.values()].map(bytes => JSON.parse(bytes))
          assert.ok(events.some(event => event.kind === 'probe' && event.payload.status === 'unhealthy'))
          assert.equal(tags.has(`v${formal}`), false)
          return
        }
        if (process.platform === 'win32') {
          const res = runWorkflow()
          assert.equal(res.projection.health, 'healthy')
          assert.equal(sleeps.length, viewMisses + packMisses)
        } else {
          assert.throws(runWorkflow, /canary registry\/install\/Windows smoke failed/)
        }
      }
      runCdnLagFixture({ viewMisses: 2, packMisses: 1 })
      runCdnLagFixture({ viewMisses: 30 })
      runCdnLagFixture({ packMisses: 12 })
    })
    check('main history: 原生受保护 controller PR 必须沿第一父链回到精确业务同步锚', () => {
      const rc = awaitableReleaseModule, repo = rc.REPO, oid = n => n.toString(16).padStart(40, '0')
      const prod = oid(1), base = oid(2), sync = oid(3), anchor = oid(4), fix = oid(5), tip = oid(6)
      const blob = (file, n) => ({ path: file, type: 'blob', mode: '100644', sha: oid(n) })
      const business = blob('lib/index.js', 31), control = 'scripts/release-candidate-cli.mjs'
      const entries = { 11: [business, blob(control, 32)], 12: [blob('lib/index.js', 30), blob(control, 33)], 13: [business, blob(control, 33)], 14: [business, blob(control, 34)] }
      const commit = (sha, tree, parents) => ({ sha, tree: { sha: oid(tree) }, parents: parents.map(sha => ({ sha })) })
      const commits = { [prod]: commit(prod, 11, []), [base]: commit(base, 12, []), [sync]: commit(sync, 13, [base, prod]), [anchor]: commit(anchor, 13, [base, sync]), [fix]: commit(fix, 14, [anchor]), [tip]: commit(tip, 14, [anchor, fix]) }
      const nativeRepo = { id: 1453594476, full_name: repo, name: 'dsh-paper-workbench', url: `https://api.github.com/repos/${repo}` }
      const pr = (number, headRef, headSha, baseSha, merge) => ({ id: number + 1000, number, merged: true, merged_at: '2026-01-01T00:00:00Z', base: { ref: 'main', sha: baseSha, repo: { ...nativeRepo } }, head: { ref: headRef, sha: headSha, repo: { ...nativeRepo } }, merge_commit_sha: merge })
      const prs = { 174: pr(174, 'agent/release-main-sync-131-20261207T1131z', sync, base, anchor), 175: pr(175, 'agent/controller-fix', fix, anchor, tip) }
      const ci = { id: 200, run_attempt: 2, check_suite_id: 300, repository: nativeRepo, path: '.github/workflows/ci.yml', event: 'pull_request', head_sha: fix, head_branch: 'agent/controller-fix', status: 'completed', conclusion: 'success', pull_requests: [{ number: 175, head: prs[175].head, base: prs[175].base }] }
      const jobs = rc.REQUIRED_CHECKS.map((name, i) => ({ id: 400 + i, name, head_sha: fix, status: 'completed', conclusion: 'success' }))
      const checks = jobs.map(j => ({ ...j, app: { id: 15368, slug: 'github-actions' }, check_suite: { id: 300 }, details_url: `https://github.com/${repo}/actions/runs/200/job/${j.id}` }))
      const protection = { enforce_admins: { enabled: true }, allow_force_pushes: { enabled: false }, allow_deletions: { enabled: false }, required_pull_request_reviews: { required_approving_review_count: 0 }, required_status_checks: { checks: rc.REQUIRED_CHECKS.map(context => ({ context, app_id: 15368 })) } }
      let writes = 0
      const observe = (mutate = () => {}) => createReleaseClient({ env: { GH_TOKEN: 'test-fixture-only' }, run: (bin, args) => {
        if (bin !== 'gh' || args[0] !== 'api' || (args.includes('--method') && args[args.indexOf('--method') + 1] !== 'GET')) { writes++; throw new Error('unexpected side effect') }
        const url = new URL(`https://api.github.com/${args[1]}`), suffix = url.pathname.slice(`/repos/${repo}/`.length)
        let value
        if (suffix === 'git/ref/heads/main') value = { object: { sha: tip } }
        else if (suffix.startsWith('git/commits/')) value = commits[suffix.split('/').at(-1)]
        else if (suffix.startsWith('git/trees/')) value = { sha: suffix.split('/').at(-1), truncated: false, tree: entries[parseInt(suffix.split('/').at(-1), 16)] }
        else if (suffix === `commits/${tip}/pulls`) value = [prs[175]]
        else if (suffix === `commits/${anchor}/pulls`) value = [prs[174]]
        else if (suffix.startsWith('pulls/')) value = prs[suffix.split('/').at(-1)]
        else if (suffix === 'branches/main/protection') value = protection
        else if (suffix === 'actions/workflows/ci.yml/runs') value = { total_count: 1, workflow_runs: [ci] }
        else if (suffix === 'actions/runs/200') value = ci
        else if (suffix === 'actions/runs/200/attempts/2/jobs') value = { total_count: jobs.length, jobs }
        else if (suffix === `commits/${fix}/check-runs`) value = { total_count: checks.length, check_runs: checks }
        else throw new Error(`unexpected main history endpoint: ${suffix}`)
        value = structuredClone(value); value = mutate(suffix, value, Number(url.searchParams.get('page'))) ?? value
        return { status: 0, stdout: JSON.stringify(value) }
      } }).verifyMainSync({ prodSha: prod }, { testedTree: oid(11) })
      const result = observe()
      assert.equal(result.mainSha, tip); assert.equal(result.anchor.mergeSha, anchor); assert.equal(result.anchor.pr, 174)
      assert.deepEqual(result.repairs, [{ pr: 175, headSha: fix, baseSha: anchor, mergeSha: tip, runId: 200, runAttempt: 2 }])
      const reject = (route, mutate) => assert.throws(() => observe((name, value) => { if (name === route) mutate(value) }))
      for (const route of [`commits/${tip}/pulls`, `commits/${anchor}/pulls`]) {
        const filler = Array.from({ length: 100 }, (_, i) => ({ number: 10000 + i }))
        assert.equal(observe((name, value, page) => name === route ? page === 1 ? filler : value : undefined).mainSha, tip)
        assert.throws(() => observe((name, value) => name === route ? { pull_requests: value, total_count: value.length } : undefined), /GitHub/)
        assert.throws(() => observe((name, value, page) => name === route ? page <= 2 ? filler : value : undefined), /GitHub/)
      }
      // Native Actions uses compact id/url/name repositories; PR details also
      // carry full_name. Both shapes must prove the same immutable repository.
      assert.equal(observe((route, v) => { if (route === 'actions/runs/200') for (const side of ['head', 'base']) delete v.pull_requests[0][side].repo.full_name }).mainSha, tip)
      for (const change of [
        v => v.pull_requests.push({ ...v.pull_requests[0], number: 999, base: { sha: base, ref: 'dev' } }),
        v => v.pull_requests.push(v.pull_requests[0]),
        v => { v.pull_requests[0].head.repo.full_name = 'foreign/repo'; v.pull_requests[0].base.ref = 'dev' },
        v => { v.pull_requests[0].head.ref = 'agent/other' },
        v => { v.pull_requests[0].number = '175' },
        v => { v.pull_requests[0].head.sha = fix.slice(1) },
        v => { delete v.pull_requests },
        v => { v.pull_requests = {} },
        v => { v.pull_requests = [null] },
        ...['head', 'base'].flatMap(side => [
          v => { v.pull_requests[0][side].repo.id++ },
          v => { delete v.pull_requests[0][side].repo.id },
          v => { v.pull_requests[0][side].repo.url = 'https://api.github.com/repos/foreign/repo' },
          v => { v.pull_requests[0][side].repo.name = 'foreign' },
          v => { v.pull_requests[0][side].ref += '-other' },
          v => { v.pull_requests[0][side].sha = prod },
        ]),
      ]) reject('actions/runs/200', change)
      for (const [route, field] of [['actions/workflows/ci.yml/runs', 'workflow_runs'], ['actions/runs/200/attempts/2/jobs', 'jobs'], [`commits/${fix}/check-runs`, 'check_runs']]) {
        for (const change of [
          v => { delete v.total_count },
          ...[null, '6', -1, 1.5, 1e100].map(count => v => { v.total_count = count }),
          v => { delete v[field] },
          v => { v[field] = {} },
          v => { v.total_count++ },
          v => { v[field].push(v[field][0]); v.total_count++ },
        ]) reject(route, change)
        assert.throws(() => observe((name, v) => name === route ? v[field] : undefined), /GitHub/, 'object endpoint must not accept a bare array')
        // Each list spans a full page and an explicit terminal page. Unrelated
        // native rows may be present but may not hide a missing matrix row.
        const filler = Array.from({ length: 100 }, (_, i) => ({ id: 10000 + i, name: `unrelated-${i}` }))
        const paged = (name, v, page) => name === route ? { total_count: 100 + v[field].length, [field]: page === 1 ? structuredClone(filler) : v[field] } : undefined
        assert.equal(observe(paged).mainSha, tip)
        for (const mode of ['repeat', 'short', 'count-drift', 'missing-count', 'oversize']) assert.throws(() => observe((name, v, page) => {
          const result = paged(name, v, page)
          if (!result) return
          if (mode === 'repeat' && page === 2) result[field] = filler
          if (mode === 'short' && page === 1) result[field].pop()
          if (mode === 'count-drift' && page === 2) result.total_count++
          if (mode === 'missing-count' && page === 2) delete result.total_count
          if (mode === 'oversize' && page === 1) result[field].push({ id: 20000 })
          return result
        }), /GitHub/, `${field}: ${mode}`)
      }
      reject('branches/main/protection', v => { v.enforce_admins.enabled = false })
      reject('branches/main/protection', v => { v.required_status_checks.checks[0].app_id = 1 })
      reject('branches/main/protection', v => { v.required_pull_request_reviews.bypass_pull_request_allowances = { users: [{}] } })
      for (const change of [v => { v.workflow_runs[0].head_sha = prod }, v => { v.workflow_runs[0].head_branch = 'agent/other' }, v => { v.total_count = 2 }, v => { v.workflow_runs.push(v.workflow_runs[0]); v.total_count++ }]) reject('actions/workflows/ci.yml/runs', change)
      for (const change of [v => { v.conclusion = 'failure' }, v => { v.head_sha = prod }, v => { v.head_branch = 'agent/other' }, v => { v.pull_requests[0].base.sha = base }, v => { v.repository.full_name = 'other/repo' }, v => { v.id++ }, v => { v.run_attempt++ }]) reject('actions/runs/200', change)
      assert.equal(observe((route, v) => { if (route === 'actions/runs/200') v.pull_requests = [] }).mainSha, tip)
      for (const change of [v => { v.jobs[0].head_sha = prod }, v => { v.jobs[0].conclusion = 'skipped' }, v => { v.jobs.push(v.jobs[0]); v.total_count++ }, v => { v.jobs.pop() }, v => { v.total_count++ }]) reject('actions/runs/200/attempts/2/jobs', change)
      for (const change of [v => { v.check_runs[0].app.id = 1 }, v => { v.check_runs[0].details_url += '0' }, v => { v.check_runs[0].check_suite.id++ }, v => { v.check_runs[0].head_sha = prod }, v => { v.check_runs[0].conclusion = 'failure' }]) reject(`commits/${fix}/check-runs`, change)
      for (const number of [174, 175]) for (const change of [v => { v.base.sha = prod }, v => { v.base.ref = 'dev' }, v => { v.head.sha = prod }, v => { v.merge_commit_sha = prod }, v => { v.head.repo.full_name = 'other/repo' }]) reject(`pulls/${number}`, change)
      reject(`commits/${tip}/pulls`, v => v.push(v[0])); reject(`commits/${anchor}/pulls`, v => v.splice(0))
      reject(`git/commits/${tip}`, v => v.parents.reverse()); reject(`git/commits/${sync}`, v => v.parents.reverse())
      reject(`git/commits/${fix}`, v => { v.parents = [{ sha: prod }] })
      reject(`git/commits/${anchor}`, v => { v.tree.sha = oid(14) })
      for (const change of [v => { v.truncated = true }, v => { v.sha = oid(15) }, v => { v.tree[0].sha = oid(35) }, v => { v.tree[1].mode = '100755' }, v => { v.tree[1].type = 'commit' }, v => v.tree.push(v.tree[0]), v => v.tree.pop()]) reject(`git/trees/${oid(14)}`, change)
      // A disallowed intermediate commit remains disallowed after its revert.
      const interim = oid(7); commits[interim] = commit(interim, 15, [anchor]); entries[15] = [blob('lib/index.js', 36), blob(control, 33)]; commits[fix].parents = [{ sha: interim }]
      assert.throws(() => observe(), /non-controller/)
      assert.equal(writes, 0)
    })
    check('prod->main 仅允许保留可信 main 既有控制器更新且禁止业务文件漂移', () => {
      const rc = awaitableReleaseModule
      const shaOf = c => c.repeat(40)
      const sha = shaOf('a'), tree = shaOf('b'), baseSha = shaOf('8'), mainSha = shaOf('9'), mainTree = shaOf('d'), baseTree = shaOf('e'), syncHeadSha = shaOf('f')
      const entry = (p, s = shaOf('1')) => ({ path: p, mode: '100644', type: 'blob', sha: s })
      const prodEntries = [entry('package.json'), entry('lib/index.js'), entry('scripts/release-candidate-cli.mjs', shaOf('2')), entry('scripts/test-release-safety.mjs', shaOf('3'))]
      const baseEntries = [entry('package.json', shaOf('4')), entry('lib/index.js', shaOf('5')), entry('scripts/release-candidate-cli.mjs', shaOf('6')), entry('scripts/test-release-safety.mjs', shaOf('7'))]
      const mainEntries = [entry('package.json'), entry('lib/index.js'), entry('scripts/release-candidate-cli.mjs', shaOf('6')), entry('scripts/test-release-safety.mjs', shaOf('7'))]
      assert.deepEqual(rc.validateMainTreeDiff({ mainEntries, prodEntries, baseEntries }), ['scripts/release-candidate-cli.mjs', 'scripts/test-release-safety.mjs'])
      assert.throws(() => rc.validateMainTreeDiff({ mainEntries: [entry('package.json', shaOf('c')), ...mainEntries.slice(1)], prodEntries, baseEntries }), /non-controller path drift/)
      assert.throws(() => rc.validateMainTreeDiff({ mainEntries: [...mainEntries, entry('EXTRA.txt', shaOf('c'))], prodEntries, baseEntries }), /non-controller path drift/)
      assert.throws(() => rc.validateMainTreeDiff({ mainEntries: [entry('package.json'), entry('lib/index.js'), entry('scripts/release-candidate-cli.mjs', shaOf('c')), entry('scripts/test-release-safety.mjs', shaOf('7'))], prodEntries, baseEntries }), /prior trusted main/)
      assert.throws(() => rc.validateMainTreeDiff({ mainEntries: [...mainEntries, mainEntries[0]], prodEntries, baseEntries }), /duplicate/)

      const repo = rc.REPO
      const syncPr = { number: 201, merged: true, base: { ref: 'main', sha: baseSha, repo: { full_name: repo } }, head: { ref: 'agent/release-main-sync-v1.3.0', sha: syncHeadSha, repo: { full_name: repo } }, merge_commit_sha: mainSha }
      const syncArgs = { base: 'main', head: syncPr.head.ref, mergeSha: mainSha, headSha: syncHeadSha, mergeCommit: { sha: mainSha, tree: { sha: mainTree }, parents: [{ sha: baseSha }, { sha: syncHeadSha }] }, headCommit: { sha: syncHeadSha, tree: { sha: mainTree }, parents: [{ sha: baseSha }, { sha: sha }] }, testedTree: tree, prodSha: sha, prodCommit: { sha, tree: { sha: tree } }, mainTreeDiff: { mainEntries, prodEntries, baseEntries } }
      assert.equal(rc.validatePromotion(syncPr, syncArgs).number, 201)
      // PR174's real ISO separator must pass the same gate as future refs.
      for (const ref of ['agent/release-main-sync-131-20261207T1131z', 'agent/release-main-sync-131-20261207t1131z']) {
        assert.equal(rc.validatePromotion({ ...syncPr, head: { ...syncPr.head, ref } }, { ...syncArgs, head: ref }).number, 201)
      }
      for (const ref of ['Agent/release-main-sync-131-20261207T1131z', 'agent/release-main-sync-ABC', 'agent/release-main-sync-131-T1131z', 'agent/release-main-sync-131-20261207T1131Z', 'agent/other-branch']) {
        assert.throws(() => rc.validatePromotion({ ...syncPr, head: { ...syncPr.head, ref } }, { ...syncArgs, head: ref }), /direction/)
      }
      assert.throws(() => rc.validatePromotion({ ...syncPr, head: { ...syncPr.head, ref: 'agent/other-branch' } }, { ...syncArgs, head: 'agent/other-branch' }), /direction/)
      assert.throws(() => rc.validatePromotion(syncPr, { ...syncArgs, headCommit: { ...syncArgs.headCommit, parents: [{ sha: baseSha }, { sha: shaOf('c') }] } }), /parent/)
      assert.throws(() => rc.validatePromotion(syncPr, { ...syncArgs, prodCommit: { sha, tree: { sha: shaOf('c') } } }), /tree mismatch/)

      // Canonical close envelope & CLI verify-close + verifyState reconcile trusted-main controller preservation.
      const closeShared = getHeadPack('canary.95')
      const snap = closeShared.snapshot, realProdSha = closeShared.sha, realProdTree = closeShared.tree, formal = closeShared.formal, canary = closeShared.canary, pack = closeShared.pack
      const start = Date.parse('2026-01-01T00:00:00Z'), stableAt = start + 86400000
      const qaKey = generateKeyPairSync('ed25519'), relKey = generateKeyPairSync('ed25519'), issuer = { repo, workflow: rc.WORKFLOW, runId: 123, runAttempt: 1, sha: shaOf('c') }
      const trustedKeys = { qa: { role: 'qa', publicKey: qaKey.publicKey.export({ type: 'spki', format: 'pem' }) }, release: { role: 'release', publicKey: relKey.publicKey.export({ type: 'spki', format: 'pem' }) } }
      const checks = { repo, sha: realProdSha, tree: realProdTree, runId: 456, workflowPath: '.github/workflows/ci.yml', status: 'completed', conclusion: 'success', jobs: rc.REQUIRED_CHECKS.map(name => ({ name, status: 'completed', conclusion: 'success', headSha: realProdSha })) }
      const qaEvidence = rc.signEnvelope('qa', { repo, prodSha: realProdSha, testedTree: realProdTree, verdict: 'PASS', checks, commands: [{ command: 'npm test', exitCode: 0 }], observedAt: start - 1 }, { keyId: 'qa', issuer: { ...issuer, runId: 124 }, privateKey: qaKey.privateKey })
      let durable = rc.createCandidate({ repo, formalVersion: formal, canaryVersion: canary, prodSha: realProdSha, testedTree: realProdTree, qaEvidence, packageIntegrity: pack.packageIntegrity, businessDigest: pack.businessDigest, lastStable: { version: '0.0.1', sha: shaOf('0'), integrity: pack.packageIntegrity.stable } }, { keyId: 'release', issuer, privateKey: relKey.privateKey, trustedKeys, checks, now: start })
      const addEv = (kind, payload, at) => { durable = rc.appendEvidence(durable, rc.signEnvelope(kind, { candidateId: durable.candidate.payload.id, sequence: durable.events.length + 1, previousEventDigest: rc.envelopeDigest(durable.events.at(-1) || durable.candidate), observedAt: at, ...payload }, { keyId: 'release', issuer, privateKey: relKey.privateKey }), { phase: 'probe', repo, prodSha: realProdSha, testedTree: realProdTree, checks, trustedKeys, now: at }) }
      for (let h = 0; h <= 24; h += 2) addEv('probe', { status: 'healthy', platform: 'win32', registryIntegrity: pack.packageIntegrity.canary, install: true, windowsSmoke: true }, start + h * 3600000)
      addEv('stable-intent', { operationId: rc.digest({ candidateId: durable.candidate.payload.id, phase: 'stable' }), registryBefore: { formalAbsent: true, latest: '0.0.1' }, packageIntegrity: pack.packageIntegrity.stable, prodSha: realProdSha, testedTree: realProdTree, checks }, stableAt)
      addEv('stable', { intentDigest: rc.envelopeDigest(durable.events.at(-1)), registryIntegrity: pack.packageIntegrity.stable, businessDigest: pack.businessDigest, tagSha: realProdSha, githubRelease: true, install: true, windowsSmoke: true }, stableAt + 1000)

      assert.throws(() => rc.appendEvidence(durable, rc.signEnvelope('close', { candidateId: durable.candidate.payload.id, sequence: durable.events.length + 1, previousEventDigest: rc.envelopeDigest(durable.events.at(-1)), observedAt: stableAt + 2000, registryIntegrity: pack.packageIntegrity.stable, tagSha: realProdSha, githubRelease: true, prodSha: realProdSha, mainTree: mainTree, testedTree: realProdTree, controllerHotfixPaths: ['lib/index.js'], mainPrMerged: true }, { keyId: 'release', issuer, privateKey: relKey.privateKey }), { phase: 'probe', repo, prodSha: realProdSha, testedTree: realProdTree, checks, trustedKeys, now: stableAt + 2000 }), /close/)

      let dispatchReq = rc.dispatchIdentity({ operationId: rc.digest({ test: 'main-sync-close' }), phase: 'verify-close', ref: realProdSha, candidate: canary })
      const failedReq = rc.dispatchIdentity({ operationId: rc.digest({ test: 'failed-main-sync-close' }), phase: 'verify-close', ref: realProdSha, candidate: canary })
      const repairTip = shaOf('b'), repairHead = shaOf('a'), repairTree = shaOf('0')
      const repairEntries = mainEntries.map(e => e.path === 'scripts/release-candidate-cli.mjs' ? { ...e, sha: shaOf('a') } : e)
      const repairPr = { number: 202, merged: true, base: { ref: 'main', sha: mainSha, repo: { id: 1453594476, full_name: repo } }, head: { ref: 'agent/controller-repair', sha: repairHead, repo: { id: 1453594476, full_name: repo } }, merge_commit_sha: repairTip }
      const repairJobs = rc.REQUIRED_CHECKS.map((name, i) => ({ id: 5000 + i, name, head_sha: repairHead, status: 'completed', conclusion: 'success' }))
      const failedNative = () => ({ id: 122, repository: { full_name: repo }, path: rc.WORKFLOW, event: 'workflow_dispatch', head_branch: 'main', head_sha: mainSha, run_attempt: 1, display_title: failedReq.marker, created_at: '2026-01-01T00:00:00Z', status: failureMode === 'pending' ? 'in_progress' : 'completed', conclusion: failureMode === 'success' ? 'success' : 'failure' })
      let repairActive = false, failureMode = 'failure', requestSuffix = ''
      const sideEffects = []
      const env = { ...process.env, GH_TOKEN: 'synthetic', NPM_TOKEN: 'synthetic', RELEASE_TRUSTED_KEYS: JSON.stringify(trustedKeys), RELEASE_KEY_ID: 'release', RELEASE_PRIVATE_KEY: relKey.privateKey.export({ type: 'pkcs8', format: 'pem' }), GITHUB_ACTIONS: 'true', GITHUB_REPOSITORY: repo, GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_REF: 'refs/heads/main', GITHUB_WORKFLOW_REF: `${repo}/.github/workflows/release.yml@refs/heads/main`, GITHUB_SHA: issuer.sha, GITHUB_RUN_ID: '123', GITHUB_RUN_ATTEMPT: '1', RELEASE_OPERATION_ID: dispatchReq.operationId, RELEASE_OPERATION_KEY: dispatchReq.operationKey, RELEASE_PHASE: 'verify-close', RELEASE_REF: realProdSha, RELEASE_CANDIDATE: canary, RELEASE_QA_RUN: '', RELEASE_CANARY_NUMBER: '' }
      const stored = new Map(), stableTgz = readFileSync(pack.files.stable), sumsBytes = Buffer.from(`${rc.digest(stableTgz)}  ${path.basename(pack.files.stable)}\n`)
      const candRel = { id: 77, draft: true, prerelease: true, tag_name: `v${canary}`, name: `orca-rc:${durable.candidate.payload.id}`, body: JSON.stringify({ ...durable, events: [] }), assets: [] }
      for (const ev of durable.events) { const aid = stored.size + 1; stored.set(aid, Buffer.from(JSON.stringify(ev))); candRel.assets.push({ id: aid, name: `e-${String(ev.payload.sequence).padStart(6, '0')}-${rc.envelopeDigest(ev)}.json`, size: stored.get(aid).length }) }
      const stableRel = { id: 88, draft: false, prerelease: false, tag_name: `v${formal}`, target_commitish: 'main', body: `Stable from immutable candidate ${durable.candidate.payload.id}.\n\nInstall: see scripts/install.ps1, scripts/install.sh, scripts/install-agent.mjs and skills/install-dsh-paper-workbench/SKILL.md.\n\nOnly package.json.version differs from the canary payload.`, assets: [{ id: 501, name: path.basename(pack.files.stable), size: stableTgz.length }, { id: 502, name: 'SHA256SUMS.txt', size: sumsBytes.length }] }
      stored.set(501, stableTgz); stored.set(502, sumsBytes)
      const promoHeads = [realProdSha, shaOf('4'), shaOf('5'), shaOf('6')], promoBases = ['prod', 'test', 'dev'], promoSources = ['test', 'dev', 'agent/fx'], promoBaseShas = ['1', '2', '3'].map(shaOf)
      let truncateMainTree = false, driftMainNonController = false
      const client = createReleaseClient({ env, clock: () => stableAt + 2000, run: (bin, args, opts = {}) => {
        const ok = v => ({ status: 0, stdout: Buffer.isBuffer(v) && opts.encoding === null ? v : typeof v === 'string' ? v : JSON.stringify(v), stderr: '' })
        if (bin === 'npm') {
          if (args.includes('dist-tags')) return ok({ latest: formal, canary })
          return ok(args.includes('dist.integrity') ? JSON.stringify(pack.packageIntegrity.stable) : { name: 'dsh-paper-workbench', version: formal, dist: { integrity: pack.packageIntegrity.stable } })
        }
        if (bin === 'gh' && args[0] === 'run' && args[1] === 'download') { writeFileSync(path.join(args[args.indexOf('--dir') + 1], 'release-request.json'), JSON.stringify(args[2] === '122' ? failedReq : dispatchReq) + requestSuffix); return ok('') }
        if (bin === 'gh' && args[0] === 'release' && args[1] === 'upload') { sideEffects.push('upload'); const b = readFileSync(args[3]), aid = stored.size + 1; stored.set(aid, b); candRel.assets.push({ id: aid, name: path.basename(args[3]), size: b.length }); return ok('') }
        if (bin === 'gh' && args[0] === 'api') {
          for (const flag of ['--method', '-X']) if (args.includes(flag) && args[args.indexOf(flag) + 1] !== 'GET') sideEffects.push('api-write')
          const url = args[1].split('?')[0]
          let v
          if (url.endsWith('/git/ref/heads/prod')) v = { object: { sha: realProdSha } }
          else if (url.endsWith('/git/ref/heads/main')) v = { object: { sha: repairActive ? repairTip : mainSha } }
          else if (url.endsWith(`/git/commits/${repairTip}`)) v = { sha: repairTip, tree: { sha: repairTree }, parents: [{ sha: mainSha }, { sha: repairHead }] }
          else if (url.endsWith(`/git/commits/${repairHead}`)) v = { sha: repairHead, tree: { sha: repairTree }, parents: [{ sha: mainSha }] }
          else if (url.endsWith(`/git/commits/${mainSha}`)) v = { sha: mainSha, tree: { sha: mainTree }, parents: [{ sha: baseSha }, { sha: syncHeadSha }] }
          else if (url.endsWith(`/git/commits/${syncHeadSha}`)) v = { sha: syncHeadSha, tree: { sha: mainTree }, parents: [{ sha: baseSha }, { sha: realProdSha }] }
          else if (url.endsWith(`/git/commits/${baseSha}`)) v = { sha: baseSha, tree: { sha: baseTree }, parents: [{ sha: shaOf('7') }, { sha: shaOf('c') }] }
          else if (url.includes('/git/commits/')) { const cs = url.split('/').at(-1), idx = promoHeads.indexOf(cs); v = { sha: cs, tree: { sha: realProdTree }, parents: (idx >= 0 && idx < 3 ? [promoBaseShas[idx], promoHeads[idx + 1]] : [shaOf('7')]).map(s => ({ sha: s })) } }
          else if (url.endsWith(`/commits/${mainSha}/pulls`)) v = [{ number: 201, base: { ref: 'main' }, merge_commit_sha: mainSha, merged_at: '2026-01-02' }]
          else if (url.endsWith(`/commits/${repairTip}/pulls`)) v = [{ number: 202, base: { ref: 'main' }, merge_commit_sha: repairTip, merged_at: '2026-01-02' }]
          else if (url.includes('/commits/') && url.endsWith('/pulls')) { const idx = promoHeads.indexOf(url.split('/').at(-2)); v = [{ number: 7 + idx, base: { ref: promoBases[idx] }, merge_commit_sha: promoHeads[idx], merged_at: '2026-01-01' }] }
          else if (url.endsWith('/pulls/201')) v = syncPr
          else if (url.endsWith('/pulls/202')) v = repairPr
          else if (/\/pulls\/[789]$/.test(url)) { const idx = Number(url.split('/').at(-1)) - 7; v = { number: 7 + idx, merged: true, merge_commit_sha: promoHeads[idx], base: { ref: promoBases[idx], sha: promoBaseShas[idx], repo: { full_name: repo } }, head: { ref: promoSources[idx], sha: promoHeads[idx + 1], repo: { full_name: repo } } } }
          else if (url.endsWith(`/git/trees/${mainTree}`)) v = { sha: mainTree, truncated: truncateMainTree, tree: driftMainNonController ? [entry('package.json', shaOf('c')), entry('scripts/release-candidate-cli.mjs', shaOf('6'))] : mainEntries }
          else if (url.endsWith(`/git/trees/${realProdTree}`)) v = { sha: realProdTree, truncated: false, tree: prodEntries }
          else if (url.endsWith(`/git/trees/${baseTree}`)) v = { sha: baseTree, truncated: false, tree: baseEntries }
          else if (url.endsWith(`/git/trees/${repairTree}`)) v = { sha: repairTree, truncated: false, tree: repairEntries }
          else if (url.endsWith('/branches/main/protection')) v = { enforce_admins: { enabled: true }, allow_force_pushes: { enabled: false }, allow_deletions: { enabled: false }, required_pull_request_reviews: {}, required_status_checks: { checks: rc.REQUIRED_CHECKS.map(context => ({ context, app_id: 15368 })) } }
          else if (url.endsWith(`/commits/${repairHead}/check-runs`)) v = nativeList('check_runs', repairJobs.map(j => ({ ...j, app: { id: 15368, slug: 'github-actions' }, check_suite: { id: 789 }, details_url: `https://github.com/${repo}/actions/runs/457/job/${j.id}` })))
          else if (url.endsWith('/actions/runs/457/attempts/2/jobs')) v = nativeList('jobs', repairJobs)
          else if (url.endsWith('/actions/runs/457')) v = { id: 457, run_attempt: 2, check_suite_id: 789, repository: { id: 1453594476, full_name: repo }, path: '.github/workflows/ci.yml', event: 'pull_request', head_sha: repairHead, head_branch: repairPr.head.ref, status: 'completed', conclusion: 'success', pull_requests: [] }
          else if (url.includes('/actions/workflows/ci.yml/runs')) v = args[1].includes(repairHead) ? nativeList('workflow_runs', [{ id: 457, head_sha: repairHead, head_branch: repairPr.head.ref, event: 'pull_request' }]) : nativeList('workflow_runs', [{ id: 456, head_sha: realProdSha, head_branch: 'prod', event: 'push', repository: { full_name: repo }, path: '.github/workflows/ci.yml', status: 'completed', conclusion: 'success' }])
          else if (url.includes('/actions/workflows/release.yml/runs')) v = nativeList('workflow_runs', [failedNative(), ...(failureMode === 'duplicate' ? [{ ...failedNative(), id: 121 }] : []), { id: 123, repository: { full_name: repo }, path: rc.WORKFLOW, event: 'workflow_dispatch', head_branch: 'main', head_sha: env.GITHUB_SHA, run_attempt: 1, display_title: dispatchReq.marker, created_at: '2026-01-01T00:00:00Z', status: 'in_progress', conclusion: null }])
          else if (url.endsWith('/actions/runs/456/jobs')) v = nativeList('jobs', checks.jobs.map(j => ({ ...j, head_sha: realProdSha })))
          else if (url.endsWith('/actions/runs/123/jobs')) v = nativeList('jobs', [{ name: 'Validate explicit release request', status: 'completed', conclusion: 'success' }])
          else if (url.endsWith('/actions/runs/122/jobs')) v = nativeList('jobs', failureMode === 'pending' ? [] : [{ name: 'Validate explicit release request', status: 'completed', conclusion: 'success' }])
          else if (url.endsWith('/actions/runs/122')) v = failedNative()
          else if (url.endsWith('/actions/runs/123')) v = { id: 123, repository: { full_name: repo }, path: rc.WORKFLOW, event: 'workflow_dispatch', head_branch: 'main', head_sha: env.GITHUB_SHA, run_attempt: 1, display_title: dispatchReq.marker, created_at: '2026-01-01T00:00:00Z', status: 'in_progress', conclusion: null }
          else if (url.endsWith(`/git/ref/tags/v${formal}`) || url.endsWith(`/git/ref/tags/v${canary}`)) v = { ref: `refs/tags/${url.split('/tags/')[1]}`, object: { type: 'commit', sha: realProdSha } }
          else if (url.includes('/releases/assets/')) { const b = stored.get(Number(url.split('/').at(-1))); return ok(opts.encoding === null ? b : b.toString('utf8')) }
          else if (url.endsWith(`/releases/${candRel.id}/assets`)) v = candRel.assets
          else if (url.endsWith(`/releases/${stableRel.id}/assets`)) v = stableRel.assets
          else if (url.endsWith(`/releases/tags/v${formal}`)) v = stableRel
          else if (url.endsWith(`/releases/${stableRel.id}`)) v = stableRel
          else if (url.endsWith(`/releases/${candRel.id}`)) v = candRel
          else if (url.endsWith('/releases')) v = [candRel, stableRel]
          else throw new Error(`Unexpected sync mock endpoint ${url}`)
          if (args.includes('--include')) return ok('HTTP/2.0 200 OK\n\n' + JSON.stringify(v))
          return ok(v)
        }
        return commandRun(bin, args, opts)
      } })
      const frozenBefore = rc.canonical(durable), failedBefore = rc.canonical(failedReq)
      repairActive = true
      const failed = { request: failedReq, workflowSha: mainSha, notBefore: '2026-01-01T00:00:00Z', runId: 122, runAttempt: 1 }
      const prepare = () => client.prepareCloseRecovery({ failed, controllerSha: repairTip })
      const proof = prepare()
      assert.deepEqual(rc.dispatchIdentity({ ...failedReq, recovery: '' }), failedReq)
      assert.equal(proof.failed.requestDigest, createHash('sha256').update(JSON.stringify(failedReq)).digest('hex'))
      assert.deepEqual(proof.frozen.eventDigests, durable.events.map(rc.envelopeDigest))
      assert.equal(proof.frozen.candidateId, durable.candidate.payload.id)
      assert.equal(rc.canonical(durable), frozenBefore); assert.equal(rc.canonical(failedReq), failedBefore)
      for (failureMode of ['success', 'duplicate', 'pending']) assert.throws(prepare, /recovery|UNKNOWN/)
      failureMode = 'failure'
      for (const bad of [{ ...failed, runAttempt: 2 }, { ...failed, runId: 121 }, { ...failed, workflowSha: shaOf('e') }, { ...failed, request: { ...failedReq, candidate: '9.9.9-canary.1' } }]) assert.throws(() => client.prepareCloseRecovery({ failed: bad, controllerSha: repairTip }))
      assert.throws(() => client.prepareCloseRecovery({ failed, controllerSha: mainSha }))
      assert.throws(() => rc.dispatchIdentity({ ...failedReq, recovery: proof }), /identity conflict/)
      const successorId = rc.digest({ test: 'successor-close' })
      const setProof = value => { dispatchReq = rc.dispatchIdentity({ operationId: successorId, phase: 'verify-close', ref: realProdSha, candidate: canary, recovery: value }); Object.assign(env, { GITHUB_SHA: repairTip, RELEASE_OPERATION_ID: dispatchReq.operationId, RELEASE_OPERATION_KEY: dispatchReq.operationKey, RELEASE_RECOVERY: rc.canonical(value) }) }
      setProof(proof)
      assert.notEqual(dispatchReq.marker, failedReq.marker)
      assert.throws(() => rc.validateReleaseEnvelope(durable, { phase: 'close', repo, prodSha: realProdSha, testedTree: realProdTree, checks, trustedKeys, now: stableAt + 2000 }), /close/)
      for (const change of [v => { v.failed.requestDigest = '0'.repeat(64) }, v => { v.frozen.eventDigests[0] = '0'.repeat(64) }, v => { v.frozen.packageIntegrity.stable = v.frozen.packageIntegrity.canary }, v => { v.frozen.businessDigest = '0'.repeat(64) }, v => { v.frozen.candidateId = '0'.repeat(64) }, v => { v.frozen.testedTree = shaOf('e') }, v => { v.controllerSha = shaOf('e') }]) {
        const bad = structuredClone(proof); change(bad); setProof(bad)
        assert.throws(() => client.workflow({ phase: 'verify-close', ref: realProdSha, candidate: canary, snapshot: snap }), /recovery|issuer/)
      }
      setProof(proof); requestSuffix = '\n'
      assert.throws(() => client.workflow({ phase: 'verify-close', ref: realProdSha, candidate: canary, snapshot: snap }), /proof drift/)
      requestSuffix = ''
      env.GITHUB_RUN_ATTEMPT = '2'
      assert.throws(() => client.workflow({ phase: 'verify-close', ref: realProdSha, candidate: canary, snapshot: snap }), /origin/)
      env.GITHUB_RUN_ATTEMPT = '1'; env.RELEASE_KEY_ID = 'qa'
      assert.throws(() => client.workflow({ phase: 'verify-close', ref: realProdSha, candidate: canary, snapshot: snap }), /可信|trusted/)
      env.RELEASE_KEY_ID = 'release'
      assert.deepEqual(sideEffects, [])
      const closed = client.workflow({ phase: 'verify-close', ref: realProdSha, candidate: canary, snapshot: snap })
      assert.equal(closed.state.events.length, durable.events.length + 1)
      assert.deepEqual(closed.state.events.slice(0, -1), durable.events)
      assert.equal(closed.state.events.at(-1).issuer.sha, repairTip)
      assert.equal(closed.state.events.at(-1).issuer.operationKey, dispatchReq.operationKey)
      assert.equal(closed.state.events.at(-1).payload.previousEventDigest, rc.envelopeDigest(durable.events.at(-1)))
      assert.throws(prepare, /already closed/)
      assert.equal(closed.projection.closeReady, true)
      assert.equal(client.verifyState(closed.state, 'close').closeReady, true)
      truncateMainTree = true
      assert.throws(() => client.verifyState(closed.state, 'close'), /non-truncated/)
      truncateMainTree = false; driftMainNonController = true
      assert.throws(() => client.verifyState(closed.state, 'close'), /non-controller path drift/)
    })
  }
} finally {
  rmSync(temp, { recursive: true, force: true })
}
console.log(`\n发布安全回归：${passed} 通过，${failed} 失败`)
if (failed) process.exitCode = 1
