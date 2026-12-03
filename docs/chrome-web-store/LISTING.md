# Chrome Web Store 上架文案

把下面内容粘贴到 [Developer Dashboard](https://chrome.google.com/webstore/devconsole) 对应字段。隐私政策 URL 见文末。

## Store Listing

### 名称

- English: `Homepage New Tab`
- 中文（简体）: `Homepage 新标签页`

### 简短说明

来自扩展包 `_locales`（上传 zip 后自动带上）：

- EN: `Local-first new tab: links & widgets, AI-friendly import, sync to your own Gist / WebDAV / file.`
- ZH: `本地优先的新标签页：链接导航、常用网站快速添加、AI 友好的数据导入，数据可同步到自己的 Gist / WebDAV / 本地文件`

### 详细描述 · English

```
Homepage New Tab is a local-first replacement for Chrome’s new tab page.

Build multi-page boards with links, link groups, clock, todos, search, RSS, and weather. Drag tiles on a phone-home-screen-style grid, switch between tidy packing and free placement, and undo most edits instantly.

Highlights:
• Popular-site presets and favicons for quick setup
• Import from Homely, browser bookmarks, or an AI-friendly JSON format
• Export full backups, AI-friendly documents, or bookmarks HTML
• Optional sync to your own private GitHub Gist, WebDAV folder, or local file — with optional end-to-end encryption
• Chinese and English UI

Your boards stay on your device by default. Sync credentials never leave the machine, and the extension does not include ads or analytics.
```

### 详细描述 · 中文（简体）

```
Homepage 新标签页是一款本地优先的 Chrome 新标签页扩展。

用多页面看板管理链接与组件：单链接、链接组、时钟、待办、搜索框、RSS、天气。格子布局可拖动排布，支持整齐排列 / 自由摆放，多数操作可一键撤销。

主要能力：
• 内置常用网站与图标，快速搭建
• 支持从 Homely、浏览器书签或 AI 友好的 JSON 格式导入
• 可导出完整备份、AI 友好文档或书签 HTML
• 可选同步到你自己的私有 GitHub Gist、WebDAV 或本地文件，并支持端到端加密
• 界面支持简体中文与英文

默认数据只保存在本机；同步凭据不会离开设备；不含广告与分析埋点。
```

### 分类建议

Primary category: **Productivity**  
（若可选 Secondary：Accessibility / Tools 可不填）

### 图形素材

| 素材 | 规格 | 说明 |
| --- | --- | --- |
| Store icon | 128×128 PNG | [`store-icon-128.png`](./store-icon-128.png)（96×96 内容 + 16px 透明边距，符合商店规范；`pnpm gen:icons:app` 可重生成） |
| Screenshots | 1280×800，最多 5 张 | 已生成：[`screenshots/`](./screenshots/)，`pnpm store:shots` 可重拍 |
| Small promo（可选） | 440×280 | 提高推荐位曝光 |
| Marquee（可选） | 1400×560 | 同上 |

截图建议用真实数据填满看板，避免空白；中英文可分别上传 localized screenshots。

### 相关链接

- Homepage / Support: `https://github.com/Note-rc/Homepage`
- Privacy policy: 见下方「隐私政策 URL」

---

## Privacy 页

### Single purpose

```
Provide a local-first customizable new tab page with link boards and related widgets (clock, todos, search, RSS, weather), plus optional import/export and user-controlled sync.
```

中文备忘（商店该字段通常填英文即可）：

```
提供本地优先、可自定义的新标签页：链接看板及相关组件（时钟、待办、搜索、RSS、天气），并支持可选的导入/导出与用户自控同步。
```

### Remote code

选择：**No, I am not using remote code.**

### Permission justifications

**storage**

```
Stores pages, widgets, settings, language preference, and related local state so the new tab board persists across sessions and stays in sync across open new-tab pages.
```

**unlimitedStorage**

```
Board data, cached feeds/weather, and optional background images can exceed Chrome’s default 10MB chrome.storage quota; unlimitedStorage keeps local-first storage reliable.
```

**favicon**

```
Displays link icons from Chrome’s local favicon cache without sending page URLs to a third-party icon service.
```

**alarms**

```
Schedules periodic background sync so updates from the user’s chosen Gist/WebDAV/file destination can be pulled without keeping a visible page open.
```

**geolocation**

```
Used only by the optional weather widget to resolve the device’s city for forecasts. Chrome does not allow geolocation as an optional permission; the extension does not request location until weather features need it, and users can set a city manually instead.
```

**bookmarks**（optional）

```
Requested only when the user explicitly imports bookmarks from Chrome. Users can also import a bookmarks HTML file without this permission.
```

**Host permission: optional `https://*/*` and `http://*/*`**

```
Declared as optional only. At runtime the extension requests access for specific origins the user chooses — RSS feed hosts and WebDAV server origins — not blanket access to the entire web up front.
```

### Data usage 勾选建议

按真实行为勾选（以 Dashboard 当前选项为准，含义对齐即可）：

- 会处理：Personally identifiable information？**一般勾选 Location**（天气可选定位 / IP 大致定位）
- User activity / website content：若有「Web history」类选项通常**不勾**；若有与「用户保存的链接/看板内容」相关的项，按文案判断——数据在本机或用户自选同步目标，扩展作者不收集
- Authentication information：Token/密码只存本机；若选项指「扩展开发者收集账号」则**不勾**
- 认证声明：勾选「不以禁止方式出售/转移用户数据」「不用于与单一用途无关的目的」等合规项

务必与隐私政策一致：**默认本机；可选同步到用户自有存储；天气/RSS 才访问第三方。**

---

## Distribution

- Visibility: **Public**（或先 Unlisted 自测）
- Pricing: Free
- Regions: 默认全部，或按需勾选

---

## Test instructions（给审核员）

```
1. Install the extension and open a new tab. You should see the Homepage board.
2. Click “Add” to place a preset site link or a clock/todo widget; drag tiles to rearrange.
3. Optional — Weather: add a Weather widget. Allow location, or open widget settings and pick a city manually. Forecast uses Open-Meteo.
4. Optional — RSS: add an RSS widget and pick a preset feed. Chrome will prompt for host permission for that feed’s origin only.
5. Optional — Bookmarks import: Import → Browser bookmarks → grant bookmarks permission when prompted (or import an HTML bookmarks file on the File/Paste tab instead).
6. Optional — Sync: Settings → Sync. You may skip live sync testing; no developer-operated server is required. If needed, use a throwaway GitHub token with the gist scope only.
7. Language: Settings → Language → switch between Chinese and English.

No account is required for core features. The extension does not execute remote code and does not include analytics.
```

---

## 隐私政策 URL

仓库内文件：[`privacy-policy.html`](./privacy-policy.html)

发布前任选一种可公网访问的方式，把最终 URL 填进 Privacy 页：

1. **GitHub Pages**（推荐）  
   开启 Pages 后指向 `/docs`，则 URL 形如：  
   `https://note-rc.github.io/Homepage/chrome-web-store/privacy-policy.html`
2. **临时可用**：把该 HTML 放到任意静态托管；或先用 raw 链接（部分审核更偏好正常网页而非 raw）：  
   `https://raw.githubusercontent.com/Note-rc/Homepage/main/docs/chrome-web-store/privacy-policy.html`

把选定的最终 URL 记在这里，避免提交时填错：

```
Privacy policy URL: ________________________________
```

---

## 上传包

```bash
pnpm zip
```

上传 `.output/homepage-newtab-0.1.0-chrome.zip`。
