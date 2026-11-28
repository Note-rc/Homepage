import type { ReactNode } from 'react'

export interface TabItem {
  /**
   * id: 页签标识
   */
  id: string
  /**
   * label: 页签显示内容
   */
  label: ReactNode
}

export interface TabsProps {
  /**
   * items: 页签列表
   */
  items: TabItem[]
  /**
   * value: 当前选中的页签 id
   */
  value: string
  /**
   * onChange: 切换页签回调
   */
  onChange: (id: string) => void
}

export function Tabs({ items, value, onChange }: TabsProps) {
  return (
    <div className="tabs" role="tablist">
      {items.map((item) => (
        <button
          key={item.id}
          role="tab"
          aria-selected={item.id === value}
          className={`tab ${item.id === value ? 'tab-active' : ''}`}
          onClick={() => onChange(item.id)}
        >
          {item.label}
        </button>
      ))}
    </div>
  )
}
