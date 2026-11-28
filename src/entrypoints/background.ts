import { initLocale } from '@/i18n/preference'
import { runSync } from '@/sync/engine'
import { createDefaultDeps } from '@/sync/runtime'

/**
 * 后台负责网络同步（Gist / WebDAV）：
 *  - 新标签页修改数据后，防抖几秒再同步
 *  - 新标签页打开或用户点「立即同步」时，通过消息触发
 *  - 每 15 分钟定时同步一次，拉取其他设备的更新
 * 本地文件同步依赖用户授权的文件句柄，只能在页面里跑，见 hooks/useFileSync.ts。
 */
export default defineBackground(() => {
  const DEBOUNCE_MS = 5000
  let timer: ReturnType<typeof setTimeout> | undefined
  /** 引擎自己写入的 updatedAt，用来忽略它引起的 storage 变更，避免同步完又触发一轮 */
  let lastEngineWrite = 0

  const deps = createDefaultDeps({ onSave: (updatedAt) => (lastEngineWrite = updatedAt) })
  // 同步失败的原因会存进状态、显示在界面上，所以每次同步前先读一遍用户选的界面语言
  const run = async () => {
    await initLocale()
    return runSync(deps, { only: ['gist', 'webdav'] })
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes.appData) return
    const next = changes.appData.newValue as { updatedAt?: number } | undefined
    if (next?.updatedAt === lastEngineWrite) return
    clearTimeout(timer)
    timer = setTimeout(() => void run(), DEBOUNCE_MS)
  })

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type !== 'sync-now') return false
    void run().then(sendResponse)
    return true // 异步响应
  })

  chrome.alarms.create('periodic-sync', { periodInMinutes: 15 })
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === 'periodic-sync') void run()
  })

  chrome.runtime.onStartup.addListener(() => void run())
  chrome.runtime.onInstalled.addListener(() => void run())
})
