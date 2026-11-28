import { msg, t, type PlainMsgKey } from '@/i18n'
import { IMPORT_FORMAT } from '@/types/import'

/**
 * 浏览器书签导入：Netscape 书签 HTML（所有浏览器导出的通用格式）与 chrome.bookmarks 直接读取，
 * 两者先统一成 BookmarkNode 树，再转成 ImportDocument 形状的原始对象。
 */

export interface BookmarkNode {
  /**
   * title: 书签或文件夹名称
   */
  title: string
  /**
   * url: 书签网址；文件夹没有
   */
  url?: string
  /**
   * children: 文件夹的子节点；书签没有
   */
  children?: BookmarkNode[]
}

type Obj = Record<string, unknown>

// ---------------------------------------------------------------------------
// Netscape 书签 HTML
// ---------------------------------------------------------------------------

export function isNetscapeHtml(input: string): boolean {
  const head = input.slice(0, 2000).toLowerCase()
  return head.includes('netscape-bookmark-file') || (head.includes('<dl') && head.includes('<a '))
}

function walkDl(dl: Element): BookmarkNode[] {
  const nodes: BookmarkNode[] = []
  const children = Array.from(dl.children)
  for (let i = 0; i < children.length; i++) {
    const el = children[i]
    if (!el) continue
    const tag = el.tagName
    if (tag === 'DL') {
      nodes.push(...walkDl(el))
      continue
    }
    if (tag !== 'DT' && tag !== 'P') continue

    // HTML5 解析器可能把 DL 嵌进 DT，也可能留在 DT 的后一个兄弟位置
    const inner = Array.from(el.children)
    const a = inner.find((x) => x.tagName === 'A')
    const h3 = inner.find((x) => x.tagName === 'H3')
    if (h3) {
      let dlEl = inner.find((x) => x.tagName === 'DL')
      const next = children[i + 1]
      if (!dlEl && next?.tagName === 'DL') {
        dlEl = next
        i++
      }
      nodes.push({ title: (h3.textContent ?? '').trim(), children: dlEl ? walkDl(dlEl) : [] })
    } else if (a) {
      nodes.push({ title: (a.textContent ?? '').trim(), url: a.getAttribute('href') ?? '' })
    } else if (tag === 'P') {
      // <DL><p> 之后的内容有时被包进 P
      nodes.push(...walkDl(el))
    }
  }
  return nodes
}

const WRAPPER_TITLES = /^(bookmarks|所有书签|书签|favorites|收藏夹)$/i

/** 解析 Netscape 书签 HTML，返回根层级节点（Chrome 的"书签栏"、"其他书签"等文件夹） */
export function parseNetscapeHtml(html: string): BookmarkNode[] {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const root = doc.querySelector('dl')
  if (!root) return []
  const nodes = walkDl(root)
  // 部分导出会再包一层通用名字的根文件夹（如 "Bookmarks"），解开后里面的"书签栏"等才是真正的根；
  // 单个"书签栏"这类已知根文件夹不能解开，否则它里面的链接会散落
  const only = nodes.length === 1 ? nodes[0] : undefined
  if (only?.children && !only.url && WRAPPER_TITLES.test(only.title.trim()) && only.children.some((n) => n.children)) {
    return only.children
  }
  return nodes
}

// ---------------------------------------------------------------------------
// chrome.bookmarks
// ---------------------------------------------------------------------------

function fromChromeNode(node: chrome.bookmarks.BookmarkTreeNode): BookmarkNode {
  if (node.url) return { title: node.title, url: node.url }
  return { title: node.title, children: (node.children ?? []).map(fromChromeNode) }
}

/** 读取浏览器书签树（需要已授予 bookmarks 权限），返回"书签栏"、"其他书签"等根文件夹 */
export async function readChromeBookmarks(): Promise<BookmarkNode[]> {
  const [root] = await chrome.bookmarks.getTree()
  return (root?.children ?? []).map(fromChromeNode)
}

// ---------------------------------------------------------------------------
// 书签树 -> ImportDocument 形状
// ---------------------------------------------------------------------------

/** 各浏览器根文件夹的英文名 → 页面名称（翻译键） */
const ROOT_TITLE_MAP: Record<string, PlainMsgKey> = {
  'bookmarks bar': msg('书签栏'),
  'bookmarks toolbar': msg('书签栏'),
  'favorites bar': msg('书签栏'),
  'other bookmarks': msg('其他书签'),
  'other favorites': msg('其他书签'),
  'mobile bookmarks': msg('移动设备书签'),
  'bookmarks menu': msg('书签菜单'),
}

function rootTitle(title: string): string {
  const known = ROOT_TITLE_MAP[title.trim().toLowerCase()]
  return known ? t(known) : title.trim() || t('书签')
}

function isWebUrl(url: string | undefined): url is string {
  return !!url && /^https?:\/\//i.test(url.trim())
}

/** 把一个文件夹的全部后代拍平成 link（深层文件夹用 heading 分隔），用于放进 folder 或 linkGroup */
function flattenFolder(nodes: BookmarkNode[], stats: { skipped: number }, depth = 0): Obj[] {
  const out: Obj[] = []
  for (const node of nodes) {
    if (node.children) {
      const inner = flattenFolder(node.children, stats, depth + 1)
      if (inner.length) out.push({ type: 'heading', title: node.title || t('未命名') }, ...inner)
    } else if (isWebUrl(node.url)) {
      out.push({ type: 'link', title: node.title, url: node.url })
    } else {
      stats.skipped++
    }
  }
  return out
}

/** 一个文件夹里的 link 与子文件夹 -> linkGroup 的 items（子文件夹变 folder 节点，更深层拍平） */
function folderToItems(nodes: BookmarkNode[], stats: { skipped: number }): Obj[] {
  const items: Obj[] = []
  for (const node of nodes) {
    if (node.children) {
      const children = flattenFolder(node.children, stats)
      if (children.some((c) => c.type === 'link')) items.push({ type: 'folder', title: node.title || t('未命名'), children })
    } else if (isWebUrl(node.url)) {
      items.push({ type: 'link', title: node.title, url: node.url })
    } else {
      stats.skipped++
    }
  }
  return items
}

export interface BookmarkConversion {
  /**
   * doc: ImportDocument 形状的原始对象，需再交给 normalizeImportDocument 校验
   */
  doc: Obj
  /**
   * skipped: 被跳过的非网页书签数量（javascript:、chrome:// 等）
   */
  skipped: number
}

/**
 * 转换规则：
 *  - 每个根文件夹（书签栏、其他书签…）变成一个页面
 *  - 根文件夹下的每个子文件夹变成一个链接组，更深层的文件夹变成组内的 folder
 *  - 根文件夹下直接放的书签合成一个以根文件夹命名的链接组
 *  - 根层级散落的书签放进"书签"页面
 */
export function bookmarksToImportDocument(roots: BookmarkNode[], source: string): BookmarkConversion {
  const stats = { skipped: 0 }
  const pages: Obj[] = []

  const looseRoot = roots.filter((n) => !n.children)
  const rootFolders = roots.filter((n) => n.children)

  for (const folder of rootFolders) {
    const widgets: Obj[] = []
    const loose = (folder.children ?? []).filter((n) => !n.children)
    const looseItems = folderToItems(loose, stats)
    if (looseItems.length) widgets.push({ type: 'linkGroup', title: rootTitle(folder.title), items: looseItems })
    for (const sub of (folder.children ?? []).filter((n) => n.children)) {
      const items = folderToItems(sub.children ?? [], stats)
      if (items.some((i) => i.type !== 'heading')) {
        widgets.push({ type: 'linkGroup', title: sub.title || t('未命名'), items })
      }
    }
    if (widgets.length) pages.push({ title: rootTitle(folder.title), widgets })
  }

  const looseItems = folderToItems(looseRoot, stats)
  if (looseItems.length) pages.push({ title: t('书签'), widgets: [{ type: 'linkGroup', title: t('书签'), items: looseItems }] })

  return {
    doc: { format: IMPORT_FORMAT, meta: { source, note: t('书签文件夹对应链接组') }, pages },
    skipped: stats.skipped,
  }
}
