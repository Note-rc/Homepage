import { useState } from 'react'
import { t } from '@/i18n'
import { useT } from '@/i18n/react'
import { newId } from '@/lib/id'
import { normalizeUrl } from '@/lib/url'
import type { FolderItem, HeadingItem, LinkGroupProps, LinkItem, LinkNode } from '@/types/data'
import { Button } from './basic/Button'
import { Icon } from './basic/Icon'
import { Modal } from './basic/Modal'
import { TextField } from './basic/Field'

interface NodeListEditorProps {
  /**
   * nodes: 当前层级的节点
   */
  nodes: LinkNode[]
  /**
   * onChange: 节点变化回调
   */
  onChange: (nodes: LinkNode[]) => void
  /**
   * allowFolder: 是否允许新增文件夹（文件夹内部不允许再嵌套）
   */
  allowFolder: boolean
  /**
   * invalidIds: 校验失败的节点 id 集合，对应输入框标红
   */
  invalidIds: Set<string>
}

function move<T>(list: T[], index: number, delta: -1 | 1): T[] {
  const target = index + delta
  if (target < 0 || target >= list.length) return list
  const next = [...list]
  const a = next[index] as T
  next[index] = next[target] as T
  next[target] = a
  return next
}

function NodeListEditor({ nodes, onChange, allowFolder, invalidIds }: NodeListEditorProps) {
  const t = useT()
  const patch = (index: number, value: LinkNode) => onChange(nodes.map((n, i) => (i === index ? value : n)))

  return (
    <div className="node-list">
      {nodes.map((node, index) => (
        <div key={node.id} className={`node-row node-${node.type}`}>
          <div className="node-line">
            <div className="node-order">
              <button type="button" onClick={() => onChange(move(nodes, index, -1))} aria-label={t('上移')} disabled={index === 0}>
                ↑
              </button>
              <button type="button" onClick={() => onChange(move(nodes, index, 1))} aria-label={t('下移')} disabled={index === nodes.length - 1}>
                ↓
              </button>
            </div>
            {node.type === 'link' && (
              <>
                <input
                  className="input"
                  value={node.title}
                  placeholder={t('名称')}
                  onChange={(e) => patch(index, { ...node, title: e.target.value })}
                />
                <input
                  className={`input ${invalidIds.has(node.id) ? 'input-error' : ''}`}
                  value={node.url}
                  placeholder="https://example.com"
                  onChange={(e) => patch(index, { ...node, url: e.target.value })}
                />
              </>
            )}
            {node.type === 'heading' && (
              <input
                className="input input-heading"
                value={node.title}
                placeholder={t('分隔标题')}
                onChange={(e) => patch(index, { ...node, title: e.target.value })}
              />
            )}
            {node.type === 'folder' && (
              <input
                className="input input-folder"
                value={node.title}
                placeholder={t('文件夹名称')}
                onChange={(e) => patch(index, { ...node, title: e.target.value })}
              />
            )}
            <button type="button" className="node-remove" onClick={() => onChange(nodes.filter((_, i) => i !== index))} aria-label={t('删除')}>
              <Icon name="close" size={14} />
            </button>
          </div>
          {node.type === 'folder' && (
            <div className="node-children">
              <NodeListEditor
                nodes={node.children}
                allowFolder={false}
                invalidIds={invalidIds}
                onChange={(children) => patch(index, { ...node, children: children as FolderItem['children'] })}
              />
            </div>
          )}
        </div>
      ))}
      <div className="node-add">
        <Button size="sm" onClick={() => onChange([...nodes, { id: newId(), type: 'link', title: '', url: '' } as LinkItem])}>
          {t('+ 链接')}
        </Button>
        <Button size="sm" onClick={() => onChange([...nodes, { id: newId(), type: 'heading', title: '' } as HeadingItem])}>
          {t('+ 分隔标题')}
        </Button>
        {allowFolder && (
          <Button size="sm" onClick={() => onChange([...nodes, { id: newId(), type: 'folder', title: '', children: [] } as FolderItem])}>
            {t('+ 文件夹')}
          </Button>
        )}
      </div>
    </div>
  )
}

export interface GroupEditorDialogProps {
  /**
   * initial: 当前链接组数据
   */
  initial: LinkGroupProps
  /**
   * onSave: 保存回调，链接已规范化，空标题的链接取域名、空的标题/文件夹被丢弃
   */
  onSave: (props: LinkGroupProps) => void
  /**
   * onClose: 关闭回调
   */
  onClose: () => void
}

/** 整理一个层级：规范化 URL、补全名称、去掉空项；返回校验失败的节点 id */
function cleanNodes(nodes: LinkNode[], invalid: Set<string>): LinkNode[] {
  const result: LinkNode[] = []
  for (const node of nodes) {
    if (node.type === 'link') {
      if (!node.url.trim() && !node.title.trim()) continue // 完全空白的行直接丢弃
      const url = normalizeUrl(node.url)
      if (!url) {
        invalid.add(node.id)
        result.push(node)
        continue
      }
      result.push({ ...node, url, title: node.title.trim() || new URL(url).hostname })
    } else if (node.type === 'heading') {
      if (node.title.trim()) result.push({ ...node, title: node.title.trim() })
    } else {
      const children = cleanNodes(node.children, invalid) as FolderItem['children']
      if (children.length || node.title.trim()) {
        result.push({ ...node, title: node.title.trim() || t('文件夹'), children })
      }
    }
  }
  return result
}

export function GroupEditorDialog({ initial, onSave, onClose }: GroupEditorDialogProps) {
  const t = useT()
  const [title, setTitle] = useState(initial.title)
  const [items, setItems] = useState<LinkNode[]>(initial.items)
  const [invalidIds, setInvalidIds] = useState<Set<string>>(new Set())

  const save = () => {
    const invalid = new Set<string>()
    const cleaned = cleanNodes(items, invalid)
    if (invalid.size) {
      setInvalidIds(invalid)
      setItems(cleaned)
      return
    }
    onSave({ title: title.trim() || t('未命名分组'), items: cleaned })
  }

  return (
    <Modal
      title={t('编辑链接组')}
      onClose={onClose}
      width={640}
      footer={
        <>
          {invalidIds.size > 0 && <span className="footer-error">{t('有 {count} 个链接网址不合法，请修正后保存', { count: invalidIds.size })}</span>}
          <Button onClick={onClose}>{t('取消')}</Button>
          <Button variant="primary" onClick={save}>
            {t('保存')}
          </Button>
        </>
      }
    >
      <TextField label={t('分组标题')} value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
      <div className="field-label node-label">{t('内容')}</div>
      <NodeListEditor nodes={items} onChange={setItems} allowFolder invalidIds={invalidIds} />
    </Modal>
  )
}
