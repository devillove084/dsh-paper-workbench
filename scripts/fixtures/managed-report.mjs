import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'

// Keep the public RPC, card lookup, read/modify/write queue and disk writes real.
export async function checkManagedReport(check, store, api, kb) {
  for (const crlf of [false, true]) {
    await check(`vault.upsert H2 report preserves managed boundaries and every preimage (${crlf ? 'BOM/CRLF' : 'LF'})`, async () => {
      const id = crlf ? 'report-crlf' : 'report-lf', title = id
      const encode = value => value.replace(/\n/g, crlf ? '\r\n' : '\n')
      const file = path.join(kb, '论文', '报告测试', title + '.md')
      const backup = file.replace(/\.md$/, '.pb-backup.md')
      const prefix = (crlf ? '\uFEFF' : '') + encode('---\n# user comment\ncustom_nested:\n  owner: fixture\ncustom_literal: |\n  first\n  second\ncustom_list:\n  - alpha\n  - beta\npaper_status: reading\n---\n\n# ' + title + '\n\n## 用户备注\n\nUSER α  \t\n')
      await fs.mkdir(path.dirname(file), { recursive: true })
      await fs.writeFile(file, prefix)
      await store.addPaper({ id, title, topics: ['报告测试'], status: 'reading', vaultCard: file })
      const copy = fs.copyFile, preimages = []
      fs.copyFile = async (source, destination, ...args) => {
        if (source === file && destination === backup) preimages.push(await fs.readFile(source))
        const result = await copy(source, destination, ...args)
        if (source === file && destination === backup) assert.deepEqual(await fs.readFile(backup), preimages.at(-1))
        return result
      }
      const upsert = patch => api['vault.upsert']({ id, ...patch })
      try {
        const report = '## 结论\n\nVersion one.\n\n## 方法\n\n### 细节\n\nMethod one.'
        const first = await upsert({ report, fields: { lane_alpha: 'alpha' } })
        assert.deepEqual(first.skipped, [])
        assert.equal(first.changed, true)
        assert.equal(preimages.length, 1)
        assert.deepEqual(preimages[0], Buffer.from(prefix))
        // User text both outside the markers and in a later section is never owned.
        const current = await fs.readFile(file, 'utf8')
        const suffix = encode('\nUSER TAIL Ω  \t\n\n## 人工尾注\n\nKeep every byte.\n')
        await fs.writeFile(file, current + suffix)
        const initial = await fs.readFile(file), initialBackup = await fs.readFile(backup)
        const same = await upsert({ report, fields: { lane_alpha: 'alpha' } })
        assert.deepEqual(same.skipped, [])
        assert.equal(same.changed, false)
        assert.deepEqual(await fs.readFile(file), initial)
        assert.deepEqual(await fs.readFile(backup), initialBackup)
        assert.equal(preimages.length, 1)
        let previous = initial
        for (const patch of [
          { report: '## 结论\n\nVersion two.\n\n## 方法\n\nMethod two.' },
          { report: '## 结论\n\nVersion three.', fields: { lane_beta: 'beta' } },
        ]) {
          const result = await upsert(patch)
          assert.equal(result.changed, true)
          assert.deepEqual(result.skipped, [])
          assert.deepEqual(await fs.readFile(backup), previous)
          const text = await fs.readFile(file, 'utf8')
          const begin = '<!-- pb:begin 精读报告 -->', end = '<!-- pb:end 精读报告 -->'
          const managed = text.slice(text.indexOf(begin) + begin.length + (crlf ? 2 : 1), text.indexOf(end))
          assert.equal(managed, encode(patch.report + '\n'))
          assert.equal(text.slice(0, text.indexOf('paper_status:')), prefix.slice(0, prefix.indexOf('paper_status:')))
          assert.ok(text.includes(encode('## 用户备注\n\nUSER α  \t\n')))
          assert.ok(text.endsWith(suffix))
          assert.equal(text.includes('Version one.'), false)
          if (crlf) assert.equal(text.replace(/\r\n/g, '').includes('\n'), false)
          else assert.equal(text.includes('\r'), false)
          previous = Buffer.from(text)
        }
        assert.equal(preimages.length, 3)
        const card = await api['vault.read']({ id })
        assert.equal(card.frontmatter.lane_alpha, 'alpha')
        assert.equal(card.frontmatter.lane_beta, 'beta')
        assert.ok(card.body.includes('Version three.'))
        assert.equal((await store.getMeta(id)).vaultCard, file)
        assert.ok((await fs.readdir(path.dirname(file))).every(name => !name.endsWith('.tmp')))
      } finally { fs.copyFile = copy }
    })
  }
  for (const [name, section] of [
    ['manual', '## 精读报告\n\nMANUAL'],
    ['later markers', '## 精读报告\n\nMANUAL\n\n## 其它\n<!-- pb:begin 精读报告 -->\nFOREIGN\n<!-- pb:end 精读报告 -->'],
    ['missing end', '## 精读报告\n<!-- pb:begin 精读报告 -->\nMANUAL\n## 其它\nTAIL'],
    ['wrong identity', '## 精读报告\n<!-- pb:begin 译文摘要 -->\nMANUAL\n<!-- pb:end 译文摘要 -->'],
    ['nested marker', '## 精读报告\n<!-- pb:begin 精读报告 -->\nMANUAL\n<!-- pb:begin 精读报告 -->\nNESTED\n<!-- pb:end 精读报告 -->'],
    ['mismatched end', '## 精读报告\n<!-- pb:begin 精读报告 -->\nMANUAL\n<!-- pb:end 译文摘要 -->\n## 其它\nTAIL'],
    ['same-title manual before orphan end', '## 精读报告\n<!-- pb:begin 精读报告 -->\nOLD\n## 精读报告\nHANDWRITTEN SECOND\n<!-- pb:end 精读报告 -->\nUSER TAIL'],
    ['same-title manual with heading whitespace', '## 精读报告\n<!-- pb:begin 精读报告 -->\nOLD\n##\t精读报告 \t\nHANDWRITTEN SECOND\n<!-- pb:end 精读报告 -->'],
    ['same-title manual after content H2', '## 精读报告\n<!-- pb:begin 精读报告 -->\n## Summary\nOLD\n## 精读报告\nHANDWRITTEN SECOND\n<!-- pb:end 精读报告 -->'],
    ['second same-title managed block', '## 精读报告\n<!-- pb:begin 精读报告 -->\nOLD\n## 精读报告\n<!-- pb:begin 精读报告 -->\nSECOND\n<!-- pb:end 精读报告 -->'],
    ['foreign nested marker', '## 精读报告\n<!-- pb:begin 精读报告 -->\nOLD\n## 译文摘要\n<!-- pb:begin 译文摘要 -->\nSECOND\n<!-- pb:end 译文摘要 -->\n<!-- pb:end 精读报告 -->'],
  ]) {
    for (const crlf of [false, true]) await check(`vault.upsert refuses ambiguous or unmanaged report: ${name} (${crlf ? 'BOM/CRLF' : 'LF'})`, async () => {
      const id = crlf ? 'report-crlf' : 'report-lf'
      const file = (await store.getMeta(id)).vaultCard
      const backup = file.replace(/\.md$/, '.pb-backup.md')
      const current = await fs.readFile(file, 'utf8')
      const before = current.slice(0, current.indexOf('## 精读报告')) + (section + '\n').replace(/\n/g, crlf ? '\r\n' : '\n')
      await fs.writeFile(file, before)
      const backupBefore = await fs.readFile(backup)
      const result = await api['vault.upsert']({ id, report: 'AUTOMATIC' })
      assert.deepEqual(result.skipped, ['精读报告'])
      assert.equal(result.changed, false)
      assert.equal(await fs.readFile(file, 'utf8'), before)
      assert.deepEqual(await fs.readFile(backup), backupBefore)
    })
  }
  for (const crlf of [false, true]) {
    await check(`vault.upsert updates only the first complete block and preserves adjacent sections (${crlf ? 'BOM/CRLF' : 'LF'})`, async () => {
      const id = crlf ? 'report-crlf' : 'report-lf'
      const file = (await store.getMeta(id)).vaultCard, backup = file.replace(/\.md$/, '.pb-backup.md')
      const current = await fs.readFile(file, 'utf8'), encode = value => value.replace(/\n/g, crlf ? '\r\n' : '\n')
      const prefix = current.slice(0, current.indexOf('## 精读报告'))
      const suffix = encode('\n## 精读报告\nHANDWRITTEN SECOND\n\n## 译文摘要\n<!-- pb:begin 译文摘要 -->\nKEEP OTHER BLOCK\n<!-- pb:end 译文摘要 -->\nUSER TAIL Ω  \t\n')
      let before = prefix + encode('## 精读报告\n<!-- pb:begin 精读报告 -->\nOLD\n<!-- pb:end 精读报告 -->\n') + suffix
      await fs.writeFile(file, before)
      for (const report of ['## Summary\nNEW\n### Detail\nDETAIL', '', 'PLAIN REPORT']) {
        const result = await api['vault.upsert']({ id, sections: { 精读报告: report } })
        assert.deepEqual(result.skipped, [])
        assert.equal(result.changed, true)
        assert.deepEqual(await fs.readFile(backup), Buffer.from(before))
        const after = prefix + encode('## 精读报告\n<!-- pb:begin 精读报告 -->\n' + (report ? report + '\n' : '') + '<!-- pb:end 精读报告 -->\n') + suffix
        assert.equal(await fs.readFile(file, 'utf8'), after)
        const repeated = await api['vault.upsert']({ id, sections: { 精读报告: report } })
        assert.deepEqual(repeated.skipped, [])
        assert.equal(repeated.changed, false)
        assert.equal(await fs.readFile(file, 'utf8'), after)
        assert.deepEqual(await fs.readFile(backup), Buffer.from(before))
        before = after
      }
    })
  }
}
