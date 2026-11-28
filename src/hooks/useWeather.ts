import { useCallback, useEffect, useRef, useState } from 'react'
import { t } from '@/i18n'
import { fetchWeather, locateDevice, type Place, type PlaceResult, type WeatherData } from '@/lib/weather'
import { onWidgetRefresh } from '@/lib/widgetEvents'
import { getLocal, setLocal } from '@/storage/appStorage'
import type { WeatherLocation } from '@/types/data'

/** 设备位置缓存：只存本机。位置变化很慢，几个小时内不必重新定位（也避免每开一个新标签页都定位一次） */
export interface PlaceCache {
  /**
   * place: 定位结果
   */
  place: Place
  /**
   * notice: 定位时的提示（例如已改用 IP 大致定位）
   */
  notice?: string
  /**
   * savedAt: 保存时间戳(ms)
   */
  savedAt: number
}

export interface WeatherState {
  /**
   * loaded: 是否已经读完缓存并完成第一次尝试（false 时显示"加载中"）
   */
  loaded: boolean
  /**
   * place: 当前使用的位置
   */
  place?: Place
  /**
   * notice: 位置相关的提示
   */
  notice?: string
  /**
   * data: 天气数据，可能来自缓存
   */
  data?: WeatherData
  /**
   * refreshing: 是否正在更新（含定位）
   */
  refreshing: boolean
  /**
   * error: 最近一次更新失败的原因
   */
  error?: string
}

export interface UseWeatherResult extends WeatherState {
  /**
   * refresh: 立即更新；自动定位模式下会重新定位
   */
  refresh: () => void
}

/** 换过一次：旧版本缓存的 IP 定位可能是 VPN 出口（比如盐湖城），升级后不应该继续沿用 */
const PLACE_KEY = 'weather:place:v2'
/** 设备定位的结果可信，缓存久一点；IP 定位可能随网络 / VPN 切换而变，缓存短一点 */
const DEVICE_PLACE_TTL_MS = 3 * 60 * 60_000
const IP_PLACE_TTL_MS = 30 * 60_000
const placeTtl = (place: Place) => (place.source === 'device' ? DEVICE_PLACE_TTL_MS : IP_PLACE_TTL_MS)

/** 读取上次定位的结果（含定位失败原因），给设置对话框展示用 */
export function readCachedPlace(): Promise<PlaceCache | undefined> {
  return getLocal<PlaceCache>(PLACE_KEY)
}
/** 天气缓存有效期；比自动刷新间隔短一点，保证定时刷新时缓存一定已过期 */
const WEATHER_TTL_MS = 20 * 60_000
const REFRESH_INTERVAL_MS = 30 * 60_000

const weatherKey = (p: { latitude: number; longitude: number }) => `weather:data:${p.latitude.toFixed(2)},${p.longitude.toFixed(2)}`

/** 多个天气组件、或 React 严格模式重复执行副作用时，同一时间只定位 / 请求一次 */
let locating: Promise<PlaceResult> | null = null
const fetching = new Map<string, Promise<WeatherData>>()

function locateOnce(): Promise<PlaceResult> {
  locating ??= locateDevice().finally(() => {
    locating = null
  })
  return locating
}

function fetchOnce(place: Place): Promise<WeatherData> {
  const key = weatherKey(place)
  const running = fetching.get(key)
  if (running) return running
  const task = (async () => {
    const data = await fetchWeather(place.latitude, place.longitude)
    await setLocal(key, data)
    return data
  })().finally(() => fetching.delete(key))
  fetching.set(key, task)
  return task
}

/**
 * 读取天气：manual 为空时用当前设备位置（先读缓存的位置，过期再重新定位），否则用手动选择的城市。
 * 先显示缓存的天气，过期后再请求网络；页面开着的时候每 30 分钟更新一次。
 */
export function useWeather(widgetId: string, manual?: WeatherLocation): UseWeatherResult {
  const [state, setState] = useState<WeatherState>({ loaded: false, refreshing: false })
  /** 设置变化或组件卸载后，让还在路上的旧请求不再写入状态 */
  const generation = useRef(0)
  const manualLat = manual?.latitude
  const manualLon = manual?.longitude
  const manualName = manual?.name

  const run = useCallback(
    async (force: boolean, gen: number) => {
      try {
        /** 可以直接使用的位置 */
        let resolved: PlaceResult | undefined
        /** 已过期的缓存位置：不能再信，但可以先显示它的旧天气，等重新定位完成再更新，免得用户干等定位 */
        let stale: PlaceResult | undefined
        if (manualLat !== undefined && manualLon !== undefined) {
          resolved = { place: { name: manualName ?? '', latitude: manualLat, longitude: manualLon, source: 'manual' } }
        } else if (!force) {
          const cached = await getLocal<PlaceCache>(PLACE_KEY)
          if (cached) {
            const entry = { place: cached.place, notice: cached.notice }
            if (Date.now() - cached.savedAt < placeTtl(cached.place)) resolved = entry
            else stale = entry
          }
        }

        const shown = resolved ?? stale
        if (shown) {
          const cachedWeather = await getLocal<WeatherData>(weatherKey(shown.place))
          if (gen !== generation.current) return
          if (cachedWeather) {
            const { place, notice } = shown
            setState((s) => ({ ...s, loaded: true, place, notice, data: cachedWeather }))
            if (resolved && !force && Date.now() - cachedWeather.fetchedAt < WEATHER_TTL_MS) return
          }
        }

        setState((s) => ({ ...s, refreshing: true, error: undefined }))
        if (!resolved) {
          resolved = await locateOnce()
          await setLocal<PlaceCache>(PLACE_KEY, { place: resolved.place, notice: resolved.notice, savedAt: Date.now() })
        }
        const data = await fetchOnce(resolved.place)
        if (gen !== generation.current) return
        setState({ loaded: true, place: resolved.place, notice: resolved.notice, data, refreshing: false })
      } catch (err) {
        if (gen !== generation.current) return
        setState((s) => ({ ...s, loaded: true, refreshing: false, error: err instanceof Error ? err.message : t('获取天气失败') }))
      }
    },
    [manualLat, manualLon, manualName],
  )

  useEffect(() => {
    const gen = ++generation.current
    setState({ loaded: false, refreshing: false })
    void run(false, gen)
    const timer = setInterval(() => void run(false, gen), REFRESH_INTERVAL_MS)
    const offRefresh = onWidgetRefresh(widgetId, () => void run(true, gen))
    return () => {
      generation.current++
      clearInterval(timer)
      offRefresh()
    }
  }, [widgetId, run])

  const refresh = useCallback(() => void run(true, generation.current), [run])

  return { ...state, refresh }
}
