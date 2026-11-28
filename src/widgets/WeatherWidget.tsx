import { Button } from '@/components/basic/Button'
import { useWeather } from '@/hooks/useWeather'
import { dayLabel, describeWeather, windLevel, type WeatherData } from '@/lib/weather'
import type { WeatherWidget as WeatherWidgetData } from '@/types/data'

export interface WeatherWidgetProps {
  /**
   * widget: 天气组件数据
   */
  widget: WeatherWidgetData
}

const deg = (value: number) => `${Math.round(value)}°`

function Forecast({ data }: { data: WeatherData }) {
  return (
    <div className="weather-forecast">
      {data.days.slice(1).map((day, i) => {
        const { label, icon } = describeWeather(day.code)
        return (
          <div key={day.date} className="weather-day" title={`${label}${day.rainChance !== null ? `，降水概率 ${day.rainChance}%` : ''}`}>
            <span className="weather-day-name">{dayLabel(day.date, i + 1)}</span>
            <span className="weather-day-icon">{icon}</span>
            <span className="weather-day-temp">
              {deg(day.max)}
              <span className="muted"> / {deg(day.min)}</span>
            </span>
          </div>
        )
      })}
    </div>
  )
}

export function WeatherWidget({ widget }: WeatherWidgetProps) {
  const weather = useWeather(widget.id, widget.props.location)
  const { w, h } = widget.layout
  const compact = h < 2
  const wide = !compact && w >= 3

  if (!weather.data) {
    return (
      <div className="weather weather-state">
        {!weather.loaded || (weather.refreshing && !weather.error) ? (
          <div>{widget.props.location ? '正在获取天气…' : '正在定位并获取天气…'}</div>
        ) : (
          <>
            <div className="text-error weather-error">{weather.error ?? '暂时没有天气数据'}</div>
            <Button size="sm" className="no-drag" onClick={weather.refresh}>
              重试
            </Button>
          </>
        )}
      </div>
    )
  }

  const { now, days } = weather.data
  const { label, icon } = describeWeather(now.code, now.isDay)
  const today = days[0]
  const place = weather.place?.name || '当前位置'
  const approx = weather.place?.source === 'ip'

  const placeLine = (
    <div className="weather-place" title={weather.notice}>
      <span className="weather-place-name">{place}</span>
      {approx && <span className="weather-badge">IP 定位</span>}
    </div>
  )

  if (compact) {
    return (
      <div className="weather weather-compact" title={`${place} · ${label}${weather.notice ? `\n${weather.notice}` : ''}`}>
        <span className="weather-icon">{icon}</span>
        <span className="weather-temp">{deg(now.temperature)}</span>
        <div className="weather-compact-text">
          <span className="weather-desc">{label}</span>
          <span className="weather-compact-place">{place}</span>
        </div>
      </div>
    )
  }

  return (
    <div className={`weather ${wide ? 'weather-wide' : ''}`}>
      <div className="weather-main">
        {placeLine}
        <div className="weather-now">
          <span className="weather-icon">{icon}</span>
          <span className="weather-temp">{deg(now.temperature)}</span>
        </div>
        <div className="weather-desc">
          {label}
          {today && (
            <span className="muted">
              {' '}
              · {deg(today.max)} / {deg(today.min)}
            </span>
          )}
        </div>
        <div className="weather-meta">
          体感 {deg(now.feelsLike)} · 湿度 {Math.round(now.humidity)}% · {windLevel(now.windSpeed)} 级风
          {today?.rainChance ? ` · 降水 ${today.rainChance}%` : ''}
        </div>
        {weather.error && <div className="weather-warn" title={weather.error}>更新失败，显示的是缓存</div>}
      </div>
      {wide && <Forecast data={weather.data} />}
    </div>
  )
}
