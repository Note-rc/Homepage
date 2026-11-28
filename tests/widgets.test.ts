import { beforeEach, describe, expect, it } from 'vitest'
import { applyImportDocument } from '@/importers/apply'
import { normalizeImportDocument } from '@/importers/parseImportDocument'
import { createEmptyAppData, createPage, livePages } from '@/lib/appData'
import { exportImportDocument } from '@/exporters'
import { overlaps } from '@/lib/layout'
import { createWidget, createWidgetsPlaced } from '@/lib/widgets'
import { useAppStore } from '@/store/useAppStore'
import { mergeAppData } from '@/sync/merge'
import { importDocumentSchema, type ImportDocument } from '@/types/import'
import type { AppData, Widget } from '@/types/data'

/** 两个页面：首页（含若干组件）与空的「工作」 */
function setup(widgets: Widget[]): { data: AppData; homeId: string; workId: string } {
  const base = createEmptyAppData(1000)
  const home = { ...base.pages[0]!, widgets, updatedAt: 1000 }
  const work = createPage('工作', 1000)
  const data = { ...base, pages: [home, work] }
  useAppStore.setState({ data, activePageId: home.id, ready: true })
  return { data, homeId: home.id, workId: work.id }
}

const rss = (title: string, x = 0, y = 0): Widget =>
  createWidget({ type: 'rss', props: { title, feedUrl: `https://example.com/${title}.xml` } }, { x, y, w: 3, h: 4 }, 1000)

describe('moveWidget：把组件移到另一个页面', () => {
  beforeEach(() => {
    useAppStore.setState({ data: createEmptyAppData(1), activePageId: '', ready: false })
  })

  it('原页面留下墓碑，目标页面得到同样内容、同样大小的新组件', () => {
    const widget = rss('a')
    const { homeId, workId } = setup([widget])

    expect(useAppStore.getState().moveWidget(homeId, widget.id, workId)).toBe(true)

    const { data } = useAppStore.getState()
    const home = data.pages.find((p) => p.id === homeId)!
    const work = data.pages.find((p) => p.id === workId)!
    expect(home.widgets.find((w) => w.id === widget.id)?.deleted).toBe(true)
    expect(work.widgets).toHaveLength(1)
    const moved = work.widgets[0]!
    expect(moved.id).not.toBe(widget.id)
    expect(moved.props).toEqual(widget.props)
    expect(moved.layout).toMatchObject({ w: 3, h: 4 })
    expect(moved.deleted).toBeFalsy()
    expect(moved.updatedAt).toBeGreaterThan(widget.updatedAt)
    expect(data.updatedAt).toBeGreaterThan(1000)
  })

  it('目标页面已有组件时，放到空位而不是叠在上面', () => {
    const existing = rss('existing', 0, 0)
    const widget = rss('moving', 0, 0)
    const { homeId, workId } = setup([widget])
    useAppStore.setState((s) => ({
      data: { ...s.data, pages: s.data.pages.map((p) => (p.id === workId ? { ...p, widgets: [existing] } : p)) },
    }))

    useAppStore.getState().moveWidget(homeId, widget.id, workId)

    const work = useAppStore.getState().data.pages.find((p) => p.id === workId)!
    const live = work.widgets.filter((w) => !w.deleted)
    expect(live).toHaveLength(2)
    expect(overlaps(live[0]!.layout, live[1]!.layout)).toBe(false)
  })

  it('链接组等带内容的组件整体移动，内容不丢', () => {
    const group = createWidget(
      { type: 'linkGroup', props: { title: '文档', items: [{ id: 'n1', type: 'link', title: 'MDN', url: 'https://developer.mozilla.org' }] } },
      { x: 0, y: 0, w: 3, h: 3 },
      1000,
    )
    const { homeId, workId } = setup([group])
    useAppStore.getState().moveWidget(homeId, group.id, workId)
    const moved = useAppStore.getState().data.pages.find((p) => p.id === workId)!.widgets[0]!
    expect(moved.type === 'linkGroup' && moved.props.items).toHaveLength(1)
  })

  it('同一页面、不存在的组件、已删除的页面都不会改动数据', () => {
    const widget = rss('a')
    const { homeId, workId } = setup([widget])
    const before = useAppStore.getState().data

    expect(useAppStore.getState().moveWidget(homeId, widget.id, homeId)).toBe(false)
    expect(useAppStore.getState().moveWidget(homeId, 'missing', workId)).toBe(false)
    expect(useAppStore.getState().moveWidget(homeId, widget.id, 'missing')).toBe(false)
    expect(useAppStore.getState().data).toBe(before)

    useAppStore.setState((s) => ({ data: { ...s.data, pages: s.data.pages.map((p) => (p.id === workId ? { ...p, deleted: true } : p)) } }))
    const withDeleted = useAppStore.getState().data
    expect(useAppStore.getState().moveWidget(homeId, widget.id, workId)).toBe(false)
    expect(useAppStore.getState().data).toBe(withDeleted)
  })

  it('移动后和旧版本同步合并，不会在原页面"复活"', () => {
    const widget = rss('a')
    const { data: before, homeId, workId } = setup([widget])
    useAppStore.getState().moveWidget(homeId, widget.id, workId)
    const merged = mergeAppData(useAppStore.getState().data, before)
    const home = merged.pages.find((p) => p.id === homeId)!
    expect(home.widgets.filter((w) => !w.deleted)).toHaveLength(0)
    expect(livePages(merged).find((p) => p.id === workId)?.widgets.filter((w) => !w.deleted)).toHaveLength(1)
  })
})

describe('新组件的导入与导出', () => {
  const doc: ImportDocument = {
    format: 'homepage-import/v1',
    pages: [
      {
        title: '资讯',
        widgets: [
          { type: 'rss', title: '少数派', url: 'https://sspai.com/feed' },
          { type: 'weather' },
          { type: 'link', title: 'GitHub', url: 'https://github.com' },
        ],
      },
    ],
  }

  it('zod 校验通过，解析后内容不变', () => {
    expect(importDocumentSchema.safeParse(doc).success).toBe(true)
    const result = normalizeImportDocument(doc)
    expect(result.issues).toEqual([])
    expect(result.doc?.pages[0]?.widgets).toEqual(doc.pages[0]?.widgets)
    expect(result.stats).toEqual({ pages: 1, widgets: 3, links: 1 })
  })

  it('rss 缺少或写错 url 时跳过并给出路径；缺 title 用域名；用别名字段会提示', () => {
    const result = normalizeImportDocument({
      format: 'homepage-import/v1',
      pages: [
        {
          title: '首页',
          widgets: [
            { type: 'rss', title: '没地址' },
            { type: 'rss', title: '坏地址', url: 'not a url' },
            { type: 'rss', feedUrl: 'sspai.com/feed' },
            { type: 'clock' },
          ],
        },
      ],
    })
    const errors = result.issues.filter((i) => i.level === 'error')
    expect(errors.map((e) => e.path)).toEqual(['pages[0].widgets[0].url', 'pages[0].widgets[1].url'])
    expect(result.doc?.pages[0]?.widgets).toEqual([{ type: 'rss', title: 'sspai.com', url: 'https://sspai.com/feed' }, { type: 'clock' }])
    expect(result.issues.some((i) => i.level === 'warning' && i.path.endsWith('.feedUrl'))).toBe(true)
  })

  it('只有 RSS / 天气、没有链接的文档也能导入', () => {
    const result = normalizeImportDocument({ format: 'homepage-import/v1', pages: [{ title: '首页', widgets: [{ type: 'rss', title: 'a', url: 'https://a.com/feed' }, { type: 'weather' }] }] })
    expect(result.doc).not.toBeNull()
    expect(result.issues.filter((i) => i.level === 'error')).toEqual([])
  })

  it('导入后生成 rss / weather 组件，再导出得到原来的文档', () => {
    const { data } = applyImportDocument(createEmptyAppData(1), doc, { mode: 'append', dedupe: false }, 2)
    const widgets = livePages(data)[0]!.widgets
    expect(widgets.map((w) => w.type)).toEqual(['rss', 'weather', 'link'])
    expect(widgets[0]?.type === 'rss' && widgets[0].props).toEqual({ title: '少数派', feedUrl: 'https://sspai.com/feed' })

    const exported = exportImportDocument(data)
    expect(importDocumentSchema.safeParse(exported).success).toBe(true)
    expect(exported.pages[0]?.widgets).toHaveLength(3)
    expect(exported.pages[0]?.widgets).toEqual(expect.arrayContaining(doc.pages[0]!.widgets))
  })

  it('去重时跳过已经订阅过的地址', () => {
    const base = createEmptyAppData(1)
    const page = base.pages[0]!
    const data = { ...base, pages: [{ ...page, widgets: createWidgetsPlaced([], [{ type: 'rss', props: { title: '少数派', feedUrl: 'https://www.sspai.com/feed/' } }]) }] }
    const { data: next, summary } = applyImportDocument(data, doc, { mode: 'merge', dedupe: true }, 3)
    expect(summary.linksSkipped).toBe(1)
    const types = livePages(next)[0]!.widgets.map((w) => w.type)
    expect(types.filter((t) => t === 'rss')).toHaveLength(1)
  })
})
