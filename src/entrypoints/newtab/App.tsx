import { useEffect, useState } from 'react'
import { ContextMenuHost } from '@/components/basic/ContextMenu'
import { Toaster } from '@/components/basic/Toast'
import { AddWidgetDialog } from '@/components/AddWidgetDialog'
import { ExportDialog } from '@/components/ExportDialog'
import { PageBoard } from '@/components/PageBoard'
import { SearchPalette } from '@/components/SearchPalette'
import { SettingsDialog } from '@/components/SettingsDialog'
import { TopBar } from '@/components/TopBar'
import { ImportDialog } from '@/components/import/ImportDialog'
import { useBackgroundStyle, useTheme } from '@/hooks/useAppearance'
import { useFileSync } from '@/hooks/useFileSync'
import { useUndoShortcut } from '@/hooks/useUndoShortcut'
import { useT } from '@/i18n/react'
import { flushPendingSave, selectActivePage, useAppStore } from '@/store/useAppStore'

type DialogName = 'search' | 'add' | 'import' | 'export' | 'settings' | null

export default function App() {
  const t = useT()
  const ready = useAppStore((s) => s.ready)
  const init = useAppStore((s) => s.init)
  const settings = useAppStore((s) => s.data.settings)
  const page = useAppStore(selectActivePage)
  const [dialog, setDialog] = useState<DialogName>(null)

  useEffect(() => {
    void init()
  }, [init])

  // 标签页标题跟随界面语言
  useEffect(() => {
    document.title = t('新标签页')
  }, [t])

  useTheme(settings.theme)
  const backgroundStyle = useBackgroundStyle(settings.background)
  useFileSync(ready)
  useUndoShortcut()

  // 页面关闭或切走前把防抖中的修改立刻写盘
  useEffect(() => {
    const flush = () => void flushPendingSave()
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', flush)
    return () => {
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', flush)
    }
  }, [])

  // Cmd/Ctrl + K 打开搜索面板
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setDialog((d) => (d === 'search' ? null : 'search'))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  if (!ready || !page) return <div className="app" style={backgroundStyle} />

  const close = () => setDialog(null)

  return (
    <div className="app" style={backgroundStyle}>
      <TopBar
        onSearch={() => setDialog('search')}
        onAdd={() => setDialog('add')}
        onImport={() => setDialog('import')}
        onExport={() => setDialog('export')}
        onSettings={() => setDialog('settings')}
      />
      <main className="main">
        <PageBoard page={page} onAdd={() => setDialog('add')} onImport={() => setDialog('import')} />
      </main>

      {dialog === 'search' && <SearchPalette onClose={close} />}
      {dialog === 'add' && <AddWidgetDialog page={page} onClose={close} />}
      {dialog === 'import' && <ImportDialog onClose={close} />}
      {dialog === 'export' && <ExportDialog onClose={close} />}
      {dialog === 'settings' && <SettingsDialog onClose={close} />}
      <ContextMenuHost />
      <Toaster />
    </div>
  )
}
