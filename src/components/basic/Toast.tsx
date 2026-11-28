import { create } from 'zustand'

export interface ToastAction {
  /**
   * label: 按钮文字，如「撤销」
   */
  label: string
  /**
   * onSelect: 点击回调，点击后提示会立即关闭
   */
  onSelect: () => void
}

export interface ToastOptions {
  /**
   * action: 提示右侧的操作按钮
   */
  action?: ToastAction
  /**
   * duration: 显示时长（毫秒），默认 3200
   */
  duration?: number
  /**
   * key: 去重标识，同一个 key 的新提示会替换旧提示，保证屏幕上最多一条
   */
  key?: string
}

interface ToastItem {
  /**
   * id: 提示唯一标识
   */
  id: number
  /**
   * text: 提示内容
   */
  text: string
  /**
   * kind: 类型，info 普通 | error 错误
   */
  kind: 'info' | 'error'
  /**
   * action: 操作按钮
   */
  action?: ToastAction
  /**
   * key: 去重标识
   */
  key?: string
}

interface ToastState {
  items: ToastItem[]
  push(text: string, kind?: ToastItem['kind'], options?: ToastOptions): void
  dismiss(id: number): void
  dismissKey(key: string): void
}

const DEFAULT_DURATION = 3200
let seq = 0

const useToastStore = create<ToastState>((set, get) => ({
  items: [],
  push(text, kind = 'info', options = {}) {
    const id = ++seq
    const { action, key, duration = DEFAULT_DURATION } = options
    set((s) => ({ items: [...s.items.filter((i) => !key || i.key !== key), { id, text, kind, action, key }] }))
    setTimeout(() => get().dismiss(id), duration)
  },
  dismiss(id) {
    set((s) => ({ items: s.items.filter((i) => i.id !== id) }))
  },
  dismissKey(key) {
    set((s) => ({ items: s.items.filter((i) => i.key !== key) }))
  },
}))

/** 弹出一条轻提示 */
export function toast(text: string, kind: ToastItem['kind'] = 'info', options?: ToastOptions): void {
  useToastStore.getState().push(text, kind, options)
}

/** 关闭指定 key 的提示（例如撤销之后，旧的「已删除 · 撤销」就没有意义了） */
export function dismissToast(key: string): void {
  useToastStore.getState().dismissKey(key)
}

export function Toaster() {
  const items = useToastStore((s) => s.items)
  const dismiss = useToastStore((s) => s.dismiss)
  return (
    <div className="toaster">
      {items.map((item) => (
        <div key={item.id} className={`toast toast-${item.kind} ${item.action ? 'toast-has-action' : ''}`}>
          <span>{item.text}</span>
          {item.action && (
            <button
              type="button"
              className="toast-action"
              onClick={() => {
                dismiss(item.id)
                item.action?.onSelect()
              }}
            >
              {item.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
