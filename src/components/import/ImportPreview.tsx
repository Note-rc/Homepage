import { useState } from 'react'
import { Button } from '@/components/basic/Button'
import { CheckboxField } from '@/components/basic/Field'
import { Rich } from '@/components/basic/Rich'
import { toast } from '@/components/basic/Toast'
import type { TFunction } from '@/i18n'
import { useT } from '@/i18n/react'
import type { ImportMode } from '@/importers/apply'
import { formatIssuesForAi } from '@/importers/analyze'
import { buildFixPrompt } from '@/importers/prompt'
import type { ParseResult } from '@/importers/types'
import { useAppStore } from '@/store/useAppStore'
import type { ImportWidget } from '@/types/import'

function widgetLabel(widget: ImportWidget, t: TFunction): string {
  switch (widget.type) {
    case 'link':
      return t('链接 · {title}', { title: widget.title })
    case 'linkGroup': {
      const links = widget.items.reduce((n, node) => n + (node.type === 'link' ? 1 : node.type === 'folder' ? node.children.filter((c) => c.type === 'link').length : 0), 0)
      return t('链接组 · {title}（{count} 个链接）', { title: widget.title, count: links })
    }
    case 'clock':
      return t('时钟')
    case 'todo':
      return t('待办')
    case 'search':
      return t('搜索框')
    case 'weather':
      return t('天气')
    case 'rss':
      return t('RSS 订阅 · {title}', { title: widget.title })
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
  const t = useT()
  const applyImport = useAppStore((s) => s.applyImport)
  const [mode, setMode] = useState<ImportMode>('append')
  const [dedupe, setDedupe] = useState(true)

  const errors = result.issues.filter((i) => i.level === 'error')
  const warnings = result.issues.filter((i) => i.level === 'warning')
  const { doc, stats } = result

  const doImport = () => {
    if (!doc) return
    if (mode === 'replace' && !window.confirm(t('将替换当前所有页面（已替换的页面会被删除），确定继续吗？'))) return
    const summary = applyImport(doc, { mode, dedupe })
    toast(
      summary.linksSkipped
        ? t('已导入 {count} 个链接，跳过 {skipped} 个重复链接', { count: summary.linksAdded, skipped: summary.linksSkipped })
        : t('已导入 {count} 个链接', { count: summary.linksAdded }),
    )
    onApplied()
  }

  const copyIssues = async () => {
    try {
      await navigator.clipboard.writeText(buildFixPrompt(formatIssuesForAi(result.issues)))
      toast(t('已复制，发给 AI 让它修正后重新粘贴'))
    } catch {
      toast(t('复制失败，请手动选择文本'), 'error')
    }
  }

  return (
    <div className="preview">
      <div className="preview-summary">
        {doc ? (
          <>
            <Rich
              text={t('解析出 <b>{pages}</b> 个页面、<b>{widgets}</b> 个组件、<b>{links}</b> 个链接', {
                pages: stats.pages,
                widgets: stats.widgets,
                links: stats.links,
              })}
            />
          </>
        ) : (
          <span className="text-error">{t('没有可导入的内容')}</span>
        )}
      </div>

      {errors.length > 0 && (
        <div className="issues issues-error">
          <div className="issues-title">
            {doc ? t('{count} 项有问题，已跳过（其余内容仍可导入）', { count: errors.length }) : t('{count} 项有问题，已跳过', { count: errors.length })}
          </div>
          <ul>
            {errors.slice(0, MAX_ISSUES_SHOWN).map((issue, i) => (
              <li key={i}>
                <code>{issue.path}</code> {issue.message}
              </li>
            ))}
          </ul>
          {errors.length > MAX_ISSUES_SHOWN && <div className="muted">{t('还有 {count} 条未显示', { count: errors.length - MAX_ISSUES_SHOWN })}</div>}
        </div>
      )}
      {warnings.length > 0 && (
        <details className="issues issues-warning">
          <summary>{t('{count} 条提示（已自动修正，通常无需处理）', { count: warnings.length })}</summary>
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
          {t('复制错误信息给 AI 修复')}
        </Button>
      )}

      {doc && (
        <>
          <div className="preview-tree">
            {doc.pages.map((page, i) => (
              <details key={i} open={doc.pages.length <= 3}>
                <summary>
                  {page.title} <span className="muted">{t('（{count} 个组件）', { count: page.widgets.length })}</span>
                </summary>
                <ul>
                  {page.widgets.slice(0, MAX_WIDGETS_SHOWN).map((w, j) => (
                    <li key={j}>{widgetLabel(w, t)}</li>
                  ))}
                  {page.widgets.length > MAX_WIDGETS_SHOWN && <li className="muted">{t('… 还有 {count} 个', { count: page.widgets.length - MAX_WIDGETS_SHOWN })}</li>}
                </ul>
              </details>
            ))}
          </div>

          <div className="preview-options">
            <div className="radio-row">
              {(
                [
                  ['append', t('作为新页面追加')],
                  ['merge', t('并入同名页面')],
                  ['replace', t('替换全部现有页面')],
                ] as const
              ).map(([value, label]) => (
                <label key={value} className="radio">
                  <input type="radio" name="import-mode" checked={mode === value} onChange={() => setMode(value)} />
                  <span>{label}</span>
                </label>
              ))}
            </div>
            <CheckboxField
              label={t('跳过与现有数据网址相同的链接')}
              checked={dedupe && mode !== 'replace'}
              disabled={mode === 'replace'}
              onChange={(e) => setDedupe(e.target.checked)}
            />
          </div>
          <div className="form-actions">
            <Button variant={mode === 'replace' ? 'danger' : 'primary'} onClick={doImport}>
              {mode === 'replace' ? t('替换并导入') : t('导入')}
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
