import type { SVGProps } from 'react'

/** 描边图标的 24×24 路径，线条风格统一（2px 圆角描边），颜色跟随 currentColor */
const PATHS = {
  close: ['M18 6 6 18', 'm6 6 12 12'],
  pencil: ['M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z', 'm15 5 4 4'],
  refresh: ['M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8', 'M21 3v5h-5'],
  'chevron-down': ['m6 9 6 6 6-6'],
  'chevron-right': ['m9 18 6-6-6-6'],
  plus: ['M5 12h14', 'M12 5v14'],
  check: ['M20 6 9 17l-5-5'],
  search: ['M3 11a8 8 0 1 0 16 0 8 8 0 1 0-16 0', 'm21 21-4.35-4.35'],
  more: ['M5 12h.01', 'M12 12h.01', 'M19 12h.01'],
  expand: ['M15 3h6v6', 'm21 3-7 7', 'm3 21 7-7', 'M9 21H3v-6'],
} as const

export type IconName = keyof typeof PATHS

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'name'> {
  /**
   * name: 图标名称
   */
  name: IconName
  /**
   * size: 图标尺寸（px），默认 16
   */
  size?: number
  /**
   * strokeWidth: 线条粗细，默认 2
   */
  strokeWidth?: number
}

export function Icon({ name, size = 16, strokeWidth = 2, className = '', ...rest }: IconProps) {
  return (
    <svg
      className={`icon ${className}`.trim()}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === 'more' ? strokeWidth + 0.5 : strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  )
}
