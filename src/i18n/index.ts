import { en, type MsgKey } from './en'

/**
 * 轻量 i18n：不依赖第三方库。
 *
 *  - 中文原文就是 key：`t('保存')`，中文界面直接显示 key 本身；英文界面查 ./en.ts 里的词典。
 *  - 词典的 key 就是 MsgKey 类型，所以 `t()` 里写了词典里没有的文案会直接报编译错误，不会漏翻译。
 *  - 文案里的 `{name}` 是占位符，参数在第二个参数里传入，漏传或多传也会报编译错误。
 *  - React 组件里用 `useT()`（见 ./react.ts），切换语言后会自动重新渲染；
 *    store、lib、同步引擎这类非组件代码直接用这里的 `t()`，翻译发生在调用的那一刻。
 *  - 模块顶层的常量（下拉选项、预设列表）不能直接调用 t()，因为那时还不知道用户选了什么语言：
 *    用 `msg('...')` 标记 key（只做类型检查，原样返回），渲染时再 `t(key)`。
 */

export type { MsgKey }

/**
 * 界面语言：zh 简体中文 | en English
 */
export type Locale = 'zh' | 'en'

/**
 * 语言偏好：auto 跟随浏览器语言 | zh | en
 */
export type LanguagePreference = 'auto' | Locale

export interface LanguageState {
  /**
   * locale: 当前实际使用的界面语言
   */
  locale: Locale
  /**
   * preference: 用户选择的偏好，auto 时 locale 由浏览器语言决定
   */
  preference: LanguagePreference
}

/**
 * 占位符参数：key 里的 {name} 会被替换成对应的值
 */
export type MessageParams = Record<string, string | number>

type ParamNames<S extends string> = S extends `${string}{${infer P}}${infer Rest}` ? P | ParamNames<Rest> : never

/**
 * key 里有占位符时，要求传入同名参数；没有占位符时不允许传参
 */
export type MessageArgs<K extends string> = [ParamNames<K>] extends [never] ? [] : [params: Record<ParamNames<K>, string | number>]

export type TFunction = <K extends MsgKey>(key: K, ...args: MessageArgs<K>) => string

/**
 * 不含 {占位符} 的 key。数据结构里存「待翻译的 key」时用这个类型：
 * 联合类型的 key 会让 t() 要求传入所有占位符参数，限定成无占位符的 key 才能直接 t(key)。
 */
export type PlainMsgKey = { [K in MsgKey]: [ParamNames<K>] extends [never] ? K : never }[MsgKey]

type Entry = string | ((params: MessageParams) => string)

/** 浏览器语言是中文（含繁体、港澳台）时用中文，其余都用英文 */
export function detectLocale(): Locale {
  let lang = ''
  try {
    lang = (typeof chrome !== 'undefined' && chrome.i18n?.getUILanguage?.()) || ''
  } catch {
    // 非扩展环境没有 chrome.i18n
  }
  if (!lang && typeof navigator !== 'undefined') lang = navigator.language || ''
  return lang.toLowerCase().startsWith('zh') ? 'zh' : 'en'
}

function interpolate(text: string, params?: MessageParams): string {
  if (!params) return text
  return text.replace(/\{(\w+)\}/g, (match, name: string) => (name in params ? String(params[name]) : match))
}

/** 把 key 翻译成指定语言；英文词典里没有时退回 key 本身（类型检查保证不会发生） */
export function translate(locale: Locale, key: MsgKey, params?: MessageParams): string {
  if (locale === 'zh') return interpolate(key, params)
  const entry = (en as unknown as Record<string, Entry | undefined>)[key]
  if (entry === undefined) return interpolate(key, params)
  return typeof entry === 'function' ? entry(params ?? {}) : interpolate(entry, params)
}

function makeT(locale: Locale): TFunction {
  return (key, ...args) => translate(locale, key, (args as unknown[])[0] as MessageParams | undefined)
}

/** 固定语言的翻译函数，引用稳定，可以放进 useMemo / useEffect 的依赖里 */
export const translators: Record<Locale, TFunction> = { zh: makeT('zh'), en: makeT('en') }

// ---------------------------------------------------------------------------
// 当前语言
// ---------------------------------------------------------------------------

let state: LanguageState = { preference: 'auto', locale: detectLocale() }
const listeners = new Set<() => void>()

function syncDocumentLang(): void {
  if (typeof document !== 'undefined') document.documentElement.lang = state.locale === 'zh' ? 'zh-CN' : 'en'
}
syncDocumentLang()

/** 当前语言状态；没有变化时返回同一个对象，可以直接交给 useSyncExternalStore */
export function getLanguageState(): LanguageState {
  return state
}

export function getLocale(): Locale {
  return state.locale
}

/** 订阅语言变化，返回取消订阅函数 */
export function subscribeLanguage(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** 应用语言偏好：auto 时按浏览器语言决定；没有变化时什么都不做 */
export function applyLanguagePreference(preference: LanguagePreference): void {
  const locale = preference === 'auto' ? detectLocale() : preference
  if (state.preference === preference && state.locale === locale) return
  state = { preference, locale }
  syncDocumentLang()
  for (const listener of listeners) listener()
}

/** 直接指定界面语言（单元测试、脚本使用） */
export function setLocale(locale: Locale): void {
  applyLanguagePreference(locale)
}

/** 翻译成当前界面语言 */
export function t<K extends MsgKey>(key: K, ...args: MessageArgs<K>): string {
  return translate(state.locale, key, (args as unknown[])[0] as MessageParams | undefined)
}

/** 标记一个翻译 key：只做类型检查并原样返回，用于模块顶层的常量，渲染时再 t(key) */
export function msg<K extends MsgKey>(key: K): K {
  return key
}

/** 日期、时间格式化使用的 Intl 语言标签，跟随界面语言而不是浏览器语言 */
export function intlLocale(locale: Locale = state.locale): string {
  return locale === 'zh' ? 'zh-CN' : 'en-US'
}
