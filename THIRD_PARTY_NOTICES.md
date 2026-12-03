# 第三方资源说明

项目原创代码采用 MIT 许可。第三方代码、字体和品牌资源分别遵循其原始许可；本项目的 MIT 许可不授予第三方商标权。

## 依赖

依赖及准确版本记录在 `package.json` 和 `pnpm-lock.yaml`。React、GridStack、Zustand、Zod 等依赖的原始许可随对应包提供，分发时应保留所需声明。

## 字体

项目通过 Fontsource 打包 Outfit 与 IBM Plex Mono，均采用 SIL Open Font License 1.1。以下文件保留字体包的原始版权与许可文本：

- [Outfit 许可](docs/licenses/outfit.txt)
- [IBM Plex Mono 许可](docs/licenses/ibm-plex-mono.txt)

## 图标与品牌

部分网站 SVG 图标来自 Simple Icons，其图标集合采用 CC0，原始声明见 [Simple Icons 许可](docs/licenses/simple-icons.txt)。品牌名称和图标仍可能受到商标及品牌使用规范限制。

`src/public/preset-icons/` 中的 PNG 为第三方网站 favicon，由资源生成脚本获取并随扩展打包，仅用于识别相应站点。各站点来源可通过 `src/presets/sites.ts` 中的域名和预设 ID 对应；这些图片不属于本项目原创 MIT 授权范围。更新或再分发相关品牌资源时，应检查权利人的使用要求。

扩展自身图标由 `scripts/gen-app-icons.ts` 生成。
