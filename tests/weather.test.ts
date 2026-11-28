import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  dayLabel,
  describeWeather,
  forecastUrl,
  geolocationFailureReason,
  isChinaTimezone,
  locateByIp,
  looksLikeVpn,
  openMeteoPageUrl,
  parseCitySearch,
  parseForecast,
  parseIpipRegion,
  pickCityByProvince,
  windLevel,
  type CityResult,
  type Place,
} from '@/lib/weather'

/** 来自 Open-Meteo 的真实返回结构（精简） */
const FORECAST = {
  latitude: 31.247803,
  longitude: 121.5,
  timezone: 'Asia/Shanghai',
  current: {
    time: '2026-11-27T19:15',
    temperature_2m: 13.9,
    apparent_temperature: 12.0,
    relative_humidity_2m: 70,
    is_day: 0,
    weather_code: 0,
    wind_speed_10m: 2.86,
  },
  daily: {
    time: ['2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30'],
    weather_code: [1, 0, 61, 95],
    temperature_2m_max: [19.2, 15.3, 14.3, 20.4],
    temperature_2m_min: [8.2, 6.6, 3.1, 8.2],
    precipitation_probability_max: [0, 0, 80, null],
  },
}

describe('forecastUrl', () => {
  it('请求当前天气、每日预报，风速用 m/s，时区自动', () => {
    const url = new URL(forecastUrl(31.23, 121.47))
    expect(url.origin + url.pathname).toBe('https://api.open-meteo.com/v1/forecast')
    expect(url.searchParams.get('latitude')).toBe('31.2300')
    expect(url.searchParams.get('longitude')).toBe('121.4700')
    expect(url.searchParams.get('current')).toContain('weather_code')
    expect(url.searchParams.get('daily')).toContain('temperature_2m_max')
    expect(url.searchParams.get('wind_speed_unit')).toBe('ms')
    expect(url.searchParams.get('timezone')).toBe('auto')
    expect(url.searchParams.get('forecast_days')).toBe('4')
  })
})

describe('openMeteoPageUrl', () => {
  it('打开官网文档页并带上当前位置坐标', () => {
    const url = new URL(openMeteoPageUrl(31.23, 121.47))
    expect(url.origin + url.pathname).toBe('https://open-meteo.com/en/docs')
    const params = new URLSearchParams(url.hash.slice(1))
    expect(params.get('latitude')).toBe('31.2300')
    expect(params.get('longitude')).toBe('121.4700')
    expect(params.get('timezone')).toBe('auto')
  })
})

describe('parseForecast', () => {
  it('解析当前天气和每日预报', () => {
    const data = parseForecast(FORECAST, 123)
    expect(data.fetchedAt).toBe(123)
    expect(data.now).toEqual({ temperature: 13.9, feelsLike: 12, humidity: 70, windSpeed: 2.86, code: 0, isDay: false })
    expect(data.days).toHaveLength(4)
    expect(data.days[2]).toEqual({ date: '2026-11-29', code: 61, max: 14.3, min: 3.1, rainChance: 80 })
    expect(data.days[3]?.rainChance).toBeNull()
  })

  it('缺少必要字段时抛错，而不是显示 NaN', () => {
    expect(() => parseForecast({})).toThrow()
    expect(() => parseForecast({ ...FORECAST, current: { ...FORECAST.current, temperature_2m: undefined } })).toThrow(/temperature_2m/)
    expect(() => parseForecast(null)).toThrow()
  })
})

describe('describeWeather', () => {
  it('晴天白天是太阳、夜里是月亮', () => {
    expect(describeWeather(0, true)).toEqual({ label: '晴', icon: '☀️' })
    expect(describeWeather(0, false)).toEqual({ label: '晴', icon: '🌙' })
  })

  it('覆盖雨雪雷暴，未知代码有兜底', () => {
    expect(describeWeather(63).label).toBe('中雨')
    expect(describeWeather(75).label).toBe('大雪')
    expect(describeWeather(95).icon).toBe('⛈️')
    expect(describeWeather(1234).label).toBe('未知')
  })
})

describe('windLevel', () => {
  it('按蒲福风级换算', () => {
    expect(windLevel(0)).toBe(0)
    expect(windLevel(2.86)).toBe(2)
    expect(windLevel(5.5)).toBe(4)
    expect(windLevel(40)).toBe(12)
  })
})

describe('dayLabel', () => {
  it('前三天用相对称呼，之后用星期', () => {
    expect(dayLabel('2026-11-27', 0)).toBe('今天')
    expect(dayLabel('2026-11-28', 1)).toBe('明天')
    expect(dayLabel('2026-11-29', 2)).toBe('后天')
    expect(dayLabel('2026-11-30', 3)).toBe('周一')
  })
})

describe('parseCitySearch', () => {
  it('取名称、坐标和用来区分同名城市的说明', () => {
    const results = parseCitySearch({
      results: [
        { id: 1, name: '杭州', latitude: 30.29, longitude: 120.16, admin1: '浙江', admin2: '杭州市', country: '中国' },
        { id: 2, name: '杭州', latitude: 30.06, longitude: 102.19, admin1: '四川', country: '中国' },
        { id: 3, name: '缺坐标' },
      ],
    })
    expect(results).toEqual([
      { name: '杭州', latitude: 30.29, longitude: 120.16, detail: '杭州市 · 浙江 · 中国' },
      { name: '杭州', latitude: 30.06, longitude: 102.19, detail: '四川 · 中国' },
    ])
  })

  it('没有结果时返回空数组', () => {
    expect(parseCitySearch({})).toEqual([])
    expect(parseCitySearch(null)).toEqual([])
  })
})

describe('parseIpipRegion', () => {
  it('取国家、省、市', () => {
    expect(parseIpipRegion({ ret: 'ok', data: { ip: '218.1.147.143', location: ['中国', '上海', '上海', '', '电信'] } })).toEqual({
      country: '中国',
      province: '上海',
      city: '上海',
    })
    expect(parseIpipRegion({ ret: 'ok', data: { location: ['美国', '犹他', '盐湖城'] } })).toEqual({ country: '美国', province: '犹他', city: '盐湖城' })
  })

  it('市为空时只有省；格式不对返回 null', () => {
    expect(parseIpipRegion({ ret: 'ok', data: { location: ['中国', '香港', '', '', ''] } })).toEqual({ country: '中国', province: '香港', city: '' })
    expect(parseIpipRegion({ ret: 'fail' })).toBeNull()
    expect(parseIpipRegion({ ret: 'ok', data: { location: [] } })).toBeNull()
    expect(parseIpipRegion(null)).toBeNull()
  })
})

describe('pickCityByProvince', () => {
  const results: CityResult[] = [
    { name: '吉林', latitude: 1, longitude: 1, detail: '吉林市 · 吉林 · 中国' },
    { name: '朝阳', latitude: 2, longitude: 2, detail: '辽宁 · 中国' },
    { name: '朝阳', latitude: 3, longitude: 3, detail: '北京 · 中国' },
  ]
  it('同名城市优先选属于该省的，没有匹配时取第一个', () => {
    expect(pickCityByProvince(results, '北京')?.latitude).toBe(3)
    expect(pickCityByProvince(results, '辽宁')?.latitude).toBe(2)
    expect(pickCityByProvince(results, '不存在')?.latitude).toBe(1)
    expect(pickCityByProvince(results, '')?.latitude).toBe(1)
    expect(pickCityByProvince([], '北京')).toBeUndefined()
  })
})

describe('isChinaTimezone / looksLikeVpn', () => {
  const shanghaiIp: Place = { name: '上海', latitude: 31.2, longitude: 121.4, source: 'ip', countryCode: 'CN' }
  const utahIp: Place = { name: '盐湖城', latitude: 40.7, longitude: -111.9, source: 'ip', countryCode: 'US' }

  it('中国大陆和港澳的时区算中国', () => {
    expect(isChinaTimezone('Asia/Shanghai')).toBe(true)
    expect(isChinaTimezone('Asia/Hong_Kong')).toBe(true)
    expect(isChinaTimezone('America/Denver')).toBe(false)
    expect(isChinaTimezone('Asia/Tokyo')).toBe(false)
  })

  it('时区在中国但 IP 在海外才判断为可能开了 VPN', () => {
    expect(looksLikeVpn(utahIp, 'Asia/Shanghai')).toBe(true)
    expect(looksLikeVpn(shanghaiIp, 'Asia/Shanghai')).toBe(false)
    expect(looksLikeVpn({ ...utahIp, countryCode: 'HK' }, 'Asia/Shanghai')).toBe(false)
    expect(looksLikeVpn(utahIp, 'America/Denver')).toBe(false)
    expect(looksLikeVpn({ ...utahIp, countryCode: undefined }, 'Asia/Shanghai')).toBe(false)
  })
})

describe('geolocationFailureReason', () => {
  it('说明具体原因，macOS 上带上系统设置的位置', () => {
    expect(geolocationFailureReason(1, '', true)).toContain('定位服务')
    expect(geolocationFailureReason(1, '', false)).not.toContain('定位服务')
    expect(geolocationFailureReason(2, 'Network location provider error', false)).toContain('Network location provider error')
    expect(geolocationFailureReason(3, '', false)).toBe('设备定位超时')
    expect(geolocationFailureReason(99, '', false)).toBe('设备定位失败')
  })
})

describe('locateByIp：开着 VPN 时也要定位到真实所在地', () => {
  /** 按网址路由的假 fetch：返回值是对象就当 JSON 返回，是 Error 就模拟网络失败；记录被请求过的主机 */
  function stubFetch(routes: Record<string, unknown>) {
    const hosts: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL) => {
        const url = new URL(String(input))
        hosts.push(url.host)
        const body = routes[url.host]
        if (body === undefined || body instanceof Error) throw body ?? new Error(`没有为 ${url.host} 准备假数据`)
        return new Response(JSON.stringify(typeof body === 'function' ? (body as (u: URL) => unknown)(url) : body), { status: 200 })
      }),
    )
    return hosts
  }

  // 真实场景：国外服务看到的是 VPN 出口（盐湖城），国内服务看到的是真实出口（上海）
  const BIGDATACLOUD_UTAH = { latitude: 40.76, longitude: -111.89, city: 'Salt Lake City', countryCode: 'US' }
  const IPIP_SHANGHAI = { ret: 'ok', data: { ip: '218.1.147.143', location: ['中国', '上海', '上海', '', '电信'] } }
  const GEOCODING = (url: URL) =>
    url.searchParams.get('countryCode') === 'CN' || !url.searchParams.has('countryCode')
      ? { results: [{ name: url.searchParams.get('name'), latitude: 31.22, longitude: 121.46, admin1: '上海市', country: '中国' }] }
      : {}

  afterEach(() => vi.unstubAllGlobals())

  it('系统时区在中国：用国内服务的结果（上海），不会再去问国外服务', async () => {
    const hosts = stubFetch({
      'myip.ipip.net': IPIP_SHANGHAI,
      'geocoding-api.open-meteo.com': GEOCODING,
      'api.bigdatacloud.net': BIGDATACLOUD_UTAH,
    })
    const place = await locateByIp('Asia/Shanghai')
    expect(place).toEqual({ name: '上海', latitude: 31.22, longitude: 121.46, source: 'ip', countryCode: 'CN' })
    expect(hosts).not.toContain('api.bigdatacloud.net')
  })

  it('请求国内服务时把查到的城市限定在中国搜索坐标', async () => {
    let countryCode: string | null = null
    stubFetch({
      'myip.ipip.net': IPIP_SHANGHAI,
      'geocoding-api.open-meteo.com': (url: URL) => ((countryCode = url.searchParams.get('countryCode')), GEOCODING(url)),
    })
    await locateByIp('Asia/Shanghai')
    expect(countryCode).toBe('CN')
  })

  it('国内服务看到的也在国外（比如全程走 VPN）：用国际服务，并带上国家代码用来提示 VPN', async () => {
    stubFetch({
      'myip.ipip.net': { ret: 'ok', data: { location: ['美国', '犹他', '盐湖城'] } },
      'api.bigdatacloud.net': BIGDATACLOUD_UTAH,
    })
    const place = await locateByIp('Asia/Shanghai')
    expect(place).toMatchObject({ name: 'Salt Lake City', source: 'ip', countryCode: 'US' })
    expect(looksLikeVpn(place, 'Asia/Shanghai')).toBe(true)
  })

  it('国内服务不可用：自动换国际服务，不报错', async () => {
    stubFetch({ 'myip.ipip.net': new Error('timeout'), 'api.bigdatacloud.net': BIGDATACLOUD_UTAH })
    expect((await locateByIp('Asia/Shanghai')).name).toBe('Salt Lake City')
  })

  it('国内服务的城市换算不出坐标：换国际服务', async () => {
    stubFetch({ 'myip.ipip.net': IPIP_SHANGHAI, 'geocoding-api.open-meteo.com': { results: [] }, 'api.bigdatacloud.net': BIGDATACLOUD_UTAH })
    expect((await locateByIp('Asia/Shanghai')).name).toBe('Salt Lake City')
  })

  it('限定中国搜不到（香港等）时放开国家再搜一次', async () => {
    const searches: (string | null)[] = []
    stubFetch({
      'myip.ipip.net': { ret: 'ok', data: { location: ['中国', '香港', '', '', ''] } },
      'geocoding-api.open-meteo.com': (url: URL) => {
        searches.push(url.searchParams.get('countryCode'))
        return url.searchParams.has('countryCode') ? {} : { results: [{ name: '香港', latitude: 22.28, longitude: 114.15, admin1: '香港', country: '香港' }] }
      },
    })
    const place = await locateByIp('Asia/Hong_Kong')
    expect(place).toMatchObject({ name: '香港', latitude: 22.28, countryCode: 'CN' })
    expect(searches).toEqual(['CN', null])
  })

  it('系统时区不在中国：完全不请求国内服务（不把 IP 发给无关的服务）', async () => {
    const hosts = stubFetch({ 'myip.ipip.net': IPIP_SHANGHAI, 'api.bigdatacloud.net': BIGDATACLOUD_UTAH })
    const place = await locateByIp('America/Denver')
    expect(place.name).toBe('Salt Lake City')
    expect(hosts).not.toContain('myip.ipip.net')
  })

  it('国际服务的主、备都失败时抛出明确的错误', async () => {
    stubFetch({ 'api.bigdatacloud.net': new Error('x'), 'ipwho.is': new Error('y') })
    await expect(locateByIp('America/Denver')).rejects.toThrow(/手动选择城市/)
  })

  it('备用国际服务 ipwho.is 也带国家代码', async () => {
    stubFetch({ 'api.bigdatacloud.net': new Error('x'), 'ipwho.is': { success: true, city: 'Tokyo', region: 'Tokyo', latitude: 35.7, longitude: 139.7, country_code: 'jp' } })
    expect(await locateByIp('Asia/Tokyo')).toMatchObject({ name: 'Tokyo', countryCode: 'JP' })
  })
})
