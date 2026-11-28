import { defineConfig } from 'wxt'

// 参考文档：https://wxt.dev/api/config.html
export default defineConfig({
  srcDir: 'src',
  // WXT 默认的静态资源目录是项目根的 public/，这里放在 src/public/（常用网站 logo、扩展图标）
  publicDir: 'src/public',
  modules: ['@wxt-dev/module-react'],
  manifest: {
    // 扩展名称和描述走 Chrome 的 _locales（src/public/_locales/{en,zh_CN}/messages.json），按浏览器语言显示
    default_locale: 'en',
    name: '__MSG_extName__',
    description: '__MSG_extDescription__',
    // favicon：使用浏览器本地 favicon 缓存；unlimitedStorage：本地存储不受 10MB 限制
    // alarms：后台定时拉取其他设备的更新
    // geolocation：天气组件读取当前设备位置（Chrome 不允许把它设为可选权限；只有添加了天气组件才会真正去定位）
    permissions: ['storage', 'unlimitedStorage', 'favicon', 'alarms', 'geolocation'],
    // 以下权限在用到对应功能时才向用户申请
    optional_permissions: ['bookmarks'],
    // WebDAV 服务器、RSS 订阅源需要访问用户选择的网站，运行时按域名申请
    optional_host_permissions: ['https://*/*', 'http://*/*'],
  },
})
