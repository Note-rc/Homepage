import { z } from 'zod'

/**
 * ImportDocument v1：给 AI 或用户手写的导入文档。
 * 设计原则：不含 id / 坐标 / 时间戳，位置由 App 自动排布；除 format / title / type / url 外全部可选。
 * 完整说明与示例见 docs/ai-import/。
 */

export const IMPORT_FORMAT = 'homepage-import/v1' as const

export interface ImportLink {
  /**
   * type: 固定为 "link"，表示单个网站
   */
  type: 'link'
  /**
   * title: 显示名称，必填
   */
  title: string
  /**
   * url: 网址，必填；缺少协议时自动补 https://
   */
  url: string
  /**
   * icon: 可选，auto | preset:<id> | emoji:<字符> | text:<1到2个字符> | url:<图片地址>，缺省为 auto
   */
  icon?: string
  /**
   * color: 可选，强调色，十六进制或 Bootstrap 名称 primary/success/danger/warning/info/light/dark
   */
  color?: string
  /**
   * openInNewTab: 可选，是否新标签页打开，默认 false
   */
  openInNewTab?: boolean
  /**
   * tags: 可选，标签，仅用于搜索，可用来保留原分组信息
   */
  tags?: string[]
  /**
   * size: 可选，仅对页面上独立的 link 生效，S 为 1×1 小磁贴，M 为 2×1 横条，L 为 2×2 大磁贴，默认 S
   */
  size?: 'S' | 'M' | 'L'
}

export interface ImportHeading {
  /**
   * type: 固定为 "heading"，仅作为分隔标题，没有链接
   */
  type: 'heading'
  /**
   * title: 标题文字，必填
   */
  title: string
}

export interface ImportFolder {
  /**
   * type: 固定为 "folder"，表示下拉文件夹
   */
  type: 'folder'
  /**
   * title: 文件夹名称，必填
   */
  title: string
  /**
   * children: 文件夹内的 link 或 heading，不允许再嵌套 folder
   */
  children: Array<ImportLink | ImportHeading>
}

/**
 * 链接组内的节点：link | folder | heading
 */
export type ImportLinkNode = ImportLink | ImportFolder | ImportHeading

export interface ImportLinkGroup {
  /**
   * type: 固定为 "linkGroup"，表示带标题的链接列表
   */
  type: 'linkGroup'
  /**
   * title: 分组标题，必填
   */
  title: string
  /**
   * items: 分组内节点，按顺序显示
   */
  items: ImportLinkNode[]
}

export interface ImportBuiltinWidget {
  /**
   * type: 内置组件类型 clock | todo | search | weather，无需其他字段
   */
  type: 'clock' | 'todo' | 'search' | 'weather'
}

export interface ImportRss {
  /**
   * type: 固定为 "rss"，表示一个 RSS / Atom 订阅
   */
  type: 'rss'
  /**
   * title: 组件标题，必填
   */
  title: string
  /**
   * url: 订阅地址（RSS / Atom 的 feed 地址），必填；缺少协议时自动补 https://
   */
  url: string
}

/**
 * 页面内组件：link | linkGroup | rss | clock | todo | search | weather
 */
export type ImportWidget = ImportLink | ImportLinkGroup | ImportRss | ImportBuiltinWidget

export interface ImportPage {
  /**
   * title: 页面名称，必填
   */
  title: string
  /**
   * widgets: 页面内的组件，按数组顺序自动排布，不需要坐标
   */
  widgets: ImportWidget[]
}

export interface ImportDocument {
  /**
   * format: 固定值 "homepage-import/v1"，用于识别文档类型和版本
   */
  format: typeof IMPORT_FORMAT
  /**
   * meta: 可选，来源说明，不影响导入结果
   */
  meta?: {
    /**
     * source: 来源名称，如 homely
     */
    source?: string
    /**
     * note: 备注，如 "按分组分页"
     */
    note?: string
  }
  /**
   * pages: 页面列表，按数组顺序排列
   */
  pages: ImportPage[]
}

// ---------------------------------------------------------------------------
// zod schema：用于生成 docs/ai-import/schema.v1.json（运行 pnpm gen:schema）以及严格校验导出内容。
// 导入时的容错解析见 src/importers/parseImportDocument.ts。
// ---------------------------------------------------------------------------

const title = (what: string) => z.string().min(1).describe(`${what}，必填`)

export const importLinkSchema: z.ZodType<ImportLink> = z
  .object({
    type: z.literal('link').describe('固定为 "link"，表示单个网站'),
    title: title('显示名称'),
    url: z.string().min(1).describe('网址，必填；缺少协议时自动补 https://'),
    icon: z
      .string()
      .optional()
      .describe(
        '图标：auto（默认，按域名匹配常用网站 logo，否则用 favicon）| preset:<id> | emoji:<字符> | text:<1到2个字符> | url:<图片地址>',
      ),
    color: z
      .string()
      .optional()
      .describe('强调色，十六进制（如 #4f46e5）或 primary/success/danger/warning/info/light/dark'),
    openInNewTab: z.boolean().optional().describe('是否新标签页打开，默认 false'),
    tags: z.array(z.string()).optional().describe('标签，仅用于搜索，可用来保留原分组信息'),
    size: z
      .enum(['S', 'M', 'L'])
      .optional()
      .describe('仅对页面上独立的 link 生效：S 为 1×1 小磁贴，M 为 2×1 横条，L 为 2×2 大磁贴，默认 S'),
  })
  .describe('单个网站')
  .meta({ id: 'ImportLink' })

export const importHeadingSchema: z.ZodType<ImportHeading> = z
  .object({
    type: z.literal('heading').describe('固定为 "heading"，仅作为分隔标题'),
    title: title('标题文字'),
  })
  .describe('分隔标题，没有链接')
  .meta({ id: 'ImportHeading' })

export const importFolderSchema: z.ZodType<ImportFolder> = z
  .object({
    type: z.literal('folder').describe('固定为 "folder"，表示下拉文件夹'),
    title: title('文件夹名称'),
    children: z
      .array(z.union([importLinkSchema, importHeadingSchema]))
      .describe('文件夹内的 link 或 heading，不允许再嵌套 folder'),
  })
  .describe('下拉文件夹')
  .meta({ id: 'ImportFolder' })

export const importLinkNodeSchema: z.ZodType<ImportLinkNode> = z.union([
  importLinkSchema,
  importFolderSchema,
  importHeadingSchema,
])

export const importLinkGroupSchema: z.ZodType<ImportLinkGroup> = z
  .object({
    type: z.literal('linkGroup').describe('固定为 "linkGroup"，表示带标题的链接列表'),
    title: title('分组标题'),
    items: z.array(importLinkNodeSchema).describe('分组内节点，按顺序显示'),
  })
  .describe('带标题的链接列表')
  .meta({ id: 'ImportLinkGroup' })

export const importBuiltinWidgetSchema: z.ZodType<ImportBuiltinWidget> = z
  .object({
    type: z.enum(['clock', 'todo', 'search', 'weather']).describe('内置组件类型；weather 为天气，自动定位当前位置'),
  })
  .describe('内置组件，无需其他字段')
  .meta({ id: 'ImportBuiltinWidget' })

export const importRssSchema: z.ZodType<ImportRss> = z
  .object({
    type: z.literal('rss').describe('固定为 "rss"，表示一个 RSS / Atom 订阅'),
    title: title('组件标题'),
    url: z.string().min(1).describe('订阅地址（RSS / Atom 的 feed 地址），必填；缺少协议时自动补 https://'),
  })
  .describe('RSS 订阅，显示订阅源的最新文章')
  .meta({ id: 'ImportRss' })

export const importWidgetSchema: z.ZodType<ImportWidget> = z.union([
  importLinkSchema,
  importLinkGroupSchema,
  importRssSchema,
  importBuiltinWidgetSchema,
])

export const importPageSchema: z.ZodType<ImportPage> = z
  .object({
    title: title('页面名称'),
    widgets: z.array(importWidgetSchema).describe('页面内的组件，按数组顺序自动排布，不需要坐标'),
  })
  .describe('一个页面')
  .meta({ id: 'ImportPage' })

export const importDocumentSchema: z.ZodType<ImportDocument> = z
  .object({
    format: z.literal(IMPORT_FORMAT).describe('固定值 "homepage-import/v1"'),
    meta: z
      .object({
        source: z.string().optional().describe('来源名称，如 homely'),
        note: z.string().optional().describe('备注，如 "按分组分页"'),
      })
      .optional()
      .describe('来源说明，不影响导入结果'),
    pages: z.array(importPageSchema).describe('页面列表，按数组顺序排列'),
  })
  .describe('Homepage 导入文档 v1')
