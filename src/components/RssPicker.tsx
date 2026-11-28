import { useMemo, useState } from 'react'
import { useT } from '@/i18n/react'
import { fetchFeed } from '@/lib/feed'
import { hasOriginPermission, requestOriginPermission } from '@/lib/permissions'
import { hostOf, normalizeUrl, urlKey } from '@/lib/url'
import { collectFeedUrls } from '@/lib/widgets'
import { FEED_CATEGORIES, feedCategoryLabel, feedDesc, feedTitle, searchFeedPresets, type FeedPreset } from '@/presets/feeds'
import { useAppStore } from '@/store/useAppStore'
import type { Page } from '@/types/data'
import { Button } from './basic/Button'
import { TextField } from './basic/Field'
import { toast } from './basic/Toast'
import { LinkIcon } from './LinkIcon'

export interface RssPickerProps {
  /**
   * page: 订阅组件将添加到的页面
   */
  page: Page
}

/** 添加面板里的「RSS 订阅」：常用订阅一键添加，也可以填写任意订阅地址或网站首页 */
export function RssPicker({ page }: RssPickerProps) {
  const t = useT()
  const addDrafts = useAppStore((s) => s.addDrafts)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [customUrl, setCustomUrl] = useState('')
  const [customTitle, setCustomTitle] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const added = useMemo(() => new Set(collectFeedUrls(page.widgets).map(urlKey)), [page.widgets])
  const presets = useMemo(() => searchFeedPresets(query, category || undefined), [query, category])

  const addPreset = async (preset: FeedPreset) => {
    // 权限申请必须在点击里发起，所以放在最前面；拒绝了也先添加，组件里会提示重新授权
    const granted = await requestOriginPermission(preset.feedUrl)
    const title = feedTitle(preset)
    addDrafts(page.id, [{ type: 'rss', props: { title, feedUrl: preset.feedUrl } }])
    toast(
      granted
        ? t('已添加 {title}', { title })
        : t('已添加 {title}，但还没有授权访问 {host}，请在组件里点「授权访问」', { title, host: hostOf(preset.feedUrl) }),
      granted ? 'info' : 'error',
    )
  }

  const resetCustom = () => {
    setCustomUrl('')
    setCustomTitle('')
    setError('')
  }

  /** 校验通过（能读到订阅内容）才添加；输入网站首页时会自动寻找它声明的订阅地址 */
  const addCustom = async () => {
    const url = normalizeUrl(customUrl)
    if (!url) {
      setError(t('请输入合法网址，例如 https://example.com/feed.xml'))
      return
    }
    setBusy(true)
    setError('')
    try {
      if (!(await requestOriginPermission(url))) {
        setError(t('需要授权访问 {host}，才能读取订阅内容', { host: hostOf(url) }))
        return
      }
      const { feedUrl, feed } = await fetchFeed(url, { discover: true })
      // 自动发现的订阅地址可能在另一个域名下
      if (feedUrl !== url && !(await hasOriginPermission(feedUrl))) await requestOriginPermission(feedUrl)
      const title = customTitle.trim() || feed.title || hostOf(feedUrl)
      addDrafts(page.id, [{ type: 'rss', props: { title, feedUrl } }])
      toast(t('已添加 {title}', { title }))
      resetCustom()
    } catch (err) {
      setError(err instanceof Error ? err.message : t('读取订阅失败'))
    } finally {
      setBusy(false)
    }
  }

  /** 校验没通过时的兜底：订阅源临时打不开，或者解析不了但确实是订阅源时，仍然可以添加 */
  const addAnyway = () => {
    const url = normalizeUrl(customUrl)
    if (!url) return
    const title = customTitle.trim() || hostOf(url)
    addDrafts(page.id, [{ type: 'rss', props: { title, feedUrl: url } }])
    toast(t('已添加 {title}', { title }))
    resetCustom()
  }

  return (
    <div className="add-feeds">
      <div className="add-toolbar">
        <TextField value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('搜索订阅，支持中英文和别名')} autoFocus />
      </div>
      <div className="chips">
        <button className={`chip ${category === '' ? 'chip-active' : ''}`} onClick={() => setCategory('')}>
          {t('全部')}
        </button>
        {FEED_CATEGORIES.map((c) => (
          <button key={c.id} className={`chip ${category === c.id ? 'chip-active' : ''}`} onClick={() => setCategory(c.id)}>
            {feedCategoryLabel(c)}
          </button>
        ))}
      </div>

      <div className="feed-grid">
        {presets.map((preset) => {
          const done = added.has(urlKey(preset.feedUrl))
          return (
            <button
              key={preset.id}
              type="button"
              className={`feed-preset ${done ? 'preset-added' : ''}`}
              disabled={done}
              title={preset.feedUrl}
              onClick={() => void addPreset(preset)}
            >
              <LinkIcon url={preset.siteUrl} title={feedTitle(preset)} size={32} />
              <span className="feed-preset-text">
                <span className="feed-preset-title">{feedTitle(preset)}</span>
                <span className="feed-preset-desc">{feedDesc(preset)}</span>
              </span>
              {done && <span className="preset-badge">{t('已添加')}</span>}
            </button>
          )
        })}
        {presets.length === 0 && <div className="muted">{t('没有匹配的订阅，可以在下方填写订阅地址')}</div>}
      </div>

      <form
        className="feed-custom"
        onSubmit={(e) => {
          e.preventDefault()
          void addCustom()
        }}
      >
        <div className="feed-custom-title">{t('自定义订阅')}</div>
        <div className="feed-custom-row">
          <TextField
            value={customUrl}
            onChange={(e) => (setCustomUrl(e.target.value), setError(''))}
            placeholder={t('订阅地址或网站首页，如 https://example.com/feed.xml')}
          />
          <TextField value={customTitle} onChange={(e) => setCustomTitle(e.target.value)} placeholder={t('名称（可选）')} />
          <Button variant="primary" type="submit" disabled={busy || !customUrl.trim()}>
            {busy ? t('检查中…') : t('添加')}
          </Button>
        </div>
        {error ? (
          <div className="feed-custom-error">
            <span className="text-error">{error}</span>
            {customUrl.trim() && (
              <Button size="sm" variant="ghost" onClick={addAnyway}>
                {t('仍然添加')}
              </Button>
            )}
          </div>
        ) : (
          <div className="muted">{t('填写网站首页也可以，会自动查找它的订阅地址；添加时会请求访问该网站的权限')}</div>
        )}
      </form>
    </div>
  )
}
