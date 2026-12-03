import { t } from '@/i18n'
import { SyncConflictError, type GistConfig, type RemoteSnapshot, type SyncProvider } from '../types'

const API = 'https://api.github.com'
export const GIST_FILE = 'homepage-data.json'

interface GistResponse {
  id: string
  updated_at: string
  history?: Array<{ version: string }>
  files: Record<string, { content?: string; truncated?: boolean; raw_url?: string }>
}

/**
 * GitHub Gist 作为后台存储：私有 Gist，自带版本历史可回滚。
 * 只需要一个只勾选 gist 权限的 Personal Access Token；第二台设备填同一个 token 会自动找到已有的 Gist。
 */
export class GistProvider implements SyncProvider {
  readonly id = 'gist'

  constructor(
    private readonly config: GistConfig,
    /** 首次查找或创建 Gist 后回调，用于把 gistId 写回配置 */
    private readonly onBind: (gistId: string) => void,
  ) {}

  private headers(): HeadersInit {
    return {
      Authorization: `Bearer ${this.config.token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    }
  }

  private async request(path: string, init: RequestInit = {}): Promise<Response> {
    const res = await fetch(`${API}${path}`, { ...init, headers: { ...this.headers(), ...(init.headers ?? {}) } })
    if (res.status === 401) throw new Error(t('GitHub Token 无效或已过期'))
    if (res.status === 403) {
      const remaining = res.headers.get('x-ratelimit-remaining')
      throw new Error(remaining === '0' ? t('GitHub 请求次数已达上限，请稍后再试') : t('GitHub Token 没有 gist 权限'))
    }
    return res
  }

  async test(): Promise<void> {
    const res = await this.request('/user')
    if (!res.ok) throw new Error(t('连接 GitHub 失败（{status}）', { status: res.status }))
    const scopes = res.headers.get('x-oauth-scopes')
    // 经典 token 会带 scopes；细粒度 token 没有这个头，跳过检查
    if (scopes !== null && !scopes.split(',').map((s) => s.trim()).includes('gist')) {
      throw new Error(t('这个 Token 没有勾选 gist 权限'))
    }
  }

  /** 已绑定则直接用；否则在账号下按文件名查找，找不到返回 null */
  private async resolveGistId(): Promise<string | null> {
    if (this.config.gistId) return this.config.gistId
    for (let page = 1; page <= 3; page++) {
      const res = await this.request(`/gists?per_page=100&page=${page}`)
      if (!res.ok) throw new Error(t('读取 Gist 列表失败（{status}）', { status: res.status }))
      const list = (await res.json()) as GistResponse[]
      const found = list.find((g) => GIST_FILE in g.files)
      if (found) {
        this.config.gistId = found.id
        this.onBind(found.id)
        return found.id
      }
      if (list.length < 100) break
    }
    return null
  }

  private revisionOf(gist: GistResponse): string {
    return gist.history?.[0]?.version ?? gist.updated_at
  }

  private async fetchGist(id: string): Promise<GistResponse | null> {
    const res = await this.request(`/gists/${id}`)
    if (res.status === 404) return null
    if (!res.ok) throw new Error(t('读取 Gist 失败（{status}）', { status: res.status }))
    return (await res.json()) as GistResponse
  }

  async pull(): Promise<RemoteSnapshot | null> {
    const id = await this.resolveGistId()
    if (!id) return null
    const gist = await this.fetchGist(id)
    const file = gist?.files[GIST_FILE]
    if (!gist || !file) return null
    let content = file.content ?? ''
    if (file.truncated && file.raw_url) {
      const raw = await fetch(file.raw_url)
      if (!raw.ok) throw new Error(t('读取 Gist 失败（{status}）', { status: raw.status }))
      content = await raw.text()
    }
    return content.trim() ? { data: content, revision: this.revisionOf(gist) } : null
  }

  async push(data: string, baseRevision: string | null): Promise<{ revision: string }> {
    const id = await this.resolveGistId()
    const files = { [GIST_FILE]: { content: data } }

    if (!id) {
      const res = await this.request('/gists', {
        method: 'POST',
        body: JSON.stringify({ description: t('Homepage 新标签页数据（请勿手动修改）'), public: false, files }),
      })
      if (!res.ok) throw new Error(t('创建 Gist 失败（{status}）', { status: res.status }))
      const gist = (await res.json()) as GistResponse
      this.config.gistId = gist.id
      this.onBind(gist.id)
      return { revision: this.revisionOf(gist) }
    }

    // Gist 没有条件更新，写之前再核对一次版本，把竞态窗口缩到最小
    if (baseRevision) {
      const current = await this.fetchGist(id)
      if (current && this.revisionOf(current) !== baseRevision) throw new SyncConflictError()
    }
    const res = await this.request(`/gists/${id}`, { method: 'PATCH', body: JSON.stringify({ files }) })
    if (!res.ok) throw new Error(t('更新 Gist 失败（{status}）', { status: res.status }))
    return { revision: this.revisionOf((await res.json()) as GistResponse) }
  }
}
