/**
 * 按域名申请 / 检查网站访问权限（manifest 里的 optional_host_permissions）。
 * 扩展页面读取没有 CORS 头的第三方站点（RSS 订阅源、WebDAV 等）时，必须先获得该域名的权限。
 */

/** 网址对应的权限匹配模式，如 https://sspai.com/*；不是 http(s) 网址时返回 null */
export function originPattern(url: string): string | null {
  try {
    const { protocol, origin } = new URL(url)
    if (protocol !== 'http:' && protocol !== 'https:') return null
    return `${origin}/*`
  } catch {
    return null
  }
}

function hasPermissionsApi(): boolean {
  return typeof chrome !== 'undefined' && !!chrome.permissions
}

/** 是否已经有权访问该网址所在的域名；非扩展环境（单元测试、网页调试）视为有权限 */
export async function hasOriginPermission(url: string): Promise<boolean> {
  const pattern = originPattern(url)
  if (!pattern) return false
  if (!hasPermissionsApi()) return true
  return chrome.permissions.contains({ origins: [pattern] })
}

/** 申请访问该网址所在域名的权限；必须在用户的点击等操作里调用 */
export async function requestOriginPermission(url: string): Promise<boolean> {
  const pattern = originPattern(url)
  if (!pattern) return false
  if (!hasPermissionsApi()) return true
  try {
    return await chrome.permissions.request({ origins: [pattern] })
  } catch {
    return false
  }
}

/** 监听权限变化（用户在别处授权后，组件可以立刻重试）；返回取消订阅函数 */
export function onPermissionsChanged(callback: () => void): () => void {
  if (!hasPermissionsApi() || !chrome.permissions.onAdded) return () => {}
  chrome.permissions.onAdded.addListener(callback)
  return () => chrome.permissions.onAdded.removeListener(callback)
}
