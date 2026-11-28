import { dismissToast, toast } from '@/components/basic/Toast'
import { peekUndoLabel, useAppStore } from '@/store/useAppStore'

/** 撤销提示的去重 key：屏幕上永远只有最近一次操作的撤销入口，点「撤销」撤销的就是它 */
const UNDO_TOAST_KEY = 'undo'
/** 比普通提示停留得久一些，给用户反应时间 */
const UNDO_TOAST_MS = 6000

/** 撤销最近一次操作，并给出反馈；快捷键和提示里的「撤销」按钮都走这里 */
export function undoLast(): void {
  const label = useAppStore.getState().undo()
  dismissToast(UNDO_TOAST_KEY)
  toast(label ? `已撤销：${label}` : '没有可撤销的操作')
}

/**
 * 刚完成了一次可撤销的操作（store 里的 removeWidgets 等返回成功之后调用）：
 * 弹出「已… · 撤销」。note 是补充说明，会接在操作名称后面。
 */
export function toastUndoable(note = ''): void {
  const label = peekUndoLabel()
  if (!label) return
  toast(`已${label}${note}`, 'info', {
    key: UNDO_TOAST_KEY,
    duration: UNDO_TOAST_MS,
    action: { label: '撤销', onSelect: undoLast },
  })
}
