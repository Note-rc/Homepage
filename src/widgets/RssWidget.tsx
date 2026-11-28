import { Button } from '@/components/basic/Button'
import { Icon } from '@/components/basic/Icon'
import { useFeed } from '@/hooks/useFeed'
import { formatAge, type FeedItem } from '@/lib/feed'
import { hostOf } from '@/lib/url'
import type { RssWidget as RssWidgetData } from '@/types/data'

export interface RssWidgetProps {
  /**
   * widget: RSS 订阅组件数据
   */
  widget: RssWidgetData
  /**
   * editMode: 编辑模式下点击文章不跳转（用于拖拽）
   */
  editMode: boolean
}

interface RssRowProps {
  /**
   * item: 文章
   */
  item: FeedItem
  /**
   * editMode: 编辑模式下点击不跳转
   */
  editMode: boolean
}

/** 文章一律在新标签页打开，不离开当前的新标签页；右键沿用组件自己的菜单（大小、移动、删除等） */
function RssRow({ item, editMode }: RssRowProps) {
  const meta = [item.publishedAt !== undefined ? formatAge(item.publishedAt) : '', item.note].filter(Boolean).join(' · ')
  return (
    <a
      className="rss-item"
      href={item.link}
      target="_blank"
      rel="noopener noreferrer"
      title={item.title}
      draggable={false}
      onClick={(e) => editMode && e.preventDefault()}
    >
      <span className="rss-item-title">{item.title}</span>
      {meta && <span className="rss-item-time">{meta}</span>}
    </a>
  )
}

export function RssWidget({ widget, editMode }: RssWidgetProps) {
  const { title, feedUrl, maxItems = 20, refreshMinutes = 30 } = widget.props
  const feed = useFeed(widget.id, feedUrl, refreshMinutes)
  const items = feed.items.slice(0, maxItems)
  const host = hostOf(feedUrl)

  let body
  if (!feed.loaded && items.length === 0) {
    body = <div className="rss-state">加载中…</div>
  } else if (items.length === 0 && feed.needPermission) {
    body = (
      <div className="rss-state">
        <div>需要授权访问 {host}</div>
        <div className="rss-state-hint">才能读取这个订阅源</div>
        <Button size="sm" variant="primary" className="no-drag" onClick={() => void feed.authorize()}>
          授权访问
        </Button>
      </div>
    )
  } else if (items.length === 0 && feed.error) {
    body = (
      <div className="rss-state">
        <div className="text-error">{feed.error}</div>
        <Button size="sm" className="no-drag" onClick={feed.refresh}>
          重试
        </Button>
      </div>
    )
  } else if (items.length === 0) {
    body = <div className="rss-state">订阅源里暂时没有文章</div>
  } else {
    body = (
      <>
        <div className="rss-list no-drag-scroll">
          {items.map((item, index) => (
            <RssRow key={`${index}:${item.link}`} item={item} editMode={editMode} />
          ))}
        </div>
        {feed.needPermission && (
          <div className="rss-banner">
            <span>需要授权才能更新</span>
            <button type="button" className="no-drag" onClick={() => void feed.authorize()}>
              授权
            </button>
          </div>
        )}
        {!feed.needPermission && feed.error && (
          <div className="rss-banner rss-banner-error" title={feed.error}>
            <span>更新失败，显示的是缓存</span>
            <button type="button" className="no-drag" onClick={feed.refresh}>
              重试
            </button>
          </div>
        )}
      </>
    )
  }

  const updated = feed.fetchedAt ? `更新于 ${new Date(feed.fetchedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}` : ''

  return (
    <div className="rss">
      <div className="rss-head">
        <span className="group-title" title={feed.feedTitle || title}>
          {title}
        </span>
        <button
          type="button"
          className={`rss-refresh no-drag ${feed.refreshing ? 'is-spinning' : ''}`}
          title={feed.refreshing ? '正在更新…' : `立即刷新${updated ? `（${updated}）` : ''}`}
          aria-label="立即刷新"
          disabled={feed.refreshing}
          onClick={feed.refresh}
        >
          <Icon name="refresh" size={14} />
        </button>
      </div>
      {body}
    </div>
  )
}
