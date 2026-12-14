import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'
import { SlotCore } from './fixtures/dsh-slot-core.mjs'

const source = await readFile(new URL('../lib/client.js', import.meta.url), 'utf8')
const origin = 'http://paper.test'
const reader = { id: 'paper-a', title: 'Paper A', revision: 'r1', page: 1, sectionId: 's1' }
const conversations = ['a', 'b'].map(id => ({ id, sessionId: 'session-' + id, title: id, paperIds: [reader.id] }))
const deferred = () => { let resolve; const promise = new Promise(yes => { resolve = yes }); return { promise, resolve } }
const json = value => JSON.parse(JSON.stringify(value))

// SlotRegistry.register owns each registration through the CALLER's effect;
// inject nests a declaration effect. See official registry.ts:195-270,740-746
// at the SHA pinned in dsh-slot-core.mjs. Only that Cordis ownership seam is modeled.
function slotHost(mode) {
  const core = new SlotCore(), top = [], stack = [], calls = [], failures = []
  function effect(callback) {
    const owned = []
    let closed = false
    const dispose = () => { if (closed) return; closed = true; for (const fn of [...owned].reverse()) fn() }
    ;(stack.at(-1) || top).push(dispose)
    stack.push(owned)
    try { const result = callback(); if (typeof result === 'function') owned.push(result) }
    catch (error) { dispose(); throw error }
    finally { stack.pop() }
    return dispose
  }
  const releaseShell = core.register({ name: 'root', children: {
    main: { kind: 'keyed', scope: 'root' }, 'sidebar.panellist': { kind: 'list', scope: 'root' },
  } }, function Shell() {})
  let releaseCompetitor
  const unsubscribe = core.subscribeDeclaration('paper-workbench.native', () => {
    if (mode === 'occupied-native' && core.specDynamic('paper-workbench.native')) {
      // A legitimate extension occupies the newly declared single slot. The
      // subsequent collision is thrown by official SlotCore, never by this seam.
      releaseCompetitor = core.register({ name: 'paper-workbench.native' }, function OtherExtension() {})
    }
  })
  const slots = {
    inject(key, callback) {
      return effect(() => {
        let active, epoch
        const reconcile = () => {
          const nextEpoch = core.declarationEpoch(key)
          if (active && epoch === nextEpoch) return
          active?.(); active = undefined
          if (core.specDynamic(key)) { active = effect(callback); epoch = nextEpoch }
        }
        const unsubscribe = core.subscribeDeclaration(key, reconcile)
        try { reconcile() } catch (error) { unsubscribe(); throw error }
        return () => { unsubscribe(); active?.() }
      })
    },
    register(spec, component) {
      calls.push(spec.name + (spec.children ? '(children)' : ''))
      // Separate compatibility control for an OLD host lacking children support.
      if (mode === 'unsupported-children' && spec.children) throw new Error('Synthetic unsupported children')
      try { return effect(() => core.register(spec, component)) }
      catch (error) { failures.push(error.message); throw error }
    },
  }
  return { core, calls, failures, slots, effect, dispose() {
    for (const dispose of [...top].reverse()) dispose()
    assert.equal(core.entriesOfSlot('main').length, 0)
    assert.equal(core.entriesOfSlot('paper-workbench.native').length, 0)
    assert.equal(core.entriesOfSlot('sidebar.panellist').length, 0)
    unsubscribe(); releaseCompetitor?.(); releaseShell()
  } }
}

// Execute the registered Workbench unchanged. Only hooks, DOM events, RPC and native Session bindings are doubled.
async function fixture(options = {}) {
  const hooks = [], effects = [], listeners = new Map(), timers = new Map()
  const messages = [], calls = [], references = [], prompts = [], submissions = [], draftWrites = []
  const inputState = { draft: '尚未发送的用户草稿', occurrences: [{ id: 'chip-a', label: '参考文件' }], attachments: [{ id: 'upload-a' }] }
  let cursor = 0, dirty = true, root = null, Workbench = null, nextTimer = 0, disposed = false
  const frame = { contentWindow: { postMessage(data, targetOrigin) { messages.push({ data: json(data), origin: targetOrigin }) } } }
  const rootElement = {}
  const sameDeps = (a, b) => a && b && a.length === b.length && a.every((value, index) => Object.is(value, b[index]))
  const React = {
    useRef(value) { const index = cursor++; return hooks[index] ||= { current: value } },
    useState(value) {
      const index = cursor++
      if (!hooks[index]) hooks[index] = { value: typeof value === 'function' ? value() : value }
      return [hooks[index].value, update => {
        const next = typeof update === 'function' ? update(hooks[index].value) : update
        if (!Object.is(next, hooks[index].value)) { hooks[index].value = next; dirty = true }
      }]
    },
    useEffect(callback, deps) {
      const index = cursor++, previous = hooks[index]
      if (!previous || !sameDeps(previous.deps, deps)) effects.push(() => {
        previous?.cleanup?.()
        hooks[index] = { deps, cleanup: callback() }
      })
    },
    createElement(type, props, ...children) {
      if (props?.ref && !props.ref.current) props.ref.current = type === 'iframe' ? frame : rootElement
      return { type, props: props || {}, children: children.flat(Infinity) }
    },
  }
  function SessionProvider() {}
  let props
  const list = json(conversations)
  let createdSeq = 0
  const scope = { available: true, reason: null }
  async function defaultRpc(method, args) {
    switch (method) {
      case 'conv.list': return { items: list, activeId: 'a' }
      case 'ui.get': return { state: { nativeChat: options.stored || { open: true, activeConv: 'a', width: 440 } } }
      case 'library.list': return { items: [reader] }
      case 'session.prepare': return { scope }
      case 'paper.context.set': return { scope }
      case 'conv.active': return {}
      case 'ui.set': return {}
      case 'conv.update': {
        const item = list.find(conv => conv.id === args.id)
        assert.ok(item, 'conversation must exist')
        Object.assign(item, args)
        return item
      }
      case 'conv.create': {
        createdSeq += 1
        const created = {
          id: 'created-' + createdSeq,
          sessionId: 'pb-conv-created-' + createdSeq,
          title: args.title || '论文对话',
          paperIds: args.paperIds || [],
        }
        list.unshift(created)
        return created
      }
      case 'conv.remove': {
        const idx = list.findIndex(conv => conv.id === args.id)
        if (idx >= 0) list.splice(idx, 1)
        return { ok: true }
      }
      default: throw new Error('Unexpected RPC: ' + method)
    }
  }
  const fetch = async (url, init = {}) => {
    const method = url.split('/api/')[1]
    const args = init.body ? JSON.parse(init.body) : {}
    const call = { method, args: json(args), keepalive: init.keepalive === true }
    calls.push(call)
    const value = options.rpc ? await options.rpc(method, args, defaultRpc, calls) : await defaultRpc(method, args)
    return { ok: true, json: async () => ({ ok: true, value: json(value) }) }
  }
  const input = {
    state: { getSnapshot: () => inputState },
    setDraft(value) { draftWrites.push(value); inputState.draft = value },
    clear() { draftWrites.push('clear'); inputState.draft = ''; inputState.attachments = []; inputState.occurrences = [] },
  }
  const sessions = {
    retain(sessionId, retainOptions) {
      const record = { sessionId, options: retainOptions, releases: 0, cancels: 0 }
      const binding = { sessionId, session: {
        input,
        beginSubmission(value) { const requestId = 'native-' + (submissions.length + 1); submissions.push({ sessionId, requestId, ...json(value) }); return { requestId } },
        async prompt(content, mode, signal, requestId) {
          const call = { sessionId, content: json(content), mode, requestId }
          prompts.push(call)
          return options.prompt ? await options.prompt(call, prompts.length) : { ok: true, value: { accepted: true } }
        },
        cancel() { record.cancels++ },
      } }
      record.reference = { sessionId, binding, ready: Promise.resolve(binding), release() { record.releases++ } }
      references.push(record)
      return record.reference
    },
  }
  const openedSessions = []
  const uploads = []
  const services = {
    sessions,
    conversation: { input: { for: () => input } },
    uiWorkspace: { openSession(id) { openedSessions.push(id) } },
    ...(options.fileUpload ? { fileUpload: options.fileUpload(uploads) } : {}),
  }
  const host = slotHost(options.slotMode)
  let exported
  const window = {
    location: { origin },
    setTimeout(callback) { const id = ++nextTimer; timers.set(id, callback); return id },
    clearTimeout(id) { timers.delete(id) },
    addEventListener(type, callback) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(callback) },
    removeEventListener(type, callback) { listeners.get(type)?.delete(callback) },
    __ModuleLoader__: { load(definition) { exported = definition.factory(() => React) } },
  }
  vm.runInNewContext(source, { window, fetch, URL, File: globalThis.File, Blob: globalThis.Blob, btoa: globalThis.btoa, atob: globalThis.atob, console, ResizeObserver: class { observe() {} disconnect() {} } }, { filename: 'lib/client.js' })
  try { exported.apply({ get: name => services[name], plugin: definition => definition.apply(host) }) }
  catch (error) { host.dispose(); throw error }
  const main = host.core.entriesOfSlot('main')
  assert.equal(main.length, 1, 'exactly one usable Workbench registration survives')
  Workbench = main[0].component
  props = main[0].children ? { SessionProvider, renderSlot(name, slotProps) { return { type: 'native-slot', props: { name, ...(slotProps || {}) }, children: [] } } } : {}
  assert.equal(typeof Workbench, 'function', 'apply must register the real main Workbench')
  async function settle() {
    for (let turn = 0; turn < 24; turn++) {
      if (dirty && !disposed) {
        dirty = false
        cursor = 0
        root = Workbench(props)
        while (effects.length) effects.shift()()
      }
      await new Promise(resolve => setImmediate(resolve))
    }
    assert.equal(dirty && !disposed, false, 'Workbench must settle without an effect loop')
  }
  function nodes(predicate, node = root, out = []) {
    if (!node || typeof node !== 'object') return out
    if (predicate(node)) out.push(node)
    for (const child of node.children || []) nodes(predicate, child, out)
    return out
  }
  function text(node = root) {
    if (node == null || typeof node === 'boolean') return ''
    if (typeof node !== 'object') return String(node)
    return (node.children || []).map(child => text(child)).join('')
  }
  function button(label) { const node = nodes(node => node.type === 'button' && text(node) === label)[0]; assert.ok(node, 'button: ' + label); return node }
  async function event(type, data) { for (const callback of listeners.get(type) || []) await callback(data); await settle() }
  async function receive(data, extra = {}) { await event('message', { source: frame.contentWindow, origin, data: { __pb: true, v: 2, ...data }, ...extra }) }
  async function choose(id) { await nodes(node => node.type === 'select')[0].props.onChange({ target: { value: id } }); await settle() }
  async function ask(requestId, question = '讲解这段选中的原文', extra = {}) {
    await receive({ type: 'paper-ask', requestId, text: question, scope: 'selection', paperId: reader.id, page: reader.page, sectionId: reader.sectionId, revision: reader.revision, ...extra })
  }
  async function dispose() {
    if (disposed) return
    disposed = true
    for (const hook of hooks) hook?.cleanup?.()
    host.dispose()
    await settle()
  }
  await settle()
  return { host, messages, calls, references, prompts, submissions, inputState, draftWrites, openedSessions, uploads, SessionProvider, settle, receive, choose, ask, event, nodes, text, button, dispose,
    nativeState: () => messages.filter(item => item.data.type === 'native-state').at(-1)?.data,
    result: id => messages.findLast(item => item.data.type === 'paper-result' && item.data.requestId === id)?.data,
  }
}

let passed = 0
async function check(name, run) { await run(); console.log('PASS  ' + name); passed++ }
async function withFixture(options, run) { const f = await fixture(options); try { await run(f) } finally { await f.dispose() } }

await check('occupied official native single slot preserves one reader and its precise diagnostic', async () => {
  await withFixture({ slotMode: 'occupied-native' }, async f => {
    assert.equal(f.host.failures.length, 1)
    assert.match(f.host.failures[0], /single slot "paper-workbench.native" already has a registration/)
    assert.deepEqual(f.host.calls, ['sidebar.panellist', 'main(children)', 'paper-workbench.native', 'main'])
    assert.equal(f.nodes(node => node.type === 'iframe' && node.props.title === '论文工作台阅读器').length, 1)
    assert.ok(f.text().includes(f.host.failures[0]), 'render the original native collision diagnostic')
    assert.doesNotMatch(f.text(), /keyed slot "main"/)
    assert.equal(f.nodes(node => node.type === f.SessionProvider).length, 0)
    assert.equal(f.references.length, 0)
    assert.equal(f.nativeState().available, false)
    assert.equal(f.host.core.specDynamic('paper-workbench.native'), undefined)
    assert.equal(f.host.core.entriesOfSlot('paper-workbench.native').length, 0)
  })
})

await check('unsupported main children retain the existing reader fallback and report the actual guard', async () => {
  await withFixture({ slotMode: 'unsupported-children' }, async f => {
    assert.deepEqual(f.host.calls, ['sidebar.panellist', 'main(children)', 'main'])
    assert.equal(f.nodes(node => node.type === 'iframe').length, 1)
    assert.match(f.text(), /Synthetic unsupported children/)
    assert.equal(f.references.length, 0)
    assert.equal(f.nativeState().available, false)
  })
})

await check('registered Workbench mounts the exact retained native SessionProvider', async () => {
  await withFixture({}, async f => {
    assert.deepEqual(f.host.calls, ['sidebar.panellist', 'main(children)', 'paper-workbench.native'])
    assert.equal(f.host.core.entriesOfSlot('paper-workbench.native').length, 1)
    const native = f.host.core.entriesOfSlot('paper-workbench.native')[0].component
    const nativeElement = native({ renderFactorySlot: (name, props) => ({ name, props }) })
    assert.equal(nativeElement.name, 'conversation.content')
    assert.equal(nativeElement.props.variant, 'embedded')
    assert.equal(f.references.length, 1)
    const provider = f.nodes(node => node.type === f.SessionProvider)[0]
    assert.ok(provider)
    assert.equal(provider.props.session, f.references[0].reference)
    assert.equal(f.references[0].options.source, 'controllerOperation')
    assert.equal(f.references[0].options.facets?.conversation, true)
    assert.equal(f.calls.some(call => /session\.ask|chat\./.test(call.method)), false)
  })
})

await check('native toggle immediately syncs open state without resetting paper focus', async () => {
  await withFixture({}, async f => {
    await f.receive({ type: 'reader-state', paper: reader })
    const focusCount = f.calls.filter(call => call.method === 'paper.context.set').length
    assert.equal(f.nativeState().open, true)
    await f.receive({ type: 'native-toggle' })
    assert.equal(f.nativeState().open, false)
    assert.ok(f.button('打开论文对话'))
    assert.equal(f.calls.filter(call => call.method === 'paper.context.set').length, focusCount)
    assert.equal(f.references[0].releases, 1)
    assert.equal(f.references[0].cancels, 0)
    await f.receive({ type: 'native-toggle' })
    assert.equal(f.nativeState().open, true)
    assert.equal(f.calls.filter(call => call.method === 'paper.context.set').length, focusCount)
  })
})

for (const returnToOriginal of [false, true]) {
  await check('queued paper-ask stays bound to receipt conversation during ' + (returnToOriginal ? 'A → B → A' : 'A → B'), async () => {
    const first = deferred()
    await withFixture({ prompt: async (call, index) => { if (index === 1) await first.promise; return { ok: true, value: { accepted: true } } } }, async f => {
      await f.receive({ type: 'reader-state', paper: reader })
      await f.ask('q1', 'first question for A')
      assert.equal(f.prompts.length, 1)
      await f.ask('q2', 'second question for A')
      assert.equal(f.prompts.length, 1, 'second request should wait for the first acknowledgement')
      await f.choose('b')
      if (returnToOriginal) await f.choose('a')
      first.resolve()
      await f.settle()
      assert.deepEqual(f.prompts.map(call => call.sessionId), ['session-a'])
      assert.equal(f.result('q1').ok, true)
      assert.equal(f.result('q2').ok, false)
      assert.match(f.result('q2').message, /切换/)
    })
  })
}

await check('prepare failure exposes a reconnect action that prepares before retaining', async () => {
  let prepareCount = 0
  await withFixture({ rpc: async (method, args, fallback) => {
    if (method === 'session.prepare' && ++prepareCount === 1) throw new Error('prepare unavailable')
    return fallback(method, args)
  } }, async f => {
    assert.match(f.text(), /prepare unavailable/)
    assert.equal(f.references.length, 0)
    await f.button('重连').props.onClick()
    await f.settle()
    assert.equal(prepareCount, 2)
    assert.equal(f.references.length, 1)
    assert.ok(f.nodes(node => node.type === f.SessionProvider)[0])
    assert.equal(f.prompts.length, 0)
  })
})

await check('unavailable paper scope is visible and blocks quick questions', async () => {
  await withFixture({ rpc: async (method, args, fallback) => {
    if (method === 'paper.context.set' || method === 'session.prepare') return { scope: { available: false, reason: 'scope marker missing' } }
    return fallback(method, args)
  } }, async f => {
    await f.receive({ type: 'reader-state', paper: reader })
    assert.match(f.text(), /scope marker missing/)
    assert.ok(f.nodes(node => node.props.role === 'status' && f.text(node).includes('scope marker missing')).length)
    await f.ask('scope-failed')
    assert.equal(f.result('scope-failed').ok, false)
    assert.match(f.result('scope-failed').message, /scope marker missing/)
    assert.equal(f.prompts.length, 0)
    assert.equal(f.submissions.length, 0)
  })
})

await check('full quick question queues once while preserving the native draft, chips and attachments', async () => {
  await withFixture({}, async f => {
    await f.receive({ type: 'reader-state', paper: reader })
    const before = json(f.inputState)
    const question = '  选段原文 $x^2$。\n'.repeat(350) + '  '
    await f.ask('long-question', question)
    await f.ask('long-question', question)
    assert.equal(f.result('long-question').ok, true)
    assert.equal(f.prompts.length, 1)
    assert.equal(f.prompts[0].content[0].text, question)
    assert.equal(f.prompts[0].mode, 'queue')
    assert.equal(f.prompts[0].requestId, f.submissions[0].requestId)
    assert.equal(f.submissions[0].text, question)
    assert.deepEqual(f.submissions[0].attachments, [])
    assert.deepEqual(f.inputState, before)
    assert.deepEqual(f.draftWrites, [])
  })
})

await check('paper links route to the reader while external links keep their default behavior', async () => {
  await withFixture({}, async f => {
    const body = f.nodes(node => node.props.className === 'pb-native-body')[0]
    function click(href) {
      const event = { prevented: false, stopped: false, target: { closest: () => ({ getAttribute: () => href }) },
        preventDefault() { this.prevented = true }, stopPropagation() { this.stopped = true } }
      body.props.onClickCapture(event)
      return event
    }
    const internal = click('/paper-workbench/app?paper=paper-a&page=3&block=b-two&revision=r1')
    assert.equal(internal.prevented, true)
    assert.equal(internal.stopped, true)
    assert.deepEqual(f.messages.at(-1).data, { __pb: true, v: 2, type: 'reader-navigate', paperId: 'paper-a', page: 3, blockId: 'b-two', sectionId: '', revision: 'r1' })
    const count = f.messages.length
    assert.equal(click('https://outside.example/paper-workbench/app?paper=paper-a&page=3').prevented, false)
    assert.equal(click('/paper-workbench/app?paper=../outside&page=3').prevented, false)
    assert.equal(f.messages.length, count)
  })
})

await check('restored native conversation geometry is saved on pagehide', async () => {
  await withFixture({ stored: { open: false, width: 512, activeConv: 'b' } }, async f => {
    assert.equal(f.nativeState().open, false)
    assert.equal(f.nativeState().conversationId, 'b')
    assert.equal(f.references.length, 0)
    await f.event('pagehide', {})
    const save = f.calls.findLast(call => call.method === 'ui.set' && call.keepalive)
    assert.deepEqual(save.args.state.nativeChat, { open: false, width: 512, activeConv: 'b' })
  })
})

await check('library comparison associates all selected papers with the receipt conversation', async () => {
  await withFixture({ rpc: async (method, args, next) => method === 'library.list' ? { items: [reader, { id: 'paper-b', title: 'Paper B' }] } : next(method, args) }, async f => {
    await f.receive({ type: 'reader-state', paper: null })
    await f.ask('compare', 'Compare paper-a and paper-b', { scope: 'papers', paperId: null, paperIds: ['paper-a', 'paper-b'] })
    await f.settle()
    assert.equal(f.result('compare').ok, true)
    assert.deepEqual(f.calls.findLast(call => call.method === 'conv.update').args.paperIds, ['paper-a', 'paper-b'])
    assert.equal(f.prompts.at(-1).sessionId, conversations[0].sessionId)
    await f.ask('unknown', 'Compare arbitrary IDs', { scope: 'papers', paperIds: ['paper-a', 'unknown'] })
    await f.settle()
    assert.equal(f.result('unknown').ok, false)
    assert.equal(f.prompts.length, 1)
  })
})

await check('comparison refreshes newly imported papers and still rejects a switched conversation', async () => {
  let libraryCalls = 0
  const refresh = deferred()
  await withFixture({ rpc: async (method, args, next) => {
    if (method !== 'library.list') return next(method, args)
    libraryCalls++
    if (libraryCalls === 1) return { items: [reader] }
    if (libraryCalls === 3) await refresh.promise
    return { items: [reader, { id: 'paper-b', title: 'Newly imported B' }] }
  } }, async f => {
    await f.ask('fresh-library', 'Compare A with newly imported B', { scope: 'papers', paperId: null, paperIds: ['paper-a', 'paper-b'] })
    assert.equal(f.result('fresh-library')?.ok, true, 'new imports must be usable without remounting the Workbench')
    assert.equal(libraryCalls, 2)
    assert.equal(f.prompts.length, 1)
    await f.ask('switch-during-refresh', 'Compare A and B again', { scope: 'papers', paperId: null, paperIds: ['paper-a', 'paper-b'] })
    await f.choose('b')
    refresh.resolve()
    await f.settle()
    assert.equal(f.result('switch-during-refresh')?.ok, false)
    assert.match(f.result('switch-during-refresh').message, /切换/)
    assert.equal(f.prompts.length, 1, 'a library refresh must not retarget the queued question')
  })
})

await check('first paper ask auto-creates conversation when empty, opens full session, and deletes cleanly', async () => {
  await withFixture({
    stored: { open: true, width: 420, activeConv: null },
    rpc: async (method, args, next) => method === 'conv.list' ? { items: [], activeId: null } : next(method, args),
  }, async f => {
    assert.ok(f.button('开始论文对话'))
    await f.receive({ type: 'reader-state', paper: reader })
    await f.ask('first-auto', '总结这篇论文的核心贡献')
    assert.equal(f.result('first-auto')?.ok, true)
    assert.equal(f.prompts.at(-1).sessionId, 'pb-conv-created-1')
    await f.button('↗ 完整页').props.onClick()
    assert.deepEqual(f.openedSessions, ['pb-conv-created-1'])
    await f.button('⋯').props.onClick()
    await f.settle()
    await f.button('从工作台移除此对话').props.onClick()
    await f.settle()
    assert.ok(f.calls.some(c => c.method === 'conv.remove' && c.args.id === 'created-1'))
    assert.ok(f.references[0].releases >= 1)
  })
})

await check('oversized selection preserves full text, uploads native file receipt, and rejects failed upload safely', async () => {
  let uploadOk = false
  await withFixture({
    fileUpload: (uploads) => ({
      async upload(sessionId, file, name) {
        const content = await file.text()
        uploads.push({ sessionId, name, length: content.length })
        if (!uploadOk) return { ok: false, error: { message: 'file too large for model' } }
        return { ok: true, value: { receiptId: 'rcpt-native-1', file: { name, size: content.length } } }
      },
    }),
  }, async f => {
    await f.receive({ type: 'reader-state', paper: reader })
    const huge = '完整超长选段 $E=mc^2$\n'.repeat(2000)
    await f.ask('huge-q', huge)
    assert.equal(f.result('huge-q')?.ok, true)
    assert.equal(f.prompts.length, 0, 'oversized prompt waits for explicit attachment or inline action')
    await f.button('转为文本附件发送').props.onClick()
    await f.settle()
    assert.equal(f.prompts.length, 0, 'failed upload must never send an empty attachment')
    assert.match(f.text(), /file too large for model/)
    uploadOk = true
    await f.button('转为文本附件发送').props.onClick()
    await f.settle()
    assert.equal(f.uploads.at(-1).length, huge.length)
    assert.equal(f.uploads.at(-1).sessionId, 'session-a')
    assert.equal(f.prompts.length, 1)
    assert.equal(f.prompts[0].content[0].type, 'file')
    assert.equal(f.prompts[0].content[0].receiptId, 'rcpt-native-1')
  })
})

await check('legacy [p.N] citations route to unequivocally associated paper and refuse ambiguous multi-paper guesses', async () => {
  await withFixture({
    rpc: async (method, args, defaultRpc) => {
      if (method === 'conv.list') {
        return {
          activeId: 'a',
          items: [
            { id: 'a', sessionId: 'session-a', title: 'Single', paperIds: ['paper-a'] },
            { id: 'b', sessionId: 'session-b', title: 'Multi', paperIds: ['paper-a', 'paper-b'] },
          ],
        }
      }
      return defaultRpc(method, args)
    },
  }, async f => {
    const clickCode = label => {
      const body = f.nodes(node => node.props.className === 'pb-native-body')[0]
      body.props.onClickCapture({
        target: { closest: selector => selector === 'code' ? { textContent: label } : null },
        preventDefault() {},
        stopPropagation() {},
      })
    }
    clickCode('[p.7]')
    assert.equal(f.messages.at(-1).data.type, 'reader-navigate')
    assert.equal(f.messages.at(-1).data.paperId, 'paper-a')
    assert.equal(f.messages.at(-1).data.page, 7)

    // Multi-paper conversation without active reader or focus must refuse guessing; once Paper B is active in reader, [p.9] routes to Paper B
    await f.choose('b')
    const beforeCount = f.messages.filter(m => m.data.type === 'reader-navigate').length
    clickCode('[p.9]')
    await f.settle()
    assert.equal(f.messages.filter(m => m.data.type === 'reader-navigate').length, beforeCount)
    assert.match(f.text(), /多篇论文/)
    await f.receive({ type: 'reader-state', paper: { id: 'paper-b', title: 'Paper B', page: 2, sectionId: 's1', revision: 'rev-b' } })
    clickCode('[p.9]')
    assert.equal(f.messages.at(-1).data.paperId, 'paper-b')
    assert.equal(f.messages.at(-1).data.page, 9)
  })
})

// #115: exercise the complete Workbench at the actual attachment/focus await boundaries.
const cropPaperB = { ...reader, id: 'paper-b', title: 'Paper B', revision: 'r-b' }
const crop = { name: 'synthetic-crop.png', mime: 'image/png', dataBase64: Buffer.from('synthetic image; no decoder or real upload').toString('base64') }
async function cropScenario({ mode = 'local', boundary = 'attachment', transition = 'none', attachFailure = false, scopeFailure = false } = {}) {
  const gate = deferred(), entered = deferred()
  let armed = false, attachments = 0, scopeLost = false
  const focus = []
  const chats = conversations.map(conv => ({ ...conv, paperIds: [reader.id, cropPaperB.id], attachments: [] }))
  const options = {
    rpc: async (method, args, fallback) => {
      if (method === 'conv.list') return { items: chats, activeId: 'a' }
      if (method === 'library.list') return { items: [reader, cropPaperB] }
      if (method === 'session.prepare' && armed && boundary === 'prepare') {
        armed = false
        entered.resolve()
        await gate.promise
      }
      if (method === 'paper.context.set') {
        focus.push(args)
        if (armed && (boundary === 'first-focus' || boundary === 'attachment-focus' && attachments > 0)) {
          armed = false
          entered.resolve()
          await gate.promise
        }
        return { paperContext: args, scope: { available: !(scopeLost || scopeFailure && attachments > 0), reason: 'synthetic scope unavailable' } }
      }
      if (method === 'conv.attach') {
        attachments++
        if (boundary === 'attachment') { entered.resolve(); await gate.promise }
        if (attachFailure) throw new Error('Synthetic local attachment write failure')
        return { conversation: chats[0], attachment: { name: args.name } }
      }
      return fallback(method, args)
    },
  }
  if (mode !== 'local') options.fileUpload = uploads => ({
    async upload(sessionId, file, name) {
      uploads.push({ sessionId, name, size: file.size })
      if (boundary === 'upload') { entered.resolve(); await gate.promise }
      return mode === 'native' ? { ok: true, value: { receiptId: 'synthetic-receipt', file: { name } } } : { ok: true, value: {} }
    },
  })
  const f = await fixture(options)
  try {
    await f.receive({ type: 'reader-state', paper: reader })
    armed = true
    await f.ask('crop-q', 'Explain the synthetic figure.', { attachment: crop })
    if (transition !== 'none') {
      let timeout
      try {
        await Promise.race([entered.promise, new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error('attachment/focus seam not reached')), 1000) })])
      } finally { clearTimeout(timeout) }
      assert.equal(f.prompts.length, 0, 'must wait at the intended seam before transitioning')
      if (transition === 'paper' || transition === 'paper-aba') await f.receive({ type: 'reader-state', paper: cropPaperB })
      if (transition === 'paper-aba') await f.receive({ type: 'reader-state', paper: reader })
      if (transition === 'conversation' || transition === 'aba') await f.choose('b')
      if (transition === 'aba') await f.choose('a')
      if (transition === 'close' || transition === 'reopen') await f.receive({ type: 'native-toggle' })
      if (transition === 'reopen') await f.receive({ type: 'native-toggle' })
      if (transition === 'unmount') await f.dispose()
      if (transition === 'scope') scopeLost = true
      if (transition === 'page' || transition === 'scope') await f.receive({ type: 'reader-state', paper: { ...reader, page: 2 } })
    }
    const focusBeforeCompletion = focus.length
    gate.resolve()
    await f.settle()
    const rejected = !['none', 'page'].includes(transition) || attachFailure || scopeFailure
    assert.equal(f.prompts.length, rejected ? 0 : 1, 'stale/failed requests never prompt; normal requests send exactly once')
    assert.equal(f.submissions.length, rejected ? 0 : 1, 'rejection precedes optimistic submission')
    if (transition === 'unmount') assert.equal(f.result('crop-q'), undefined, 'unmounted iframe gets no result')
    else assert.equal(f.result('crop-q')?.ok, !rejected, 'bridge result reports the actual outcome')
    if (!rejected) {
      assert.equal(f.prompts[0].sessionId, 'session-a')
      assert.equal(f.prompts[0].requestId, f.submissions[0].requestId)
      assert.equal(attachments, mode === 'native' ? 0 : 1)
      if (mode === 'native') assert.equal(f.prompts[0].content[0].receiptId, 'synthetic-receipt')
      // Replaying the same reader request must never resend an accepted message.
      await f.ask('crop-q', 'Explain the synthetic figure.', { attachment: crop })
      assert.equal(f.prompts.length, 1)
    }
    if (attachFailure) assert.match(f.result('crop-q').message, /Synthetic local attachment write failure/)
    if (scopeFailure || scopeLost) assert.match(f.result('crop-q').message, /上下文|范围/)
    if (transition === 'paper') {
      assert.equal(focus.at(-1)?.paperId, cropPaperB.id, 'new paper focus survives late completion')
      if (boundary === 'attachment' || boundary === 'upload') assert.equal(focus.length, focusBeforeCompletion, 'late completion cannot enqueue an old focus')
    }
    assert.ok(f.references.every(record => record.cancels === 0), 'never cancel the background Agent')
    if (transition === 'close' || transition === 'unmount') assert.ok(f.references.every(record => record.releases === 1), 'each retained view releases once')
  } finally { gate.resolve(); await f.dispose() }
}
const cropCases = [
  ...['local', 'native', 'empty-receipt'].map(mode => ({ mode })),
  { attachFailure: true },
  { scopeFailure: true },
  { mode: 'empty-receipt', scopeFailure: true },
  { transition: 'page' },
  { mode: 'native', boundary: 'upload', transition: 'page' },
  { mode: 'native', boundary: 'upload', transition: 'scope' },
  { mode: 'empty-receipt', boundary: 'upload', transition: 'scope' },
]
for (const transition of ['paper', 'paper-aba', 'conversation', 'aba', 'close', 'reopen', 'unmount']) {
  for (const mode of ['local', 'empty-receipt']) cropCases.push({ mode, transition })
  cropCases.push({ mode: 'native', boundary: 'upload', transition })
  cropCases.push({ mode: 'empty-receipt', boundary: 'upload', transition })
  for (const boundary of ['prepare', 'first-focus', 'attachment-focus']) cropCases.push({ boundary, transition })
}
const cropFailures = []
for (const options of cropCases) {
  const name = 'crop context ' + JSON.stringify(options)
  try { await check(name, () => cropScenario(options)) }
  catch (error) { cropFailures.push(error); console.error('FAIL  ' + name + ': ' + error.message) }
}
if (cropFailures.length) throw new AggregateError(cropFailures, `${cropFailures.length} crop context scenarios failed`)

await check('a crop focus waiting in the shared queue checks context before making its RPC', async () => {
  const gate = deferred()
  let hold = false
  await withFixture({ rpc: async (method, args, fallback) => {
    if (method === 'paper.context.set' && hold) { hold = false; await gate.promise }
    return fallback(method, args)
  } }, async f => {
    try {
      await f.receive({ type: 'reader-state', paper: reader })
      hold = true
      await f.receive({ type: 'reader-state', paper: { ...reader, page: 2 } })
      await f.ask('queued-crop', 'queued screenshot question', { sectionId: 'crop-only-focus', attachment: crop })
      await f.receive({ type: 'reader-state', paper: cropPaperB })
      gate.resolve()
      await f.settle()
      assert.equal(f.result('queued-crop')?.ok, false)
      assert.equal(f.prompts.length, 0)
      assert.equal(f.calls.some(call => call.method === 'paper.context.set' && call.args.sectionId === 'crop-only-focus'), false, 'stale queued focus never reaches the backend')
    } finally { gate.resolve() }
  })
})

await check('an unconfirmed crop prompt is not retried after the host may have accepted it', async () => {
  await withFixture({
    fileUpload: () => ({ upload: async () => ({ ok: true, value: { receiptId: 'synthetic-receipt' } }) }),
    prompt: async () => { throw new Error('Synthetic acknowledgement lost after acceptance') },
  }, async f => {
    await f.receive({ type: 'reader-state', paper: reader })
    await f.ask('uncertain-crop', 'Explain figure.', { attachment: crop })
    await f.ask('uncertain-crop', 'Explain figure.', { attachment: crop })
    assert.equal(f.prompts.length, 1)
    assert.equal(f.submissions.length, 1)
    assert.equal(f.result('uncertain-crop')?.ok, false)
    assert.ok(f.references.every(record => record.cancels === 0))
  })
})

await check('DSH 0.3.0+ embedded conversation.content receives onWorkspaceSelected and rejects safely with toast', async () => {
  await withFixture({}, async f => {
    const provider = f.nodes(node => node.type === f.SessionProvider)[0]
    assert.ok(provider, 'SessionProvider should mount')
    const nativeSlotNode = f.nodes(node => node.type === 'native-slot', provider)[0]
    assert.ok(nativeSlotNode, 'native slot should render inside SessionProvider')
    const NativeConversation = f.host.core.entriesOfSlot('paper-workbench.native')[0]?.component
    assert.equal(typeof NativeConversation, 'function')
    let factoryCall = null
    NativeConversation({
      ...nativeSlotNode.props,
      useSession: fn => fn({ blank: true, openState: 'open', promptAttempted: false, running: false }),
      useConversation: fn => fn({ activeTargets: new Set() }),
      useSessions: fn => fn({ byId: { [nativeSlotNode.props.sessionId]: { blank: true } } }),
      renderFactorySlot(name, factoryProps) { factoryCall = { name, factoryProps }; return null },
    })
    assert.equal(factoryCall?.name, 'conversation.content')
    assert.equal(factoryCall?.factoryProps?.variant, 'embedded')
    assert.equal(typeof factoryCall?.factoryProps?.onWorkspaceSelected, 'function')
    await assert.rejects(() => factoryCall.factoryProps.onWorkspaceSelected('ws-other', () => {}), /论文工作区/)
    await f.settle()
    assert.ok(f.text().includes('论文对话固定在「论文」工作区'), 'toast should explain fixed paper workspace')
  })
})

await check('native opener renders as right-middle vertical edge tab avoiding bottom-right corner and expands panel on click', async () => {
  await withFixture({ stored: { open: false, width: 440, activeConv: 'a' } }, async f => {
    const styleText = f.nodes(node => node.type === 'style').map(node => f.text(node)).join('\n')
    const openerRule = styleText.match(/\.pb-native-opener\{([^}]+)\}/)?.[1] || ''
    assert.ok(openerRule, 'must define .pb-native-opener CSS rule')
    assert.match(openerRule, /right\s*:\s*0\b/, 'opener must dock to right edge')
    assert.match(openerRule, /top\s*:\s*50%/, 'opener must sit at vertical middle')
    assert.match(openerRule, /writing-mode\s*:\s*vertical-rl/, 'opener must render as vertical edge tab')
    assert.doesNotMatch(openerRule, /bottom\s*:\s*18px/, 'opener must not collide with DSH bottom-right widget')
    const opener = f.button('打开论文对话')
    assert.equal(opener.props.className, 'pb-native-opener')
    assert.equal(opener.props.title, '展开论文对话面板')
    assert.equal(opener.props['aria-label'], '打开论文对话')
    assert.equal(f.nativeState().open, false)
    opener.props.onClick()
    await f.settle()
    assert.equal(f.nativeState().open, true)
    assert.ok(f.nodes(node => node.type === f.SessionProvider)[0], 'clicking opener must mount native SessionProvider')
  })
})
console.log(`\nPASS ${passed} / FAIL 0`)
