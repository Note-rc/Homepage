import { hostOf } from './url'
import type { AppData, LinkProps } from '@/types/data'

export interface SearchEntry {
  /**
   * key: 条目唯一键，用于 React 列表
   */
  key: string
  /**
   * link: 链接内容
   */
  link: LinkProps
  /**
   * pageId: 所在页面 id
   */
  pageId: string
  /**
   * pageTitle: 所在页面名称
   */
  pageTitle: string
  /**
   * groupTitle: 所在链接组或文件夹名称，单链接没有
   */
  groupTitle?: string
}

/** 把所有页面里的单链接与链接组内的链接展开成搜索条目 */
export function buildSearchIndex(data: AppData): SearchEntry[] {
  const entries: SearchEntry[] = []
  for (const page of data.pages) {
    if (page.deleted) continue
    for (const widget of page.widgets) {
      if (widget.deleted) continue
      if (widget.type === 'link') {
        entries.push({ key: widget.id, link: widget.props, pageId: page.id, pageTitle: page.title })
      } else if (widget.type === 'linkGroup') {
        for (const node of widget.props.items) {
          if (node.type === 'link') {
            entries.push({ key: node.id, link: node, pageId: page.id, pageTitle: page.title, groupTitle: widget.props.title })
          } else if (node.type === 'folder') {
            for (const child of node.children) {
              if (child.type === 'link') {
                entries.push({
                  key: child.id,
                  link: child,
                  pageId: page.id,
                  pageTitle: page.title,
                  groupTitle: `${widget.props.title} / ${node.title}`,
                })
              }
            }
          }
        }
      }
    }
  }
  return entries
}

/** 多关键词搜索：每个关键词都要命中标题、网址、标签、分组名、页面名之一，标题命中得分更高 */
export function searchEntries(entries: SearchEntry[], query: string, limit = 30): SearchEntry[] {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!tokens.length) return entries.slice(0, limit)

  const scored: Array<{ entry: SearchEntry; score: number }> = []
  for (const entry of entries) {
    const title = entry.link.title.toLowerCase()
    const host = hostOf(entry.link.url)
    const url = entry.link.url.toLowerCase()
    const others = [...(entry.link.tags ?? []), entry.groupTitle ?? '', entry.pageTitle].join(' ').toLowerCase()

    let score = 0
    let matched = true
    for (const token of tokens) {
      if (title.startsWith(token)) score += 4
      else if (title.includes(token)) score += 3
      else if (host.includes(token)) score += 2
      else if (url.includes(token) || others.includes(token)) score += 1
      else {
        matched = false
        break
      }
    }
    if (matched) scored.push({ entry, score })
  }
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.entry)
}
