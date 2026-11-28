import { t } from '@/i18n'
import { SCHEMA_VERSION, type AppData, type GridPosition, type Page, type Settings, type Widget } from '@/types/data'
import { newId } from './id'
import { pushDownOverlaps } from './layout'

/** 默认背景：深靛蓝底 + 左上靛紫、右下玫红两团光晕，配合半透明浅色卡片 */
export const DEFAULT_BACKGROUND =
  'radial-gradient(60% 55% at 12% 6%, rgba(99, 102, 241, 0.55) 0%, transparent 70%), radial-gradient(55% 60% at 90% 95%, rgba(236, 72, 153, 0.42) 0%, transparent 70%), linear-gradient(160deg, #0b0d1a 0%, #161838 100%)'

export function createDefaultSettings(): Settings {
  return {
    theme: 'system',
    background: { kind: 'gradient', value: DEFAULT_BACKGROUND },
    searchEngine: 'google',
    layoutMode: 'flow',
  }
}

export function createPage(title: string, now = Date.now()): Page {
  return { id: newId(), title, widgets: [], updatedAt: now }
}

/** 全新安装时的初始数据：一个空的默认页面（名称按当时的界面语言，创建后属于用户数据，不再随语言变化） */
export function createEmptyAppData(now = Date.now()): AppData {
  return {
    schemaVersion: SCHEMA_VERSION,
    deviceId: newId(),
    updatedAt: now,
    pages: [createPage(t('首页'), now)],
    settings: createDefaultSettings(),
  }
}

/** 粗略判断一个对象是不是本应用的完整备份 / 同步快照 */
export function isAppData(value: unknown): value is AppData {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Record<string, unknown>
  return typeof v.schemaVersion === 'number' && Array.isArray(v.pages) && typeof v.settings === 'object'
}

/** v1（24 列 × 40px）→ v2（12 列 × 88px）：坐标和尺寸缩小一半，起点向下取整，尺寸向上取整 */
function migrateLayoutV1(layout: GridPosition): GridPosition {
  return {
    x: Math.floor(layout.x / 2),
    y: Math.floor(layout.y / 2),
    w: Math.max(1, Math.ceil(layout.w / 2)),
    h: Math.max(1, Math.ceil(layout.h / 2)),
  }
}

function migratePageV1(page: Page): Page {
  const widgets = page.widgets.map((w) => ({ ...w, layout: migrateLayoutV1(w.layout) }) as Widget)
  // 取整后可能出现重叠，把被挤到的组件向下推开；墓碑不参与
  const live = pushDownOverlaps(widgets.filter((w) => !w.deleted))
  const byId = new Map(live.map((w) => [w.id, w]))
  return { ...page, widgets: widgets.map((w) => byId.get(w.id) ?? w) }
}

/**
 * 读取外部来源的 AppData 时补齐缺失字段（备份恢复、同步拉取都会经过这里）。
 * 版本迁移也放这里：以后 schemaVersion 升级时在此按版本逐级转换。
 */
export function sanitizeAppData(raw: AppData): AppData {
  const defaults = createDefaultSettings()
  const fromVersion = typeof raw.schemaVersion === 'number' ? raw.schemaVersion : 1
  let pages = (raw.pages ?? []).filter((p) => p && typeof p.id === 'string').map((p) => ({
    ...p,
    widgets: Array.isArray(p.widgets) ? p.widgets : [],
  }))
  if (fromVersion < 2) pages = pages.map(migratePageV1)
  // 至少保留一个未删除的页面，否则界面没有可显示的内容
  if (!pages.some((p) => !p.deleted)) pages.push(createPage(t('首页')))
  return {
    schemaVersion: SCHEMA_VERSION,
    deviceId: raw.deviceId || newId(),
    updatedAt: raw.updatedAt || Date.now(),
    pages,
    settings: {
      ...defaults,
      ...raw.settings,
      background: { ...defaults.background, ...(raw.settings?.background ?? {}) },
    },
  }
}

/** 取出未被软删除的页面 */
export function livePages(data: AppData): Page[] {
  return data.pages.filter((p) => !p.deleted)
}
