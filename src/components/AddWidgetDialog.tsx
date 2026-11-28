import { useMemo, useState } from 'react'
import { msg, type TFunction } from '@/i18n'
import { useT } from '@/i18n/react'
import { newId } from '@/lib/id'
import { collectUrls, type WidgetDraft } from '@/lib/widgets'
import { SITE_CATEGORIES, categoryLabel, matchPreset, presetTitle, searchPresets, type SitePreset } from '@/presets'
import { useAppStore } from '@/store/useAppStore'
import type { Page } from '@/types/data'
import { Button } from './basic/Button'
import { CheckboxField, TextField } from './basic/Field'
import { Icon } from './basic/Icon'
import { Modal } from './basic/Modal'
import { Tabs } from './basic/Tabs'
import { toast } from './basic/Toast'
import { LinkForm } from './LinkForm'
import { LinkIcon } from './LinkIcon'
import { RssPicker } from './RssPicker'

export interface AddWidgetDialogProps {
  /**
   * page: 组件将添加到的页面
   */
  page: Page
  /**
   * onClose: 关闭回调
   */
  onClose: () => void
}

function presetToDraft(preset: SitePreset): WidgetDraft {
  return { type: 'link', props: { title: presetTitle(preset), url: preset.url } }
}

/** 内置组件：标题和说明用 msg 标记，渲染时再翻译；draft 在点击时才生成，这样默认标题用的是当时的界面语言 */
const BUILTIN_WIDGETS = [
  { id: 'clock', title: msg('时钟'), desc: msg('时间与日期'), draft: (): WidgetDraft => ({ type: 'clock', props: {} }) },
  {
    id: 'todo',
    title: msg('待办'),
    desc: msg('简单的待办清单'),
    draft: (t: TFunction): WidgetDraft => ({ type: 'todo', props: { title: t('待办'), items: [] } }),
  },
  { id: 'search', title: msg('搜索框'), desc: msg('用选定的搜索引擎搜索'), draft: (): WidgetDraft => ({ type: 'search', props: { engine: 'google' } }) },
  { id: 'weather', title: msg('天气'), desc: msg('定位到当前位置，显示实时天气和未来三天预报'), draft: (): WidgetDraft => ({ type: 'weather', props: {} }) },
  {
    id: 'group',
    title: msg('空链接组'),
    desc: msg('带标题的链接列表，添加后点 ✎ 编辑内容'),
    draft: (t: TFunction): WidgetDraft => ({ type: 'linkGroup', props: { title: t('新分组'), items: [] } }),
  },
]

export function AddWidgetDialog({ page, onClose }: AddWidgetDialogProps) {
  const t = useT()
  const addDrafts = useAppStore((s) => s.addDrafts)
  const [tab, setTab] = useState('sites')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [multi, setMulti] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [groupName, setGroupName] = useState('')

  // 当前页面已有的站点，用来标记"已添加"
  const addedIds = useMemo(() => {
    const ids = new Set<string>()
    for (const url of collectUrls(page.widgets)) {
      const preset = matchPreset(url)
      if (preset) ids.add(preset.id)
    }
    return ids
  }, [page.widgets])

  const presets = useMemo(() => searchPresets(query, category || undefined), [query, category])

  const addOne = (preset: SitePreset) => {
    addDrafts(page.id, [presetToDraft(preset)])
    toast(t('已添加 {title}', { title: presetTitle(preset) }))
  }

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const chosen = presets.filter((p) => selected.has(p.id))
  const allChosen = useMemo(() => searchPresets('').filter((p) => selected.has(p.id)), [selected])

  const addSelected = (asGroup: boolean) => {
    const list = allChosen
    if (!list.length) return
    if (asGroup) {
      addDrafts(page.id, [
        {
          type: 'linkGroup',
          props: {
            title: groupName.trim() || t('新分组'),
            items: list.map((p) => ({ id: newId(), type: 'link' as const, title: presetTitle(p), url: p.url })),
          },
        },
      ])
    } else {
      addDrafts(page.id, list.map(presetToDraft))
    }
    toast(t('已添加 {count} 个站点', { count: list.length }))
    setSelected(new Set())
    setGroupName('')
  }

  return (
    <Modal title={t('添加到「{title}」', { title: page.title })} onClose={onClose} width={760}>
      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { id: 'sites', label: t('常用网站') },
          { id: 'widgets', label: t('组件') },
          { id: 'rss', label: t('RSS 订阅') },
          { id: 'custom', label: t('自定义链接') },
        ]}
      />

      {tab === 'sites' && (
        <div className="add-sites">
          <div className="add-toolbar">
            <TextField value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('搜索站点，支持中英文和别名')} autoFocus />
            <CheckboxField label={t('多选')} checked={multi} onChange={(e) => (setMulti(e.target.checked), setSelected(new Set()))} />
          </div>
          <div className="chips">
            <button className={`chip ${category === '' ? 'chip-active' : ''}`} onClick={() => setCategory('')}>
              {t('全部')}
            </button>
            {SITE_CATEGORIES.map((c) => (
              <button key={c.id} className={`chip ${category === c.id ? 'chip-active' : ''}`} onClick={() => setCategory(c.id)}>
                {categoryLabel(c)}
              </button>
            ))}
          </div>
          <div className="preset-grid">
            {presets.map((preset) => {
              const added = addedIds.has(preset.id)
              const isSelected = selected.has(preset.id)
              return (
                <button
                  key={preset.id}
                  type="button"
                  className={`preset ${added ? 'preset-added' : ''} ${isSelected ? 'preset-selected' : ''}`}
                  disabled={added && !multi}
                  onClick={() => (multi ? toggle(preset.id) : addOne(preset))}
                  title={added ? t('当前页面已有') : preset.url}
                >
                  <LinkIcon url={preset.url} title={presetTitle(preset)} size={40} />
                  <span className="preset-title">{presetTitle(preset)}</span>
                  {added && <span className="preset-badge">{t('已添加')}</span>}
                  {isSelected && (
                    <span className="preset-badge preset-badge-selected">
                      <Icon name="check" size={11} strokeWidth={3} />
                    </span>
                  )}
                </button>
              )
            })}
            {presets.length === 0 && <div className="muted">{t('没有匹配的站点，可以到「自定义链接」手动添加')}</div>}
          </div>
          {multi ? (
            <div className="add-footer">
              <span>
                {chosen.length !== allChosen.length
                  ? t('已选 {count} 个（含当前筛选之外）', { count: allChosen.length })
                  : t('已选 {count} 个', { count: allChosen.length })}
              </span>
              <TextField value={groupName} onChange={(e) => setGroupName(e.target.value)} placeholder={t('链接组名称（成组时使用）')} />
              <Button disabled={!allChosen.length} onClick={() => addSelected(false)}>
                {t('添加为单链接')}
              </Button>
              <Button variant="primary" disabled={!allChosen.length} onClick={() => addSelected(true)}>
                {t('添加为链接组')}
              </Button>
            </div>
          ) : (
            <div className="add-footer muted">{t('单击站点即可添加；勾选「多选」可一次添加多个或合并成链接组')}</div>
          )}
        </div>
      )}

      {tab === 'widgets' && (
        <div className="widget-cards">
          {BUILTIN_WIDGETS.map((w) => (
            <button
              key={w.id}
              className="widget-card"
              onClick={() => {
                addDrafts(page.id, [w.draft(t)])
                toast(t('已添加{title}', { title: t(w.title) }))
              }}
            >
              <strong>{t(w.title)}</strong>
              <span>{t(w.desc)}</span>
            </button>
          ))}
        </div>
      )}

      {tab === 'rss' && <RssPicker page={page} />}

      {tab === 'custom' && (
        <div className="add-custom">
          <LinkForm
            allowSize
            submitLabel={t('添加')}
            onSubmit={(props, size) => {
              addDrafts(page.id, [{ type: 'link', props, size }])
              toast(t('已添加 {title}', { title: props.title }))
              onClose()
            }}
          />
        </div>
      )}
    </Modal>
  )
}
