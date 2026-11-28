import { getLocale, intlLocale, t } from '@/i18n'
import type { WeatherLocation } from '@/types/data'

/**
 * 天气与定位。全部使用免费、无需 API Key、允许浏览器直接跨域访问的公开接口：
 *
 *  - 天气：Open-Meteo        https://api.open-meteo.com/v1/forecast
 *  - 城市搜索：Open-Meteo    https://geocoding-api.open-meteo.com/v1/search
 *  - 坐标 → 城市名：BigDataCloud  https://api.bigdatacloud.net/data/reverse-geocode-client
 *  - IP 定位（设备定位失败时兜底）：
 *      · 国内 IP 归属地：ipip.net  https://myip.ipip.net/json（只返回国家 / 省 / 市，坐标再用 Open-Meteo 城市搜索换算）
 *      · 国际 IP 归属地：BigDataCloud 不带坐标调用同一接口；备用 ipwho.is
 *
 * 设备定位用浏览器的 navigator.geolocation（需要 manifest 声明 geolocation 权限），不受 VPN 影响，永远优先。
 * 兜底的 IP 定位：开着分流模式的 VPN 时，国外服务只能看到 VPN 出口（比如定位到盐湖城），
 * 而国内网站通常是直连的，所以系统时区在中国时先问国内服务，拿到中国境内的结果就用它；
 * 否则（或者全程走 VPN 时）才用国际服务，并提示"可能开了 VPN，位置不准请手动指定城市"。
 * 想换成别的天气服务，只需要改这个文件里的 forecastUrl / parseForecast。
 */

const FORECAST_API = 'https://api.open-meteo.com/v1/forecast'
const GEOCODING_API = 'https://geocoding-api.open-meteo.com/v1/search'
const REVERSE_GEOCODE_API = 'https://api.bigdatacloud.net/data/reverse-geocode-client'
const IP_LOCATE_BACKUP_API = 'https://ipwho.is/'
const DOMESTIC_IP_API = 'https://myip.ipip.net/json'
const REQUEST_TIMEOUT_MS = 10_000
/** 国内 IP 服务的超时；它只是"加分项"，慢了就直接用国际服务，别让用户久等 */
const DOMESTIC_IP_TIMEOUT_MS = 5_000
/** 预报天数：今天 + 之后 3 天 */
const FORECAST_DAYS = 4

/** 地名服务的返回语言：跟随界面语言 */
function geoLanguage(): 'zh' | 'en' {
  return getLocale() === 'zh' ? 'zh' : 'en'
}

/**
 * 位置来源：device 设备定位 | ip 按网络 IP 大致定位 | manual 用户手动选择的城市
 */
export type PlaceSource = 'device' | 'ip' | 'manual'

export interface Place extends WeatherLocation {
  /**
   * source: 位置来源
   */
  source: PlaceSource
  /**
   * countryCode: IP 定位结果所在国家 / 地区的两位代码（大写，如 CN、US），用来判断是不是 VPN 出口；设备定位和手动选择时没有
   */
  countryCode?: string
}

export interface IpRegion {
  /**
   * country: 国家，如「中国」
   */
  country: string
  /**
   * province: 省 / 直辖市，没有时为空串
   */
  province: string
  /**
   * city: 城市，没有时为空串
   */
  city: string
}

export interface PlaceResult {
  /**
   * place: 定位到的位置
   */
  place: Place
  /**
   * notice: 需要告诉用户的情况，例如设备定位失败、已改用 IP 大致定位
   */
  notice?: string
}

export interface WeatherNow {
  /**
   * temperature: 当前气温（°C）
   */
  temperature: number
  /**
   * feelsLike: 体感温度（°C）
   */
  feelsLike: number
  /**
   * humidity: 相对湿度（%）
   */
  humidity: number
  /**
   * windSpeed: 风速（m/s）
   */
  windSpeed: number
  /**
   * code: WMO 天气代码
   */
  code: number
  /**
   * isDay: 是否白天（决定显示太阳还是月亮）
   */
  isDay: boolean
}

export interface WeatherDay {
  /**
   * date: 日期，形如 2026-11-27（当地日期）
   */
  date: string
  /**
   * code: WMO 天气代码
   */
  code: number
  /**
   * max: 最高气温（°C）
   */
  max: number
  /**
   * min: 最低气温（°C）
   */
  min: number
  /**
   * rainChance: 降水概率（%），预报里没有时为 null
   */
  rainChance: number | null
}

export interface WeatherData {
  /**
   * fetchedAt: 获取时间戳(ms)
   */
  fetchedAt: number
  /**
   * now: 当前天气
   */
  now: WeatherNow
  /**
   * days: 每日预报，第一项是今天
   */
  days: WeatherDay[]
}

export interface CityResult extends WeatherLocation {
  /**
   * detail: 补充说明，如「浙江 · 中国」，用来区分同名城市
   */
  detail: string
}

// ---------------------------------------------------------------------------
// 天气
// ---------------------------------------------------------------------------

/** 天气预报请求地址 */
export function forecastUrl(latitude: number, longitude: number): string {
  const params = new URLSearchParams({
    latitude: latitude.toFixed(4),
    longitude: longitude.toFixed(4),
    current: 'temperature_2m,apparent_temperature,relative_humidity_2m,is_day,weather_code,wind_speed_10m',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
    wind_speed_unit: 'ms',
    timezone: 'auto',
    forecast_days: String(FORECAST_DAYS),
  })
  return `${FORECAST_API}?${params}`
}

/**
 * Open-Meteo 官网预报页（带当前位置坐标），点击天气组件时新开标签页打开。
 * 参数: latitude 纬度；longitude 经度
 */
export function openMeteoPageUrl(latitude: number, longitude: number): string {
  const params = new URLSearchParams({
    latitude: latitude.toFixed(4),
    longitude: longitude.toFixed(4),
    current: 'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
    wind_speed_unit: 'ms',
    timezone: 'auto',
    forecast_days: String(FORECAST_DAYS),
  })
  return `https://open-meteo.com/en/docs#${params}`
}

function num(value: unknown, field: string): number {
  if (typeof value !== 'number' || Number.isNaN(value)) throw new Error(t('天气数据缺少 {field}', { field }))
  return value
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/** 解析 Open-Meteo 的返回；字段缺失时抛出错误，避免界面显示 NaN */
export function parseForecast(json: unknown, now = Date.now()): WeatherData {
  if (!isObject(json) || !isObject(json.current) || !isObject(json.daily)) throw new Error(t('天气数据格式不正确'))
  const current = json.current
  const daily = json.daily
  const dates = Array.isArray(daily.time) ? (daily.time as unknown[]) : []
  const at = (key: string, i: number): unknown => (Array.isArray(daily[key]) ? (daily[key] as unknown[])[i] : undefined)

  const days: WeatherDay[] = dates.map((date, i) => {
    const rain = at('precipitation_probability_max', i)
    return {
      date: String(date),
      code: num(at('weather_code', i), 'weather_code'),
      max: num(at('temperature_2m_max', i), 'temperature_2m_max'),
      min: num(at('temperature_2m_min', i), 'temperature_2m_min'),
      rainChance: typeof rain === 'number' ? rain : null,
    }
  })

  return {
    fetchedAt: now,
    now: {
      temperature: num(current.temperature_2m, 'temperature_2m'),
      feelsLike: num(current.apparent_temperature, 'apparent_temperature'),
      humidity: num(current.relative_humidity_2m, 'relative_humidity_2m'),
      windSpeed: num(current.wind_speed_10m, 'wind_speed_10m'),
      code: num(current.weather_code, 'weather_code'),
      isDay: current.is_day !== 0,
    },
    days,
  }
}

async function getJson(url: string, timeoutMs = REQUEST_TIMEOUT_MS): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs), credentials: 'omit' })
  if (!res.ok) throw new Error(t('请求失败（{status}）', { status: res.status }))
  return res.json()
}

/** 获取指定位置的天气 */
export async function fetchWeather(latitude: number, longitude: number): Promise<WeatherData> {
  try {
    return parseForecast(await getJson(forecastUrl(latitude, longitude)))
  } catch (err) {
    throw new Error(t('获取天气失败：{error}', { error: err instanceof Error ? err.message : t('未知错误') }))
  }
}

/** WMO 天气代码 → 当前界面语言的描述和图标（晴天、少云在夜里显示月亮） */
export function describeWeather(code: number, isDay = true): { label: string; icon: string } {
  switch (code) {
    case 0:
      return { label: t('晴'), icon: isDay ? '☀️' : '🌙' }
    case 1:
      return { label: t('基本晴朗'), icon: isDay ? '🌤️' : '🌙' }
    case 2:
      return { label: t('多云'), icon: isDay ? '⛅' : '☁️' }
    case 3:
      return { label: t('阴'), icon: '☁️' }
    case 45:
    case 48:
      return { label: t('雾'), icon: '🌫️' }
    case 51:
    case 53:
    case 55:
      return { label: t('毛毛雨'), icon: '🌦️' }
    case 56:
    case 57:
      return { label: t('冻毛毛雨'), icon: '🌧️' }
    case 61:
      return { label: t('小雨'), icon: '🌧️' }
    case 63:
      return { label: t('中雨'), icon: '🌧️' }
    case 65:
      return { label: t('大雨'), icon: '🌧️' }
    case 66:
    case 67:
      return { label: t('冻雨'), icon: '🌧️' }
    case 71:
      return { label: t('小雪'), icon: '🌨️' }
    case 73:
      return { label: t('中雪'), icon: '🌨️' }
    case 75:
      return { label: t('大雪'), icon: '❄️' }
    case 77:
      return { label: t('雪粒'), icon: '🌨️' }
    case 80:
      return { label: t('小阵雨'), icon: '🌦️' }
    case 81:
      return { label: t('阵雨'), icon: '🌧️' }
    case 82:
      return { label: t('强阵雨'), icon: '⛈️' }
    case 85:
      return { label: t('小阵雪'), icon: '🌨️' }
    case 86:
      return { label: t('大阵雪'), icon: '❄️' }
    case 95:
      return { label: t('雷暴'), icon: '⛈️' }
    case 96:
    case 99:
      return { label: t('雷暴伴冰雹'), icon: '⛈️' }
    default:
      return { label: t('未知'), icon: '🌡️' }
  }
}

const BEAUFORT_LIMITS = [0.3, 1.6, 3.4, 5.5, 8.0, 10.8, 13.9, 17.2, 20.8, 24.5, 28.5, 32.7]

/** 风速（m/s）→ 蒲福风级（0 到 12 级），国内天气预报通用的"几级风" */
export function windLevel(metersPerSecond: number): number {
  return BEAUFORT_LIMITS.filter((limit) => metersPerSecond >= limit).length
}

const WEEKDAYS_ZH = ['日', '一', '二', '三', '四', '五', '六']

/** 预报里每一天的名称：今天 / 明天 / 后天 / 周几 */
export function dayLabel(date: string, index: number): string {
  if (index === 0) return t('今天')
  if (index === 1) return t('明天')
  if (index === 2) return t('后天')
  const day = new Date(`${date}T00:00:00`)
  if (Number.isNaN(day.getTime())) return date
  return getLocale() === 'zh' ? `周${WEEKDAYS_ZH[day.getDay()]}` : day.toLocaleDateString(intlLocale(), { weekday: 'short' })
}

// ---------------------------------------------------------------------------
// 定位
// ---------------------------------------------------------------------------

/** 从 BigDataCloud 的返回里挑出最适合显示的名称：城市 > 区县 > 省份 > 国家 */
function nameFromGeocode(json: Record<string, unknown>): string {
  for (const key of ['city', 'locality', 'principalSubdivision', 'countryName']) {
    const value = json[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return ''
}

/** 坐标 → 城市名；失败返回 null（不影响天气，只是名称显示为「当前位置」） */
export async function reverseGeocode(latitude: number, longitude: number): Promise<string | null> {
  try {
    const params = new URLSearchParams({ latitude: String(latitude), longitude: String(longitude), localityLanguage: geoLanguage() })
    const json = await getJson(`${REVERSE_GEOCODE_API}?${params}`)
    return isObject(json) ? nameFromGeocode(json) || null : null
  } catch {
    return null
  }
}

/** 系统时区是不是在中国（大陆或港澳）；用来判断用户大概率人在国内，此时国内 IP 服务的结果更可信 */
const CHINA_TIMEZONES = new Set([
  'Asia/Shanghai',
  'Asia/Chongqing',
  'Asia/Chungking',
  'Asia/Harbin',
  'Asia/Urumqi',
  'Asia/Kashgar',
  'Asia/Hong_Kong',
  'Asia/Macau',
  'Asia/Macao',
  'PRC',
])

export function isChinaTimezone(timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone): boolean {
  return CHINA_TIMEZONES.has(timeZone)
}

/** 系统时区在中国，但 IP 却在海外：多半是开了 VPN，IP 定位不可信 */
export function looksLikeVpn(place: Place, timeZone?: string): boolean {
  const code = place.countryCode?.toUpperCase()
  return !!code && !['CN', 'HK', 'MO'].includes(code) && isChinaTimezone(timeZone)
}

/** 解析 ipip.net 的返回：{ ret: 'ok', data: { ip, location: ['中国', '上海', '上海', '', '电信'] } } */
export function parseIpipRegion(json: unknown): IpRegion | null {
  if (!isObject(json) || json.ret !== 'ok' || !isObject(json.data) || !Array.isArray(json.data.location)) return null
  const [country = '', province = '', city = ''] = (json.data.location as unknown[]).map((v) => (typeof v === 'string' ? v.trim() : ''))
  return country ? { country, province, city } : null
}

/** 同名城市有多个时，优先选属于该省份的；都不属于时取第一个 */
export function pickCityByProvince(results: CityResult[], province: string): CityResult | undefined {
  return (province ? results.find((r) => r.detail.includes(province)) : undefined) ?? results[0]
}

/** 把国内 IP 服务给的「省 / 市」名称换算成坐标 */
async function geocodeChinaRegion(region: IpRegion): Promise<Place | null> {
  const name = region.city || region.province
  if (!name) return null
  // IP 服务返回的是中文地名，匹配省份时也要用中文的搜索结果，不能跟随界面语言
  let results = await searchCities(name, 'CN', 'zh')
  // 港澳等地区在 Open-Meteo 里有自己的国家代码，限定 CN 搜不到时放开再搜一次
  if (results.length === 0) results = await searchCities(name, undefined, 'zh')
  const hit = pickCityByProvince(results, region.province)
  if (!hit) return null
  // 英文界面显示英文地名；查不到时仍用中文地名
  const displayName = getLocale() === 'zh' ? name : ((await reverseGeocode(hit.latitude, hit.longitude)) ?? name)
  return { name: displayName, latitude: hit.latitude, longitude: hit.longitude, source: 'ip', countryCode: 'CN' }
}

/**
 * 国内 IP 归属地。开着分流模式的 VPN 时，国内网站是直连的，所以这里看到的是真实出口（比如上海）。
 * 不在中国、服务不可用或超时都返回 null，由调用方换国际服务。
 */
async function locateByDomesticIp(): Promise<Place | null> {
  try {
    const region = parseIpipRegion(await getJson(DOMESTIC_IP_API, DOMESTIC_IP_TIMEOUT_MS))
    if (!region || region.country !== '中国') return null
    return await geocodeChinaRegion(region)
  } catch {
    return null
  }
}

/** 国际 IP 归属地：BigDataCloud，失败时换 ipwho.is；用了 VPN 时看到的是 VPN 出口所在地 */
async function locateByInternationalIp(): Promise<Place> {
  try {
    const json = await getJson(`${REVERSE_GEOCODE_API}?localityLanguage=${geoLanguage()}`)
    if (isObject(json) && typeof json.latitude === 'number' && typeof json.longitude === 'number') {
      const place: Place = { name: nameFromGeocode(json) || t('当前位置'), latitude: json.latitude, longitude: json.longitude, source: 'ip' }
      if (typeof json.countryCode === 'string' && json.countryCode) place.countryCode = json.countryCode.toUpperCase()
      return place
    }
  } catch {
    // 换备用服务
  }
  try {
    const json = await getJson(`${IP_LOCATE_BACKUP_API}?lang=${getLocale() === 'zh' ? 'zh-CN' : 'en'}&fields=success,city,region,latitude,longitude,country_code`)
    if (isObject(json) && json.success !== false && typeof json.latitude === 'number' && typeof json.longitude === 'number') {
      const name = [json.city, json.region].find((v) => typeof v === 'string' && v) as string | undefined
      const place: Place = { name: name ?? t('当前位置'), latitude: json.latitude, longitude: json.longitude, source: 'ip' }
      if (typeof json.country_code === 'string' && json.country_code) place.countryCode = json.country_code.toUpperCase()
      return place
    }
  } catch {
    // 下面统一报错
  }
  throw new Error(t('无法确定位置：设备定位和 IP 定位都失败了，请在设置里手动选择城市'))
}

/**
 * 按网络 IP 大致定位（精度是城市级）。
 * 系统时区在中国时先问国内服务（见文件开头的说明），其余情况或国内服务没有结果时用国际服务。
 */
export async function locateByIp(timeZone?: string): Promise<Place> {
  if (isChinaTimezone(timeZone)) {
    const domestic = await locateByDomesticIp()
    if (domestic) return domestic
  }
  return locateByInternationalIp()
}

/** 设备定位失败的原因（给用户看）；code 是 GeolocationPositionError.code，message 是浏览器给的英文原因 */
export function geolocationFailureReason(code: number, message: string, isMac: boolean): string {
  switch (code) {
    case 1:
      return isMac
        ? t('没有定位权限（请在浏览器的网站设置和系统的位置权限里允许，macOS：系统设置 → 隐私与安全性 → 定位服务）')
        : t('没有定位权限（请在浏览器的网站设置和系统的位置权限里允许）')
    case 2:
      return message ? t('暂时无法获取设备位置（{message}）', { message }) : t('暂时无法获取设备位置')
    case 3:
      return t('设备定位超时')
    default:
      return t('设备定位失败')
  }
}

/** 用浏览器的 geolocation 取设备坐标；失败时抛出带原因的错误 */
function getDevicePosition(): Promise<{ latitude: number; longitude: number }> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error(t('当前浏览器不支持设备定位')))
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
      (err) => reject(new Error(geolocationFailureReason(err.code, err.message, /Mac/i.test(navigator.userAgent)))),
      // 不需要 GPS 级别的精度；允许使用 30 分钟内的缓存位置，更快也更省电
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 30 * 60_000 },
    )
  })
}

/** 定位当前设备：优先用设备定位，失败时退回 IP 大致定位，并通过 notice 说明原因 */
export async function locateDevice(): Promise<PlaceResult> {
  try {
    const { latitude, longitude } = await getDevicePosition()
    const name = (await reverseGeocode(latitude, longitude)) ?? t('当前位置')
    return { place: { name, latitude, longitude, source: 'device' } }
  } catch (err) {
    const reason = err instanceof Error ? err.message : t('设备定位失败')
    const place = await locateByIp()
    const notice = looksLikeVpn(place)
      ? t('{reason}，已按网络 IP 大致定位。你的系统时区在中国，但网络 IP 在海外（可能开了 VPN），位置不准的话请在设置里指定城市', { reason })
      : t('{reason}，已按网络 IP 大致定位', { reason })
    return { place, notice }
  }
}

/** 解析 Open-Meteo 城市搜索的返回 */
export function parseCitySearch(json: unknown): CityResult[] {
  if (!isObject(json) || !Array.isArray(json.results)) return []
  const results: CityResult[] = []
  for (const item of json.results as unknown[]) {
    if (!isObject(item) || typeof item.name !== 'string') continue
    if (typeof item.latitude !== 'number' || typeof item.longitude !== 'number') continue
    const detail = [item.admin2, item.admin1, item.country].filter((v, i, all) => typeof v === 'string' && v && all.indexOf(v) === i).join(' · ')
    results.push({ name: item.name, latitude: item.latitude, longitude: item.longitude, detail })
  }
  return results
}

/** 按名称搜索城市（支持中文）；countryCode 是两位国家代码，传了就只在该国搜索；language 是结果的语言，默认跟随界面语言 */
export async function searchCities(query: string, countryCode?: string, language: 'zh' | 'en' = geoLanguage()): Promise<CityResult[]> {
  const name = query.trim()
  if (!name) return []
  const params = new URLSearchParams({ name, count: '8', language, format: 'json' })
  if (countryCode) params.set('countryCode', countryCode)
  return parseCitySearch(await getJson(`${GEOCODING_API}?${params}`))
}
