import { useState } from 'react'
import { Button } from '@/components/basic/Button'
import { SelectField, TextField } from '@/components/basic/Field'
import { Modal } from '@/components/basic/Modal'
import { msg, type PlainMsgKey } from '@/i18n'
import { useT } from '@/i18n/react'
import { requestOriginPermission } from '@/lib/permissions'
import { normalizeUrl } from '@/lib/url'
import type { RssWidget } from '@/types/data'

export interface RssSettingsDialogProps {
  /**
   * widget: 要设置的 RSS 订阅组件
   */
  widget: RssWidget
  /**
   * onSave: 保存回调，返回更新后的组件
   */
  onSave: (widget: RssWidget) => void
  /**
   * onClose: 关闭回调
   */
  onClose: () => void
}

const COUNT_OPTIONS = [5, 10, 20, 30, 50]
const REFRESH_OPTIONS: { value: number; label: PlainMsgKey }[] = [
  { value: 15, label: msg('每 15 分钟') },
  { value: 30, label: msg('每 30 分钟') },
  { value: 60, label: msg('每小时') },
  { value: 180, label: msg('每 3 小时') },
  { value: 360, label: msg('每 6 小时') },
]

export function RssSettingsDialog({ widget, onSave, onClose }: RssSettingsDialogProps) {
  const t = useT()
  const [title, setTitle] = useState(widget.props.title)
  const [feedUrl, setFeedUrl] = useState(widget.props.feedUrl)
  const [maxItems, setMaxItems] = useState(widget.props.maxItems ?? 20)
  const [refreshMinutes, setRefreshMinutes] = useState(widget.props.refreshMinutes ?? 30)
  const [error, setError] = useState('')

  const save = async () => {
    const url = normalizeUrl(feedUrl)
    if (!url) {
      setError(t('订阅地址不是合法网址，需形如 https://example.com/feed'))
      return
    }
    // 换了订阅地址时，在点击里就申请新域名的权限（拒绝也能保存，组件里会再提示授权）
    if (url !== widget.props.feedUrl) await requestOriginPermission(url)
    onSave({ ...widget, props: { title: title.trim() || t('订阅'), feedUrl: url, maxItems, refreshMinutes } })
  }

  return (
    <Modal
      title={t('RSS 订阅设置')}
      onClose={onClose}
      width={460}
      footer={
        <>
          {error && <span className="footer-error">{error}</span>}
          <Button onClick={onClose}>{t('取消')}</Button>
          <Button variant="primary" onClick={() => void save()}>
            {t('保存')}
          </Button>
        </>
      }
    >
      <div className="form">
        <TextField label={t('标题')} value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
        <TextField
          label={t('订阅地址')}
          value={feedUrl}
          onChange={(e) => (setFeedUrl(e.target.value), setError(''))}
          placeholder="https://example.com/feed.xml"
          hint={t('RSS 或 Atom 的地址；修改后会请求访问该网站的权限')}
        />
        <div className="form-row">
          <SelectField label={t('显示条数')} value={maxItems} onChange={(e) => setMaxItems(Number(e.target.value))}>
            {COUNT_OPTIONS.map((n) => (
              <option key={n} value={n}>
                {t('{count} 条', { count: n })}
              </option>
            ))}
          </SelectField>
          <SelectField label={t('自动刷新')} value={refreshMinutes} onChange={(e) => setRefreshMinutes(Number(e.target.value))}>
            {REFRESH_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {t(o.label)}
              </option>
            ))}
          </SelectField>
        </div>
      </div>
    </Modal>
  )
}
