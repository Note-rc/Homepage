import type { KeyboardEvent, MouseEvent } from 'react'
import { Button } from '@/components/basic/Button'
import { useWeather } from '@/hooks/useWeather'
import { useT } from '@/i18n/react'
import { openUrl } from '@/lib/navigate'
import { dayLabel, describeWeather, openMeteoPageUrl, windLevel, type WeatherData } from '@/lib/weather'
import type { WeatherWidget as WeatherWidgetData } from '@/types/data'

export interface WeatherWidgetProps {
  /**
   * widget: 天气组件数据
   */
  widget: WeatherWidgetData
  /**
   * editMode: 编辑模式下点击不跳转（用于拖拽）
   */
  editMode: boolean
}

const deg = (value: number) => `${Math.round(value)}°`

function Forecast({ data }: { data: WeatherData }) {
  const t = useT()
  return (
    <div className="weather-forecast">
      {data.days.slice(1).map((day, i) => {
        const { label, icon } = describeWeather(day.code)
        return (
          <div key={day.date} className="weather-day" title={day.rainChance !== null ? t('{label}，降水概率 {chance}%', { label, chance: day.rainChance }) : label}>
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

export function WeatherWidget({ widget, editMode }: WeatherWidgetProps) {
  const t = useT()
  const weather = useWeather(widget.id, widget.props.location)
  const { w, h } = widget.layout
  const compact = h < 2
  const wide = !compact && w >= 3

  if (!weather.data) {
    return (
      <div className="weather weather-state">
        {!weather.loaded || (weather.refreshing && !weather.error) ? (
          <div>{widget.props.location ? t('正在获取天气…') : t('正在定位并获取天气…')}</div>
        ) : (
          <>
            <div className="text-error weather-error">{weather.error ?? t('暂时没有天气数据')}</div>
            <Button size="sm" className="no-drag" onClick={weather.refresh}>
              {t('重试')}
            </Button>
          </>
        )}
      </div>
    )
  }

  const { now, days } = weather.data
  const { label, icon } = describeWeather(now.code, now.isDay)
  const today = days[0]
  const place = weather.place?.name || t('当前位置')
  const approx = weather.place?.source === 'ip'
  const pageUrl =
    weather.place != null ? openMeteoPageUrl(weather.place.latitude, weather.place.longitude) : 'https://open-meteo.com/'

  const openPage = (e: MouseEvent) => {
    if (editMode) return
    if ((e.target as HTMLElement).closest('button, a, input, textarea, select')) return
    e.preventDefault()
    openUrl(pageUrl, true)
  }

  const onKey = (e: KeyboardEvent) => {
    if (editMode) return
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      openUrl(pageUrl, true)
    }
  }

  const placeLine = (
    <div className="weather-place" title={weather.notice}>
      <span className="weather-place-name">{place}</span>
      {approx && <span className="weather-badge">{t('IP 定位')}</span>}
    </div>
  )

  const hint = `${place} · ${label}${weather.notice ? `\n${weather.notice}` : ''}\n${t('点击在 Open-Meteo 打开')}`

  if (compact) {
    return (
      <div
        className="weather weather-compact weather-clickable"
        title={hint}
        role="link"
        tabIndex={editMode ? undefined : 0}
        onClick={openPage}
        onKeyDown={onKey}
      >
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
    <div
      className={`weather weather-clickable ${wide ? 'weather-wide' : ''}`}
      title={hint}
      role="link"
      tabIndex={editMode ? undefined : 0}
      onClick={openPage}
      onKeyDown={onKey}
    >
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
          {t('体感 {feelsLike} · 湿度 {humidity}% · {level} 级风', {
            feelsLike: deg(now.feelsLike),
            humidity: Math.round(now.humidity),
            level: windLevel(now.windSpeed),
          })}
          {today?.rainChance ? ` · ${t('降水 {chance}%', { chance: today.rainChance })}` : ''}
        </div>
        {weather.error && <div className="weather-warn" title={weather.error}>
            {t('更新失败，显示的是缓存')}
          </div>}
      </div>
      {wide && <Forecast data={weather.data} />}
    </div>
  )
}
