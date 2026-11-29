import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { en } from '@/i18n/en'
import {
  applyLanguagePreference,
  detectLocale,
  getLanguageState,
  getLocale,
  intlLocale,
  setLocale,
  subscribeLanguage,
  t,
  translate,
  translators,
  type MsgKey,
} from '@/i18n'
import { buildFixPrompt, buildPrompt, STRATEGIES } from '@/importers/prompt'
import { formatAge, formatCount } from '@/lib/feed'
import { SIZE_PRESETS, sizePresetLabel } from '@/lib/layout'
import { dayLabel, describeWeather, geolocationFailureReason } from '@/lib/weather'
import { FEED_CATEGORIES, FEED_PRESETS, feedCategoryLabel, feedDesc, feedTitle, searchFeedPresets } from '@/presets/feeds'
import { SITE_CATEGORIES, SITE_PRESETS, categoryLabel, presetTitle, searchPresets } from '@/presets'
import { useAppStore } from '@/store/useAppStore'
import { createEmptyAppData } from '@/lib/appData'
import { createWidget } from '@/lib/widgets'

const SRC = resolve(__dirname, '../src')
const CJK = /[\u4e00-\u9fff]/
const entries = en as unknown as Record<string, string | ((params: Record<string, string | number>) => string)>

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? walk(path) : [path]
  })
}

/** 源码里 t('…') / msg('…') 的全部字符串 key（和 scripts 里提取词典用的规则一致） */
function usedKeys(): Set<string> {
  const re = /(?<![\w.$])(?:t|msg)\(\s*('(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*")/g
  const keys = new Set<string>()
  const files = walk(SRC).filter((f) => /\.(ts|tsx)$/.test(f) && !f.includes('/i18n/') && !f.endsWith('.generated.ts'))
  for (const file of files) {
    const text = readFileSync(file, 'utf8')
    for (const match of text.matchAll(re)) keys.add((0, eval)(match[1]!) as string)
  }
  return keys
}

const placeholders = (text: string): string[] => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!))].sort()
/** 按 key 里的占位符造一组参数：count 之类的用数字，其余用字符串 */
const sampleParams = (key: string, count: number): Record<string, string | number> =>
  Object.fromEntries(placeholders(key).map((name) => [name, /count|chance|status|code|index|pages|widgets|links|skipped|level|humidity/.test(name) ? count : `<${name}>`]))

afterEach(() => setLocale('zh'))

describe('英文词典', () => {
  it('源码里用到的每个 key 都有英文，词典里也没有多余的 key', () => {
    const used = usedKeys()
    const defined = new Set(Object.keys(en))
    expect([...used].filter((k) => !defined.has(k)).sort()).toEqual([])
    expect([...defined].filter((k) => !used.has(k)).sort()).toEqual([])
  })

  it('英文里没有残留的中文', () => {
    for (const [key, entry] of Object.entries(entries)) {
      const text = typeof entry === 'function' ? entry(sampleParams(key, 2)) : entry
      expect(text, key).not.toMatch(CJK)
    }
  })

  it('英文保留了中文原文里的全部 {占位符}', () => {
    for (const [key, entry] of Object.entries(entries)) {
      if (typeof entry === 'function') continue
      expect(placeholders(entry), key).toEqual(placeholders(key))
    }
  })

  it('函数形式的词条用到所有占位符，单复数都能正常输出', () => {
    for (const [key, entry] of Object.entries(entries)) {
      if (typeof entry !== 'function') continue
      for (const count of [1, 2]) {
        const params = sampleParams(key, count)
        const text = entry(params)
        expect(text, key).not.toMatch(/undefined|NaN|\{\w+\}/)
        // 参数里每个占位符的值都应该出现在结果里（note 这类可以为空的除外）
        for (const [name, value] of Object.entries(params)) {
          if (name === 'note') continue
          expect(text, `${key} → ${name}`).toContain(String(value))
        }
      }
    }
  })

  it('<b> / <code> 标记在中英文里成对且数量一致', () => {
    for (const [key, entry] of Object.entries(entries)) {
      const text = typeof entry === 'function' ? entry(sampleParams(key, 2)) : entry
      for (const tag of ['b', 'code']) {
        const open = (s: string) => (s.match(new RegExp(`<${tag}>`, 'g')) ?? []).length
        const close = (s: string) => (s.match(new RegExp(`</${tag}>`, 'g')) ?? []).length
        expect(open(text), key).toBe(open(key))
        expect(close(text), key).toBe(close(key))
      }
    }
  })
})

describe('translate / t', () => {
  it('中文直接返回 key 并替换占位符', () => {
    expect(translate('zh', '已添加 {title}', { title: 'GitHub' })).toBe('已添加 GitHub')
    expect(t('保存')).toBe('保存')
  })

  it('英文查词典并替换占位符', () => {
    setLocale('en')
    expect(t('保存')).toBe('Save')
    expect(t('已添加 {title}', { title: 'GitHub' })).toBe('Added GitHub')
    expect(translators.en('取消')).toBe('Cancel')
    expect(translators.zh('取消')).toBe('取消')
  })

  it('英文的单复数', () => {
    setLocale('en')
    expect(t('已导入 {count} 个链接', { count: 1 })).toBe('Imported 1 link')
    expect(t('已导入 {count} 个链接', { count: 3 })).toBe('Imported 3 links')
    expect(t('已导入 {count} 个链接，跳过 {skipped} 个重复链接', { count: 2, skipped: 1 })).toBe('Imported 2 links, skipped 1 duplicate link')
    expect(t('（另有 {count} 个已在组里，已跳过）', { count: 1 })).toBe('(1 already in the group was skipped)')
    expect(t('（另有 {count} 个已在组里，已跳过）', { count: 4 })).toBe('(4 already in the group were skipped)')
    expect(t('解析出 <b>{pages}</b> 个页面、<b>{widgets}</b> 个组件、<b>{links}</b> 个链接', { pages: 1, widgets: 2, links: 1 })).toBe(
      'Found <b>1</b> page, <b>2</b> widgets and <b>1</b> link',
    )
  })

  it('撤销提示：过去时的操作名称直接拼接，备注用空格隔开', () => {
    setLocale('en')
    expect(t('已{label}{note}', { label: 'Deleted “A”', note: '' })).toBe('Deleted “A”')
    expect(t('已{label}{note}', { label: 'Added “A” to “B”', note: '(1 already in the group was skipped)' })).toBe(
      'Added “A” to “B” (1 already in the group was skipped)',
    )
    expect(t('已撤销：{label}', { label: 'Deleted “A”' })).toBe('Undone: Deleted “A”')
    setLocale('zh')
    expect(t('已{label}{note}', { label: '删除「A」', note: '' })).toBe('已删除「A」')
  })

  it('占位符的值里带有 {x} 样式的文本时原样保留，不会被二次替换', () => {
    expect(t('已添加 {title}', { title: '{count}' })).toBe('已添加 {count}')
  })
})

describe('语言偏好', () => {
  it('auto 按浏览器语言：中文（含繁体）用中文，其余用英文', () => {
    const original = Object.getOwnPropertyDescriptor(navigator, 'language')
    const stub = (language: string) => Object.defineProperty(navigator, 'language', { value: language, configurable: true })
    try {
      stub('zh-CN')
      expect(detectLocale()).toBe('zh')
      stub('zh-TW')
      expect(detectLocale()).toBe('zh')
      stub('en-US')
      expect(detectLocale()).toBe('en')
      stub('ja-JP')
      expect(detectLocale()).toBe('en')
      stub('en-US')
      applyLanguagePreference('auto')
      expect(getLanguageState()).toEqual({ preference: 'auto', locale: 'en' })
      stub('zh-CN')
      applyLanguagePreference('auto')
      expect(getLocale()).toBe('zh')
    } finally {
      if (original) Object.defineProperty(navigator, 'language', original)
      else Reflect.deleteProperty(navigator, 'language')
    }
  })

  it('切换语言会通知订阅者并更新 <html lang>；没有变化时不通知', () => {
    let calls = 0
    const off = subscribeLanguage(() => calls++)
    applyLanguagePreference('en')
    expect(calls).toBe(1)
    expect(document.documentElement.lang).toBe('en')
    applyLanguagePreference('en')
    expect(calls).toBe(1)
    applyLanguagePreference('zh')
    expect(calls).toBe(2)
    expect(document.documentElement.lang).toBe('zh-CN')
    off()
    applyLanguagePreference('en')
    expect(calls).toBe(2)
  })

  it('日期时间格式跟随界面语言', () => {
    expect(intlLocale('zh')).toBe('zh-CN')
    expect(intlLocale('en')).toBe('en-US')
    setLocale('en')
    expect(intlLocale()).toBe('en-US')
  })
})

describe('各模块的英文输出', () => {
  it('天气描述、星期、风速定位失败原因', () => {
    setLocale('en')
    expect(describeWeather(0, true)).toEqual({ label: 'Clear', icon: '☀️' })
    expect(describeWeather(63).label).toBe('Moderate rain')
    expect(describeWeather(1234).label).toBe('Unknown')
    expect(dayLabel('2026-11-27', 0)).toBe('Today')
    expect(dayLabel('2026-11-28', 1)).toBe('Tomorrow')
    expect(dayLabel('2026-11-30', 3)).toBe('Mon')
    expect(geolocationFailureReason(3, '', false)).toBe('Device location timed out')
    expect(geolocationFailureReason(1, '', true)).toContain('Location Services')
    expect(geolocationFailureReason(2, 'boom', false)).toContain('boom')
  })

  it('订阅：数量简写与发布时间', () => {
    setLocale('en')
    expect(formatCount(999)).toBe('999')
    expect(formatCount(12345)).toBe('12.3K')
    expect(formatCount(6859022)).toBe('6.9M')
    expect(formatCount(1_200_000_000)).toBe('1.2B')
    const now = Date.UTC(2026, 10, 29, 12)
    expect(formatAge(now - 30_000, now)).toBe('just now')
    expect(formatAge(now - 5 * 60_000, now)).toBe('5 min ago')
    expect(formatAge(now - 3 * 3_600_000, now)).toBe('3 hr ago')
    expect(formatAge(now - 2 * 86_400_000, now)).toBe('2d ago')
  })

  it('尺寸预设名称', () => {
    const labels = (locale: 'zh' | 'en') => {
      setLocale(locale)
      return SIZE_PRESETS.linkGroup.map((p) => sizePresetLabel(p, translators[locale]))
    }
    expect(labels('zh')).toEqual(['小 · 2×2', '中 · 3×3', '大 · 4×4', '宽 · 4×2', '高 · 2×4'])
    expect(labels('en')).toEqual(['Small · 2×2', 'Medium · 3×3', 'Large · 4×4', 'Wide · 4×2', 'Tall · 2×4'])
  })

  it('撤销记录的名称按当时的语言生成', () => {
    const makeData = () => {
      const data = createEmptyAppData()
      const page = data.pages[0]!
      page.widgets.push(createWidget({ type: 'link', props: { title: 'GitHub', url: 'https://github.com' } }, { x: 0, y: 0, w: 1, h: 1 }))
      return { data, pageId: page.id, widgetId: page.widgets[0]!.id }
    }
    for (const [locale, expected] of [
      ['zh', '删除「GitHub」'],
      ['en', 'Deleted “GitHub”'],
    ] as const) {
      setLocale(locale)
      const { data, pageId, widgetId } = makeData()
      useAppStore.setState({ data, activePageId: pageId })
      expect(useAppStore.getState().removeWidgets(pageId, [widgetId])).toBe(true)
      expect(useAppStore.getState().undo()).toBe(expected)
    }
  })

  it('默认页面名称', () => {
    expect(createEmptyAppData().pages[0]!.title).toBe('首页')
    setLocale('en')
    expect(createEmptyAppData().pages[0]!.title).toBe('Home')
  })
})

describe('预设网站与订阅源', () => {
  it('中文名称的预设都有英文名，分类和介绍也是', () => {
    for (const preset of SITE_PRESETS) {
      setLocale('en')
      expect(presetTitle(preset), preset.id).not.toMatch(CJK)
    }
    for (const category of SITE_CATEGORIES) {
      setLocale('en')
      expect(categoryLabel(category), category.id).not.toMatch(CJK)
    }
    for (const preset of FEED_PRESETS) {
      setLocale('en')
      expect(feedTitle(preset), preset.id).not.toMatch(CJK)
      expect(feedDesc(preset), preset.id).not.toMatch(CJK)
    }
    for (const category of FEED_CATEGORIES) {
      setLocale('en')
      expect(feedCategoryLabel(category), category.id).not.toMatch(CJK)
    }
  })

  it('中文界面保持原名，英文界面用英文名', () => {
    const baidu = SITE_PRESETS.find((p) => p.id === 'baidu')!
    expect(presetTitle(baidu)).toBe('百度')
    setLocale('en')
    expect(presetTitle(baidu)).toBe('Baidu')
    const sspai = FEED_PRESETS.find((p) => p.id === 'sspai')!
    expect(feedTitle(sspai)).toBe('SSPAI')
  })

  it('不论界面语言，中英文名称都能搜到', () => {
    for (const locale of ['zh', 'en'] as const) {
      setLocale(locale)
      expect(searchPresets('百度').map((p) => p.id)).toContain('baidu')
      expect(searchPresets('baidu').map((p) => p.id)).toContain('baidu')
      expect(searchPresets('google translate').map((p) => p.id)).toContain('google-translate')
      expect(searchFeedPresets('少数派').map((p) => p.id)).toContain('sspai')
      expect(searchFeedPresets('sspai').map((p) => p.id)).toContain('sspai')
      expect(searchFeedPresets('productivity').map((p) => p.id)).toContain('sspai')
    }
  })
})

describe('AI 导入提示词', () => {
  it('中文界面生成中文提示词，英文界面生成不含中文的英文提示词', () => {
    for (const strategy of STRATEGIES) {
      const zh = buildPrompt({ strategy: strategy.id, locale: 'zh' })
      expect(zh, strategy.id).toContain('你是一个数据转换助手')
      const english = buildPrompt({ strategy: strategy.id, locale: 'en', rawData: '{"a": 1}' })
      expect(english, strategy.id).toContain('You are a data conversion assistant')
      expect(english, strategy.id).toContain('{"a": 1}')
      expect(english, strategy.id).not.toMatch(CJK)
      expect(english, strategy.id).not.toContain('{{')
    }
  })

  it('默认跟随当前界面语言', () => {
    expect(buildPrompt({ strategy: 'keep' })).toContain('你是一个数据转换助手')
    setLocale('en')
    expect(buildPrompt({ strategy: 'keep' })).toContain('You are a data conversion assistant')
    expect(buildPrompt({ strategy: 'regroup', maxPages: 3 })).toContain('at most 3 pages')
  })

  it('修复提示词有英文版', () => {
    expect(buildFixPrompt('- [错误] pages: 缺少 pages 数组', 'zh')).toContain('缺少 pages 数组')
    const english = buildFixPrompt('- [Error] pages: Missing pages array', 'en')
    expect(english).toContain('Missing pages array')
    expect(english).not.toMatch(CJK)
  })

  it('每种整理方式的名称都有英文', () => {
    setLocale('en')
    for (const strategy of STRATEGIES) {
      expect(t(strategy.label), strategy.id).not.toMatch(CJK)
      expect(t(strategy.desc), strategy.id).not.toMatch(CJK)
    }
  })
})

describe('docs/ai-import 的英文版', () => {
  const read = (path: string) => readFileSync(resolve(__dirname, '../docs/ai-import', path), 'utf8')

  /** 去掉 description 之后的 schema 结构应该和中文版完全一致（改了 zod schema 却忘了运行 pnpm gen:schema 会在这里失败） */
  const stripDescriptions = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(stripDescriptions)
    if (typeof node !== 'object' || node === null) return node
    return Object.fromEntries(
      Object.entries(node)
        .filter(([key]) => key !== 'description')
        .map(([key, value]) => [key, stripDescriptions(value)]),
    )
  }

  it('英文 schema 与中文 schema 结构一致，且不含中文', () => {
    const zh = JSON.parse(read('schema.v1.json')) as unknown
    const english = JSON.parse(read('en/schema.v1.json')) as unknown
    expect(stripDescriptions(english)).toEqual(stripDescriptions(zh))
    expect(JSON.stringify(english)).not.toMatch(CJK)
  })

  it('英文示例与中文示例结构一致，且不含中文', () => {
    for (const name of ['output-keep-structure.json', 'output-flatten.json', 'output-by-page.json']) {
      const zh = JSON.parse(read(`examples/${name}`)) as { pages: Array<{ widgets: unknown[] }> }
      const english = JSON.parse(read(`en/examples/${name}`)) as { pages: Array<{ widgets: unknown[] }> }
      expect(english.pages.length, name).toBe(zh.pages.length)
      expect(english.pages.map((p) => p.widgets.length), name).toEqual(zh.pages.map((p) => p.widgets.length))
      expect(JSON.stringify(english), name).not.toMatch(CJK)
    }
  })

  it('英文文档里没有中文', () => {
    for (const name of ['en/prompt.md', 'en/fix-prompt.md', 'en/field-guide.md']) expect(read(name), name).not.toMatch(CJK)
  })

  it('英文提示词模板和中文模板有同样的占位符', () => {
    const marks = (text: string) => [...new Set([...text.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]!))].sort()
    expect(marks(read('en/prompt.md'))).toEqual(marks(read('prompt.md')))
    expect(marks(read('en/fix-prompt.md'))).toEqual(marks(read('fix-prompt.md')))
  })
})

describe('Chrome Web Store 本地化字段长度', () => {
  // 商店上传时按 locale 校验：name ≤ 45，description ≤ 132（浏览器本地加载不强制）
  const localesDir = resolve(__dirname, '../src/public/_locales')

  it('每个 locale 的 extName / extDescription 都在上限内，且键齐全', () => {
    const locales = readdirSync(localesDir).filter((name) => statSync(join(localesDir, name)).isDirectory())
    expect(locales).toContain('en')
    for (const locale of locales) {
      const messages = JSON.parse(readFileSync(join(localesDir, locale, 'messages.json'), 'utf8')) as Record<
        string,
        { message?: string }
      >
      const name = messages.extName?.message ?? ''
      const description = messages.extDescription?.message ?? ''
      expect(name.length, `${locale} extName`).toBeGreaterThan(0)
      expect(name.length, `${locale} extName`).toBeLessThanOrEqual(45)
      expect(description.length, `${locale} extDescription`).toBeGreaterThan(0)
      expect(description.length, `${locale} extDescription`).toBeLessThanOrEqual(132)
    }
  })
})

// 防止 MsgKey 被意外放宽成 string：这里的赋值如果能通过编译，说明类型约束失效了
const _typed: MsgKey = '保存'
void _typed
