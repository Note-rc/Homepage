import { useState } from 'react'
import { Icon } from '@/components/basic/Icon'
import { SEARCH_ENGINES, getEngine } from '@/lib/engines'
import { useAppStore } from '@/store/useAppStore'
import type { SearchWidget as SearchWidgetData } from '@/types/data'

export interface SearchWidgetProps {
  /**
   * widget: 搜索框组件数据
   */
  widget: SearchWidgetData
  /**
   * pageId: 组件所在页面 id，用于切换搜索引擎时写回 store
   */
  pageId: string
}

export function SearchWidget({ widget, pageId }: SearchWidgetProps) {
  const updateWidget = useAppStore((s) => s.updateWidget)
  const [query, setQuery] = useState('')
  const engine = getEngine(widget.props.engine)

  const submit = () => {
    const q = query.trim()
    if (q) window.location.href = engine.url(q)
  }

  return (
    <div className="search-widget">
      {/* 原生 select 的箭头由系统绘制，会和圆角边框脱节；这里隐藏原生外观，自己画箭头 */}
      <span className="select-wrap search-engine-wrap no-drag">
        <select
          className="search-engine"
          value={engine.id}
          aria-label="搜索引擎"
          onChange={(e) =>
            updateWidget(pageId, widget.id, (w) => (w.type === 'search' ? { ...w, props: { engine: e.target.value } } : w))
          }
        >
          {SEARCH_ENGINES.map((e) => (
            <option key={e.id} value={e.id}>
              {e.label}
            </option>
          ))}
        </select>
        <Icon name="chevron-down" size={13} className="select-caret" />
      </span>
      <label className="search-field">
        <Icon name="search" size={16} className="search-field-icon" />
        <input
          className="search-input"
          value={query}
          placeholder={`使用 ${engine.label} 搜索`}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && submit()}
        />
      </label>
    </div>
  )
}
