import { useState } from 'react'
import { useT } from '@/i18n/react'
import { Button } from './basic/Button'
import { TextField } from './basic/Field'
import { Modal } from './basic/Modal'

export interface PageNameDialogProps {
  /**
   * title: 弹窗标题
   */
  title: string
  /**
   * initial: 初始页面名称
   */
  initial?: string
  /**
   * onSubmit: 提交回调，名称已去除首尾空格且非空
   */
  onSubmit: (name: string) => void
  /**
   * onClose: 关闭回调
   */
  onClose: () => void
}

export function PageNameDialog({ title, initial = '', onSubmit, onClose }: PageNameDialogProps) {
  const t = useT()
  const [name, setName] = useState(initial)
  const submit = () => name.trim() && onSubmit(name.trim())

  return (
    <Modal
      title={title}
      onClose={onClose}
      width={400}
      footer={
        <>
          <Button onClick={onClose}>{t('取消')}</Button>
          <Button variant="primary" disabled={!name.trim()} onClick={submit}>
            {t('确定')}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <TextField label={t('页面名称')} value={name} onChange={(e) => setName(e.target.value)} autoFocus maxLength={30} />
      </form>
    </Modal>
  )
}
