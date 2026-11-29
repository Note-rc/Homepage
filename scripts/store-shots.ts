/**
 * 生成 Chrome Web Store 用截图（1280×800）。
 * 把构建好的扩展装进 Playwright Chromium，灌入演示数据后逐张截图。
 *
 * 运行：pnpm build && pnpm store:shots
 * 输出：docs/chrome-web-store/screenshots/
 */
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { chromium, type BrowserContext, type Page } from 'playwright-core'
import { DEFAULT_BACKGROUND } from '../src/lib/appData'
import { SCHEMA_VERSION, type AppData, type Widget } from '../src/types/data'

const EXTENSION_DIR = resolve(import.meta.dirname, '../.output/chrome-mv3')
const OUT_DIR = resolve(import.meta.dirname, '../docs/chrome-web-store/screenshots')
const VIEWPORT = { width: 1280, height: 800 }

function findChromium(): string {
  const cache = join(homedir(), 'Library/Caches/ms-playwright')
  const dir = existsSync(cache) ? readdirSync(cache).filter((d) => d.startsWith('chromium-')).sort().pop() : undefined
  const candidates = [
    ...(dir
      ? [
          join(cache, dir, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'),
          join(cache, dir, 'chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'),
          join(cache, dir, 'chrome-linux64/chrome'),
        ]
      : []),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ]
  const found = candidates.find(existsSync)
  if (!found) throw new Error('找不到 Chromium / Chrome，请先执行：pnpm exec playwright-core install chromium')
  return found
}

const SH = { name: '上海', latitude: 31.23, longitude: 121.47 }
const FEED_URL = 'https://sspai.com/feed'

function link(
  id: string,
  title: string,
  url: string,
  icon: string,
  x: number,
  y: number,
  w = 1,
  h = 1,
  now: number,
): Widget {
  return { id, type: 'link', layout: { x, y, w, h }, updatedAt: now, props: { title, url, icon } }
}

function demoData(lang: 'zh' | 'en', now: number): AppData {
  const home = lang === 'zh' ? '首页' : 'Home'
  const work = lang === 'zh' ? '工作' : 'Work'
  const groupTitle = lang === 'zh' ? '常用' : 'Favorites'
  const todoTitle = lang === 'zh' ? '待办' : 'Todos'
  const rssTitle = lang === 'zh' ? '少数派' : 'sspai'
  const todoItems =
    lang === 'zh'
      ? [
          { id: 't1', text: '整理本周链接', done: false },
          { id: 't2', text: '同步到 Gist', done: false },
          { id: 't3', text: '更新天气城市', done: true },
        ]
      : [
          { id: 't1', text: 'Tidy this week’s links', done: false },
          { id: 't2', text: 'Sync to Gist', done: false },
          { id: 't3', text: 'Set weather city', done: true },
        ]
  const groupItems =
    lang === 'zh'
      ? [
          { id: 'g1', type: 'link' as const, title: 'GitHub', url: 'https://github.com', icon: 'preset:github' },
          { id: 'g2', type: 'link' as const, title: 'ChatGPT', url: 'https://chatgpt.com', icon: 'preset:chatgpt' },
          { id: 'g3', type: 'link' as const, title: 'Notion', url: 'https://www.notion.so', icon: 'preset:notion' },
          { id: 'g4', type: 'link' as const, title: '飞书', url: 'https://www.feishu.cn', icon: 'preset:feishu' },
          { id: 'g5', type: 'link' as const, title: 'Figma', url: 'https://www.figma.com', icon: 'preset:figma' },
          { id: 'g6', type: 'link' as const, title: 'MDN', url: 'https://developer.mozilla.org', icon: 'preset:mdn' },
        ]
      : [
          { id: 'g1', type: 'link' as const, title: 'GitHub', url: 'https://github.com', icon: 'preset:github' },
          { id: 'g2', type: 'link' as const, title: 'ChatGPT', url: 'https://chatgpt.com', icon: 'preset:chatgpt' },
          { id: 'g3', type: 'link' as const, title: 'Notion', url: 'https://www.notion.so', icon: 'preset:notion' },
          { id: 'g4', type: 'link' as const, title: 'Slack', url: 'https://app.slack.com', icon: 'preset:slack' },
          { id: 'g5', type: 'link' as const, title: 'Figma', url: 'https://www.figma.com', icon: 'preset:figma' },
          { id: 'g6', type: 'link' as const, title: 'MDN', url: 'https://developer.mozilla.org', icon: 'preset:mdn' },
        ]

  return {
    schemaVersion: SCHEMA_VERSION,
    deviceId: 'store-shots',
    updatedAt: now,
    settings: {
      theme: 'dark',
      background: { kind: 'gradient', value: DEFAULT_BACKGROUND },
      searchEngine: 'google',
      layoutMode: 'flow',
    },
    pages: [
      {
        id: 'page1',
        title: home,
        updatedAt: now,
        widgets: [
          { id: 'search', type: 'search', layout: { x: 0, y: 0, w: 4, h: 1 }, updatedAt: now, props: { engine: 'google' } },
          { id: 'clock', type: 'clock', layout: { x: 4, y: 0, w: 3, h: 1 }, updatedAt: now, props: {} },
          {
            id: 'weather',
            type: 'weather',
            layout: { x: 7, y: 0, w: 5, h: 2 },
            updatedAt: now,
            props: { location: lang === 'zh' ? SH : { name: 'Shanghai', latitude: 31.23, longitude: 121.47 } },
          },
          link('gh', 'GitHub', 'https://github.com', 'preset:github', 0, 1, 1, 1, now),
          link('gpt', 'ChatGPT', 'https://chatgpt.com', 'preset:chatgpt', 1, 1, 1, 1, now),
          link('bili', lang === 'zh' ? '哔哩哔哩' : 'Bilibili', 'https://www.bilibili.com', 'preset:bilibili', 2, 1, 1, 1, now),
          link('zhihu', lang === 'zh' ? '知乎' : 'Zhihu', 'https://www.zhihu.com', 'preset:zhihu', 3, 1, 1, 1, now),
          link('yt', 'YouTube', 'https://www.youtube.com', 'preset:youtube', 4, 1, 1, 1, now),
          link('x', 'X', 'https://x.com', 'preset:x', 5, 1, 1, 1, now),
          {
            id: 'group',
            type: 'linkGroup',
            layout: { x: 0, y: 2, w: 4, h: 3 },
            updatedAt: now,
            props: { title: groupTitle, items: groupItems },
          },
          {
            id: 'todo',
            type: 'todo',
            layout: { x: 4, y: 2, w: 3, h: 3 },
            updatedAt: now,
            props: { title: todoTitle, items: todoItems },
          },
          {
            id: 'rss',
            type: 'rss',
            layout: { x: 7, y: 2, w: 5, h: 3 },
            updatedAt: now,
            props: { title: rssTitle, feedUrl: FEED_URL },
          },
        ],
      },
      { id: 'page2', title: work, updatedAt: now, widgets: [] },
    ],
  }
}

function feedArticles(lang: 'zh' | 'en', now: number) {
  const titles =
    lang === 'zh'
      ? ['用本地优先的思路重做新标签页', 'RSS 不必经过中转服务器', '端到端加密同步该怎么设计', '从 Homely 迁过来的一周', '格子布局比自由拖放更好用吗']
      : [
          'Rebuilding the new tab, local-first',
          'RSS without a proxy server',
          'Designing optional E2E sync',
          'A week migrating from Homely',
          'Grid packing vs free placement',
        ]
  return titles.map((title, i) => ({
    title,
    link: `https://sspai.com/post/${1000 + i}`,
    publishedAt: now - (i + 1) * 3_600_000,
  }))
}

const weatherCache = (now: number) => ({
  fetchedAt: now,
  now: { temperature: 18.4, feelsLike: 17, humidity: 62, windSpeed: 3.1, code: 2, isDay: true },
  days: [
    { date: '2026-11-29', code: 2, max: 20.1, min: 11.2, rainChance: 10 },
    { date: '2026-11-30', code: 0, max: 17.8, min: 9.4, rainChance: 0 },
    { date: '2026-12-01', code: 61, max: 15.2, min: 7.1, rainChance: 70 },
    { date: '2026-12-02', code: 3, max: 16.6, min: 8.8, rainChance: 20 },
  ],
})

async function seed(page: Page, lang: 'zh' | 'en', now: number): Promise<void> {
  const data = demoData(lang, now)
  const articles = feedArticles(lang, now)
  const weather = weatherCache(now)
  await page.evaluate(
    async ({ data, articles, weather, now, feedUrl, lang }) => {
      await chrome.storage.local.set({
        appData: data,
        'local:language': lang,
        [`local:feed:${feedUrl}`]: { fetchedAt: now, title: lang === 'zh' ? '少数派' : 'sspai', items: articles },
        'local:weather:data:31.23,121.47': weather,
      })
    },
    { data, articles, weather, now, feedUrl: FEED_URL, lang },
  )
  await page.reload()
  await page.waitForSelector('.grid-stack-item')
  await page.waitForSelector('.widget-rss .rss-item')
  await page.waitForSelector('.widget-weather .weather-temp')
  await page.waitForTimeout(400)
}

async function shot(page: Page, name: string): Promise<void> {
  const path = join(OUT_DIR, `${name}.png`)
  await page.screenshot({ path, type: 'png' })
  console.log(`✓ ${name}.png`)
}

async function openAdd(page: Page, lang: 'zh' | 'en'): Promise<void> {
  const label = lang === 'zh' ? /^\s*添加\s*$/ : /^\s*Add\s*$/
  await page.locator('.topbar-actions button', { hasText: label }).click()
  await page.waitForSelector('.modal')
  await page.waitForTimeout(250)
}

async function openSettings(page: Page, lang: 'zh' | 'en'): Promise<void> {
  const more = lang === 'zh' ? /^\s*更多\s*$/ : /^\s*More\s*$/
  const settings = lang === 'zh' ? /^\s*设置\s*$/ : /^\s*Settings\s*$/
  await page.locator('.topbar-actions .dropdown > button', { hasText: more }).click()
  await page.locator('.dropdown-item', { hasText: settings }).click()
  await page.waitForSelector('.modal')
  await page.waitForTimeout(250)
  // 滚到「数据同步」区块，商店图要能看到同步选项
  await page.locator('.settings h3').last().scrollIntoViewIfNeeded()
  await page.waitForTimeout(150)
}

async function run(context: BrowserContext): Promise<void> {
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'))
  const extensionId = new URL(worker.url()).host
  const url = `chrome-extension://${extensionId}/newtab.html`
  const now = Date.now()

  mkdirSync(OUT_DIR, { recursive: true })

  const page = await context.newPage()
  await page.setViewportSize(VIEWPORT)
  page.on('pageerror', (e) => console.warn('pageerror:', e.message))
  await page.goto(url)
  await page.waitForTimeout(600)

  // 1 中文主看板
  await seed(page, 'zh', now)
  await shot(page, '01-board-zh')

  // 2 添加面板
  await openAdd(page, 'zh')
  await shot(page, '02-add-sites-zh')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(200)

  // 3 添加 → RSS
  await openAdd(page, 'zh')
  await page.locator('.tabs button, .tab, [role="tab"]', { hasText: /RSS|订阅/ }).first().click()
  await page.waitForTimeout(300)
  await shot(page, '03-add-rss-zh')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(200)

  // 4 设置 / 同步
  await openSettings(page, 'zh')
  await shot(page, '04-settings-sync-zh')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(200)

  // 5 英文主看板
  await seed(page, 'en', now)
  await shot(page, '05-board-en')

  await page.close()
  console.log(`\n输出目录：${OUT_DIR}`)
}

if (!existsSync(EXTENSION_DIR)) {
  console.error('找不到构建结果，请先运行 pnpm build')
  process.exit(1)
}

const userDataDir = mkdtempSync(join(tmpdir(), 'homepage-store-shots-'))
const context = await chromium.launchPersistentContext(userDataDir, {
  executablePath: findChromium(),
  headless: true,
  deviceScaleFactor: 1,
  args: [`--disable-extensions-except=${EXTENSION_DIR}`, `--load-extension=${EXTENSION_DIR}`, '--lang=zh-CN'],
})

try {
  await run(context)
} finally {
  await context.close()
  rmSync(userDataDir, { recursive: true, force: true })
}
