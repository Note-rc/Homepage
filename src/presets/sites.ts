/**
 * 常用网站目录：「添加组件 → 常用网站」的数据来源，同时用于导入时按域名自动配 logo。
 * 注意：本文件不要 import 项目内其他模块，scripts/gen-preset-icons.ts 会直接加载它。
 */

export interface SitePreset {
  /**
   * id: 预设唯一标识，如 github，也是 icon 字段 preset:<id> 的值
   */
  id: string
  /**
   * title: 默认显示名称
   */
  title: string
  /**
   * url: 默认跳转地址
   */
  url: string
  /**
   * category: 分类标识，见 SITE_CATEGORIES
   */
  category: string
  /**
   * keywords: 搜索关键词，含中英文别名
   */
  keywords: string[]
  /**
   * domains: 用于匹配的域名列表（含子域名时按最长匹配），导入链接时据此自动配 logo
   */
  domains: string[]
  /**
   * si: 可选，simple-icons 的 slug；有则打包品牌 SVG，没有则由脚本抓取 favicon
   */
  si?: string
}

export interface SiteCategory {
  /**
   * id: 分类标识
   */
  id: string
  /**
   * label: 分类显示名称
   */
  label: string
}

export const SITE_CATEGORIES: SiteCategory[] = [
  { id: 'search', label: '搜索' },
  { id: 'ai', label: 'AI' },
  { id: 'dev', label: '开发' },
  { id: 'video', label: '视频音乐' },
  { id: 'social', label: '社交' },
  { id: 'shopping', label: '购物' },
  { id: 'work', label: '效率办公' },
  { id: 'design', label: '设计' },
  { id: 'learn', label: '学习' },
  { id: 'tools', label: '工具' },
  { id: 'news', label: '资讯' },
]

export const SITE_PRESETS: SitePreset[] = [
  // 搜索
  { id: 'google', title: 'Google', url: 'https://www.google.com', category: 'search', keywords: ['谷歌', 'search'], domains: ['google.com'], si: 'google' },
  { id: 'bing', title: 'Bing', url: 'https://www.bing.com', category: 'search', keywords: ['必应', 'microsoft', 'search'], domains: ['bing.com'] },
  { id: 'baidu', title: '百度', url: 'https://www.baidu.com', category: 'search', keywords: ['baidu', 'search'], domains: ['baidu.com'], si: 'baidu' },
  { id: 'duckduckgo', title: 'DuckDuckGo', url: 'https://duckduckgo.com', category: 'search', keywords: ['ddg', 'search'], domains: ['duckduckgo.com'], si: 'duckduckgo' },
  { id: 'wikipedia', title: '维基百科', url: 'https://www.wikipedia.org', category: 'search', keywords: ['wikipedia', 'wiki'], domains: ['wikipedia.org'], si: 'wikipedia' },

  // AI
  { id: 'chatgpt', title: 'ChatGPT', url: 'https://chatgpt.com', category: 'ai', keywords: ['openai', 'gpt'], domains: ['chatgpt.com', 'openai.com'] },
  { id: 'claude', title: 'Claude', url: 'https://claude.ai', category: 'ai', keywords: ['anthropic'], domains: ['claude.ai', 'anthropic.com'], si: 'claude' },
  { id: 'gemini', title: 'Gemini', url: 'https://gemini.google.com', category: 'ai', keywords: ['google', 'bard'], domains: ['gemini.google.com'], si: 'googlegemini' },
  { id: 'deepseek', title: 'DeepSeek', url: 'https://chat.deepseek.com', category: 'ai', keywords: ['深度求索'], domains: ['deepseek.com'], si: 'deepseek' },
  { id: 'perplexity', title: 'Perplexity', url: 'https://www.perplexity.ai', category: 'ai', keywords: ['search'], domains: ['perplexity.ai'], si: 'perplexity' },
  { id: 'doubao', title: '豆包', url: 'https://www.doubao.com', category: 'ai', keywords: ['doubao', '字节'], domains: ['doubao.com'] },
  { id: 'kimi', title: 'Kimi', url: 'https://www.kimi.com', category: 'ai', keywords: ['moonshot', '月之暗面'], domains: ['kimi.com', 'moonshot.cn'] },
  { id: 'tongyi', title: '通义千问', url: 'https://tongyi.aliyun.com', category: 'ai', keywords: ['qwen', '阿里'], domains: ['tongyi.aliyun.com', 'qianwen.com'] },
  { id: 'yuanbao', title: '腾讯元宝', url: 'https://yuanbao.tencent.com', category: 'ai', keywords: ['tencent', '腾讯'], domains: ['yuanbao.tencent.com'] },
  { id: 'huggingface', title: 'Hugging Face', url: 'https://huggingface.co', category: 'ai', keywords: ['hf', '模型'], domains: ['huggingface.co'], si: 'huggingface' },

  // 开发
  { id: 'github', title: 'GitHub', url: 'https://github.com', category: 'dev', keywords: ['git', '代码'], domains: ['github.com'], si: 'github' },
  { id: 'gitlab', title: 'GitLab', url: 'https://gitlab.com', category: 'dev', keywords: ['git'], domains: ['gitlab.com'], si: 'gitlab' },
  { id: 'gitee', title: 'Gitee', url: 'https://gitee.com', category: 'dev', keywords: ['码云', 'git'], domains: ['gitee.com'], si: 'gitee' },
  { id: 'stackoverflow', title: 'Stack Overflow', url: 'https://stackoverflow.com', category: 'dev', keywords: ['so', '问答'], domains: ['stackoverflow.com'], si: 'stackoverflow' },
  { id: 'mdn', title: 'MDN', url: 'https://developer.mozilla.org', category: 'dev', keywords: ['mozilla', '文档', 'docs'], domains: ['developer.mozilla.org'] },
  { id: 'npm', title: 'npm', url: 'https://www.npmjs.com', category: 'dev', keywords: ['node', '包'], domains: ['npmjs.com'], si: 'npm' },
  { id: 'vercel', title: 'Vercel', url: 'https://vercel.com', category: 'dev', keywords: ['部署', 'deploy'], domains: ['vercel.com'], si: 'vercel' },
  { id: 'netlify', title: 'Netlify', url: 'https://www.netlify.com', category: 'dev', keywords: ['部署', 'deploy'], domains: ['netlify.com'], si: 'netlify' },
  { id: 'cloudflare', title: 'Cloudflare', url: 'https://dash.cloudflare.com', category: 'dev', keywords: ['cf', 'cdn', 'dns'], domains: ['cloudflare.com'], si: 'cloudflare' },
  { id: 'aws', title: 'AWS', url: 'https://aws.amazon.com', category: 'dev', keywords: ['amazon', '云'], domains: ['aws.amazon.com'] },
  { id: 'supabase', title: 'Supabase', url: 'https://supabase.com', category: 'dev', keywords: ['数据库', 'database'], domains: ['supabase.com'], si: 'supabase' },
  { id: 'docker', title: 'Docker Hub', url: 'https://hub.docker.com', category: 'dev', keywords: ['镜像', 'container'], domains: ['docker.com'], si: 'docker' },
  { id: 'leetcode', title: 'LeetCode', url: 'https://leetcode.cn', category: 'dev', keywords: ['力扣', '算法'], domains: ['leetcode.cn', 'leetcode.com'], si: 'leetcode' },
  { id: 'codepen', title: 'CodePen', url: 'https://codepen.io', category: 'dev', keywords: ['前端', 'demo'], domains: ['codepen.io'] },
  { id: 'juejin', title: '掘金', url: 'https://juejin.cn', category: 'dev', keywords: ['juejin', '技术社区'], domains: ['juejin.cn'], si: 'juejin' },
  { id: 'csdn', title: 'CSDN', url: 'https://www.csdn.net', category: 'dev', keywords: ['博客'], domains: ['csdn.net'], si: 'csdn' },
  { id: 'segmentfault', title: 'SegmentFault', url: 'https://segmentfault.com', category: 'dev', keywords: ['思否', '问答'], domains: ['segmentfault.com', 'sf.gg'] },
  { id: 'v2ex', title: 'V2EX', url: 'https://www.v2ex.com', category: 'dev', keywords: ['社区'], domains: ['v2ex.com'], si: 'v2ex' },
  { id: 'devto', title: 'DEV Community', url: 'https://dev.to', category: 'dev', keywords: ['dev.to', '社区'], domains: ['dev.to'], si: 'devdotto' },

  // 视频音乐
  { id: 'youtube', title: 'YouTube', url: 'https://www.youtube.com', category: 'video', keywords: ['油管', '视频'], domains: ['youtube.com', 'youtu.be'], si: 'youtube' },
  { id: 'bilibili', title: 'Bilibili', url: 'https://www.bilibili.com', category: 'video', keywords: ['b站', '哔哩哔哩', '视频'], domains: ['bilibili.com', 'b23.tv'], si: 'bilibili' },
  { id: 'netflix', title: 'Netflix', url: 'https://www.netflix.com', category: 'video', keywords: ['奈飞', '影视'], domains: ['netflix.com'], si: 'netflix' },
  { id: 'twitch', title: 'Twitch', url: 'https://www.twitch.tv', category: 'video', keywords: ['直播'], domains: ['twitch.tv'], si: 'twitch' },
  { id: 'douyin', title: '抖音', url: 'https://www.douyin.com', category: 'video', keywords: ['tiktok', '短视频'], domains: ['douyin.com'] },
  { id: 'spotify', title: 'Spotify', url: 'https://open.spotify.com', category: 'video', keywords: ['音乐', 'music'], domains: ['spotify.com'], si: 'spotify' },
  { id: 'netease-music', title: '网易云音乐', url: 'https://music.163.com', category: 'video', keywords: ['音乐', 'music', '163'], domains: ['music.163.com'], si: 'neteasecloudmusic' },

  // 社交
  { id: 'x', title: 'X', url: 'https://x.com', category: 'social', keywords: ['twitter', '推特'], domains: ['x.com', 'twitter.com'], si: 'x' },
  { id: 'reddit', title: 'Reddit', url: 'https://www.reddit.com', category: 'social', keywords: ['论坛'], domains: ['reddit.com'], si: 'reddit' },
  { id: 'weibo', title: '微博', url: 'https://weibo.com', category: 'social', keywords: ['weibo', 'sina', '新浪'], domains: ['weibo.com', 'weibo.cn'], si: 'sinaweibo' },
  { id: 'zhihu', title: '知乎', url: 'https://www.zhihu.com', category: 'social', keywords: ['问答'], domains: ['zhihu.com'], si: 'zhihu' },
  { id: 'xiaohongshu', title: '小红书', url: 'https://www.xiaohongshu.com', category: 'social', keywords: ['rednote', 'xhs'], domains: ['xiaohongshu.com'], si: 'xiaohongshu' },
  { id: 'douban', title: '豆瓣', url: 'https://www.douban.com', category: 'social', keywords: ['电影', '读书'], domains: ['douban.com'], si: 'douban' },
  { id: 'discord', title: 'Discord', url: 'https://discord.com/app', category: 'social', keywords: ['聊天'], domains: ['discord.com'], si: 'discord' },
  { id: 'telegram', title: 'Telegram', url: 'https://web.telegram.org', category: 'social', keywords: ['tg', '电报'], domains: ['telegram.org', 't.me'], si: 'telegram' },
  { id: 'whatsapp', title: 'WhatsApp', url: 'https://web.whatsapp.com', category: 'social', keywords: ['聊天'], domains: ['whatsapp.com'], si: 'whatsapp' },
  { id: 'facebook', title: 'Facebook', url: 'https://www.facebook.com', category: 'social', keywords: ['脸书', 'fb'], domains: ['facebook.com'], si: 'facebook' },
  { id: 'instagram', title: 'Instagram', url: 'https://www.instagram.com', category: 'social', keywords: ['ins'], domains: ['instagram.com'], si: 'instagram' },
  { id: 'linkedin', title: 'LinkedIn', url: 'https://www.linkedin.com', category: 'social', keywords: ['领英', '职场'], domains: ['linkedin.com'] },

  // 购物
  { id: 'amazon', title: 'Amazon', url: 'https://www.amazon.com', category: 'shopping', keywords: ['亚马逊'], domains: ['amazon.com'] },
  { id: 'taobao', title: '淘宝', url: 'https://www.taobao.com', category: 'shopping', keywords: ['taobao', '阿里'], domains: ['taobao.com'], si: 'taobao' },
  { id: 'tmall', title: '天猫', url: 'https://www.tmall.com', category: 'shopping', keywords: ['tmall', '阿里'], domains: ['tmall.com'] },
  { id: 'jd', title: '京东', url: 'https://www.jd.com', category: 'shopping', keywords: ['jd', 'jingdong'], domains: ['jd.com'] },
  { id: 'pinduoduo', title: '拼多多', url: 'https://mobile.yangkeduo.com', category: 'shopping', keywords: ['pdd'], domains: ['pinduoduo.com', 'yangkeduo.com'] },
  { id: 'steam', title: 'Steam', url: 'https://store.steampowered.com', category: 'shopping', keywords: ['游戏', 'game'], domains: ['steampowered.com', 'steamcommunity.com'], si: 'steam' },

  // 效率办公
  { id: 'gmail', title: 'Gmail', url: 'https://mail.google.com', category: 'work', keywords: ['邮箱', 'mail', 'email'], domains: ['mail.google.com', 'gmail.com'], si: 'gmail' },
  { id: 'outlook', title: 'Outlook', url: 'https://outlook.live.com', category: 'work', keywords: ['邮箱', 'mail', 'microsoft'], domains: ['outlook.live.com', 'outlook.office.com', 'outlook.com'] },
  { id: 'google-drive', title: 'Google Drive', url: 'https://drive.google.com', category: 'work', keywords: ['网盘', '云盘'], domains: ['drive.google.com'], si: 'googledrive' },
  { id: 'google-calendar', title: 'Google 日历', url: 'https://calendar.google.com', category: 'work', keywords: ['calendar', '日程'], domains: ['calendar.google.com'], si: 'googlecalendar' },
  { id: 'notion', title: 'Notion', url: 'https://www.notion.so', category: 'work', keywords: ['笔记', '文档'], domains: ['notion.so'], si: 'notion' },
  { id: 'feishu', title: '飞书', url: 'https://www.feishu.cn', category: 'work', keywords: ['lark', '字节', '文档'], domains: ['feishu.cn', 'larksuite.com'] },
  { id: 'yuque', title: '语雀', url: 'https://www.yuque.com', category: 'work', keywords: ['笔记', '文档'], domains: ['yuque.com'] },
  { id: 'trello', title: 'Trello', url: 'https://trello.com', category: 'work', keywords: ['看板', '待办'], domains: ['trello.com'], si: 'trello' },
  { id: 'dropbox', title: 'Dropbox', url: 'https://www.dropbox.com', category: 'work', keywords: ['网盘'], domains: ['dropbox.com'], si: 'dropbox' },
  { id: 'slack', title: 'Slack', url: 'https://app.slack.com', category: 'work', keywords: ['聊天', '团队'], domains: ['slack.com'] },
  { id: 'zoom', title: 'Zoom', url: 'https://zoom.us', category: 'work', keywords: ['会议', 'meeting'], domains: ['zoom.us'], si: 'zoom' },

  // 设计
  { id: 'figma', title: 'Figma', url: 'https://www.figma.com', category: 'design', keywords: ['设计', 'ui'], domains: ['figma.com'], si: 'figma' },
  { id: 'canva', title: 'Canva', url: 'https://www.canva.com', category: 'design', keywords: ['可画', '设计'], domains: ['canva.com'] },
  { id: 'dribbble', title: 'Dribbble', url: 'https://dribbble.com', category: 'design', keywords: ['灵感', '设计'], domains: ['dribbble.com'], si: 'dribbble' },
  { id: 'behance', title: 'Behance', url: 'https://www.behance.net', category: 'design', keywords: ['作品集', '设计'], domains: ['behance.net'], si: 'behance' },
  { id: 'unsplash', title: 'Unsplash', url: 'https://unsplash.com', category: 'design', keywords: ['图片', '壁纸', 'photo'], domains: ['unsplash.com'], si: 'unsplash' },
  { id: 'pinterest', title: 'Pinterest', url: 'https://www.pinterest.com', category: 'design', keywords: ['灵感', '图片'], domains: ['pinterest.com'], si: 'pinterest' },

  // 学习
  { id: 'coursera', title: 'Coursera', url: 'https://www.coursera.org', category: 'learn', keywords: ['课程', 'mooc'], domains: ['coursera.org'], si: 'coursera' },
  { id: 'udemy', title: 'Udemy', url: 'https://www.udemy.com', category: 'learn', keywords: ['课程'], domains: ['udemy.com'], si: 'udemy' },
  { id: 'arxiv', title: 'arXiv', url: 'https://arxiv.org', category: 'learn', keywords: ['论文', 'paper'], domains: ['arxiv.org'], si: 'arxiv' },
  { id: 'google-scholar', title: 'Google 学术', url: 'https://scholar.google.com', category: 'learn', keywords: ['scholar', '论文', 'paper'], domains: ['scholar.google.com'], si: 'googlescholar' },

  // 工具
  { id: 'google-translate', title: 'Google 翻译', url: 'https://translate.google.com', category: 'tools', keywords: ['translate', '翻译'], domains: ['translate.google.com'], si: 'googletranslate' },
  { id: 'deepl', title: 'DeepL', url: 'https://www.deepl.com/translator', category: 'tools', keywords: ['翻译', 'translate'], domains: ['deepl.com'], si: 'deepl' },
  { id: 'google-maps', title: 'Google 地图', url: 'https://maps.google.com', category: 'tools', keywords: ['maps', '地图'], domains: ['maps.google.com'], si: 'googlemaps' },
  { id: 'amap', title: '高德地图', url: 'https://www.amap.com', category: 'tools', keywords: ['amap', '地图'], domains: ['amap.com'] },

  // 资讯
  { id: 'hackernews', title: 'Hacker News', url: 'https://news.ycombinator.com', category: 'news', keywords: ['hn', 'ycombinator'], domains: ['news.ycombinator.com'], si: 'ycombinator' },
  { id: 'producthunt', title: 'Product Hunt', url: 'https://www.producthunt.com', category: 'news', keywords: ['ph', '新产品'], domains: ['producthunt.com'], si: 'producthunt' },
  { id: 'medium', title: 'Medium', url: 'https://medium.com', category: 'news', keywords: ['博客', '文章'], domains: ['medium.com'], si: 'medium' },
  { id: '36kr', title: '36氪', url: 'https://36kr.com', category: 'news', keywords: ['创投', '科技'], domains: ['36kr.com'] },
  { id: 'sspai', title: '少数派', url: 'https://sspai.com', category: 'news', keywords: ['效率', '数码'], domains: ['sspai.com'] },
]

/** 预设 id 到预设的映射 */
export const PRESET_BY_ID: Record<string, SitePreset> = Object.fromEntries(
  SITE_PRESETS.map((p) => [p.id, p]),
)
