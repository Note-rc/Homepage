文档结构：

- `format`：固定为 `"homepage-import/v1"`。
- `meta`：可选，`{ "source": "来源名称", "note": "备注" }`，不影响导入结果。
- `pages`：页面列表，每个页面是新标签页上的一个标签页，包含 `title` 和 `widgets`。

`widgets` 按数组顺序自动排布，不需要也不要写坐标、id 或时间戳。组件类型：

- `link`：单个网站，显示成一个图标磁贴。必填 `title`、`url`。
- `linkGroup`：带标题的链接列表。必填 `title`、`items`。`items` 里可以放：
  - `link`：一个链接。
  - `folder`：下拉文件夹，必填 `title`、`children`，`children` 里只能放 `link` 和 `heading`，不能再嵌套 `folder`。
  - `heading`：分隔标题，只有 `title`，没有链接。
- `rss`：RSS / Atom 订阅，显示订阅源的最新文章。必填 `title`、`url`（订阅地址，不是网站首页）。知乎、哔哩哔哩没有官方 RSS，可以填它们的公开接口：知乎热榜 `https://api.zhihu.com/topstory/hot-lists/total?limit=50`、知乎日报 `https://news-at.zhihu.com/api/4/news/latest`、B 站热门 `https://api.bilibili.com/x/web-interface/popular?ps=30&pn=1`、B 站热搜 `https://api.bilibili.com/x/web-interface/search/square?limit=30`。
- `clock`、`todo`、`search`、`weather`：内置组件（时钟、待办、搜索框、天气），只写 `type`，不需要其他字段。如果原数据里已经有这些组件，原样保留。

链接（`link`）的可选字段：

- `icon`：默认 `auto`（按域名匹配常用网站 logo，没有就用网站 favicon），一般不需要写。其他写法：`emoji:📦`、`text:GH`（1 到 2 个字符）、`url:https://.../logo.png`。
- `color`：强调色，十六进制（如 `#4f46e5`）或 `primary`、`success`、`danger`、`warning`、`info`、`light`、`dark`。
- `openInNewTab`：是否在新标签页打开，默认 `false`。
- `tags`：标签数组，仅用于搜索，可用来保留原来的分组信息。
- `size`：只对页面上独立的 `link` 生效，`"S"`（默认，1×1 小磁贴）、`"M"`（2×1 横条）或 `"L"`（2×2 大磁贴）。
