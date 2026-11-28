import { describe, expect, it } from 'vitest'
import { exportImportDocument } from '@/exporters'
import { applyImportDocument } from '@/importers/apply'
import { createEmptyAppData, sanitizeAppData } from '@/lib/appData'
import {
  GRID_COLS,
  SIZE_PRESETS,
  defaultSize,
  linkSizeOf,
  overlaps,
  pushDownOverlaps,
  resizedLayout,
} from '@/lib/layout'
import { createWidget } from '@/lib/widgets'
import { useAppStore } from '@/store/useAppStore'
import { SCHEMA_VERSION, type AppData, type GridPosition, type Widget } from '@/types/data'
import type { ImportDocument } from '@/types/import'

const box = (x: number, y: number, w: number, h: number): GridPosition => ({ x, y, w, h })
const link = (title: string, layout: GridPosition, now = 1000): Widget =>
  createWidget({ type: 'link', props: { title, url: `https://${title}.example.com` } }, layout, now)

function noOverlap(items: { layout: GridPosition }[]): boolean {
  return items.every((a, i) => items.slice(i + 1).every((b) => !overlaps(a.layout, b.layout)))
}

describe('链接尺寸（小 / 中 / 大）', () => {
  it('尺寸与格子大小互相对应', () => {
    expect(defaultSize('link', { size: 'S' })).toEqual({ w: 1, h: 1 })
    expect(defaultSize('link', { size: 'M' })).toEqual({ w: 2, h: 1 })
    expect(defaultSize('link', { size: 'L' })).toEqual({ w: 2, h: 2 })
    expect(linkSizeOf(box(0, 0, 1, 1))).toBe('S')
    expect(linkSizeOf(box(0, 0, 2, 1))).toBe('M')
    expect(linkSizeOf(box(0, 0, 2, 2))).toBe('L')
  })

  it('每种组件的预设都不超出网格列数', () => {
    for (const presets of Object.values(SIZE_PRESETS)) {
      for (const preset of presets) expect(preset.w).toBeLessThanOrEqual(GRID_COLS)
    }
  })
})

describe('resizedLayout', () => {
  it('放大后超出右边界时整体左移', () => {
    expect(resizedLayout(box(11, 0, 1, 1), { w: 2, h: 1 })).toEqual(box(10, 0, 2, 1))
    expect(resizedLayout(box(10, 3, 1, 1), { w: 4, h: 2 })).toEqual(box(8, 3, 4, 2))
  })

  it('宽度超过总列数时收缩到整行', () => {
    expect(resizedLayout(box(3, 0, 2, 2), { w: 20, h: 2 })).toEqual(box(0, 0, GRID_COLS, 2))
  })
})

describe('pushDownOverlaps', () => {
  it('固定的组件不动，被压到的组件向下让位且最终没有重叠', () => {
    const a = link('a', box(0, 0, 2, 1))
    const b = link('b', box(1, 0, 1, 1))
    const c = link('c', box(1, 1, 1, 1))
    const result = pushDownOverlaps([a, b, c], a)
    expect(result.find((w) => w.id === a.id)!.layout).toEqual(box(0, 0, 2, 1))
    expect(noOverlap(result)).toBe(true)
    expect(result.find((w) => w.id === b.id)!.layout.y).toBeGreaterThanOrEqual(1)
  })

  it('没有冲突时原样返回，不改动引用', () => {
    const a = link('a', box(0, 0, 1, 1))
    const b = link('b', box(1, 0, 1, 1))
    const result = pushDownOverlaps([a, b])
    expect(result[0]).toBe(a)
    expect(result[1]).toBe(b)
  })
})

describe('v1 → v2 数据迁移', () => {
  const v1: AppData = {
    ...createEmptyAppData(1),
    schemaVersion: 1,
    pages: [
      {
        id: 'p1',
        title: '首页',
        updatedAt: 1,
        widgets: [
          link('a', box(0, 0, 8, 6)),
          link('b', box(5, 3, 2, 2)), // 迁移后与 a 重叠，需要被推开
          { ...link('gone', box(0, 0, 2, 2)), deleted: true },
        ],
      },
    ],
  }

  it('坐标尺寸缩小一半、没有重叠、版本号升到最新', () => {
    const migrated = sanitizeAppData(v1)
    expect(migrated.schemaVersion).toBe(SCHEMA_VERSION)
    const live = migrated.pages[0]!.widgets.filter((w) => !w.deleted)
    expect(live.find((w) => w.props && 'title' in w.props && w.props.title === 'a')!.layout).toEqual(box(0, 0, 4, 3))
    expect(noOverlap(live)).toBe(true)
  })

  it('已经是新版本的数据不会被再次缩小', () => {
    const once = sanitizeAppData(v1)
    const twice = sanitizeAppData(once)
    expect(twice.pages[0]!.widgets.map((w) => w.layout)).toEqual(once.pages[0]!.widgets.map((w) => w.layout))
  })
})

describe('store：缩放与链接组内删除', () => {
  function load(widgets: Widget[]): string {
    const data = createEmptyAppData(1000)
    const page = data.pages[0]!
    useAppStore.setState({ data: { ...data, pages: [{ ...page, widgets }] }, activePageId: page.id })
    return page.id
  }
  const widgetsOf = (pageId: string) => useAppStore.getState().data.pages.find((p) => p.id === pageId)!.widgets

  it('resizeWidget：放大后挤到的邻居被推开，并刷新两者的 updatedAt', () => {
    const a = link('a', box(0, 0, 1, 1))
    const b = link('b', box(1, 0, 1, 1))
    const pageId = load([a, b])
    useAppStore.getState().resizeWidget(pageId, a.id, { w: 2, h: 1 })
    const [na, nb] = widgetsOf(pageId)
    expect(na!.layout).toEqual(box(0, 0, 2, 1))
    expect(nb!.layout.y).toBe(1)
    expect(na!.updatedAt).toBeGreaterThan(a.updatedAt)
    expect(nb!.updatedAt).toBeGreaterThan(b.updatedAt)
  })

  it('resizeWidget：尺寸没变化时不产生新数据', () => {
    const a = link('a', box(0, 0, 2, 1))
    const pageId = load([a])
    const before = useAppStore.getState().data
    useAppStore.getState().resizeWidget(pageId, a.id, { w: 2, h: 1 })
    expect(useAppStore.getState().data).toBe(before)
  })

  it('removeNode：能删除链接组里的链接，包括文件夹里的子项', () => {
    const group = createWidget(
      {
        type: 'linkGroup',
        props: {
          title: '组',
          items: [
            { type: 'link', id: 'l1', title: 'one', url: 'https://1.example.com' },
            {
              type: 'folder',
              id: 'f1',
              title: '夹',
              children: [{ type: 'link', id: 'l2', title: 'two', url: 'https://2.example.com' }],
            },
          ],
        },
      },
      box(0, 0, 3, 3),
      1000,
    )
    const pageId = load([group])
    useAppStore.getState().removeNode(pageId, group.id, 'l1')
    useAppStore.getState().removeNode(pageId, group.id, 'l2')
    const next = widgetsOf(pageId)[0]!
    expect(next.type === 'linkGroup' && next.props.items).toEqual([expect.objectContaining({ id: 'f1', children: [] })])
  })
})

describe('导入 / 导出的链接尺寸', () => {
  it('size: L 导入后占 2×2，导出时仍是 L', () => {
    const doc: ImportDocument = {
      format: 'homepage-import/v1',
      pages: [{ title: '页', widgets: [{ type: 'link', title: 'Big', url: 'https://big.example.com', size: 'L' }] }],
    }
    const { data } = applyImportDocument(createEmptyAppData(1), doc, { mode: 'append', dedupe: false }, 2)
    const widget = data.pages.flatMap((p) => p.widgets).find((w) => w.type === 'link')!
    expect(widget.layout).toMatchObject({ w: 2, h: 2 })
    const exported = exportImportDocument(data)
    const first = exported.pages.flatMap((p) => p.widgets)[0]
    expect(first).toMatchObject({ type: 'link', size: 'L' })
  })
})
