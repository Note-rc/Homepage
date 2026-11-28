import { useEffect, useState, type CSSProperties } from 'react'
import { getImage } from '@/storage/images'
import type { Background, Settings } from '@/types/data'

/** 把主题写到 <html data-theme>，system 时跟随系统并监听变化 */
export function useTheme(theme: Settings['theme']): void {
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const resolved = theme === 'system' ? (media.matches ? 'dark' : 'light') : theme
      document.documentElement.dataset.theme = resolved
    }
    apply()
    if (theme !== 'system') return
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [theme])
}

/** 计算页面背景样式；本地图片从 IndexedDB 读取并转成临时地址 */
export function useBackgroundStyle(background: Background): CSSProperties {
  const [imageUrl, setImageUrl] = useState<string | null>(null)

  useEffect(() => {
    if (background.kind !== 'image') {
      setImageUrl(null)
      return
    }
    let revoked = false
    let url: string | null = null
    getImage(background.value)
      .then((blob) => {
        if (revoked || !blob) return
        url = URL.createObjectURL(blob)
        setImageUrl(url)
      })
      .catch(() => setImageUrl(null))
    return () => {
      revoked = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [background.kind, background.value])

  if (background.kind === 'image') {
    return imageUrl
      ? { backgroundImage: `url(${imageUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }
      : { background: '#0b0d1a' }
  }
  return { background: background.value }
}
