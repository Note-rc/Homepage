import { useEffect, useState } from 'react'
import { intlLocale } from '@/i18n'
import { useLanguage } from '@/i18n/react'
import type { ClockWidget as ClockWidgetData } from '@/types/data'

export function ClockWidget({ widget }: { widget: ClockWidgetData }) {
  const { hour12 = false, showSeconds = false } = widget.props
  // 日期、时间的格式跟随界面语言；订阅语言变化后会重新渲染
  const locale = intlLocale(useLanguage().locale)
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), showSeconds ? 1000 : 10_000)
    return () => clearInterval(timer)
  }, [showSeconds])

  const time = now.toLocaleTimeString(locale, {
    hour: '2-digit',
    minute: '2-digit',
    second: showSeconds ? '2-digit' : undefined,
    hour12,
  })
  const date = now.toLocaleDateString(locale, { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' })

  return (
    <div className="clock">
      <div className="clock-time">{time}</div>
      <div className="clock-date">{date}</div>
    </div>
  )
}
