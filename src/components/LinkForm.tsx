import { useState } from 'react'
import { msg } from '@/i18n'
import { useT } from '@/i18n/react'
import type { LinkSize } from '@/lib/layout'
import { normalizeUrl } from '@/lib/url'
import type { LinkProps } from '@/types/data'
import { Button } from './basic/Button'
import { CheckboxField, SelectField, TextField } from './basic/Field'
import { LinkIcon } from './LinkIcon'

type IconKind = 'auto' | 'preset' | 'emoji' | 'text' | 'url'

function parseIcon(icon?: string): { kind: IconKind; value: string } {
  if (!icon || icon === 'auto') return { kind: 'auto', value: '' }
  const index = icon.indexOf(':')
  const kind = icon.slice(0, index) as IconKind
  return { kind, value: icon.slice(index + 1) }
}

function buildIcon(kind: IconKind, value: string): string | undefined {
  const v = value.trim()
  if (kind === 'auto' || !v) return undefined
  return `${kind}:${v}`
}

export interface LinkFormProps {
  /**
   * initial: 编辑时的初始值，新建时不传
   */
  initial?: LinkProps
  /**
   * allowSize: 是否显示尺寸选项（仅页面上独立的单链接有）
   */
  allowSize?: boolean
  /**
   * initialSize: 单链接初始尺寸
   */
  initialSize?: LinkSize
  /**
   * submitLabel: 提交按钮文字
   */
  submitLabel?: string
  /**
   * onSubmit: 校验通过后的提交回调，props 里的 url 已规范化
   */
  onSubmit: (props: LinkProps, size: LinkSize) => void
  /**
   * onCancel: 取消回调，不传则不显示取消按钮
   */
  onCancel?: () => void
}

const COLOR_OPTIONS = [
  { value: '', label: msg('无') },
  { value: 'primary', label: msg('蓝') },
  { value: 'success', label: msg('绿') },
  { value: 'warning', label: msg('黄') },
  { value: 'danger', label: msg('红') },
  { value: 'info', label: msg('青') },
  { value: 'dark', label: msg('深灰') },
  { value: 'light', label: msg('浅灰') },
]

export function LinkForm({ initial, allowSize, initialSize = 'S', submitLabel, onSubmit, onCancel }: LinkFormProps) {
  const t = useT()
  const initialIcon = parseIcon(initial?.icon)
  const [title, setTitle] = useState(initial?.title ?? '')
  const [url, setUrl] = useState(initial?.url ?? '')
  const [iconKind, setIconKind] = useState<IconKind>(initialIcon.kind)
  const [iconValue, setIconValue] = useState(initialIcon.value)
  const [color, setColor] = useState(initial?.color ?? '')
  const [openInNewTab, setOpenInNewTab] = useState(initial?.openInNewTab ?? false)
  const [tags, setTags] = useState((initial?.tags ?? []).join(', '))
  const [size, setSize] = useState<LinkSize>(initialSize)
  const [error, setError] = useState('')

  const submit = () => {
    const normalized = normalizeUrl(url)
    if (!normalized) {
      setError(t('请输入合法网址，例如 https://example.com'))
      return
    }
    const props: LinkProps = { title: title.trim() || new URL(normalized).hostname, url: normalized }
    const icon = buildIcon(iconKind, iconValue)
    if (icon) props.icon = icon
    if (color) props.color = color
    if (openInNewTab) props.openInNewTab = true
    const tagList = [...new Set(tags.split(/[,，]/).map((tag) => tag.trim()).filter(Boolean))]
    if (tagList.length) props.tags = tagList
    onSubmit(props, size)
  }

  const previewUrl = normalizeUrl(url) ?? 'https://example.com'

  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <TextField label={t('网址')} value={url} onChange={(e) => (setUrl(e.target.value), setError(''))} placeholder="https://example.com" error={error} autoFocus />
      <TextField label={t('名称')} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('不填则使用域名')} />
      <div className="form-row">
        <div className="form-icon-preview">
          <LinkIcon icon={buildIcon(iconKind, iconValue)} url={previewUrl} title={title} size={44} />
        </div>
        <SelectField label={t('图标')} value={iconKind} onChange={(e) => setIconKind(e.target.value as IconKind)}>
          <option value="auto">{t('自动（推荐）')}</option>
          <option value="emoji">Emoji</option>
          <option value="text">{t('文字')}</option>
          <option value="url">{t('图片地址')}</option>
          {initialIcon.kind === 'preset' && <option value="preset">{t('常用网站 logo')}</option>}
        </SelectField>
        {iconKind !== 'auto' && (
          <TextField
            label={iconKind === 'url' ? t('图片地址') : iconKind === 'emoji' ? t('字符') : iconKind === 'text' ? t('1 到 2 个字符') : t('预设 id')}
            value={iconValue}
            onChange={(e) => setIconValue(e.target.value)}
            placeholder={iconKind === 'url' ? 'https://.../logo.png' : iconKind === 'emoji' ? '📦' : ''}
          />
        )}
      </div>
      <div className="form-row">
        <SelectField label={t('强调色')} value={color} onChange={(e) => setColor(e.target.value)}>
          {COLOR_OPTIONS.map((c) => (
            <option key={c.value} value={c.value}>
              {t(c.label)}
            </option>
          ))}
        </SelectField>
        {allowSize && (
          <SelectField label={t('尺寸')} value={size} onChange={(e) => setSize(e.target.value as LinkSize)}>
            <option value="S">{t('小（1×1）')}</option>
            <option value="M">{t('中（2×1，图标在左）')}</option>
            <option value="L">{t('大（2×2，大图标）')}</option>
          </SelectField>
        )}
      </div>
      <TextField label={t('标签')} value={tags} onChange={(e) => setTags(e.target.value)} placeholder={t('用逗号分隔，仅用于搜索')} />
      <CheckboxField label={t('在新标签页打开')} checked={openInNewTab} onChange={(e) => setOpenInNewTab(e.target.checked)} />
      <div className="form-actions">
        {onCancel && <Button onClick={onCancel}>{t('取消')}</Button>}
        <Button variant="primary" type="submit">
          {submitLabel ?? t('保存')}
        </Button>
      </div>
    </form>
  )
}
