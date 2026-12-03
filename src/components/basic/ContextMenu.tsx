import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { create } from 'zustand'
import { Icon } from './Icon'

export interface ContextMenuItem {
  /**
   * type: 固定为 item，可省略
   */
  type?: 'item'
  /**
   * label: 菜单项文字
   */
  label: ReactNode
  /**
   * onSelect: 点击回调，菜单会先关闭再执行
   */
  onSelect: () => void
  /**
   * danger: 是否为危险操作（红色显示）
   */
  danger?: boolean
  /**
   * disabled: 是否禁用
   */
  disabled?: boolean
  /**
   * checked: 是否为当前选中项（左侧显示 ✓），用于尺寸、布局方式这类单选
   */
  checked?: boolean
}

export interface ContextMenuDivider {
  /**
   * type: 固定为 divider，分隔线
   */
  type: 'divider'
}

export interface ContextMenuHeader {
  /**
   * type: 固定为 header，分组小标题（不可点击）
   */
  type: 'header'
  /**
   * label: 标题文字
   */
  label: ReactNode
}

export type ContextMenuEntry = ContextMenuItem | ContextMenuDivider | ContextMenuHeader

interface MenuState {
  x: number
  y: number
  entries: ContextMenuEntry[]
  above: boolean
}

interface MenuStore {
  menu: MenuState | null
  open(menu: MenuState): void
  close(): void
}

const useMenuStore = create<MenuStore>((set) => ({
  menu: null,
  open: (menu) => set({ menu }),
  close: () => set({ menu: null }),
}))

export interface ContextMenuEventLike {
  /**
   * clientX: 鼠标横坐标
   */
  clientX: number
  /**
   * clientY: 鼠标纵坐标
   */
  clientY: number
  /**
   * preventDefault: 阻止浏览器自带的右键菜单
   */
  preventDefault: () => void
  /**
   * stopPropagation: 阻止事件继续冒泡到外层元素（外层元素的菜单不再弹出）
   */
  stopPropagation: () => void
}

export interface ShowContextMenuOptions {
  /**
   * above: 菜单的下边缘贴着坐标点、向上展开（用于屏幕底部的按钮弹出的菜单），默认向下展开
   */
  above?: boolean
}

/** 在鼠标位置弹出右键菜单；同一次右键里只有最内层的元素会生效 */
export function showContextMenu(event: ContextMenuEventLike, entries: ContextMenuEntry[], options: ShowContextMenuOptions = {}): void {
  event.preventDefault()
  event.stopPropagation()
  useMenuStore.getState().open({ x: event.clientX, y: event.clientY, entries, above: !!options.above })
}

/** 菜单容器，放在应用根部渲染一次 */
export function ContextMenuHost() {
  const menu = useMenuStore((s) => s.menu)
  const close = useMenuStore((s) => s.close)
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ left: 0, top: 0 })

  // 量出菜单大小后再定位，保证不超出窗口
  useLayoutEffect(() => {
    if (!menu || !ref.current) return
    const { width, height } = ref.current.getBoundingClientRect()
    const wantedTop = menu.above ? menu.y - height : menu.y
    setPos({
      left: Math.max(8, Math.min(menu.x, window.innerWidth - width - 8)),
      top: Math.max(8, Math.min(wantedTop, window.innerHeight - height - 8)),
    })
    ref.current.focus({ preventScroll: true })
  }, [menu])

  useEffect(() => {
    if (!menu) return
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) close()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        close()
      }
    }
    const openedScrollX = window.scrollX
    const openedScrollY = window.scrollY
    const onScroll = (e: Event) => {
      // 长菜单内滚动或键盘聚焦菜单项时，应保留菜单；页面滚动才关闭。
      if (e.target instanceof Node && ref.current?.contains(e.target)) return
      // 打开前已发生的页面滚动可能延迟派发，不应关闭刚打开的菜单。
      if ((e.target === document || e.target === window)
        && window.scrollX === openedScrollX && window.scrollY === openedScrollY) return
      close()
    }
    // 在别处再次右键：先关闭，新元素的处理函数随后会打开它自己的菜单
    window.addEventListener('mousedown', onDown, true)
    window.addEventListener('contextmenu', onDown, true)
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('blur', close)
    window.addEventListener('resize', close)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      window.removeEventListener('mousedown', onDown, true)
      window.removeEventListener('contextmenu', onDown, true)
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('blur', close)
      window.removeEventListener('resize', close)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [menu, close])

  if (!menu) return null

  const moveFocus = (delta: 1 | -1) => {
    const items = [...(ref.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])]
    if (!items.length) return
    const index = items.indexOf(document.activeElement as HTMLButtonElement)
    items[(index + delta + items.length) % items.length]?.focus()
  }

  return createPortal(
    <div
      ref={ref}
      className="context-menu"
      role="menu"
      tabIndex={-1}
      style={pos}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key === 'ArrowDown') {
          e.preventDefault()
          moveFocus(1)
        } else if (e.key === 'ArrowUp') {
          e.preventDefault()
          moveFocus(-1)
        }
      }}
    >
      {menu.entries.map((entry, i) => {
        if (entry.type === 'divider') return <div key={i} className="context-divider" role="separator" />
        if (entry.type === 'header') {
          return (
            <div key={i} className="context-header">
              {entry.label}
            </div>
          )
        }
        return (
          <button
            key={i}
            type="button"
            role="menuitem"
            className={`context-item ${entry.danger ? 'context-item-danger' : ''}`}
            disabled={entry.disabled}
            onClick={() => {
              close()
              entry.onSelect()
            }}
          >
            <span className="context-check">{entry.checked && <Icon name="check" size={13} strokeWidth={2.5} />}</span>
            {entry.label}
          </button>
        )
      })}
    </div>,
    document.body,
  )
}
