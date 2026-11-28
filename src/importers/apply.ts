import { t } from '@/i18n'
import { createPage } from '@/lib/appData'
import { newId } from '@/lib/id'
import { urlKey } from '@/lib/url'
import { collectFeedUrls, collectUrls, createWidgetsPlaced, type WidgetDraft } from '@/lib/widgets'
import type {
  AppData,
  FolderItem,
  HeadingItem,
  LinkItem,
  LinkNode,
  Page,
  Widget,
} from '@/types/data'
import type {
  ImportDocument,
  ImportFolder,
  ImportHeading,
  ImportLink,
  ImportLinkNode,
  ImportPage,
  ImportWidget,
} from '@/types/import'

/**
 * 导入方式：
 * append 作为新页面追加；merge 并入同名页面（没有同名页面则新建）；replace 替换全部现有页面
 */
export type ImportMode = 'append' | 'merge' | 'replace'

export interface ApplyOptions {
  /**
   * mode: 导入方式
   */
  mode: ImportMode
  /**
   * dedupe: 是否跳过与现有数据 URL 相同的链接（按规范化 URL 判断），replace 模式下无意义
   */
  dedupe: boolean
}

export interface ApplySummary {
  /**
   * pagesAdded: 新增的页面数
   */
  pagesAdded: number
  /**
   * widgetsAdded: 新增的组件数
   */
  widgetsAdded: number
  /**
   * linksAdded: 新增的链接数
   */
  linksAdded: number
  /**
   * linksSkipped: 因重复被跳过的链接数
   */
  linksSkipped: number
}

export interface PageDraft {
  /**
   * title: 页面名称
   */
  title: string
  /**
   * widgets: 页面内的组件草稿，按顺序自动排布
   */
  widgets: WidgetDraft[]
}

// ---------------------------------------------------------------------------
// ImportDocument -> 草稿
// ---------------------------------------------------------------------------

function toLinkItem(link: ImportLink): LinkItem {
  const item: LinkItem = { id: newId(), type: 'link', title: link.title, url: link.url }
  if (link.icon) item.icon = link.icon
  if (link.color) item.color = link.color
  if (link.openInNewTab !== undefined) item.openInNewTab = link.openInNewTab
  if (link.tags?.length) item.tags = link.tags
  return item
}

function toHeading(heading: ImportHeading): HeadingItem {
  return { id: newId(), type: 'heading', title: heading.title }
}

function toNode(node: ImportLinkNode): LinkNode {
  if (node.type === 'link') return toLinkItem(node)
  if (node.type === 'heading') return toHeading(node)
  const folder: ImportFolder = node
  const result: FolderItem = {
    id: newId(),
    type: 'folder',
    title: folder.title,
    children: folder.children.map((c) => (c.type === 'link' ? toLinkItem(c) : toHeading(c))),
  }
  return result
}

function toDraft(widget: ImportWidget): WidgetDraft {
  switch (widget.type) {
    case 'link': {
      const { id: _id, type: _type, ...props } = toLinkItem(widget)
      void _id
      void _type
      return { type: 'link', props, size: widget.size }
    }
    case 'linkGroup':
      return { type: 'linkGroup', props: { title: widget.title, items: widget.items.map(toNode) } }
    case 'clock':
      return { type: 'clock', props: {} }
    case 'todo':
      return { type: 'todo', props: { title: t('待办'), items: [] } }
    case 'search':
      return { type: 'search', props: { engine: 'google' } }
    case 'weather':
      return { type: 'weather', props: {} }
    case 'rss':
      return { type: 'rss', props: { title: widget.title, feedUrl: widget.url } }
  }
}

export function importDocumentToDrafts(doc: ImportDocument): PageDraft[] {
  return doc.pages.map((page: ImportPage) => ({ title: page.title, widgets: page.widgets.map(toDraft) }))
}

// ---------------------------------------------------------------------------
// 去重
// ---------------------------------------------------------------------------

/** 去掉草稿里 URL 已存在的链接，空文件夹 / 空链接组 / 空页面一并去掉 */
function dedupeDrafts(
  drafts: PageDraft[],
  existing: Set<string>,
  counter: { skipped: number },
): PageDraft[] {
  const keep = (url: string): boolean => {
    if (existing.has(urlKey(url))) {
      counter.skipped++
      return false
    }
    return true
  }

  const result: PageDraft[] = []
  for (const page of drafts) {
    const widgets: WidgetDraft[] = []
    for (const draft of page.widgets) {
      if (draft.type === 'link') {
        if (keep(draft.props.url)) widgets.push(draft)
      } else if (draft.type === 'linkGroup') {
        const items: LinkNode[] = []
        for (const node of draft.props.items) {
          if (node.type === 'link') {
            if (keep(node.url)) items.push(node)
          } else if (node.type === 'folder') {
            const children = node.children.filter((c) => c.type !== 'link' || keep(c.url))
            if (children.some((c) => c.type === 'link')) items.push({ ...node, children })
          } else {
            items.push(node)
          }
        }
        if (items.some((n) => n.type !== 'heading')) {
          widgets.push({ ...draft, props: { ...draft.props, items } })
        }
      } else if (draft.type === 'rss') {
        if (keep(draft.props.feedUrl)) widgets.push(draft)
      } else {
        widgets.push(draft)
      }
    }
    if (widgets.length) result.push({ title: page.title, widgets })
  }
  return result
}

function countLinks(widgets: WidgetDraft[]): number {
  let n = 0
  for (const w of widgets) {
    if (w.type === 'link') n++
    else if (w.type === 'linkGroup') {
      for (const node of w.props.items) {
        if (node.type === 'link') n++
        else if (node.type === 'folder') n += node.children.filter((c) => c.type === 'link').length
      }
    }
  }
  return n
}

// ---------------------------------------------------------------------------
// 写入
// ---------------------------------------------------------------------------

function placeDrafts(existing: Widget[], drafts: WidgetDraft[], now: number): Widget[] {
  const occupied = existing.filter((w) => !w.deleted).map((w) => w.layout)
  return createWidgetsPlaced(occupied, drafts, now)
}

/** 把导入文档写入 AppData，返回新的 AppData（不修改入参）与统计 */
export function applyImportDocument(
  data: AppData,
  doc: ImportDocument,
  options: ApplyOptions,
  now = Date.now(),
): { data: AppData; summary: ApplySummary } {
  let drafts = importDocumentToDrafts(doc)
  const counter = { skipped: 0 }

  if (options.dedupe && options.mode !== 'replace') {
    const existing = new Set<string>()
    for (const page of data.pages) {
      if (page.deleted) continue
      for (const url of [...collectUrls(page.widgets), ...collectFeedUrls(page.widgets)]) existing.add(urlKey(url))
    }
    drafts = dedupeDrafts(drafts, existing, counter)
  }

  const summary: ApplySummary = { pagesAdded: 0, widgetsAdded: 0, linksAdded: 0, linksSkipped: counter.skipped }
  let pages: Page[] = data.pages.map((p) => ({ ...p }))

  if (options.mode === 'replace') {
    pages = pages.map((p) => (p.deleted ? p : { ...p, deleted: true, updatedAt: now }))
  }

  // 全新安装时只有一个空的"首页"：追加导入的第一个页面直接用它，而不是留下一个空白页
  const live = pages.filter((p) => !p.deleted)
  const blankIndex =
    options.mode === 'append' && live.length === 1 && live[0]!.widgets.every((w) => w.deleted) ? pages.indexOf(live[0]!) : -1
  let blankUsed = false

  for (const draft of drafts) {
    summary.linksAdded += countLinks(draft.widgets)
    summary.widgetsAdded += draft.widgets.length

    let target = -1
    if (options.mode === 'merge') {
      target = pages.findIndex((p) => !p.deleted && p.title.trim() === draft.title.trim())
    } else if (blankIndex >= 0 && !blankUsed) {
      target = blankIndex
      blankUsed = true
    }

    const page = target >= 0 ? pages[target] : undefined
    if (page) {
      pages[target] = {
        ...page,
        title: options.mode === 'merge' ? page.title : draft.title,
        widgets: [...page.widgets, ...placeDrafts(page.widgets, draft.widgets, now)],
        updatedAt: now,
      }
    } else {
      const created = createPage(draft.title, now)
      created.widgets = placeDrafts([], draft.widgets, now)
      pages.push(created)
      summary.pagesAdded++
    }
  }

  if (!pages.some((p) => !p.deleted)) pages.push(createPage(t('首页'), now))
  return { data: { ...data, pages, updatedAt: now }, summary }
}
