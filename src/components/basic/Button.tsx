import type { ButtonHTMLAttributes } from 'react'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /**
   * variant: 外观，primary 主按钮 | default 普通 | ghost 无边框 | danger 危险操作
   */
  variant?: 'primary' | 'default' | 'ghost' | 'danger'
  /**
   * size: 尺寸，sm 小 | md 默认
   */
  size?: 'sm' | 'md'
}

export function Button({ variant = 'default', size = 'md', className = '', type = 'button', ...rest }: ButtonProps) {
  return <button type={type} className={`btn btn-${variant} btn-${size} ${className}`.trim()} {...rest} />
}
