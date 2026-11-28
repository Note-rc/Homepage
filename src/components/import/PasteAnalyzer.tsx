import { useMemo, useRef, useState } from 'react'
import { Button } from '@/components/basic/Button'
import { TextArea } from '@/components/basic/Field'
import { Rich } from '@/components/basic/Rich'
import { toast } from '@/components/basic/Toast'
import { msg } from '@/i18n'
import { useT } from '@/i18n/react'
import { analyzeInput } from '@/importers/analyze'
import type { InputFormat } from '@/importers/types'
import { useAppStore } from '@/store/useAppStore'
import { ImportPreview } from './ImportPreview'

const FORMAT_LABELS = {
  'import-doc': msg('homepage-import/v1 文档'),
  homely: msg('Homely Links JSON'),
  netscape: msg('浏览器书签 HTML'),
  'app-backup': msg('本应用的完整备份'),
  unknown: msg('未知格式'),
} satisfies Record<InputFormat, string>

export interface PasteAnalyzerProps {
  /**
   * aiMode: 是否来自 AI 助手（影响文案，并在有问题时提供「复制错误信息给 AI」）
   */
  aiMode?: boolean
  /**
   * placeholder: 文本框占位文字
   */
  placeholder?: string
  /**
   * onApplied: 导入或恢复完成后的回调
   */
  onApplied: () => void
}

export function PasteAnalyzer({ aiMode, placeholder, onApplied }: PasteAnalyzerProps) {
  const t = useT()
  const replaceData = useAppStore((s) => s.replaceData)
  const [text, setText] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const analysis = useMemo(() => (text.trim() ? analyzeInput(text) : null), [text])

  const onFile = async (file: File | undefined) => {
    if (!file) return
    try {
      setText(await file.text())
    } catch {
      toast(t('读取文件失败'), 'error')
    }
    if (fileRef.current) fileRef.current.value = ''
  }

  return (
    <div className="analyzer">
      <TextArea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder ?? t('粘贴 JSON 或书签 HTML，也可以选择文件')}
        rows={7}
        spellCheck={false}
      />
      <div className="analyzer-bar">
        <input ref={fileRef} type="file" accept=".json,.html,.htm,.txt" hidden onChange={(e) => void onFile(e.target.files?.[0])} />
        <Button size="sm" onClick={() => fileRef.current?.click()}>
          {t('选择文件')}
        </Button>
        {text && (
          <Button size="sm" variant="ghost" onClick={() => setText('')}>
            {t('清空')}
          </Button>
        )}
        {analysis && analysis.format !== 'unknown' && <span className="muted">{t('识别为：{format}', { format: t(FORMAT_LABELS[analysis.format]) })}</span>}
      </div>

      {analysis?.fatal && (
        <div className="issues issues-error">
          <div className="issues-title">{t('无法解析')}</div>
          <div>{analysis.fatal}</div>
        </div>
      )}

      {analysis?.format === 'app-backup' && analysis.backup && (
        <div className="preview">
          <div className="preview-summary">
            <Rich
              text={t('这是一份完整备份，包含 <b>{count}</b> 个页面。恢复会<b>覆盖当前所有数据</b>。', {
                count: analysis.backup.pages.filter((p) => !p.deleted).length,
              })}
            />
          </div>
          <div className="form-actions">
            <Button
              variant="danger"
              onClick={() => {
                if (!window.confirm(t('恢复备份会覆盖当前所有页面和设置，确定继续吗？'))) return
                replaceData(analysis.backup!)
                toast(t('已恢复备份'))
                onApplied()
              }}
            >
              {t('恢复备份')}
            </Button>
          </div>
        </div>
      )}

      {analysis?.result && <ImportPreview result={analysis.result} aiMode={aiMode} onApplied={onApplied} />}
    </div>
  )
}
