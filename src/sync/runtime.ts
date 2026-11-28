import { t } from '@/i18n'
import { getHandle } from '@/storage/images'
import { getLocal, loadAppData, saveAppData, setLocal } from '@/storage/appStorage'
import { runSync, type RunSyncOptions, type SyncDeps } from './engine'
import { FileProvider } from './providers/file'
import { GistProvider } from './providers/gist'
import { WebDavProvider } from './providers/webdav'
import type { SyncConfig, SyncStatus } from './types'

/** 本地文件同步的 FileSystemFileHandle 在 IndexedDB 里的键 */
export const FILE_HANDLE_KEY = 'sync-file'

const CONFIG_KEY = 'syncConfig'
const STATUS_KEY = 'syncStatus'

export async function loadSyncConfig(): Promise<SyncConfig> {
  return (await getLocal<SyncConfig>(CONFIG_KEY)) ?? { provider: null }
}

export async function saveSyncConfig(config: SyncConfig): Promise<void> {
  await setLocal(CONFIG_KEY, config)
}

export async function getSyncStatus(): Promise<SyncStatus | undefined> {
  return getLocal<SyncStatus>(STATUS_KEY)
}

/** 监听同步配置与状态的变化（后台同步、其他新标签页都会触发） */
export function subscribeSync(callback: () => void): () => void {
  if (typeof chrome === 'undefined' || !chrome.storage?.onChanged) return () => {}
  const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
    if (area === 'local' && (`local:${CONFIG_KEY}` in changes || `local:${STATUS_KEY}` in changes)) callback()
  }
  chrome.storage.onChanged.addListener(listener)
  return () => chrome.storage.onChanged.removeListener(listener)
}

/** 默认依赖：真实的 chrome.storage 与各 Provider */
export function createDefaultDeps(hooks: { onSave?: (updatedAt: number) => void } = {}): SyncDeps {
  return {
    loadData: loadAppData,
    async saveData(data) {
      hooks.onSave?.(data.updatedAt)
      await saveAppData(data)
    },
    loadConfig: loadSyncConfig,
    saveConfig: saveSyncConfig,
    getStatus: getSyncStatus,
    async setStatus(status) {
      await setLocal(STATUS_KEY, status)
    },
    async createProvider(config) {
      switch (config.provider) {
        case 'gist':
          if (!config.gist?.token) throw new Error(t('还没有填写 GitHub Token'))
          return new GistProvider(config.gist, (gistId) => {
            // 首次绑定后把 gistId 写回配置，下次不用再查找
            void loadSyncConfig().then((latest) => saveSyncConfig({ ...latest, gist: { ...latest.gist!, gistId } }))
          })
        case 'webdav':
          if (!config.webdav?.url) throw new Error(t('还没有填写 WebDAV 地址'))
          return new WebDavProvider(config.webdav)
        case 'file': {
          const handle = await getHandle(FILE_HANDLE_KEY)
          if (!handle) throw new Error(t('还没有选择同步文件'))
          return new FileProvider(handle)
        }
        default:
          return null
      }
    },
  }
}

/** 页面里触发一次同步：本地文件在页面内直接跑，网络方式交给后台（后台不可用时回退到页面内执行） */
export async function syncNow(): Promise<SyncStatus> {
  const config = await loadSyncConfig()
  if (!config.provider) return { state: 'idle' }
  if (config.provider === 'file') return runSync(createDefaultDeps(), { only: ['file'] })

  try {
    const status = (await chrome.runtime.sendMessage({ type: 'sync-now' })) as SyncStatus | undefined
    if (status) return status
  } catch {
    // 后台没有响应，下面回退
  }
  return runSync(createDefaultDeps(), { only: ['gist', 'webdav'] })
}

export type { RunSyncOptions }
