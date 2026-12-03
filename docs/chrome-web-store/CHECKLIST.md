# Chrome Web Store 发布清单

## 仓库内已完成

- [x] Manifest V3、图标、中英 `_locales`
- [x] 商店 Store icon（128×128，含透明边距）：[`store-icon-128.png`](./store-icon-128.png)
- [x] 英文 `description` ≤ 132 字符（有测试锁死）
- [x] 隐私政策页面：[`privacy-policy.html`](./privacy-policy.html)
- [x] 商店文案 / 权限理由 / 审核说明：[`LISTING.md`](./LISTING.md)
- [x] 打包脚本：`pnpm zip`
- [x] 商店截图（1280×800）：[`screenshots/`](./screenshots/)，可用 `pnpm build && pnpm store:shots` 重拍

## 你还需要在站外完成

1. [ ] 注册 [Chrome Web Store 开发者](https://chrome.google.com/webstore/devconsole)（一次性约 $5）
2. [ ] 把 `privacy-policy.html` 挂到公网，得到 HTTPS URL  
   - 推荐：仓库 Settings → Pages → Deploy from branch → `/docs`  
   - 预期地址：`https://note-rc.github.io/Homepage/chrome-web-store/privacy-policy.html`
3. [x] 商店截图已生成（见 `screenshots/`）
4. [ ] `pnpm zip`，上传 `.output/homepage-newtab-0.1.0-chrome.zip`
5. [ ] 按 [`LISTING.md`](./LISTING.md) 填 Store Listing + Privacy + Test instructions
6. [ ] Distribution 选公开或先 Unlisted，提交审核

## 截图文件

| 文件 | 用途 |
| --- | --- |
| `01-board-zh.png` | 中文主看板（建议作首图） |
| `02-add-sites-zh.png` | 添加 → 常用网站 |
| `03-add-rss-zh.png` | 添加 → RSS 订阅 |
| `04-settings-sync-zh.png` | 设置 / 数据同步 |
| `05-board-en.png` | 英文主看板（localized） |
