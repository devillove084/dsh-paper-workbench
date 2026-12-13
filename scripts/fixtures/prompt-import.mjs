import assert from 'node:assert/strict'
import { promises as fs } from 'node:fs'
import { spawnSync } from 'node:child_process'
import * as store from '../../lib/store.js'
import * as prompts from '../../lib/prompts.js'

// 只替换页面 RPC 传输；原页面处理器、API、串行配置写入和磁盘均真实执行。
export async function verifyPromptImport({ api, createFixture }) {
  const saved = prompts.normalizePromptsConfig({
    quick: { guide: '完整导览 {{title}}：α+β', summarize: '保留摘要' },
    translate: { system: '保留翻译' },
    glossary: [{ source: 'alpha', target: '阿尔法' }],
  })
  await store.setConfig({ prompts: saved, workspace: { title: '兄弟工作区', path: '' } })
  const before = await fs.readFile(store.CONFIG_FILE)
  const handlers = Object.fromEntries(['prompts.get', 'prompts.export', 'prompts.import', 'prompts.preview', 'settings.get', 'ai.settings.get'].map(method => [method, args => api[method](args)]))
  Object.assign(handlers, {
    'doctor.run': async () => ({ ok: true, checks: [] }),
    'stats.usage': async () => ({ totals: {}, byPaper: {}, byKind: {} }),
  })
  const click = async (f, id) => {
    const el = f.document.getElementById(id)
    assert.ok(el && !el.disabled, `${id} 必须可操作`)
    await el.emit('click')
    await f.settle()
  }
  const open = async () => {
    const f = await createFixture(handlers)
    f.pb.openSettings()
    await f.settle()
    await click(f, 'prompts-toggle-btn')
    return f
  }
  const importUi = async (f, payload, mode) => {
    if (!f.document.getElementById('prompts-import-text')) await click(f, 'prompts-import-toggle')
    const select = f.document.getElementById('prompts-import-mode')
    select.value = mode
    await select.emit('change')
    const input = f.document.getElementById('prompts-import-text')
    input.value = typeof payload === 'string' ? payload : JSON.stringify(payload)
    await input.emit('input')
    await click(f, 'prompts-import-apply')
  }
  const exportUi = async f => {
    await click(f, 'prompts-export-btn')
    return JSON.parse(await f.downloads.at(-1).blob.text())
  }
  const cold = expected => {
    const result = spawnSync(process.execPath, ['--input-type=module', '-e', `
      import { createApi } from ${JSON.stringify(new URL('../../lib/index.js', import.meta.url).href)};
      const api = createApi();
      const cfg = (await api['prompts.get']({})).config;
      const preview = await api['prompts.preview']({slot:'quick.guide',sample:{title:'冷读论文'}});
      console.log(JSON.stringify({pid:process.pid,cfg,preview:preview.text}));
    `], { encoding: 'utf8', timeout: 30000 })
    assert.equal(result.status, 0, result.stderr)
    const value = JSON.parse(result.stdout)
    assert.notEqual(value.pid, process.pid)
    assert.deepEqual(value.cfg, expected)
    return value
  }
  const f = await open()
  const bundle = await exportUi(f)
  assert.deepEqual(bundle.prompts, saved)
  let writes = 0
  const originalWrite = fs.writeFile
  fs.writeFile = async function (file, ...args) {
    if (String(file) === store.CONFIG_FILE || String(file).startsWith(store.CONFIG_FILE + '.tmp-')) writes++
    return originalWrite.call(this, file, ...args)
  }
  try {
    for (const mode of ['merge', 'replace']) {
      for (const value of [17, null, false, {}, []]) {
        const bad = structuredClone(bundle)
        bad.prompts.quick.guide = value
        bad.prompts.translate.system = '不得局部保存'
        bad.prompts.glossary = [{ source: 'changed', target: '不得保存' }]
        await importUi(f, bad, mode)
        assert.equal(f.toast.textContent, '导入失败：quick.guide 字段必须是字符串')
        assert.deepEqual((await api['prompts.get']({})).config, saved)
        assert.deepEqual(await fs.readFile(store.CONFIG_FILE), before)
        assert.deepEqual(f.pb.state.promptsData.config, saved)
        assert.equal(writes, 0, '非法整包不能创建配置临时文件或重写相同内容')
      }
    }
    for (const bad of ['{broken', { ...bundle, format: 'other' }, { ...bundle, schemaVersion: 99 }, { ...bundle, prompts: { quick: [] } }]) {
      await importUi(f, bad, 'replace')
      assert.match(f.toast.textContent, /无效|失败/)
      assert.deepEqual(await fs.readFile(store.CONFIG_FILE), before)
    }
    assert.deepEqual((await exportUi(f)).prompts, saved)
    const reopened = await open()
    assert.deepEqual((await exportUi(reopened)).prompts, saved)
    await reopened.document.querySelectorAll('.prompts-tab').find(b => b.textContent === '快捷导读模板').emit('click')
    const previewButton = reopened.document.querySelector('[data-prompt-slot="quick.guide"] button')
    assert.ok(previewButton)
    await previewButton.emit('click')
    await reopened.settle()
    assert.ok(reopened.pb.state.promptsUi.previewResult.text.startsWith('完整导览 '))
    assert.ok(cold(saved).preview.startsWith('完整导览 冷读论文'))
    assert.equal(writes, 0, '导出、重开及预览均不能写配置')
    assert.deepEqual(await fs.readFile(store.CONFIG_FILE), before)

    await importUi(f, { quick: { guide: '' }, glossary: [{ source: 'ALPHA', target: '新阿尔法' }] }, 'merge')
    assert.match(f.toast.textContent, /导入成功/)
    const merged = (await api['prompts.get']({})).config
    assert.equal(merged.quick.guide, saved.quick.guide, 'merge 的合法空串沿用原有保留语义')
    assert.deepEqual(merged.glossary, [{ source: 'ALPHA', target: '新阿尔法' }])
    assert.deepEqual(merged.translate, saved.translate)
    const empty = structuredClone(bundle)
    empty.prompts.quick.guide = ''
    await importUi(f, empty, 'replace')
    assert.match(f.toast.textContent, /导入成功/)
    assert.equal((await api['prompts.get']({})).config.quick.guide, '')
    cold(empty.prompts)
    await importUi(f, bundle, 'replace')
    assert.match(f.toast.textContent, /导入成功/)
    assert.deepEqual((await exportUi(f)).prompts, saved)
    assert.deepEqual(JSON.parse(await fs.readFile(store.CONFIG_FILE, 'utf8')), JSON.parse(before))
    assert.ok(writes > 0, '健康重试必须真正写盘，也证明写入监测已生效')
    cold(saved)
  } finally {
    fs.writeFile = originalWrite
  }
}
