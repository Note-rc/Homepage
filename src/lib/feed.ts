import { getLocale, intlLocale, t } from '@/i18n'

/**
 * RSS / Atom 订阅源的获取与解析。
 * 支持 RSS 2.0、Atom 1.0、RSS 1.0（RDF）；标题统一转成纯文本，链接只接受 http / https，
 * 所以展示时不需要也不应该使用 innerHTML。
 *
 * 知乎、哔哩哔哩没有官方 RSS，这里额外识别它们网页端使用的几个公开 JSON 接口
 * （知乎热榜 / 知乎日报 / B 站热门 / B 站热搜），转换成同样的文章列表。
 * 这些接口不是官方承诺稳定的，改版后需要更新下面的解析函数。
 */

/** 单个订阅源最多保留的文章数 */
export const MAX_FEED_ITEMS = 50
/** 请求超时（ms） */
const FETCH_TIMEOUT_MS = 15_000

export interface FeedItem {
  /**
   * title: 文章标题（纯文本）
   */
  title: string
  /**
   * link: 文章地址（http 或 https）
   */
  link: string
  /**
   * publishedAt: 发布时间戳(ms)，源里没有或无法解析时缺省
   */
  publishedAt?: number
  /**
   * note: 补充说明（热度、作者、播放量等），显示在标题下方；普通 RSS 没有
   */
  note?: string
}

export interface FeedData {
  /**
   * title: 订阅源标题，没有时为空串
   */
  title: string
  /**
   * items: 文章列表，保持订阅源里的顺序（热榜类订阅源的顺序就是排名）
   */
  items: FeedItem[]
}

export interface FetchFeedOptions {
  /**
   * signal: 用于取消请求
   */
  signal?: AbortSignal
  /**
   * discover: 返回的是网页而不是订阅源时，是否从网页里查找订阅地址再试一次（用户输入网站首页时使用）
   */
  discover?: boolean
}

export interface FetchFeedResult {
  /**
   * feedUrl: 实际读取到内容的订阅地址（自动发现时与传入的地址不同）
   */
  feedUrl: string
  /**
   * feed: 解析后的订阅内容
   */
  feed: FeedData
}

/**
 * 错误类型：network 网络失败或被浏览器拦截 | http 服务器返回错误状态 | not-feed 内容不是订阅源
 */
export type FeedErrorCode = 'network' | 'http' | 'not-feed'

export class FeedError extends Error {
  readonly code: FeedErrorCode

  constructor(code: FeedErrorCode, message: string) {
    super(message)
    this.name = 'FeedError'
    this.code = code
  }
}

// ---------------------------------------------------------------------------
// 解析
// ---------------------------------------------------------------------------

function childrenNamed(parent: Element, name: string): Element[] {
  return Array.from(parent.children).filter((el) => el.localName.toLowerCase() === name)
}

/** 取第一个匹配子元素的文本；names 按优先级排列 */
function childText(parent: Element, names: string[]): string {
  for (const name of names) {
    const el = childrenNamed(parent, name)[0]
    const value = el?.textContent?.trim()
    if (value) return value
  }
  return ''
}

/** 把可能带 HTML 标签或实体的文本转成纯文本（DOMParser 生成的文档不会执行脚本、不会加载资源） */
function plainText(value: string): string {
  let text = value
  if (/[<&]/.test(text)) {
    text = new DOMParser().parseFromString(text, 'text/html').body?.textContent ?? text
  }
  return text.replace(/\s+/g, ' ').trim()
}

/** 解析为绝对的 http(s) 地址，其他协议（javascript: 等）一律丢弃 */
function resolveHttpUrl(value: string, base: string): string {
  try {
    const url = new URL(value.trim(), base)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : ''
  } catch {
    return ''
  }
}

/** 文章或订阅源的链接：Atom 用 <link href>，RSS 用 <link>文本</link>，都没有时退回 http 形式的 guid */
function linkOf(el: Element): string {
  const links = childrenNamed(el, 'link')
  for (const link of links) {
    const href = link.getAttribute('href')
    const rel = link.getAttribute('rel')
    if (href && (!rel || rel === 'alternate')) return href
  }
  for (const link of links) {
    const value = link.textContent?.trim()
    if (value) return value
  }
  const guid = childText(el, ['guid', 'id'])
  return /^https?:\/\//i.test(guid) ? guid : ''
}

function timeOf(el: Element): number | undefined {
  const value = childText(el, ['pubdate', 'published', 'updated', 'date', 'created', 'modified'])
  if (!value) return undefined
  const time = Date.parse(value)
  return Number.isNaN(time) ? undefined : time
}

// ---------------------------------------------------------------------------
// JSON 接口（知乎、哔哩哔哩）。按返回的数据结构识别，而不是按网址，所以自定义填写这些接口地址也能用
// ---------------------------------------------------------------------------

type JsonObject = Record<string, unknown>

function isRecord(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** JSON 里的字符串字段：不是字符串时为空串，空白折叠（JSON 里的文本本来就是纯文本，不能再当 HTML 解析） */
function jsonText(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
}

/** 大数的简短写法：中文 9999 → 9999，12345 → 1.2 万，686 万，1.2 亿；英文 1234 → 1.2K，6.9M，1.2B */
export function formatCount(count: number): string {
  const short = (n: number) => (n >= 100 ? String(Math.round(n)) : n.toFixed(1).replace(/\.0$/, ''))
  if (getLocale() === 'en') {
    if (count >= 1e9) return `${short(count / 1e9)}B`
    if (count >= 1e6) return `${short(count / 1e6)}M`
    if (count >= 1e3) return `${short(count / 1e3)}K`
    return String(count)
  }
  if (count >= 1e8) return `${short(count / 1e8)} 亿`
  if (count >= 1e4) return `${short(count / 1e4)} 万`
  return String(count)
}

/** 知乎日报：{ stories: [{ title, url, hint }], top_stories: [...] }；今天的文章只有几条，再补上编辑精选（去重） */
function parseZhihuDaily(json: JsonObject): FeedData | null {
  if (!Array.isArray(json.stories)) return null
  const items: FeedItem[] = []
  const seen = new Set<string>()
  const top = Array.isArray(json.top_stories) ? (json.top_stories as unknown[]) : []
  for (const story of [...(json.stories as unknown[]), ...top]) {
    if (!isRecord(story)) continue
    const title = jsonText(story.title)
    const link = resolveHttpUrl(jsonText(story.url), 'https://daily.zhihu.com')
    if (!title || !link || seen.has(link)) continue
    seen.add(link)
    const note = jsonText(story.hint)
    items.push(note ? { title, link, note } : { title, link })
  }
  return { title: t('知乎日报'), items }
}

const ZHIHU_LINKS: Record<string, (id: string) => string> = {
  questions: (id) => `https://www.zhihu.com/question/${id}`,
  articles: (id) => `https://zhuanlan.zhihu.com/p/${id}`,
  zvideos: (id) => `https://www.zhihu.com/zvideo/${id}`,
}

/** 知乎热榜：{ data: [{ target: { title, url }, detail_text }] } */
function parseZhihuHot(json: JsonObject): FeedData | null {
  if (!Array.isArray(json.data) || !json.data.some((entry) => isRecord(entry) && isRecord(entry.target))) return null
  const items: FeedItem[] = []
  for (const entry of json.data as unknown[]) {
    if (!isRecord(entry) || !isRecord(entry.target)) continue
    const title = jsonText(entry.target.title)
    // 知乎的 id 有 19 位，超过 JS 能精确表示的整数范围（解析成数字后末几位会变），
    // 所以只能从字符串形式的 url 里取，不能用 target.id
    const matched = /\/(questions|articles|zvideos)\/(\d+)/.exec(jsonText(entry.target.url))
    const link = matched ? ZHIHU_LINKS[matched[1]!]?.(matched[2]!) : undefined
    if (!title || !link) continue
    const note = jsonText(entry.detail_text)
    items.push(note ? { title, link, note } : { title, link })
  }
  return { title: t('知乎热榜'), items }
}

/** B 站热门：{ data: { list: [{ bvid, title, pubdate, owner: { name }, stat: { view } }] } } */
function parseBilibiliPopular(json: JsonObject): FeedData | null {
  if (!isRecord(json.data) || !Array.isArray(json.data.list)) return null
  const items: FeedItem[] = []
  for (const video of json.data.list as unknown[]) {
    if (!isRecord(video)) continue
    const title = jsonText(video.title)
    const bvid = jsonText(video.bvid)
    if (!title || !/^BV[0-9A-Za-z]+$/.test(bvid)) continue
    const item: FeedItem = { title, link: `https://www.bilibili.com/video/${bvid}` }
    if (typeof video.pubdate === 'number' && video.pubdate > 0) item.publishedAt = video.pubdate * 1000
    const owner = isRecord(video.owner) ? jsonText(video.owner.name) : ''
    const view = isRecord(video.stat) && typeof video.stat.view === 'number' ? video.stat.view : undefined
    const note = [owner, view !== undefined ? t('{count}播放', { count: formatCount(view) }) : ''].filter(Boolean).join(' · ')
    if (note) item.note = note
    items.push(item)
  }
  return { title: t('bilibili 热门'), items }
}

/** B 站热搜：{ data: { trending: { title, list: [{ keyword, show_name, heat_score }] } } } */
function parseBilibiliHotSearch(json: JsonObject): FeedData | null {
  const trending = isRecord(json.data) && isRecord(json.data.trending) ? json.data.trending : undefined
  if (!trending || !Array.isArray(trending.list)) return null
  const items: FeedItem[] = []
  for (const word of trending.list as unknown[]) {
    if (!isRecord(word)) continue
    const keyword = jsonText(word.keyword)
    if (!keyword) continue
    const item: FeedItem = {
      title: jsonText(word.show_name) || keyword,
      link: `https://search.bilibili.com/all?keyword=${encodeURIComponent(keyword)}`,
    }
    if (typeof word.heat_score === 'number') item.note = t('{count}热度', { count: formatCount(word.heat_score) })
    items.push(item)
  }
  return { title: jsonText(trending.title) || t('bilibili 热搜'), items }
}

const JSON_PARSERS = [parseZhihuDaily, parseZhihuHot, parseBilibiliPopular, parseBilibiliHotSearch]

/** 解析支持的 JSON 接口；接口自己报错（例如 B 站风控）时给出明确的原因 */
function parseJsonFeed(text: string): FeedData {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    throw new FeedError('not-feed', t('返回的内容不是有效的 RSS / Atom 订阅源'))
  }
  if (isRecord(json)) {
    if (typeof json.code === 'number' && json.code !== 0) {
      throw new FeedError('http', t('接口返回了错误（{code}），可能触发了风控，请稍后再试', { code: json.code }))
    }
    if (isRecord(json.error) && typeof json.error.message === 'string') {
      throw new FeedError('http', t('接口返回了错误：{message}', { message: json.error.message }))
    }
    for (const parse of JSON_PARSERS) {
      const feed = parse(json)
      if (feed) return { title: feed.title, items: feed.items.slice(0, MAX_FEED_ITEMS) }
    }
  }
  throw new FeedError('not-feed', t('返回的是 JSON，但不是支持的接口格式'))
}

/** 解析 RSS / Atom / RDF 文本（以及上面支持的 JSON 接口）；不是订阅源时抛出 FeedError('not-feed') */
export function parseFeed(text: string, baseUrl: string): FeedData {
  if (/^\s*[{[]/.test(text)) return parseJsonFeed(text)
  const doc = new DOMParser().parseFromString(text, 'application/xml')
  const root = doc.documentElement
  if (!root || doc.getElementsByTagName('parsererror').length > 0) {
    throw new FeedError('not-feed', t('返回的内容不是有效的 RSS / Atom 订阅源'))
  }

  let channel: Element = root
  let entries: Element[]
  switch (root.localName.toLowerCase()) {
    case 'rss':
      channel = childrenNamed(root, 'channel')[0] ?? root
      entries = childrenNamed(channel, 'item')
      break
    case 'feed':
      entries = childrenNamed(root, 'entry')
      break
    case 'rdf':
      channel = childrenNamed(root, 'channel')[0] ?? root
      entries = childrenNamed(root, 'item')
      break
    default:
      throw new FeedError('not-feed', t('返回的内容不是 RSS / Atom 订阅源'))
  }

  const items: FeedItem[] = []
  for (const entry of entries) {
    const title = plainText(childText(entry, ['title']))
    const link = resolveHttpUrl(linkOf(entry), baseUrl)
    if (!title || !link) continue
    const item: FeedItem = { title, link }
    const publishedAt = timeOf(entry)
    if (publishedAt !== undefined) item.publishedAt = publishedAt
    items.push(item)
    if (items.length >= MAX_FEED_ITEMS) break
  }
  return { title: plainText(childText(channel, ['title'])), items }
}

/** 从网页 HTML 里找 <link rel="alternate" type="application/rss+xml"> 声明的订阅地址 */
export function discoverFeedUrls(html: string, baseUrl: string): string[] {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const urls: string[] = []
  for (const link of Array.from(doc.querySelectorAll('link[href]'))) {
    const rel = (link.getAttribute('rel') ?? '').toLowerCase().split(/\s+/)
    const type = (link.getAttribute('type') ?? '').toLowerCase()
    if (!rel.includes('alternate') || !/(rss|atom)\+xml|text\/xml|application\/xml/.test(type)) continue
    const url = resolveHttpUrl(link.getAttribute('href') ?? '', baseUrl)
    if (url && !urls.includes(url)) urls.push(url)
  }
  return urls
}

// ---------------------------------------------------------------------------
// 获取
// ---------------------------------------------------------------------------

/** 按 Content-Type 或 XML 声明里的编码解码（不少中文订阅源仍在用 GBK） */
export function decodeBody(buffer: ArrayBuffer, contentType: string | null): string {
  const fromHeader = /charset=["']?([\w-]+)/i.exec(contentType ?? '')?.[1]
  const head = new TextDecoder('utf-8').decode(buffer.slice(0, 200))
  const fromDeclaration = /^\s*<\?xml[^>]*encoding=["']([\w-]+)["']/i.exec(head)?.[1]
  for (const label of [fromHeader, fromDeclaration]) {
    if (!label) continue
    try {
      return new TextDecoder(label).decode(buffer)
    } catch {
      // 不认识的编码，换下一个
    }
  }
  return new TextDecoder('utf-8').decode(buffer)
}

/** 带超时的 fetch；传入的 signal 触发时同样会取消 */
async function fetchWithTimeout(url: string, signal?: AbortSignal): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  const onAbort = () => controller.abort()
  signal?.addEventListener('abort', onAbort)
  try {
    return await fetch(url, { signal: controller.signal, credentials: 'omit', cache: 'no-cache' })
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
  }
}

/** 获取并解析订阅源；扩展页面需要先获得该域名的访问权限，否则会被浏览器按 CORS 拦截 */
export async function fetchFeed(url: string, options: FetchFeedOptions = {}): Promise<FetchFeedResult> {
  let res: Response
  try {
    res = await fetchWithTimeout(url, options.signal)
  } catch {
    throw new FeedError('network', t('无法连接到订阅源（网络错误、超时，或没有访问该网站的权限）'))
  }
  if (!res.ok) throw new FeedError('http', t('订阅源返回了错误状态 {status}', { status: res.status }))

  const text = decodeBody(await res.arrayBuffer(), res.headers.get('content-type'))
  const finalUrl = res.url || url
  try {
    return { feedUrl: url, feed: parseFeed(text, finalUrl) }
  } catch (err) {
    if (options.discover && err instanceof FeedError && err.code === 'not-feed') {
      for (const candidate of discoverFeedUrls(text, finalUrl).slice(0, 3)) {
        try {
          return await fetchFeed(candidate, { signal: options.signal })
        } catch {
          // 这个候选地址不行，试下一个
        }
      }
    }
    throw err
  }
}

// ---------------------------------------------------------------------------
// 展示
// ---------------------------------------------------------------------------

/** 发布时间的简短写法：刚刚 / N 分钟前 / N 小时前 / N 天前 / 月-日（英文是 Nov 27） */
export function formatAge(time: number, now = Date.now()): string {
  const diff = now - time
  if (diff < 0 || diff < 60_000) return t('刚刚')
  const minutes = Math.floor(diff / 60_000)
  if (minutes < 60) return t('{count} 分钟前', { count: minutes })
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return t('{count} 小时前', { count: hours })
  const days = Math.floor(hours / 24)
  if (days < 7) return t('{count} 天前', { count: days })
  const date = new Date(time)
  if (getLocale() === 'en') return date.toLocaleDateString(intlLocale(), { month: 'short', day: 'numeric' })
  return `${date.getMonth() + 1}-${String(date.getDate()).padStart(2, '0')}`
}
