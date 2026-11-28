import { useSyncState } from '@/hooks/useSyncState'

function timeAgo(ts: number): string {
  const diff = Date.now() - ts
  if (diff < 60_000) return '刚刚'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`
  return `${Math.floor(diff / 86_400_000)} 天前`
}

export interface SyncBadgeProps {
  /**
   * onClick: 点击回调，通常打开设置里的同步页
   */
  onClick: () => void
}

/** 顶栏的同步状态指示：未启用同步时不显示 */
export function SyncBadge({ onClick }: SyncBadgeProps) {
  const { config, status } = useSyncState()
  if (!config.provider) return null

  let text: string
  let kind: 'ok' | 'busy' | 'bad' = 'ok'
  if (status?.state === 'syncing') {
    text = '同步中…'
    kind = 'busy'
  } else if (status?.state === 'error') {
    text = '同步失败'
    kind = 'bad'
  } else if (status?.state === 'needs-permission') {
    text = '需要授权'
    kind = 'bad'
  } else {
    text = status?.lastSyncAt ? `已同步 ${timeAgo(status.lastSyncAt)}` : '待同步'
  }

  return (
    <button className={`sync-badge sync-${kind}`} onClick={onClick} title={status?.error ?? '点击打开同步设置'}>
      <span className="sync-dot" />
      {text}
    </button>
  )
}
