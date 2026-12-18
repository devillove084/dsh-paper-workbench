#!/usr/bin/env node
/**
 * 重建已「已转对照」论文的章节 outline 与译文（只重算，不重拆 PDF）。
 * 用于修复历史批次里 outline 尚未写入时生成的章节标题译文。
 */
import { promises as fsp } from 'node:fs'
import path from 'node:path'

import { DUAL_TAG, rederivePaper } from '../lib/dual.js'
import { DATA_ROOT, listPapers, paperFile } from '../lib/store.js'

const progressFile = path.join(DATA_ROOT, 'dual-repair-progress.json')
const allTagged = (await listPapers()).filter((paper) =>
  (paper.tags || []).includes(DUAL_TAG),
)
// 只修复「历史批次」：没有 dual.json 缓存（新版 processPaper 会写缓存与 outline）
const papers = []
for (const paper of allTagged) {
  const hasCache = await fsp
    .stat(paperFile(paper.id, 'dual.json'))
    .then((stat) => stat.isFile() && stat.size > 0)
    .catch(() => false)
  if (!hasCache) papers.push(paper)
}
const progress = {
  total: papers.length,
  done: 0,
  failed: 0,
  current: '',
  startedAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  errors: [],
}

async function save() {
  progress.updatedAt = new Date().toISOString()
  await fsp.writeFile(progressFile, JSON.stringify(progress, null, 2) + '\n').catch(() => {})
}

await save()
console.log(`[repair] targets=${progress.total}`)
for (const paper of papers) {
  progress.current = paper.title || paper.id
  await save()
  try {
    const value = await rederivePaper(paper.id)
    console.log(
      `[repair] ${progress.done + 1}/${progress.total} ok ${paper.id} matched=${
        value.matched
      } trans=${value.translations}`,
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
      `[repair] ${progress.done + 1}/${progress.total} FAIL ${paper.id} ${
        error && error.message ? error.message : error
      }`,
    )
  }
  progress.done += 1
  await save()
}
progress.current = ''
await save()
console.log(`[repair] done ${progress.done} failed=${progress.failed}`)
