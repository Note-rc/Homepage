import { useEffect } from 'react'
import { runSync } from '@/sync/engine'
import { createDefaultDeps } from '@/sync/runtime'
import { flushPendingSave, useAppStore } from '@/store/useAppStore'

const DEBOUNCE_MS = 3000

/**
 * 本地文件同步只能在页面里跑（文件句柄的授权需要页面上下文）：
 * 打开时同步一次；数据变化后防抖同步；页面切到后台时立刻同步一次。
 * 网络方式（Gist / WebDAV）由 background.ts 负责。
 */
export function useFileSync(ready: boolean): void {
  useEffect(() => {
    if (!ready) return
    const deps = createDefaultDeps()
    const run = () => void flushPendingSave().then(() => runSync(deps, { only: ['file'] }))

    run()
    let timer: ReturnType<typeof setTimeout> | undefined
    const unsubscribe = useAppStore.subscribe((state, prev) => {
      if (state.data === prev.data) return
      clearTimeout(timer)
      timer = setTimeout(run, DEBOUNCE_MS)
    })
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') run()
    }
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      clearTimeout(timer)
      unsubscribe()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [ready])
}
