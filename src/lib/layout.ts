import { msg, type PlainMsgKey, type TFunction } from '@/i18n'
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
   * name: 尺寸名称（翻译键，菜单里用 sizePresetLabel 生成显示文案）；没有时只显示 w×h
   */
  name?: PlainMsgKey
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

const preset = (w: number, h: number, name?: PlainMsgKey): SizePreset => ({ id: `${w}x${h}`, name, w, h })

/** 右键菜单里显示的尺寸名称，如「小 · 2×2」 */
export function sizePresetLabel(preset: SizePreset, t: TFunction): string {
  return preset.name ? `${t(preset.name)} · ${preset.w}×${preset.h}` : `${preset.w}×${preset.h}`
}

const SMALL = msg('小')
const MEDIUM = msg('中')
const LARGE = msg('大')
const WIDE = msg('宽')
const TALL = msg('高')
const FULL = msg('通栏')

/** 各组件在右键菜单里可选的尺寸（同时也可以在编辑模式下拖右下角自由缩放） */
export const SIZE_PRESETS: Record<WidgetType, SizePreset[]> = {
  link: [preset(1, 1, SMALL), preset(2, 1, MEDIUM), preset(2, 2, LARGE)],
  linkGroup: [preset(2, 2, SMALL), preset(3, 3, MEDIUM), preset(4, 4, LARGE), preset(4, 2, WIDE), preset(2, 4, TALL)],
  clock: [preset(2, 1, SMALL), preset(3, 1, MEDIUM), preset(3, 2, LARGE), preset(4, 2, WIDE)],
  todo: [preset(2, 3, SMALL), preset(3, 4, MEDIUM), preset(4, 5, LARGE)],
  search: [preset(4, 1, SMALL), preset(6, 1, MEDIUM), preset(12, 1, FULL)],
  rss: [preset(3, 3, SMALL), preset(3, 4, MEDIUM), preset(4, 5, LARGE), preset(4, 3, WIDE)],
  weather: [preset(2, 1, SMALL), preset(2, 2, MEDIUM), preset(3, 2, WIDE), preset(4, 2, LARGE)],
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

/**
 * 「整齐排列」的排布：按阅读顺序（先 y 后 x）依次放进第一个放得下的格子，每行靠左对齐、空位自动补上，
 * 但**行不需要占满**：组件原来的 y 不同就表示不在同一行，上一行没排满也会另起一行。
 *
 * 规则：
 * - 和前一个组件 y 相同：接在它后面；这一行放不下时折到下一行（跟手机桌面一样把后面的顶下去）
 * - y 比前一个大：另起一行，起点是它原来所在的行，但不会高于上一行的下一行，也不会越过现有内容留出空行
 * - 例外：上一行已经折行（溢出到了下一行），这一行就接着排。这样往排满的行里插入一个组件，
 *   会像文字排版一样把后面的依次顶下去，而不是每一行都多出一个孤零零的组件
 *
 * 排好的结果再排一次不会变化，所以可以放心用在每次变更之后。
 *
 * @param boxes 排布前的位置（只用来决定顺序和行）；尺寸决定占用的格子
 * @param cols 网格列数
 * @returns 和 boxes 一一对应的新位置
 */
export function flowLayout(boxes: readonly GridPosition[], cols: number = GRID_COLS): GridPosition[] {
  const order = boxes
    .map((box, index) => ({ box, index }))
    .sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x || a.index - b.index)
  const taken: boolean[][] = []
  const isFree = (x: number, y: number, w: number, h: number): boolean => {
    for (let r = y; r < y + h; r++) {
      const row = taken[r]
      if (!row) continue
      for (let c = x; c < x + w; c++) if (row[c]) return false
    }
    return true
  }
  const result = new Array<GridPosition>(boxes.length)
  /** 当前这一行（原来 y 相同的一批组件）：orig 是原来的 y，start 是第一个组件实际放到的行，wrapped 表示是否折到了下一行 */
  let line = { orig: -Infinity, start: -1, wrapped: false }
  let prev: GridPosition | undefined
  let bottom = 0
  for (const { box, index } of order) {
    const w = Math.min(Math.max(1, box.w), cols)
    const h = Math.max(1, box.h)
    let from = 0
    if (prev) {
      from = prev.y * cols + prev.x + prev.w
      if (box.y > line.orig) {
        if (!line.wrapped) from = Math.max(prev.y + 1, Math.min(box.y, bottom)) * cols
        line = { orig: box.y, start: -1, wrapped: false }
      }
    } else {
      line = { orig: box.y, start: -1, wrapped: false }
    }
    let x = 0
    let y = 0
    for (let i = from; ; i++) {
      x = i % cols
      y = Math.floor(i / cols)
      if (x + w <= cols && isFree(x, y, w, h)) break
    }
    if (line.start < 0) line.start = y
    else if (y > line.start) line.wrapped = true
    for (let r = y; r < y + h; r++) {
      const row = (taken[r] ??= [])
      for (let c = x; c < x + w; c++) row[c] = true
    }
    bottom = Math.max(bottom, y + h)
    prev = { x, y, w, h }
    result[index] = prev
  }
  return result
}
