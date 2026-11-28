import { useMemo, useState } from 'react'
import { newId } from '@/lib/id'
import { collectUrls, type WidgetDraft } from '@/lib/widgets'
import { SITE_CATEGORIES, matchPreset, searchPresets, type SitePreset } from '@/presets'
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
  return { type: 'link', props: { title: preset.title, url: preset.url } }
}

const BUILTIN_WIDGETS: Array<{ id: string; title: string; desc: string; draft: WidgetDraft }> = [
  { id: 'clock', title: '时钟', desc: '时间与日期', draft: { type: 'clock', props: {} } },
  { id: 'todo', title: '待办', desc: '简单的待办清单', draft: { type: 'todo', props: { title: '待办', items: [] } } },
  { id: 'search', title: '搜索框', desc: '用选定的搜索引擎搜索', draft: { type: 'search', props: { engine: 'google' } } },
  { id: 'weather', title: '天气', desc: '定位到当前位置，显示实时天气和未来三天预报', draft: { type: 'weather', props: {} } },
  {
    id: 'group',
    title: '空链接组',
    desc: '带标题的链接列表，添加后点 ✎ 编辑内容',
    draft: { type: 'linkGroup', props: { title: '新分组', items: [] } },
  },
]

export function AddWidgetDialog({ page, onClose }: AddWidgetDialogProps) {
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
    toast(`已添加 ${preset.title}`)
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
            title: groupName.trim() || '新分组',
            items: list.map((p) => ({ id: newId(), type: 'link' as const, title: p.title, url: p.url })),
          },
        },
      ])
    } else {
      addDrafts(page.id, list.map(presetToDraft))
    }
    toast(`已添加 ${list.length} 个站点`)
    setSelected(new Set())
    setGroupName('')
  }

  return (
    <Modal title={`添加到「${page.title}」`} onClose={onClose} width={760}>
      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { id: 'sites', label: '常用网站' },
          { id: 'widgets', label: '组件' },
          { id: 'rss', label: 'RSS 订阅' },
          { id: 'custom', label: '自定义链接' },
        ]}
      />

      {tab === 'sites' && (
        <div className="add-sites">
          <div className="add-toolbar">
            <TextField value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜索站点，支持中英文和别名" autoFocus />
            <CheckboxField label="多选" checked={multi} onChange={(e) => (setMulti(e.target.checked), setSelected(new Set()))} />
          </div>
          <div className="chips">
            <button className={`chip ${category === '' ? 'chip-active' : ''}`} onClick={() => setCategory('')}>
              全部
            </button>
            {SITE_CATEGORIES.map((c) => (
              <button key={c.id} className={`chip ${category === c.id ? 'chip-active' : ''}`} onClick={() => setCategory(c.id)}>
                {c.label}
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
                  title={added ? '当前页面已有' : preset.url}
                >
                  <LinkIcon url={preset.url} title={preset.title} size={40} />
                  <span className="preset-title">{preset.title}</span>
                  {added && <span className="preset-badge">已添加</span>}
                  {isSelected && (
                    <span className="preset-badge preset-badge-selected">
                      <Icon name="check" size={11} strokeWidth={3} />
                    </span>
                  )}
                </button>
              )
            })}
            {presets.length === 0 && <div className="muted">没有匹配的站点，可以到「自定义链接」手动添加</div>}
          </div>
          {multi ? (
            <div className="add-footer">
              <span>已选 {allChosen.length} 个{chosen.length !== allChosen.length ? '（含当前筛选之外）' : ''}</span>
              <TextField value={groupName} onChange={(e) => setGroupName(e.target.value)} placeholder="链接组名称（成组时使用）" />
              <Button disabled={!allChosen.length} onClick={() => addSelected(false)}>
                添加为单链接
              </Button>
              <Button variant="primary" disabled={!allChosen.length} onClick={() => addSelected(true)}>
                添加为链接组
              </Button>
            </div>
          ) : (
            <div className="add-footer muted">单击站点即可添加；勾选「多选」可一次添加多个或合并成链接组</div>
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
                addDrafts(page.id, [w.draft])
                toast(`已添加${w.title}`)
              }}
            >
              <strong>{w.title}</strong>
              <span>{w.desc}</span>
            </button>
          ))}
        </div>
      )}

      {tab === 'rss' && <RssPicker page={page} />}

      {tab === 'custom' && (
        <div className="add-custom">
          <LinkForm
            allowSize
            submitLabel="添加"
            onSubmit={(props, size) => {
              addDrafts(page.id, [{ type: 'link', props, size }])
              toast(`已添加 ${props.title}`)
              onClose()
            }}
          />
        </div>
      )}
    </Modal>
  )
}
