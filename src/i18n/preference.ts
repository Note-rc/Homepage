import { getLocal, setLocal, subscribeLocal } from '@/storage/appStorage'
import { applyLanguagePreference, type LanguagePreference } from './index'

/**
 * 语言偏好的持久化。
 * 偏好只存在本机（不进同步快照）：不同设备的浏览器语言可能不一样，各用各的更符合预期。
 * 单独成文件是为了让 ./index.ts 不依赖存储模块（存储模块又会用到 t()，会形成循环引用）。
 */

const LANGUAGE_KEY = 'language'

function isPreference(value: unknown): value is LanguagePreference {
  return value === 'auto' || value === 'zh' || value === 'en'
}

let subscribed = false

/**
 * 读取已保存的语言偏好并应用，同时监听其他页面（其他新标签页、后台）对它的修改。
 * 页面渲染之前、后台每次同步之前调用；可以重复调用。读取失败时保持当前语言。
 */
export async function initLocale(): Promise<void> {
  try {
    const saved = await getLocal<unknown>(LANGUAGE_KEY)
    applyLanguagePreference(isPreference(saved) ? saved : 'auto')
  } catch {
    // 读不到偏好就按浏览器语言显示，不影响使用
  }
  if (subscribed) return
  subscribed = true
  subscribeLocal<unknown>(LANGUAGE_KEY, (value) => applyLanguagePreference(isPreference(value) ? value : 'auto'))
}

/** 切换界面语言：立即生效，并保存到本机 */
export async function setLanguagePreference(preference: LanguagePreference): Promise<void> {
  applyLanguagePreference(preference)
  await setLocal(LANGUAGE_KEY, preference)
}
