import { useState } from 'react'
import { Button } from '@/components/basic/Button'
import { CheckboxField, SelectField, TextField } from '@/components/basic/Field'
import { Modal } from '@/components/basic/Modal'
import { useT } from '@/i18n/react'
import { SEARCH_ENGINES } from '@/lib/engines'
import type { ClockWidget, SearchWidget, TodoWidget } from '@/types/data'

export interface WidgetSettingsDialogProps {
  /**
   * widget: 要设置的内置组件（时钟、待办、搜索框）
   */
  widget: ClockWidget | TodoWidget | SearchWidget
  /**
   * onSave: 保存回调，返回更新后的组件
   */
  onSave: (widget: ClockWidget | TodoWidget | SearchWidget) => void
  /**
   * onClose: 关闭回调
   */
  onClose: () => void
}

export function WidgetSettingsDialog({ widget, onSave, onClose }: WidgetSettingsDialogProps) {
  const t = useT()
  const [title, setTitle] = useState(widget.type === 'todo' ? widget.props.title : '')
  const [hour12, setHour12] = useState(widget.type === 'clock' ? !!widget.props.hour12 : false)
  const [showSeconds, setShowSeconds] = useState(widget.type === 'clock' ? !!widget.props.showSeconds : false)
  const [engine, setEngine] = useState(widget.type === 'search' ? widget.props.engine : 'google')

  const save = () => {
    if (widget.type === 'clock') onSave({ ...widget, props: { hour12, showSeconds } })
    else if (widget.type === 'todo') onSave({ ...widget, props: { ...widget.props, title: title.trim() || t('待办') } })
    else onSave({ ...widget, props: { engine } })
  }

  const titles = { clock: t('时钟设置'), todo: t('待办设置'), search: t('搜索框设置') }

  return (
    <Modal
      title={titles[widget.type]}
      onClose={onClose}
      width={420}
      footer={
        <>
          <Button onClick={onClose}>{t('取消')}</Button>
          <Button variant="primary" onClick={save}>
            {t('保存')}
          </Button>
        </>
      }
    >
      <div className="form">
        {widget.type === 'clock' && (
          <>
            <CheckboxField label={t('使用 12 小时制')} checked={hour12} onChange={(e) => setHour12(e.target.checked)} />
            <CheckboxField label={t('显示秒')} checked={showSeconds} onChange={(e) => setShowSeconds(e.target.checked)} />
          </>
        )}
        {widget.type === 'todo' && <TextField label={t('标题')} value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />}
        {widget.type === 'search' && (
          <SelectField label={t('搜索引擎')} value={engine} onChange={(e) => setEngine(e.target.value)}>
            {SEARCH_ENGINES.map((e) => (
              <option key={e.id} value={e.id}>
                {e.label}
              </option>
            ))}
          </SelectField>
        )}
      </div>
    </Modal>
  )
}
