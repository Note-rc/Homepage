# Homepage 新标签页

本地优先的浏览器新标签页扩展（Chrome / Edge，Manifest V3）。参考 TabHub 的"组件看板"，并兼容从 Homely 迁移。

- 页面（多标签）+ 手机桌面式的"格子"看板（12 列，每格约 100×88，基于 [gridstack](https://github.com/gridstack/gridstack.js)）：平时就能直接拖动，被拖组件直接跟随鼠标，靠近屏幕边缘时页面自动滚动；单链接有小 1×1 / 中 2×1 / 大 2×2 三档，其他组件有一行 / 两行 / 多行的尺寸预设，编辑模式下还能拖右下角自由缩放
- 两种布局方式（设置里或空白处右键切换）：**整齐排列**（默认，每行靠左、空位自动补上，拖到哪里就插到哪里；一行**不需要排满**，直接拖到下面的空白处就是新的一行，上一行有空位也不会被下一行补上）、**自由摆放**（保留空隙、不允许重叠）
- 右键菜单：单链接 / 链接组 / 链接组内的每条链接 / 时钟 / 待办 / 搜索框 / 页面标签 / 空白处都有，包含编辑、改大小、删除、调整布局等
- 链接与链接组：右键单链接 →「加入链接组」；链接组里的链接右键 →「移出为单链接」；编辑模式下点选单链接，底部操作栏可以「合并为新链接组 / 加入已有链接组 / 移到页面 / 删除」
- 删除、展开、合并、移动页面、加入 / 移出链接组都**不再弹确认框**，而是直接执行并在底部提示「撤销」（停留 6 秒），也可以按 ⌘/Ctrl + Z，最多回退 30 步；撤销记录只在当前页面里保留，刷新后清空。删除页面、导入时选择「替换」、恢复备份这类影响整体的操作仍然需要确认
- 组件：**单链接**、**链接组**（含文件夹、分隔标题）、时钟、待办、搜索框、**RSS 订阅**、**天气**
- 「添加」面板内置约 85 个常用网站和 logo，一键添加为单链接，或多选合并成链接组；「RSS 订阅」页内置 39 个常用订阅源（科技、开发者、新闻、社区与视频、产品与设计，含知乎热榜 / 日报、B 站热门 / 热搜），也可以填写任意订阅地址或网站首页（会自动查找它的订阅地址）
- 右键组件可以「移动到页面」：把它整体移到另一个页面，大小不变，放在目标页面的第一个空位
- 搜索面板（⌘/Ctrl + K）：搜索所有已保存的链接
- 导入：Homely Links JSON、浏览器书签（HTML 或直接读取）、`homepage-import/v1` 文档、AI 导入助手
- 导出：完整备份、AI 友好格式、书签 HTML
- 数据同步：不需要自己的服务器，可选 GitHub Gist / WebDAV / 本地文件，支持端到端加密
- 中英双语：界面、扩展名称与描述、AI 导入提示词都有简体中文和英文两个版本；「设置 → 语言」可选「跟随浏览器」（浏览器是中文就用中文，否则用英文）/ 简体中文 / English，切换后立即生效，其他已打开的新标签页也会同步切换

## 开发

```bash
pnpm install
pnpm dev            # 启动 Chrome 开发模式（热更新）
pnpm compile        # 类型检查
pnpm test           # 单元测试
pnpm build          # 构建到 .output/chrome-mv3
pnpm e2e            # 把构建好的扩展装进 Chromium，用真实鼠标验证拖动 / 右键菜单 / 缩放（需先 pnpm build）
pnpm perf           # 40 个组件上的拖动手感：帧间隔、跟手延迟、占位符跳动、主线程耗时（--count 120 压测，--css "<样式>" 做 A/B，--trace 看渲染进程 / GPU 耗时，--headed 用真实窗口）
```

加载构建结果：打开 `chrome://extensions` → 开启「开发者模式」→「加载已解压的扩展程序」→ 选择 `.output/chrome-mv3`。

**开发时测试同步**：`pnpm dev` 默认每次启动都是全新的临时浏览器配置，同步凭据每次都要重填。项目根目录的 `web-ext.config.ts` 把它改成固定使用 `.wxt/chrome-data`（已被 `.gitignore` 忽略），Token 只需在「设置 → 数据同步」里填一次。如果换了机器，新建同样的文件即可：

```ts
import { resolve } from 'node:path'
import { defineWebExtConfig } from 'wxt'

export default defineWebExtConfig({
  chromiumProfile: resolve('.wxt/chrome-data'),
  keepProfileChanges: true,
})
```

- 测试请用**专门的测试 Gist / WebDAV 目录**，Token 只勾 `gist` 权限，不要指向真实数据：开发时改同步、墓碑清理这类逻辑，有可能把云端数据写坏
- 想测试"全新设备第一次同步"：删除 `.wxt/chrome-data` 再 `pnpm dev`，然后重新填写测试用的凭据
- 凭据不要写进源码或 `.env` 再通过 `import.meta.env` 引用：Vite 会在构建时把它内联进产物，最后打进发布包

其他脚本：

- `pnpm gen:schema`：由 `src/types/import.ts` 的 zod 定义重新生成 `docs/ai-import/schema.v1.json`，同时生成英文版 `docs/ai-import/en/schema.v1.json`（字段描述的英文翻译在 `scripts/gen-schema.ts` 的 `DESCRIPTIONS_EN` 里，新增字段后没有对应翻译会直接报错）
- `pnpm gen:icons:app`：重新生成扩展自己的图标 `src/public/icon/{16,32,48,96,128}.png`（纯脚本绘制，不依赖图像库；WXT 会自动写进 manifest 的 `icons`）
- `pnpm gen:icons`：重新生成常用网站 logo（simple-icons 的 SVG 路径，没有的站点下载 favicon 到 `src/public/preset-icons/`）

## 数据与同步

默认所有数据只保存在本机（`chrome.storage.local`）。在「设置 → 数据同步」里开启同步后，页面与组件的快照会放到你自己选的位置：

| 方式 | 说明 |
| --- | --- |
| GitHub Gist | 私有 Gist + 只勾选 `gist` 权限的 Token，自带版本历史；第二台设备填同一个 Token 会自动找到已有 Gist |
| WebDAV | 坚果云、群晖、NextCloud 等；目录需事先建好；首次保存时会请求该域名的访问权限 |
| 本地文件 | 把文件放在 iCloud / Dropbox / 坚果云的同步文件夹里；仅 Chromium；浏览器重启后需点一次「重新授权」 |

- 多台设备按页面、组件为单位取最新修改（后写的优先），删除用墓碑表示，不会因为另一台设备"复活"
- 可选 AES-GCM + PBKDF2 端到端加密，云端只看到密文；口令丢失无法找回
- Token、WebDAV 密码、背景图片只保存在本机，不进快照、不进导出

## RSS 与天气

**RSS 订阅**：扩展页面直接读取订阅源，不经过任何中转服务器。读取第三方网站需要该网站的访问权限，添加订阅时按域名申请（和 WebDAV 一样，只申请用到的域名）；在新设备上同步到订阅组件后，组件里会显示「授权访问」按钮。文章列表缓存在本机（不进同步快照、不进导出），打开新标签页先显示缓存，过期后后台更新；默认每 30 分钟刷新，右键可「立即刷新」。预设里只收录官方或长期稳定的公开订阅源，不依赖 RSSHub 之类的公共转换服务；需要的话把自己部署的 RSSHub 地址当作自定义订阅填进去即可。

知乎、哔哩哔哩没有官方 RSS，「社区与视频」里的 4 个预设读取的是它们网页端使用的公开 JSON 接口（`api.zhihu.com` 热榜、`news-at.zhihu.com` 日报、`api.bilibili.com` 热门和热搜），由 `src/lib/feed.ts` 按返回结构转换成文章列表，所以填写这些接口地址作为自定义订阅也可以。这些接口不是官方承诺稳定的，改版后可能失效；B 站的排行榜、UP 主投稿等接口有风控，不收录。

**天气**：使用 [Open-Meteo](https://open-meteo.com/)（免费、无需 API Key、允许浏览器直接访问）。位置按下面的顺序确定：

1. 设置里手动指定了城市：直接用它（城市搜索用 Open-Meteo 的 Geocoding API）；
2. 否则用浏览器的设备定位（`navigator.geolocation`，坐标转城市名用 BigDataCloud 的免费反向地理编码接口）；
3. 设备定位被拒绝或失败（macOS 上没有给浏览器开系统定位权限、Chrome 的定位服务在部分网络环境下不可用等）时，按网络 IP 大致定位，组件上会标注「IP 定位」，失败原因在组件悬停提示和设置里都能看到。

IP 定位怎么应对 VPN：设备定位不受 VPN 影响；但 IP 定位看到的是网络出口，国外的 IP 服务在开着 VPN 时只能看到 VPN 出口（比如定位到盐湖城）。所以**系统时区在中国**时，先问国内的 [ipip.net](https://myip.ipip.net/json)（返回国家 / 省 / 市，再用 Open-Meteo 城市搜索换算成坐标）——分流模式的 VPN 下国内网站是直连的，能看到真实所在地；结果不在中国或服务不可用时才用国际服务（BigDataCloud，备用 ipwho.is）。系统时区不在中国时不会请求 ipip.net。如果 VPN 是全局模式（国内网站也走 VPN），任何 IP 服务都只能看到 VPN 出口，此时组件会提示「可能开了 VPN」，请在设置里改用「指定城市」。

设备位置、天气数据只缓存在本机，不会写进同步快照。要换天气服务，只需要改 `src/lib/weather.ts` 里的 `forecastUrl` 和 `parseForecast`。

## 导入与 AI

`homepage-import/v1` 是专门为"让 AI 转换"设计的数据格式：没有坐标和 id，应用自动排布。

- 「导入数据 → AI 导入助手」可以选择整理方式（保持原结构 / 全部链接展开 / 每个分组一页 / 按主题重新归类 / 仅清洗去重），一键复制完整提示词，把 AI 返回的 JSON 粘贴回来即可校验并导入；有错误时可以复制错误信息发回给 AI 修正
- 字段说明：[`docs/ai-import/field-guide.md`](docs/ai-import/field-guide.md)
- JSON Schema：[`docs/ai-import/schema.v1.json`](docs/ai-import/schema.v1.json)
- 示例：[`docs/ai-import/examples/`](docs/ai-import/examples/)（Homely 原始数据，以及三种整理结果）

提示词模板由 `docs/ai-import/*.md` 在构建时内联，文档与应用内的提示词始终一致。英文界面使用 `docs/ai-import/en/` 下的同名文件（提示词、字段说明、Schema、示例），提示词语言跟随界面语言，切换语言后会自动重新生成。

## 多语言

不依赖第三方 i18n 库，翻译以**中文原文作为 key**，中文是默认语言（`t('保存')` 在中文下直接返回原文），英文放在 `src/i18n/en.ts`：

```ts
t('保存')                                  // 模块里直接用（store、lib 等非组件代码）
const t = useT()                          // 组件里用，切换语言会自动重新渲染
t('已添加 {title}', { title: 'GitHub' })   // 占位符用 {name}，参数类型由 key 推导
{ value: 30, label: msg('每 30 分钟') }   // 模块级常量里只用 msg 标记 key，渲染时再用 t(label) 翻译
<Rich text={t('解析出 <b>{count}</b> 个页面', { count })} />  // 译文里需要 <b> / <code> 时用 Rich 渲染
```

- 新增或修改界面文案：写中文 key，然后在 `src/i18n/en.ts` 里补英文。key 没有英文、占位符名对不上都会在 `pnpm compile` 时报错；`tests/i18n.test.ts` 还会检查词典里没有多余的 key、英文里没有残留中文、`<b>` / `<code>` 成对
- 需要单复数的英文用函数写法，例如 `'已添加 {count} 个站点': (p) => \`Added ${p.count} ${plural(p.count, 'site', 'sites')}\``
- key 里不要出现字面的 `{ ... }`（会被当成占位符，类型推导会出错），需要时作为参数传入
- 语言偏好（`auto` / `zh` / `en`）存在 `chrome.storage.local` 的 `local:language`，后台同步脚本和每个新标签页都会在启动时读取；日期、数字格式和天气 / 定位接口的语言参数也跟随界面语言
- 常用网站、RSS 预设的英文名称、介绍、分类在 `src/presets/localized.ts`（按预设 id 对应，搜索时中英文名称都能搜到）
- 扩展名称和描述用 Chrome 的 `_locales`（`src/public/_locales/{en,zh_CN}/messages.json`），manifest 里是 `__MSG_extName__`，默认语言 `en`
- 用户自己写的数据（页面名、链接标题、待办内容等）不会被翻译；只有新建时的默认值（如默认页面名「首页」/ Home）按当时的语言生成

## 目录结构

```
src/
  entrypoints/      newtab（页面）、background（后台同步）
  components/       基础组件 basic/、对话框、导入 import/、同步 sync/
  widgets/          link / linkGroup / clock / todo / search
  store/            zustand 状态（防抖落盘、跨标签页同步）
  storage/          chrome.storage 与 IndexedDB 封装
  importers/        Homely、书签、import 文档解析与写入、AI 提示词
  exporters/        备份、AI 友好格式、书签 HTML
  sync/             引擎、合并、加密、Gist / WebDAV / 文件 Provider
  presets/          常用网站目录与 logo、RSS 预设；localized.ts 是它们的英文名称
  i18n/             t / useT / 语言偏好；en.ts 是英文词典
  types/            内部数据模型 data.ts、导入文档 import.ts
tests/              vitest 单元测试
```

## 发布到 Chrome Web Store

上架文案、权限理由、审核说明与隐私政策见 [`docs/chrome-web-store/`](docs/chrome-web-store/)：

- 清单：[`CHECKLIST.md`](docs/chrome-web-store/CHECKLIST.md)
- 粘贴用文案：[`LISTING.md`](docs/chrome-web-store/LISTING.md)
- 隐私政策页：[`privacy-policy.html`](docs/chrome-web-store/privacy-policy.html)（需挂到公网 URL 后再填进商店 Privacy 页）

```bash
pnpm zip          # 生成可上传的 zip（需先能成功 pnpm build）
pnpm store:shots  # 重拍商店截图到 docs/chrome-web-store/screenshots/（需先 build）
```

## 已知限制

- 数据结构版本升到 2（格子布局），旧版本的数据在读取、同步拉取、恢复备份时会自动按一半缩放迁移；已经升级过的设备再拉取旧版本设备的数据也会自动迁移，但旧版本扩展读不了新数据，多设备请一起升级
- 新增了 RSS、天气两种组件，旧版本扩展读不了含这两种组件的数据，多设备请一起升级；天气组件需要 `geolocation` 权限（Chrome 不允许把它设为可选权限），升级后浏览器可能要求重新确认
- 界面只有简体中文和英文两种；繁体中文的浏览器在「跟随浏览器」下会显示简体中文
- 英文 RSS 预设的介绍文字、AI 导入的英文 Schema 描述是手工翻译的，改动中文原文后需要同步更新英文
- 背景图片只存在本机，换设备需要重新上传
