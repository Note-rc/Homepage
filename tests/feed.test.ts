import { describe, expect, it } from 'vitest'
import { decodeBody, discoverFeedUrls, formatAge, formatCount, parseFeed, FeedError } from '@/lib/feed'
import { FEED_CATEGORIES, FEED_PRESETS, matchFeedPreset, searchFeedPresets } from '@/presets/feeds'
import { originPattern } from '@/lib/permissions'

const BASE = 'https://example.com/feed.xml'

const RSS = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>示例站点</title>
    <link>https://example.com/</link>
    <item>
      <title><![CDATA[第一篇 &amp; <b>加粗</b> 标题]]></title>
      <link>https://example.com/posts/1</link>
      <pubDate>Fri, 27 Nov 2026 10:00:00 +0800</pubDate>
    </item>
    <item>
      <title>相对链接</title>
      <link>/posts/2</link>
      <dc:date>2026-11-26T08:00:00Z</dc:date>
    </item>
    <item>
      <title>用 guid 代替 link</title>
      <guid isPermaLink="true">https://example.com/posts/3</guid>
    </item>
    <item>
      <title>危险链接</title>
      <link>javascript:alert(1)</link>
    </item>
    <item>
      <link>https://example.com/posts/no-title</link>
    </item>
  </channel>
</rss>`

const ATOM = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Atom 示例</title>
  <link rel="self" href="https://example.com/atom.xml"/>
  <entry>
    <title type="html">Atom &amp;amp; 文章</title>
    <link rel="replies" href="https://example.com/a/1#comments"/>
    <link rel="alternate" href="https://example.com/a/1"/>
    <updated>2026-11-27T01:02:03Z</updated>
  </entry>
  <entry>
    <title>没有发布时间</title>
    <link href="https://example.com/a/2"/>
  </entry>
</feed>`

const RDF = `<?xml version="1.0"?>
<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns="http://purl.org/rss/1.0/" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel><title>RDF 示例</title></channel>
  <item><title>RDF 文章</title><link>https://example.com/r/1</link><dc:date>2026-11-20T00:00:00Z</dc:date></item>
</rdf:RDF>`

describe('parseFeed', () => {
  it('RSS 2.0：标题转纯文本，相对链接补全，丢弃危险链接和没有标题的条目', () => {
    const feed = parseFeed(RSS, BASE)
    expect(feed.title).toBe('示例站点')
    expect(feed.items.map((i) => i.title)).toEqual(['第一篇 & 加粗 标题', '相对链接', '用 guid 代替 link'])
    expect(feed.items.map((i) => i.link)).toEqual([
      'https://example.com/posts/1',
      'https://example.com/posts/2',
      'https://example.com/posts/3',
    ])
    expect(feed.items[0]?.publishedAt).toBe(Date.parse('2026-11-27T10:00:00+08:00'))
    expect(feed.items[1]?.publishedAt).toBe(Date.parse('2026-11-26T08:00:00Z'))
    expect(feed.items[2]?.publishedAt).toBeUndefined()
  })

  it('Atom：取 rel=alternate 的链接，转义过两次的标题也能还原', () => {
    const feed = parseFeed(ATOM, 'https://example.com/atom.xml')
    expect(feed.title).toBe('Atom 示例')
    expect(feed.items).toHaveLength(2)
    expect(feed.items[0]).toMatchObject({ title: 'Atom & 文章', link: 'https://example.com/a/1' })
    expect(feed.items[0]?.publishedAt).toBe(Date.parse('2026-11-27T01:02:03Z'))
    expect(feed.items[1]?.link).toBe('https://example.com/a/2')
  })

  it('RSS 1.0（RDF）：item 在根节点下', () => {
    const feed = parseFeed(RDF, 'https://example.com/rdf')
    expect(feed.title).toBe('RDF 示例')
    expect(feed.items).toEqual([{ title: 'RDF 文章', link: 'https://example.com/r/1', publishedAt: Date.parse('2026-11-20T00:00:00Z') }])
  })

  it('保持订阅源里的顺序（排行榜类订阅源的顺序就是名次）', () => {
    const xml = `<rss version="2.0"><channel><title>t</title>
      <item><title>B</title><link>https://e.com/b</link><pubDate>Mon, 01 Jan 2024 00:00:00 GMT</pubDate></item>
      <item><title>A</title><link>https://e.com/a</link><pubDate>Mon, 01 Jan 2026 00:00:00 GMT</pubDate></item>
    </channel></rss>`
    expect(parseFeed(xml, BASE).items.map((i) => i.title)).toEqual(['B', 'A'])
  })

  it('HTML 页面和损坏的 XML 都报 not-feed', () => {
    for (const text of ['<!doctype html><html><body>hi</body></html>', '<rss><channel>', 'plain text']) {
      expect(() => parseFeed(text, BASE)).toThrowError(FeedError)
      try {
        parseFeed(text, BASE)
      } catch (err) {
        expect((err as FeedError).code).toBe('not-feed')
      }
    }
  })

  it('最多保留 50 条', () => {
    const items = Array.from({ length: 80 }, (_, i) => `<item><title>t${i}</title><link>https://e.com/${i}</link></item>`).join('')
    expect(parseFeed(`<rss version="2.0"><channel><title>t</title>${items}</channel></rss>`, BASE).items).toHaveLength(50)
  })
})

/** 以下四段都是对真实接口返回的精简。用原始文本而不是对象字面量，保证大整数和线上一样是 JSON 里的数字 */
const ZHIHU_HOT = `{"data":[
  {"type":"hot_list_feed","target":{"id":2109643924381726663,"title":"A股迎史诗级暴涨，发生了什么？","url":"https://api.zhihu.com/questions/2109643924381726663","type":"question"},"detail_text":"1798 万热度"},
  {"type":"hot_list_feed","target":{"id":1,"title":"一篇文章","url":"https://api.zhihu.com/articles/123456","type":"article"},"detail_text":"300 万热度"},
  {"type":"hot_list_feed","target":{"id":2,"title":"不认识的类型","url":"https://api.zhihu.com/pins/99","type":"pin"}},
  {"type":"hot_list_feed","target":{"id":3,"url":"https://api.zhihu.com/questions/3"}}
],"paging":{}}`

const ZHIHU_DAILY = `{"date":"20261127","stories":[
  {"title":"能不能说一个「就是为了这点醋，才包了这顿饺子」的典型事例？","url":"https:\\/\\/daily.zhihu.com\\/story\\/9794273","hint":"文森特·凡喵 · 1 分钟阅读","id":9794273},
  {"title":"没有 hint 的一条","url":"https://daily.zhihu.com/story/1"},
  {"title":"危险链接","url":"javascript:alert(1)"}
],"top_stories":[
  {"title":"和 stories 重复的精选","url":"https://daily.zhihu.com/story/1","hint":"作者 / 重复"},
  {"title":"只在精选里的文章","url":"https://daily.zhihu.com/story/9794251","hint":"作者 / biokiwi"}
]}`

const BILIBILI_POPULAR = `{"code":0,"message":"OK","ttl":1,"data":{"list":[
  {"aid":117687187479259,"bvid":"BV15Q1WzRENh","title":"《下一个是谁》第七季（6）","pubdate":1795773600,"owner":{"name":"徐大虾咯"},"stat":{"view":344976}},
  {"aid":1,"bvid":"BV1vKyBzZEsL","title":"没有作者和播放量"},
  {"aid":2,"bvid":"not-a-bvid","title":"bvid 不合法"}
],"no_more":false}}`

const BILIBILI_HOT_SEARCH = `{"code":0,"data":{"trending":{"title":"bilibili热搜","list":[
  {"keyword":"BLG夺冠背后的心路历程","show_name":"BLG夺冠背后的心路历程","heat_score":6859022},
  {"keyword":"a&b c","show_name":"","heat_score":12}
]}}}`

describe('JSON 接口（知乎、哔哩哔哩）', () => {
  it('知乎热榜：链接从 url 字符串里取，大整数 id 不会被截断', () => {
    const feed = parseFeed(ZHIHU_HOT, 'https://api.zhihu.com/topstory/hot-lists/total')
    expect(feed.title).toBe('知乎热榜')
    expect(feed.items).toEqual([
      { title: 'A股迎史诗级暴涨，发生了什么？', link: 'https://www.zhihu.com/question/2109643924381726663', note: '1798 万热度' },
      { title: '一篇文章', link: 'https://zhuanlan.zhihu.com/p/123456', note: '300 万热度' },
    ])
    // 对照：直接解析成数字时 id 确实已经不对了，这正是不能用 target.id 的原因
    expect(String(JSON.parse(ZHIHU_HOT).data[0].target.id)).not.toBe('2109643924381726663')
  })

  it('知乎日报：取标题、链接和 hint，丢掉非 http 的链接，精选里重复的文章只留一条', () => {
    const feed = parseFeed(ZHIHU_DAILY, 'https://news-at.zhihu.com/api/4/news/latest')
    expect(feed.title).toBe('知乎日报')
    expect(feed.items).toEqual([
      { title: '能不能说一个「就是为了这点醋，才包了这顿饺子」的典型事例？', link: 'https://daily.zhihu.com/story/9794273', note: '文森特·凡喵 · 1 分钟阅读' },
      { title: '没有 hint 的一条', link: 'https://daily.zhihu.com/story/1' },
      { title: '只在精选里的文章', link: 'https://daily.zhihu.com/story/9794251', note: '作者 / biokiwi' },
    ])
  })

  it('B 站热门：链接用 bvid 拼，带发布时间、作者和播放量', () => {
    const feed = parseFeed(BILIBILI_POPULAR, 'https://api.bilibili.com/x/web-interface/popular')
    expect(feed.title).toBe('bilibili 热门')
    expect(feed.items).toEqual([
      { title: '《下一个是谁》第七季（6）', link: 'https://www.bilibili.com/video/BV15Q1WzRENh', publishedAt: 1795773600_000, note: '徐大虾咯 · 34.5 万播放' },
      { title: '没有作者和播放量', link: 'https://www.bilibili.com/video/BV1vKyBzZEsL' },
    ])
  })

  it('B 站热搜：链接是搜索页（关键词会被编码），带热度', () => {
    const feed = parseFeed(BILIBILI_HOT_SEARCH, 'https://api.bilibili.com/x/web-interface/search/square')
    expect(feed.title).toBe('bilibili热搜')
    expect(feed.items).toEqual([
      { title: 'BLG夺冠背后的心路历程', link: `https://search.bilibili.com/all?keyword=${encodeURIComponent('BLG夺冠背后的心路历程')}`, note: '686 万热度' },
      { title: 'a&b c', link: 'https://search.bilibili.com/all?keyword=a%26b%20c', note: '12热度' },
    ])
  })

  it('标题里的 < & 是普通字符，不会被当成 HTML 吃掉', () => {
    const feed = parseFeed('{"stories":[{"title":"a <b> & c","url":"https://daily.zhihu.com/story/2"}]}', BASE)
    expect(feed.items[0]?.title).toBe('a <b> & c')
  })

  it('接口自己报错（如 B 站风控）时给出明确原因，而不是"不是订阅源"', () => {
    expect(() => parseFeed('{"code":-352,"message":"-352","ttl":1}', BASE)).toThrow(/-352/)
    try {
      parseFeed('{"code":-352}', BASE)
    } catch (err) {
      expect(err).toBeInstanceOf(FeedError)
      expect((err as FeedError).code).toBe('http')
    }
    expect(() => parseFeed('{"error":{"code":101,"message":"身份未经过验证"}}', BASE)).toThrow(/身份未经过验证/)
  })

  it('不认识的 JSON、坏 JSON 都按"不是订阅源"处理', () => {
    expect(() => parseFeed('{"hello":"world"}', BASE)).toThrow(FeedError)
    expect(() => parseFeed('[1,2,3]', BASE)).toThrow(FeedError)
    expect(() => parseFeed('{not json', BASE)).toThrow(FeedError)
  })

  it('formatCount：万、亿的简写', () => {
    expect(formatCount(9999)).toBe('9999')
    expect(formatCount(12345)).toBe('1.2 万')
    expect(formatCount(344976)).toBe('34.5 万')
    expect(formatCount(6859022)).toBe('686 万')
    expect(formatCount(120_000_000)).toBe('1.2 亿')
  })
})

describe('discoverFeedUrls', () => {
  it('从网页里找出声明的订阅地址，补全相对路径并去重', () => {
    const html = `<html><head>
      <link rel="alternate" type="application/rss+xml" title="RSS" href="/feed.xml">
      <link rel="alternate" type="application/atom+xml" href="https://example.com/atom.xml">
      <link rel="alternate" type="application/rss+xml" href="/feed.xml">
      <link rel="stylesheet" href="/a.css">
      <link rel="alternate" hreflang="en" href="/en">
    </head></html>`
    expect(discoverFeedUrls(html, 'https://example.com/blog/')).toEqual(['https://example.com/feed.xml', 'https://example.com/atom.xml'])
  })
})

describe('decodeBody', () => {
  it('按 XML 声明里的编码解码（GBK）', () => {
    // "中文" 的 GBK 编码
    const head = new TextEncoder().encode('<?xml version="1.0" encoding="gb2312"?><t>')
    const body = Uint8Array.from([0xd6, 0xd0, 0xce, 0xc4])
    const merged = new Uint8Array(head.length + body.length)
    merged.set(head)
    merged.set(body, head.length)
    expect(decodeBody(merged.buffer, 'text/xml')).toContain('中文')
  })

  it('Content-Type 里的 charset 优先，默认 UTF-8', () => {
    const utf8 = new TextEncoder().encode('<t>你好</t>')
    expect(decodeBody(utf8.buffer, null)).toBe('<t>你好</t>')
    expect(decodeBody(utf8.buffer, 'application/xml; charset=utf-8')).toBe('<t>你好</t>')
  })

  it('不认识的编码不会抛错，退回 UTF-8', () => {
    const utf8 = new TextEncoder().encode('<t>你好</t>')
    expect(decodeBody(utf8.buffer, 'text/xml; charset=not-a-charset')).toBe('<t>你好</t>')
  })
})

describe('formatAge', () => {
  const now = Date.parse('2026-11-27T12:00:00Z')
  it('按间隔给出简短描述', () => {
    expect(formatAge(now - 10_000, now)).toBe('刚刚')
    expect(formatAge(now + 5_000, now)).toBe('刚刚')
    expect(formatAge(now - 5 * 60_000, now)).toBe('5 分钟前')
    expect(formatAge(now - 3 * 3_600_000, now)).toBe('3 小时前')
    expect(formatAge(now - 2 * 86_400_000, now)).toBe('2 天前')
    expect(formatAge(now - 30 * 86_400_000, now)).toMatch(/^\d{1,2}-\d{2}$/)
  })
})

describe('订阅预设', () => {
  it('id 和订阅地址不重复，地址都是 http(s)，分类都存在', () => {
    const ids = FEED_PRESETS.map((p) => p.id)
    expect(new Set(ids).size).toBe(ids.length)
    const urls = FEED_PRESETS.map((p) => p.feedUrl)
    expect(new Set(urls).size).toBe(urls.length)
    const categories = new Set(FEED_CATEGORIES.map((c) => c.id))
    for (const preset of FEED_PRESETS) {
      expect(originPattern(preset.feedUrl), preset.id).not.toBeNull()
      expect(originPattern(preset.siteUrl), preset.id).not.toBeNull()
      expect(categories.has(preset.category), preset.id).toBe(true)
    }
  })

  it('每个分类下都有预设', () => {
    for (const category of FEED_CATEGORIES) expect(searchFeedPresets('', category.id).length).toBeGreaterThan(0)
  })

  it('支持按名称、别名搜索', () => {
    expect(searchFeedPresets('少数派').map((p) => p.id)).toContain('sspai')
    expect(searchFeedPresets('ruanyifeng').map((p) => p.id)).toContain('ruanyf')
    expect(searchFeedPresets('不存在的订阅xyz')).toEqual([])
  })

  it('知乎、哔哩哔哩的预设能用中文名、别名和 b站 搜到', () => {
    expect(searchFeedPresets('知乎').map((p) => p.id)).toEqual(['zhihu-hot', 'zhihu-daily'])
    expect(searchFeedPresets('b站').map((p) => p.id)).toEqual(['bilibili-popular', 'bilibili-hot-search'])
    expect(searchFeedPresets('哔哩哔哩').map((p) => p.id)).toEqual(['bilibili-popular', 'bilibili-hot-search'])
    expect(searchFeedPresets('', 'community').map((p) => p.id)).toHaveLength(4)
  })

  it('订阅地址忽略协议和 www 也能匹配到预设', () => {
    expect(matchFeedPreset('http://www.ithome.com/rss')?.id).toBe('ithome')
    expect(matchFeedPreset('https://example.com/nothing')).toBeUndefined()
  })
})

describe('originPattern', () => {
  it('只接受 http(s)，生成按域名的权限模式', () => {
    expect(originPattern('https://sspai.com/feed')).toBe('https://sspai.com/*')
    expect(originPattern('http://localhost:8080/rss')).toBe('http://localhost:8080/*')
    expect(originPattern('javascript:alert(1)')).toBeNull()
    expect(originPattern('not a url')).toBeNull()
  })
})
