# 贡献指南

欢迎通过 Issue 报告问题、讨论功能，或通过 Pull Request 提交改进。较大的功能和架构调整请先在 Issue 说明使用场景与方案。

## 开发与验证

环境安装、目录结构和脚本见[开发指南](docs/development.md)。提交前运行：

```bash
pnpm compile
pnpm test
pnpm build
pnpm build:edge
```

修复缺陷请添加能复现问题的回归测试；涉及交互时运行 `pnpm e2e` 并说明 Chrome / Edge 的手动验证结果。使用独立测试数据，不要让测试同步连接到日常使用的 Gist 或 WebDAV 文件。

新增界面文案时补充英文词典；调整导入格式时更新中英文 Schema 与示例；变更用户行为、权限或外部请求时同步更新相关文档。

## Issue 与 Pull Request

问题报告请包含复现步骤、预期行为、实际结果、操作系统、浏览器与扩展版本。PR 请说明具体问题、修改后的行为及已执行的验证；截图仅在有助于解释界面变化时提供。

不要上传 Token、密码、浏览器配置目录或包含私人链接的原始备份。提交日志、截图和测试样例前先脱敏。

原创代码采用 [MIT License](LICENSE)。引入依赖、字体、图标等资源时，记录来源与许可并保留原始声明，参见[第三方资源说明](THIRD_PARTY_NOTICES.md)。
