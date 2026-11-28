import { memo, useState } from 'react'
import { showContextMenu, type ContextMenuEntry } from '@/components/basic/ContextMenu'
import { Icon } from '@/components/basic/Icon'
import { Modal } from '@/components/basic/Modal'
import { toast } from '@/components/basic/Toast'
import { GroupEditorDialog } from '@/components/GroupEditorDialog'
import { useT } from '@/i18n/react'
import { LinkForm } from '@/components/LinkForm'
import { livePages } from '@/lib/appData'
import { justDragged } from '@/lib/dragGuard'
import { SIZE_PRESETS, defaultSize, linkSizeOf, sizePresetLabel } from '@/lib/layout'
import { copyText, openUrl } from '@/lib/navigate'
import { toastUndoable } from '@/lib/undoToast'
import { openMeteoPageUrl } from '@/lib/weather'
import { requestWidgetRefresh } from '@/lib/widgetEvents'
import { widgetLabel } from '@/lib/widgets'
import { useAppStore } from '@/store/useAppStore'
import type { Widget } from '@/types/data'
import { ClockWidget } from './ClockWidget'
import { LinkGroupCard } from './LinkGroupCard'
import { LinkTile } from './LinkTile'
import { RssSettingsDialog } from './RssSettingsDialog'
import { RssWidget } from './RssWidget'
import { SearchWidget } from './SearchWidget'
import { TodoWidget } from './TodoWidget'
import { WeatherSettingsDialog } from './WeatherSettingsDialog'
import { WeatherWidget } from './WeatherWidget'
import { WidgetSettingsDialog } from './WidgetSettingsDialog'

export interface WidgetFrameProps {
  /**
   * widget: 要渲染的组件
   */
  widget: Widget
  /**
   * pageId: 组件所在页面 id
   */
  pageId: string
  /**
   * editMode: 是否处于编辑模式（显示工具栏、禁止点击跳转）
   */
  editMode: boolean
  /**
   * selected: 是否被选中（用于多选合并为链接组）
   */
  selected: boolean
  /**
   * onToggleSelect: 切换选中状态
   */
  onToggleSelect: (id: string) => void
}

function WidgetFrameImpl({ widget, pageId, editMode, selected, onToggleSelect }: WidgetFrameProps) {
  const t = useT()
  const updateWidget = useAppStore((s) => s.updateWidget)
  const removeWidgets = useAppStore((s) => s.removeWidgets)
  const moveWidget = useAppStore((s) => s.moveWidget)
  const explodeGroup = useAppStore((s) => s.explodeGroup)
  const addToGroup = useAppStore((s) => s.addToGroup)
  const resizeWidget = useAppStore((s) => s.resizeWidget)
  const setEditMode = useAppStore((s) => s.setEditMode)
  const [dialog, setDialog] = useState(false)

  // 删除、展开等操作不再弹确认框：直接执行，并给出「撤销」入口（也可以按 Cmd/Ctrl+Z）
  const requestRemove = () => {
    if (removeWidgets(pageId, [widget.id])) toastUndoable()
  }
  const requestExplode = () => {
    if (explodeGroup(pageId, widget.id)) toastUndoable()
  }
  const joinGroup = (groupId: string, groupTitle: string) => {
    const { added } = addToGroup(pageId, groupId, [widget.id])
    if (added > 0) toastUndoable()
    else toast(t('「{title}」里已经有这个链接了', { title: groupTitle }), 'info')
  }

  /** 右键菜单：按组件类型给出打开、编辑、大小、布局、删除 */
  const buildMenu = (): ContextMenuEntry[] => {
    const entries: ContextMenuEntry[] = []

    if (widget.type === 'link') {
      const { url, openInNewTab } = widget.props
      entries.push(
        { label: t('打开'), onSelect: () => openUrl(url, !!openInNewTab) },
        { label: t('在新标签页打开'), onSelect: () => openUrl(url, true) },
        {
          label: t('复制链接'),
          onSelect: async () => toast((await copyText(url)) ? t('已复制链接') : t('复制失败'), 'info'),
        },
        { type: 'divider' },
      )
    }

    entries.push({ label: widget.type === 'link' || widget.type === 'linkGroup' ? t('编辑…') : t('设置…'), onSelect: () => setDialog(true) })
    if (widget.type === 'linkGroup') entries.push({ label: t('展开为单链接'), onSelect: requestExplode })
    if (widget.type === 'link') {
      // 菜单打开时才读取链接组列表：订阅整个页面会让每个组件在任何数据变化时都重新渲染
      const groups = (useAppStore.getState().data.pages.find((p) => p.id === pageId)?.widgets ?? []).filter(
        (w) => !w.deleted && w.type === 'linkGroup',
      )
      if (groups.length > 0) {
        entries.push({ type: 'divider' }, { type: 'header', label: t('加入链接组') })
        for (const group of groups) {
          const name = widgetLabel(group)
          entries.push({ label: name, onSelect: () => joinGroup(group.id, name) })
        }
      }
    }
    if (widget.type === 'rss') entries.push({ label: t('立即刷新'), onSelect: () => requestWidgetRefresh(widget.id) })
    if (widget.type === 'weather') {
      const loc = widget.props.location
      entries.push(
        {
          label: t('在 Open-Meteo 打开'),
          onSelect: () => {
            // 设置里有手动城市就用它；否则打开官网首页（运行中的定位结果在组件内部）
            openUrl(loc ? openMeteoPageUrl(loc.latitude, loc.longitude) : 'https://open-meteo.com/', true)
          },
        },
        { label: widget.props.location ? t('立即刷新') : t('重新定位并刷新'), onSelect: () => requestWidgetRefresh(widget.id) },
      )
    }
    if (widget.type === 'todo' && widget.props.items.some((i) => i.done)) {
      entries.push({
        label: t('清除已完成'),
        onSelect: () =>
          updateWidget(pageId, widget.id, (w) => (w.type === 'todo' ? { ...w, props: { ...w.props, items: w.props.items.filter((i) => !i.done) } } : w)),
      })
    }

    entries.push({ type: 'divider' }, { type: 'header', label: t('大小') })
    for (const preset of SIZE_PRESETS[widget.type]) {
      entries.push({
        label: sizePresetLabel(preset, t),
        checked: preset.w === widget.layout.w && preset.h === widget.layout.h,
        onSelect: () => resizeWidget(pageId, widget.id, preset),
      })
    }

    // 页面列表在打开菜单时才读取：订阅整个页面列表会让每个组件在任何数据变化时都重新渲染
    const otherPages = livePages(useAppStore.getState().data).filter((p) => p.id !== pageId)
    if (otherPages.length > 0) {
      entries.push({ type: 'divider' }, { type: 'header', label: t('移动到页面') })
      for (const target of otherPages) {
        entries.push({
          label: target.title,
          onSelect: () => {
            if (moveWidget(pageId, widget.id, target.id)) toastUndoable()
          },
        })
      }
    }

    entries.push(
      { type: 'divider' },
      { label: editMode ? t('完成布局调整') : t('调整布局（拖动 / 自由缩放）'), onSelect: () => setEditMode(!editMode) },
      { label: t('删除'), danger: true, onSelect: requestRemove },
    )
    return entries
  }

  let content
  switch (widget.type) {
    case 'link':
      content = <LinkTile widget={widget} editMode={editMode} />
      break
    case 'linkGroup':
      content = <LinkGroupCard widget={widget} pageId={pageId} editMode={editMode} onEdit={() => setDialog(true)} />
      break
    case 'clock':
      content = <ClockWidget widget={widget} />
      break
    case 'todo':
      content = <TodoWidget widget={widget} pageId={pageId} />
      break
    case 'search':
      content = <SearchWidget widget={widget} pageId={pageId} />
      break
    case 'rss':
      content = <RssWidget widget={widget} editMode={editMode} />
      break
    case 'weather':
      content = <WeatherWidget widget={widget} editMode={editMode} />
      break
  }

  return (
    <div
      className={`widget widget-${widget.type} ${editMode ? 'is-edit' : ''} ${selected ? 'is-selected' : ''}`}
      onContextMenu={(e) => {
        // 编辑对话框是 portal，事件会冒泡回来，只处理发生在组件自身 DOM 里的右键
        if (e.currentTarget.contains(e.target as Node)) showContextMenu(e, buildMenu())
      }}
      onClickCapture={(e) => {
        if (!e.currentTarget.contains(e.target as Node)) return
        // 刚拖动完，松手瞬间的 click 不是用户想要的点击
        if (justDragged()) {
          e.preventDefault()
          e.stopPropagation()
          return
        }
        // 编辑模式下，点击单链接磁贴用来选中
        if (editMode && widget.type === 'link' && !(e.target as HTMLElement).closest('.widget-tools')) {
          onToggleSelect(widget.id)
        }
      }}
    >
      {content}
      {editMode && (
        <div className="widget-tools no-drag">
          {widget.type === 'linkGroup' && (
            <button type="button" title={t('展开为单链接')} aria-label={t('展开为单链接')} onClick={requestExplode}>
              <Icon name="expand" size={13} />
            </button>
          )}
          <button type="button" title={t('编辑')} aria-label={t('编辑')} onClick={() => setDialog(true)}>
            <Icon name="pencil" size={13} />
          </button>
          <button type="button" title={t('删除')} aria-label={t('删除')} className="widget-tool-danger" onClick={requestRemove}>
            <Icon name="close" size={14} />
          </button>
        </div>
      )}
      {editMode && widget.type === 'link' && selected && (
        <div className="widget-check">
          <Icon name="check" size={12} strokeWidth={3} />
        </div>
      )}

      {dialog && widget.type === 'link' && (
        <Modal title={t('编辑链接')} onClose={() => setDialog(false)} width={480}>
          <LinkForm
            initial={widget.props}
            allowSize
            initialSize={linkSizeOf(widget.layout)}
            onCancel={() => setDialog(false)}
            onSubmit={(props, size) => {
              updateWidget(pageId, widget.id, (w) => (w.type === 'link' ? { ...w, props } : w))
              resizeWidget(pageId, widget.id, defaultSize('link', { size }))
              setDialog(false)
            }}
          />
        </Modal>
      )}
      {dialog && widget.type === 'linkGroup' && (
        <GroupEditorDialog
          initial={widget.props}
          onClose={() => setDialog(false)}
          onSave={(props) => {
            updateWidget(pageId, widget.id, (w) => (w.type === 'linkGroup' ? { ...w, props } : w))
            setDialog(false)
          }}
        />
      )}
      {dialog && (widget.type === 'clock' || widget.type === 'todo' || widget.type === 'search') && (
        <WidgetSettingsDialog
          widget={widget}
          onClose={() => setDialog(false)}
          onSave={(next) => {
            updateWidget(pageId, widget.id, () => next)
            setDialog(false)
          }}
        />
      )}
      {dialog && widget.type === 'rss' && (
        <RssSettingsDialog
          widget={widget}
          onClose={() => setDialog(false)}
          onSave={(next) => {
            updateWidget(pageId, widget.id, () => next)
            setDialog(false)
          }}
        />
      )}
      {dialog && widget.type === 'weather' && (
        <WeatherSettingsDialog
          widget={widget}
          onClose={() => setDialog(false)}
          onSave={(next) => {
            updateWidget(pageId, widget.id, () => next)
            setDialog(false)
          }}
        />
      )}
    </div>
  )
}

/** 拖动时 PageBoard 不会重渲染，落下后也只有位置 / 内容变了的组件需要更新 */
export const WidgetFrame = memo(WidgetFrameImpl)
