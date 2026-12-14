import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { fetchTopicFeedPage } from '../../lib/arxiv.js'
import { childEnvironment } from '../loop/env.mjs'

export async function checkFeedSubscriptionState(check, fixture, store, createApi) {
  const calls = [], queries = []
  const api = createApi({ fetchTopicFeed: options => {
    calls.push(options.topicId || 'all')
    return fetchTopicFeedPage({ ...options, now: new Date('2026-12-05T12:00:00Z'), fetchImpl: async input => {
      const url = new URL(String(input)), query = url.searchParams.get('search_query') || ''
      assert.equal(url.hostname, 'export.arxiv.org')
      queries.push(query)
      const alpha = query.includes('cs.AI')
      return new Response(`<feed xmlns="http://www.w3.org/2005/Atom"><entry><id>https://arxiv.org/abs/${alpha ? '2612.00001' : '2612.00002'}v1</id><title>Synthetic ${alpha ? 'Alpha' : 'Beta'}</title><summary>Offline fixture</summary><published>2026-12-05T01:00:00Z</published><updated>2026-12-05T01:00:00Z</updated><author><name>Synthetic Author</name></author><category term="${alpha ? 'cs.AI' : 'cs.LG'}"/></entry></feed>`, { status: 200 })
    } })
  } })
  const response = value => ({ ok: true, json: async () => ({ ok: true, value }) })
  const button = (f, text) => f.document.querySelectorAll('button').find(x => x.textContent === text)
  const row = (f, id) => f.document.querySelectorAll('.topic-manage-row').find(x => x.getAttribute('data-topic-id') === id)
  async function settle(f) {
    await f.settle()
    const deadline = Date.now() + 10000
    while (f.api.state.latestFeed.loading) {
      assert.ok(Date.now() < deadline, 'real feed request did not settle')
      await new Promise(resolve => setTimeout(resolve, 5)); await f.settle()
    }
  }
  async function setup() {
    await store.setConfig({ topics: { items: [
      { id: 'sub-alpha', label: 'Synthetic Alpha', domain: 'cs', categories: ['cs.AI'], keywords: [], enabled: true },
      { id: 'sub-beta', label: 'Synthetic Beta', domain: 'cs', categories: ['cs.LG'], keywords: [], enabled: true },
    ], customKeywords: [], feedSource: 'arxiv' }, obsidian: { enabled: false }, network: { mode: 'direct' } })
    const f = await fixture('?embed=1&native=1', async (url, init = {}) => {
      const method = url.split('/api/')[1]
      if (['settings.get', 'settings.set', 'ai.settings.get', 'ai.settings.set', 'search.topics', 'search.latest'].includes(method)) {
        try { return response(await api[method](init.body ? JSON.parse(init.body) : {})) }
        catch (error) { return { ok: true, json: async () => ({ ok: false, error: error.message }) } }
      }
      if (method === 'doctor') return response({ checks: [], summary: {} })
    })
    await button(f, '⚙').emit('click'); await f.settle()
    await button(f, '取消').emit('click'); await f.settle()
    await button(f, '在线检索').emit('click'); await settle(f)
    await f.document.querySelectorAll('.topic-pill').find(x => x.textContent === 'Synthetic Alpha').emit('click'); await settle(f)
    assert.equal(f.api.state.latestFeed.topicFilter, 'sub-alpha')
    assert.deepEqual(Array.from(f.api.state.latestFeed.items, x => x.title), ['Synthetic Alpha'])
    return f
  }
  async function save(f, id, remove = false) {
    await button(f, '⚙ 订阅与代理设置').emit('click'); await f.settle()
    if (remove) await row(f, id).querySelectorAll('button').find(x => x.textContent === '删除').emit('click')
    else {
      const input = row(f, id).querySelector('input'); input.checked = false; await input.emit('change')
    }
    const before = { calls: calls.length, queries: queries.length }
    await f.document.getElementById('settings-save').emit('click'); await settle(f)
    assert.equal(f.toast.textContent, '设置已保存')
    assert.ok(calls.length > before.calls)
    return before
  }
  await check('unrelated subscription change keeps a valid selected topic', async () => {
    const f = await setup()
    await save(f, 'sub-beta')
    assert.equal(f.api.state.latestFeed.topicFilter, 'sub-alpha')
    assert.deepEqual(Array.from(f.api.state.latestFeed.items, x => x.title), ['Synthetic Alpha'])
  })
  for (const action of ['disable-all', 'disable', 'delete']) await check(`selected subscription ${action} reconciles UI, real API, transport and disk`, async () => {
    const f = await setup()
    if (action === 'disable-all') await save(f, 'sub-beta')
    const before = await save(f, 'sub-alpha', action === 'delete')
    const disk = JSON.parse(await readFile(store.CONFIG_FILE, 'utf8'))
    assert.ok(!disk.topics.items.some(x => x.id === 'sub-alpha' && x.enabled))
    if (action === 'delete') assert.ok(!disk.topics.items.some(x => x.id === 'sub-alpha'))
    const cold = spawnSync(process.execPath, ['--input-type=module', '-e', `
      import * as store from ${JSON.stringify(new URL('../../lib/store.js', import.meta.url).href)};
      console.log(JSON.stringify((await store.getConfig()).topics.items)); await store.closeDb();
    `], { env: { ...childEnvironment({}), DSH_PAPER_WORKBENCH_DATA: store.DATA_ROOT, PYTHONUTF8: '1', PB_FORCE_SYNTH_SAMPLE: '1', PADDLE_OCR_TOKEN: '', ...(process.env.PB_DB_ENGINE ? { PB_DB_ENGINE: process.env.PB_DB_ENGINE } : {}) }, encoding: 'utf8', timeout: 15000, windowsHide: true })
    assert.equal(cold.status, 0, cold.stderr)
    assert.deepEqual(JSON.parse(cold.stdout.trim()), disk.topics.items)
    assert.equal(f.api.state.latestFeed.topicFilter, 'all')
    assert.equal(f.api.state.latestFeed.error, '')
    assert.deepEqual(calls.slice(before.calls), ['all'])
    assert.ok(queries.slice(before.queries).every(q => !q.includes('cs.AI')))
    assert.deepEqual(Array.from(f.api.state.latestFeed.items, x => x.title), action === 'disable-all' ? [] : ['Synthetic Beta'])
    assert.ok(f.document.querySelectorAll('.topic-pill').some(x => x.textContent === '全部订阅' && x.classList.contains('active')))
    await button(f, '全部订阅').emit('click'); await settle(f)
    assert.deepEqual(Array.from(f.api.state.latestFeed.items, x => x.title), action === 'disable-all' ? [] : ['Synthetic Beta'])
  })
  await check('explicit unknown topic and invalid source still reject before provider transport', async () => {
    const before = queries.length
    await assert.rejects(api['search.latest']({ topicId: 'not-a-topic' }), /未找到主题/)
    await assert.rejects(api['search.latest']({ source: 'not-a-source' }), /不支持的数据源/)
    assert.equal(queries.length, before)
  })
}
