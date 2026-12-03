# 开发指南

开发环境使用 Node.js 22.19+（22.x）与 pnpm 12.14.0。运行命令前先克隆仓库并进入项目目录。

## 开发

```bash
pnpm install --frozen-lockfile
pnpm dev            # 启动 Chrome 开发模式（热更新）
pnpm compile        # 类型检查
pnpm test           # 单元测试
pnpm build          # 构建到 .output/chrome-mv3
pnpm exec playwright-core install chromium  # 首次运行浏览器检查前安装
pnpm e2e            # 把构建好的扩展装进 Chromium，用真实鼠标验证拖动 / 右键菜单 / 缩放（需先 pnpm build）
pnpm perf           # 40 个组件上的拖动手感：帧间隔、跟手延迟、占位符跳动、主线程耗时（--count 120 压测，--css "<样式>" 做 A/B，--trace 看渲染进程 / GPU 耗时，--headed 用真实窗口）
```

加载构建结果：打开 `chrome://extensions` → 开启「开发者模式」→「加载已解压的扩展程序」→ 选择 `.output/chrome-mv3`。

**开发时测试同步**：`pnpm dev` 默认每次启动都是全新的临时浏览器配置，同步凭据每次都要重填。若需保留测试数据，可在项目根目录创建以下 `web-ext.config.ts`，固定使用 `.wxt/chrome-data`。配置文件和浏览器数据目录均被 `.gitignore` 忽略，不随仓库分发；Token 只需在「设置 → 数据同步」里填写一次：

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
  widgets/          link / linkGroup / clock / todo / search / rss / weather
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

## 浏览器验证与打包

`pnpm dev:edge` 启动 Edge 开发模式，`pnpm build:edge` 输出到 `.output/edge-mv3`。Chrome 与 Edge 均通过扩展管理页加载对应的构建目录。

E2E 和性能脚本使用 Playwright 安装的 Chromium，自动按当前系统解析浏览器路径；无图形环境运行前需安装相应系统依赖。E2E 使用临时浏览器配置，截图写到系统临时目录 `homepage-e2e/`。性能脚本支持 `--count 120`、`--headed`、`--trace` 和 `--css` 参数。实际扩展兼容性仍需在 Chrome / Edge 中手动检查。

`pnpm zip` 生成供本地分发的压缩包。GitHub Actions 在 push 和 pull request 时执行类型检查、单元测试及 Chrome / Edge 构建；E2E 在本地单独运行。

## 修改与验证

提交前执行 `pnpm compile`、`pnpm test`、`pnpm build`、`pnpm build:edge`。修改交互后运行 `pnpm e2e`；修改拖动布局时使用 `pnpm perf` 比较结果。新增功能或修复缺陷时补充覆盖实际行为的测试。

AI 提示词从 `docs/ai-import/` 构建时内联，不应移动或删除。更新导入格式后运行 `pnpm gen:schema` 并提交中英文 Schema；新增文案需同步英文词典。新增外部请求、权限或数据处理行为时同步更新[隐私与权限说明](privacy.md)。
