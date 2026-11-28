import { t } from '@/i18n'
import { createEmptyAppData, isAppData, sanitizeAppData } from '@/lib/appData'
import type { AppData } from '@/types/data'
import { decryptText, encryptText, isEncrypted } from './crypto'
import { mergeAppData, pruneTombstones, sameContent } from './merge'
import { NeedsPermissionError } from './providers/file'
import { SyncConflictError, type ProviderId, type RemoteSnapshot, type SyncConfig, type SyncProvider, type SyncStatus } from './types'

/** 引擎依赖的外部能力，后台、页面、单元测试各自注入 */
export interface SyncDeps {
  /**
   * loadData: 读取本地 AppData，没有时返回 null
   */
  loadData(): Promise<AppData | null>
  /**
   * saveData: 写回本地 AppData
   */
  saveData(data: AppData): Promise<void>
  /**
   * loadConfig: 读取同步配置
   */
  loadConfig(): Promise<SyncConfig>
  /**
   * saveConfig: 保存同步配置
   */
  saveConfig(config: SyncConfig): Promise<void>
  /**
   * getStatus: 读取当前同步状态（用于保留 lastSyncAt）
   */
  getStatus(): Promise<SyncStatus | undefined>
  /**
   * setStatus: 发布同步状态，界面据此显示
   */
  setStatus(status: SyncStatus): Promise<void>
  /**
   * createProvider: 按配置创建 Provider，未启用或无法创建时返回 null
   */
  createProvider(config: SyncConfig): Promise<SyncProvider | null>
}

export interface RunSyncOptions {
  /**
   * only: 只处理这些同步方式；后台只能跑 gist / webdav，本地文件只能在页面里跑
   */
  only?: ProviderId[]
}

const MAX_ATTEMPTS = 3
const TOMBSTONE_MAX_AGE_MS = 30 * 24 * 3600 * 1000

/** 没有任何组件、至多一个页面：说明这是刚安装、没动过的本地数据 */
function isPristine(data: AppData): boolean {
  return data.pages.length <= 1 && data.pages.every((p) => p.widgets.length === 0)
}

async function parseRemote(snapshot: RemoteSnapshot, config: SyncConfig): Promise<AppData> {
  let text = snapshot.data
  if (isEncrypted(text)) {
    const passphrase = config.encryption?.passphrase
    if (!config.encryption?.enabled || !passphrase) {
      throw new Error(t('云端数据已加密：请先在本设备「设置 → 数据同步」开启加密并输入相同的口令'))
    }
    text = await decryptText(text, passphrase)
  }
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    throw new Error(t('云端文件不是合法的 JSON'))
  }
  if (!isAppData(value)) throw new Error(t('云端文件不是本插件的数据格式'))
  return sanitizeAppData(value)
}

async function serialize(data: AppData, config: SyncConfig): Promise<string> {
  const text = JSON.stringify(data)
  if (config.encryption?.enabled && config.encryption.passphrase) {
    return encryptText(text, config.encryption.passphrase)
  }
  return text
}

let chain: Promise<unknown> = Promise.resolve()

/** 串行执行：同一时刻只跑一次同步，避免闹钟、手动触发、数据变更同时进来 */
export function runSync(deps: SyncDeps, options: RunSyncOptions = {}): Promise<SyncStatus> {
  const task = chain.then(() => runOnce(deps, options))
  chain = task.catch(() => undefined)
  return task
}

async function runOnce(deps: SyncDeps, options: RunSyncOptions): Promise<SyncStatus> {
  const config = await deps.loadConfig()
  if (!config.provider || (options.only && !options.only.includes(config.provider))) {
    return { state: 'idle' }
  }

  const provider = await deps.createProvider(config)
  if (!provider) return { state: 'idle' }

  const previous = (await deps.getStatus())?.lastSyncAt
  await deps.setStatus({ state: 'syncing', lastSyncAt: previous })

  try {
    let revision = config.lastRevision ?? null
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const snapshot = await provider.pull()
      const remote = snapshot ? await parseRemote(snapshot, config) : null

      // pull 之后立刻读本地，缩小和页面编辑之间的竞态窗口
      const stored = (await deps.loadData()) ?? createEmptyAppData()
      let merged: AppData
      if (!remote) {
        merged = stored
      } else if (isPristine(stored)) {
        // 新设备第一次同步：直接采用远端，不把本地空的默认页面混进去
        merged = { ...remote, deviceId: stored.deviceId }
      } else {
        merged = mergeAppData(stored, remote)
      }
      merged = pruneTombstones(merged, TOMBSTONE_MAX_AGE_MS)

      if (!sameContent(merged, stored)) {
        // +1 保证其他已打开的新标签页（只接受更新的版本）会采用合并结果
        merged = { ...merged, updatedAt: Math.max(merged.updatedAt, stored.updatedAt + 1) }
        await deps.saveData(merged)
      }

      // 本地还是刚安装的空数据、远端又没有内容：没有可同步的东西，不要推一份空数据上去，
      // 否则另一台有数据的设备合并时会多出一个空白的"首页"
      const nothingToPush = !remote && isPristine(merged)
      const needPush = !nothingToPush && (!remote || !sameContent(merged, remote) || !!config.forcePush)
      if (!needPush) {
        revision = snapshot?.revision ?? revision
        break
      }
      try {
        revision = (await provider.push(await serialize(merged, config), snapshot?.revision ?? null)).revision
        break
      } catch (err) {
        if (err instanceof SyncConflictError && attempt < MAX_ATTEMPTS - 1) continue
        throw err
      }
    }

    const status: SyncStatus = { state: 'idle', lastSyncAt: Date.now() }
    // 重新读取配置再写回，避免覆盖同步期间用户在设置里做的修改（如首次查找到 gistId）
    const latest = await deps.loadConfig()
    await deps.saveConfig({ ...latest, lastRevision: revision ?? undefined, forcePush: false })
    await deps.setStatus(status)
    return status
  } catch (err) {
    const status: SyncStatus =
      err instanceof NeedsPermissionError
        ? { state: 'needs-permission', lastSyncAt: previous }
        : { state: 'error', lastSyncAt: previous, error: err instanceof Error ? err.message : String(err) }
    await deps.setStatus(status)
    return status
  }
}
