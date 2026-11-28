import { t } from '@/i18n'
import { IMPORT_FORMAT } from '@/types/import'

/**
 * Homely（https://github.com/Terrance/Homely）的 Links JSON：
 * block { title, buttons[] } -> button { title, url, external?, style? } | { title, menu[], style? }
 * menu 是 link 与 heading（字符串）的列表，空字符串表示无标题分组。
 */

type Obj = Record<string, unknown>

function isObj(value: unknown): value is Obj {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isBlock(value: unknown): boolean {
  return isObj(value) && Array.isArray(value.buttons)
}

/** 取出 block 数组：顶层是数组，或在 links / blocks 字段里（字段也可能是 JSON 字符串） */
export function extractHomelyBlocks(value: unknown): unknown[] | null {
  let candidate: unknown = value
  if (isObj(value)) candidate = value.links ?? value.blocks
  if (typeof candidate === 'string') {
    try {
      candidate = JSON.parse(candidate)
    } catch {
      return null
    }
  }
  if (Array.isArray(candidate) && candidate.some(isBlock)) return candidate
  return null
}

export function isHomelyLinks(value: unknown): boolean {
  return extractHomelyBlocks(value) !== null
}

function mapButton(button: unknown): Obj | null {
  if (!isObj(button)) return null
  const common: Obj = { title: button.title }
  if (typeof button.style === 'string') common.color = button.style

  if (Array.isArray(button.menu)) {
    const children: Obj[] = []
    for (const entry of button.menu) {
      if (typeof entry === 'string') {
        if (entry.trim()) children.push({ type: 'heading', title: entry.trim() })
      } else if (isObj(entry)) {
        children.push({
          type: 'link',
          title: entry.title,
          url: entry.url,
          ...(entry.external === true ? { openInNewTab: true } : {}),
        })
      }
    }
    return { type: 'folder', title: button.title, children }
  }
  return {
    type: 'link',
    title: button.title,
    url: button.url,
    ...(typeof common.color === 'string' ? { color: common.color } : {}),
    ...(button.external === true ? { openInNewTab: true } : {}),
  }
}

/**
 * 把 Homely 的 Links JSON 转成 ImportDocument 形状的原始对象（"保持原结构"策略）：
 * 每个 block 变成一个 linkGroup，带 menu 的 button 变成 folder，全部放进同一个页面。
 * 输出会再交给 normalizeImportDocument 做校验与规范化。
 */
export function homelyToImportDocument(value: unknown): Obj | null {
  const blocks = extractHomelyBlocks(value)
  if (!blocks) return null
  const widgets: Obj[] = []
  for (const block of blocks) {
    if (!isBlock(block)) continue
    const b = block as Obj
    const items = (b.buttons as unknown[]).map(mapButton).filter((x): x is Obj => x !== null)
    widgets.push({ type: 'linkGroup', title: b.title, items })
  }
  return {
    format: IMPORT_FORMAT,
    meta: { source: 'homely', note: t('保持原结构') },
    pages: [{ title: t('首页'), widgets }],
  }
}
