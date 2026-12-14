// Measure the real browser layout. The reader bridge's lightweight DOM has no CSS layout engine.
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'

const candidates = [
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ...[process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA]
    .filter(Boolean).flatMap(dir => [join(dir, 'Google/Chrome/Application/chrome.exe'), join(dir, 'Microsoft/Edge/Application/msedge.exe')]),
]
const browser = candidates.find(file => existsSync(file))
if (!browser) {
  console.log('SKIP PDF zoom layout requires Chrome, Chromium or Edge')
  process.exit(0)
}

async function measure() {
  const { state, render } = window.__pb
  const rect = node => node.getBoundingClientRect()
  const query = selector => document.querySelector(selector)
  const errors = []
  const samples = []
  const line = { text: 'Zoom', bbox: [60, 80, 240, 104], size: 16 }
  const highlight = { page: 2, text: line.text, rects: [{ x: 0.1, y: 0.1, w: 0.3, h: 0.03 }] }
  state.current = { meta: { id: 'zoom', title: 'Zoom', pageCount: 3 }, notes: { highlights: [highlight] } }
  state.pageInfo = { w: 600, h: 800 }
  state.pageLinesByPage[2] = { width: 600, height: 800, lines: [line] }
  Object.assign(state.layout, { sideOpen: false, commentsOpen: false, chatOpen: false })
  Object.assign(state, { tab: 'page', page: 2, pendingPage: 2 })
  render(true)

  function click(label, count = 1) {
    for (let i = 0; i < count; i++) {
      const buttons = document.querySelectorAll('.page-pane .toolbar button')
      Array.from(buttons).find(button => button.textContent === label).click()
    }
  }
  function loadImages() {
    // Load every placeholder before the observer can request a file:// PDF endpoint.
    for (const img of document.querySelectorAll('.page-wrap img[data-src]')) {
      const scale = Number(new URL(img.dataset.src, location.href).searchParams.get('scale'))
      img.removeAttribute('data-src')
      img.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${600 * scale}" height="${800 * scale}"/>`)
    }
  }
  async function check(percent) {
    const stage = query('.page-scroll')
    const page = query('.page-wrap[data-page="2"]')
    const img = page.querySelector('img')
    loadImages()
    await img.decode()
    const css = getComputedStyle(stage)
    const fit = stage.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight)
    const width = fit * percent / 100
    const image = rect(img)
    const text = page.querySelector('.pdf-line')
    const mark = rect(page.querySelector('.hl'))
    const label = `${fit}px at ${percent}%`
    samples.push(`${label} => ${image.width} (source ${img.naturalWidth})`)
    const near = (name, actual, expected) => {
      if (!(Math.abs(actual - expected) < 1)) errors.push(`${label} ${name}: ${actual} vs ${expected}`)
    }
    near('button', parseInt(query('[title="适合宽度"]').textContent), percent)
    near('page', rect(page).width, width)
    near('image', image.width, width)
    near('height', image.height, width * 4 / 3)
    near('font', parseFloat(getComputedStyle(text).fontSize), width * 16 / 600)
    near('highlight', mark.width, width * 0.3)
    near('highlight x', mark.left, image.left + width * 0.1)
    near('highlight y', mark.top, image.top + image.height * 0.1)
    for (const edge of ['left', 'top', 'right', 'bottom']) near('text ' + edge, rect(text)[edge], mark[edge])
    const middle = rect(stage).top + stage.clientHeight / 2
    if (state.page !== 2 || image.top > middle || image.bottom < middle) errors.push(`${label} lost page 2`)
    if (percent === 300) {
      stage.scrollLeft = 0
      if (rect(img).left < rect(stage).left) errors.push(`${label} left edge clipped`)
      stage.scrollLeft = stage.scrollWidth
      if (!stage.scrollLeft || rect(img).right > rect(stage).left + stage.clientWidth + 1) errors.push(`${label} right edge clipped`)
      query('#page-crop-explain').click()
      const overlay = query('.page-wrap[data-page="2"] .crop-overlay')
      const x = rect(overlay).right - 150
      const y = rect(overlay).top + 100
      overlay.dispatchEvent(new PointerEvent('pointerdown', { clientX: x, clientY: y }))
      overlay.dispatchEvent(new PointerEvent('pointerup', { clientX: x + 100, clientY: y + 100 }))
      const box = rect(query('.crop-box.confirmed'))
      near('crop left', box.left, x)
      near('crop top', box.top, y)
      near('crop width', box.width, 100)
      near('crop height', box.height, 100)
      near('crop normalized x', state.cropSelection.rect.x0 * width, width - 150)
      query('#page-crop-explain').click()
    }
  }
  for (const width of [1120, 580]) {
    query('#app').style.width = width + 'px'
    query('[title="适合宽度"]').click()
    await check(100)
    click('＋')
    await check(115)
    click('＋', 3)
    await check(160)
    click('＋', 11)
    await check(300)
    query('[title="适合宽度"]').click()
    await check(100)
    click('－')
    await check(85)
    click('－', 4)
    await check(40)
    if (width === 580) {
      // More than two short pages fit. The reading line can cross a neighbour at either end.
      for (const target of [1, 3]) {
        Object.assign(state, { page: target, pendingPage: target })
        render(true)
        loadImages()
        await new Promise(resolve => setTimeout(resolve, 100))
        if (state.page !== target) errors.push(`40% lost page ${target}`)
      }
      const stage = query('.page-scroll')
      stage.scrollTop = (stage.scrollHeight - stage.clientHeight) / 2
      stage.dispatchEvent(new Event('scroll'))
      if (state.page !== 2) errors.push('scroll did not release the last page')
    }
    query('[title="适合宽度"]').click()
    await check(100)
  }
  return { samples, errors }
}

const dir = await mkdtemp(join(tmpdir(), 'pb-zoom-'))
try {
  const fixture = join(dir, 'reader.html')
  const app = await readFile(new URL('../assets/app/app.js', import.meta.url), 'utf8')
  const css = await readFile(new URL('../assets/app/style.css', import.meta.url), 'utf8')
  await writeFile(fixture, `<!doctype html><meta charset="utf-8"><style>${css}</style>
    <div id="app"></div><div id="toast" hidden></div><pre id="result"></pre>
    <script>window.fetch = async () => ({ json: async () => ({ ok: true, value: {} }) })</script>
    <script type="module">${app}</script>
    <script>window.addEventListener('load', async () => {
      const result = document.getElementById('result')
      try { result.textContent = JSON.stringify(await (${measure})()) }
      catch (error) { result.textContent = JSON.stringify({ errors: [error.stack] }) }
    })</script>`)
  const { stdout } = await promisify(execFile)(browser, [
    '--headless', '--disable-background-networking', '--no-first-run', `--user-data-dir=${join(dir, 'profile')}`,
    '--window-size=1320,900', '--virtual-time-budget=5000', '--dump-dom', pathToFileURL(fixture).href,
  ], { timeout: 30000, maxBuffer: 4 * 1024 * 1024, windowsHide: true })
  const report = stdout.match(/<pre id="result">(.+?)<\/pre>/)?.[1]
  if (!report) throw new Error('Browser did not finish PDF zoom measurements')
  const { samples, errors } = JSON.parse(report.replaceAll('&gt;', '>'))
  if (samples) console.log(samples.join('\n'))
  if (errors.length) throw new Error(`${errors.length} failed checks\n${errors.slice(0, 15).join('\n')}`)
  console.log(`PASS ${samples.length} PDF zoom measurements`)
} finally {
  await rm(dir, { recursive: true, force: true, maxRetries: 5 })
}
