# Homepage 新标签页

本地优先的 Chrome / Edge 新标签页扩展，基于 React、TypeScript 和 Manifest V3。通过页面、链接看板和组件整理常用内容，支持从 Homely 与浏览器书签迁移。

## 功能

- 多页面看板，支持整齐排列、自由摆放、拖动与缩放。
- 单链接、链接组、时钟、待办、搜索、RSS 和天气组件。
- 常用网站与订阅源预设，全局链接搜索及操作撤销。
- Homely JSON、书签 HTML 和 AI 友好格式导入；完整备份与书签导出。
- 可选 GitHub Gist、WebDAV 或本地文件同步，支持端到端加密。
- 简体中文与英文界面，支持主题和自定义背景。

## 本地安装

需要 Node.js 22.19+（22.x）和 pnpm 12.14.0。克隆仓库并进入目录后运行：

```bash
pnpm install --frozen-lockfile
pnpm build
```

在 Chrome 打开 `chrome://extensions`，启用「开发者模式」，点击「加载已解压的扩展程序」，选择 `.output/chrome-mv3`。新建标签页即可使用。

Edge 用户运行 `pnpm build:edge`，在 `edge://extensions` 加载 `.output/edge-mv3`。

## 开发

```bash
pnpm dev          # Chrome 开发模式
pnpm compile      # 类型检查
pnpm test         # 单元测试
pnpm build        # Chrome 生产构建
pnpm build:edge   # Edge 生产构建
```

详细环境配置、浏览器测试与脚本说明见[开发指南](docs/development.md)。

## 文档

- [使用指南](docs/usage.md)：组件、布局、导入导出、同步与已知限制。
- [隐私与权限说明](docs/privacy.md)：本地存储、外部请求与权限用途。
- [AI 导入格式](docs/ai-import/field-guide.md)、[JSON Schema](docs/ai-import/schema.v1.json) 与[英文说明](docs/ai-import/en/field-guide.md)。
- [贡献指南](CONTRIBUTING.md)与[第三方资源说明](THIRD_PARTY_NOTICES.md)。

数据默认保存在本机；天气、RSS、自定义远程图标及已开启的同步功能会访问对应服务。同步凭据不会进入备份或同步快照。完整备份包含用户配置和内容，分享前请检查敏感信息。

## 已知限制

目前支持 Chrome / Edge，未验证 Firefox；本地文件同步在浏览器重启后需要重新授权。背景图片只保存在本机，多设备需要分别设置；旧版扩展可能无法读取新数据格式，多设备应一起升级。详细限制见[使用指南](docs/usage.md#已知限制)。

## 许可

项目原创代码采用 [MIT License](LICENSE)。第三方品牌图标、字体及依赖的许可见[第三方资源说明](THIRD_PARTY_NOTICES.md)。
