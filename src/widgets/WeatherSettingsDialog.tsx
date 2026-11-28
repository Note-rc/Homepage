import { useEffect, useState } from 'react'
import { Button } from '@/components/basic/Button'
import { TextField } from '@/components/basic/Field'
import { Modal } from '@/components/basic/Modal'
import { readCachedPlace, type PlaceCache } from '@/hooks/useWeather'
import { useT } from '@/i18n/react'
import { searchCities, type CityResult } from '@/lib/weather'
import type { WeatherLocation, WeatherWidget } from '@/types/data'

export interface WeatherSettingsDialogProps {
  /**
   * widget: 要设置的天气组件
   */
  widget: WeatherWidget
  /**
   * onSave: 保存回调，返回更新后的组件
   */
  onSave: (widget: WeatherWidget) => void
  /**
   * onClose: 关闭回调
   */
  onClose: () => void
}

type Mode = 'auto' | 'manual'

export function WeatherSettingsDialog({ widget, onSave, onClose }: WeatherSettingsDialogProps) {
  const t = useT()
  const [mode, setMode] = useState<Mode>(widget.props.location ? 'manual' : 'auto')
  const [selected, setSelected] = useState<WeatherLocation | undefined>(widget.props.location)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<CityResult[] | null>(null)
  const [searching, setSearching] = useState(false)
  const [error, setError] = useState('')
  /** 上次自动定位的结果，让用户看到定位到了哪、为什么没用设备定位 */
  const [lastPlace, setLastPlace] = useState<PlaceCache>()

  useEffect(() => {
    void readCachedPlace().then(setLastPlace)
  }, [])

  const search = async () => {
    if (!query.trim()) return
    setSearching(true)
    setError('')
    try {
      setResults(await searchCities(query))
    } catch {
      setResults(null)
      setError(t('搜索城市失败，请检查网络后重试'))
    } finally {
      setSearching(false)
    }
  }

  const save = () => {
    if (mode === 'manual') {
      if (!selected) {
        setError(t('请先搜索并选择一个城市'))
        return
      }
      onSave({ ...widget, props: { location: selected } })
    } else {
      onSave({ ...widget, props: {} })
    }
  }

  return (
    <Modal
      title={t('天气设置')}
      onClose={onClose}
      width={460}
      footer={
        <>
          {error && <span className="footer-error">{error}</span>}
          <Button onClick={onClose}>{t('取消')}</Button>
          <Button variant="primary" onClick={save}>
            {t('保存')}
          </Button>
        </>
      }
    >
      <div className="form">
        <div className="radio-row">
          <label className="radio">
            <input type="radio" name="weather-mode" checked={mode === 'auto'} onChange={() => setMode('auto')} />
            <span>{t('自动定位（当前设备位置）')}</span>
          </label>
          <label className="radio">
            <input type="radio" name="weather-mode" checked={mode === 'manual'} onChange={() => setMode('manual')} />
            <span>{t('指定城市')}</span>
          </label>
        </div>

        {mode === 'auto' ? (
          <>
            <div className="muted">
              {t(
                '优先使用浏览器的设备定位（Wi-Fi / 系统定位，不受 VPN 影响）；被拒绝或失败时按网络 IP 大致定位，此时开着 VPN 可能定位到 VPN 出口所在地，不准的话请改用「指定城市」。每台设备各自定位，位置不会同步，也不会上传到你的同步目标。',
              )}
            </div>
            {lastPlace && (
              <div className="city-current">
                {t('上次定位：')}
                <strong>{lastPlace.place.name || t('当前位置')}</strong>
                {t('（{source}）', { source: lastPlace.place.source === 'device' ? t('设备定位') : t('IP 定位') })}
                {lastPlace.notice && <div className="muted">{lastPlace.notice}</div>}
              </div>
            )}
          </>
        ) : (
          <>
            {selected && (
              <div className="city-current">
                {t('当前选择：')}
                <strong>{selected.name}</strong>
              </div>
            )}
            <form
              className="city-search"
              onSubmit={(e) => {
                e.preventDefault()
                void search()
              }}
            >
              <TextField value={query} onChange={(e) => (setQuery(e.target.value), setError(''))} placeholder={t('输入城市名，如 杭州、Tokyo')} autoFocus />
              <Button type="submit" disabled={searching || !query.trim()}>
                {searching ? t('搜索中…') : t('搜索')}
              </Button>
            </form>
            {results && results.length === 0 && <div className="muted">{t('没有找到匹配的城市')}</div>}
            {results && results.length > 0 && (
              <div className="city-list">
                {results.map((city) => {
                  const active = selected?.latitude === city.latitude && selected.longitude === city.longitude
                  return (
                    <button
                      key={`${city.latitude},${city.longitude}`}
                      type="button"
                      className={`city-option ${active ? 'is-active' : ''}`}
                      onClick={() => (setSelected({ name: city.name, latitude: city.latitude, longitude: city.longitude }), setError(''))}
                    >
                      <span>{city.name}</span>
                      <span className="muted">{city.detail}</span>
                    </button>
                  )
                })}
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  )
}
