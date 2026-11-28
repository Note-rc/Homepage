import { useState } from 'react'
import { livePages } from '@/lib/appData'
import { useT } from '@/i18n/react'
import { useAppStore } from '@/store/useAppStore'
import { Button } from './basic/Button'
import { showContextMenu, type ContextMenuEntry } from './basic/ContextMenu'
import { DropdownMenu } from './basic/DropdownMenu'
import { Icon } from './basic/Icon'
import { PageNameDialog } from './PageNameDialog'
import { SyncBadge } from './sync/SyncBadge'

export interface TopBarProps {
  /**
   * onSearch: 打开搜索面板
   */
  onSearch: () => void
  /**
   * onAdd: 打开「添加组件」面板
   */
  onAdd: () => void
  /**
   * onImport: 打开导入对话框
   */
  onImport: () => void
  /**
   * onExport: 打开导出对话框
   */
  onExport: () => void
  /**
   * onSettings: 打开设置对话框
   */
  onSettings: () => void
}

type PageDialog = 'add' | 'rename' | null

export function TopBar({ onSearch, onAdd, onImport, onExport, onSettings }: TopBarProps) {
  const t = useT()
  const data = useAppStore((s) => s.data)
  const activePageId = useAppStore((s) => s.activePageId)
  const editMode = useAppStore((s) => s.editMode)
  const setActivePage = useAppStore((s) => s.setActivePage)
  const setEditMode = useAppStore((s) => s.setEditMode)
  const addPage = useAppStore((s) => s.addPage)
  const renamePage = useAppStore((s) => s.renamePage)
  const deletePage = useAppStore((s) => s.deletePage)
  const movePage = useAppStore((s) => s.movePage)
  const [dialog, setDialog] = useState<PageDialog>(null)

  const pages = livePages(data)
  const active = pages.find((p) => p.id === activePageId)
  const requestDelete = (id: string, title: string) => {
    if (pages.length <= 1) return window.alert(t('至少需要保留一个页面'))
    if (window.confirm(t('删除页面「{title}」及其全部内容吗？', { title }))) deletePage(id)
  }
  /** 页面标签的右键菜单：先切到该页面，再操作 */
  const pageMenu = (pageId: string, title: string, index: number): ContextMenuEntry[] => [
    {
      label: t('重命名…'),
      onSelect: () => {
        setActivePage(pageId)
        setDialog('rename')
      },
    },
    { label: t('左移'), disabled: index === 0, onSelect: () => movePage(pageId, -1) },
    { label: t('右移'), disabled: index === pages.length - 1, onSelect: () => movePage(pageId, 1) },
    { type: 'divider' },
    { label: t('新建页面…'), onSelect: () => setDialog('add') },
    { label: t('删除此页面'), danger: true, onSelect: () => requestDelete(pageId, title) },
  ]
  const isMac = typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform)

  return (
    <header className="topbar">
      <nav className="page-tabs" aria-label={t('页面')}>
        {pages.map((page, index) => (
          <button
            key={page.id}
            onContextMenu={(e) => showContextMenu(e, pageMenu(page.id, page.title, index))}
            className={`page-tab ${page.id === activePageId ? 'page-tab-active' : ''}`}
            onClick={() => setActivePage(page.id)}
          >
            {page.title}
          </button>
        ))}
        <button className="page-tab page-tab-add" onClick={() => setDialog('add')} title={t('新建页面')} aria-label={t('新建页面')}>
          <Icon name="plus" size={15} />
        </button>
        {editMode && active && (
          <DropdownMenu
            align="left"
            trigger={
              <>
                {t('页面操作')} <Icon name="chevron-down" size={13} />
              </>
            }
            items={[
              { label: t('重命名'), onSelect: () => setDialog('rename') },
              { label: t('左移'), onSelect: () => movePage(active.id, -1) },
              { label: t('右移'), onSelect: () => movePage(active.id, 1) },
              {
                label: t('删除此页面'),
                danger: true,
                divider: true,
                onSelect: () => requestDelete(active.id, active.title),
              },
            ]}
          />
        )}
      </nav>

      <div className="topbar-actions">
        <SyncBadge onClick={onSettings} />
        <Button variant="ghost" size="sm" className="topbar-search" onClick={onSearch} title={t('搜索链接')}>
          <Icon name="search" size={14} />
          {t('搜索')} <kbd>{isMac ? '⌘' : 'Ctrl'} K</kbd>
        </Button>
        <Button variant="ghost" size="sm" onClick={onAdd}>
          <Icon name="plus" size={14} />
          {t('添加')}
        </Button>
        <Button variant={editMode ? 'primary' : 'ghost'} size="sm" onClick={() => setEditMode(!editMode)}>
          <Icon name={editMode ? 'check' : 'pencil'} size={14} />
          {editMode ? t('完成') : t('编辑')}
        </Button>
        <DropdownMenu
          title={t('更多')}
          trigger={
            <>
              {t('更多')} <Icon name="chevron-down" size={13} />
            </>
          }
          items={[
            { label: t('导入数据'), onSelect: onImport },
            { label: t('导出数据'), onSelect: onExport },
            { label: t('设置'), onSelect: onSettings, divider: true },
          ]}
        />
      </div>

      {dialog === 'add' && (
        <PageNameDialog
          title={t('新建页面')}
          onClose={() => setDialog(null)}
          onSubmit={(name) => {
            addPage(name)
            setDialog(null)
          }}
        />
      )}
      {dialog === 'rename' && active && (
        <PageNameDialog
          title={t('重命名页面')}
          initial={active.title}
          onClose={() => setDialog(null)}
          onSubmit={(name) => {
            renamePage(active.id, name)
            setDialog(null)
          }}
        />
      )}
    </header>
  )
}
