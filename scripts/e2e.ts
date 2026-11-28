/**
 * 端到端检查：把构建好的扩展真正装进 Chromium，用真实鼠标事件验证拖动、右键菜单、缩放和图标。
 * 浏览器沿用 Playwright 缓存里的 Chromium（`pnpm exec playwright-core install chromium` 可安装）。
 *
 * 运行：pnpm build && pnpm e2e
 * 截图输出到系统临时目录下的 homepage-e2e/。
 */
import { existsSync, mkdirSync, mkdtempSync, readdirSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { chromium, type BrowserContext, type Page } from 'playwright-core'
import { SCHEMA_VERSION, type AppData, type Widget } from '../src/types/data'

const EXTENSION_DIR = resolve(import.meta.dirname, '../.output/chrome-mv3')
const SHOTS_DIR = join(tmpdir(), 'homepage-e2e')
mkdirSync(SHOTS_DIR, { recursive: true })

function findChromium(): string {
  const cache = join(homedir(), 'Library/Caches/ms-playwright')
  const dir = existsSync(cache) ? readdirSync(cache).filter((d) => d.startsWith('chromium-')).sort().pop() : undefined
  if (!dir) throw new Error('找不到 Playwright 的 Chromium，请先安装')
  const candidates = [
    join(cache, dir, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'),
    join(cache, dir, 'chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'),
    join(cache, dir, 'chrome-linux64/chrome'),
  ]
  const found = candidates.find(existsSync)
  if (!found) throw new Error(`在 ${dir} 里找不到 Chromium 可执行文件`)
  return found
}

const failures: string[] = []
function check(name: string, ok: boolean, detail = ''): void {
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? `  ${detail}` : ''}`)
  if (!ok) failures.push(name)
}

function seed(): AppData {
  const now = Date.now()
  const link = (id: string, title: string, x: number, y: number, w = 1, h = 1): Widget => ({
    id,
    type: 'link',
    layout: { x, y, w, h },
    updatedAt: now,
    props: { title, url: `https://${title.toLowerCase()}.example.com/` },
  })
  return {
    schemaVersion: SCHEMA_VERSION,
    deviceId: 'e2e',
    updatedAt: now,
    settings: {
      theme: 'light',
      background: { kind: 'gradient', value: 'linear-gradient(135deg,#e0e7ff,#f1f5f9)' },
      searchEngine: 'google',
      layoutMode: 'flow',
    },
    pages: [
      {
        id: 'page1',
        title: '首页',
        updatedAt: now,
        widgets: [
          link('a', 'A', 0, 0),
          link('b', 'B', 1, 0),
          link('c', 'C', 2, 0, 2, 1),
          {
            id: 'g',
            type: 'linkGroup',
            layout: { x: 0, y: 1, w: 3, h: 3 },
            updatedAt: now,
            props: {
              title: '开发',
              items: ['One', 'Two', 'Three', 'Four'].map((t, i) => ({
                type: 'link' as const,
                id: `g${i}`,
                title: t,
                url: `https://${t.toLowerCase()}.example.com/`,
              })),
            },
          },
          { id: 'clock', type: 'clock', layout: { x: 4, y: 0, w: 3, h: 1 }, updatedAt: now, props: {} },
          { id: 'todo', type: 'todo', layout: { x: 3, y: 1, w: 3, h: 3 }, updatedAt: now, props: { title: '待办', items: [] } },
        ],
      },
    ],
  } as AppData
}

async function storedWidgets(page: Page): Promise<Widget[]> {
  await page.waitForTimeout(700) // 等防抖保存
  const stored = await page.evaluate(async () => (await chrome.storage.local.get('appData')).appData as AppData)
  return stored.pages[0]!.widgets.filter((w) => !w.deleted)
}

const widgetById = (list: Widget[], id: string) => list.find((w) => w.id === id)!
const tile = (page: Page, title: string) =>
  page.locator('.grid-stack-item', { has: page.locator('.tile-title', { hasText: new RegExp(`^${title}$`) }) })

async function dragTo(page: Page, from: { x: number; y: number }, to: { x: number; y: number }): Promise<void> {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + 12, from.y + 4, { steps: 4 })
  await page.mouse.move(to.x, to.y, { steps: 25 })
  await page.mouse.up()
}

async function center(locator: ReturnType<Page['locator']>): Promise<{ x: number; y: number }> {
  const box = await locator.boundingBox()
  if (!box) throw new Error('元素不可见')
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

async function menuLabels(page: Page): Promise<string[]> {
  return (await page.locator('.context-menu .context-item, .context-menu .context-header').allInnerTexts()).map((t) => t.trim())
}


/** 屏幕上（gridstack 引擎里）各组件的位置，和保存下来的数据是否一致 */
async function screenMatchesData(page: Page): Promise<{ same: boolean; detail: string }> {
  const screen = await page.evaluate(() => {
    const grid = (document.querySelector('.grid-stack') as unknown as { gridstack: { engine: { nodes: { id: string; x: number; y: number; w: number; h: number }[] } } }).gridstack
    return grid.engine.nodes.map((n) => `${n.id}:${n.x},${n.y},${n.w}x${n.h}`).sort().join(' ')
  })
  const saved = (await storedWidgets(page)).map((w) => `${w.id}:${w.layout.x},${w.layout.y},${w.layout.w}x${w.layout.h}`).sort().join(' ')
  return { same: screen === saved, detail: screen === saved ? screen : `屏幕 ${screen} ≠ 数据 ${saved}` }
}

async function run(context: BrowserContext): Promise<void> {
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'))
  const extensionId = new URL(worker.url()).host
  const url = `chrome-extension://${extensionId}/newtab.html`

  const page = await context.newPage()
  await page.setViewportSize({ width: 1440, height: 900 })
  const errors: string[] = []
  const dialogs: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  // 删除类操作已经不再弹原生确认框，出现任何弹窗都记下来
  page.on('dialog', (d) => {
    dialogs.push(d.message())
    void d.dismiss()
  })
  await page.goto(url)
  await page.waitForTimeout(800) // 等首次加载的默认数据落盘，不然会盖掉下面写入的数据
  // 下面所有检查都按中文界面的文案找元素：固定成中文，不随浏览器语言变化（语言切换另有 runLanguage 验证）
  await page.evaluate((data) => chrome.storage.local.set({ appData: data, 'local:language': 'zh' }), seed())
  await page.reload()
  await page.waitForSelector('.grid-stack-item')
  await page.waitForTimeout(300) // 无头模式下首帧合成可能留有残影，等一下再截图
  await page.screenshot({ path: join(SHOTS_DIR, '1-initial.png') })
  const overflow = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)
  check('初始页面没有多余的纵向滚动', overflow <= 0, `溢出 ${overflow}px`)

  // --- 图标 ---
  const manifest = await page.evaluate(() => chrome.runtime.getManifest())
  check('manifest 声明了图标', Object.keys(manifest.icons ?? {}).length === 5, JSON.stringify(manifest.icons))
  const iconOk = await page.evaluate(async (id) => {
    const res = await fetch(`chrome-extension://${id}/icon/128.png`)
    return res.ok && res.headers.get('content-type')?.includes('png')
  }, extensionId)
  check('图标文件可访问', !!iconOk)
  const logoOk = await page.evaluate(async (id) => (await fetch(`chrome-extension://${id}/preset-icons/jd.png`)).ok, extensionId)
  check('常用网站 logo 随扩展一起打包', !!logoOk)

  // --- 不进编辑模式也能直接拖动 ---
  const board = (await page.locator('.board').boundingBox())!
  const colStep = board.width / 12
  const colCenter = (col: number) => board.x + col * colStep + colStep / 2
  const rowCenter = (row: number) => board.y + row * 96 + 48

  const a = tile(page, 'A')
  await dragTo(page, await center(a), { x: colCenter(10), y: rowCenter(0) })
  let widgets = await storedWidgets(page)
  // 第 0 行没排满（后面的链接组、待办在第 1 行，不会被顶上来），所以 A 接在这一行的最后一个组件后面
  check(
    '不进编辑模式，直接拖动链接磁贴生效，整齐排列下接在这一行的最后',
    widgetById(widgets, 'a').layout.x >= 6 && widgetById(widgets, 'a').layout.y === 0,
    JSON.stringify(widgetById(widgets, 'a').layout),
  )
  check('第 0 行没排满，下一行的链接组不会被顶上去', widgetById(widgets, 'g').layout.y === 1 && widgetById(widgets, 'todo').layout.y === 1, JSON.stringify([widgetById(widgets, 'g').layout, widgetById(widgets, 'todo').layout]))
  check('拖动结束不会误触发跳转', page.url() === url, page.url())

  // 整齐排列：其余组件靠拢，没有留下 A 原来的空位
  check('整齐排列模式下后面的组件自动补位', widgetById(widgets, 'b').layout.x <= 1, JSON.stringify(widgetById(widgets, 'b').layout))

  // 把组件拖到别的组件上：对方让位，不会被拒绝
  const group = page.locator('.grid-stack-item', { has: page.locator('.group-title', { hasText: '开发' }) })
  await dragTo(page, await center(group.locator('.group-title')), { x: colCenter(3), y: rowCenter(1) })
  widgets = await storedWidgets(page)
  const live = widgets
  const overlapped = live.some((p, i) =>
    live.slice(i + 1).some((q) => p.layout.x < q.layout.x + q.layout.w && q.layout.x < p.layout.x + p.layout.w && p.layout.y < q.layout.y + q.layout.h && q.layout.y < p.layout.y + p.layout.h),
  )
  check('把链接组拖到待办上方，两者互相让位且没有重叠', !overlapped)
  await page.screenshot({ path: join(SHOTS_DIR, '2-after-drag.png') })

  // --- 右键菜单：单链接 ---
  await tile(page, 'B').locator('.tile').click({ button: 'right' })
  let labels = await menuLabels(page)
  check('单链接右键菜单包含 打开/编辑/大小/布局/删除', ['打开', '编辑…', '小', '中', '大', '调整布局', '删除'].every((k) => labels.some((l) => l.includes(k))), labels.join(' | '))
  await page.screenshot({ path: join(SHOTS_DIR, '3-link-menu.png') })
  await page.locator('.context-item', { hasText: /^\s*✓?\s*大/ }).first().click()
  widgets = await storedWidgets(page)
  const synced = await screenMatchesData(page)
  check('右键改大小后，屏幕上的位置和保存的数据一致（其余组件靠拢后也写回了）', synced.same, synced.detail)
  check('通过右键菜单把链接改成大号（2×2）', widgetById(widgets, 'b').layout.w === 2 && widgetById(widgets, 'b').layout.h === 2, JSON.stringify(widgetById(widgets, 'b').layout))
  check('大号磁贴使用大图标样式', (await tile(page, 'B').locator('.tile-L').count()) === 1)
  await page.screenshot({ path: join(SHOTS_DIR, '4-large-tile.png') })

  // 点空白处关闭菜单
  await tile(page, 'C').locator('.tile').click({ button: 'right' })
  await page.keyboard.press('Escape')
  check('Esc 关闭右键菜单', (await page.locator('.context-menu').count()) === 0)

  // --- 右键菜单：链接组内的链接 ---
  await page.locator('.group-link', { hasText: 'Two' }).click({ button: 'right' })
  labels = await menuLabels(page)
  check(
    '链接组内的链接有自己的菜单：编辑所属组 / 移出为单链接 / 删除',
    ['编辑所属链接组', '移出为单链接', '删除此链接'].every((k) => labels.some((l) => l.includes(k))),
    labels.join(' | '),
  )
  await page.locator('.context-item', { hasText: '删除此链接' }).click()
  await page.waitForTimeout(200)
  check('删除链接组里的链接后少一行', (await page.locator('.group-link').count()) === 3)
  check('删除后底部出现带「撤销」按钮的提示', (await page.locator('.toast', { hasText: '已删除「Two」' }).locator('.toast-action', { hasText: '撤销' }).count()) === 1)
  await page.locator('.toast-action', { hasText: '撤销' }).click()
  await page.waitForTimeout(300)
  check('点「撤销」后链接回来', (await page.locator('.group-link').count()) === 4)
  await page.locator('.group-link', { hasText: 'Two' }).click({ button: 'right' })
  await page.locator('.context-item', { hasText: '删除此链接' }).click()
  await page.waitForTimeout(200)

  // --- 右键菜单：链接组本身、待办、时钟 ---
  await group.locator('.group-title').click({ button: 'right' })
  labels = await menuLabels(page)
  check('链接组菜单含展开/大小预设', labels.some((l) => l.includes('展开为单链接')) && labels.some((l) => l.includes('4×4')), labels.join(' | '))
  await page.keyboard.press('Escape')
  await page.locator('.widget-todo').click({ button: 'right', position: { x: 20, y: 20 } })
  labels = await menuLabels(page)
  check('待办菜单含设置/大小/删除', labels.some((l) => l.includes('设置')) && labels.some((l) => l.includes('删除')), labels.join(' | '))
  await page.keyboard.press('Escape')

  // --- 右键菜单：空白处 ---
  await page.mouse.click(40, 700, { button: 'right' })
  labels = await menuLabels(page)
  check('空白处右键菜单含 添加组件/导入/布局方式', labels.some((l) => l.includes('添加组件')) && labels.some((l) => l.includes('整齐排列')), labels.join(' | '))
  await page.locator('.context-item', { hasText: '调整布局' }).click()
  check('通过右键进入布局调整，出现提示条', (await page.locator('.edit-hint').count()) === 1)
  await page.screenshot({ path: join(SHOTS_DIR, '5-edit-mode.png') })

  // --- 编辑模式：拖右下角缩放链接组 ---
  const before = widgetById(await storedWidgets(page), 'g').layout
  const handle = group.locator('.ui-resizable-se')
  await dragTo(page, await center(handle), { x: (await center(handle)).x + 220, y: (await center(handle)).y + 100 })
  const after = widgetById(await storedWidgets(page), 'g').layout
  check('拖右下角缩放链接组', after.w > before.w || after.h > before.h, `${JSON.stringify(before)} → ${JSON.stringify(after)}`)

  // --- 切换到自由摆放：拖到下方空位后保留间隙 ---
  await page.locator('.edit-hint .segmented button', { hasText: '自由摆放' }).click()
  const clock = page.locator('.grid-stack-item', { has: page.locator('.widget-clock') })
  await dragTo(page, await center(clock), { x: colCenter(8), y: rowCenter(6) })
  const clockLayout = widgetById(await storedWidgets(page), 'clock').layout
  check('自由摆放模式下保留空隙（不会被自动顶上去）', clockLayout.y >= 4, JSON.stringify(clockLayout))
  await page.locator('.edit-hint .segmented button', { hasText: '整齐排列' }).click()
  const flowed = widgetById(await storedWidgets(page), 'clock').layout
  // 下面的行都被占满了，没有空行可收；这里只验证同一行里往左靠拢（空行的收起在 runNewRow 里验证）
  check('切回整齐排列后组件靠左对齐', flowed.y <= clockLayout.y && flowed.x < clockLayout.x, JSON.stringify(flowed))
  const switched = await screenMatchesData(page)
  check('切换布局方式后，屏幕上的位置和保存的数据一致', switched.same, switched.detail)
  await page.locator('.edit-hint button', { hasText: '完成' }).click()

  // --- 右键菜单：编辑与删除 ---
  await tile(page, 'C').locator('.tile').click({ button: 'right' })
  await page.locator('.context-item', { hasText: '编辑…' }).click()
  check('右键「编辑…」打开链接编辑对话框', (await page.locator('.modal').count()) > 0)
  await page.keyboard.press('Escape')
  await tile(page, 'C').locator('.tile').click({ button: 'right' })
  await page.locator('.context-item', { hasText: /^\s*删除$/ }).click()
  widgets = await storedWidgets(page)
  check('右键「删除」后链接被移除', !widgets.some((w) => w.id === 'c'))
  check('删除直接执行并给出撤销提示', (await page.locator('.toast', { hasText: '已删除「C」' }).locator('.toast-action').count()) === 1)
  await page.keyboard.press('Control+Z')
  widgets = await storedWidgets(page)
  check('按 Ctrl+Z 可以撤销删除', widgets.some((w) => w.id === 'c'))
  check('撤销后给出反馈', (await page.locator('.toast', { hasText: '已撤销：删除「C」' }).count()) === 1)

  // --- 页面标签右键 ---
  await page.locator('.page-tab', { hasText: '首页' }).click({ button: 'right' })
  labels = await menuLabels(page)
  check('页面标签右键菜单', labels.some((l) => l.includes('重命名')) && labels.some((l) => l.includes('删除此页面')), labels.join(' | '))
  await page.locator('.context-item', { hasText: '重命名' }).click()
  check('重命名对话框打开', (await page.locator('.modal').count()) > 0)
  await page.keyboard.press('Escape')

  // --- 右键菜单贴边不溢出窗口 ---
  await page.mouse.click(1430, 880, { button: 'right' })
  const menuBox = (await page.locator('.context-menu').boundingBox())!
  check('右键菜单不会超出窗口', menuBox.x + menuBox.width <= 1440 && menuBox.y + menuBox.height <= 900, JSON.stringify(menuBox))
  await page.keyboard.press('Escape')

  // --- 对话框里按下鼠标不会拖动后面的组件 ---
  await page.evaluate((data) => chrome.storage.local.set({ appData: data }), seed())
  await page.reload()
  await page.waitForSelector('.grid-stack-item')
  const layoutBefore = JSON.stringify(widgetById(await storedWidgets(page), 'a').layout)
  await tile(page, 'A').locator('.tile').click({ button: 'right' })
  await page.locator('.context-item', { hasText: '编辑…' }).click()
  const modalTitle = page.locator('.modal-header h2')
  const mt = await center(modalTitle)
  await dragTo(page, mt, { x: mt.x - 200, y: mt.y + 300 })
  await page.keyboard.press('Escape')
  check('在对话框里拖动鼠标不会带动后面的组件', JSON.stringify(widgetById(await storedWidgets(page), 'a').layout) === layoutBefore)

  // --- 拖到屏幕边缘时页面自动滚动，可以把组件放到屏幕外的位置 ---
  const tall = seed()
  tall.settings.layoutMode = 'free' // 整齐排列会把远处的组件顶上来，看板就不够高了
  tall.pages[0]!.widgets.push({
    id: 'far',
    type: 'link',
    layout: { x: 8, y: 14, w: 1, h: 1 },
    updatedAt: Date.now(),
    props: { title: 'Far', url: 'https://far.example.com/' },
  } as Widget)
  await page.evaluate((data) => chrome.storage.local.set({ appData: data }), tall)
  await page.reload()
  await page.waitForSelector('.grid-stack-item')
  const from = await center(tile(page, 'A'))
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + 12, from.y + 8, { steps: 3 })
  await page.mouse.move(from.x + 40, 878, { steps: 15 })
  await page.waitForTimeout(1400) // 停在下边缘，等页面滚动
  const scrolled = await page.evaluate(() => window.scrollY)
  await page.mouse.move(from.x + 40, 600, { steps: 10 })
  await page.mouse.up()
  const movedA = widgetById(await storedWidgets(page), 'a').layout
  check('拖到下边缘时页面自动滚动', scrolled > 200, `scrollY=${scrolled}`)
  check('自动滚动后组件跟着落到了屏幕外的位置', movedA.y >= 7, JSON.stringify(movedA))
  await page.evaluate(() => window.scrollTo(0, 0))

  // 普通点击（没有拖动）仍然正常跳转
  await page.waitForTimeout(400)
  const navigated = page.waitForRequest((req) => req.url().startsWith('https://a.example.com'), { timeout: 5000 }).then(() => true, () => false)
  await tile(page, 'A').locator('.tile').click()
  check('不拖动的单击会正常打开链接', await navigated)

  check('页面没有未捕获的异常', errors.length === 0, errors.join('; '))
  check('删除、移除链接这些操作不再弹原生确认框', dialogs.length === 0, dialogs.join('; '))
  await page.screenshot({ path: join(SHOTS_DIR, '6-final.png') })
}

/**
 * 加入链接组、移出为单链接、选中栏的批量操作，以及它们的撤销（提示里的按钮和 Ctrl+Z）。
 */
async function runGroupJoinUndo(context: BrowserContext): Promise<void> {
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'))
  const extensionId = new URL(worker.url()).host
  const url = `chrome-extension://${extensionId}/newtab.html`
  const now = Date.now()
  const link = (id: string, title: string, x: number, y: number): Widget =>
    ({ id, type: 'link', layout: { x, y, w: 1, h: 1 }, updatedAt: now, props: { title, url: `https://${title.toLowerCase()}.example.com/` } }) as Widget
  const group = (id: string, title: string, titles: string[], x: number, y: number): Widget =>
    ({
      id,
      type: 'linkGroup',
      layout: { x, y, w: 3, h: 3 },
      updatedAt: now,
      props: {
        title,
        items: titles.map((t, i) => ({ type: 'link' as const, id: `${id}${i}`, title: t, url: `https://${t.toLowerCase()}.example.com/` })),
      },
    }) as Widget
  const data: AppData = {
    schemaVersion: SCHEMA_VERSION,
    deviceId: 'e2e',
    updatedAt: now,
    settings: { theme: 'light', background: { kind: 'gradient', value: 'linear-gradient(135deg,#e0e7ff,#f1f5f9)' }, searchEngine: 'google', layoutMode: 'flow' },
    pages: [
      {
        id: 'page1',
        title: '首页',
        updatedAt: now,
        widgets: [link('a', 'A', 0, 0), link('b', 'B', 1, 0), link('c', 'C', 2, 0), group('g', '开发', ['One', 'Two'], 0, 1), group('h', '文档', ['Doc'], 3, 1)],
      },
      { id: 'page2', title: '工作', updatedAt: now, widgets: [] },
    ],
  } as AppData

  const page = await context.newPage()
  await page.setViewportSize({ width: 1440, height: 900 })
  const errors: string[] = []
  const dialogs: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('dialog', (d) => {
    dialogs.push(d.message())
    void d.dismiss()
  })
  await page.goto(url)
  await page.evaluate((d) => chrome.storage.local.set({ appData: d }), data)
  await page.reload()
  await page.waitForSelector('.grid-stack-item')
  await page.waitForTimeout(300)

  const groupLinks = (title: string) => page.locator('.grid-stack-item', { has: page.locator('.group-title', { hasText: title }) }).locator('.group-link')
  const tileCount = (title: string) => tile(page, title).count()
  const undoToast = (text: string) => page.locator('.toast', { hasText: text }).locator('.toast-action', { hasText: '撤销' })
  const storedPages = async () => {
    await page.waitForTimeout(700) // 等防抖保存
    return (await page.evaluate(async () => (await chrome.storage.local.get('appData')).appData as AppData)).pages
  }
  const press = async (key: string) => {
    await page.keyboard.press(key)
    await page.waitForTimeout(300)
  }

  // --- 右键单链接 → 加入链接组 ---
  await tile(page, 'A').locator('.tile').click({ button: 'right' })
  let labels = await menuLabels(page)
  check('单链接右键菜单列出页面上的链接组', labels.includes('加入链接组') && labels.includes('开发') && labels.includes('文档'), labels.join(' | '))
  await page.locator('.context-item', { hasText: /^\s*开发$/ }).click()
  await page.waitForTimeout(300)
  check('加入后链接组多一行、页面上的磁贴消失', (await groupLinks('开发').count()) === 3 && (await tileCount('A')) === 0)
  check('加入后给出撤销提示', (await undoToast('已把「A」加入「开发」').count()) === 1)
  await page.locator('.toast-action', { hasText: '撤销' }).click()
  await page.waitForTimeout(300)
  check('点「撤销」后链接回到页面上，链接组恢复原样', (await groupLinks('开发').count()) === 2 && (await tileCount('A')) === 1)

  // --- 链接组里的链接 → 移出为单链接 ---
  await page.locator('.group-link', { hasText: 'One' }).click({ button: 'right' })
  await page.locator('.context-item', { hasText: '移出为单链接' }).click()
  await page.waitForTimeout(300)
  check('移出为单链接：组里少一行，页面上多一个磁贴', (await groupLinks('开发').count()) === 1 && (await tileCount('One')) === 1)
  await press('Control+Z')
  check('Ctrl+Z 撤销移出', (await groupLinks('开发').count()) === 2 && (await tileCount('One')) === 0)

  // --- 编辑模式：选中单链接 → 底部操作栏 ---
  await page.mouse.click(40, 700, { button: 'right' })
  await page.locator('.context-item', { hasText: '调整布局' }).click()
  await tile(page, 'B').locator('.tile').click()
  check('只选中 1 个单链接也会出现操作栏（此时没有合并用的名称输入框）', (await page.locator('.select-bar').count()) === 1 && (await page.locator('.select-bar .field').count()) === 0)
  await tile(page, 'C').locator('.tile').click()
  const barText = await page.locator('.select-bar').innerText()
  check(
    '选中 2 个后出现名称输入框和全部批量按钮',
    ['已选 2', '合并为新链接组', '加入已有链接组', '移到页面', '删除', '取消选择'].every((k) => barText.includes(k)) && (await page.locator('.select-bar .field').count()) === 1,
    barText.replace(/\n/g, ' | '),
  )
  const bar = (await page.locator('.select-bar').boundingBox())!
  check('操作栏水平居中，没有超出窗口', Math.abs(bar.x + bar.width / 2 - 720) < 4 && bar.x >= 0 && bar.x + bar.width <= 1440, JSON.stringify(bar))
  await page.screenshot({ path: join(SHOTS_DIR, '12-select-bar.png') })

  // 操作栏显示时，提示叠在它的上面，不互相遮挡
  await tile(page, 'B').locator('.tile').click({ button: 'right' })
  await page.locator('.context-item', { hasText: '复制链接' }).click()
  await page.waitForSelector('.toaster .toast')
  const toastBox = (await page.locator('.toaster .toast').first().boundingBox())!
  check('操作栏显示时，轻提示不会盖住它', toastBox.y + toastBox.height <= bar.y + 1, `toast=${JSON.stringify(toastBox)} bar=${JSON.stringify(bar)}`)

  // 选中 B、C → 加入已有链接组
  await page.locator('.select-bar button', { hasText: '加入已有链接组' }).click()
  const joinMenu = (await page.locator('.context-menu').boundingBox())!
  check('操作栏弹出的菜单向上展开，不盖住操作栏', joinMenu.y + joinMenu.height <= bar.y, `menu=${JSON.stringify(joinMenu)} bar=${JSON.stringify(bar)}`)
  labels = await menuLabels(page)
  check('菜单列出页面上的链接组', labels.includes('开发') && labels.includes('文档'), labels.join(' | '))
  await page.locator('.context-item', { hasText: /^\s*文档$/ }).click()
  await page.waitForTimeout(300)
  check('选中的 2 个链接都并入了「文档」，选中栏收起', (await groupLinks('文档').count()) === 3 && (await tileCount('B')) === 0 && (await tileCount('C')) === 0 && (await page.locator('.select-bar').count()) === 0)
  check('批量加入后给出撤销提示', (await undoToast('把 2 个链接加入「文档」').count()) === 1)
  await press('Control+Z')
  check('Ctrl+Z 撤销批量加入', (await groupLinks('文档').count()) === 1 && (await tileCount('B')) === 1 && (await tileCount('C')) === 1)

  // 选中 A → 批量删除 → 撤销
  await tile(page, 'A').locator('.tile').click()
  await page.locator('.select-bar button', { hasText: /^删除$/ }).click()
  await page.waitForTimeout(300)
  check('选中栏删除：磁贴消失，提示可撤销', (await tileCount('A')) === 0 && (await undoToast('已删除「A」').count()) === 1)
  await page.locator('.toast-action', { hasText: '撤销' }).click()
  await page.waitForTimeout(300)
  check('撤销后磁贴回来', (await tileCount('A')) === 1)

  // 选中 B、C → 移到页面「工作」 → 撤销
  await tile(page, 'B').locator('.tile').click()
  await tile(page, 'C').locator('.tile').click()
  await page.locator('.select-bar button', { hasText: '移到页面' }).click()
  labels = await menuLabels(page)
  check('「移到页面」菜单只列出其他页面', labels.includes('工作') && !labels.includes('首页'), labels.join(' | '))
  await page.locator('.context-item', { hasText: /^\s*工作$/ }).click()
  await page.waitForTimeout(300)
  let pages = await storedPages()
  const work = pages.find((p) => p.id === 'page2')!.widgets.filter((w) => !w.deleted)
  check('批量移到「工作」：当前页面没有 B、C，「工作」里有 2 个不重叠的链接', (await tileCount('B')) === 0 && (await tileCount('C')) === 0 && work.length === 2 && !overlapping(work), JSON.stringify(work.map((w) => w.layout)))
  await press('Control+Z')
  pages = await storedPages()
  check('Ctrl+Z 撤销批量移动：两个链接回到首页，「工作」又是空的', (await tileCount('B')) === 1 && (await tileCount('C')) === 1 && pages.find((p) => p.id === 'page2')!.widgets.filter((w) => !w.deleted).length === 0)

  // 选中 B、C → 合并为新链接组 → 撤销
  await tile(page, 'B').locator('.tile').click()
  await tile(page, 'C').locator('.tile').click()
  await page.locator('.select-bar input').fill('常用')
  await page.locator('.select-bar button', { hasText: '合并为新链接组' }).click()
  await page.waitForTimeout(300)
  check('合并为新链接组：出现「常用」，B、C 磁贴消失', (await groupLinks('常用').count()) === 2 && (await tileCount('B')) === 0)
  await press('Control+Z')
  check('Ctrl+Z 撤销合并', (await groupLinks('常用').count()) === 0 && (await tileCount('B')) === 1 && (await tileCount('C')) === 1)

  // 前面每一步都已撤销过，撤销栈是空的
  await press('Control+Z')
  check('没有可撤销的操作时给出提示', (await page.locator('.toast', { hasText: '没有可撤销的操作' }).count()) >= 1)

  check('加入链接组 / 批量操作流程没有未捕获的异常', errors.length === 0, errors.join('; '))
  check('这些操作都不弹原生确认框', dialogs.length === 0, dialogs.join('; '))
  await page.close()
}

function overlapping(widgets: Widget[]): boolean {
  return widgets.some((p, i) =>
    widgets.slice(i + 1).some((q) => p.layout.x < q.layout.x + q.layout.w && q.layout.x < p.layout.x + p.layout.w && p.layout.y < q.layout.y + q.layout.h && q.layout.y < p.layout.y + p.layout.h),
  )
}

/**
 * RSS、天气、移动到页面。
 * 不依赖网络：订阅内容和天气都预先写进本机缓存（缓存未过期时组件直接显示缓存），
 * 天气用手动指定的城市，避开定位。
 */
async function runRssWeatherMove(context: BrowserContext): Promise<void> {
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'))
  const extensionId = new URL(worker.url()).host
  const url = `chrome-extension://${extensionId}/newtab.html`
  const now = Date.now()
  const SH = { name: '上海', latitude: 31.23, longitude: 121.47 }
  const wx = (id: string, x: number, y: number, w: number, h: number): Widget =>
    ({ id, type: 'weather', layout: { x, y, w, h }, updatedAt: now, props: { location: SH } }) as Widget
  const rss = (id: string, title: string, feedUrl: string, x: number, y: number, w: number, h: number): Widget =>
    ({ id, type: 'rss', layout: { x, y, w, h }, updatedAt: now, props: { title, feedUrl } }) as Widget

  const data: AppData = {
    schemaVersion: SCHEMA_VERSION,
    deviceId: 'e2e',
    updatedAt: now,
    settings: { theme: 'light', background: { kind: 'gradient', value: 'linear-gradient(135deg,#e0e7ff,#f1f5f9)' }, searchEngine: 'google', layoutMode: 'flow' },
    pages: [
      {
        id: 'page1',
        title: '首页',
        updatedAt: now,
        widgets: [
          rss('rss1', '示例订阅', 'https://example.com/feed.xml', 0, 0, 3, 4),
          rss('rss2', '需要授权', 'https://stale.example.org/feed.xml', 3, 0, 3, 3),
          wx('wx', 6, 0, 3, 2),
          wx('wx2', 9, 0, 2, 1),
          wx('wx3', 9, 1, 2, 2),
        ],
      },
      { id: 'page2', title: '工作', updatedAt: now, widgets: [] },
    ],
  } as AppData

  const articles = Array.from({ length: 6 }, (_, i) => ({
    title: `第 ${i + 1} 篇文章标题，稍微长一点用来看看两行截断的效果是不是正常`,
    link: `https://example.com/posts/${i + 1}`,
    publishedAt: now - (i + 1) * 3_600_000,
    // 知乎热榜、B 站这类接口的条目带「热度 / 播放量」补充说明
    ...(i === 0 ? { note: '徐大虾咯 · 34.5 万播放' } : {}),
  }))
  const weather = {
    fetchedAt: now,
    now: { temperature: 13.9, feelsLike: 12, humidity: 70, windSpeed: 2.86, code: 2, isDay: true },
    days: [
      { date: '2026-11-27', code: 2, max: 19.2, min: 8.2, rainChance: 10 },
      { date: '2026-11-28', code: 0, max: 15.3, min: 6.6, rainChance: 0 },
      { date: '2026-11-29', code: 61, max: 14.3, min: 3.1, rainChance: 80 },
      { date: '2026-11-30', code: 3, max: 20.4, min: 8.2, rainChance: null },
    ],
  }

  const page = await context.newPage()
  await page.setViewportSize({ width: 1440, height: 900 })
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(url)
  await page.evaluate(
    async ({ data, articles, weather, now }) => {
      await chrome.storage.local.set({
        appData: data,
        'local:feed:https://example.com/feed.xml': { fetchedAt: now, title: '示例站点', items: articles },
        // 缓存已过期、又没有授权：只能显示缓存，并提示授权
        'local:feed:https://stale.example.org/feed.xml': { fetchedAt: now - 5 * 3_600_000, title: '过期', items: articles.slice(0, 3) },
        'local:weather:data:31.23,121.47': weather,
        // 上次自动定位的结果：设备定位失败、改用 IP 定位（设置对话框里要展示原因）
        'local:weather:place:v2': {
          place: { name: '上海', latitude: 31.23, longitude: 121.47, source: 'ip', countryCode: 'CN' },
          notice: '没有定位权限（请在浏览器的网站设置和系统的位置权限里允许），已按网络 IP 大致定位',
          savedAt: now,
        },
      })
    },
    { data, articles, weather, now },
  )
  await page.reload()
  await page.waitForSelector('.widget-rss .rss-item')
  await page.waitForSelector('.widget-weather .weather-temp')
  await page.waitForTimeout(300)

  // --- RSS ---
  const rssWidget = page.locator('.widget-rss', { hasText: '示例订阅' })
  check('RSS 组件显示缓存的文章', (await rssWidget.locator('.rss-item').count()) === 6)
  check('文章在新标签页打开且带 noopener', (await rssWidget.locator('.rss-item').first().getAttribute('target')) === '_blank' && ((await rssWidget.locator('.rss-item').first().getAttribute('rel')) ?? '').includes('noopener'))
  const firstMeta = await rssWidget.locator('.rss-item-time').first().innerText()
  check('文章显示相对时间和补充说明（热度 / 播放量）', firstMeta.includes('小时前') && firstMeta.includes('34.5 万播放'), firstMeta)
  check('没有补充说明的文章只显示相对时间', (await rssWidget.locator('.rss-item-time').nth(1).innerText()) === '2 小时前')
  check('缓存过期且没有授权时提示授权，但仍显示缓存', (await page.locator('.widget-rss', { hasText: '需要授权' }).locator('.rss-banner').innerText()).includes('授权') && (await page.locator('.widget-rss', { hasText: '需要授权' }).locator('.rss-item').count()) === 3)

  // --- 天气 ---
  const weatherText = await page.locator('.widget-weather').first().innerText()
  check('天气显示城市、温度、体感和风力', weatherText.includes('上海') && weatherText.includes('14°') && weatherText.includes('体感 12°') && weatherText.includes('2 级风'), weatherText.replace(/\n/g, ' | '))
  check('宽尺寸天气显示未来三天预报', (await page.locator('.widget-weather .weather-day').count()) >= 3, String(await page.locator('.widget-weather .weather-day').count()))
  check('一行高的天气用紧凑样式', (await page.locator('.weather-compact').count()) === 1)
  await page.screenshot({ path: join(SHOTS_DIR, '7-rss-weather.png') })

  // --- 右键菜单：RSS ---
  await rssWidget.locator('.group-title').click({ button: 'right' })
  let labels = await menuLabels(page)
  check('RSS 右键菜单含 设置/立即刷新/大小/移动到页面/删除', ['设置', '立即刷新', '3×4', '移动到页面', '工作', '删除'].every((k) => labels.some((l) => l.includes(k))), labels.join(' | '))
  await page.screenshot({ path: join(SHOTS_DIR, '8-rss-menu.png') })
  await page.keyboard.press('Escape')

  // --- 右键菜单：天气 ---
  await page.locator('.widget-weather').first().click({ button: 'right', position: { x: 20, y: 20 } })
  labels = await menuLabels(page)
  check('天气（手动城市）右键菜单含 设置/立即刷新', labels.some((l) => l.includes('设置')) && labels.some((l) => l.includes('立即刷新')), labels.join(' | '))
  await page.keyboard.press('Escape')

  // --- 移动到页面 ---
  await rssWidget.locator('.group-title').click({ button: 'right' })
  await page.locator('.context-item', { hasText: /^\s*工作$/ }).click()
  await page.waitForTimeout(800)
  let stored = await page.evaluate(async () => (await chrome.storage.local.get('appData')).appData as AppData)
  const home = stored.pages.find((p) => p.id === 'page1')!
  const work = stored.pages.find((p) => p.id === 'page2')!
  check('移动后原页面里的组件被标记删除', home.widgets.find((w) => w.id === 'rss1')?.deleted === true)
  check('移动后目标页面出现同样内容、同样大小的组件', work.widgets.length === 1 && work.widgets[0]!.type === 'rss' && work.widgets[0]!.layout.w === 3 && work.widgets[0]!.layout.h === 4 && work.widgets[0]!.props.title === '示例订阅', JSON.stringify(work.widgets.map((w) => w.layout)))
  check('移动后弹出带「撤销」的提示', (await page.locator('.toast', { hasText: '已把「示例订阅」移到「工作」' }).locator('.toast-action').count()) === 1)
  check('移动后当前页面不再显示它', (await page.locator('.widget-rss', { hasText: '示例订阅' }).count()) === 0)
  await page.locator('.page-tab', { hasText: '工作' }).click()
  await page.waitForSelector('.widget-rss .rss-item')
  check('切到目标页面能看到它，缓存的文章也在', (await page.locator('.widget-rss .rss-item').count()) === 6)
  await page.screenshot({ path: join(SHOTS_DIR, '9-moved-page.png') })

  // 只有一个页面可去时，目标页面的菜单里能移回来
  await page.locator('.widget-rss .group-title').click({ button: 'right' })
  labels = await menuLabels(page)
  check('在目标页面里菜单列出其他页面（不含当前页面）', labels.includes('首页') && !labels.includes('工作'), labels.join(' | '))
  await page.keyboard.press('Escape')

  // --- 添加面板：RSS 订阅 ---
  await page.mouse.click(40, 800, { button: 'right' })
  await page.locator('.context-item', { hasText: '添加组件' }).click()
  await page.locator('.tab', { hasText: 'RSS 订阅' }).click()
  const presetCount = await page.locator('.feed-preset').count()
  check('RSS 订阅页列出常用订阅', presetCount >= 30, String(presetCount))
  await page.locator('.modal input').first().fill('少数派')
  check('搜索订阅', (await page.locator('.feed-preset').count()) === 1)
  await page.locator('.modal input').first().fill('知乎')
  check('搜索「知乎」有热榜和日报', (await page.locator('.feed-preset').count()) === 2)
  await page.locator('.modal input').first().fill('b站')
  check('搜索「b站」有热门和热搜', (await page.locator('.feed-preset').count()) === 2)
  await page.locator('.modal input').first().fill('')
  await page.locator('.chip', { hasText: '社区与视频' }).click()
  check('「社区与视频」分类下有知乎和哔哩哔哩的 4 个订阅', (await page.locator('.feed-preset').count()) === 4)
  await page.locator('.chip', { hasText: '开发者' }).click()
  const devCount = await page.locator('.feed-preset').count()
  check('按分类筛选订阅', devCount > 0 && devCount < presetCount, `${devCount}/${presetCount}`)
  await page.screenshot({ path: join(SHOTS_DIR, '10-add-rss.png') })
  await page.locator('.feed-custom input').first().fill('not a url')
  await page.locator('.feed-custom button[type=submit]').click()
  check('自定义订阅地址不合法时给出提示', (await page.locator('.feed-custom .text-error').innerText()).includes('合法网址'))
  await page.locator('.tab', { hasText: /^组件$/ }).click()
  check('组件页里有天气', (await page.locator('.widget-card', { hasText: '天气' }).count()) === 1)
  await page.keyboard.press('Escape')

  // --- 设置对话框 ---
  await page.locator('.widget-rss .group-title').click({ button: 'right' })
  await page.locator('.context-item', { hasText: '设置…' }).click()
  check('RSS 设置对话框含订阅地址、条数、刷新间隔', (await page.locator('.modal input').nth(1).inputValue()) === 'https://example.com/feed.xml' && (await page.locator('.modal select').count()) === 2)
  await page.keyboard.press('Escape')
  await page.locator('.page-tab', { hasText: '首页' }).click()
  await page.locator('.widget-weather').first().click({ button: 'right', position: { x: 20, y: 20 } })
  await page.locator('.context-item', { hasText: '设置…' }).click()
  check('天气设置对话框显示当前为指定城市', await page.locator('.modal input[type=radio]').nth(1).isChecked())
  await page.locator('.modal input[type=radio]').nth(0).check()
  const lastLocation = await page.locator('.modal .city-current').innerText()
  check('自动定位下展示上次定位的结果和设备定位失败的原因', lastLocation.includes('上次定位：上海（IP 定位）') && lastLocation.includes('没有定位权限'), lastLocation.replace(/\n/g, ' | '))
  await page.screenshot({ path: join(SHOTS_DIR, '11-weather-settings.png') })
  await page.keyboard.press('Escape')

  check('RSS / 天气 / 移动流程没有未捕获的异常', errors.length === 0, errors.join('; '))
  await page.close()
}

/**
 * 整齐排列：行不需要排满，可以直接把组件拖到新的一行；上一行有空位也不会被下一行补上。
 */
async function runNewRow(context: BrowserContext): Promise<void> {
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'))
  const extensionId = new URL(worker.url()).host
  const url = `chrome-extension://${extensionId}/newtab.html`
  const now = Date.now()
  const link = (id: string, title: string, x: number, y: number): Widget =>
    ({ id, type: 'link', layout: { x, y, w: 1, h: 1 }, updatedAt: now, props: { title, url: `https://${title.toLowerCase()}.example.com/` } }) as Widget
  const data: AppData = {
    schemaVersion: SCHEMA_VERSION,
    deviceId: 'e2e',
    updatedAt: now,
    settings: { theme: 'light', background: { kind: 'gradient', value: 'linear-gradient(135deg,#e0e7ff,#f1f5f9)' }, searchEngine: 'google', layoutMode: 'flow' },
    pages: [
      {
        id: 'page1',
        title: '首页',
        updatedAt: now,
        // 第 0 行 3 个、第 1 行 4 个，两行都没有排满 12 列
        widgets: [link('a', 'A', 0, 0), link('b', 'B', 1, 0), link('c', 'C', 2, 0), link('d', 'D', 0, 1), link('e', 'E', 1, 1), link('f', 'F', 2, 1), link('g', 'G', 3, 1)],
      },
    ],
  } as AppData

  const page = await context.newPage()
  await page.setViewportSize({ width: 1440, height: 900 })
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(url)
  await page.waitForTimeout(800) // 等首次加载的默认数据落盘，不然会盖掉下面写入的数据
  await page.evaluate((d) => chrome.storage.local.set({ appData: d }), data)
  await page.reload()
  await page.waitForSelector('.grid-stack-item')
  await page.waitForTimeout(300)

  const board = (await page.locator('.board').boundingBox())!
  const colStep = board.width / 12
  const colCenter = (col: number) => board.x + col * colStep + colStep / 2
  const rowCenter = (row: number) => board.y + row * 96 + 48
  const at = (list: Widget[], id: string) => widgetById(list, id).layout
  const pos = (list: Widget[], id: string) => `${at(list, id).x},${at(list, id).y}`

  let widgets = await storedWidgets(page)
  check(
    '加载后保持原来的行：上一行没排满，下一行的组件不会补上去',
    ['d', 'e', 'f', 'g'].every((id) => at(widgets, id).y === 1) && ['a', 'b', 'c'].every((id) => at(widgets, id).y === 0),
    widgets.map((w) => `${w.id}:${pos(widgets, w.id)}`).join(' '),
  )

  // 拖到下面的空白处（整个看板的下方）：另起新的一行，靠左对齐
  await dragTo(page, await center(tile(page, 'C')), { x: colCenter(8), y: rowCenter(3) })
  widgets = await storedWidgets(page)
  check('把组件拖到下面的空白处，直接成为新的一行', pos(widgets, 'c') === '0,2', pos(widgets, 'c'))
  check(
    '原来两行不受影响，没有被新的一行补上',
    pos(widgets, 'a') === '0,0' && pos(widgets, 'b') === '1,0' && ['d', 'e', 'f', 'g'].every((id) => at(widgets, id).y === 1),
    widgets.map((w) => `${w.id}:${pos(widgets, w.id)}`).join(' '),
  )
  await page.screenshot({ path: join(SHOTS_DIR, '13-new-row.png') })

  // 拖到上一行的空位上：接在这一行的最后一个组件后面
  await dragTo(page, await center(tile(page, 'G')), { x: colCenter(9), y: rowCenter(0) })
  widgets = await storedWidgets(page)
  check('拖到上一行的空位，接在这一行最后一个组件后面', pos(widgets, 'g') === '2,0', pos(widgets, 'g'))
  check('下一行剩下的组件仍在原来的行', ['d', 'e', 'f'].every((id) => at(widgets, id).y === 1), widgets.map((w) => `${w.id}:${pos(widgets, w.id)}`).join(' '))
  const synced = await screenMatchesData(page)
  check('屏幕上的位置和保存的数据一致', synced.same, synced.detail)

  // 刷新后还是这个样子：行是从保存的位置推出来的，不能刷新一下就串行
  const before = JSON.stringify(widgets.map((w) => [w.id, w.layout]).sort())
  await page.reload()
  await page.waitForSelector('.grid-stack-item')
  widgets = await storedWidgets(page)
  check('刷新页面后布局不变', JSON.stringify(widgets.map((w) => [w.id, w.layout]).sort()) === before, widgets.map((w) => `${w.id}:${pos(widgets, w.id)}`).join(' '))

  // 删掉一行里的组件：同一行靠拢，其他行不动
  await tile(page, 'A').locator('.tile').click({ button: 'right' })
  await page.locator('.context-item', { hasText: /^\s*删除$/ }).click()
  widgets = await storedWidgets(page)
  check('删除一个组件：同一行的靠拢补位', pos(widgets, 'b') === '0,0' && pos(widgets, 'g') === '1,0', widgets.map((w) => `${w.id}:${pos(widgets, w.id)}`).join(' '))
  check('删除一个组件：下一行不会跟着上来', ['d', 'e', 'f'].every((id) => at(widgets, id).y === 1), widgets.map((w) => `${w.id}:${pos(widgets, w.id)}`).join(' '))

  // 从自由摆放切回整齐排列：保持各组件所在的行，行内靠左，整行空出来的位置收起
  const free = structuredClone(data)
  free.settings.layoutMode = 'free'
  free.pages[0]!.widgets = [link('a', 'A', 0, 0), link('b', 'B', 5, 0), link('c', 'C', 8, 4)]
  await page.evaluate((d) => chrome.storage.local.set({ appData: d }), free)
  await page.reload()
  await page.waitForSelector('.grid-stack-item')
  await page.waitForTimeout(300)
  await page.mouse.click(40, 700, { button: 'right' })
  await page.locator('.context-item', { hasText: '整齐排列' }).click()
  widgets = await storedWidgets(page)
  check(
    '自由摆放切回整齐排列：行内靠左，中间空出来的整行被收起',
    pos(widgets, 'a') === '0,0' && pos(widgets, 'b') === '1,0' && pos(widgets, 'c') === '0,1',
    widgets.map((w) => `${w.id}:${pos(widgets, w.id)}`).join(' '),
  )
  const switched = await screenMatchesData(page)
  check('切换布局方式后，屏幕上的位置和保存的数据一致', switched.same, switched.detail)

  check('整齐排列的新行流程没有未捕获的异常', errors.length === 0, errors.join('; '))
  await page.close()
}

/**
 * 界面语言：英文界面没有残留中文；设置里切换语言立即生效并保存；其他已打开的新标签页同步切换；
 * “跟随浏览器”按浏览器语言（这里启动参数是 --lang=zh-CN，所以应该是中文）。
 */
async function runLanguage(context: BrowserContext): Promise<void> {
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'))
  const extensionId = new URL(worker.url()).host
  const url = `chrome-extension://${extensionId}/newtab.html`
  const hasCjk = (text: string) => /[\u4e00-\u9fff]/.test(text)
  const errors: string[] = []

  const open = async (): Promise<Page> => {
    const page = await context.newPage()
    await page.setViewportSize({ width: 1440, height: 900 })
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(url)
    await page.waitForSelector('.grid-stack-item')
    await page.waitForTimeout(300)
    return page
  }
  const lang = (page: Page) => page.evaluate(() => document.documentElement.lang)
  const actions = (page: Page) => page.locator('.topbar-actions').innerText()
  const storedLanguage = (page: Page) => page.evaluate(async () => (await chrome.storage.local.get('local:language'))['local:language'] as string | undefined)

  // 先写入数据和英文偏好，再打开页面
  const seedPage = await context.newPage()
  await seedPage.goto(url)
  await seedPage.waitForTimeout(800)
  await seedPage.evaluate((data) => chrome.storage.local.set({ appData: data, 'local:language': 'en' }), seed())
  await seedPage.close()

  const page = await open()
  check('英文界面：html lang 是 en，标签页标题是英文', (await lang(page)) === 'en' && (await page.title()) === 'New Tab', `${await lang(page)} / ${await page.title()}`)
  const topbar = await actions(page)
  check('英文界面：顶栏按钮是英文且没有中文', /Add/.test(topbar) && /Edit/.test(topbar) && /More/.test(topbar) && !hasCjk(topbar), topbar.replace(/\s+/g, ' '))
  await page.screenshot({ path: join(SHOTS_DIR, '14-language-en.png') })

  // 再开一个新标签页，用来验证语言切换会同步到其他已打开的页面
  const other = await open()
  check('另一个新标签页也是英文', /Add/.test(await actions(other)))

  // 设置 → 语言：切到中文
  await page.locator('.topbar-actions .dropdown > button').click()
  await page.locator('.dropdown-item', { hasText: /^\s*Settings\s*$/ }).click()
  await page.waitForSelector('.modal')
  const modalTitle = await page.locator('.modal-header').innerText()
  check('英文设置对话框标题是 Settings', /Settings/.test(modalTitle), modalTitle)
  const options = await page.locator('.modal select').first().locator('option').allInnerTexts()
  check('语言选项：跟随浏览器 / 简体中文 / English', options.join('|') === 'Follow browser|简体中文|English', options.join('|'))
  await page.screenshot({ path: join(SHOTS_DIR, '15-language-settings.png') })

  await page.locator('.modal select').first().selectOption('zh')
  await page.waitForTimeout(300)
  const zhTopbar = await actions(page)
  check('切到简体中文：当前页立即变成中文', /添加/.test(zhTopbar) && /编辑/.test(zhTopbar) && (await lang(page)) === 'zh-CN', `${zhTopbar.replace(/\s+/g, ' ')} / ${await lang(page)}`)
  check('切到简体中文：标签页标题和设置对话框也变成中文', (await page.title()) === '新标签页' && /设置/.test(await page.locator('.modal-header').innerText()), await page.title())
  check('语言偏好已保存', (await storedLanguage(page)) === 'zh', String(await storedLanguage(page)))
  check('其他已打开的新标签页同步切换成中文', /添加/.test(await actions(other)) && (await lang(other)) === 'zh-CN', (await actions(other)).replace(/\s+/g, ' '))
  await page.screenshot({ path: join(SHOTS_DIR, '16-language-zh.png') })

  // 切回英文，再选“跟随浏览器”（浏览器语言是中文 → 中文）
  await page.locator('.modal select').first().selectOption('en')
  await page.waitForTimeout(300)
  check('切回 English 立即生效', /Add/.test(await actions(page)) && (await lang(page)) === 'en')
  await page.locator('.modal select').first().selectOption('auto')
  await page.waitForTimeout(300)
  check('跟随浏览器：浏览器是中文时界面为中文', /添加/.test(await actions(page)) && (await storedLanguage(page)) === 'auto', `${await storedLanguage(page)}`)

  // 刷新后保持
  await page.evaluate(() => chrome.storage.local.set({ 'local:language': 'en' }))
  await page.reload()
  await page.waitForSelector('.grid-stack-item')
  check('刷新后保持英文', /Add/.test(await actions(page)) && (await lang(page)) === 'en')

  check('语言切换流程没有未捕获的异常', errors.length === 0, errors.join('; '))
  await other.close()
  await page.close()
}

const userDataDir = mkdtempSync(join(tmpdir(), 'homepage-e2e-profile-'))
const context = await chromium.launchPersistentContext(userDataDir, {
  executablePath: findChromium(),
  headless: true,
  args: [`--disable-extensions-except=${EXTENSION_DIR}`, `--load-extension=${EXTENSION_DIR}`, '--lang=zh-CN'],
})
try {
  await run(context)
  await runGroupJoinUndo(context)
  await runRssWeatherMove(context)
  await runNewRow(context)
  await runLanguage(context)
} catch (error) {
  console.error('e2e 运行出错：', error)
  failures.push('运行出错')
} finally {
  await context.close()
}
console.log(`\n截图目录：${SHOTS_DIR}`)
if (failures.length) {
  console.error(`\n${failures.length} 项失败：${failures.join('、')}`)
  process.exit(1)
}
console.log('\n全部通过')
