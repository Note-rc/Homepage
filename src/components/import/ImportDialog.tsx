import { useState } from 'react'
import { Button } from '@/components/basic/Button'
import { Modal } from '@/components/basic/Modal'
import { Rich } from '@/components/basic/Rich'
import { Tabs } from '@/components/basic/Tabs'
import { useT } from '@/i18n/react'
import { analyzeBookmarkTree } from '@/importers/analyze'
import { readChromeBookmarks } from '@/importers/bookmarks'
import type { ParseResult } from '@/importers/types'
import { AiAssistantPanel } from './AiAssistantPanel'
import { ImportPreview } from './ImportPreview'
import { PasteAnalyzer } from './PasteAnalyzer'

function BookmarksPanel({ onApplied }: { onApplied: () => void }) {
  const t = useT()
  const [result, setResult] = useState<ParseResult | null>(null)
  const [error, setError] = useState('')

  const read = async () => {
    setError('')
    try {
      if (typeof chrome === 'undefined' || !chrome.permissions) throw new Error(t('当前环境不是浏览器扩展'))
      const granted = await chrome.permissions.request({ permissions: ['bookmarks'] })
      if (!granted) {
        setError(t('需要「读取书签」权限才能直接导入；也可以在浏览器的书签管理器里导出 HTML 后，到「文件 / 粘贴」页签导入。'))
        return
      }
      const roots = await readChromeBookmarks()
      setResult(analyzeBookmarkTree(roots, 'chrome-bookmarks'))
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <div className="analyzer">
      <p className="muted">
        {t('直接读取当前浏览器的书签：每个根文件夹（书签栏、其他书签…）变成一个页面，子文件夹变成链接组。点击后浏览器会询问是否授予「读取书签」权限，只在你点击时申请。')}
      </p>
      <div>
        <Button variant="primary" onClick={() => void read()}>
          {t('读取浏览器书签')}
        </Button>
      </div>
      {error && (
        <div className="issues issues-error">
          <div>{error}</div>
        </div>
      )}
      {result && <ImportPreview result={result} onApplied={onApplied} />}
    </div>
  )
}

export interface ImportDialogProps {
  /**
   * onClose: 关闭回调
   */
  onClose: () => void
}

export function ImportDialog({ onClose }: ImportDialogProps) {
  const t = useT()
  const [tab, setTab] = useState('ai')

  return (
    <Modal title={t('导入数据')} onClose={onClose} width={760}>
      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { id: 'ai', label: t('AI 导入助手') },
          { id: 'file', label: t('文件 / 粘贴') },
          { id: 'bookmarks', label: t('浏览器书签') },
        ]}
      />
      {tab === 'ai' && (
        <>
          <p className="muted tab-intro">
            {t('适合 Homely 之外的各种来源，或想自己决定怎么整理：让 AI 按你选的方式转换成本插件的导入格式。Homely 的 Links JSON 也可以直接到「文件 / 粘贴」导入。')}
          </p>
          <AiAssistantPanel onApplied={onClose} />
        </>
      )}
      {tab === 'file' && (
        <>
          <p className="muted tab-intro">
            <Rich text={t('自动识别：Homely Links JSON、浏览器导出的书签 HTML、<code>homepage-import/v1</code> 文档，以及本插件的完整备份。')} />
          </p>
          <PasteAnalyzer onApplied={onClose} />
        </>
      )}
      {tab === 'bookmarks' && <BookmarksPanel onApplied={onClose} />}
    </Modal>
  )
}
