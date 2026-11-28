import type { GridPosition, WidgetType } from '@/types/data'

/**
 * 网格布局（参考手机桌面）：
 * 12 列 × 若干行的"格子"，单链接磁贴占 1 格（约 99×88 px），组件按格子取整，拖动与缩放都吸附到格子上。
 */

/** 网格列数 */
export const GRID_COLS = 12
/** 网格行高（px） */
export const ROW_HEIGHT = 88
/** 网格间距（px） */
export const GRID_MARGIN = 8
/** 网格最大宽度（px） */
export const GRID_MAX_WIDTH = 1280

export interface Size {
  /**
   * w: 占用列数
   */
  w: number
  /**
   * h: 占用行数
   */
  h: number
}

/**
 * 单链接尺寸：S 小 1×1 | M 中 2×1（图标在左、名称在右）| L 大 2×2（大图标）
 */
export type LinkSize = 'S' | 'M' | 'L'

export interface SizeOptions {
  /**
   * itemCount: 链接组内节点数量，用于估算高度
   */
  itemCount?: number
  /**
   * size: 单链接尺寸，缺省 S
   */
  size?: LinkSize
}

export interface SizePreset extends Size {
  /**
   * id: 预设标识
   */
  id: string
  /**
   * label: 菜单里显示的名称
   */
  label: string
}

export const LINK_SIZES: Record<LinkSize, Size> = {
  S: { w: 1, h: 1 },
  M: { w: 2, h: 1 },
  L: { w: 2, h: 2 },
}

/** 根据占用的格子数反推单链接尺寸（用户自由缩放过的也能归类） */
export function linkSizeOf(size: Size): LinkSize {
  if (size.h >= 2 && size.w >= 2) return 'L'
  if (size.w >= 2) return 'M'
  return 'S'
}

const preset = (w: number, h: number, name?: string): SizePreset => ({
  id: `${w}x${h}`,
  label: name ? `${name} · ${w}×${h}` : `${w}×${h}`,
  w,
  h,
})

/** 各组件在右键菜单里可选的尺寸（同时也可以在编辑模式下拖右下角自由缩放） */
export const SIZE_PRESETS: Record<WidgetType, SizePreset[]> = {
  link: [preset(1, 1, '小'), preset(2, 1, '中'), preset(2, 2, '大')],
  linkGroup: [preset(2, 2, '小'), preset(3, 3, '中'), preset(4, 4, '大'), preset(4, 2, '宽'), preset(2, 4, '高')],
  clock: [preset(2, 1, '小'), preset(3, 1, '中'), preset(3, 2, '大'), preset(4, 2, '宽')],
  todo: [preset(2, 3, '小'), preset(3, 4, '中'), preset(4, 5, '大')],
  search: [preset(4, 1, '小'), preset(6, 1, '中'), preset(12, 1, '通栏')],
  rss: [preset(3, 3, '小'), preset(3, 4, '中'), preset(4, 5, '大'), preset(4, 3, '宽')],
  weather: [preset(2, 1, '小'), preset(2, 2, '中'), preset(3, 2, '宽'), preset(4, 2, '大')],
}

/** 各组件缩放时的最小格子数 */
export const MIN_SIZE: Record<WidgetType, Size> = {
  link: { w: 1, h: 1 },
  linkGroup: { w: 2, h: 2 },
  clock: { w: 2, h: 1 },
  todo: { w: 2, h: 2 },
  search: { w: 3, h: 1 },
  rss: { w: 2, h: 2 },
  weather: { w: 2, h: 1 },
}

/** 各组件的默认网格尺寸 */
export function defaultSize(type: WidgetType, options: SizeOptions = {}): Size {
  switch (type) {
    case 'link':
      return { ...LINK_SIZES[options.size ?? 'S'] }
    case 'linkGroup': {
      // 标题约 44px，每个节点约 32px；一格高 88 + 间距 8
      const count = options.itemCount ?? 0
      const rows = Math.ceil((44 + count * 32 + 8) / (ROW_HEIGHT + GRID_MARGIN))
      return { w: 3, h: Math.min(6, Math.max(2, rows)) }
    }
    case 'clock':
      return { w: 3, h: 1 }
    case 'todo':
      return { w: 3, h: 4 }
    case 'search':
      return { w: 6, h: 1 }
    case 'rss':
      return { w: 3, h: 4 }
    case 'weather':
      return { w: 3, h: 2 }
  }
}

/** 两个网格区域是否重叠 */
export function overlaps(a: GridPosition, b: GridPosition): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
}

/** 在已占用区域之外找到第一个放得下 size 的位置（先按行再按列扫描） */
export function findFreeSlot(
  occupied: GridPosition[],
  size: Size,
  cols: number = GRID_COLS,
): { x: number; y: number } {
  const w = Math.min(size.w, cols)
  const maxY = occupied.reduce((max, p) => Math.max(max, p.y + p.h), 0)
  for (let y = 0; y <= maxY; y++) {
    for (let x = 0; x + w <= cols; x++) {
      const candidate = { x, y, w, h: size.h }
      if (!occupied.some((p) => overlaps(candidate, p))) return { x, y }
    }
  }
  return { x: 0, y: maxY }
}

/** 依次为多个组件分配位置，后一个会避开前一个，形成从左到右、从上到下的自动排布 */
export function placeSequentially(
  existing: GridPosition[],
  sizes: Size[],
  cols: number = GRID_COLS,
): GridPosition[] {
  const occupied = [...existing]
  const result: GridPosition[] = []
  for (const size of sizes) {
    const w = Math.min(size.w, cols)
    const pos = { ...findFreeSlot(occupied, { w, h: size.h }, cols), w, h: size.h }
    occupied.push(pos)
    result.push(pos)
  }
  return result
}

/** 把尺寸改成 size：宽度超出右边界时整体左移，保证不越界 */
export function resizedLayout(layout: GridPosition, size: Size, cols: number = GRID_COLS): GridPosition {
  const w = Math.min(Math.max(1, size.w), cols)
  const h = Math.max(1, size.h)
  return { x: Math.min(layout.x, cols - w), y: layout.y, w, h }
}

/**
 * 消除重叠：pinned 先占位，其余按"从上到下、从左到右"依次放置，
 * 和已放置的组件重叠时向下推到它的下方。缩放某个组件后用它把被挤到的组件顺势推开。
 */
export function pushDownOverlaps<T extends { layout: GridPosition }>(items: T[], pinned?: T): T[] {
  const order = items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      if (a.item === pinned) return -1
      if (b.item === pinned) return 1
      return a.item.layout.y - b.item.layout.y || a.item.layout.x - b.item.layout.x
    })
  const placed: GridPosition[] = []
  const result: T[] = new Array<T>(items.length)
  for (const { item, index } of order) {
    let layout = item.layout
    for (let hit = placed.find((p) => overlaps(layout, p)); hit; hit = placed.find((p) => overlaps(layout, p))) {
      layout = { ...layout, y: hit.y + hit.h }
    }
    placed.push(layout)
    result[index] = layout === item.layout ? item : ({ ...item, layout } as T)
  }
  return result
}
