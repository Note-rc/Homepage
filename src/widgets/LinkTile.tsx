import type { CSSProperties } from 'react'
import { LinkIcon } from '@/components/LinkIcon'
import { resolveColor } from '@/lib/colors'
import { linkSizeOf } from '@/lib/layout'
import type { LinkWidget } from '@/types/data'

export interface LinkTileProps {
  /**
   * widget: 单链接组件数据
   */
  widget: LinkWidget
  /**
   * editMode: 编辑模式下点击不跳转（用于拖拽、选择）
   */
  editMode: boolean
}

const ICON_SIZE = { S: 44, M: 40, L: 64 } as const

export function LinkTile({ widget, editMode }: LinkTileProps) {
  const { title, url, icon, color, openInNewTab } = widget.props
  const accent = resolveColor(color)
  const size = linkSizeOf(widget.layout)
  const style = accent ? ({ '--accent-color': accent } as CSSProperties) : undefined

  return (
    <a
      className={`tile tile-${size} ${accent ? 'tile-accent' : ''}`}
      style={style}
      href={url}
      target={openInNewTab ? '_blank' : undefined}
      rel={openInNewTab ? 'noopener noreferrer' : undefined}
      title={`${title}\n${url}`}
      draggable={false}
      onClick={(e) => editMode && e.preventDefault()}
    >
      <LinkIcon icon={icon} url={url} title={title} size={ICON_SIZE[size]} />
      <span className="tile-title">{title}</span>
    </a>
  )
}
