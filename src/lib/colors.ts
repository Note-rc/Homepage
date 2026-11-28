const NAMED: Record<string, string> = {
  default: '#6c757d',
  primary: '#0d6efd',
  secondary: '#6c757d',
  success: '#198754',
  info: '#0dcaf0',
  warning: '#ffc107',
  danger: '#dc3545',
  light: '#e9ecef',
  dark: '#343a40',
}

/** 把 color 字段（十六进制或 Bootstrap 名称）解析成 CSS 颜色，无法识别返回 undefined */
export function resolveColor(color?: string): string | undefined {
  if (!color) return undefined
  if (color.startsWith('#')) return color
  return NAMED[color]
}

/** 由字符串生成稳定的背景色，用于文字图标 */
export function hashColor(seed: string): string {
  let hash = 0
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0
  return `hsl(${hash % 360} 52% 44%)`
}
