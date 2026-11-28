import { useCallback, useEffect, useMemo, useState } from 'react'
import { livePages } from '@/lib/appData'
import { GRID_MARGIN, GRID_MAX_WIDTH } from '@/lib/layout'
import { toastUndoable } from '@/lib/undoToast'
import { widgetLabel } from '@/lib/widgets'
import { useAppStore } from '@/store/useAppStore'
import type { Page } from '@/types/data'
import { Button } from './basic/Button'
import { showContextMenu, type ContextMenuEntry } from './basic/ContextMenu'
import { TextField } from './basic/Field'
import { Icon } from './basic/Icon'
import { toast } from './basic/Toast'
import { GridStackBoard } from './boards/GridStackBoard'

export interface PageBoardProps {
  /**
   * page: 当前页面
   */
  page: Page
  /**
   * onAdd: 点击「添加组件」
   */
  onAdd: () => void
  /**
   * onImport: 点击「导入数据」
   */
  onImport: () => void
}

export function PageBoard({ page, onAdd, onImport }: PageBoardProps) {
  const editMode = useAppStore((s) => s.editMode)
  const setEditMode = useAppStore((s) => s.setEditMode)
  const layoutMode = useAppStore((s) => s.data.settings.layoutMode ?? 'flow')
  const updateSettings = useAppStore((s) => s.updateSettings)
  const mergeToGroup = useAppStore((s) => s.mergeToGroup)
  const addToGroup = useAppStore((s) => s.addToGroup)
  const moveWidgets = useAppStore((s) => s.moveWidgets)
  const removeWidgets = useAppStore((s) => s.removeWidgets)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [groupName, setGroupName] = useState('')

  const widgets = useMemo(() => page.widgets.filter((w) => !w.deleted), [page.widgets])
  // 离开编辑模式或切换页面时清空选择
  useEffect(() => setSelected(new Set()), [editMode, page.id])

  // 引用保持稳定，配合 WidgetFrame 的 memo，只有真正变化的组件才会重新渲染
  const toggleSelect = useCallback(
    (id: string) =>
      setSelected((prev) => {
        const next = new Set(prev)
        if (next.has(id)) next.delete(id)
        else next.add(id)
        return next
      }),
    [],
  )

  const clearSelection = () => setSelected(new Set())

  /** 选中栏在屏幕底部：它的按钮弹出的菜单横向对齐按钮，纵向贴着整个选中栏的上沿、向上展开，不盖住选中栏 */
  const openMenuAbove = (e: React.MouseEvent<HTMLElement>, entries: ContextMenuEntry[]) => {
    const button = e.currentTarget.getBoundingClientRect()
    const bar = (e.currentTarget.closest('.select-bar') ?? e.currentTarget).getBoundingClientRect()
    showContextMenu(
      { clientX: button.left, clientY: bar.top - 8, preventDefault: () => e.preventDefault(), stopPropagation: () => e.stopPropagation() },
      entries,
      { above: true },
    )
  }

  const onJoinGroup = (e: React.MouseEvent<HTMLElement>) => {
    const ids = [...selected]
    const groups = widgets.filter((w) => w.type === 'linkGroup')
    const entries: ContextMenuEntry[] = [{ type: 'header', label: '加入链接组' }]
    if (groups.length === 0) entries.push({ label: '当前页面还没有链接组', disabled: true, onSelect: () => {} })
    for (const group of groups) {
      const name = widgetLabel(group)
      entries.push({
        label: name,
        onSelect: () => {
          const { added, skipped } = addToGroup(page.id, group.id, ids)
          if (added === 0) return toast(`所选链接都已经在「${name}」里了`)
          toastUndoable(skipped > 0 ? `（另有 ${skipped} 个已在组里，已跳过）` : '')
          clearSelection()
        },
      })
    }
    openMenuAbove(e, entries)
  }

  const onMoveToPage = (e: React.MouseEvent<HTMLElement>) => {
    const ids = [...selected]
    // 页面列表在点击时才读取，不订阅它
    const others = livePages(useAppStore.getState().data).filter((p) => p.id !== page.id)
    const entries: ContextMenuEntry[] = [{ type: 'header', label: '移动到页面' }]
    if (others.length === 0) entries.push({ label: '没有其他页面', disabled: true, onSelect: () => {} })
    for (const target of others) {
      entries.push({
        label: target.title,
        onSelect: () => {
          if (moveWidgets(page.id, ids, target.id) === 0) return
          toastUndoable()
          clearSelection()
        },
      })
    }
    openMenuAbove(e, entries)
  }

  /** 空白处的右键菜单（组件自己的菜单会先处理并阻止冒泡到这里） */
  const onBoardContextMenu = (e: React.MouseEvent) => {
    if (e.defaultPrevented) return
    showContextMenu(e, [
      { label: '添加组件…', onSelect: onAdd },
      { label: '导入数据…', onSelect: onImport },
      { type: 'divider' },
      { label: editMode ? '完成布局调整' : '调整布局（拖动 / 自由缩放）', onSelect: () => setEditMode(!editMode) },
      { type: 'divider' },
      { type: 'header', label: '布局方式' },
      { label: '整齐排列（自动靠拢）', checked: layoutMode === 'flow', onSelect: () => updateSettings({ layoutMode: 'flow' }) },
      { label: '自由摆放（保留空隙）', checked: layoutMode === 'free', onSelect: () => updateSettings({ layoutMode: 'free' }) },
    ])
  }

  if (widgets.length === 0) {
    return (
      <div className="board-area" onContextMenu={onBoardContextMenu}>
        <div className="empty">
          <div className="empty-mark" aria-hidden="true">
            <Icon name="plus" size={22} />
          </div>
          <div className="empty-title">「{page.title}」还是空的</div>
          <div className="empty-desc">添加常用网站，或把 Homely、浏览器书签导入进来</div>
          <div className="empty-actions">
            <Button variant="primary" onClick={onAdd}>
              添加常用网站
            </Button>
            <Button onClick={onImport}>导入数据</Button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="board-area" onContextMenu={onBoardContextMenu}>
      {editMode && (
        <div className="edit-hint">
          <span className="edit-hint-title">
            <span className="edit-hint-dot" aria-hidden="true" />
            编辑布局
          </span>
          <span className="edit-hint-text">拖动调整位置 · 拖右下角缩放 · 点选单链接可批量合并、加入链接组、移动或删除 · 右键查看更多</span>
          <div className="segmented">
            <button type="button" className={layoutMode === 'flow' ? 'is-active' : ''} onClick={() => updateSettings({ layoutMode: 'flow' })}>
              整齐排列
            </button>
            <button type="button" className={layoutMode === 'free' ? 'is-active' : ''} onClick={() => updateSettings({ layoutMode: 'free' })}>
              自由摆放
            </button>
          </div>
          <Button variant="primary" size="sm" onClick={() => setEditMode(false)}>
            <Icon name="check" size={14} />
            完成
          </Button>
        </div>
      )}

      {/* gridstack 的 margin 是每个组件四周各留一份，所以看板比内容宽一个 GRID_MARGIN，两侧各 4px 留给组件的外边距 */}
      <div className={`board ${editMode ? 'board-edit' : ''}`} style={{ maxWidth: GRID_MAX_WIDTH + GRID_MARGIN }}>
        <GridStackBoard
          key={page.id}
          page={page}
          widgets={widgets}
          editMode={editMode}
          layoutMode={layoutMode}
          selected={selected}
          onToggleSelect={toggleSelect}
        />

        {editMode && selected.size >= 1 && (
          <div className="select-bar">
            <span>已选 {selected.size} 个单链接</span>
            {selected.size >= 2 && (
              <>
                <TextField value={groupName} onChange={(e) => setGroupName(e.target.value)} placeholder="新链接组名称" />
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    if (mergeToGroup(page.id, [...selected], groupName)) toastUndoable()
                    clearSelection()
                    setGroupName('')
                  }}
                >
                  合并为新链接组
                </Button>
              </>
            )}
            <Button size="sm" onClick={onJoinGroup}>
              加入已有链接组
            </Button>
            <Button size="sm" onClick={onMoveToPage}>
              移到页面
            </Button>
            <Button
              size="sm"
              variant="danger"
              onClick={() => {
                if (removeWidgets(page.id, [...selected])) toastUndoable()
                clearSelection()
              }}
            >
              删除
            </Button>
            <Button size="sm" onClick={clearSelection}>
              取消选择
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
