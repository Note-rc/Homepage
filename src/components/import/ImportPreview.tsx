import { useState } from 'react'
import { Button } from '@/components/basic/Button'
import { CheckboxField } from '@/components/basic/Field'
import { toast } from '@/components/basic/Toast'
import type { ImportMode } from '@/importers/apply'
import { formatIssuesForAi } from '@/importers/analyze'
import { buildFixPrompt } from '@/importers/prompt'
import type { ParseResult } from '@/importers/types'
import { useAppStore } from '@/store/useAppStore'
import type { ImportWidget } from '@/types/import'

function widgetLabel(widget: ImportWidget): string {
  switch (widget.type) {
    case 'link':
      return `链接 · ${widget.title}`
    case 'linkGroup': {
      const links = widget.items.reduce((n, node) => n + (node.type === 'link' ? 1 : node.type === 'folder' ? node.children.filter((c) => c.type === 'link').length : 0), 0)
      return `链接组 · ${widget.title}（${links} 个链接）`
    }
    case 'clock':
      return '时钟'
    case 'todo':
      return '待办'
    case 'search':
      return '搜索框'
    case 'weather':
      return '天气'
    case 'rss':
      return `RSS 订阅 · ${widget.title}`
  }
}

const MAX_ISSUES_SHOWN = 30
const MAX_WIDGETS_SHOWN = 80

export interface ImportPreviewProps {
  /**
   * result: 解析结果（doc 非空时才可导入）
   */
  result: ParseResult
  /**
   * aiMode: 是否来自 AI 助手；为 true 时有问题会显示「复制错误信息给 AI」
   */
  aiMode?: boolean
  /**
   * onApplied: 导入完成后的回调
   */
  onApplied: () => void
}

export function ImportPreview({ result, aiMode, onApplied }: ImportPreviewProps) {
  const applyImport = useAppStore((s) => s.applyImport)
  const [mode, setMode] = useState<ImportMode>('append')
  const [dedupe, setDedupe] = useState(true)

  const errors = result.issues.filter((i) => i.level === 'error')
  const warnings = result.issues.filter((i) => i.level === 'warning')
  const { doc, stats } = result

  const doImport = () => {
    if (!doc) return
    if (mode === 'replace' && !window.confirm('将替换当前所有页面（已替换的页面会被删除），确定继续吗？')) return
    const summary = applyImport(doc, { mode, dedupe })
    const skipped = summary.linksSkipped ? `，跳过 ${summary.linksSkipped} 个重复链接` : ''
    toast(`已导入 ${summary.linksAdded} 个链接${skipped}`)
    onApplied()
  }

  const copyIssues = async () => {
    try {
      await navigator.clipboard.writeText(buildFixPrompt(formatIssuesForAi(result.issues)))
      toast('已复制，发给 AI 让它修正后重新粘贴')
    } catch {
      toast('复制失败，请手动选择文本', 'error')
    }
  }

  return (
    <div className="preview">
      <div className="preview-summary">
        {doc ? (
          <>
            解析出 <strong>{stats.pages}</strong> 个页面、<strong>{stats.widgets}</strong> 个组件、<strong>{stats.links}</strong> 个链接
          </>
        ) : (
          <span className="text-error">没有可导入的内容</span>
        )}
      </div>

      {errors.length > 0 && (
        <div className="issues issues-error">
          <div className="issues-title">{errors.length} 项有问题，已跳过{doc ? '（其余内容仍可导入）' : ''}</div>
          <ul>
            {errors.slice(0, MAX_ISSUES_SHOWN).map((issue, i) => (
              <li key={i}>
                <code>{issue.path}</code> {issue.message}
              </li>
            ))}
          </ul>
          {errors.length > MAX_ISSUES_SHOWN && <div className="muted">还有 {errors.length - MAX_ISSUES_SHOWN} 条未显示</div>}
        </div>
      )}
      {warnings.length > 0 && (
        <details className="issues issues-warning">
          <summary>{warnings.length} 条提示（已自动修正，通常无需处理）</summary>
          <ul>
            {warnings.slice(0, MAX_ISSUES_SHOWN).map((issue, i) => (
              <li key={i}>
                <code>{issue.path}</code> {issue.message}
              </li>
            ))}
          </ul>
        </details>
      )}
      {aiMode && result.issues.length > 0 && (
        <Button size="sm" onClick={copyIssues}>
          复制错误信息给 AI 修复
        </Button>
      )}

      {doc && (
        <>
          <div className="preview-tree">
            {doc.pages.map((page, i) => (
              <details key={i} open={doc.pages.length <= 3}>
                <summary>
                  {page.title} <span className="muted">（{page.widgets.length} 个组件）</span>
                </summary>
                <ul>
                  {page.widgets.slice(0, MAX_WIDGETS_SHOWN).map((w, j) => (
                    <li key={j}>{widgetLabel(w)}</li>
                  ))}
                  {page.widgets.length > MAX_WIDGETS_SHOWN && <li className="muted">… 还有 {page.widgets.length - MAX_WIDGETS_SHOWN} 个</li>}
                </ul>
              </details>
            ))}
          </div>

          <div className="preview-options">
            <div className="radio-row">
              {(
                [
                  ['append', '作为新页面追加'],
                  ['merge', '并入同名页面'],
                  ['replace', '替换全部现有页面'],
                ] as const
              ).map(([value, label]) => (
                <label key={value} className="radio">
                  <input type="radio" name="import-mode" checked={mode === value} onChange={() => setMode(value)} />
                  <span>{label}</span>
                </label>
              ))}
            </div>
            <CheckboxField
              label="跳过与现有数据网址相同的链接"
              checked={dedupe && mode !== 'replace'}
              disabled={mode === 'replace'}
              onChange={(e) => setDedupe(e.target.checked)}
            />
          </div>
          <div className="form-actions">
            <Button variant={mode === 'replace' ? 'danger' : 'primary'} onClick={doImport}>
              {mode === 'replace' ? '替换并导入' : '导入'}
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
