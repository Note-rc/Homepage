import { create } from 'zustand'
import { t } from '@/i18n'
import { createEmptyAppData, createPage, livePages, sanitizeAppData } from '@/lib/appData'
import { newId } from '@/lib/id'
import { placeSequentially, pushDownOverlaps, resizedLayout, type Size } from '@/lib/layout'
import { revertChanges } from '@/lib/undo'
import {
  createWidgetsPlaced,
  findNodeTitle,
  flattenLinks,
  takeLinkNode,
  toLinkItem,
  toLinkProps,
  widgetLabel,
  type WidgetDraft,
} from '@/lib/widgets'
import { applyImportDocument, type ApplyOptions, type ApplySummary } from '@/importers/apply'
import { getLocal, loadAppData, saveAppData, setLocal, subscribeAppData } from '@/storage/appStorage'
import type { AppData, GridPosition, LinkWidget, Page, Settings, Widget } from '@/types/data'
import type { ImportDocument } from '@/types/import'

const ACTIVE_PAGE_KEY = 'activePageId'
const SAVE_DEBOUNCE_MS = 300
/** 最多保留多少步可撤销的操作 */
const UNDO_LIMIT = 30

export interface LayoutPatch {
  /**
   * id: 组件 id
   */
  id: string
  /**
   * layout: 新的网格位置
   */
  layout: GridPosition
}

export interface AddToGroupResult {
  /**
   * added: 成功加入链接组的链接数
   */
  added: number
  /**
   * skipped: 链接组里已有相同网址而跳过的链接数
   */
  skipped: number
}

interface UndoEntry {
  /**
   * label: 操作名称，如「删除「GitHub」」，用于「已…」「已撤销：…」提示
   */
  label: string
  /**
   * before: 操作之前的数据
   */
  before: AppData
  /**
   * after: 操作之后的数据
   */
  after: AppData
}

/**
 * 撤销记录只放在内存里（刷新页面后清空），不进存储、不参与同步。
 * AppData 是不可变数据，记录前后两份引用几乎不占额外内存。
 */
let undoStack: UndoEntry[] = []

/** 最近一次可撤销操作的名称；没有可撤销的操作时为 undefined */
export function peekUndoLabel(): string | undefined {
  return undoStack.at(-1)?.label
}

/** 清空撤销记录 */
export function clearUndoHistory(): void {
  undoStack = []
}

function findWidget(data: AppData, pageId: string, widgetId: string): Widget | undefined {
  return data.pages.find((p) => p.id === pageId)?.widgets.find((w) => w.id === widgetId && !w.deleted)
}

interface AppState {
  ready: boolean
  data: AppData
  activePageId: string
  editMode: boolean

  init(): Promise<void>
  setActivePage(id: string): void
  setEditMode(value: boolean): void

  addPage(title: string): string
  renamePage(id: string, title: string): void
  deletePage(id: string): void
  movePage(id: string, direction: -1 | 1): void

  addDrafts(pageId: string, drafts: WidgetDraft[]): void
  updateWidget(pageId: string, widgetId: string, updater: (widget: Widget) => Widget): void
  /** 删除组件（软删除）；可撤销，有组件被删除时返回 true */
  removeWidgets(pageId: string, widgetIds: string[]): boolean
  /** 把组件移到另一个页面（保持大小，放在目标页面的第一个空位）；可撤销，成功返回 true */
  moveWidget(fromPageId: string, widgetId: string, toPageId: string): boolean
  /** 把多个组件移到另一个页面，依次放在目标页面的空位；可撤销，返回实际移动的数量 */
  moveWidgets(fromPageId: string, widgetIds: string[], toPageId: string): number
  resizeWidget(pageId: string, widgetId: string, size: Size): void
  /** 删除链接组里的一个节点（链接 / 标题 / 文件夹）；可撤销，成功返回 true */
  removeNode(pageId: string, widgetId: string, nodeId: string): boolean
  applyLayouts(pageId: string, patches: LayoutPatch[]): void
  /** 把链接组拆成单链接；可撤销，成功返回 true */
  explodeGroup(pageId: string, widgetId: string): boolean
  /** 把多个单链接合并成一个新的链接组；可撤销，成功返回 true */
  mergeToGroup(pageId: string, widgetIds: string[], title: string): boolean
  /** 把单链接并入已有的链接组（网址已在组里的跳过）；可撤销 */
  addToGroup(pageId: string, groupId: string, linkWidgetIds: string[]): AddToGroupResult
  /** 把链接从链接组里取出来，变回页面上的单链接；可撤销，成功返回 true */
  moveNodeOut(pageId: string, groupId: string, nodeId: string): boolean
  /** 撤销最近一次可撤销的操作；返回被撤销的操作名称，没有可撤销的操作时返回 null */
  undo(): string | null

  applyImport(doc: ImportDocument, options: ApplyOptions): ApplySummary
  replaceData(data: AppData): void
  updateSettings(patch: Partial<Settings>): void
}

/** 由其他来源（storage 事件、同步）写入的数据引用，订阅保存时据此跳过，避免回写循环 */
let externalData: AppData | null = null
let saveTimer: ReturnType<typeof setTimeout> | undefined
let initialized = false

/** 立即写盘（页面隐藏、同步之前调用），避免防抖里还没保存的修改丢失 */
export async function flushPendingSave(): Promise<void> {
  if (saveTimer === undefined) return
  clearTimeout(saveTimer)
  saveTimer = undefined
  await saveAppData(useAppStore.getState().data)
}

function pickActivePage(data: AppData, preferred: string): string {
  const pages = livePages(data)
  return pages.find((p) => p.id === preferred)?.id ?? pages[0]?.id ?? ''
}

function updatePageIn(data: AppData, pageId: string, now: number, fn: (page: Page) => Page): AppData {
  return {
    ...data,
    updatedAt: now,
    pages: data.pages.map((p) => (p.id === pageId ? { ...fn(p), updatedAt: now } : p)),
  }
}

export const useAppStore = create<AppState>((set, get) => {
  /** 统一的修改入口：生成新 AppData 并刷新 updatedAt */
  const commit = (producer: (data: AppData, now: number) => AppData) => {
    const now = Date.now()
    const next = producer(get().data, now)
    if (next === get().data) return
    set({ data: { ...next, updatedAt: now } })
  }

  /** 修改某一页；fn 原样返回 page 表示没有变化，此时不产生新数据，也不会触发保存和同步 */
  const withPage = (pageId: string, fn: (page: Page, now: number) => Page) =>
    commit((data, now) => {
      const page = data.pages.find((p) => p.id === pageId)
      if (!page) return data
      const next = fn(page, now)
      return next === page ? data : updatePageIn(data, pageId, now, () => next)
    })

  /** 把「before → 当前数据」记为一次可撤销的操作；数据没有变化时不记录，返回 false */
  const recordUndo = (label: string, before: AppData): boolean => {
    const after = get().data
    if (after === before) return false
    undoStack.push({ label, before, after })
    if (undoStack.length > UNDO_LIMIT) undoStack.shift()
    return true
  }

  return {
    ready: false,
    data: createEmptyAppData(),
    activePageId: '',
    editMode: false,

    async init() {
      if (initialized) return // React StrictMode 会让 effect 执行两次
      initialized = true
      const loaded = await loadAppData()
      const stored = loaded ?? createEmptyAppData()
      const preferred = (await getLocal<string>(ACTIVE_PAGE_KEY)) ?? ''
      externalData = stored
      set({ data: stored, activePageId: pickActivePage(stored, preferred), ready: true })

      // 其他新标签页或同步引擎修改了数据：只接受比当前更新的版本
      subscribeAppData((incoming) => {
        const current = get().data
        if (incoming.updatedAt <= current.updatedAt) return
        externalData = incoming
        set({ data: incoming, activePageId: pickActivePage(incoming, get().activePageId) })
      })

      // 数据变化后防抖保存
      useAppStore.subscribe((state, prev) => {
        if (state.data === prev.data || !state.ready) return
        if (state.data === externalData) return
        clearTimeout(saveTimer)
        saveTimer = setTimeout(() => {
          saveTimer = undefined
          void saveAppData(get().data)
        }, SAVE_DEBOUNCE_MS)
      })
      // 全新安装时把初始数据落盘一次
      if (!loaded) void saveAppData(stored)
    },

    setActivePage(id) {
      set({ activePageId: id })
      void setLocal(ACTIVE_PAGE_KEY, id)
    },

    setEditMode(value) {
      set({ editMode: value })
    },

    addPage(title) {
      const page = createPage(title.trim() || t('新页面'))
      commit((data, now) => ({ ...data, updatedAt: now, pages: [...data.pages, { ...page, updatedAt: now }] }))
      get().setActivePage(page.id)
      return page.id
    },

    renamePage(id, title) {
      const name = title.trim()
      if (!name) return
      withPage(id, (page) => ({ ...page, title: name }))
    },

    deletePage(id) {
      if (livePages(get().data).length <= 1) return // 至少保留一个页面
      commit((data, now) => updatePageIn(data, id, now, (page) => ({ ...page, deleted: true })))
      set({ activePageId: pickActivePage(get().data, get().activePageId) })
    },

    movePage(id, direction) {
      commit((data, now) => {
        const live = data.pages.filter((p) => !p.deleted)
        const index = live.findIndex((p) => p.id === id)
        const target = index + direction
        if (index < 0 || target < 0 || target >= live.length) return data
        // 在完整数组里交换两个页面的位置（墓碑保持原位）
        const pageA = live[index]
        const pageB = live[target]
        if (!pageA || !pageB) return data
        const pages = data.pages.map((p) => (p === pageA ? pageB : p === pageB ? pageA : p))
        return { ...data, updatedAt: now, pages }
      })
    },

    addDrafts(pageId, drafts) {
      if (!drafts.length) return
      withPage(pageId, (page, now) => {
        const occupied = page.widgets.filter((w) => !w.deleted).map((w) => w.layout)
        return { ...page, widgets: [...page.widgets, ...createWidgetsPlaced(occupied, drafts, now)] }
      })
    },

    updateWidget(pageId, widgetId, updater) {
      withPage(pageId, (page, now) => ({
        ...page,
        widgets: page.widgets.map((w) => (w.id === widgetId ? { ...updater(w), updatedAt: now } : w)),
      }))
    },

    removeWidgets(pageId, widgetIds) {
      const before = get().data
      const ids = new Set(widgetIds)
      const targets = before.pages.find((p) => p.id === pageId)?.widgets.filter((w) => ids.has(w.id) && !w.deleted) ?? []
      const first = targets[0]
      if (!first) return false
      withPage(pageId, (page, now) => ({
        ...page,
        widgets: page.widgets.map((w) => (ids.has(w.id) && !w.deleted ? { ...w, deleted: true, updatedAt: now } : w)),
      }))
      return recordUndo(targets.length === 1 ? t('删除「{title}」', { title: widgetLabel(first) }) : t('删除 {count} 个组件', { count: targets.length }), before)
    },

    moveWidget(fromPageId, widgetId, toPageId) {
      return get().moveWidgets(fromPageId, [widgetId], toPageId) > 0
    },

    moveWidgets(fromPageId, widgetIds, toPageId) {
      if (fromPageId === toPageId) return 0
      const before = get().data
      const ids = new Set(widgetIds)
      let movedCount = 0
      let firstLabel = ''
      let targetTitle = ''
      commit((data, now) => {
        const from = data.pages.find((p) => p.id === fromPageId && !p.deleted)
        const to = data.pages.find((p) => p.id === toPageId && !p.deleted)
        if (!from || !to) return data
        const sources = from.widgets.filter((w) => ids.has(w.id) && !w.deleted)
        if (!sources.length) return data
        // 目标页面里依次放到放得下的空位；原页面留墓碑，同步时才能把其他设备上的旧位置也删掉
        const layouts = placeSequentially(
          to.widgets.filter((w) => !w.deleted).map((w) => w.layout),
          sources.map((w) => ({ w: w.layout.w, h: w.layout.h })),
        )
        // 用新 id：同一个 id 同时出现在两个页面里，合并同步时容易互相覆盖
        const moved = sources.flatMap((w, i) => {
          const layout = layouts[i]
          return layout ? [{ ...w, id: newId(), layout, updatedAt: now } as Widget] : []
        })
        if (moved.length !== sources.length) return data
        movedCount = moved.length
        firstLabel = widgetLabel(sources[0]!)
        targetTitle = to.title
        const sourceIds = new Set(sources.map((w) => w.id))
        return {
          ...data,
          updatedAt: now,
          pages: data.pages.map((p) => {
            if (p.id === from.id) {
              return { ...p, updatedAt: now, widgets: p.widgets.map((w) => (sourceIds.has(w.id) ? { ...w, deleted: true, updatedAt: now } : w)) }
            }
            if (p.id === to.id) return { ...p, updatedAt: now, widgets: [...p.widgets, ...moved] }
            return p
          }),
        }
      })
      if (movedCount === 0) return 0
      recordUndo(
        movedCount === 1
          ? t('把「{label}」移到「{title}」', { label: firstLabel, title: targetTitle })
          : t('把 {count} 个组件移到「{title}」', { count: movedCount, title: targetTitle }),
        before,
      )
      return movedCount
    },

    resizeWidget(pageId, widgetId, size) {
      withPage(pageId, (page, now) => {
        const target = page.widgets.find((w) => w.id === widgetId && !w.deleted)
        if (!target) return page
        const layout = resizedLayout(target.layout, size)
        if (layout.w === target.layout.w && layout.h === target.layout.h && layout.x === target.layout.x) return page
        const resized = { ...target, layout, updatedAt: now } as Widget
        // 变大后会挤到旁边的组件，把它们顺势推开；位置有变化的才刷新时间戳
        const live = page.widgets.map((w) => (w.id === widgetId ? resized : w)).filter((w) => !w.deleted)
        const moved = new Map(pushDownOverlaps(live, resized).map((w) => [w.id, w]))
        return {
          ...page,
          widgets: page.widgets.map((w) => {
            const next = moved.get(w.id)
            if (!next || next === w) return w
            return w.id === widgetId || next.layout !== w.layout ? { ...next, updatedAt: now } : w
          }),
        }
      })
    },

    removeNode(pageId, widgetId, nodeId) {
      const before = get().data
      const group = findWidget(before, pageId, widgetId)
      const title = group?.type === 'linkGroup' ? findNodeTitle(group.props.items, nodeId) : undefined
      if (title === undefined) return false
      withPage(pageId, (page, now) => ({
        ...page,
        widgets: page.widgets.map((w) => {
          if (w.id !== widgetId || w.type !== 'linkGroup') return w
          const items = w.props.items
            .filter((n) => n.id !== nodeId)
            .map((n) => (n.type === 'folder' ? { ...n, children: n.children.filter((c) => c.id !== nodeId) } : n))
          return { ...w, props: { ...w.props, items }, updatedAt: now }
        }),
      }))
      return recordUndo(t('删除「{title}」', { title: title || t('该项') }), before)
    },

    applyLayouts(pageId, patches) {
      const byId = new Map(patches.map((p) => [p.id, p.layout]))
      const page = get().data.pages.find((p) => p.id === pageId)
      if (!page) return
      const changed = page.widgets.some((w) => {
        const l = byId.get(w.id)
        return !w.deleted && l && (l.x !== w.layout.x || l.y !== w.layout.y || l.w !== w.layout.w || l.h !== w.layout.h)
      })
      if (!changed) return
      withPage(pageId, (p, now) => ({
        ...p,
        widgets: p.widgets.map((w) => {
          const l = byId.get(w.id)
          if (w.deleted || !l) return w
          if (l.x === w.layout.x && l.y === w.layout.y && l.w === w.layout.w && l.h === w.layout.h) return w
          return { ...w, layout: { x: l.x, y: l.y, w: l.w, h: l.h }, updatedAt: now }
        }),
      }))
    },

    explodeGroup(pageId, widgetId) {
      const before = get().data
      const target = findWidget(before, pageId, widgetId)
      if (target?.type !== 'linkGroup') return false
      withPage(pageId, (page, now) => {
        const group = page.widgets.find((w) => w.id === widgetId)
        if (!group || group.type !== 'linkGroup') return page
        const links = flattenLinks(group.props.items)
        const drafts: WidgetDraft[] = links.map((link) => {
          const props = toLinkProps(link)
          // 用原分组名做标签，展开后仍可通过搜索找到
          const tags = [...new Set([group.props.title, ...(props.tags ?? [])])]
          return { type: 'link', props: { ...props, tags } }
        })
        const rest = page.widgets.filter((w) => !w.deleted && w.id !== widgetId)
        const created = createWidgetsPlaced(
          rest.map((w) => w.layout),
          drafts,
          now,
        )
        return {
          ...page,
          widgets: [
            ...page.widgets.map((w) => (w.id === widgetId ? { ...w, deleted: true, updatedAt: now } : w)),
            ...created,
          ],
        }
      })
      return recordUndo(t('展开链接组「{label}」', { label: widgetLabel(target) }), before)
    },

    mergeToGroup(pageId, widgetIds, title) {
      const before = get().data
      const ids = new Set(widgetIds)
      const groupTitle = title.trim() || t('新分组')
      withPage(pageId, (page, now) => {
        const links = page.widgets.filter((w) => ids.has(w.id) && !w.deleted && w.type === 'link')
        if (links.length < 2) return page
        const mergedIds = new Set(links.map((w) => w.id))
        const items = links.map((w) => (w.type === 'link' ? toLinkItem(w.props) : null)).filter((x) => x !== null)
        const draft: WidgetDraft = { type: 'linkGroup', props: { title: groupTitle, items } }
        const rest = page.widgets.filter((w) => !w.deleted && !mergedIds.has(w.id))
        const group = createWidgetsPlaced(
          rest.map((w) => w.layout),
          [draft],
          now,
        )
        return {
          ...page,
          widgets: [
            ...page.widgets.map((w) => (mergedIds.has(w.id) ? { ...w, deleted: true, updatedAt: now } : w)),
            ...group,
          ],
        }
      })
      return recordUndo(t('合并为链接组「{title}」', { title: groupTitle }), before)
    },

    addToGroup(pageId, groupId, linkWidgetIds) {
      const result: AddToGroupResult = { added: 0, skipped: 0 }
      const before = get().data
      const target = findWidget(before, pageId, groupId)
      if (target?.type !== 'linkGroup') return result
      const ids = new Set(linkWidgetIds)
      let firstTitle = ''
      withPage(pageId, (page, now) => {
        const group = page.widgets.find((w) => w.id === groupId && !w.deleted)
        if (!group || group.type !== 'linkGroup') return page
        // 网址已经在组里（含文件夹里）的不重复加入，单链接保留在页面上
        const known = new Set(flattenLinks(group.props.items).map((l) => l.url))
        const joined: LinkWidget[] = []
        for (const w of page.widgets) {
          if (!ids.has(w.id) || w.deleted || w.type !== 'link') continue
          if (known.has(w.props.url)) {
            result.skipped++
            continue
          }
          known.add(w.props.url)
          joined.push(w)
        }
        if (!joined.length) return page
        result.added = joined.length
        firstTitle = joined[0]!.props.title
        const joinedIds = new Set(joined.map((w) => w.id))
        return {
          ...page,
          widgets: page.widgets.map((w) => {
            if (w.id === groupId && w.type === 'linkGroup') {
              return { ...w, props: { ...w.props, items: [...w.props.items, ...joined.map((j) => toLinkItem(j.props))] }, updatedAt: now }
            }
            return joinedIds.has(w.id) ? { ...w, deleted: true, updatedAt: now } : w
          }),
        }
      })
      if (result.added > 0) {
        const groupName = widgetLabel(target)
        recordUndo(
          result.added === 1
            ? t('把「{title}」加入「{group}」', { title: firstTitle, group: groupName })
            : t('把 {count} 个链接加入「{group}」', { count: result.added, group: groupName }),
          before,
        )
      }
      return result
    },

    moveNodeOut(pageId, groupId, nodeId) {
      const before = get().data
      let title = ''
      withPage(pageId, (page, now) => {
        const group = page.widgets.find((w) => w.id === groupId && !w.deleted)
        if (!group || group.type !== 'linkGroup') return page
        const { items, link } = takeLinkNode(group.props.items, nodeId)
        if (!link) return page
        title = link.title
        // 取出的链接变回单链接，放在页面上第一个放得下的空位
        const created = createWidgetsPlaced(
          page.widgets.filter((w) => !w.deleted).map((w) => w.layout),
          [{ type: 'link', props: toLinkProps(link) }],
          now,
        )
        return {
          ...page,
          widgets: [
            ...page.widgets.map((w) => (w.id === groupId && w.type === 'linkGroup' ? { ...w, props: { ...w.props, items }, updatedAt: now } : w)),
            ...created,
          ],
        }
      })
      return recordUndo(t('把「{title}」移出链接组', { title }), before)
    },

    undo() {
      const entry = undoStack.pop()
      if (!entry) return null
      commit((data, now) => revertChanges(data, entry.before, entry.after, now))
      return entry.label
    },

    applyImport(doc, options) {
      const { data, summary } = applyImportDocument(get().data, doc, options)
      set({ data })
      set({ activePageId: pickActivePage(data, get().activePageId) })
      return summary
    },

    replaceData(data) {
      // 整体换成另一份数据后，之前的撤销记录对应的页面可能已经不存在，清掉免得误撤销
      undoStack = []
      const clean = sanitizeAppData(data)
      set({ data: { ...clean, updatedAt: Date.now() }, activePageId: pickActivePage(clean, get().activePageId) })
    },

    updateSettings(patch) {
      commit((data, now) => ({ ...data, updatedAt: now, settings: { ...data.settings, ...patch } }))
    },
  }
})

/** 当前显示的页面 */
export function selectActivePage(state: AppState): Page | undefined {
  return state.data.pages.find((p) => p.id === state.activePageId && !p.deleted)
}
