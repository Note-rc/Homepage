import { useCallback, useEffect, useState } from 'react'
import { getSyncStatus, loadSyncConfig, subscribeSync } from '@/sync/runtime'
import type { SyncConfig, SyncStatus } from '@/sync/types'

export interface SyncState {
  /**
   * loaded: 配置是否已从本地读取完成
   */
  loaded: boolean
  /**
   * config: 当前同步配置
   */
  config: SyncConfig
  /**
   * status: 当前同步状态
   */
  status: SyncStatus | undefined
  /**
   * reload: 手动重新读取配置与状态
   */
  reload: () => Promise<void>
}

/** 读取并订阅同步配置与状态（后台同步或其他新标签页修改后会自动刷新） */
export function useSyncState(): SyncState {
  const [loaded, setLoaded] = useState(false)
  const [config, setConfig] = useState<SyncConfig>({ provider: null })
  const [status, setStatus] = useState<SyncStatus | undefined>()

  const reload = useCallback(async () => {
    const [c, s] = await Promise.all([loadSyncConfig(), getSyncStatus()])
    setConfig(c)
    setStatus(s)
    setLoaded(true)
  }, [])

  useEffect(() => {
    void reload()
    return subscribeSync(() => void reload())
  }, [reload])

  return { loaded, config, status, reload }
}
