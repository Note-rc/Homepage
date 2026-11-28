import { getLocale } from '@/i18n'
import { hostOf } from '@/lib/url'
import { SITE_CATEGORIES_EN, SITE_TITLES_EN } from './localized'
import { PRESET_BY_ID, SITE_PRESETS, type SiteCategory, type SitePreset } from './sites'
import { PRESET_PNG_IDS, PRESET_SVG_ICONS } from './icons.generated'

export { SITE_CATEGORIES, SITE_PRESETS, PRESET_BY_ID } from './sites'
export type { SitePreset, SiteCategory } from './sites'

const PNG_SET = new Set(PRESET_PNG_IDS)

/**
 * 预设 logo 的渲染信息：svg 用 path + 品牌色，png 用扩展内置位图，null 表示没有内置 logo
 */
export type PresetIcon =
  | { kind: 'svg'; path: string; hex: string }
  | { kind: 'png'; file: string }
  | null

export function getPresetIcon(id: string): PresetIcon {
  const svg = PRESET_SVG_ICONS[id]
  if (svg) return { kind: 'svg', path: svg.path, hex: svg.hex }
  if (PNG_SET.has(id)) return { kind: 'png', file: `/preset-icons/${id}.png` }
  return null
}

/** 域名 -> 预设 的索引，按域名长度降序，保证 translate.google.com 先于 google.com 命中 */
const DOMAIN_INDEX: Array<{ domain: string; preset: SitePreset }> = SITE_PRESETS.flatMap((preset) =>
  preset.domains.map((domain) => ({ domain, preset })),
).sort((a, b) => b.domain.length - a.domain.length)

/** 按 URL 的域名匹配常用网站预设（支持子域名），没命中返回 undefined */
export function matchPreset(url: string): SitePreset | undefined {
  const host = hostOf(url)
  if (!host) return undefined
  return DOMAIN_INDEX.find(({ domain }) => host === domain || host.endsWith(`.${domain}`))?.preset
}

/** 网站预设在当前界面语言下的名称（英文界面且有英文名时用英文名） */
export function presetTitle(preset: SitePreset): string {
  return (getLocale() === 'en' && SITE_TITLES_EN[preset.id]) || preset.title
}

/** 网站分类在当前界面语言下的名称 */
export function categoryLabel(category: SiteCategory): string {
  return (getLocale() === 'en' && SITE_CATEGORIES_EN[category.id]) || category.label
}

/** 在预设中搜索：标题（中英文）、关键词、域名、id 都参与匹配，空字符串返回全部 */
export function searchPresets(query: string, category?: string): SitePreset[] {
  const q = query.trim().toLowerCase()
  return SITE_PRESETS.filter((preset) => {
    if (category && preset.category !== category) return false
    if (!q) return true
    return [preset.id, preset.title, SITE_TITLES_EN[preset.id] ?? '', ...preset.keywords, ...preset.domains].some((field) =>
      field.toLowerCase().includes(q),
    )
  })
}

export function getPreset(id: string): SitePreset | undefined {
  return PRESET_BY_ID[id]
}
