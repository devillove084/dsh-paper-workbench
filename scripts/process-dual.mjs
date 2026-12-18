#!/usr/bin/env node
/**
 * 批量把「左英右中」的双栏 PDF 转成工作台可读对照：
 *   - 拆分单栏英文 paper.pdf
 *   - 右栏中文按段落对齐写入译文库
 *
 * 用法（在 ppu / 插件目录执行）：
 *   node scripts/process-dual.mjs            # 处理所有尚未转换的 *.dual.pdf
 *   node scripts/process-dual.mjs --limit 20 # 本次最多处理 20 篇
 *   node scripts/process-dual.mjs --force    # 重跑所有双栏来源论文
 *
 * 进度写入 <DATA_ROOT>/dual-progress.json，可随时中断后重跑（已转对照会自动跳过）。
 */
import { promises as fsp } from 'node:fs'
import path from 'node:path'

import { DUAL_TAG, isDualCandidate, processPaper } from '../lib/dual.js'
import { DATA_ROOT, listPapers } from '../lib/store.js'

const args = process.argv.slice(2)
const force = args.includes('--force')
const limitArg = args.indexOf('--limit')
const limit = limitArg >= 0 ? Number(args[limitArg + 1]) || 0 : 0
const progressFile = path.join(DATA_ROOT, 'dual-progress.json')

function dualOrigin(meta) {
  const source = String(meta?.originPath || meta?.srcPath || '').toLowerCase()
  return source.endsWith('.zh.dual.pdf') || source.endsWith('.dual.pdf')
}

const papers = await listPapers()
let targets = force ? papers.filter(dualOrigin) : papers.filter(isDualCandidate)
if (limit > 0) targets = targets.slice(0, limit)

const progress = {
  total: targets.length,
  done: 0,
  processed: 0,
  skipped: 0,
  failed: 0,
  current: '',
  startedAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  errors: [],
}

async function writeProgress() {
  progress.updatedAt = new Date().toISOString()
  await fsp.writeFile(progressFile, JSON.stringify(progress, null, 2) + '\n').catch(() => {})
}

await writeProgress()
console.log(`[dual] targets=${progress.total} force=${force} tag=${DUAL_TAG}`)
for (const paper of targets) {
  progress.current = paper.title || paper.id
  await writeProgress()
  try {
    const value = await processPaper(paper.id, { force })
    if (value.processed) progress.processed += 1
    else progress.skipped += 1
    console.log(
      `[dual] ${progress.done + 1}/${progress.total} ${
        value.processed ? 'ok' : 'skip'
      } ${paper.id} ${String(paper.title || '').slice(0, 48)} ${
        value.processed
          ? `matched=${value.matched} trans=${value.translations}`
          : value.reason || ''
      }`,
    )
  } catch (error) {
    progress.failed += 1
    if (progress.errors.length < 30) {
      progress.errors.push({
        id: paper.id,
        title: paper.title || '',
        error: error && error.message ? error.message : String(error),
      })
    }
    console.log(
      `[dual] ${progress.done + 1}/${progress.total} FAIL ${paper.id} ${
        error && error.message ? error.message : error
      }`,
    )
  }
  progress.done += 1
  await writeProgress()
}
progress.current = ''
await writeProgress()
console.log(
  `[dual] done processed=${progress.processed} skipped=${progress.skipped} failed=${progress.failed}`,
)
