import { sanitizeAppData, isAppData } from '@/lib/appData'
import type { AppData } from '@/types/data'

/**
 * 本地存储：优先 chrome.storage.local（配合 unlimitedStorage，多个新标签页之间可通过 onChanged 同步），
 * 在非扩展环境（单元测试、普通网页调试）回退到 localStorage。
 *
 * 两类数据：
 *  - appData：用户数据，会参与同步与备份
 *  - 设备本地数据（getLocal / setLocal）：同步凭据、UI 状态等，不进快照、不进导出
 */

const APP_DATA_KEY = 'appData'
const LOCAL_PREFIX = 'local:'

function hasChromeStorage(): boolean {
  return typeof chrome !== 'undefined' && !!chrome.storage?.local
}

async function rawGet(key: string): Promise<unknown> {
  if (hasChromeStorage()) {
    const result = await chrome.storage.local.get(key)
    return result[key]
  }
  const text = localStorage.getItem(key)
  return text ? JSON.parse(text) : undefined
}

async function rawSet(key: string, value: unknown): Promise<void> {
  if (hasChromeStorage()) {
    await chrome.storage.local.set({ [key]: value })
  } else {
    localStorage.setItem(key, JSON.stringify(value))
  }
}

async function rawRemove(key: string): Promise<void> {
  if (hasChromeStorage()) await chrome.storage.local.remove(key)
  else localStorage.removeItem(key)
}

export async function loadAppData(): Promise<AppData | null> {
  const value = await rawGet(APP_DATA_KEY)
  return isAppData(value) ? sanitizeAppData(value) : null
}

export async function saveAppData(data: AppData): Promise<void> {
  await rawSet(APP_DATA_KEY, data)
}

/** 监听其他新标签页 / 同步引擎对 appData 的修改，返回取消订阅函数 */
export function subscribeAppData(callback: (data: AppData) => void): () => void {
  if (!hasChromeStorage()) return () => {}
  const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
    if (area !== 'local' || !changes[APP_DATA_KEY]) return
    const value = changes[APP_DATA_KEY].newValue
    if (isAppData(value)) callback(sanitizeAppData(value))
  }
  chrome.storage.onChanged.addListener(listener)
  return () => chrome.storage.onChanged.removeListener(listener)
}

/** 读取设备本地数据（不参与同步） */
export async function getLocal<T>(key: string): Promise<T | undefined> {
  return (await rawGet(LOCAL_PREFIX + key)) as T | undefined
}

/** 写入设备本地数据（不参与同步） */
export async function setLocal<T>(key: string, value: T): Promise<void> {
  await rawSet(LOCAL_PREFIX + key, value)
}

export async function removeLocal(key: string): Promise<void> {
  await rawRemove(LOCAL_PREFIX + key)
}

/** 监听设备本地数据（getLocal / setLocal 写入的）的变化，包括其他页面和后台的修改，返回取消订阅函数 */
export function subscribeLocal<T>(key: string, callback: (value: T | undefined) => void): () => void {
  if (!hasChromeStorage()) return () => {}
  const storageKey = LOCAL_PREFIX + key
  const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
    if (area === 'local' && changes[storageKey]) callback(changes[storageKey].newValue as T | undefined)
  }
  chrome.storage.onChanged.addListener(listener)
  return () => chrome.storage.onChanged.removeListener(listener)
}
