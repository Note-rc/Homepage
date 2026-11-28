import { getLocale } from '@/i18n'
import { urlKey } from '@/lib/url'
import { FEED_CATEGORIES_EN, FEED_DESCS_EN, FEED_TITLES_EN } from './localized'

/**
 * 常用 RSS 订阅预设。
 * 只收录官方或长期稳定的公开订阅源（均验证过可以正常返回内容），不依赖 RSSHub 等公共转换服务。
 * 例外是「社区与视频」里的知乎、哔哩哔哩：它们没有官方 RSS，这里读取的是网页端使用的公开接口
 * （由 lib/feed.ts 转换），接口改版后可能失效。
 */

export interface FeedCategory {
  /**
   * id: 分类标识
   */
  id: string
  /**
   * label: 分类名称
   */
  label: string
}

export interface FeedPreset {
  /**
   * id: 预设标识
   */
  id: string
  /**
   * title: 显示名称，同时作为组件默认标题
   */
  title: string
  /**
   * desc: 一句话介绍
   */
  desc: string
  /**
   * feedUrl: 订阅地址
   */
  feedUrl: string
  /**
   * siteUrl: 网站首页，用来显示站点图标
   */
  siteUrl: string
  /**
   * category: 所属分类 id
   */
  category: string
  /**
   * keywords: 搜索用的别名（拼音、英文名等）
   */
  keywords?: string[]
}

export const FEED_CATEGORIES: FeedCategory[] = [
  { id: 'tech', label: '科技资讯' },
  { id: 'dev', label: '开发者' },
  { id: 'news', label: '新闻' },
  { id: 'community', label: '社区与视频' },
  { id: 'product', label: '产品与设计' },
]

export const FEED_PRESETS: FeedPreset[] = [
  // 科技资讯
  { id: 'sspai', title: '少数派', desc: '高效工作与数字生活', feedUrl: 'https://sspai.com/feed', siteUrl: 'https://sspai.com', category: 'tech', keywords: ['shaoshupai'] },
  { id: '36kr', title: '36氪', desc: '科技与创投媒体', feedUrl: 'https://www.36kr.com/feed', siteUrl: 'https://36kr.com', category: 'tech', keywords: ['36kr'] },
  { id: 'ithome', title: 'IT之家', desc: '科技数码资讯', feedUrl: 'https://www.ithome.com/rss/', siteUrl: 'https://www.ithome.com', category: 'tech', keywords: ['ithome'] },
  { id: 'ifanr', title: '爱范儿', desc: '让未来触手可及', feedUrl: 'https://www.ifanr.com/feed', siteUrl: 'https://www.ifanr.com', category: 'tech', keywords: ['ifanr'] },
  { id: 'tmtpost', title: '钛媒体', desc: '商业与科技深度', feedUrl: 'https://www.tmtpost.com/rss.xml', siteUrl: 'https://www.tmtpost.com', category: 'tech', keywords: ['tmt'] },
  { id: 'cnbeta', title: 'cnBeta', desc: 'IT 业界资讯', feedUrl: 'https://www.cnbeta.com.tw/backend.php', siteUrl: 'https://www.cnbeta.com.tw', category: 'tech' },
  { id: 'geekpark', title: '极客公园', desc: '科技创新与产品', feedUrl: 'https://www.geekpark.net/rss', siteUrl: 'https://www.geekpark.net', category: 'tech', keywords: ['jikegongyuan'] },
  { id: 'solidot', title: 'Solidot', desc: '奇客的资讯与重金属', feedUrl: 'https://www.solidot.org/index.rss', siteUrl: 'https://www.solidot.org', category: 'tech' },
  { id: 'appinn', title: '小众软件', desc: '分享免费、小巧、实用的软件', feedUrl: 'https://www.appinn.com/feed/', siteUrl: 'https://www.appinn.com', category: 'tech', keywords: ['xiaozhong', 'app'] },
  { id: 'iplaysoft', title: '异次元软件世界', desc: '软件推荐与评测', feedUrl: 'https://feed.iplaysoft.com', siteUrl: 'https://www.iplaysoft.com', category: 'tech', keywords: ['yiciyuan'] },
  { id: 'verge', title: 'The Verge', desc: '英文科技媒体', feedUrl: 'https://www.theverge.com/rss/index.xml', siteUrl: 'https://www.theverge.com', category: 'tech' },
  { id: 'ars', title: 'Ars Technica', desc: '英文科技深度报道', feedUrl: 'https://feeds.arstechnica.com/arstechnica/index', siteUrl: 'https://arstechnica.com', category: 'tech' },
  { id: 'mit-tr', title: 'MIT Technology Review', desc: '麻省理工科技评论', feedUrl: 'https://www.technologyreview.com/feed/', siteUrl: 'https://www.technologyreview.com', category: 'tech' },

  // 开发者
  { id: 'v2ex', title: 'V2EX 最新', desc: '创意工作者的社区', feedUrl: 'https://www.v2ex.com/index.xml', siteUrl: 'https://www.v2ex.com', category: 'dev' },
  { id: 'v2ex-hot', title: 'V2EX 热门', desc: '社区今日热议话题', feedUrl: 'https://www.v2ex.com/feed/tab/hot.xml', siteUrl: 'https://www.v2ex.com', category: 'dev' },
  { id: 'ruanyf', title: '阮一峰的网络日志', desc: '技术与科技爱好者周刊', feedUrl: 'https://www.ruanyifeng.com/blog/atom.xml', siteUrl: 'https://www.ruanyifeng.com/blog/', category: 'dev', keywords: ['ruanyifeng', 'ruan'] },
  { id: 'infoq', title: 'InfoQ 中文', desc: '软件开发领域知识与创新', feedUrl: 'https://www.infoq.cn/feed', siteUrl: 'https://www.infoq.cn', category: 'dev' },
  { id: 'oschina', title: '开源中国', desc: '开源技术资讯', feedUrl: 'https://www.oschina.net/news/rss', siteUrl: 'https://www.oschina.net', category: 'dev', keywords: ['oschina'] },
  { id: 'meituan-tech', title: '美团技术团队', desc: '一线互联网公司的技术实践', feedUrl: 'https://tech.meituan.com/feed/', siteUrl: 'https://tech.meituan.com', category: 'dev', keywords: ['meituan'] },
  { id: 'hn', title: 'Hacker News', desc: '首页热门，顺序即排名', feedUrl: 'https://news.ycombinator.com/rss', siteUrl: 'https://news.ycombinator.com', category: 'dev', keywords: ['ycombinator', 'hackernews'] },
  { id: 'lobsters', title: 'Lobsters', desc: '技术向的链接聚合社区', feedUrl: 'https://lobste.rs/rss', siteUrl: 'https://lobste.rs', category: 'dev' },
  { id: 'github-trending', title: 'GitHub Trending 日榜', desc: '每日热门开源项目（社区维护）', feedUrl: 'https://mshibanami.github.io/GitHubTrendingRSS/daily/all.xml', siteUrl: 'https://github.com/trending', category: 'dev', keywords: ['github', 'trending'] },
  { id: 'github-blog', title: 'GitHub Blog', desc: 'GitHub 官方博客', feedUrl: 'https://github.blog/feed/', siteUrl: 'https://github.blog', category: 'dev', keywords: ['github'] },
  { id: 'devto', title: 'DEV Community', desc: '开发者社区文章', feedUrl: 'https://dev.to/feed', siteUrl: 'https://dev.to', category: 'dev', keywords: ['dev.to'] },
  { id: 'cloudflare', title: 'Cloudflare Blog', desc: '网络、安全与边缘计算', feedUrl: 'https://blog.cloudflare.com/rss/', siteUrl: 'https://blog.cloudflare.com', category: 'dev' },
  { id: 'react', title: 'React Blog', desc: 'React 官方博客', feedUrl: 'https://react.dev/rss.xml', siteUrl: 'https://react.dev', category: 'dev' },
  { id: 'stackoverflow-blog', title: 'Stack Overflow Blog', desc: '软件开发与工程文化', feedUrl: 'https://stackoverflow.blog/feed/', siteUrl: 'https://stackoverflow.blog', category: 'dev' },

  // 新闻
  { id: 'chinanews', title: '中国新闻网·滚动', desc: '国内外要闻滚动更新', feedUrl: 'https://www.chinanews.com.cn/rss/scroll-news.xml', siteUrl: 'https://www.chinanews.com.cn', category: 'news' },
  { id: 'nyt-cn', title: '纽约时报中文网', desc: '国际视角的中文报道', feedUrl: 'https://cn.nytimes.com/rss/', siteUrl: 'https://cn.nytimes.com', category: 'news', keywords: ['nytimes'] },
  { id: 'ftchinese', title: 'FT中文网', desc: '金融时报中文版', feedUrl: 'https://www.ftchinese.com/rss/feed', siteUrl: 'https://www.ftchinese.com', category: 'news', keywords: ['ft', 'financial'] },
  { id: 'dw-cn', title: '德国之声中文', desc: '德国之声中文网', feedUrl: 'https://rss.dw.com/xml/rss-chi-all', siteUrl: 'https://www.dw.com/zh/', category: 'news', keywords: ['dw'] },
  { id: 'rfi-cn', title: '法国国际广播电台', desc: 'RFI 中文新闻', feedUrl: 'https://www.rfi.fr/cn/rss', siteUrl: 'https://www.rfi.fr/cn/', category: 'news', keywords: ['rfi'] },

  // 社区与视频（知乎、哔哩哔哩没有官方 RSS，读取网页端的公开接口）
  { id: 'zhihu-hot', title: '知乎热榜', desc: '知乎当前最热的问题，顺序即排名', feedUrl: 'https://api.zhihu.com/topstory/hot-lists/total?limit=50', siteUrl: 'https://www.zhihu.com', category: 'community', keywords: ['zhihu', '热门', '热搜'] },
  { id: 'zhihu-daily', title: '知乎日报', desc: '每天精选的问答与长文', feedUrl: 'https://news-at.zhihu.com/api/4/news/latest', siteUrl: 'https://www.zhihu.com', category: 'community', keywords: ['zhihu', 'daily', '日报'] },
  { id: 'bilibili-popular', title: '哔哩哔哩 · 热门', desc: 'B 站当前的热门视频', feedUrl: 'https://api.bilibili.com/x/web-interface/popular?ps=30&pn=1', siteUrl: 'https://www.bilibili.com', category: 'community', keywords: ['bilibili', 'b站', 'bili', '视频'] },
  { id: 'bilibili-hot-search', title: '哔哩哔哩 · 热搜', desc: 'B 站实时热搜词，顺序即排名', feedUrl: 'https://api.bilibili.com/x/web-interface/search/square?limit=30', siteUrl: 'https://www.bilibili.com', category: 'community', keywords: ['bilibili', 'b站', 'bili', '热门', '热搜'] },

  // 产品与设计
  { id: 'producthunt', title: 'Product Hunt', desc: '每日新产品', feedUrl: 'https://www.producthunt.com/feed', siteUrl: 'https://www.producthunt.com', category: 'product' },
  { id: 'woshipm', title: '人人都是产品经理', desc: '产品与运营学习社区', feedUrl: 'https://www.woshipm.com/feed', siteUrl: 'https://www.woshipm.com', category: 'product', keywords: ['pm'] },
  { id: 'css-tricks', title: 'CSS-Tricks', desc: '前端与 CSS 技巧', feedUrl: 'https://css-tricks.com/feed/', siteUrl: 'https://css-tricks.com', category: 'product', keywords: ['css'] },
]

/** 订阅预设在当前界面语言下的名称 */
export function feedTitle(preset: FeedPreset): string {
  return (getLocale() === 'en' && FEED_TITLES_EN[preset.id]) || preset.title
}

/** 订阅预设在当前界面语言下的介绍 */
export function feedDesc(preset: FeedPreset): string {
  return (getLocale() === 'en' && FEED_DESCS_EN[preset.id]) || preset.desc
}

/** 订阅分类在当前界面语言下的名称 */
export function feedCategoryLabel(category: FeedCategory): string {
  return (getLocale() === 'en' && FEED_CATEGORIES_EN[category.id]) || category.label
}

/** 搜索订阅预设：标题、介绍（中英文）、别名、网址任一包含关键词即命中；可再按分类过滤 */
export function searchFeedPresets(query: string, category?: string): FeedPreset[] {
  const q = query.trim().toLowerCase()
  return FEED_PRESETS.filter((preset) => {
    if (category && preset.category !== category) return false
    if (!q) return true
    const haystack = [preset.title, preset.desc, FEED_TITLES_EN[preset.id], FEED_DESCS_EN[preset.id], preset.feedUrl, ...(preset.keywords ?? [])].join('\n').toLowerCase()
    return haystack.includes(q)
  })
}

/** 订阅地址是否属于某个预设（忽略协议、www、末尾斜杠），用于标记"已添加" */
export function matchFeedPreset(feedUrl: string): FeedPreset | undefined {
  const key = urlKey(feedUrl)
  return FEED_PRESETS.find((preset) => urlKey(preset.feedUrl) === key)
}
