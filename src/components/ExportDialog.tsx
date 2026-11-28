import { exportBackup, exportFilename, exportImportDocument, exportNetscapeHtml, downloadText } from '@/exporters'
import { useAppStore } from '@/store/useAppStore'
import { Button } from './basic/Button'
import { Modal } from './basic/Modal'
import { toast } from './basic/Toast'

export interface ExportDialogProps {
  /**
   * onClose: 关闭回调
   */
  onClose: () => void
}

export function ExportDialog({ onClose }: ExportDialogProps) {
  const data = useAppStore((s) => s.data)

  const copyAiDoc = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(exportImportDocument(data), null, 2))
      toast('已复制，可以连同整理需求一起发给 AI')
    } catch {
      toast('复制失败', 'error')
    }
  }

  return (
    <Modal title="导出数据" onClose={onClose} width={560}>
      <div className="export-list">
        <div className="export-item">
          <div>
            <strong>完整备份（JSON）</strong>
            <p className="muted">包含全部页面、组件位置和设置，用于恢复数据。背景图片和同步凭据不会导出。</p>
          </div>
          <Button
            variant="primary"
            onClick={() => {
              downloadText(exportFilename('homepage-backup', 'json'), exportBackup(data))
              toast('已导出完整备份')
            }}
          >
            下载
          </Button>
        </div>
        <div className="export-item">
          <div>
            <strong>AI 友好格式（JSON）</strong>
            <p className="muted">
              <code>homepage-import/v1</code> 文档，没有坐标和 id。可以交给 AI 重新整理后，再通过「导入数据」导回。
            </p>
          </div>
          <div className="export-actions">
            <Button onClick={() => void copyAiDoc()}>复制</Button>
            <Button
              onClick={() => {
                downloadText(exportFilename('homepage-ai', 'json'), JSON.stringify(exportImportDocument(data), null, 2))
                toast('已导出')
              }}
            >
              下载
            </Button>
          </div>
        </div>
        <div className="export-item">
          <div>
            <strong>书签 HTML</strong>
            <p className="muted">Netscape 格式，页面变文件夹，链接组变子文件夹，可导入到任何浏览器。</p>
          </div>
          <Button
            onClick={() => {
              downloadText(exportFilename('homepage-bookmarks', 'html'), exportNetscapeHtml(data), 'text/html')
              toast('已导出书签 HTML')
            }}
          >
            下载
          </Button>
        </div>
      </div>
    </Modal>
  )
}
