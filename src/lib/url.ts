const SCHEME_RE = /^[a-z][a-z0-9+.-]*:\/\//i
const UNSUPPORTED_SCHEME_RE = /^(mailto|tel|javascript|data|file|chrome|chrome-extension|about|blob):/i

/**
 * 规范化用户输入的网址：缺少协议时补 https://，仅接受 http / https。
 * 无法识别为合法网址时返回 null（例如 "gihub" 这种没有点的主机名）。
 */
export function normalizeUrl(input: string): string | null {
  let value = input.trim()
  if (!value) return null
  if (UNSUPPORTED_SCHEME_RE.test(value)) return null
  if (value.startsWith('//')) value = `https:${value}`
  else if (!SCHEME_RE.test(value)) value = `https://${value}`

  let url: URL
  try {
    url = new URL(value)
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  const host = url.hostname
  const looksLikeHost = host.includes('.') || host === 'localhost' || host.includes(':')
  if (!host || !looksLikeHost) return null
  return value
}

/** 用于去重与匹配的规范化键：忽略协议、www.、大小写、末尾斜杠和 hash */
export function urlKey(input: string): string {
  try {
    const url = new URL(SCHEME_RE.test(input) ? input : `https://${input}`)
    const host = url.hostname.toLowerCase().replace(/^www\./, '')
    const path = url.pathname.replace(/\/+$/, '')
    return `${host}${url.port ? `:${url.port}` : ''}${path}${url.search}`
  } catch {
    return input.trim().toLowerCase()
  }
}

/** 取主机名（去掉 www.），失败返回空串 */
export function hostOf(input: string): string {
  try {
    return new URL(SCHEME_RE.test(input) ? input : `https://${input}`).hostname
      .toLowerCase()
      .replace(/^www\./, '')
  } catch {
    return ''
  }
}
