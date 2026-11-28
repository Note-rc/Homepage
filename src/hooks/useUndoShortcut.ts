import { useEffect } from 'react'
import { undoLast } from '@/lib/undoToast'

/** Cmd/Ctrl + Z：撤销最近一次删除、展开、合并、移动等操作 */
export function useUndoShortcut(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'z') return
      const el = e.target as HTMLElement | null
      // 输入框里的 Cmd+Z 是撤销打字，交给浏览器
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return
      // 对话框打开时（含搜索面板）不去动背后的数据
      if (document.querySelector('.modal-mask')) return
      e.preventDefault()
      undoLast()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
