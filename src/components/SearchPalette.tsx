import { useEffect, useMemo, useRef, useState } from 'react'
import { useT } from '@/i18n/react'
import { getEngine } from '@/lib/engines'
import { buildSearchIndex, searchEntries } from '@/lib/search'
import { hostOf } from '@/lib/url'
import { useAppStore } from '@/store/useAppStore'
import { Modal } from './basic/Modal'
import { LinkIcon } from './LinkIcon'

export interface SearchPaletteProps {
  /**
   * onClose: 关闭回调
   */
  onClose: () => void
}

function open(url: string, newTab: boolean) {
  if (newTab) window.open(url, '_blank', 'noopener')
  else window.location.href = url
}

export function SearchPalette({ onClose }: SearchPaletteProps) {
  const t = useT()
  const data = useAppStore((s) => s.data)
  const setActivePage = useAppStore((s) => s.setActivePage)
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const listRef = useRef<HTMLDivElement>(null)

  const entries = useMemo(() => buildSearchIndex(data), [data])
  const results = useMemo(() => searchEntries(entries, query), [entries, query])
  const engine = getEngine(data.settings.searchEngine)
  const hasWebRow = query.trim().length > 0
  const total = results.length + (hasWebRow ? 1 : 0)

  useEffect(() => setIndex(0), [query])
  useEffect(() => {
    listRef.current?.querySelector('.palette-item-active')?.scrollIntoView({ block: 'nearest' })
  }, [index])

  const activate = (i: number, newTab: boolean) => {
    if (i < results.length) {
      const entry = results[i]
      if (entry) open(entry.link.url, newTab || !!entry.link.openInNewTab)
    } else if (hasWebRow) {
      open(engine.url(query.trim()), newTab)
    }
  }

  return (
    <Modal title={t('搜索')} onClose={onClose} width={620} position="top" hideHeader>
      <input
        className="palette-input"
        autoFocus
        value={query}
        placeholder={t('搜索已保存的链接（名称、网址、标签、分组），回车打开，⌘/Ctrl+回车在新标签页打开')}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setIndex((i) => Math.min(i + 1, Math.max(total - 1, 0)))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setIndex((i) => Math.max(i - 1, 0))
          } else if (e.key === 'Enter') {
            e.preventDefault()
            activate(index, e.metaKey || e.ctrlKey)
          }
        }}
      />
      <div className="palette-list" ref={listRef}>
        {results.map((entry, i) => (
          <button
            key={entry.key}
            className={`palette-item ${i === index ? 'palette-item-active' : ''}`}
            onMouseMove={() => setIndex(i)}
            onClick={(e) => activate(i, e.metaKey || e.ctrlKey)}
          >
            <LinkIcon icon={entry.link.icon} url={entry.link.url} title={entry.link.title} size={28} />
            <span className="palette-main">
              <span className="palette-title">{entry.link.title}</span>
              <span className="palette-sub">{hostOf(entry.link.url)}</span>
            </span>
            <span
              className="palette-tag"
              onClick={(e) => {
                e.stopPropagation()
                setActivePage(entry.pageId)
                onClose()
              }}
              title={t('跳转到所在页面')}
            >
              {entry.groupTitle ? `${entry.pageTitle} · ${entry.groupTitle}` : entry.pageTitle}
            </span>
          </button>
        ))}
        {hasWebRow && (
          <button
            className={`palette-item ${index === results.length ? 'palette-item-active' : ''}`}
            onMouseMove={() => setIndex(results.length)}
            onClick={(e) => activate(results.length, e.metaKey || e.ctrlKey)}
          >
            <span className="icon-box" style={{ width: 28, height: 28 }}>
              🔍
            </span>
            <span className="palette-main">
              <span className="palette-title">
                {t('用 {engine} 搜索「{query}」', { engine: engine.label, query: query.trim() })}
              </span>
            </span>
          </button>
        )}
        {total === 0 && <div className="muted palette-empty">{t('还没有保存任何链接')}</div>}
      </div>
    </Modal>
  )
}
