/**
 * 拖动手感测量：在 N 个组件的页面上，用真实鼠标按约 60Hz 的节奏拖动，统计
 *  - 帧间隔（掉帧情况）
 *  - 跟手延迟：被拖组件离"鼠标应该在的位置"差多少像素
 *  - 占位符跳动次数：同一条路径上布局重排了多少次（越少越稳）
 *  - 主线程耗时（Script / 样式 / 布局）
 *
 * 运行：pnpm build && pnpm perf [--count 40] [--moves 90] [--css "<样式>"] [--profile] [--headed]
 * --headed 会弹出真实窗口（使用 GPU 渲染），数字比无头的软件渲染更接近真实体验
 */
import { existsSync, mkdtempSync, readdirSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { chromium, type CDPSession, type Page } from 'playwright-core'
import { SCHEMA_VERSION, type AppData, type Widget } from '../src/types/data'

const EXTENSION_DIR = resolve(import.meta.dirname, '../.output/chrome-mv3')

function arg(name: string, fallback: string): string {
  const index = process.argv.indexOf(`--${name}`)
  return index >= 0 ? (process.argv[index + 1] ?? fallback) : fallback
}
const COUNT = Number(arg('count', '40'))
const MOVES = Number(arg('moves', '90'))
const EXTRA_CSS = arg('css', '')
const PROFILE = process.argv.includes('--profile')
const HEADED = process.argv.includes('--headed')
const TRACE = process.argv.includes('--trace')
const SEL = { item: '.grid-stack-item', dragging: '.ui-draggable-dragging', placeholder: '.grid-stack-placeholder' }

function findChromium(): string {
  const cache = join(homedir(), 'Library/Caches/ms-playwright')
  const dir = readdirSync(cache).filter((d) => d.startsWith('chromium-')).sort().pop()!
  const found = [
    join(cache, dir, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'),
    join(cache, dir, 'chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'),
  ].find(existsSync)
  if (!found) throw new Error('找不到 Chromium')
  return found
}

/** 铺满网格：小链接为主，混入链接组 / 时钟 / 待办 */
function seed(count: number): AppData {
  const now = Date.now()
  const widgets: Widget[] = []
  let x = 0
  let y = 0
  let rowH = 1
  const place = (w: number, h: number) => {
    if (x + w > 12) {
      x = 0
      y += rowH
      rowH = 1
    }
    const pos = { x, y, w, h }
    x += w
    rowH = Math.max(rowH, h)
    return pos
  }
  for (let i = 0; i < count; i++) {
    const id = `w${i}`
    if (i % 9 === 4) {
      widgets.push({
        id,
        type: 'linkGroup',
        layout: place(3, 3),
        updatedAt: now,
        props: {
          title: `分组 ${i}`,
          items: Array.from({ length: 8 }, (_, k) => ({ type: 'link' as const, id: `${id}-${k}`, title: `链接 ${k}`, url: `https://${id}-${k}.example.com/` })),
        },
      } as Widget)
    } else if (i % 9 === 7) {
      widgets.push({ id, type: i % 2 ? 'clock' : 'todo', layout: place(3, i % 2 ? 1 : 3), updatedAt: now, props: i % 2 ? {} : { title: '待办', items: [] } } as Widget)
    } else {
      widgets.push({
        id,
        type: 'link',
        layout: place(i % 3 === 0 ? 2 : 1, 1),
        updatedAt: now,
        props: { title: `站点${i}`, url: `https://site${i}.example.com/` },
      } as Widget)
    }
  }
  return {
    schemaVersion: SCHEMA_VERSION,
    deviceId: 'perf',
    updatedAt: now,
    settings: {
      theme: 'light',
      background: { kind: 'gradient', value: 'linear-gradient(135deg,#e0e7ff,#f1f5f9)' },
      searchEngine: 'google',
      layoutMode: 'flow',
    },
    pages: [{ id: 'page1', title: '首页', updatedAt: now, widgets }],
  } as AppData
}

const round = (n: number) => Math.round(n * 10) / 10
const pct = (sorted: number[], p: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? 0


interface TraceEvent {
  ph: string
  name: string
  pid: number
  tid: number
  dur?: number
  args?: { name?: string }
}

/** 浏览器级 CDP 会话：用来抓整个浏览器（渲染进程 / GPU 进程 / 浏览器进程）的 trace */
let browserSession: CDPSession | null = null

async function startTrace(): Promise<void> {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9333')
  browserSession = await browser.newBrowserCDPSession()
  await browserSession.send('Tracing.start', {
    categories: 'toplevel,devtools.timeline,disabled-by-default-devtools.timeline,cc,viz,gpu,input,latencyInfo',
    transferMode: 'ReturnAsStream',
  })
}

async function stopTrace(label: string): Promise<void> {
  if (!browserSession) return
  const session = browserSession
  const complete = new Promise<{ stream?: string }>((resolveDone) => session.once('Tracing.tracingComplete', resolveDone))
  await session.send('Tracing.end')
  const { stream } = await complete
  let text = ''
  for (;;) {
    const chunk = await session.send('IO.read', { handle: stream!, size: 1 << 20 })
    text += chunk.data
    if (chunk.eof) break
  }
  const events = (JSON.parse(text) as { traceEvents: TraceEvent[] }).traceEvents
  const procName = new Map<number, string>()
  const threadName = new Map<string, string>()
  for (const e of events) {
    if (e.ph !== 'M') continue
    if (e.name === 'process_name') procName.set(e.pid, e.args?.name ?? '')
    if (e.name === 'thread_name') threadName.set(`${e.pid}:${e.tid}`, e.args?.name ?? '')
  }
  const total = new Map<string, number>()
  for (const e of events) {
    if (e.ph !== 'X' || !e.dur) continue
    const key = `${procName.get(e.pid) ?? e.pid}/${threadName.get(`${e.pid}:${e.tid}`) ?? e.tid}  ${e.name}`
    total.set(key, (total.get(key) ?? 0) + e.dur / 1000)
  }
  console.log(`  trace Top（${label}，ms，嵌套事件会重复计入）：`)
  for (const [k, v] of [...total.entries()].sort((a, b) => b[1] - a[1]).slice(0, 28)) console.log(`    ${Math.round(v).toString().padStart(6)}  ${k}`)
}

async function measureDrag(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
  label: string,
  grab: { dx: number; dy: number },
): Promise<void> {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Performance.enable')
  const metric = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]))

  await page.evaluate(
    ({ dragSel, phSel, grab }) => {
      const w = window as unknown as {
        __deltas: number[]
        __lag: number[]
        __ph: string[]
        __run: boolean
        __ptr: { x: number; y: number }
        __scroll: number
        __up: number
        __settled: number
        __gen: number
      }
      w.__deltas = []
      w.__lag = []
      w.__ph = []
      w.__run = true
      // 每次测量用新的代次，保证上一次测量遗留的 rAF 回调不会继续跑
      const gen = (w.__gen = (w.__gen ?? 0) + 1)
      w.__scroll = 0
      w.__up = 0
      w.__settled = 0
      w.__ptr = { x: 0, y: 0 }
      window.addEventListener(
        'mousemove',
        (e) => {
          if (w.__gen === gen) w.__ptr = { x: e.clientX, y: e.clientY }
        },
        true,
      )
      window.addEventListener(
        'mouseup',
        () => {
          if (w.__gen === gen) w.__up = performance.now()
        },
        true,
      )
      let last = performance.now()
      let sinceDrag = 0
      const loop = (t: number) => {
        if (w.__gen !== gen) return
        w.__deltas.push(t - last)
        w.__scroll = Math.max(w.__scroll, window.scrollY)
        last = t
        const el = document.querySelector(dragSel)
        if (el) {
          sinceDrag++
          const r = el.getBoundingClientRect()
          // 刚开始拖的头几帧组件还在追上鼠标，不计入
          // 松手之后是"飞向落点"的动画，不算跟手延迟
          if (sinceDrag > 4 && !w.__up) w.__lag.push(Math.hypot(r.left + grab.dx - w.__ptr.x, r.top + grab.dy - w.__ptr.y))
        }
        else if (w.__up && !w.__settled) w.__settled = t - w.__up
        const ph = document.querySelector(phSel)
        if (ph) {
          const r = ph.getBoundingClientRect()
          const key = `${Math.round(r.left / 8)},${Math.round(r.top / 8)},${Math.round(r.width / 8)},${Math.round(r.height / 8)}`
          if (w.__ph[w.__ph.length - 1] !== key) w.__ph.push(key)
        }
        if (w.__run) requestAnimationFrame(loop)
      }
      requestAnimationFrame(loop)
    },
    { dragSel: SEL.dragging, phSel: SEL.placeholder, grab },
  )

  if (PROFILE) {
    await cdp.send('Profiler.enable')
    await cdp.send('Profiler.setSamplingInterval', { interval: 500 })
    await cdp.send('Profiler.start')
  }
  if (TRACE) await startTrace()
  const before = await metric()
  const started = Date.now()
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + 12, from.y + 6, { steps: 3 })
  for (let i = 1; i <= MOVES; i++) {
    const t = i / MOVES
    await page.mouse.move(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t)
    await page.waitForTimeout(16)
  }
  await page.mouse.up()
  const elapsed = Date.now() - started
  const after = await metric()
  if (TRACE) await stopTrace(label)
  if (PROFILE) {
    const { profile } = await cdp.send('Profiler.stop')
    const self = new Map<string, number>()
    const byId = new Map(profile.nodes.map((n) => [n.id, n]))
    const dt = profile.timeDeltas ?? []
    profile.samples?.forEach((id, i) => {
      const f = byId.get(id)!.callFrame
      const key = `${f.functionName || '(anon)'} ${f.url.split('/').pop() ?? ''}:${f.lineNumber}`
      self.set(key, (self.get(key) ?? 0) + (dt[i] ?? 0) / 1000)
    })
    console.log('  CPU 采样 Top（自身耗时 ms）：')
    for (const [k, v] of [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10)) console.log(`    ${Math.round(v).toString().padStart(6)}  ${k}`)
  }
  await page.waitForTimeout(400)

  const { deltas, lag, ph, scroll, settled } = await page.evaluate(() => {
    const w = window as unknown as { __deltas: number[]; __lag: number[]; __ph: string[]; __run: boolean; __scroll: number; __settled: number }
    w.__run = false
    return { deltas: w.__deltas, lag: w.__lag, ph: w.__ph, scroll: w.__scroll, settled: w.__settled }
  })
  const sortedDeltas = [...deltas].sort((a, b) => a - b)
  const sortedLag = [...lag].sort((a, b) => a - b)
  const diff = (k: string) => Math.round(((after[k] ?? 0) - (before[k] ?? 0)) * 1000)
  console.log(`\n【${label}】耗时 ${elapsed}ms`)
  console.log(
    `  帧间隔 mean=${round(deltas.reduce((a, b) => a + b, 0) / (deltas.length || 1))}ms p95=${round(pct(sortedDeltas, 0.95))}ms  超过 33ms：${deltas.filter((d) => d > 33).length}/${deltas.length}`,
  )
  console.log(`  跟手延迟 mean=${round(sortedLag.reduce((a, b) => a + b, 0) / (sortedLag.length || 1))}px p95=${round(pct(sortedLag, 0.95))}px max=${round(sortedLag.at(-1) ?? 0)}px（样本 ${lag.length}，页面滚动 ${Math.round(scroll)}px）`)
  console.log(`  占位符位置变化 ${Math.max(0, ph.length - 1)} 次｜松手到落位 ${Math.round(settled)}ms`)
  console.log(
    `  主线程(ms) Task=${diff('TaskDuration')} Script=${diff('ScriptDuration')} 样式=${diff('RecalcStyleDuration')}(${(after.RecalcStyleCount ?? 0) - (before.RecalcStyleCount ?? 0)}次) 布局=${diff('LayoutDuration')}(${(after.LayoutCount ?? 0) - (before.LayoutCount ?? 0)}次)`,
  )
}

const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'homepage-perf-')), {
  executablePath: findChromium(),
  headless: !HEADED,
  args: [`--disable-extensions-except=${EXTENSION_DIR}`, `--load-extension=${EXTENSION_DIR}`, ...(TRACE ? ['--remote-debugging-port=9333'] : [])],
})
try {
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'))
  const base = `chrome-extension://${new URL(worker.url()).host}/newtab.html`
  const page = await context.newPage()
  page.on('pageerror', (e) => console.error('页面异常：', e.message))
  // tsx 会给具名函数注入 __name 辅助函数，page.evaluate 里没有它
  await page.addInitScript('window.__name = (f) => f')
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(base)
  await page.evaluate((data) => chrome.storage.local.set({ appData: data }), seed(COUNT))
  await page.goto(base)
  await page.waitForSelector(SEL.item)
  if (EXTRA_CSS) await page.addStyleTag({ content: EXTRA_CSS })
  // 新开的标签页在无头模式下可能还没被当作可见页面，先激活并预热
  await page.bringToFront()
  await page.mouse.move(300, 300)
  await page.waitForTimeout(1500)

  // 空闲基线：没有任何操作时的帧间隔，用来区分"环境本身的上限"和"拖动带来的额外开销"
  const idle = await page.evaluate(
    () =>
      new Promise<number[]>((done) => {
        const out: number[] = []
        let last = performance.now()
        const tick = (t: number) => {
          out.push(t - last)
          last = t
          if (out.length < 90) requestAnimationFrame(tick)
          else done(out)
        }
        requestAnimationFrame(tick)
      }),
  )
  console.log(`空闲基线 帧间隔 mean=${round(idle.reduce((a, b) => a + b, 0) / idle.length)}ms`)

  const board = (await page.locator('.board').boundingBox())!
  console.log(`组件数 ${COUNT}｜看板 ${Math.round(board.width)}×${Math.round(board.height)}${EXTRA_CSS ? `｜额外样式：${EXTRA_CSS}` : ''}`)

  const first = page.locator(SEL.item).first()
  const fb = (await first.boundingBox())!
  const start1 = { x: fb.x + fb.width / 2, y: fb.y + fb.height / 2 }
  await measureDrag(page, start1, { x: board.x + board.width * 0.7, y: board.y + 360 }, '拖动单链接穿过中间的组件', { dx: start1.x - fb.x, dy: start1.y - fb.y })

  const group = page.locator(SEL.item, { has: page.locator('.group-title') }).first()
  const gb = (await group.boundingBox())!
  const start2 = { x: gb.x + 40, y: gb.y + 14 }
  await measureDrag(page, start2, { x: board.x + board.width * 0.3, y: Math.min(gb.y + 420, 640) }, '拖动链接组（内容多）', { dx: start2.x - gb.x, dy: start2.y - gb.y })
} finally {
  await context.close()
}
