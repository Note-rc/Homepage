import { useSyncState } from '@/hooks/useSyncState'
import type { TFunction } from '@/i18n'
import { useT } from '@/i18n/react'

function timeAgo(ts: number, t: TFunction): string {
  const diff = Date.now() - ts
  if (diff < 60_000) return t('刚刚')
  if (diff < 3_600_000) return t('{count} 分钟前', { count: Math.floor(diff / 60_000) })
  if (diff < 86_400_000) return t('{count} 小时前', { count: Math.floor(diff / 3_600_000) })
  return t('{count} 天前', { count: Math.floor(diff / 86_400_000) })
}

export interface SyncBadgeProps {
  /**
   * onClick: 点击回调，通常打开设置里的同步页
   */
  onClick: () => void
}

/** 顶栏的同步状态指示：未启用同步时不显示 */
export function SyncBadge({ onClick }: SyncBadgeProps) {
  const t = useT()
  const { config, status } = useSyncState()
  if (!config.provider) return null

  let text: string
  let kind: 'ok' | 'busy' | 'bad' = 'ok'
  if (status?.state === 'syncing') {
    text = t('同步中…')
    kind = 'busy'
  } else if (status?.state === 'error') {
    text = t('同步失败')
    kind = 'bad'
  } else if (status?.state === 'needs-permission') {
    text = t('需要授权')
    kind = 'bad'
  } else {
    text = status?.lastSyncAt ? t('已同步 {time}', { time: timeAgo(status.lastSyncAt, t) }) : t('待同步')
  }

  return (
    <button className={`sync-badge sync-${kind}`} onClick={onClick} title={status?.error ?? t('点击打开同步设置')}>
      <span className="sync-dot" />
      {text}
    </button>
  )
}
