import { t } from '@/i18n'
import { getPreset } from '@/presets'
import { hostOf, normalizeUrl } from '@/lib/url'
import {
  IMPORT_FORMAT,
  type ImportDocument,
  type ImportFolder,
  type ImportHeading,
  type ImportLink,
  type ImportLinkGroup,
  type ImportLinkNode,
  type ImportPage,
  type ImportRss,
  type ImportWidget,
} from '@/types/import'
import type { ImportIssue, ImportStats, ParseResult } from './types'

/**
 * 容错解析 ImportDocument：
 *  - 非法项被跳过并记录 error，可修复项自动修正并记录 warning，其余照常导入
 *  - 兼容 AI 常见的小偏差：字段别名（name/href/external...）、缺 type、缺 format、字符串当 heading
 * 严格格式见 src/types/import.ts 的 zod schema。
 */

const BOOTSTRAP_COLORS = new Set([
  'default',
  'primary',
  'secondary',
  'success',
  'info',
  'warning',
  'danger',
  'light',
  'dark',
])
const HEX_COLOR_RE = /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i
const ICON_RE = /^(auto|preset:[\w-]+|emoji:.+|text:.{1,2}|url:https?:\/\/.+)$/u

type Obj = Record<string, unknown>

function isObj(value: unknown): value is Obj {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

class Collector {
  issues: ImportIssue[] = []
  error(path: string, message: string) {
    this.issues.push({ path, message, level: 'error' })
  }
  warn(path: string, message: string) {
    this.issues.push({ path, message, level: 'warning' })
  }
}

function text(value: unknown): string | undefined {
  if (typeof value === 'string') return value.trim()
  if (typeof value === 'number') return String(value)
  return undefined
}

/** 按顺序取第一个存在的字段，使用了别名时给出 warning */
function pick(obj: Obj, keys: string[], path: string, c: Collector): string | undefined {
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i] as string
    const value = text(obj[key])
    if (value !== undefined && value !== '') {
      if (i > 0) c.warn(`${path}.${key}`, t('非标准字段 "{key}"，已当作 "{standard}" 处理', { key, standard: keys[0] as string }))
      return value
    }
  }
  return undefined
}

function normalizeLink(raw: Obj, path: string, c: Collector, allowSize: boolean): ImportLink | null {
  const rawUrl = pick(raw, ['url', 'href', 'link'], path, c)
  if (!rawUrl) {
    c.error(`${path}.url`, t('缺少 url，该链接已跳过'))
    return null
  }
  const url = normalizeUrl(rawUrl)
  if (!url) {
    c.error(`${path}.url`, t('不是合法网址（得到 "{url}"），该链接已跳过；网址需形如 https://example.com', { url: rawUrl }))
    return null
  }
  let title = pick(raw, ['title', 'name', 'label', 'text'], path, c)
  if (!title) {
    title = hostOf(url) || url
    c.warn(`${path}.title`, t('缺少 title，已使用域名 "{title}"', { title }))
  }

  const link: ImportLink = { type: 'link', title, url }

  const icon = text(raw.icon)
  if (icon) {
    if (!ICON_RE.test(icon)) {
      c.warn(`${path}.icon`, t('icon 写法不合法（得到 "{icon}"），已忽略；可用 auto | preset:<id> | emoji:<字符> | text:<1到2个字符> | url:<图片地址>', { icon }))
    } else if (icon.startsWith('preset:') && !getPreset(icon.slice(7))) {
      c.warn(`${path}.icon`, t('未知的预设 "{preset}"，已改为 auto', { preset: icon.slice(7) }))
    } else if (icon !== 'auto') {
      link.icon = icon
    }
  }

  const color = text(raw.color) ?? text(raw.style)
  if (color) {
    if (HEX_COLOR_RE.test(color) || BOOTSTRAP_COLORS.has(color)) link.color = color
    else c.warn(`${path}.color`, t('color 不合法（得到 "{color}"），已忽略', { color }))
  }

  const openRaw = raw.openInNewTab ?? raw.external ?? raw.newTab
  if (typeof openRaw === 'boolean') link.openInNewTab = openRaw
  else if (openRaw !== undefined) c.warn(`${path}.openInNewTab`, t('openInNewTab 必须是 true 或 false，已忽略'))

  const tags = normalizeTags(raw.tags)
  if (tags.length) link.tags = tags

  if (raw.size !== undefined) {
    if (!allowSize) {
      // 链接组内的链接没有尺寸，静默忽略
    } else if (raw.size === 'S' || raw.size === 'M' || raw.size === 'L') link.size = raw.size
    else c.warn(`${path}.size`, t('size 只能是 "S"、"M" 或 "L"（得到 {value}），已忽略', { value: JSON.stringify(raw.size) }))
  }
  return link
}

function normalizeTags(value: unknown): string[] {
  const list = Array.isArray(value) ? value : typeof value === 'string' ? value.split(/[,，]/) : []
  const seen = new Set<string>()
  for (const item of list) {
    const tag = text(item)
    if (tag) seen.add(tag)
  }
  return [...seen]
}

function normalizeHeading(raw: Obj | string, path: string, c: Collector): ImportHeading | null {
  const title = typeof raw === 'string' ? raw.trim() : pick(raw, ['title', 'name', 'label', 'text'], path, c)
  if (!title) return null // Homely 用空字符串表示"无标题分组"，这里没有对应概念，直接忽略
  return { type: 'heading', title }
}

/** 文件夹内只允许 link 和 heading；嵌套的 folder 会被展开成 heading + 链接 */
function normalizeFolderChildren(rawChildren: unknown, path: string, c: Collector): Array<ImportLink | ImportHeading> {
  const result: Array<ImportLink | ImportHeading> = []
  if (!Array.isArray(rawChildren)) {
    c.error(path, t('children 必须是数组'))
    return result
  }
  rawChildren.forEach((raw, i) => {
    const childPath = `${path}[${i}]`
    const node = normalizeNode(raw, childPath, c)
    if (!node) return
    if (node.type === 'folder') {
      c.warn(childPath, t('文件夹内不允许再嵌套文件夹，已展开成 heading + 链接'))
      result.push({ type: 'heading', title: node.title }, ...node.children)
    } else {
      result.push(node)
    }
  })
  return result
}

function inferNodeType(raw: Obj): 'link' | 'folder' | 'heading' | undefined {
  const type = text(raw.type)
  if (type === 'link' || type === 'folder' || type === 'heading') return type
  if (type === 'menu' || type === 'group') return 'folder'
  if ('children' in raw || 'menu' in raw || 'items' in raw) return 'folder'
  if ('url' in raw || 'href' in raw || 'link' in raw) return 'link'
  return undefined
}

function normalizeNode(raw: unknown, path: string, c: Collector): ImportLinkNode | null {
  if (typeof raw === 'string') {
    const heading = normalizeHeading(raw, path, c)
    if (heading) c.warn(path, t('字符串 "{text}" 已当作 heading 处理', { text: raw }))
    return heading
  }
  if (!isObj(raw)) {
    c.error(path, t('节点必须是对象，已跳过'))
    return null
  }
  const type = inferNodeType(raw)
  if (!type) {
    c.error(path, t('无法识别节点类型：需要 type 为 link | folder | heading，或带有 url / children，已跳过'))
    return null
  }
  if (!text(raw.type)) c.warn(`${path}.type`, t('缺少 type，已推断为 "{type}"', { type }))

  if (type === 'heading') return normalizeHeading(raw, path, c)
  if (type === 'link') return normalizeLink(raw, path, c, false)

  const title = pick(raw, ['title', 'name', 'label', 'text'], path, c)
  if (!title) {
    c.error(`${path}.title`, t('文件夹缺少 title，已跳过'))
    return null
  }
  const childrenRaw = raw.children ?? raw.menu ?? raw.items
  const children = normalizeFolderChildren(childrenRaw, `${path}.children`, c)
  if (!children.some((n) => n.type === 'link')) {
    c.warn(path, t('文件夹 "{title}" 里没有可用链接，已跳过', { title }))
    return null
  }
  const folder: ImportFolder = { type: 'folder', title, children }
  return folder
}

function normalizeWidget(raw: unknown, path: string, c: Collector): ImportWidget | null {
  if (!isObj(raw)) {
    c.error(path, t('组件必须是对象，已跳过'))
    return null
  }
  let type = text(raw.type)
  if (type === 'group' || type === 'links' || type === 'block') type = 'linkGroup'
  if (!type) {
    if ('items' in raw || 'buttons' in raw || 'children' in raw) type = 'linkGroup'
    else if ('url' in raw || 'href' in raw) type = 'link'
    if (type) c.warn(`${path}.type`, t('缺少 type，已推断为 "{type}"', { type }))
  }

  switch (type) {
    case 'link':
      return normalizeLink(raw, path, c, true)
    case 'linkGroup': {
      let title = pick(raw, ['title', 'name', 'label'], path, c)
      if (!title) {
        title = t('未命名分组')
        c.warn(`${path}.title`, t('链接组缺少 title，已使用 "{title}"', { title }))
      }
      const itemsRaw = raw.items ?? raw.buttons ?? raw.children ?? []
      if (!Array.isArray(itemsRaw)) {
        c.error(`${path}.items`, t('items 必须是数组，该链接组已跳过'))
        return null
      }
      const items: ImportLinkNode[] = []
      itemsRaw.forEach((item, i) => {
        const node = normalizeNode(item, `${path}.items[${i}]`, c)
        if (node) items.push(node)
      })
      if (!items.some((n) => n.type !== 'heading')) {
        c.warn(path, t('链接组 "{title}" 里没有可用链接，已跳过', { title }))
        return null
      }
      const group: ImportLinkGroup = { type: 'linkGroup', title, items }
      return group
    }
    case 'rss': {
      const rawUrl = pick(raw, ['url', 'feedUrl', 'href', 'link'], path, c)
      if (!rawUrl) {
        c.error(`${path}.url`, t('RSS 订阅缺少 url（订阅地址），已跳过'))
        return null
      }
      const url = normalizeUrl(rawUrl)
      if (!url) {
        c.error(`${path}.url`, t('不是合法网址（得到 "{url}"），该订阅已跳过；网址需形如 https://example.com/feed.xml', { url: rawUrl }))
        return null
      }
      let title = pick(raw, ['title', 'name', 'label'], path, c)
      if (!title) {
        title = hostOf(url) || url
        c.warn(`${path}.title`, t('缺少 title，已使用域名 "{title}"', { title }))
      }
      const rss: ImportRss = { type: 'rss', title, url }
      return rss
    }
    case 'clock':
    case 'todo':
    case 'search':
    case 'weather':
      return { type }
    default:
      c.error(
        `${path}.type`,
        t('未知的组件类型 {type}，需为 link | linkGroup | rss | clock | todo | search | weather，已跳过', { type: JSON.stringify(raw.type) }),
      )
      return null
  }
}

function normalizePage(raw: unknown, index: number, c: Collector): ImportPage | null {
  const path = `pages[${index}]`
  if (!isObj(raw)) {
    c.error(path, t('页面必须是对象，已跳过'))
    return null
  }
  let title = pick(raw, ['title', 'name'], path, c)
  if (!title) {
    title = t('页面 {index}', { index: index + 1 })
    c.warn(`${path}.title`, t('页面缺少 title，已使用 "{title}"', { title }))
  }
  const widgetsRaw = raw.widgets ?? raw.items
  if (!Array.isArray(widgetsRaw)) {
    c.error(`${path}.widgets`, t('widgets 必须是数组，该页面已跳过'))
    return null
  }
  const widgets: ImportWidget[] = []
  widgetsRaw.forEach((w, i) => {
    const widget = normalizeWidget(w, `${path}.widgets[${i}]`, c)
    if (widget) widgets.push(widget)
  })
  return { title, widgets }
}

export function countStats(doc: ImportDocument): ImportStats {
  let widgets = 0
  let links = 0
  for (const page of doc.pages) {
    for (const widget of page.widgets) {
      widgets++
      if (widget.type === 'link') links++
      else if (widget.type === 'linkGroup') {
        for (const node of widget.items) {
          if (node.type === 'link') links++
          else if (node.type === 'folder') links += node.children.filter((n) => n.type === 'link').length
        }
      }
    }
  }
  return { pages: doc.pages.length, widgets, links }
}

const EMPTY_STATS: ImportStats = { pages: 0, widgets: 0, links: 0 }

/** 解析已经 JSON.parse 过的对象为规范化的 ImportDocument */
export function normalizeImportDocument(raw: unknown): ParseResult {
  const c = new Collector()
  if (!isObj(raw)) {
    c.error('$', t('顶层必须是一个对象 {example}', { example: '{ "format": "homepage-import/v1", "pages": [...] }' }))
    return { doc: null, issues: c.issues, stats: EMPTY_STATS }
  }

  if (raw.format === undefined) {
    c.warn('format', t('缺少 format，已按 "{format}" 处理', { format: IMPORT_FORMAT }))
  } else if (raw.format !== IMPORT_FORMAT) {
    c.error('format', t('不支持的 format {value}，需要 "{format}"', { value: JSON.stringify(raw.format), format: IMPORT_FORMAT }))
    return { doc: null, issues: c.issues, stats: EMPTY_STATS }
  }

  if (!Array.isArray(raw.pages)) {
    c.error('pages', t('缺少 pages 数组'))
    return { doc: null, issues: c.issues, stats: EMPTY_STATS }
  }

  const pages: ImportPage[] = []
  raw.pages.forEach((p, i) => {
    const page = normalizePage(p, i, c)
    if (page) pages.push(page)
  })

  const doc: ImportDocument = { format: IMPORT_FORMAT, pages }
  if (isObj(raw.meta)) {
    const source = text(raw.meta.source)
    const note = text(raw.meta.note)
    if (source || note) doc.meta = { ...(source ? { source } : {}), ...(note ? { note } : {}) }
  }

  const stats = countStats(doc)
  // 只有 RSS 订阅、天气这类没有链接的组件也算有内容
  if (stats.widgets === 0) c.error('pages', t('没有解析出任何可用的链接或组件'))
  return { doc: stats.widgets === 0 ? null : doc, issues: c.issues, stats }
}

/**
 * 从用户粘贴的文本里取出 JSON：去掉 BOM、```json 围栏，
 * 并在前后有解释文字时截取第一个 { 或 [ 到最后一个 } 或 ]
 */
export function extractJsonText(input: string): string {
  let textValue = input.replace(/^\uFEFF/, '').trim()
  const fence = textValue.match(/```(?:json|JSON)?\s*\n([\s\S]*?)```/)
  if (fence?.[1] !== undefined) textValue = fence[1].trim()
  const first = textValue.search(/[[{]/)
  const last = Math.max(textValue.lastIndexOf('}'), textValue.lastIndexOf(']'))
  if (first > 0 || (last >= 0 && last < textValue.length - 1)) {
    if (first >= 0 && last > first) textValue = textValue.slice(first, last + 1)
  }
  return textValue
}

export type JsonParseResult = { ok: true; value: unknown } | { ok: false; message: string }

/** 宽松的 JSON.parse：带上位置信息的错误提示（按当前界面语言） */
export function parseJsonLoose(input: string): JsonParseResult {
  const body = extractJsonText(input)
  if (!body) return { ok: false, message: t('内容为空') }
  try {
    return { ok: true, value: JSON.parse(body) }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return { ok: false, message: t('不是合法的 JSON：{error}', { error: message }) }
  }
}
