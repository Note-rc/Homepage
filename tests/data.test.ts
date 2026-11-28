import { describe, expect, it } from 'vitest'
import { applyImportDocument } from '@/importers/apply'
import { createEmptyAppData, createPage, livePages } from '@/lib/appData'
import { GRID_COLS, overlaps, placeSequentially } from '@/lib/layout'
import { createWidget } from '@/lib/widgets'
import { mergeAppData, pruneTombstones, sameContent } from '@/sync/merge'
import { decryptText, encryptText, isEncrypted } from '@/sync/crypto'
import type { AppData, Widget } from '@/types/data'
import type { ImportDocument } from '@/types/import'

const link = (title: string, url: string, x = 0, y = 0, now = 1000): Widget =>
  createWidget({ type: 'link', props: { title, url } }, { x, y, w: 2, h: 2 }, now)

function dataWith(widgets: Widget[], now = 1000): AppData {
  const data = createEmptyAppData(now)
  const page = data.pages[0]!
  return { ...data, pages: [{ ...page, widgets, updatedAt: now }] }
}

describe('自动布局', () => {
  it('依次放置的组件不重叠，且不超出网格列数', () => {
    const sizes = Array.from({ length: 40 }, (_, i) => ({ w: i % 3 === 0 ? 4 : 1, h: i % 3 === 0 ? 3 : 1 }))
    const positions = placeSequentially([], sizes)
    expect(positions).toHaveLength(sizes.length)
    for (const [i, a] of positions.entries()) {
      expect(a.x + a.w).toBeLessThanOrEqual(GRID_COLS)
      for (const b of positions.slice(i + 1)) expect(overlaps(a, b)).toBe(false)
    }
  })

  it('会避开已有组件', () => {
    const existing = [{ x: 0, y: 0, w: 12, h: 2 }]
    const [pos] = placeSequentially(existing, [{ w: 2, h: 1 }])
    expect(overlaps(pos!, existing[0]!)).toBe(false)
  })
})

describe('导入写入 applyImportDocument', () => {
  const doc: ImportDocument = {
    format: 'homepage-import/v1',
    pages: [
      {
        title: '工作',
        widgets: [
          { type: 'link', title: 'GitHub', url: 'https://github.com' },
          { type: 'linkGroup', title: '文档', items: [{ type: 'link', title: 'MDN', url: 'https://developer.mozilla.org' }] },
        ],
      },
    ],
  }

  it('append：作为新页面追加', () => {
    const base = dataWith([link('Existing', 'https://existing.example.com')])
    const { data, summary } = applyImportDocument(base, doc, { mode: 'append', dedupe: false }, 2)
    expect(livePages(data).map((p) => p.title)).toEqual(['首页', '工作'])
    expect(summary).toMatchObject({ pagesAdded: 1, widgetsAdded: 2, linksAdded: 2, linksSkipped: 0 })
  })

  it('append：全新安装只有一个空首页时，直接用它承载导入的页面，不留空白页', () => {
    const base = createEmptyAppData(1)
    const { data, summary } = applyImportDocument(base, doc, { mode: 'append', dedupe: false }, 2)
    expect(livePages(data).map((p) => p.title)).toEqual(['工作'])
    expect(livePages(data)[0]!.id).toBe(base.pages[0]!.id)
    expect(summary.pagesAdded).toBe(0)
    expect(summary.widgetsAdded).toBe(2)
  })

  it('merge：并入同名页面，不同名则新建', () => {
    const base = createEmptyAppData(1)
    const page = createPage('工作', 1)
    page.widgets = [link('Old', 'https://old.example.com')]
    const { data } = applyImportDocument({ ...base, pages: [...base.pages, page] }, doc, { mode: 'merge', dedupe: false }, 2)
    const work = livePages(data).find((p) => p.title === '工作')!
    expect(work.widgets).toHaveLength(3)
    expect(livePages(data)).toHaveLength(2)
    // 新增组件不能和旧组件重叠
    for (const [i, a] of work.widgets.entries()) for (const b of work.widgets.slice(i + 1)) expect(overlaps(a.layout, b.layout)).toBe(false)
  })

  it('replace：旧页面被软删除（保留墓碑，同步时才能删除其他设备的副本）', () => {
    const base = createEmptyAppData(1)
    const { data } = applyImportDocument(base, doc, { mode: 'replace', dedupe: false }, 2)
    expect(livePages(data).map((p) => p.title)).toEqual(['工作'])
    expect(data.pages.find((p) => p.title === '首页')?.deleted).toBe(true)
  })

  it('dedupe：跳过与现有数据网址相同的链接（忽略末尾斜杠和大小写）', () => {
    const base = dataWith([link('GH', 'https://GitHub.com/')])
    const { data, summary } = applyImportDocument(base, doc, { mode: 'append', dedupe: true }, 2)
    expect(summary.linksSkipped).toBe(1)
    expect(summary.linksAdded).toBe(1)
    expect(livePages(data).find((p) => p.title === '工作')?.widgets).toHaveLength(1)
  })
})

describe('同步合并 mergeAppData', () => {
  it('同一组件按 updatedAt 取较新的一侧', () => {
    const a = link('A', 'https://a.com', 0, 0, 100)
    const localData = dataWith([a], 100)
    const remoteData: AppData = { ...localData, pages: [{ ...localData.pages[0]!, widgets: [{ ...link('A2', 'https://a.com', 0, 0, 200), id: a.id }], updatedAt: 200 }], updatedAt: 200 }
    const merged = mergeAppData(localData, remoteData)
    const widget = merged.pages[0]!.widgets[0]!
    expect(widget.type === 'link' && widget.props.title).toBe('A2')
  })

  it('两边各自新增的组件会合并', () => {
    const base = dataWith([link('A', 'https://a.com')])
    const local = { ...base, pages: [{ ...base.pages[0]!, widgets: [...base.pages[0]!.widgets, link('L', 'https://l.com', 2, 0, 1500)] }] }
    const remote = { ...base, pages: [{ ...base.pages[0]!, widgets: [...base.pages[0]!.widgets, link('R', 'https://r.com', 4, 0, 1600)] }] }
    const merged = mergeAppData(local, remote)
    expect(merged.pages[0]!.widgets).toHaveLength(3)
  })

  it('较新的删除（墓碑）会覆盖较旧的存在', () => {
    const a = link('A', 'https://a.com', 0, 0, 100)
    const local = dataWith([a], 100)
    const remote = dataWith([{ ...a, deleted: true, updatedAt: 300 }], 300)
    remote.pages[0]!.id = local.pages[0]!.id
    const merged = mergeAppData(local, remote)
    expect(merged.pages[0]!.widgets[0]!.deleted).toBe(true)
  })

  it('不同设备在同一位置放了不同组件时，合并后不重叠', () => {
    const base = dataWith([])
    const pageId = base.pages[0]!.id
    const local: AppData = { ...base, pages: [{ id: pageId, title: '首页', widgets: [link('L', 'https://l.com', 0, 0, 10)], updatedAt: 10 }] }
    const remote: AppData = { ...base, pages: [{ id: pageId, title: '首页', widgets: [link('R', 'https://r.com', 0, 0, 20)], updatedAt: 20 }] }
    const merged = mergeAppData(local, remote)
    const [x, y] = merged.pages[0]!.widgets
    expect(overlaps(x!.layout, y!.layout)).toBe(false)
  })

  it('远端独有的页面追加到后面，deviceId 保留本机', () => {
    const local = createEmptyAppData(1)
    const remote = { ...createEmptyAppData(2), deviceId: 'other' }
    const merged = mergeAppData(local, remote)
    expect(merged.pages).toHaveLength(2)
    expect(merged.deviceId).toBe(local.deviceId)
  })

  it('sameContent 忽略 deviceId 和整体 updatedAt', () => {
    const a = createEmptyAppData(1)
    const b = { ...a, deviceId: 'x', updatedAt: 999 }
    expect(sameContent(a, b)).toBe(true)
    expect(sameContent(a, { ...a, pages: [] })).toBe(false)
  })

  it('pruneTombstones 只清理超期的墓碑', () => {
    const fresh = { ...link('F', 'https://f.com'), deleted: true, updatedAt: 9_000 }
    const old = { ...link('O', 'https://o.com'), deleted: true, updatedAt: 100 }
    const alive = link('A', 'https://a.com', 0, 0, 100)
    const pruned = pruneTombstones(dataWith([fresh, old, alive]), 5_000, 10_000)
    expect(pruned.pages[0]!.widgets.map((w) => w.id)).toEqual([fresh.id, alive.id])
  })
})

describe('端到端加密', () => {
  it('加密后可用同一口令解密', async () => {
    const encrypted = await encryptText('{"hello":"世界"}', 'secret-1')
    expect(isEncrypted(encrypted)).toBe(true)
    expect(encrypted).not.toContain('世界')
    expect(await decryptText(encrypted, 'secret-1')).toBe('{"hello":"世界"}')
  })

  it('口令错误时解密失败', async () => {
    const encrypted = await encryptText('data', 'right-pass')
    await expect(decryptText(encrypted, 'wrong-pass')).rejects.toThrow()
  })

  it('明文不会被识别为加密信封', () => {
    expect(isEncrypted('{"schemaVersion":1}')).toBe(false)
  })
})
