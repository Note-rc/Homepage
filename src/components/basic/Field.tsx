import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'
import { Icon } from './Icon'

export interface FieldProps {
  /**
   * label: 字段名称
   */
  label?: ReactNode
  /**
   * hint: 字段下方的说明文字
   */
  hint?: ReactNode
  /**
   * error: 错误提示，有值时显示为红色
   */
  error?: string
}

function FieldShell({ label, hint, error, children }: FieldProps & { children: ReactNode }) {
  return (
    <label className="field">
      {label && <span className="field-label">{label}</span>}
      {children}
      {error ? <span className="field-error">{error}</span> : hint && <span className="field-hint">{hint}</span>}
    </label>
  )
}

export function TextField({ label, hint, error, className = '', ...rest }: FieldProps & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <FieldShell label={label} hint={hint} error={error}>
      <input className={`input ${error ? 'input-error' : ''} ${className}`.trim()} {...rest} />
    </FieldShell>
  )
}

export function TextArea({ label, hint, error, className = '', ...rest }: FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <FieldShell label={label} hint={hint} error={error}>
      <textarea className={`input textarea ${error ? 'input-error' : ''} ${className}`.trim()} {...rest} />
    </FieldShell>
  )
}

export function SelectField({
  label,
  hint,
  error,
  className = '',
  children,
  ...rest
}: FieldProps & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <FieldShell label={label} hint={hint} error={error}>
      <span className="select-wrap">
        <select className={`input input-select ${className}`.trim()} {...rest}>
          {children}
        </select>
        <Icon name="chevron-down" size={14} className="select-caret" />
      </span>
    </FieldShell>
  )
}

export function CheckboxField({
  label,
  className = '',
  ...rest
}: { label: ReactNode } & Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  return (
    <label className={`checkbox ${className}`.trim()}>
      <input type="checkbox" {...rest} />
      <span>{label}</span>
    </label>
  )
}
