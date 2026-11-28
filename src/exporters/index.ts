import { t } from '@/i18n'
import { linkSizeOf } from '@/lib/layout'
import { IMPORT_FORMAT, type ImportDocument, type ImportLink, type ImportLinkNode, type ImportWidget } from '@/types/import'
import type { AppData, LinkItem, LinkNode, LinkProps, Widget } from '@/types/data'

/** 完整备份：AppData 原样序列化，包含 id、坐标、时间戳，用于恢复 */
export function exportBackup(data: AppData): string {
  return JSON.stringify(data, null, 2)
}

function exportLinkProps(props: LinkProps): Omit<ImportLink, 'type' | 'size'> {
  const out: Omit<ImportLink, 'type' | 'size'> = { title: props.title, url: props.url }
  if (props.icon && props.icon !== 'auto') out.icon = props.icon
  if (props.color) out.color = props.color
  if (props.openInNewTab) out.openInNewTab = true
  if (props.tags?.length) out.tags = props.tags
  return out
}

function exportItemLink(item: LinkItem): ImportLink {
  return { type: 'link', ...exportLinkProps(item) }
}

function exportNode(node: LinkNode): ImportLinkNode {
  if (node.type === 'link') return exportItemLink(node)
  if (node.type === 'heading') return { type: 'heading', title: node.title }
  return {
    type: 'folder',
    title: node.title,
    children: node.children.map((c) => (c.type === 'link' ? exportItemLink(c) : { type: 'heading' as const, title: c.title })),
  }
}

function exportWidget(widget: Widget): ImportWidget {
  switch (widget.type) {
    case 'link': {
      const link: ImportLink = { type: 'link', ...exportLinkProps(widget.props) }
      const size = linkSizeOf(widget.layout)
      if (size !== 'S') link.size = size
      return link
    }
    case 'linkGroup':
      return { type: 'linkGroup', title: widget.props.title, items: widget.props.items.map(exportNode) }
    case 'rss':
      return { type: 'rss', title: widget.props.title, url: widget.props.feedUrl }
    default:
      return { type: widget.type }
  }
}

/** AI 友好导出：ImportDocument，不含 id / 坐标 / 时间戳，可交给 AI 重新整理后再导入 */
export function exportImportDocument(data: AppData): ImportDocument {
  return {
    format: IMPORT_FORMAT,
    meta: { source: 'homepage', note: t('导出于 {date}', { date: new Date().toISOString().slice(0, 10) }) },
    pages: data.pages
      .filter((p) => !p.deleted)
      .map((page) => ({
        title: page.title,
        // 按网格位置从上到下、从左到右排序，保证导出顺序和屏幕阅读顺序一致
        widgets: page.widgets
          .filter((w) => !w.deleted)
          .sort((a, b) => a.layout.y - b.layout.y || a.layout.x - b.layout.x)
          .map(exportWidget),
      })),
  }
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function seconds(ms: number): number {
  return Math.floor(ms / 1000)
}

function netscapeLink(title: string, url: string, indent: string, addDate: number): string {
  return `${indent}<DT><A HREF="${escapeHtml(url)}" ADD_DATE="${addDate}">${escapeHtml(title)}</A>`
}

function netscapeNodes(nodes: LinkNode[], depth: number, addDate: number, lines: string[]): void {
  const pad = '    '.repeat(depth)
  for (const node of nodes) {
    if (node.type === 'link') {
      lines.push(netscapeLink(node.title, node.url, pad, addDate))
    } else if (node.type === 'folder') {
      lines.push(`${pad}<DT><H3>${escapeHtml(node.title)}</H3>`, `${pad}<DL><p>`)
      netscapeNodes(node.children, depth + 1, addDate, lines)
      lines.push(`${pad}</DL><p>`)
    }
    // heading 在书签 HTML 里没有对应概念，丢弃
  }
}

/** 书签 HTML（Netscape 格式）：页面变文件夹，链接组变子文件夹，供其他浏览器导入 */
export function exportNetscapeHtml(data: AppData): string {
  const now = seconds(Date.now())
  const lines = [
    '<!DOCTYPE NETSCAPE-Bookmark-file-1>',
    '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
    '<TITLE>Bookmarks</TITLE>',
    '<H1>Bookmarks</H1>',
    '<DL><p>',
  ]
  for (const page of data.pages) {
    if (page.deleted) continue
    lines.push(`    <DT><H3 ADD_DATE="${now}">${escapeHtml(page.title)}</H3>`, '    <DL><p>')
    const widgets = page.widgets
      .filter((w) => !w.deleted)
      .sort((a, b) => a.layout.y - b.layout.y || a.layout.x - b.layout.x)
    for (const widget of widgets) {
      if (widget.type === 'link') {
        lines.push(netscapeLink(widget.props.title, widget.props.url, '        ', now))
      } else if (widget.type === 'linkGroup') {
        lines.push(`        <DT><H3 ADD_DATE="${now}">${escapeHtml(widget.props.title)}</H3>`, '        <DL><p>')
        netscapeNodes(widget.props.items, 3, now, lines)
        lines.push('        </DL><p>')
      }
    }
    lines.push('    </DL><p>')
  }
  lines.push('</DL><p>')
  return lines.join('\n')
}

/** 触发浏览器下载一个文本文件 */
export function downloadText(filename: string, content: string, mime = 'application/json'): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function exportFilename(prefix: string, ext: string): string {
  return `${prefix}-${new Date().toISOString().slice(0, 10)}.${ext}`
}
