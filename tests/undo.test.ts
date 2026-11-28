import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createEmptyAppData, createPage } from '@/lib/appData'
import { overlaps } from '@/lib/layout'
import { revertChanges } from '@/lib/undo'
import { createWidget, takeLinkNode } from '@/lib/widgets'
import { clearUndoHistory, peekUndoLabel, useAppStore } from '@/store/useAppStore'
import { mergeAppData } from '@/sync/merge'
import type { AppData, GridPosition, LinkItem, LinkNode, Widget } from '@/types/data'

const box = (x: number, y: number, w = 1, h = 1): GridPosition => ({ x, y, w, h })
const link = (title: string, layout: GridPosition, now = 1000): Widget =>
  createWidget({ type: 'link', props: { title, url: `https://${title}.example.com` } }, layout, now)
const group = (title: string, items: LinkNode[], layout = box(0, 0, 3, 3)): Widget =>
  createWidget({ type: 'linkGroup', props: { title, items } }, layout, 1000)
const node = (id: string, url = id): LinkItem => ({ type: 'link', id, title: id, url: `https://${url}.example.com` })

const store = () => useAppStore.getState()
let clock = 2_000_000
/** 推进假时钟：撤销要靠时间戳比"墓碑"更新，测试里手动控制 */
const tick = () => vi.setSystemTime((clock += 1000))

function load(widgets: Widget[]): { pageId: string; otherId: string } {
  const base = createEmptyAppData(1000)
  const home = { ...base.pages[0]!, widgets, updatedAt: 1000 }
  const other = createPage('工作', 1000)
  useAppStore.setState({ data: { ...base, pages: [home, other] }, activePageId: home.id, ready: true })
  clearUndoHistory()
  return { pageId: home.id, otherId: other.id }
}
const widgetsOf = (pageId: string, data: AppData = store().data) => data.pages.find((p) => p.id === pageId)!.widgets
const live = (pageId: string) => widgetsOf(pageId).filter((w) => !w.deleted)
const noOverlap = (items: Widget[]) => items.every((a, i) => items.slice(i + 1).every((b) => !overlaps(a.layout, b.layout)))

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  tick()
})
afterEach(() => vi.useRealTimers())

describe('撤销：删除组件', () => {
  it('删除后撤销，组件回到原来的位置，时间戳比删除时更新', () => {
    const a = link('a', box(0, 0))
    const b = link('b', box(1, 0))
    const { pageId } = load([a, b])

    expect(store().removeWidgets(pageId, [a.id])).toBe(true)
    expect(peekUndoLabel()).toBe('删除「a」')
    expect(live(pageId).map((w) => w.id)).toEqual([b.id])
    const tombstoneAt = widgetsOf(pageId).find((w) => w.id === a.id)!.updatedAt

    tick()
    expect(store().undo()).toBe('删除「a」')
    const restored = live(pageId).find((w) => w.id === a.id)!
    expect(restored.layout).toEqual(a.layout)
    expect(restored.updatedAt).toBeGreaterThan(tombstoneAt)
    expect(store().undo()).toBeNull()
  })

  it('删除已经同步到云端后再撤销：合并时不会被云端的墓碑再次删掉', () => {
    const a = link('a', box(0, 0))
    const { pageId } = load([a])
    store().removeWidgets(pageId, [a.id])
    const cloud = store().data // 云端此刻拿到的是带墓碑的版本

    tick()
    store().undo()
    const local = store().data

    for (const merged of [mergeAppData(local, cloud), mergeAppData(cloud, local)]) {
      expect(widgetsOf(pageId, merged).filter((w) => !w.deleted).map((w) => w.id)).toEqual([a.id])
    }
  })

  it('批量删除是一次操作，一次撤销全部回来', () => {
    const items = ['a', 'b', 'c'].map((t, i) => link(t, box(i, 0)))
    const { pageId } = load(items)
    expect(store().removeWidgets(pageId, [items[0]!.id, items[1]!.id])).toBe(true)
    expect(peekUndoLabel()).toBe('删除 2 个组件')
    expect(live(pageId)).toHaveLength(1)

    tick()
    store().undo()
    expect(live(pageId).map((w) => w.id).sort()).toEqual(items.map((w) => w.id).sort())
  })

  it('不存在或已经删除的组件：不改数据、不产生撤销记录', () => {
    const a = link('a', box(0, 0))
    const { pageId } = load([a])
    store().removeWidgets(pageId, [a.id])
    clearUndoHistory()
    const before = store().data

    expect(store().removeWidgets(pageId, [a.id])).toBe(false)
    expect(store().removeWidgets(pageId, ['missing'])).toBe(false)
    expect(store().data).toBe(before)
    expect(peekUndoLabel()).toBeUndefined()
  })

  it('还原时原来的位置被后来的组件占了：把它们向下推开，不重叠', () => {
    const [a, b, c] = [link('a', box(0, 0)), link('b', box(1, 0)), link('c', box(2, 0))] as [Widget, Widget, Widget]
    const { pageId } = load([a, b, c])
    store().removeWidgets(pageId, [a.id])
    // 「整齐排列」下其余组件会自动靠拢，补上被删除的位置
    tick()
    store().applyLayouts(pageId, [
      { id: b.id, layout: box(0, 0) },
      { id: c.id, layout: box(1, 0) },
    ])
    const movedC = live(pageId).find((w) => w.id === c.id)!

    tick()
    store().undo()
    const now = live(pageId)
    expect(noOverlap(now)).toBe(true)
    expect(now.find((w) => w.id === a.id)!.layout).toEqual(box(0, 0))
    expect(now.find((w) => w.id === b.id)!.layout).toEqual(box(0, 1)) // 被占了位置的往下让
    expect(now.find((w) => w.id === c.id)).toBe(movedC) // 没受影响的组件原样不动
  })

  it('撤销只还原这次操作碰过的内容，之后对别的组件的修改保留', () => {
    const a = link('a', box(0, 0))
    const b = link('b', box(1, 0))
    const { pageId } = load([a, b])
    store().removeWidgets(pageId, [a.id])
    tick()
    store().updateWidget(pageId, b.id, (w) => (w.type === 'link' ? { ...w, props: { ...w.props, title: 'b2' } } : w))

    tick()
    store().undo()
    const kept = live(pageId).find((w) => w.id === b.id)!
    expect(kept.type === 'link' && kept.props.title).toBe('b2')
    expect(live(pageId).some((w) => w.id === a.id)).toBe(true)
  })
})

describe('撤销：展开、合并、移动', () => {
  it('展开链接组后撤销：链接组回来，展开出来的单链接被删掉', () => {
    const g = group('开发', [node('one'), node('two')])
    const { pageId } = load([g])
    expect(store().explodeGroup(pageId, g.id)).toBe(true)
    expect(live(pageId).map((w) => w.type)).toEqual(['link', 'link'])
    expect(peekUndoLabel()).toBe('展开链接组「开发」')

    tick()
    store().undo()
    expect(live(pageId).map((w) => w.id)).toEqual([g.id])
  })

  it('合并为链接组后撤销：原来的单链接都回来，新链接组被删掉', () => {
    const a = link('a', box(0, 0))
    const b = link('b', box(1, 0))
    const { pageId } = load([a, b])
    expect(store().mergeToGroup(pageId, [a.id, b.id], '常用')).toBe(true)
    expect(live(pageId).map((w) => w.type)).toEqual(['linkGroup'])

    tick()
    store().undo()
    expect(live(pageId).map((w) => w.id)).toEqual([a.id, b.id])
  })

  it('少于 2 个单链接不能合并，也不产生撤销记录', () => {
    const a = link('a', box(0, 0))
    const { pageId } = load([a])
    expect(store().mergeToGroup(pageId, [a.id], '组')).toBe(false)
    expect(peekUndoLabel()).toBeUndefined()
  })

  it('移到另一个页面后撤销：两个页面都恢复', () => {
    const a = link('a', box(0, 0))
    const { pageId, otherId } = load([a])
    expect(store().moveWidget(pageId, a.id, otherId)).toBe(true)
    expect(peekUndoLabel()).toBe('把「a」移到「工作」')
    expect(live(otherId)).toHaveLength(1)

    tick()
    store().undo()
    expect(live(pageId).map((w) => w.id)).toEqual([a.id])
    expect(live(otherId)).toHaveLength(0)
  })

  it('moveWidgets：批量移动，各自放到不重叠的空位；一次撤销全部回来', () => {
    const items = ['a', 'b', 'c'].map((t, i) => link(t, box(i, 0)))
    const { pageId, otherId } = load(items)
    expect(store().moveWidgets(pageId, items.map((w) => w.id), otherId)).toBe(3)
    expect(live(pageId)).toHaveLength(0)
    expect(live(otherId)).toHaveLength(3)
    expect(noOverlap(live(otherId))).toBe(true)
    expect(peekUndoLabel()).toBe('把 3 个组件移到「工作」')

    tick()
    store().undo()
    expect(live(pageId)).toHaveLength(3)
    expect(live(otherId)).toHaveLength(0)
  })

  it('moveWidgets：同一页面或页面不存在时返回 0', () => {
    const a = link('a', box(0, 0))
    const { pageId } = load([a])
    expect(store().moveWidgets(pageId, [a.id], pageId)).toBe(0)
    expect(store().moveWidgets(pageId, [a.id], 'missing')).toBe(0)
    expect(peekUndoLabel()).toBeUndefined()
  })
})

describe('链接组：删除节点、移出、加入', () => {
  const items = (): LinkNode[] => [
    node('l1'),
    { type: 'folder', id: 'f1', title: '夹', children: [node('l2')] },
  ]
  const itemsOf = (pageId: string, id: string) => {
    const w = widgetsOf(pageId).find((x) => x.id === id)!
    return w.type === 'linkGroup' ? w.props.items : []
  }

  it('removeNode 可以撤销，文件夹里的子项也一样', () => {
    const g = group('组', items())
    const { pageId } = load([g])
    expect(store().removeNode(pageId, g.id, 'l2')).toBe(true)
    expect(peekUndoLabel()).toBe('删除「l2」')
    expect(store().removeNode(pageId, g.id, 'missing')).toBe(false)

    tick()
    store().undo()
    expect(itemsOf(pageId, g.id)).toEqual(items())
  })

  it('takeLinkNode：取出顶层或文件夹里的链接，找不到时原样返回', () => {
    expect(takeLinkNode(items(), 'l1')).toEqual({ items: [items()[1]], link: node('l1') })
    expect(takeLinkNode(items(), 'l2')).toEqual({
      items: [items()[0], { type: 'folder', id: 'f1', title: '夹', children: [] }],
      link: node('l2'),
    })
    expect(takeLinkNode(items(), 'f1').link).toBeNull() // 文件夹本身不是链接
  })

  it('moveNodeOut：链接变回页面上的单链接，不带 id / type；撤销后回到组里', () => {
    const g = group('组', items())
    const { pageId } = load([g])
    expect(store().moveNodeOut(pageId, g.id, 'l2')).toBe(true)

    const tiles = live(pageId).filter((w) => w.type === 'link')
    expect(tiles).toHaveLength(1)
    expect(tiles[0]!.type === 'link' && tiles[0]!.props).toEqual({ title: 'l2', url: 'https://l2.example.com' })
    expect(noOverlap(live(pageId))).toBe(true)
    expect(itemsOf(pageId, g.id)).toEqual([node('l1'), { type: 'folder', id: 'f1', title: '夹', children: [] }])
    expect(peekUndoLabel()).toBe('把「l2」移出链接组')

    tick()
    store().undo()
    expect(live(pageId).map((w) => w.id)).toEqual([g.id])
    expect(itemsOf(pageId, g.id)).toEqual(items())
  })

  it('moveNodeOut：节点不存在时什么都不做', () => {
    const g = group('组', items())
    const { pageId } = load([g])
    const before = store().data
    expect(store().moveNodeOut(pageId, g.id, 'missing')).toBe(false)
    expect(store().moveNodeOut(pageId, g.id, 'f1')).toBe(false)
    expect(store().data).toBe(before)
  })

  it('addToGroup：单链接并入链接组末尾，页面上的磁贴被删除；撤销后都回来', () => {
    const g = group('文档', [node('mdn')])
    const a = link('a', box(3, 0))
    const b = link('b', box(4, 0))
    const { pageId } = load([g, a, b])

    expect(store().addToGroup(pageId, g.id, [a.id, b.id])).toEqual({ added: 2, skipped: 0 })
    expect(live(pageId).map((w) => w.id)).toEqual([g.id])
    const nodes = itemsOf(pageId, g.id)
    expect(nodes.map((n) => n.type === 'link' && n.title)).toEqual(['mdn', 'a', 'b'])
    expect(new Set(nodes.map((n) => n.id)).size).toBe(3) // 新节点有各自的 id
    expect(peekUndoLabel()).toBe('把 2 个链接加入「文档」')

    tick()
    store().undo()
    expect(live(pageId).map((w) => w.id).sort()).toEqual([g.id, a.id, b.id].sort())
    expect(itemsOf(pageId, g.id)).toEqual([node('mdn')])
  })

  it('addToGroup：网址已经在组里（包括文件夹里）的跳过，磁贴保留在页面上', () => {
    const g = group('组', items())
    const dupTop = link('l1', box(3, 0)) // https://l1.example.com 已在组里
    const dupFolder = link('l2', box(4, 0)) // 在文件夹里
    const fresh = link('new', box(5, 0))
    const { pageId } = load([g, dupTop, dupFolder, fresh])

    expect(store().addToGroup(pageId, g.id, [dupTop.id, dupFolder.id, fresh.id])).toEqual({ added: 1, skipped: 2 })
    expect(live(pageId).map((w) => w.id).sort()).toEqual([g.id, dupTop.id, dupFolder.id].sort())
    expect(peekUndoLabel()).toBe('把「new」加入「组」')
  })

  it('addToGroup：全部重复、目标不是链接组、选中的不是单链接时，不改数据也不产生撤销记录', () => {
    const g = group('组', [node('l1')])
    const dup = link('l1', box(3, 0))
    const rss = createWidget({ type: 'rss', props: { title: 'r', feedUrl: 'https://a.com/feed' } }, box(0, 3, 3, 3), 1000)
    const { pageId } = load([g, dup, rss])
    const before = store().data

    expect(store().addToGroup(pageId, g.id, [dup.id])).toEqual({ added: 0, skipped: 1 })
    expect(store().addToGroup(pageId, rss.id, [dup.id])).toEqual({ added: 0, skipped: 0 })
    expect(store().addToGroup(pageId, g.id, [rss.id])).toEqual({ added: 0, skipped: 0 })
    expect(store().addToGroup(pageId, 'missing', [dup.id])).toEqual({ added: 0, skipped: 0 })
    expect(store().data).toBe(before)
    expect(peekUndoLabel()).toBeUndefined()
  })

  it('选中里有两个相同网址的磁贴时，只加入一个', () => {
    const g = group('组', [node('x')])
    const a = createWidget({ type: 'link', props: { title: 'a', url: 'https://same.example.com' } }, box(3, 0), 1000)
    const b = createWidget({ type: 'link', props: { title: 'b', url: 'https://same.example.com' } }, box(4, 0), 1000)
    const { pageId } = load([g, a, b])
    expect(store().addToGroup(pageId, g.id, [a.id, b.id])).toEqual({ added: 1, skipped: 1 })
  })
})

describe('撤销记录本身', () => {
  it('最多保留 30 步，更早的被丢弃', () => {
    const items = Array.from({ length: 35 }, (_, i) => link(`l${i}`, box(i % 12, Math.floor(i / 12))))
    const { pageId } = load(items)
    for (const w of items) store().removeWidgets(pageId, [w.id])

    let undone = 0
    while (store().undo() !== null) undone++
    expect(undone).toBe(30)
    expect(live(pageId)).toHaveLength(30)
  })

  it('replaceData 整体换数据后清空撤销记录', () => {
    const a = link('a', box(0, 0))
    const { pageId } = load([a])
    store().removeWidgets(pageId, [a.id])
    store().replaceData(createEmptyAppData(5))
    expect(store().undo()).toBeNull()
  })

  it('没有任何可撤销的操作时返回 null', () => {
    load([])
    expect(store().undo()).toBeNull()
  })
})

describe('revertChanges', () => {
  it('这次操作没碰过任何页面时原样返回当前数据', () => {
    const data = createEmptyAppData(1000)
    expect(revertChanges(data, data, data, 5000)).toBe(data)
  })

  it('页面被删除的操作可以还原页面名称和删除状态；没改过页面属性时保留当前的', () => {
    const base = createEmptyAppData(1000)
    const page = { ...base.pages[0]!, title: '首页' }
    const before: AppData = { ...base, pages: [page] }
    const after: AppData = { ...base, pages: [{ ...page, deleted: true, updatedAt: 2000 }] }

    const reverted = revertChanges(after, before, after, 3000)
    expect(reverted.pages[0]!.deleted).toBeUndefined()
    expect(reverted.pages[0]!.updatedAt).toBe(3000)

    // 之后用户又给页面改了名：没有被这次操作改过的标题保留当前值
    const renamedAfter: AppData = { ...after, pages: [{ ...after.pages[0]!, deleted: undefined, title: '改名后' }] }
    const onlyWidgetsChanged: AppData = { ...before, pages: [{ ...page, updatedAt: 1500 }] }
    expect(revertChanges(renamedAfter, before, onlyWidgetsChanged, 4000).pages[0]!.title).toBe('改名后')
  })
})
