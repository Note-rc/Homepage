import { useEffect, useRef, useState, type ReactNode } from 'react'

export interface MenuItem {
  /**
   * label: 菜单项文字
   */
  label: ReactNode
  /**
   * onSelect: 点击回调
   */
  onSelect: () => void
  /**
   * danger: 是否为危险操作（红色显示）
   */
  danger?: boolean
  /**
   * divider: 在该项之前画一条分隔线
   */
  divider?: boolean
}

export interface DropdownMenuProps {
  /**
   * trigger: 触发按钮的内容
   */
  trigger: ReactNode
  /**
   * items: 菜单项
   */
  items: MenuItem[]
  /**
   * align: 菜单对齐方向，left | right
   */
  align?: 'left' | 'right'
  /**
   * className: 触发按钮的额外样式类
   */
  className?: string
  /**
   * title: 触发按钮的提示文字
   */
  title?: string
}

export function DropdownMenu({ trigger, items, align = 'right', className = '', title }: DropdownMenuProps) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('mousedown', onDown)
    return () => window.removeEventListener('mousedown', onDown)
  }, [open])

  return (
    <div className="dropdown" ref={ref}>
      <button type="button" className={`btn btn-ghost btn-sm ${className}`.trim()} title={title} onClick={() => setOpen((v) => !v)}>
        {trigger}
      </button>
      {open && (
        <div className={`dropdown-menu dropdown-${align}`}>
          {items.map((item, i) => (
            <div key={i}>
              {item.divider && <div className="dropdown-divider" />}
              <button
                type="button"
                className={`dropdown-item ${item.danger ? 'dropdown-item-danger' : ''}`}
                onClick={() => {
                  setOpen(false)
                  item.onSelect()
                }}
              >
                {item.label}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
