import { useMemo, useRef, useState } from 'react'
import { Button } from '@/components/basic/Button'
import { TextArea, TextField } from '@/components/basic/Field'
import { toast } from '@/components/basic/Toast'
import { useLanguage, useT } from '@/i18n/react'
import { STRATEGIES, buildPrompt, type StrategyId } from '@/importers/prompt'
import { PasteAnalyzer } from './PasteAnalyzer'

export interface AiAssistantPanelProps {
  /**
   * onApplied: 导入完成后的回调
   */
  onApplied: () => void
}

export function AiAssistantPanel({ onApplied }: AiAssistantPanelProps) {
  const t = useT()
  const { locale } = useLanguage()
  const [strategy, setStrategy] = useState<StrategyId>('keep')
  const [maxPages, setMaxPages] = useState(5)
  const [rawData, setRawData] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  // 提示词语言跟随界面语言，切换语言后自动重新生成
  const prompt = useMemo(() => buildPrompt({ strategy, maxPages, rawData, locale }), [strategy, maxPages, rawData, locale])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt)
      toast(rawData.trim() ? t('提示词已复制，直接发给 AI 即可') : t('提示词已复制，记得在末尾粘贴原始数据'))
    } catch {
      toast(t('复制失败，请展开提示词后手动复制'), 'error')
    }
  }

  return (
    <div className="ai-panel">
      <section>
        <h3>{t('① 选择整理方式')}</h3>
        <div className="strategy-list">
          {STRATEGIES.map((s) => (
            <label key={s.id} className={`strategy ${strategy === s.id ? 'strategy-active' : ''}`}>
              <input type="radio" name="strategy" checked={strategy === s.id} onChange={() => setStrategy(s.id)} />
              <span>
                <strong>{t(s.label)}</strong>
                <span className="muted">{t(s.desc)}</span>
              </span>
            </label>
          ))}
        </div>
        {strategy === 'regroup' && (
          <TextField
            label={t('最多分成几个页面')}
            type="number"
            min={1}
            max={20}
            value={maxPages}
            onChange={(e) => setMaxPages(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
          />
        )}
      </section>

      <section>
        <h3>{t('② 复制提示词，发给 AI')}</h3>
        <TextArea
          label={t('原始数据（可选）')}
          hint={t('粘贴 Homely 的 Links JSON、书签 HTML 等；留空则复制后自己在提示词末尾粘贴')}
          value={rawData}
          onChange={(e) => setRawData(e.target.value)}
          rows={4}
          spellCheck={false}
        />
        <div className="analyzer-bar">
          <input
            ref={fileRef}
            type="file"
            accept=".json,.html,.htm,.txt"
            hidden
            onChange={async (e) => {
              const file = e.target.files?.[0]
              if (file) setRawData(await file.text())
              if (fileRef.current) fileRef.current.value = ''
            }}
          />
          <Button size="sm" onClick={() => fileRef.current?.click()}>
            {t('选择文件')}
          </Button>
          <Button variant="primary" onClick={copy}>
            {t('复制提示词')}
          </Button>
          <span className="muted">{t('约 {size}k 字符', { size: Math.round(prompt.length / 1000) })}</span>
        </div>
        <details className="prompt-preview">
          <summary>{t('查看提示词')}</summary>
          <pre>{prompt}</pre>
        </details>
      </section>

      <section>
        <h3>{t('③ 粘贴 AI 返回的 JSON')}</h3>
        <PasteAnalyzer aiMode placeholder={t('把 AI 输出的 JSON 粘贴到这里，会自动校验')} onApplied={onApplied} />
      </section>
    </div>
  )
}
