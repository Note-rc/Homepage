import { exportBackup, exportFilename, exportImportDocument, exportNetscapeHtml, downloadText } from '@/exporters'
import { useT } from '@/i18n/react'
import { useAppStore } from '@/store/useAppStore'
import { Button } from './basic/Button'
import { Modal } from './basic/Modal'
import { Rich } from './basic/Rich'
import { toast } from './basic/Toast'

export interface ExportDialogProps {
  /**
   * onClose: 关闭回调
   */
  onClose: () => void
}

export function ExportDialog({ onClose }: ExportDialogProps) {
  const t = useT()
  const data = useAppStore((s) => s.data)

  const copyAiDoc = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(exportImportDocument(data), null, 2))
      toast(t('已复制，可以连同整理需求一起发给 AI'))
    } catch {
      toast(t('复制失败'), 'error')
    }
  }

  return (
    <Modal title={t('导出数据')} onClose={onClose} width={560}>
      <div className="export-list">
        <div className="export-item">
          <div>
            <strong>{t('完整备份（JSON）')}</strong>
            <p className="muted">{t('包含全部页面、组件位置和设置，用于恢复数据。背景图片和同步凭据不会导出。')}</p>
          </div>
          <Button
            variant="primary"
            onClick={() => {
              downloadText(exportFilename('homepage-backup', 'json'), exportBackup(data))
              toast(t('已导出完整备份'))
            }}
          >
            {t('下载')}
          </Button>
        </div>
        <div className="export-item">
          <div>
            <strong>{t('AI 友好格式（JSON）')}</strong>
            <p className="muted">
              <Rich text={t('<code>homepage-import/v1</code> 文档，没有坐标和 id。可以交给 AI 重新整理后，再通过「导入数据」导回。')} />
            </p>
          </div>
          <div className="export-actions">
            <Button onClick={() => void copyAiDoc()}>{t('复制')}</Button>
            <Button
              onClick={() => {
                downloadText(exportFilename('homepage-ai', 'json'), JSON.stringify(exportImportDocument(data), null, 2))
                toast(t('已导出'))
              }}
            >
              {t('下载')}
            </Button>
          </div>
        </div>
        <div className="export-item">
          <div>
            <strong>{t('书签 HTML')}</strong>
            <p className="muted">{t('Netscape 格式，页面变文件夹，链接组变子文件夹，可导入到任何浏览器。')}</p>
          </div>
          <Button
            onClick={() => {
              downloadText(exportFilename('homepage-bookmarks', 'html'), exportNetscapeHtml(data), 'text/html')
              toast(t('已导出书签 HTML'))
            }}
          >
            {t('下载')}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
