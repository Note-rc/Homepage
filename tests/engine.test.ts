import { describe, expect, it } from 'vitest'
import { createEmptyAppData } from '@/lib/appData'
import { createWidget } from '@/lib/widgets'
import { runSync, type SyncDeps } from '@/sync/engine'
import { decryptText, isEncrypted } from '@/sync/crypto'
import { SyncConflictError, type RemoteSnapshot, type SyncConfig, type SyncProvider, type SyncStatus } from '@/sync/types'
import type { AppData } from '@/types/data'

/** 内存里的假远端：带版本号，推送时校验 baseRevision，和真实 Provider 行为一致 */
class MemoryProvider implements SyncProvider {
  id = 'memory'
  data: string | null = null
  version = 0
  pushes = 0
  /** 设为 true 后，下一次 push 之前会模拟"别的设备抢先写入" */
  raceOnce = false

  async test() {}

  async pull(): Promise<RemoteSnapshot | null> {
    return this.data === null ? null : { data: this.data, revision: String(this.version) }
  }

  async push(data: string, baseRevision: string | null) {
    if (this.raceOnce) {
      this.raceOnce = false
      this.version++
      throw new SyncConflictError()
    }
    if (this.data !== null && baseRevision !== null && baseRevision !== String(this.version)) throw new SyncConflictError()
    this.data = data
    this.version++
    this.pushes++
    return { revision: String(this.version) }
  }
}

function setup(local: AppData | null, config: Partial<SyncConfig> = {}) {
  const provider = new MemoryProvider()
  const state = { data: local, config: { provider: 'gist', ...config } as SyncConfig, status: undefined as SyncStatus | undefined }
  const deps: SyncDeps = {
    loadData: async () => state.data,
    saveData: async (d) => void (state.data = d),
    loadConfig: async () => state.config,
    saveConfig: async (c) => void (state.config = c),
    getStatus: async () => state.status,
    setStatus: async (s) => void (state.status = s),
    createProvider: async () => provider,
  }
  return { provider, state, deps }
}

function withLink(title: string, url: string, now: number): AppData {
  const base = createEmptyAppData(now)
  const widget = createWidget({ type: 'link', props: { title, url } }, { x: 0, y: 0, w: 2, h: 2 }, now)
  return { ...base, pages: [{ ...base.pages[0]!, widgets: [widget], updatedAt: now }] }
}

const titles = (data: AppData | null) =>
  (data?.pages ?? [])
    .flatMap((p) => p.widgets)
    .filter((w) => !w.deleted && w.type === 'link')
    .map((w) => (w.type === 'link' ? w.props.title : ''))
    .sort()

describe('runSync', () => {
  it('远端没有数据时，把本地数据推上去', async () => {
    const { provider, state, deps } = setup(withLink('A', 'https://a.com', 100))
    const status = await runSync(deps)
    expect(status.state).toBe('idle')
    expect(provider.pushes).toBe(1)
    expect(titles(JSON.parse(provider.data!))).toEqual(['A'])
    expect(state.config.lastRevision).toBe('1')
  })

  it('本地是刚安装的空数据、远端也没有内容时，不推送空数据', async () => {
    const { provider, deps } = setup(createEmptyAppData(1))
    await runSync(deps)
    expect(provider.pushes).toBe(0)
  })

  it('新设备（本地空数据）直接采用远端，不会多出空白页面', async () => {
    const { provider, state, deps } = setup(createEmptyAppData(1))
    const remote = withLink('R', 'https://r.com', 500)
    provider.data = JSON.stringify(remote)
    provider.version = 3
    await runSync(deps)
    expect(titles(state.data)).toEqual(['R'])
    expect(state.data!.pages).toHaveLength(1)
    expect(state.data!.pages[0]!.id).toBe(remote.pages[0]!.id)
    expect(provider.pushes).toBe(0) // 与远端一致，不需要再推
  })

  it('本地与远端各有内容：合并后写回本地并推送', async () => {
    const local = withLink('L', 'https://l.com', 200)
    const { provider, state, deps } = setup(local)
    const remote = withLink('R', 'https://r.com', 300)
    // 让两边是同一个页面，但各有不同的组件
    remote.pages[0]!.id = local.pages[0]!.id
    remote.pages[0]!.widgets[0]!.layout = { x: 2, y: 0, w: 2, h: 2 }
    provider.data = JSON.stringify(remote)
    provider.version = 1

    await runSync(deps)
    expect(titles(state.data)).toEqual(['L', 'R'])
    expect(titles(JSON.parse(provider.data!))).toEqual(['L', 'R'])
  })

  it('连续同步第二次不再推送（不会来回追赶时间戳）', async () => {
    const { provider, deps } = setup(withLink('A', 'https://a.com', 100))
    await runSync(deps)
    await runSync(deps)
    await runSync(deps)
    expect(provider.pushes).toBe(1)
  })

  it('推送时遇到冲突，会重新拉取、合并后重试', async () => {
    const { provider, state, deps } = setup(withLink('A', 'https://a.com', 100))
    provider.raceOnce = true
    const status = await runSync(deps)
    expect(status.state).toBe('idle')
    expect(provider.pushes).toBe(1)
    expect(titles(state.data)).toEqual(['A'])
  })

  it('开启加密：云端存的是密文，用口令能还原', async () => {
    const { provider, deps } = setup(withLink('A', 'https://a.com', 100), { encryption: { enabled: true, passphrase: 'pass-123' } })
    await runSync(deps)
    expect(isEncrypted(provider.data!)).toBe(true)
    expect(titles(JSON.parse(await decryptText(provider.data!, 'pass-123')))).toEqual(['A'])
  })

  it('云端是密文但本机没配置口令：报错而不是覆盖', async () => {
    const encrypted = setup(withLink('A', 'https://a.com', 100), { encryption: { enabled: true, passphrase: 'pass-123' } })
    await runSync(encrypted.deps)
    const cipher = encrypted.provider.data!

    const { provider, state, deps } = setup(withLink('B', 'https://b.com', 200))
    provider.data = cipher
    provider.version = 1
    const status = await runSync(deps)
    expect(status.state).toBe('error')
    expect(status.error).toContain('加密')
    expect(provider.data).toBe(cipher)
    expect(titles(state.data)).toEqual(['B'])
  })

  it('forcePush：内容没变也会推送，并在成功后清除标记', async () => {
    const { provider, state, deps } = setup(withLink('A', 'https://a.com', 100))
    await runSync(deps)
    state.config = { ...state.config, forcePush: true }
    await runSync(deps)
    expect(provider.pushes).toBe(2)
    expect(state.config.forcePush).toBe(false)
  })

  it('only 过滤：不在范围内的同步方式直接跳过', async () => {
    const { provider, deps } = setup(withLink('A', 'https://a.com', 100), { provider: 'file' })
    const status = await runSync(deps, { only: ['gist', 'webdav'] })
    expect(status.state).toBe('idle')
    expect(provider.pushes).toBe(0)
  })
})
