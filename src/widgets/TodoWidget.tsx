import { useState } from 'react'
import { Icon } from '@/components/basic/Icon'
import { useT } from '@/i18n/react'
import { newId } from '@/lib/id'
import { useAppStore } from '@/store/useAppStore'
import type { TodoWidget as TodoWidgetData } from '@/types/data'

export interface TodoWidgetProps {
  /**
   * widget: 待办组件数据
   */
  widget: TodoWidgetData
  /**
   * pageId: 组件所在页面 id，用于写回 store
   */
  pageId: string
}

export function TodoWidget({ widget, pageId }: TodoWidgetProps) {
  const t = useT()
  const updateWidget = useAppStore((s) => s.updateWidget)
  const [text, setText] = useState('')
  const { items, title } = widget.props

  const update = (next: typeof items) =>
    updateWidget(pageId, widget.id, (w) => (w.type === 'todo' ? { ...w, props: { ...w.props, items: next } } : w))

  const add = () => {
    const value = text.trim()
    if (!value) return
    update([...items, { id: newId(), text: value, done: false }])
    setText('')
  }

  const remaining = items.filter((i) => !i.done).length
  const allDone = items.length > 0 && remaining === 0

  return (
    <div className="todo">
      <div className="todo-head">
        <span className="group-title">{title}</span>
        {items.length > 0 && (
          <span className={`todo-count ${allDone ? 'todo-count-done' : ''}`}>{allDone ? t('全部完成') : t('{count} 项未完成', { count: remaining })}</span>
        )}
      </div>
      <div className="todo-list no-drag-scroll">
        {items.map((item) => (
          <div key={item.id} className={`todo-item ${item.done ? 'todo-done' : ''}`}>
            <input
              type="checkbox"
              checked={item.done}
              onChange={() => update(items.map((i) => (i.id === item.id ? { ...i, done: !i.done } : i)))}
            />
            <span className="todo-text">{item.text}</span>
            <button type="button" className="todo-del" aria-label={t('删除')} onClick={() => update(items.filter((i) => i.id !== item.id))}>
              <Icon name="close" size={13} />
            </button>
          </div>
        ))}
        {items.length === 0 && <div className="todo-empty">{t('还没有待办')}</div>}
      </div>
      <input
        className="todo-input"
        value={text}
        placeholder={t('添加待办，回车确认')}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && add()}
      />
    </div>
  )
}
