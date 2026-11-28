import type { AppData, Page, Widget } from '@/types/data'
import { overlaps, pushDownOverlaps } from './layout'

/**
 * 撤销：把一次操作（before → after）造成的变化还原到「当前数据」上。
 *
 * 不是整体换回旧快照，而是只还原这次操作碰过的页面和组件，
 * 操作之后发生的其他修改（比如拖动了别的组件、其他设备同步来的内容）都保留。
 *
 * 还原出来的页面和组件会刷新 updatedAt：同步按 updatedAt 取最新，
 * 如果沿用旧时间戳，已经推到云端的"删除"（墓碑，时间更新）会在下一次同步时把还原的内容又删掉。
 */
export function revertChanges(current: AppData, before: AppData, after: AppData, now: number): AppData {
  let changed = false
  const pages = current.pages.map((page) => {
    const pageBefore = before.pages.find((p) => p.id === page.id)
    const pageAfter = after.pages.find((p) => p.id === page.id)
    // 这次操作没有碰过的页面，原样保留
    if (!pageBefore || !pageAfter || pageBefore === pageAfter) return page
    changed = true
    return revertPage(page, pageBefore, pageAfter, now)
  })
  return changed ? { ...current, updatedAt: now, pages } : current
}

function revertPage(current: Page, before: Page, after: Page, now: number): Page {
  const beforeById = new Map(before.widgets.map((w) => [w.id, w]))
  const afterById = new Map(after.widgets.map((w) => [w.id, w]))
  /** 被还原回来的组件 id，稍后要检查有没有和现在的布局重叠 */
  const restoredIds: string[] = []
  const seen = new Set<string>()

  let widgets = current.widgets.map((w) => {
    seen.add(w.id)
    const was = beforeById.get(w.id)
    const then = afterById.get(w.id)
    if (was === then) return w // 这次操作没有碰过它
    // 这次操作新建的组件（展开出来的链接、合并出来的链接组、移到别的页面的副本）：撤销就是删掉
    if (!was) return w.deleted ? w : ({ ...w, deleted: true, updatedAt: now } as Widget)
    restoredIds.push(w.id)
    return { ...was, updatedAt: now } as Widget
  })
  // 操作之前有、现在已经没有的（墓碑被清理了），补回来
  for (const w of before.widgets) {
    if (seen.has(w.id) || w.deleted) continue
    widgets.push({ ...w, updatedAt: now } as Widget)
    restoredIds.push(w.id)
  }

  // 还原回原来的位置，位置被后来的组件占了就把它们向下推开。
  // 推开会换掉对象引用，所以每一轮都按 id 重新查找
  for (const id of restoredIds) {
    const back = widgets.find((w) => w.id === id)
    if (!back || back.deleted) continue
    const live = widgets.filter((w) => !w.deleted)
    if (!live.some((w) => w.id !== id && overlaps(w.layout, back.layout))) continue
    const pushed = new Map(pushDownOverlaps(live, back).map((w) => [w.id, w]))
    widgets = widgets.map((w) => {
      const next = pushed.get(w.id)
      return next && next !== w ? ({ ...next, updatedAt: now } as Widget) : w
    })
  }

  // 页面自己的名称、删除状态只有这次操作改过才还原
  const next: Page = { ...current, widgets, updatedAt: now }
  if (before.title !== after.title || !!before.deleted !== !!after.deleted) {
    next.title = before.title
    if (before.deleted) next.deleted = true
    else delete next.deleted
  }
  return next
}
