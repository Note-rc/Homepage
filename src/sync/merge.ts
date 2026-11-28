import { findFreeSlot, overlaps } from '@/lib/layout'
import type { AppData, Page, Widget } from '@/types/data'

/**
 * 合并本地与远端的 AppData：以页面、组件为单位按 updatedAt 取最新（LWW），删除用墓碑表示。
 * 个人 2 到 3 台设备的场景足够用，不引入 CRDT。
 *
 * 已知限制：页面的 updatedAt 会随其中组件的修改而刷新，
 * 所以"设备 A 重命名页面、设备 B 同时编辑该页面内组件"时，页面标题以 updatedAt 更大的一侧为准。
 */

function pickNewer<T extends { updatedAt: number }>(local: T, remote: T): T {
  return remote.updatedAt > local.updatedAt ? remote : local
}

function mergeWidgets(local: Widget[], remote: Widget[]): Widget[] {
  const byId = new Map<string, Widget>()
  for (const w of local) byId.set(w.id, w)
  for (const w of remote) {
    const existing = byId.get(w.id)
    byId.set(w.id, existing ? pickNewer(existing, w) : w)
  }
  return [...byId.values()]
}

/** 两台设备各自在同一位置放了不同组件时，后修改的挪到空位，避免重叠 */
function fixOverlaps(widgets: Widget[]): Widget[] {
  const live = widgets.filter((w) => !w.deleted).sort((a, b) => a.updatedAt - b.updatedAt)
  const placed: Widget[] = []
  const moved = new Map<string, Widget>()
  for (const w of live) {
    if (placed.some((p) => overlaps(w.layout, p.layout))) {
      const slot = findFreeSlot(
        placed.map((p) => p.layout),
        { w: w.layout.w, h: w.layout.h },
      )
      const next = { ...w, layout: { ...w.layout, ...slot } } as Widget
      moved.set(w.id, next)
      placed.push(next)
    } else {
      placed.push(w)
    }
  }
  return widgets.map((w) => moved.get(w.id) ?? w)
}

function mergePage(local: Page, remote: Page): Page {
  const winner = pickNewer(local, remote)
  const widgets = fixOverlaps(mergeWidgets(local.widgets, remote.widgets))
  return {
    ...winner,
    widgets,
    updatedAt: Math.max(local.updatedAt, remote.updatedAt, ...widgets.map((w) => w.updatedAt)),
  }
}

export function mergeAppData(local: AppData, remote: AppData): AppData {
  const newer = remote.updatedAt > local.updatedAt ? remote : local
  const older = newer === remote ? local : remote

  // 页面顺序以较新的一侧为准，另一侧独有的页面追加在后面
  const order = [...newer.pages.map((p) => p.id), ...older.pages.filter((p) => !newer.pages.some((n) => n.id === p.id)).map((p) => p.id)]
  const localById = new Map(local.pages.map((p) => [p.id, p]))
  const remoteById = new Map(remote.pages.map((p) => [p.id, p]))

  const pages = order.map((id) => {
    const l = localById.get(id)
    const r = remoteById.get(id)
    if (l && r) return mergePage(l, r)
    return (l ?? r) as Page
  })

  return {
    schemaVersion: newer.schemaVersion,
    deviceId: local.deviceId, // 设备标识始终保留本机的
    updatedAt: Math.max(local.updatedAt, remote.updatedAt),
    pages,
    settings: newer.settings,
  }
}

/** 键排序后的稳定序列化，用于判断两份数据内容是否一致 */
export function stableStringify(value: unknown): string {
  return JSON.stringify(value, (_key, v) => {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      return Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)))
    }
    return v
  })
}

/**
 * 比较同步相关内容是否一致：忽略 deviceId 和整体 updatedAt（页面、组件自己的 updatedAt 仍参与比较）。
 * 整体 updatedAt 不参与，是为了避免两台设备互相"追平时间戳"而无限来回推送。
 */
export function sameContent(a: AppData, b: AppData): boolean {
  return stableStringify({ ...a, deviceId: '', updatedAt: 0 }) === stableStringify({ ...b, deviceId: '', updatedAt: 0 })
}

/** 清理超过 maxAgeMs 的墓碑，避免数据只增不减；设备长期离线再同步时，被清掉的删除可能"复活"，属于可接受的取舍 */
export function pruneTombstones(data: AppData, maxAgeMs: number, now = Date.now()): AppData {
  const expired = (x: { deleted?: boolean; updatedAt: number }) => !!x.deleted && now - x.updatedAt > maxAgeMs
  const pages = data.pages
    .filter((p) => !expired(p))
    .map((p) => ({ ...p, widgets: p.widgets.filter((w) => !expired(w)) }))
  return { ...data, pages }
}
