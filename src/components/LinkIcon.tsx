import { useState } from 'react'
import { hashColor } from '@/lib/colors'
import { hostOf } from '@/lib/url'
import { getPresetIcon, matchPreset } from '@/presets'

export interface LinkIconProps {
  /**
   * icon: 图标写法，auto | preset:<id> | emoji:<字符> | text:<字符> | url:<图片地址>，缺省等同 auto
   */
  icon?: string
  /**
   * url: 链接地址，auto 模式据此匹配预设 logo 或读取 favicon
   */
  url: string
  /**
   * title: 链接名称，图标全部失败时取首字作为文字图标
   */
  title: string
  /**
   * size: 图标边长（px），默认 40
   */
  size?: number
}

/** 扩展内资源地址；非扩展环境（调试）直接用相对路径 */
function extUrl(path: string): string {
  return typeof chrome !== 'undefined' && chrome.runtime?.getURL ? chrome.runtime.getURL(path) : path
}

/** 浏览器本地 favicon 缓存（需要 favicon 权限），不请求第三方服务 */
function faviconUrl(pageUrl: string, size: number): string | null {
  if (typeof chrome === 'undefined' || !chrome.runtime?.getURL) return null
  return `${chrome.runtime.getURL('/_favicon/')}?pageUrl=${encodeURIComponent(pageUrl)}&size=${size * 2}`
}

function Letter({ title, url, size }: { title: string; url: string; size: number }) {
  const letter = (title || hostOf(url) || '?').trim().charAt(0).toUpperCase()
  return (
    <span className="icon-letter" style={{ background: hashColor(hostOf(url) || title), fontSize: size * 0.46 }}>
      {letter}
    </span>
  )
}

export function LinkIcon({ icon, url, title, size = 40 }: LinkIconProps) {
  const [failed, setFailed] = useState(false)
  const style = { width: size, height: size }
  const value = icon && icon !== 'auto' ? icon : undefined

  if (value?.startsWith('emoji:')) {
    return (
      <span className="icon-box" style={{ ...style, fontSize: size * 0.58 }}>
        {value.slice(6)}
      </span>
    )
  }
  if (value?.startsWith('text:')) {
    return (
      <span className="icon-letter" style={{ ...style, background: hashColor(value), fontSize: size * 0.4 }}>
        {value.slice(5)}
      </span>
    )
  }
  if (value?.startsWith('url:') && !failed) {
    return (
      <span className="icon-box" style={style}>
        <img src={value.slice(4)} alt="" width={size * 0.7} height={size * 0.7} onError={() => setFailed(true)} />
      </span>
    )
  }

  const preset = value?.startsWith('preset:')
    ? { id: value.slice(7) }
    : matchPreset(url)
  const presetIcon = preset ? getPresetIcon(preset.id) : null

  if (presetIcon?.kind === 'svg') {
    return (
      <span className="icon-box" style={style}>
        <svg viewBox="0 0 24 24" width={size * 0.58} height={size * 0.58} aria-hidden>
          <path d={presetIcon.path} fill={`#${presetIcon.hex}`} />
        </svg>
      </span>
    )
  }
  if (presetIcon?.kind === 'png' && !failed) {
    return (
      <span className="icon-box" style={style}>
        <img src={extUrl(presetIcon.file)} alt="" width={size * 0.64} height={size * 0.64} onError={() => setFailed(true)} />
      </span>
    )
  }

  const favicon = faviconUrl(url, Math.round(size * 0.64))
  if (favicon && !failed) {
    return (
      <span className="icon-box" style={style}>
        <img src={favicon} alt="" width={size * 0.64} height={size * 0.64} onError={() => setFailed(true)} />
      </span>
    )
  }
  return (
    <span style={style} className="icon-wrap">
      <Letter title={title} url={url} size={size} />
    </span>
  )
}
