import { t } from '@/i18n'
import { SyncConflictError, type RemoteSnapshot, type SyncProvider, type WebDavConfig } from '../types'

export const WEBDAV_FILE = 'homepage-data.json'

/** 申请访问 WebDAV 服务器所在域名的权限（必须在用户点击事件里调用） */
export async function requestWebDavPermission(url: string): Promise<boolean> {
  const origin = new URL(url).origin
  return chrome.permissions.request({ origins: [`${origin}/*`] })
}

function basicAuth(username: string, password: string): string {
  const bytes = new TextEncoder().encode(`${username}:${password}`)
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  return `Basic ${btoa(binary)}`
}

/**
 * WebDAV 作为后台存储（坚果云、群晖、NextCloud 等）。
 * 目录需要事先存在；文件固定为 homepage-data.json。
 */
export class WebDavProvider implements SyncProvider {
  readonly id = 'webdav'

  constructor(private readonly config: WebDavConfig) {}

  private get dirUrl(): string {
    return this.config.url.replace(/\/*$/, '/')
  }

  private get fileUrl(): string {
    return this.dirUrl + WEBDAV_FILE
  }

  private headers(extra: HeadersInit = {}): HeadersInit {
    return { Authorization: basicAuth(this.config.username, this.config.password), ...extra }
  }

  private async request(url: string, init: RequestInit = {}): Promise<Response> {
    let res: Response
    try {
      res = await fetch(url, { ...init, headers: this.headers(init.headers) })
    } catch {
      throw new Error(t('无法连接 WebDAV 服务器：请检查地址，并确认已授予该域名的访问权限'))
    }
    if (res.status === 401) throw new Error(t('WebDAV 用户名或密码不正确（坚果云请使用「应用密码」）'))
    return res
  }

  private revisionOf(res: Response): string | null {
    return res.headers.get('ETag') ?? res.headers.get('Last-Modified')
  }

  async test(): Promise<void> {
    const res = await this.request(this.dirUrl, { method: 'PROPFIND', headers: { Depth: '0' } })
    if (res.status === 404) throw new Error(t('目录不存在，请先在网盘里创建该目录'))
    if (res.status !== 207 && !res.ok) throw new Error(t('连接 WebDAV 失败（{status}）', { status: res.status }))
  }

  async pull(): Promise<RemoteSnapshot | null> {
    const res = await this.request(this.fileUrl, { method: 'GET', cache: 'no-store' })
    if (res.status === 404) return null
    if (!res.ok) throw new Error(t('读取 WebDAV 文件失败（{status}）', { status: res.status }))
    const data = await res.text()
    if (!data.trim()) return null
    return { data, revision: this.revisionOf(res) ?? String(data.length) }
  }

  async push(data: string, baseRevision: string | null): Promise<{ revision: string }> {
    // 先核对当前版本，兼容不支持 If-Match 的服务器
    if (baseRevision) {
      const head = await this.request(this.fileUrl, { method: 'HEAD', cache: 'no-store' })
      if (head.ok) {
        const current = this.revisionOf(head)
        if (current && current !== baseRevision) throw new SyncConflictError()
      }
    }
    const res = await this.request(this.fileUrl, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: data,
    })
    if (res.status === 412) throw new SyncConflictError()
    if (res.status === 409 || res.status === 404) throw new Error(t('目录不存在，请先在网盘里创建该目录'))
    if (!res.ok) throw new Error(t('写入 WebDAV 文件失败（{status}）', { status: res.status }))

    const head = await this.request(this.fileUrl, { method: 'HEAD', cache: 'no-store' })
    return { revision: (head.ok ? this.revisionOf(head) : null) ?? String(Date.now()) }
  }
}
