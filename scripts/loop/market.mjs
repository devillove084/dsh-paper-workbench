#!/usr/bin/env node
// Post-release plugin market helper (Patch/Minor/Major formal releases -> Awesome DSH Plugin PR + four-source check + Bruce star probe).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { REPO, need } from './protocol.mjs'
import { childEnvironment, loadLibrary } from './env.mjs'

export const AWESOME_UPSTREAM = 'awesome-dsh-plugin/awesome-dsh-plugin'
export const AWESOME_FORK = 'qianxi-00/awesome-dsh-plugin'
export const AWESOME_YAML_PATH = 'data/plugins/qianxi-00__dsh-paper-workbench.yml'
export const BRUCE_STAR_THRESHOLD = 5

export const MARKET_DESCRIPTIONS = Object.freeze({
  zh: '零依赖 DSH 科研论文工作台：常驻毫秒级 PDF 双语对照、1–100 并发持久翻译、120k 自适应深度精讲、规则+AI 自动分类、全局暗黑主题、可配置提示词/术语表、多源学术/知网检索、双语 PDF 与 Obsidian 同步；默认本地零遥测。',
  en: 'Zero-dependency DSH academic paper workbench: resident millisecond PDF bilingual reader, 1–100 concurrent persistent translation, 120k-context deep explanation, rule+AI auto-classification, global dark theme, configurable prompts/glossary, multi-source academic search (arXiv/OpenAlex/Crossref/PubMed/CNKI), bilingual PDF export, and Obsidian sync. Local-first with zero telemetry.',
})

export const TARGET_MARKETS = Object.freeze([
  Object.freeze({
    id: 'awesome-dsh-plugin',
    name: 'Awesome DSH Plugin',
    site: 'https://awesome-dsh-plugin.com/p/qianxi-00/dsh-paper-workbench/',
    indexUrl: 'https://awesome-dsh-plugin.com/index.json',
    repo: AWESOME_UPSTREAM,
    submission: 'yaml-pr',
    upstream: null,
    record: 'https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/17123',
    notes: 'Primary community registry; updated via fork YAML PR on formal releases (Patch/Minor/Major).',
  }),
  Object.freeze({
    id: 'dshmarket',
    name: 'DSH Market',
    site: 'https://dshmarket.com',
    indexUrl: 'https://dshmarket.com/index.json',
    repo: 'dsh-market/dsh-market',
    submission: 'mirror',
    upstream: 'awesome-dsh-plugin',
    record: 'https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/17123',
    notes: 'Mirrors Awesome DSH Plugin catalog data and site builds.',
  }),
  Object.freeze({
    id: 'dsh-plugin-catalog',
    name: 'jsDelivr DSH Plugin Catalog',
    site: 'https://cdn.jsdelivr.net/npm/dsh-plugin-catalog/',
    indexUrl: 'https://cdn.jsdelivr.net/npm/dsh-plugin-catalog/index.json',
    repo: AWESOME_UPSTREAM,
    submission: 'mirror',
    upstream: 'awesome-dsh-plugin',
    record: null,
    notes: 'CDN mirror of the community Format 1 plugin catalog.',
  }),
  Object.freeze({
    id: 'dshopen',
    name: 'DSH Open Market (开放市场)',
    site: 'https://dshopen.org',
    indexUrl: 'https://dshopen.org/index.json',
    repo: 'polang233/dsh-plugin-index',
    submission: 'npm-latest',
    upstream: 'npm',
    record: 'https://github.com/polang233/dsh-plugin-index/issues/552',
    notes: 'Approved source follows npm latest; maintainer-reviews bind per exact version.',
  }),
  Object.freeze({
    id: 'dsh-plugin-scout',
    name: 'DSH Plugin Scout',
    site: 'https://fegnze.github.io/dsh-plugin-scout/',
    indexUrl: 'https://fegnze.github.io/dsh-plugin-scout/index.json',
    repo: 'fegnze/dsh-plugin-scout',
    submission: 'engines-semver-scan',
    upstream: 'npm',
    record: 'https://github.com/fegnze/dsh-plugin-scout/issues/1',
    notes: 'Filters by valid engines.dsh semver range (>=0.2.0-rc.2 declared in package.json).',
  }),
  Object.freeze({
    id: 'bruce',
    name: 'Awesome DSH Plugin Pro (Bruce)',
    site: 'https://bruc3van.com/dsh-plugins/',
    indexUrl: 'https://bruc3van.com/dsh-plugins/index.json',
    repo: 'bruc3van/awesome-dsh-plugin-pro',
    submission: 'packages-mapping-pr',
    upstream: 'npm',
    record: 'https://github.com/bruc3van/awesome-dsh-plugin-pro/issues/174',
    notes: 'Approved in data/approved.json; packages.json mapping gated by >=5 stars and 90-day push.',
  }),
  Object.freeze({
    id: 'dshget',
    name: 'DSH Get',
    site: 'https://dshget.com/plugins/qianxi-00/dsh-paper-workbench',
    indexUrl: null,
    repo: null,
    submission: 'mirror',
    upstream: 'awesome-dsh-plugin',
    record: null,
    notes: 'Auto-synced downstream directory from Awesome DSH Plugin.',
  }),
  Object.freeze({
    id: 'dshhub',
    name: 'DSH Hub',
    site: 'https://dshhub.org/zh-CN/plugins/qianxi-00/dsh-paper-workbench/',
    indexUrl: null,
    repo: 'coderPerseus/dsh-hub',
    submission: 'auto-crawl',
    upstream: 'github',
    record: null,
    notes: 'Automated catalog pipeline crawling GitHub repositories and releases.',
  }),
  Object.freeze({
    id: 'findharness',
    name: 'FindHarness',
    site: 'https://findharness.com/plugins/qianxi-00-dsh-paper-workbench',
    indexUrl: null,
    repo: null,
    submission: 'auto-crawl',
    upstream: 'github',
    record: null,
    notes: 'Mirrors GitHub README and links directly to GitHub install targets.',
  }),
  Object.freeze({
    id: 'dpharness',
    name: 'DPharness',
    site: 'https://dpharness.com',
    indexUrl: 'https://dpharness.com/api/plugins?q=dsh-paper-workbench&take=100',
    repo: null,
    submission: 'directory-listing',
    upstream: 'github',
    record: null,
    notes: 'Community plugin directory; track listing status after formal releases.',
  }),
])

export function parseSemver(version) {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(String(version || '').replace(/^v/, ''))
  need(m, `Invalid semver version: ${version}`)
  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]), prerelease: m[4] || null, normalized: `${m[1]}.${m[2]}.${m[3]}${m[4] ? '-' + m[4] : ''}` }
}

export function shouldSubmitMarketPr(version, { skipPatch = false } = {}) {
  const v = parseSemver(version)
  if (v.prerelease) return { eligible: false, reason: 'prerelease/canary versions do not submit to plugin markets' }
  if (v.patch > 0 && skipPatch) return { eligible: false, reason: 'patch release skipped by explicit --skip-patch option' }
  return { eligible: true, version: v.normalized, kind: v.minor === 0 && v.patch === 0 ? 'major' : v.patch === 0 ? 'minor' : 'patch' }
}

function patchBilingualDescription(yamlText, descriptions) {
  if (!descriptions || (typeof descriptions.zh !== 'string' && typeof descriptions.en !== 'string')) {
    return { text: yamlText, touched: 0 }
  }
  const eol = yamlText.includes('\r\n') ? '\r\n' : '\n'
  const lines = yamlText.split(/\r?\n/)
  let inDesc = false
  let descIndent = -1
  let touched = 0
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (!inDesc) {
      const m = /^(\s*)description:\s*$/.exec(line)
      if (m) {
        inDesc = true
        descIndent = m[1].length
      }
      continue
    }
    if (line.trim() === '' || /^\s*#/.test(line)) continue
    const indent = (/^(\s*)/.exec(line)?.[1] || '').length
    if (indent <= descIndent) {
      inDesc = false
      descIndent = -1
      continue
    }
    const fieldMatch = /^(\s*)(zh|en):(\s*)(.*)$/.exec(line)
    if (!fieldMatch) continue
    const lang = fieldMatch[2]
    const nextVal = descriptions[lang]
    if (typeof nextVal !== 'string' || !nextVal.trim()) continue
    const rest = fieldMatch[4].trim()
    // If the existing value is a YAML block scalar (| or >), skip its indented continuation lines cleanly.
    if (/^[|>][+-]?\d*$/.test(rest)) {
      let endIdx = i + 1
      while (endIdx < lines.length) {
        const nextLine = lines[endIdx]
        if (nextLine.trim() !== '' && (/^(\s*)/.exec(nextLine)?.[1] || '').length <= indent) break
        endIdx++
      }
      lines.splice(i, endIdx - i, `${fieldMatch[1]}${lang}: ${JSON.stringify(nextVal.trim())}`)
    } else {
      lines[i] = `${fieldMatch[1]}${lang}: ${JSON.stringify(nextVal.trim())}`
    }
    touched++
  }
  return { text: lines.join(eol), touched }
}

export function patchAwesomeYaml(yamlText, { version, description = MARKET_DESCRIPTIONS, updateDescription = true }) {
  const v = parseSemver(version).normalized
  const tarballUrl = `https://github.com/${REPO}/releases/download/v${v}/dsh-paper-workbench-${v}.tgz`
  let updated = yamlText
  let touched = 0
  if (/^version:\s*["']?[^"'\r\n]+["']?/m.test(updated)) {
    updated = updated.replace(/^(version:\s*)["']?[^"'\r\n]+["']?/m, `$1"${v}"`)
    touched++
  }
  if (/https:\/\/github\.com\/qianxi-00\/dsh-paper-workbench\/releases\/download\/v[^\s"']+\.tgz/.test(updated)) {
    updated = updated.replace(/https:\/\/github\.com\/qianxi-00\/dsh-paper-workbench\/releases\/download\/v[^\s"']+\.tgz/g, tarballUrl)
    touched++
  }
  let descriptionUpdated = false
  if (updateDescription && description) {
    const descResult = patchBilingualDescription(updated, description)
    if (descResult.touched > 0) {
      descriptionUpdated = descResult.text !== updated
      updated = descResult.text
      touched += descResult.touched
    }
  }
  need(touched > 0, 'Awesome YAML did not match expected version or tarball pattern')
  return { updated, changed: updated !== yamlText, tarballUrl, version: v, descriptionUpdated }
}

export function buildCompareUrl({ forkOwner = 'qianxi-00', branch }) {
  return `https://github.com/${AWESOME_UPSTREAM}/compare/main...${forkOwner}:${branch}?expand=1`
}

export function checkBruceEligibility(stars) {
  const count = Number(stars) || 0
  return { stars: count, threshold: BRUCE_STAR_THRESHOLD, eligible: count >= BRUCE_STAR_THRESHOLD, action: count >= BRUCE_STAR_THRESHOLD ? 'ready-for-packages-mapping-pr' : 'wait-for-stars' }
}

export function resolveNpmCommand(args) {
  const npmCli = [
    path.join(path.dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js'),
    path.resolve(path.dirname(process.execPath), '../lib/node_modules/npm/bin/npm-cli.js'),
  ].find(fs.existsSync)
  need(npmCli, 'npm CLI entrypoint (npm-cli.js) not found next to Node executable')
  return { bin: process.execPath, args: [npmCli, ...args] }
}

function runCmd(bin, args, { cwd, env, input } = {}) {
  let execBin = bin, execArgs = args
  if (bin === 'npm') {
    const resolved = resolveNpmCommand(args)
    execBin = resolved.bin
    execArgs = resolved.args
  }
  const res = spawnSync(execBin, execArgs, { cwd, env, input, encoding: 'utf8', timeout: 120000, shell: false, windowsHide: true })
  return { ok: !res.error && res.status === 0, status: res.status, stdout: (res.stdout || '').trim(), stderr: (res.stderr || '').trim() }
}

export function runMarketUpdate({ version, apply = false, skipPatch = false, repoRoot = process.cwd() }) {
  const gate = shouldSubmitMarketPr(version, { skipPatch })
  if (!gate.eligible) return { skipped: true, ...gate }
  const values = loadLibrary()
  const ghEnv = childEnvironment(values, ['GH_TOKEN'])

  // 1. Check Bruce star count
  const repoInfo = runCmd('gh', ['api', `repos/${REPO}`, '--jq', '.stargazers_count'], { cwd: repoRoot, env: ghEnv })
  const bruce = repoInfo.ok ? checkBruceEligibility(Number(repoInfo.stdout)) : { eligible: false, error: 'failed to query stargazers_count' }

  // 2. Run four-source distribution check (best effort; non-zero means outdated/not-listed, which is expected pre-PR)
  const distCheck = runCmd(process.execPath, [path.join(repoRoot, 'scripts/check-distribution.mjs'), '--target-version', gate.version], { cwd: repoRoot, env: ghEnv })
  let distribution = null
  try { distribution = JSON.parse(distCheck.stdout) } catch { distribution = { exitCode: distCheck.status } }

  const branch = `update/dsh-paper-workbench-v${gate.version}`
  const compareUrl = buildCompareUrl({ branch })
  if (!apply) {
    return { mode: 'dry-run', version: gate.version, awesomeBranch: branch, compareUrl, bruce, distribution }
  }

  // 3. Verify npm latest & GitHub Release vX.Y.Z exist before submitting PR
  const rel = runCmd('gh', ['release', 'view', `v${gate.version}`, '--repo', REPO, '--json', 'tagName,isDraft,isPrerelease'], { cwd: repoRoot, env: ghEnv })
  need(rel.ok, `GitHub Release v${gate.version} not found; refusing market PR`)
  const relJson = JSON.parse(rel.stdout)
  need(!relJson.isDraft && !relJson.isPrerelease, `Release v${gate.version} is draft/prerelease; refusing market PR`)

  const npmLatest = runCmd('npm', ['view', 'dsh-paper-workbench', 'dist-tags.latest', '--registry', 'https://registry.npmjs.org'], { cwd: repoRoot, env: ghEnv })
  need(npmLatest.ok && npmLatest.stdout === gate.version, `npm latest (${npmLatest.stdout || 'unknown'}) does not match ${gate.version}`)

  // 4. Sync fork, update YAML, push branch, attempt upstream PR (graceful fallback to compareUrl on permission error)
  runCmd('gh', ['repo', 'sync', AWESOME_FORK, '--branch', 'main'], { cwd: repoRoot, env: ghEnv })
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'loop-market-pr-'))
  try {
    const clone = runCmd('gh', ['repo', 'clone', AWESOME_FORK, temp, '--', '--depth=1', '--branch', 'main'], { cwd: repoRoot, env: ghEnv })
    need(clone.ok, `Failed to clone ${AWESOME_FORK}`)
    const yamlFile = path.join(temp, AWESOME_YAML_PATH)
    need(fs.existsSync(yamlFile), `Missing ${AWESOME_YAML_PATH} in fork`)
    const patched = patchAwesomeYaml(fs.readFileSync(yamlFile, 'utf8'), { version: gate.version })
    if (!patched.changed) {
      return { mode: 'apply', status: 'already-up-to-date', version: gate.version, bruce, distribution }
    }
    fs.writeFileSync(yamlFile, patched.updated, 'utf8')
    need(runCmd('git', ['checkout', '-B', branch], { cwd: temp, env: ghEnv }).ok, 'Failed to create fork branch')
    need(runCmd('git', ['-c', 'user.name=Qian Xi', '-c', 'user.email=1964055097@qq.com', 'commit', '-am', `Update qianxi-00/dsh-paper-workbench to v${gate.version}`], { cwd: temp, env: ghEnv }).ok, 'Failed to commit YAML update')
    need(runCmd('git', ['push', '-f', 'origin', branch], { cwd: temp, env: ghEnv }).ok, 'Failed to push fork branch')

    const title = `Update qianxi-00/dsh-paper-workbench to v${gate.version}`
    const body = `Update \`qianxi-00/dsh-paper-workbench\` to formal release \`v${gate.version}\`.\n\n- GitHub Release: https://github.com/${REPO}/releases/tag/v${gate.version}\n- npm: \`dsh-paper-workbench@${gate.version}\`\n- Tarball: ${patched.tarballUrl}`
    const pr = runCmd('gh', ['pr', 'create', '--repo', AWESOME_UPSTREAM, '--base', 'main', '--head', `qianxi-00:${branch}`, '--title', title, '--body', body], { cwd: temp, env: ghEnv })
    if (pr.ok) {
      return { mode: 'apply', status: 'pr-created', prUrl: pr.stdout, version: gate.version, bruce, distribution }
    }
    return {
      mode: 'apply',
      status: 'fork-pushed-manual-pr-required',
      reason: 'GH_TOKEN lacked upstream createPullRequest permission; open compareUrl to finish in one click',
      compareUrl,
      version: gate.version,
      bruce,
      distribution,
    }
  } finally {
    fs.rmSync(temp, { recursive: true, force: true })
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const vIdx = args.indexOf('--version')
  const version = vIdx >= 0 ? args[vIdx + 1] : ''
  const apply = args.includes('--apply')
  const skipPatch = args.includes('--skip-patch')
  try { console.log(JSON.stringify(runMarketUpdate({ version, apply, skipPatch }), null, 2)) }
  catch (err) { console.error(JSON.stringify({ error: err.message })); process.exitCode = 1 }
}
