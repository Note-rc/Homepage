import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useT } from '@/i18n/react'
import { Icon } from './Icon'

export interface ModalProps {
  /**
   * title: 弹窗标题
   */
  title: ReactNode
  /**
   * onClose: 关闭回调（点击遮罩、右上角按钮、按 Esc 触发）
   */
  onClose: () => void
  /**
   * width: 弹窗宽度（px），默认 560
   */
  width?: number
  /**
   * footer: 底部操作区
   */
  footer?: ReactNode
  /**
   * children: 弹窗内容
   */
  children: ReactNode
  /**
   * position: 弹窗位置，center 居中 | top 靠上（搜索面板使用）
   */
  position?: 'center' | 'top'
  /**
   * hideHeader: 是否隐藏标题栏
   */
  hideHeader?: boolean
}

export function Modal({ title, onClose, width = 560, footer, children, position = 'center', hideHeader }: ModalProps) {
  const t = useT()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return createPortal(
    <div
      className={`modal-mask modal-${position}`}
      // 对话框通过 portal 渲染，但 React 事件仍会沿组件树冒泡给"打开它的组件"：
      // 不拦住的话，在对话框里按下鼠标会拖动后面的组件，右键会弹出后面组件的菜单
      onMouseDown={(e) => {
        e.stopPropagation()
        if (e.target === e.currentTarget) onClose()
      }}
      onTouchStart={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.stopPropagation()}
    >
      <div className="modal" style={{ width }} role="dialog" aria-modal="true">
        {!hideHeader && (
          <div className="modal-header">
            <h2>{title}</h2>
            <button className="modal-close" onClick={onClose} aria-label={t('关闭')}>
              <Icon name="close" size={16} />
            </button>
          </div>
        )}
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}
