/**
 * 给原生会话里的 agent 用的 13 个工具。
 *
 * 为什么工具要写得这么"啰嗦"：面板不做独立对话，所有理解/翻译/整理都由会话里的
 * agent 完成；agent 只有通过这些工具才能读写文献库、PDF 内容与 Obsidian 卡片。
 * 因此 description 里必须写清"什么时候用"和"参数怎么给"。
 *
 * 返回形状沿用 dsh-git-forge 的裸定义：execute 返回 { text, isError }，
 * output.schema/render 负责把它渲染成一条文本。
 */
import { getConfig, readZh, writeZh, writeZhAppend } from './store.js'
import { paperCitation } from './paper-context.js'

const OUTPUT = {
  schema: {
    type: 'object',
    additionalProperties: false,
    properties: { text: { type: 'string' }, isError: { type: 'boolean' } },
    required: ['text'],
  },
  render: (_args, value) => [{ type: 'text', text: value.text }],
}

function ok(value) {
  return { text: typeof value === 'string' ? value : JSON.stringify(value, null, 2), isError: false }
}

function fail(message) {
  return { text: String(message), isError: true }
}

/** "1-5,8" / "all" / 3 → 页码数组；非法返回 null。 */
export function parsePages(spec, total) {
  if (spec === undefined || spec === null || spec === '') return null
  const limit = () => { throw new Error('一次最多读取 200 页，请用 pages="1-200" 等明确范围分批读取；本次未读取任何页。') }
  if (String(spec).trim().toLowerCase() === 'all') {
    const count = Number(total)
    if (!Number.isSafeInteger(count) || count < 1) throw new Error('页数未知，请用 pages 指定明确页码范围。')
    if (count > 200) limit()
    return Array.from({ length: count }, (_, index) => index + 1)
  }
  const pages = new Set()
  for (const part of String(spec).split(/[,，]/)) {
    const range = /^\s*(\d+)\s*-\s*(\d+)\s*$/.exec(part)
    if (range) {
      const from = Number(range[1])
      const to = Number(range[2])
      if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || from < 1 || to < from) return null
      if (to - from + 1 > 200) limit()
      for (let page = from; page <= to; page += 1) pages.add(page)
    } else {
      const single = /^\s*(\d+)\s*$/.exec(part)
      if (!single || !Number.isSafeInteger(Number(single[1])) || Number(single[1]) < 1) return null
      pages.add(Number(single[1]))
    }
    if (pages.size > 200) limit()
  }
  return pages.size > 0 ? [...pages].sort((a, b) => a - b) : null
}

function formatCitation(paperId, focus) {
  return '[p.' + focus.page + '](' + paperCitation({ paperId, ...focus }) + ')'
}

async function readPages(api, id, meta, pages) {
  const pdf = await api['pdf.text']({ id, pages })
  const textByPage = new Map()
  for (const page of pdf.pages || []) {
    const text = (page.blocks || []).map(block => block.text).filter(Boolean).join('\n')
    if (text.trim()) textByPage.set(Number(page.n), text)
  }

  // 混合 PDF 只为缺正文的页查一次本地 OCR 缓存。缓存的顺序可能与请求不同。
  const native = pages.filter(n => textByPage.has(n))
  const fallback = pages.filter(n => !textByPage.has(n))
  if (fallback.length) {
    const ocr = await api['ocr.text']({ id, pages: fallback })
    for (const page of ocr.pages || []) {
      const n = Number(page.n)
      if (!textByPage.has(n) && page.text?.trim()) textByPage.set(n, page.text)
    }
  }

  const available = pages.filter(n => textByPage.has(n))
  const fromOcr = fallback.filter(n => textByPage.has(n))
  const missing = fallback.filter(n => !textByPage.has(n))
  const summary = available.length ? '本次读取 ' + available.join(',') : '本次未读取任何页'
  const header = [`《${meta.title}》 共 ${meta.pageCount} 页，${summary}`]
  if (available.length) {
    const source = native.length ? 'PDF 文本层' : 'OCR 文本（本地缓存）'
    header.push(native.length && fromOcr.length
      ? `来源：PDF 文本层（第 ${native.join(',')} 页）、OCR 文本（第 ${fromOcr.join(',')} 页）`
      : '来源：' + source)
  }
  if (missing.length) {
    header.push(`第 ${missing.join(',')} 页缺少正文，未找到可用的文本层或 OCR 缓存。请核对页码，扫描件可用 paper_ocr action=start 识别。`)
  }
  const sections = available.map(page => '### ' + formatCitation(id, { page }) + '\n' + textByPage.get(page))
  return ok([header.join('\n'), ...sections].join('\n\n'))
}

function truncate(text, limit = 48000) {
  if (text.length <= limit) return text
  return text.slice(0, limit) + '\n\n…（内容过长已截断，请用 pages 参数分段读取）'
}

export function createTools(api) {
  return [
    {
      name: 'paper_library',
      description:
        '论文工作台的本地文献库。列出/查看/更新/删除已入库的论文。' +
        '返回的每篇论文带 id，其他 paper_* 工具都用这个 id。',
      parameters: {
        type: 'object',
        properties: {
          action: {
            type: 'string',
            enum: ['list', 'get', 'update', 'remove', 'topics', 'classify_suggest'],
            description: 'list=列全部；get=看单篇详情；update=改状态/优先级/标签/主题；remove=移入回收站；classify_suggest=按规则+AI生成自动分类建议（不直接写盘）',
          },
          id: { type: 'string', description: '论文 id（list 可省略）' },
          scope: { type: 'string', enum: ['unclassified', 'all', 'selected'], description: 'classify_suggest 范围，默认 unclassified' },
          mode: { type: 'string', enum: ['hybrid', 'rules', 'ai'], description: 'classify_suggest 模式，默认 hybrid（规则+AI混合）' },
          paperIds: { type: 'array', items: { type: 'string' }, description: 'scope=selected 时指定论文 ID 列表' },
          preferredTopics: { type: 'array', items: { type: 'string' }, description: '可选：优先归入的自定义分类名称列表' },
          patch: {
            type: 'object',
            description: 'update 时的元数据补丁（如 status/priority/topics/tags/title/authors/year/venue/arxivId/doi/abstract/url），不允许修改文件路径或存储模式',
            properties: {
              title: { type: 'string' },
              authors: { type: 'array', items: { type: 'string' } },
              year: { type: ['string', 'number'] },
              venue: { type: 'string' },
              arxivId: { type: 'string' },
              doi: { type: 'string' },
              abstract: { type: 'string' },
              url: { type: 'string' },
              topics: { type: 'array', items: { type: 'string' } },
              tags: { type: 'array', items: { type: 'string' } },
              status: { type: 'string', enum: ['unread', 'reading', 'read'] },
              priority: { type: 'string', enum: ['low', 'normal', 'high'] },
              lastReadPage: { type: 'integer', minimum: 1 },
            },
            additionalProperties: false,
          },
        },
        required: ['action'],
        additionalProperties: false,
      },
      output: OUTPUT,
      async execute(args) {
        try {
          const action = String(args.action || 'list')
          if (action === 'list') {
            const value = await api['library.list']({})
            return ok({
              total: value.items.length,
              topics: value.topics,
              papers: value.items.map((item) => ({
                id: item.id,
                title: item.title,
                year: item.year,
                authors: item.authors,
                topics: item.topics,
                tags: item.tags,
                status: item.status,
                pageCount: item.pageCount,
                hasText: item.hasText,
                zhPages: item.zhPages,
                vaultCard: item.vaultCard,
              })),
            })
          }
          if (action === 'topics') {
            const value = await api['library.list']({})
            return ok(value.topics)
          }
          if (action === 'classify_suggest') {
            const value = await api['library.classify.suggest']({
              scope: args.scope || 'unclassified',
              mode: args.mode || 'hybrid',
              paperIds: args.paperIds || (args.id ? [args.id] : []),
              preferredTopics: args.preferredTopics || [],
            })
            return ok(value)
          }
          if (action === 'get') {
            const value = await api['library.get']({ id: args.id })
            return ok({
              meta: value.meta,
              outline: value.outline,
              hasText: value.hasText,
              notes: value.notes && value.notes.highlights ? value.notes.highlights.length : 0,
              zhChars: value.zhChars,
            })
          }
          if (action === 'update') {
            const value = await api['library.update']({ id: args.id, patch: args.patch || {} })
            return ok(value.meta)
          }
          if (action === 'remove') {
            return ok(await api['library.remove']({ id: args.id }))
          }
          return fail('未知 action：' + action)
        } catch (error) {
          return fail('paper_library 失败：' + error.message)
        }
      },
    },

    {
      name: 'paper_read',
      description:
        '读论文正文。mode=text 返回指定页的文本块（默认第 1-3 页，用 pages 指定范围，如 "1-5" 或 "all"）；' +
        'mode=outline 返回目录；mode=meta 返回元数据。读整本请分批，避免一次输出过长。',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: '论文 id' },
          pages: { type: 'string', description: '页码，如 "1-4" / "all"，默认 "1-3"' },
          mode: { type: 'string', enum: ['text', 'outline', 'meta'], description: '默认 text' },
        },
        required: ['id'],
        additionalProperties: false,
      },
      output: OUTPUT,
      async execute(args) {
        try {
          const mode = String(args.mode || 'text')
          if (mode === 'outline') {
            const value = await api['pdf.outline']({ id: args.id })
            return ok(
              value.items.length === 0
                ? '这篇 PDF 没有书签，也没能启发式抽出标题；可以直接按页阅读。'
                : value.items.map((item) => '  '.repeat(Math.max(0, (item.level || 1) - 1)) + 'p.' + item.page + '  ' + item.title).join('\n'),
            )
          }
          if (mode === 'meta') {
            const value = await api['library.get']({ id: args.id })
            return ok(value.meta)
          }
          const meta = (await api['library.get']({ id: args.id })).meta
          const spec = args.pages === undefined ? '1-' + Math.min(3, Number(meta.pageCount) || 3) : args.pages
          const pages = parsePages(spec, meta.pageCount)
          if (pages === null) return fail('pages 参数看不懂：' + spec + '（示例 "1-5" 或 "all"）')
          return await readPages(api, args.id, meta, pages)
        } catch (error) {
          return fail('paper_read 失败：' + error.message)
        }
      },
    },

    {
      name: 'paper_doc',
      description:
        '按「章节 + 段落」读论文：段落已经拼好（跨行合并、页眉页脚剔除），带页码与节归属，' +
        '适合精读、引用和定位。默认返回全篇节清单 + 段落；可用 sectionId 只看一节，pages 只保留这些页的段落。' +
        '比 paper_read 更结构化，但 paper_read 才能看到图表/公式的版面文本。',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: '论文 id' },
          sectionId: { type: 'string', description: '只看这一节，如 "s3"（省略=全篇）' },
          pages: { type: 'string', description: '只保留这些页的段落，如 "2-4,7"（省略=全部）' },
          maxChars: { type: 'number', description: '正文字符预算，默认 32000，上限 160000；保留完整段落，首段过长时允许超出预算' },
        },
        required: ['id'],
        additionalProperties: false,
      },
      output: OUTPUT,
      async execute(args) {
        try {
          const id = args.id
          // 显式范围不依赖总页数，先校验，避免冷 doc.get/doc.build 先提取整本正文。
          if (args.pages !== undefined && String(args.pages).trim().toLowerCase() !== 'all') {
            if (!parsePages(args.pages)) throw new Error('pages 参数看不懂：' + args.pages)
          }
          let value
          try {
            value = await api['doc.get']({ id })
          } catch {
            // 文档模型还没建：建一次再读（扫描件会走 OCR 文本）
            await api['doc.build']({ id })
            value = await api['doc.get']({ id })
          }
          const doc = value && value.doc
          if (!doc || !Array.isArray(doc.paragraphs) || doc.paragraphs.length === 0) {
            return fail('这篇论文还没有可用的段落模型（可能没有文本层，也没跑过 OCR）。请先用 paper_read 按页读，或在工作台里点「重建文档模型」。')
          }
          const meta = (await api['library.get']({ id })).meta
          const wantedPages =
            args.pages === undefined ? null : parsePages(args.pages, meta.pageCount || doc.pdf && doc.pdf.pages || 0) ||
              (() => {
                throw new Error('pages 参数看不懂：' + args.pages)
              })()
          const pageSet = wantedPages === null ? null : new Set(wantedPages)
          const limit = Math.min(160000, Math.max(2000, Number(args.maxChars) || 32000))
          const sectionId = args.sectionId ? String(args.sectionId) : ''

          const sections = (doc.sections || []).filter((item) => !sectionId || item.id === sectionId)
          if (sections.length === 0) return fail('没有这一节：' + sectionId + '（可用 paper_doc 不带 sectionId 看节清单）')

          const sourceLabel =
            doc.source === 'layout'
              ? 'PP-StructureV3 版面模型 + PDF 文本层'
              : doc.source === 'ocr'
                ? 'PaddleOCR 扫描识别'
                : 'PDF 文本层'
          const head =
            '《' + meta.title + '》 来源：' + sourceLabel +
            '，共 ' + (doc.sections || []).length + ' 节 / ' + doc.paragraphs.length + ' 段。\n' +
            '节清单：' + (doc.sections || []).map((item) => item.id + ' p.' + item.page + ' ' + item.title).join('；')

          const parts = [head]
          let used = head.length
          let nextParagraph = null
          let emitted = 0
          for (const section of sections) {
            const body = doc.paragraphs.filter(
              (item) => item.section === section.id && (pageSet === null || pageSet.has(item.page)),
            )
            if (body.length === 0) continue
            const title = '## [' + section.id + '] ' + formatCitation(id, { page: section.page, sectionId: section.id }) + ' ' + section.title
            if (emitted > 0 && used + title.length > limit) {
              nextParagraph = body[0]
              break
            }
            parts.push('', title)
            used += title.length
            for (const paragraph of body) {
              const tag =
                paragraph.kind === 'heading'
                  ? '### '
                  : paragraph.kind === 'caption'
                    ? '【图表】'
                    : paragraph.kind === 'formula'
                      ? '【公式】'
                      : paragraph.kind === 'list'
                        ? '· '
                        : ''
              const line = tag + formatCitation(id, { page: paragraph.page, blockId: paragraph.blockId, revision: doc.revision }) + ' ' + paragraph.text
              if (emitted > 0 && used + line.length > limit) {
                nextParagraph = paragraph
                break
              }
              parts.push(line)
              used += line.length
              emitted += 1
            }
            if (nextParagraph) break
          }
          if (used > limit) parts.push('', '（首段超过 maxChars 预算，已保留完整段落。）')
          if (nextParagraph) parts.push('', '（已返回 ' + emitted + ' 个完整段落；后续未输出。下一段位于 p.' + nextParagraph.page + '，请用 sectionId 或 pages 缩小范围继续读。）')
          return ok(parts.join('\n'))
        } catch (error) {
          return fail('paper_doc 失败：' + (error && error.message ? error.message : String(error)))
        }
      },
    },

    {
      name: 'paper_explain',
      description:
        '深度讲解专用工具：一次性取回整篇论文上下文（默认最大 120000 字）+ 聚焦章节/选段上下文 + 周围关联图/表/公式清单（含图注、表格与可看图路径），并自动应用用户配置的精讲提示词/学科预设。' +
        '当用户点击「讲解整篇」「讲解本节」「讲解选中」或追问某公式/图表时优先调用它。',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: '论文 id' },
          mode: { type: 'string', enum: ['paper', 'section', 'selection'], description: '讲解粒度：paper=整篇；section=本节；selection=选中原文' },
          sectionId: { type: 'string', description: '目标章节 id（mode=section 或选段所在节）' },
          selectionText: { type: 'string', description: '用户选中的原文片段（mode=selection 时传入）' },
          page: { type: 'number', description: '聚焦页码（1 起算）' },
          blockId: { type: 'string', description: '聚焦段落或公式 blockId' },
          maxTotalChars: { type: 'number', description: '全篇总预算字符数，默认 120000，上限 300000' },
          preset: {
            type: 'string',
            enum: ['academic-default', 'cs-ai', 'biomed', 'math-physics', 'reviewer', 'plain-guide'],
            description: '可选：临时指定本次讲解的学科/视角预设（默认沿用用户设置）',
          },
        },
        required: ['id'],
        additionalProperties: false,
      },
      output: OUTPUT,
      async execute(args) {
        try {
          const result = await api['paper.explain'](args || {})
          return ok(result && typeof result.text === 'string' ? result.text : JSON.stringify(result, null, 2))
        } catch (error) {
          return fail('paper_explain 失败：' + (error && error.message ? error.message : String(error)))
        }
      },
    },

    {
      name: 'paper_ocr',
      description:
        '扫描件 OCR：调 PaddleOCR 云端接口（PaddleOCR-VL-1.6 / PP-StructureV3 / PP-OCRv6）把没有文本层的 PDF 转成按页的 Markdown。' +
        'action=start 提交任务后立即返回，随后用 action=status 轮询（state 变 done 才算完成，通常每页数秒）；' +
        'action=read 读已完成的全文，action=pages 读指定页。需要用户先在「设置 → 扫描件 OCR」填 API Key。',
      parameters: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['status', 'start', 'read', 'pages'], description: '默认 status' },
          id: { type: 'string', description: '论文 id' },
          pages: { type: 'string', description: 'action=pages 时的页码，如 "1-4" / "all"' },
          model: { type: 'string', description: '可选模型：PaddleOCR-VL-1.6（默认）/ PP-StructureV3 / PP-OCRv6' },
        },
        required: ['id'],
        additionalProperties: false,
      },
      output: OUTPUT,
      async execute(args) {
        try {
          const action = String(args.action || 'status')
          const id = String(args.id || '')
          if (!id) return fail('缺少 id：先用 paper_library action=list 找到论文 id')
          if (action === 'start') {
            const value = await api['ocr.start']({ id, model: args.model })
            const note =
              value.state === 'done'
                ? '这篇已经有 OCR 结果，直接 action=read 读全文。'
                : '已提交，jobId=' + (value.jobId || '（排队中）') + '；每 5~10 秒调一次 action=status 轮询。'
            return ok('《' + id + '》 OCR：' + value.state + '（模型 ' + value.model + '）\n' + note)
          }
          if (action === 'status') {
            const value = await api['ocr.status']({ id })
            if (value.state === 'failed') return ok('OCR 失败：' + value.error)
            return ok(
              'OCR 状态：' +
                value.state +
                '｜模型 ' +
                value.model +
                '｜进度 ' +
                value.extractedPages +
                '/' +
                (value.totalPages || '?') +
                ' 页｜已存 ' +
                value.pages +
                ' 页 / ' +
                value.chars +
                ' 字' +
                (value.state === 'done' ? '\n可以 action=read 或 action=pages 读正文，也可以调 paper_translate 只翻某几页。' : ''),
            )
          }
          if (action === 'read') {
            const value = await api['ocr.read']({ id })
            if (!value.markdown) return fail('这篇还没有 OCR 结果：先 action=start，再轮询 action=status。')
            return ok(truncate('OCR 全文（' + value.pages + ' 页 / ' + value.chars + ' 字）\n\n' + value.markdown))
          }
          if (action === 'pages') {
            const status = await api['ocr.status']({ id })
            const spec = args.pages === undefined ? '1-3' : String(args.pages)
            const wanted = parsePages(spec, Math.max(1, status.pages || status.totalPages || 1))
            if (wanted === null) return fail('pages 参数看不懂：' + spec)
            const value = await api['ocr.text']({ id, pages: wanted })
            if (!value.pages || value.pages.length === 0) {
              return fail('第 ' + wanted.join(',') + ' 页没有 OCR 文本；确认 action=status 已经是 done，或用 "all" 看全部。')
            }
            const body = value.pages.map((page) => '### ' + formatCitation(id, { page: page.n }) + '\n' + page.text).join('\n\n')
            return ok(truncate('OCR 第 ' + wanted.join(',') + ' 页：\n\n' + body))
          }
          return fail('不认识的 action：' + action)
        } catch (error) {
          return fail('paper_ocr 失败：' + error.message)
        }
      },
    },

    {
      name: 'paper_import',
      description:
        '把论文加入文献库。三种来源：path=本地 PDF 绝对路径；arxivId/doi=按编号抓取元数据并下载；' +
        'query=先在 arXiv/OpenAlex 搜一篇再入库（会自动取第一条）。',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: '本地 PDF 绝对路径' },
          arxivId: { type: 'string', description: 'arXiv 编号，如 2205.14135' },
          doi: { type: 'string', description: 'DOI' },
          query: { type: 'string', description: '关键词：自动检索并入库第一条结果' },
          topic: { type: 'string', description: '归入的专题（可选）' },
        },
        additionalProperties: false,
      },
      output: OUTPUT,
      async execute(args) {
        try {
          if (args.path) {
            const value = await api['library.importPath']({ path: args.path, topic: args.topic })
            return ok({ id: value.meta.id, title: value.meta.title, existed: value.existed })
          }
          if (args.query) {
            const found = await api['search.online']({ query: args.query, source: 'both', limit: 5 })
            if (!found.items || found.items.length === 0) return fail('没有搜到「' + args.query + '」')
            const item = found.items[0]
            if (!item.pdfUrl) return fail('第一条结果没有开放获取 PDF：' + item.title)
            const value = await api['search.import']({ item, topic: args.topic })
            return ok({ id: value.meta.id, title: value.meta.title, arxivId: value.meta.arxivId })
          }
          if (!args.arxivId && !args.doi) return fail('需要 path / query / arxivId / doi 之一')
          const [arxiv, config] = await Promise.all([import('./arxiv.js'), getConfig().catch(() => null)])
          const networkConfig = config?.network
          const meta = args.arxivId
            ? await arxiv.fetchArxivMeta(args.arxivId, { networkConfig })
            : (await arxiv.searchOpenAlex({ doi: args.doi, limit: 1, networkConfig })).items[0]
          if (!meta) return fail('未找到对应论文：' + (args.arxivId || args.doi))
          const value = await api['search.import']({ item: meta, topic: args.topic })
          return ok({ id: value.meta.id, title: value.meta.title })
        } catch (error) {
          return fail('paper_import 失败：' + error.message)
        }
      },
    },

    {
      name: 'paper_search_online',
      description: '在多学术索引源（arXiv、OpenAlex、Crossref、PubMed、Semantic Scholar 及中文学术/知网索引）检索论文（不下载）。用于找论文、核对标题/作者/年份/DOI。' +
        '返回 items、warnings、partialErrors、hasMore、nextCursor；来源失败不代表没有论文，须向用户说明告警。' +
        '需要下一批或明确重试失败来源时，保持 query/source/limit 不变，将 nextCursor 作为 cursor 再调用；持续失败保留告警，勿无限自动重试。',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: '关键词 / arXiv ID / DOI' },
          source: {
            type: 'string',
            enum: ['both', 'all', 'cn', 'arxiv', 'openalex', 'crossref', 'pubmed', 'semanticscholar'],
            description: '默认 both（arXiv+OpenAlex）；all=全源聚合；cn=中文学术（OpenAlex中文+Crossref，附知网查全文直链）',
          },
          limit: { type: 'number', description: '条数，默认 8，最多 25' },
          cursor: { type: 'string', description: '上次返回的 nextCursor；保持 query/source/limit 不变，用于下一批或重试失败来源' },
        },
        required: ['query'],
        additionalProperties: false,
      },
      output: OUTPUT,
      async execute(args) {
        try {
          const value = await api['search.online']({
            query: args.query,
            source: args.source || 'both',
            limit: Math.min(25, Math.max(1, Number(args.limit) || 8)),
            cursor: args.cursor,
          })
          return {
            ...ok({
              ...value,
              items: value.items.map((item, index) => ({
                n: index + 1,
                title: item.title,
                year: item.year,
                authors: item.authors,
                venue: item.venue,
                arxivId: item.arxivId,
                doi: item.doi,
                pdfUrl: item.pdfUrl,
                url: item.url || item.absUrl,
              })),
            }),
            isError: value.items.length === 0 && value.partialErrors.length > 0,
          }
        } catch (error) {
          return fail('paper_search_online 失败：' + error.message)
        }
      },
    },

    {
      name: 'paper_notes',
      description:
        '读写论文的标注与 AI 研读笔记。action=list 列旧高亮与富标注；action=add 追加一条旧高亮（text 必须是非空字符串）；' +
        'action=list_annotations 列出原文富标注；action=save_study_note 把深度讲解整理成结构化研读笔记并持久化到「笔记」页签；' +
        'action=list_study_notes 列出已存研读笔记；action=delete_study_note 删除指定 noteId。',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: '论文 id' },
          action: {
            type: 'string',
            enum: ['list', 'add', 'list_annotations', 'save_study_note', 'list_study_notes', 'delete_study_note'],
            description: '默认 list',
          },
          text: { type: 'string', description: 'add 时的高亮原文或笔记内容' },
          page: { type: 'number', description: 'add 或 save_study_note 所在页码' },
          note: { type: 'string', description: 'add 时的备注' },
          noteId: { type: 'string', description: 'save_study_note 覆盖更新已有笔记时传，或 delete_study_note 要删的笔记 id' },
          title: { type: 'string', description: 'save_study_note 的笔记标题（如 "§3 核心方法：Attention 机制"）' },
          scope: { type: 'string', enum: ['paper', 'section', 'page', 'selection', 'figure', 'formula'], description: '研读笔记范围，默认 section' },
          sectionId: { type: 'string', description: '所属章节 id' },
          blockId: { type: 'string', description: '所属块 id' },
          anchorQuote: { type: 'string', description: '锚定原文摘录（可选）' },
          markdown: { type: 'string', description: 'save_study_note 的结构化中文研读笔记正文（Markdown）' },
        },
        required: ['id'],
        additionalProperties: false,
      },
      output: OUTPUT,
      async execute(args) {
        try {
          const action = String(args.action || 'list')
          if (action === 'list') {
            const notes = await api['notes.get']({ id: args.id })
            const annotations = typeof api['annotations.list'] === 'function'
              ? (await api['annotations.list']({ id: args.id })).annotations
              : []
            return ok({ ...notes, annotations })
          }
          if (action === 'add') {
            if (typeof args.text !== 'string' || args.text.length === 0) return fail('add 需要提供非空字符串 text')
            const notes = await api['notes.get']({ id: args.id })
            const highlights = (notes.highlights || []).concat([
              {
                page: Number(args.page) || 1,
                text: String(args.text || ''),
                note: String(args.note || ''),
                rects: [],
                color: 'note',
                at: new Date().toISOString(),
              },
            ])
            await api['notes.save']({ id: args.id, highlights })
            return ok('已保存，共 ' + highlights.length + ' 条')
          }
          if (action === 'list_annotations') {
            return ok(await api['annotations.list']({ id: args.id }))
          }
          if (action === 'list_study_notes') {
            return ok(await api['studyNotes.list']({ id: args.id }))
          }
          if (action === 'save_study_note') {
            const value = await api['studyNotes.save']({
              id: args.id,
              note: {
                id: args.noteId || undefined,
                title: args.title || '研读笔记',
                scope: args.scope || 'section',
                sectionId: args.sectionId || null,
                page: args.page || 1,
                blockId: args.blockId || null,
                anchorQuote: args.anchorQuote || '',
                markdown: args.markdown || args.text || '',
              },
            })
            return ok({ saved: value.saved, total: (value.studyNotes || []).length })
          }
          if (action === 'delete_study_note') {
            if (!args.noteId) return fail('delete_study_note 需要提供 noteId')
            return ok(await api['studyNotes.delete']({ id: args.id, ids: [args.noteId] }))
          }
          return fail('未知 action：' + action)
        } catch (error) {
          return fail('paper_notes 失败：' + error.message)
        }
      },
    },

    {
      name: 'paper_translate',
      description:
        '把某一页译文追加到论文的中文版（面板「中文」页签会显示）。' +
        '调用前先用 paper_read 读该页原文，译文保留公式与术语，页面用 "## p.N" 分隔。',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: '论文 id' },
          page: { type: 'number', description: '页码' },
          markdown: { type: 'string', description: '该页中文译文（Markdown）' },
          mode: { type: 'string', enum: ['append', 'replace'], description: '默认 append' },
        },
        required: ['id', 'markdown'],
        additionalProperties: false,
      },
      output: OUTPUT,
      async execute(args) {
        try {
          const id = String(args.id || '')
          const markdown = String(args.markdown || '').trim()
          if (!markdown) return fail('markdown 不能为空')
          const page = Number(args.page) || 0
          const chunk = (page > 0 ? '## p.' + page + '\n\n' : '') + markdown + '\n\n'
          if (args.mode === 'replace') {
            await writeZh(id, chunk)
          } else {
            await writeZhAppend(id, chunk)
          }
          const full = await readZh(id)
          const pages = (full.match(/^## p\.\d+/gm) || []).length
          return ok('已写入 ' + (page > 0 ? 'p.' + page : '译文') + '，当前中文版共 ' + pages + ' 页 / ' + full.length + ' 字')
        } catch (error) {
          return fail('paper_translate 失败：' + error.message)
        }
      },
    },

    {
      name: 'paper_obsidian',
      description:
        '与 Obsidian「论文知识库」交互。action=status/scan 看库状态；read 读某篇卡片；' +
        'upsert 把字段与报告写进卡片（frontmatter 行级合并，只改传入的键）；' +
        'survey 写方向综述；search 在库里搜；open 在 Obsidian 打开。',
      parameters: {
        type: 'object',
        properties: {
          action: {
            type: 'string',
            enum: ['status', 'scan', 'read', 'upsert', 'survey', 'search', 'open'],
          },
          id: { type: 'string', description: 'upsert/read 时的论文 id' },
          path: { type: 'string', description: 'read/open 时的卡片绝对路径' },
          report: { type: 'string', description: 'upsert 时写入「精读报告」小节的 Markdown 全文' },
          sections: {
            type: 'object',
            description: 'upsert 时的字段，如 {"一句话结论":"…","研究问题":"…"}',
            additionalProperties: true,
          },
          fields: {
            type: 'object',
            description: 'upsert 时的 frontmatter 补丁，如 {"paper_status":"read","paper_priority":"high"}',
            additionalProperties: true,
          },
          topic: { type: 'string', description: 'survey 的主题名' },
          markdown: { type: 'string', description: 'survey 的综述全文' },
          query: { type: 'string', description: 'search 的关键词' },
        },
        required: ['action'],
        additionalProperties: false,
      },
      output: OUTPUT,
      async execute(args) {
        try {
          const action = String(args.action || 'status')
          if (action === 'status') return ok(await api['vault.status']({}))
          if (action === 'scan') return ok(await api['vault.scan']({}))
          if (action === 'read') {
            const value = await api['vault.read']({ id: args.id, path: args.path })
            return ok(truncate(value.frontmatter ? JSON.stringify(value.frontmatter) + '\n\n' + value.body : value.body))
          }
          if (action === 'upsert') {
            const value = await api['vault.upsert']({
              id: args.id,
              report: args.report,
              sections: args.sections,
              fields: args.fields,
            })
            return ok(value)
          }
          if (action === 'survey') {
            return ok(await api['vault.survey']({ topic: args.topic, markdown: args.markdown }))
          }
          if (action === 'search') return ok(await api['vault.search']({ query: args.query }))
          if (action === 'open') return ok(await api['vault.open']({ path: args.path }))
          return fail('未知 action：' + action)
        } catch (error) {
          return fail('paper_obsidian 失败：' + error.message)
        }
      },
    },

    {
      name: 'paper_citations',
      description:
        '为文献库中的单篇或多篇论文生成标准引文格式（bibtex / ris / gbt7714 / apa / ieee）。' +
        '传 id 或 ids 导出指定论文；两者都省略时导出全库。',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: '单篇论文 id（可选）' },
          ids: { type: 'array', items: { type: 'string' }, description: '论文 id 列表（可选，优先于 id）' },
          format: {
            type: 'string',
            enum: ['bibtex', 'ris', 'gbt7714', 'apa', 'ieee'],
            description: '引文格式，默认 bibtex',
          },
        },
        additionalProperties: false,
      },
      output: OUTPUT,
      async execute(args) {
        try {
          const ids = Array.isArray(args?.ids) && args.ids.length > 0
            ? args.ids.map((v) => String(v))
            : args?.id
              ? [String(args.id)]
              : undefined
          const result = await api['citations.export']({
            ids,
            format: args?.format || 'bibtex',
          })
          return ok(result)
        } catch (error) {
          return fail('paper_citations 失败：' + error.message)
        }
      },
    },

    {
      name: 'paper_search_library',
      description:
        '跨论文混合全文检索（SQLite FTS5 + BM25），覆盖原文段落（doc）、译文（trans）与研读笔记/批注（notes）。' +
        '返回带 [paperId / p.N / sectionId] 定位引用的命中列表，适合跨文献查重与多篇对比。',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: '检索关键词（支持中英文混合查询）' },
          limit: { type: 'number', description: '返回条数，默认 20，最多 100' },
          scope: {
            type: 'string',
            enum: ['all', 'doc', 'trans', 'notes'],
            description: '检索范围：all=全部；doc=原文段落；trans=译文；notes=研读笔记与批注（默认 all）',
          },
          topics: { type: 'array', items: { type: 'string' }, description: '可选：仅限指定专题的论文' },
          engine: {
            type: 'string',
            enum: ['auto', 'fts5', 'bm25'],
            description: '检索引擎，默认 auto',
          },
        },
        required: ['query'],
        additionalProperties: false,
      },
      output: OUTPUT,
      async execute(args) {
        try {
          const result = await api['library.search']({
            query: args?.query,
            limit: args?.limit,
            scope: args?.scope,
            topics: args?.topics,
            engine: args?.engine,
          })
          return ok(result)
        } catch (error) {
          return fail('paper_search_library 失败：' + error.message)
        }
      },
    },

    {
      name: 'paper_citation_graph',
      description:
        '基于 OpenAlex 构建以指定论文为中心的 1-2 跳引文关系图谱（cites / cited_by），' +
        '自动标注哪些节点已在本地文献库中（inLibrary / paperId），结果带本地缓存且不污染文献库。',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: '论文 id / OpenAlex Work ID (W...) / DOI / arXiv ID' },
          depth: { type: 'integer', minimum: 1, maximum: 2, description: '扩展跳数：1 或 2（默认 1）' },
          maxNodes: { type: 'integer', minimum: 1, maximum: 80, description: '最大节点数（默认 60，上限 80）' },
          forceRefresh: { type: 'boolean', description: '是否强制忽略缓存重新拉取，默认 false' },
        },
        required: ['id'],
        additionalProperties: false,
      },
      output: OUTPUT,
      async execute(args) {
        try {
          const result = await api['graph.build']({
            id: args?.id,
            depth: args?.depth,
            maxNodes: args?.maxNodes,
            forceRefresh: args?.forceRefresh,
          })
          return ok(result)
        } catch (error) {
          return fail('paper_citation_graph 失败：' + error.message)
        }
      },
    },

    {
      name: 'paper_roadmap',
      description:
        'LLMZeroToHero 论文路线：11 个阶段、553 篇中英对照 AI Infra 论文，含 ★必读与阅读进度。' +
        'action=overview 看阶段与进度；action=search 按关键词/阶段/★必读找论文；' +
        'action=next 推荐下一本该读的论文；action=import 把整阶段或指定 key 的论文入库（link 模式，不复制 PDF）。',
      parameters: {
        type: 'object',
        properties: {
          action: {
            type: 'string',
            enum: ['overview', 'search', 'next', 'import'],
            description: '操作类型，默认 overview',
          },
          query: { type: 'string', description: 'search 关键词：标题 / arXiv ID / 导读' },
          stage: { type: 'integer', minimum: 0, maximum: 20, description: '阶段编号（0..11）' },
          mustRead: { type: 'boolean', description: 'search 时只看 ★ 必读' },
          keys: {
            type: 'array',
            items: { type: 'string' },
            description: 'import 时的论文 key（arXiv ID 或短 ID）',
          },
          limit: { type: 'integer', minimum: 1, maximum: 50, description: 'search 返回条数，默认 15' },
        },
        additionalProperties: false,
      },
      output: OUTPUT,
      async execute(args) {
        try {
          const action = String(args?.action || 'overview')
          if (action === 'import') {
            const result = await api['roadmap.import']({
              keys: args?.keys,
              stage: args?.stage,
              all: !args?.keys && args?.stage === undefined,
            })
            return ok({
              total: result.total,
              imported: result.imported,
              existed: result.existed,
              failed: result.failed.slice(0, 10),
              items: result.items.slice(0, 20),
            })
          }
          const data = await api['roadmap.get']()
          if (!data.available) return fail(data.hint || '还没有 LLMZeroToHero 路线清单，请先刷新路线')
          if (action === 'next') return ok({ stats: data.stats, next: data.next })
          if (action === 'overview') {
            return ok({
              title: data.title,
              stats: data.stats,
              next: data.next,
              stages: data.stages.map((stage) => ({
                index: stage.index,
                title: stage.title,
                count: stage.count,
                mustRead: stage.mustReadCount,
                stats: stage.stats,
              })),
            })
          }
          if (action === 'search') {
            const query = String(args?.query || '').trim().toLowerCase()
            const stageFilter =
              args?.stage === undefined || args?.stage === null ? '' : String(args.stage)
            const mustRead = args?.mustRead === true
            const limit = Math.min(50, Math.max(1, Number(args?.limit) || 15))
            const hits = []
            for (const stage of data.stages) {
              if (stageFilter !== '' && String(stage.index) !== stageFilter) continue
              for (const paper of stage.papers) {
                if (mustRead && !paper.mustRead) continue
                if (query) {
                  const haystack = [
                    paper.title,
                    paper.key,
                    paper.arxivId,
                    paper.guide,
                    stage.title,
                  ]
                    .join(' ')
                    .toLowerCase()
                  if (!haystack.includes(query)) continue
                }
                hits.push({
                  ...paper,
                  stage: stage.index,
                  stageTitle: stage.shortTitle,
                })
                if (hits.length >= limit) break
              }
              if (hits.length >= limit) break
            }
            return ok({ total: hits.length, hits })
          }
          return fail('不认识的 action：' + action)
        } catch (error) {
          return fail('paper_roadmap 失败：' + error.message)
        }
      },
    },

    {
      name: 'paper_deposit',
      description:
        '论文沉淀：把一篇论文的"一句话结论 + 结构化理解"写进学习仓库（/root/study/learning/papers），' +
        '自动生成分享稿并把论文标为已读。action=list 查看已沉淀；action=read 读取某篇沉淀；' +
        'action=save 保存/更新沉淀；action=delete 删除沉淀。',
      parameters: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['list', 'read', 'save', 'delete'], description: '操作类型，默认 list' },
          id: { type: 'string', description: '论文 id（paperId）' },
          oneLiner: { type: 'string', description: '一句话结论（save 必填）' },
          problem: { type: 'string', description: '核心问题' },
          method: { type: 'string', description: '方法与关键设计' },
          insight: { type: 'string', description: '我的理解' },
          reusable: { type: 'string', description: '可复用点' },
          questions: { type: 'string', description: '还没搞懂的 / 后续问题' },
          shareDraft: { type: 'string', description: '分享稿（可选，空则自动生成）' },
          includeStudyNotes: { type: 'boolean', description: '是否附带工作台研读笔记，默认 true' },
          markRead: { type: 'boolean', description: '保存后是否标记为已读，默认 true' },
        },
        additionalProperties: false,
      },
      output: OUTPUT,
      async execute(args) {
        try {
          const action = String(args?.action || 'list')
          if (action === 'list') return ok(await api['deposit.list']())
          if (action === 'read') {
            const value = await api['deposit.read']({ paperId: args?.id })
            return ok({ entry: value.entry, markdown: truncate(value.markdown, 6000), path: value.repo + '/' + value.entry.file })
          }
          if (action === 'delete') {
            const value = await api['deposit.delete']({ paperId: args?.id })
            return ok({ removed: value.removed, count: (value.entries || []).length })
          }
          if (action === 'save') {
            const value = await api['deposit.save']({
              id: args?.id,
              oneLiner: args?.oneLiner,
              problem: args?.problem,
              method: args?.method,
              insight: args?.insight,
              reusable: args?.reusable,
              questions: args?.questions,
              shareDraft: args?.shareDraft,
              includeStudyNotes: args?.includeStudyNotes,
              markRead: args?.markRead,
            })
            return ok({
              entry: value.entry,
              path: value.path,
              shareDraft: value.entry.shareDraft,
            })
          }
          return fail('不认识的 action：' + action)
        } catch (error) {
          return fail('paper_deposit 失败：' + error.message)
        }
      },
    },
  ]
}

/** 把工具注册进宿主；返回注销函数数组。 */
export function registerTools(ctx, api) {
  if (!ctx.tools || typeof ctx.tools.register !== 'function') {
    console.error('[paper-workbench] tools 服务不可用，agent 工具未注册')
    return []
  }
  const disposers = []
  for (const tool of createTools(api)) {
    try {
      const dispose = ctx.tools.register(tool)
      if (typeof dispose === 'function') disposers.push(dispose)
    } catch (error) {
      console.error('[paper-workbench] 注册工具 ' + tool.name + ' 失败：' + error.message)
    }
  }
  console.log('[paper-workbench] 已注册 ' + disposers.length + ' 个 agent 工具')
  return disposers
}
