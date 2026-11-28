import { useCallback, useEffect, useRef, useState } from 'react'
import { t } from '@/i18n'
import { fetchFeed, type FeedItem } from '@/lib/feed'
import { hasOriginPermission, onPermissionsChanged, requestOriginPermission } from '@/lib/permissions'
import { onWidgetRefresh } from '@/lib/widgetEvents'
import { getLocal, setLocal } from '@/storage/appStorage'

/** 订阅内容缓存：只存本机（不进同步快照、不进导出），打开新标签页时先显示缓存再后台更新 */
interface FeedCache {
  /**
   * fetchedAt: 获取时间戳(ms)
   */
  fetchedAt: number
  /**
   * title: 订阅源标题
   */
  title: string
  /**
   * items: 文章列表
   */
  items: FeedItem[]
}

export interface FeedState {
  /**
   * loaded: 是否已经读完缓存并完成第一次尝试（false 时显示"加载中"）
   */
  loaded: boolean
  /**
   * items: 当前可显示的文章，可能来自缓存
   */
  items: FeedItem[]
  /**
   * feedTitle: 订阅源自带的标题
   */
  feedTitle: string
  /**
   * fetchedAt: 内容的获取时间戳(ms)
   */
  fetchedAt?: number
  /**
   * refreshing: 是否正在更新
   */
  refreshing: boolean
  /**
   * error: 最近一次更新失败的原因；更新成功后清除
   */
  error?: string
  /**
   * needPermission: 是否缺少访问订阅源所在网站的权限
   */
  needPermission: boolean
}

export interface UseFeedResult extends FeedState {
  /**
   * refresh: 立即重新获取
   */
  refresh: () => void
  /**
   * authorize: 申请访问订阅源所在网站的权限，成功后自动刷新；必须由用户点击触发
   */
  authorize: () => Promise<void>
}

const INITIAL: FeedState = { loaded: false, items: [], feedTitle: '', refreshing: false, needPermission: false }

const cacheKey = (url: string) => `feed:${url}`

/** 同一个订阅地址同时只发一个请求（同一页放了两个相同订阅、React 严格模式重复执行副作用时都会用到） */
const inflight = new Map<string, Promise<FeedCache>>()

function loadFeed(url: string): Promise<FeedCache> {
  const running = inflight.get(url)
  if (running) return running
  const task = (async () => {
    const { feed } = await fetchFeed(url)
    const cache: FeedCache = { fetchedAt: Date.now(), title: feed.title, items: feed.items }
    await setLocal(cacheKey(url), cache)
    return cache
  })().finally(() => inflight.delete(url))
  inflight.set(url, task)
  return task
}

/**
 * 读取 RSS 订阅：先显示本机缓存，缓存过期（或手动刷新）时再请求网络；
 * 页面开着的时候按 refreshMinutes 定时更新。
 */
export function useFeed(widgetId: string, feedUrl: string, refreshMinutes: number): UseFeedResult {
  const [state, setState] = useState<FeedState>(INITIAL)
  /** 订阅地址变化或组件卸载后，让还在路上的旧请求不再写入状态 */
  const generation = useRef(0)

  const run = useCallback(
    async (force: boolean, gen: number) => {
      const cached = await getLocal<FeedCache>(cacheKey(feedUrl))
      if (gen !== generation.current) return
      if (cached) {
        setState((s) => ({ ...s, loaded: true, items: cached.items, feedTitle: cached.title, fetchedAt: cached.fetchedAt }))
        if (!force && Date.now() - cached.fetchedAt < refreshMinutes * 60_000) return
      }

      if (!(await hasOriginPermission(feedUrl))) {
        if (gen === generation.current) setState((s) => ({ ...s, loaded: true, refreshing: false, needPermission: true }))
        return
      }
      setState((s) => ({ ...s, refreshing: true, needPermission: false, error: undefined }))
      try {
        const fresh = await loadFeed(feedUrl)
        if (gen !== generation.current) return
        setState({ loaded: true, items: fresh.items, feedTitle: fresh.title, fetchedAt: fresh.fetchedAt, refreshing: false, needPermission: false })
      } catch (err) {
        if (gen !== generation.current) return
        const message = err instanceof Error ? err.message : t('获取失败')
        setState((s) => ({ ...s, loaded: true, refreshing: false, error: message }))
      }
    },
    [feedUrl, refreshMinutes],
  )

  useEffect(() => {
    const gen = ++generation.current
    setState(INITIAL)
    void run(false, gen)
    const timer = setInterval(() => void run(true, gen), refreshMinutes * 60_000)
    const offPermission = onPermissionsChanged(() => void run(true, gen))
    const offRefresh = onWidgetRefresh(widgetId, () => void run(true, gen))
    return () => {
      generation.current++
      clearInterval(timer)
      offPermission()
      offRefresh()
    }
  }, [widgetId, feedUrl, refreshMinutes, run])

  const refresh = useCallback(() => void run(true, generation.current), [run])

  const authorize = useCallback(async () => {
    if (await requestOriginPermission(feedUrl)) void run(true, generation.current)
  }, [feedUrl, run])

  return { ...state, refresh, authorize }
}
