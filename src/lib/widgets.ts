import type {
  ClockProps,
  GridPosition,
  LinkGroupProps,
  LinkItem,
  LinkNode,
  LinkProps,
  RssProps,
  SearchProps,
  TodoProps,
  WeatherProps,
  Widget,
} from '@/types/data'
import { msg, t, type PlainMsgKey } from '@/i18n'
import { newId } from './id'
import { defaultSize, placeSequentially, type LinkSize, type Size } from './layout'

/**
 * 新建组件时的草稿：不含 id / 位置 / 时间戳，由 createWidget 补全
 */
export type WidgetDraft =
  | { type: 'link'; props: LinkProps; size?: LinkSize }
  | { type: 'linkGroup'; props: LinkGroupProps }
  | { type: 'clock'; props: ClockProps }
  | { type: 'todo'; props: TodoProps }
  | { type: 'search'; props: SearchProps }
  | { type: 'rss'; props: RssProps }
  | { type: 'weather'; props: WeatherProps }

/** 草稿的默认网格尺寸 */
export function draftSize(draft: WidgetDraft): Size {
  if (draft.type === 'link') return defaultSize('link', { size: draft.size })
  if (draft.type === 'linkGroup') return defaultSize('linkGroup', { itemCount: countNodes(draft.props.items) })
  return defaultSize(draft.type)
}

/** 用草稿和位置创建完整组件 */
export function createWidget(draft: WidgetDraft, layout: GridPosition, now = Date.now()): Widget {
  const base = { id: newId(), layout, updatedAt: now }
  switch (draft.type) {
    case 'link':
      return { ...base, type: 'link', props: draft.props }
    case 'linkGroup':
      return { ...base, type: 'linkGroup', props: draft.props }
    case 'clock':
      return { ...base, type: 'clock', props: draft.props }
    case 'todo':
      return { ...base, type: 'todo', props: draft.props }
    case 'search':
      return { ...base, type: 'search', props: draft.props }
    case 'rss':
      return { ...base, type: 'rss', props: draft.props }
    case 'weather':
      return { ...base, type: 'weather', props: draft.props }
  }
}

/** 依次把草稿放到现有布局的空位上，返回新建的组件 */
export function createWidgetsPlaced(existing: GridPosition[], drafts: WidgetDraft[], now = Date.now()): Widget[] {
  const positions = placeSequentially(existing, drafts.map(draftSize))
  return drafts.flatMap((draft, i) => {
    const layout = positions[i]
    return layout ? [createWidget(draft, layout, now)] : []
  })
}

/** 统计链接组内可见节点数量（folder 本身算一个，不展开） */
export function countNodes(items: LinkNode[]): number {
  return items.length
}

/** 取出一个节点列表里的全部链接（会展开 folder） */
export function flattenLinks(items: LinkNode[]): LinkItem[] {
  const result: LinkItem[] = []
  for (const node of items) {
    if (node.type === 'link') result.push(node)
    else if (node.type === 'folder') {
      for (const child of node.children) if (child.type === 'link') result.push(child)
    }
  }
  return result
}

/** 从节点列表（含文件夹里的子项）里取出一条链接：返回剩下的节点和被取出的链接，找不到时 link 为 null */
export function takeLinkNode(items: LinkNode[], nodeId: string): { items: LinkNode[]; link: LinkItem | null } {
  let link: LinkItem | null = null
  const rest: LinkNode[] = []
  for (const node of items) {
    if (node.type === 'link' && node.id === nodeId) {
      link = node
      continue
    }
    if (node.type === 'folder') {
      const child = node.children.find((c): c is LinkItem => c.type === 'link' && c.id === nodeId)
      if (child) {
        link = child
        rest.push({ ...node, children: node.children.filter((c) => c.id !== nodeId) })
        continue
      }
    }
    rest.push(node)
  }
  return { items: rest, link }
}

/** 按 id 查找链接组里的节点（含文件夹里的子项）的名称，用于生成撤销提示 */
export function findNodeTitle(items: LinkNode[], nodeId: string): string | undefined {
  for (const node of items) {
    if (node.id === nodeId) return node.title
    if (node.type === 'folder') {
      const child = node.children.find((c) => c.id === nodeId)
      if (child) return child.title
    }
  }
  return undefined
}

/** 组件在提示语里的名字：有标题的用标题，其余用类型名（按当前界面语言翻译，在事件处理里调用） */
export function widgetLabel(widget: Widget): string {
  switch (widget.type) {
    case 'link':
      return widget.props.title
    case 'linkGroup':
    case 'todo':
    case 'rss':
      return widget.props.title || t(WIDGET_TYPE_NAMES[widget.type])
    default:
      return t(WIDGET_TYPE_NAMES[widget.type])
  }
}

const WIDGET_TYPE_NAMES: Record<Widget['type'], PlainMsgKey> = {
  link: msg('链接'),
  linkGroup: msg('链接组'),
  clock: msg('时钟'),
  todo: msg('待办'),
  search: msg('搜索框'),
  rss: msg('RSS 订阅'),
  weather: msg('天气'),
}

/** 链接 props 生成链接节点（用于链接 <-> 链接组互转） */
export function toLinkItem(props: LinkProps): LinkItem {
  return { ...props, id: newId(), type: 'link' }
}

/** 链接节点还原成链接 props（去掉 id / type） */
export function toLinkProps(item: LinkItem): LinkProps {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id: _id, type: _type, ...props } = item
  return props
}

/** 收集页面里全部 RSS 订阅地址，用于在添加面板里标记"已添加" */
export function collectFeedUrls(widgets: Widget[]): string[] {
  const urls: string[] = []
  for (const widget of widgets) {
    if (!widget.deleted && widget.type === 'rss') urls.push(widget.props.feedUrl)
  }
  return urls
}

/** 把一个组件里的全部链接 URL 收集出来，用于导入去重 */
export function collectUrls(widgets: Widget[]): string[] {
  const urls: string[] = []
  for (const widget of widgets) {
    if (widget.deleted) continue
    if (widget.type === 'link') urls.push(widget.props.url)
    else if (widget.type === 'linkGroup') urls.push(...flattenLinks(widget.props.items).map((l) => l.url))
  }
  return urls
}
