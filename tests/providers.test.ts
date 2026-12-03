import { afterEach, describe, expect, it, vi } from 'vitest'
import { GIST_FILE, GistProvider } from '@/sync/providers/gist'
import { WebDavProvider } from '@/sync/providers/webdav'
import { SyncConflictError } from '@/sync/types'

afterEach(() => vi.unstubAllGlobals())

/** 简易的 GitHub Gist API 假实现：记录请求，维护单个 Gist 与版本号 */
function fakeGithub() {
  const state = { id: null as string | null, content: '', version: 0, calls: [] as string[], scopes: 'gist' }
  const gist = () => ({
    id: state.id,
    updated_at: 'now',
    history: [{ version: `v${state.version}` }],
    files: { [GIST_FILE]: { content: state.content } },
  })
  const json = (body: unknown, init: ResponseInit = {}) =>
    new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' }, ...init })

  const handler = async (url: string, init: RequestInit = {}) => {
    const path = url.replace('https://api.github.com', '')
    const method = init.method ?? 'GET'
    state.calls.push(`${method} ${path.split('?')[0]}`)
    if (path === '/user') return json({ login: 'me' }, { headers: { 'x-oauth-scopes': state.scopes } })
    if (path.startsWith('/gists?')) return json(state.id ? [gist()] : [])
    if (path === '/gists' && method === 'POST') {
      state.id = 'g1'
      state.version = 1
      state.content = JSON.parse(init.body as string).files[GIST_FILE].content
      return json(gist(), { status: 201 })
    }
    if (path === `/gists/${state.id}` && method === 'GET') return json(gist())
    if (path === `/gists/${state.id}` && method === 'PATCH') {
      state.version++
      state.content = JSON.parse(init.body as string).files[GIST_FILE].content
      return json(gist())
    }
    return new Response('not found', { status: 404 })
  }
  vi.stubGlobal('fetch', vi.fn(handler))
  return state
}

describe('GistProvider', () => {
  it('没有 Gist 时 pull 返回 null；首次 push 创建私有 Gist 并回填 gistId', async () => {
    const github = fakeGithub()
    const bound: string[] = []
    const provider = new GistProvider({ token: 't' }, (id) => bound.push(id))

    expect(await provider.pull()).toBeNull()
    const { revision } = await provider.push('{"a":1}', null)
    expect(revision).toBe('v1')
    expect(bound).toEqual(['g1'])
    expect(github.content).toBe('{"a":1}')
  })

  it('换设备：同一个 token 自动按文件名找到已有 Gist', async () => {
    const github = fakeGithub()
    github.id = 'g1'
    github.version = 4
    github.content = '{"remote":true}'
    const bound: string[] = []
    const provider = new GistProvider({ token: 't' }, (id) => bound.push(id))

    const snapshot = await provider.pull()
    expect(snapshot).toEqual({ data: '{"remote":true}', revision: 'v4' })
    expect(bound).toEqual(['g1'])
  })

  it('push 前版本号已变化时抛出 SyncConflictError，且不会覆盖远端', async () => {
    const github = fakeGithub()
    github.id = 'g1'
    github.version = 5
    github.content = 'other-device'
    const provider = new GistProvider({ token: 't', gistId: 'g1' }, () => {})

    await expect(provider.push('mine', 'v4')).rejects.toBeInstanceOf(SyncConflictError)
    expect(github.content).toBe('other-device')
    await expect(provider.push('mine', 'v5')).resolves.toEqual({ revision: 'v6' })
    expect(github.content).toBe('mine')
  })

  it('test：缺少 gist 权限时给出明确提示', async () => {
    const github = fakeGithub()
    github.scopes = 'repo'
    await expect(new GistProvider({ token: 't' }, () => {}).test()).rejects.toThrow('gist')
  })

  it('截断内容从 raw_url 下载完整快照', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        id: 'g1', updated_at: 'now', history: [{ version: 'v1' }],
        files: { [GIST_FILE]: { content: 'partial', truncated: true, raw_url: 'https://gist.example/raw' } },
      })))
      .mockResolvedValueOnce(new Response('{"complete":true}'))
    vi.stubGlobal('fetch', fetchMock)
    const provider = new GistProvider({ token: 't', gistId: 'g1' }, () => {})
    await expect(provider.pull()).resolves.toEqual({ data: '{"complete":true}', revision: 'v1' })
    expect(fetchMock).toHaveBeenLastCalledWith('https://gist.example/raw')
  })

  it('完整快照下载 HTTP 失败时报告状态，不返回错误页内容', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        id: 'g1', updated_at: 'now',
        files: { [GIST_FILE]: { truncated: true, raw_url: 'https://gist.example/raw' } },
      })))
      .mockResolvedValueOnce(new Response('upstream error', { status: 502 })))
    const provider = new GistProvider({ token: 't', gistId: 'g1' }, () => {})
    await expect(provider.pull()).rejects.toThrow('502')
  })

  it('401 提示 Token 无效', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 401 })))
    await expect(new GistProvider({ token: 'bad' }, () => {}).test()).rejects.toThrow('Token')
  })
})

describe('WebDavProvider', () => {
  function fakeDav() {
    const state = { content: null as string | null, etag: 0, requests: [] as string[], auth: '' }
    const handler = async (url: string, init: RequestInit = {}) => {
      const method = init.method ?? 'GET'
      state.requests.push(`${method} ${url}`)
      state.auth = String((init.headers as Record<string, string>)?.Authorization ?? '')
      if (method === 'PROPFIND') return new Response('', { status: 207 })
      const etag = { ETag: `"e${state.etag}"` }
      if (method === 'GET') return state.content === null ? new Response('', { status: 404 }) : new Response(state.content, { headers: etag })
      if (method === 'HEAD') return state.content === null ? new Response('', { status: 404 }) : new Response('', { headers: etag })
      if (method === 'PUT') {
        state.content = String(init.body)
        state.etag++
        return new Response('', { status: 201 })
      }
      return new Response('', { status: 405 })
    }
    vi.stubGlobal('fetch', vi.fn(handler))
    return state
  }

  const config = { url: 'https://dav.example.com/dav/homepage', username: 'u', password: 'p' }

  it('目录地址缺少末尾斜杠也能拼出正确的文件地址；使用 Basic 认证', async () => {
    const dav = fakeDav()
    const provider = new WebDavProvider(config)
    await provider.test()
    expect(await provider.pull()).toBeNull()
    await provider.push('{"a":1}', null)
    expect(dav.requests).toContain('PUT https://dav.example.com/dav/homepage/homepage-data.json')
    expect(dav.auth).toBe(`Basic ${btoa('u:p')}`)
  })

  it('pull 返回内容与 ETag；版本不一致的 push 抛出冲突', async () => {
    const dav = fakeDav()
    dav.content = 'remote'
    dav.etag = 3
    const provider = new WebDavProvider(config)
    const snapshot = await provider.pull()
    expect(snapshot).toEqual({ data: 'remote', revision: '"e3"' })

    await expect(provider.push('mine', '"e2"')).rejects.toBeInstanceOf(SyncConflictError)
    expect(dav.content).toBe('remote')
    await expect(provider.push('mine', '"e3"')).resolves.toEqual({ revision: '"e4"' })
    expect(dav.content).toBe('mine')
  })

  it('401 提示用户名或密码不正确', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 401 })))
    await expect(new WebDavProvider(config).test()).rejects.toThrow('密码')
  })
})
