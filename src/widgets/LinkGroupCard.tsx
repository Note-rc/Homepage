import { useState } from 'react'
import { showContextMenu } from '@/components/basic/ContextMenu'
import { Icon } from '@/components/basic/Icon'
import { toast } from '@/components/basic/Toast'
import { LinkIcon } from '@/components/LinkIcon'
import { useT } from '@/i18n/react'
import { resolveColor } from '@/lib/colors'
import { copyText, openUrl } from '@/lib/navigate'
import { toastUndoable } from '@/lib/undoToast'
import { useAppStore } from '@/store/useAppStore'
import type { LinkGroupWidget, LinkItem } from '@/types/data'

interface LinkRowProps {
  /**
   * link: 链接数据
   */
  link: LinkItem
  /**
   * editMode: 编辑模式下点击不跳转
   */
  editMode: boolean
  /**
   * onEditGroup: 打开所属链接组的编辑对话框
   */
  onEditGroup: () => void
  /**
   * onMoveOut: 把这条链接从链接组里取出来，变回页面上的单链接
   */
  onMoveOut: () => void
  /**
   * onDelete: 删除这条链接（可撤销）
   */
  onDelete: () => void
}

function LinkRow({ link, editMode, onEditGroup, onMoveOut, onDelete }: LinkRowProps) {
  const t = useT()
  const accent = resolveColor(link.color)
  return (
    <a
      onContextMenu={(e) =>
        showContextMenu(e, [
          { label: t('打开'), onSelect: () => openUrl(link.url, !!link.openInNewTab) },
          { label: t('在新标签页打开'), onSelect: () => openUrl(link.url, true) },
          { label: t('复制链接'), onSelect: async () => toast((await copyText(link.url)) ? t('已复制链接') : t('复制失败'), 'info') },
          { type: 'divider' },
          { label: t('编辑所属链接组…'), onSelect: onEditGroup },
          { label: t('移出为单链接'), onSelect: onMoveOut },
          { label: t('删除此链接'), danger: true, onSelect: onDelete },
        ])
      }
      className="group-link"
      href={link.url}
      target={link.openInNewTab ? '_blank' : undefined}
      rel={link.openInNewTab ? 'noopener noreferrer' : undefined}
      title={link.url}
      draggable={false}
      onClick={(e) => editMode && e.preventDefault()}
    >
      <LinkIcon icon={link.icon} url={link.url} title={link.title} size={22} />
      <span className="group-link-title">{link.title}</span>
      {accent && <span className="group-link-dot" style={{ background: accent }} />}
    </a>
  )
}

export interface LinkGroupCardProps {
  /**
   * widget: 链接组组件数据
   */
  widget: LinkGroupWidget
  /**
   * pageId: 所在页面 id
   */
  pageId: string
  /**
   * onEdit: 打开链接组编辑对话框
   */
  onEdit: () => void
  /**
   * editMode: 编辑模式下点击链接不跳转
   */
  editMode: boolean
}

export function LinkGroupCard({ widget, pageId, onEdit, editMode }: LinkGroupCardProps) {
  const removeNode = useAppStore((s) => s.removeNode)
  const moveNodeOut = useAppStore((s) => s.moveNodeOut)
  const [openFolders, setOpenFolders] = useState<Set<string>>(new Set())
  const toggle = (id: string) =>
    setOpenFolders((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  /** 一条链接的右键菜单需要的回调；删除和移出都可以撤销 */
  const rowActions = (nodeId: string) => ({
    onEditGroup: onEdit,
    onMoveOut: () => {
      if (moveNodeOut(pageId, widget.id, nodeId)) toastUndoable()
    },
    onDelete: () => {
      if (removeNode(pageId, widget.id, nodeId)) toastUndoable()
    },
  })

  return (
    <div className="group">
      <div className="group-title">{widget.props.title}</div>
      <div className="group-body no-drag-scroll">
        {widget.props.items.map((node) => {
          if (node.type === 'link') return <LinkRow key={node.id} link={node} editMode={editMode} {...rowActions(node.id)} />
          if (node.type === 'heading') {
            return (
              <div key={node.id} className="group-heading">
                {node.title}
              </div>
            )
          }
          const open = openFolders.has(node.id)
          return (
            <div key={node.id} className="group-folder">
              <button type="button" className="group-folder-head" onClick={() => toggle(node.id)} aria-expanded={open}>
                <span className={`caret ${open ? 'caret-open' : ''}`}>
                  <Icon name="chevron-right" size={14} />
                </span>
                <span className="group-link-title">{node.title}</span>
                <span className="group-folder-count">{node.children.filter((c) => c.type === 'link').length}</span>
              </button>
              {open && (
                <div className="group-folder-body">
                  {node.children.map((child) =>
                    child.type === 'link' ? (
                      <LinkRow key={child.id} link={child} editMode={editMode} {...rowActions(child.id)} />
                    ) : (
                      <div key={child.id} className="group-heading">
                        {child.title}
                      </div>
                    ),
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
