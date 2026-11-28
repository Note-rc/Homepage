/**
 * 内部数据模型。
 * 注意：这是本地存储 / 同步 / 完整备份使用的严格模型，包含 id、坐标、时间戳。
 * 给 AI 或用户手写的导入格式见 ./import.ts（ImportDocument）。
 */

/**
 * 数据结构版本：
 *  1 → 2：网格从 24 列 × 40px 行高改为 12 列 × 88px 行高的"格子"，布局坐标整体缩小一半
 */
export const SCHEMA_VERSION = 2

/**
 * 组件类型：link 单链接 | linkGroup 链接组 | clock 时钟 | todo 待办 | search 搜索框 | rss RSS 订阅 | weather 天气
 */
export type WidgetType = 'link' | 'linkGroup' | 'clock' | 'todo' | 'search' | 'rss' | 'weather'

export interface GridPosition {
  /**
   * x: 网格列起点（格子，从 0 开始）
   */
  x: number
  /**
   * y: 网格行起点（格子，从 0 开始）
   */
  y: number
  /**
   * w: 占用列数（格子，总共 12 列）
   */
  w: number
  /**
   * h: 占用行数（格子）
   */
  h: number
}

export interface LinkProps {
  /**
   * title: 显示名称
   */
  title: string
  /**
   * url: 网址（已规范化，带协议）
   */
  url: string
  /**
   * icon: 图标写法，auto | preset:<id> | emoji:<字符> | text:<字符> | url:<图片地址>，缺省等同 auto
   */
  icon?: string
  /**
   * color: 强调色，十六进制或 Bootstrap 名称（primary/success/danger/warning/info/light/dark）
   */
  color?: string
  /**
   * openInNewTab: 是否在新标签页打开，缺省 false
   */
  openInNewTab?: boolean
  /**
   * tags: 标签，仅用于搜索，可用来保留原分组信息
   */
  tags?: string[]
}

export interface LinkItem extends LinkProps {
  /**
   * id: 节点唯一标识
   */
  id: string
  /**
   * type: 固定为 link
   */
  type: 'link'
}

export interface HeadingItem {
  /**
   * id: 节点唯一标识
   */
  id: string
  /**
   * type: 固定为 heading，仅作为分隔标题
   */
  type: 'heading'
  /**
   * title: 标题文字
   */
  title: string
}

export interface FolderItem {
  /**
   * id: 节点唯一标识
   */
  id: string
  /**
   * type: 固定为 folder，下拉文件夹
   */
  type: 'folder'
  /**
   * title: 文件夹名称
   */
  title: string
  /**
   * children: 文件夹内容，仅 link 与 heading，不允许再嵌套 folder
   */
  children: Array<LinkItem | HeadingItem>
}

/**
 * 链接组内的节点：link | folder | heading
 */
export type LinkNode = LinkItem | FolderItem | HeadingItem

export interface LinkGroupProps {
  /**
   * title: 链接组标题
   */
  title: string
  /**
   * items: 链接组内的节点，按顺序显示
   */
  items: LinkNode[]
}

export interface ClockProps {
  /**
   * hour12: 是否使用 12 小时制，缺省 false
   */
  hour12?: boolean
  /**
   * showSeconds: 是否显示秒，缺省 false
   */
  showSeconds?: boolean
}

export interface TodoItem {
  /**
   * id: 待办唯一标识
   */
  id: string
  /**
   * text: 待办内容
   */
  text: string
  /**
   * done: 是否已完成
   */
  done: boolean
}

export interface TodoProps {
  /**
   * title: 组件标题
   */
  title: string
  /**
   * items: 待办列表
   */
  items: TodoItem[]
}

export interface SearchProps {
  /**
   * engine: 搜索引擎标识，google | bing | baidu | duckduckgo
   */
  engine: string
}

export interface RssProps {
  /**
   * title: 组件标题
   */
  title: string
  /**
   * feedUrl: 订阅地址（RSS / Atom 的 feed 地址，http 或 https）
   */
  feedUrl: string
  /**
   * maxItems: 最多显示的文章数，缺省 20
   */
  maxItems?: number
  /**
   * refreshMinutes: 自动刷新间隔（分钟），缺省 30
   */
  refreshMinutes?: number
}

export interface WeatherLocation {
  /**
   * name: 地点名称，用于显示
   */
  name: string
  /**
   * latitude: 纬度
   */
  latitude: number
  /**
   * longitude: 经度
   */
  longitude: number
}

export interface WeatherProps {
  /**
   * location: 手动指定的城市；缺省表示使用当前设备的位置（每台设备各自定位，不同步）
   */
  location?: WeatherLocation
}

export interface WidgetBase {
  /**
   * id: 组件唯一标识
   */
  id: string
  /**
   * layout: 网格位置与大小
   */
  layout: GridPosition
  /**
   * updatedAt: 最后修改时间戳(ms)，同步合并时按它取最新
   */
  updatedAt: number
  /**
   * deleted: 软删除标记（墓碑），用于同步删除
   */
  deleted?: boolean
}

export interface LinkWidget extends WidgetBase {
  /**
   * type: 固定为 link
   */
  type: 'link'
  /**
   * props: 单个站点数据
   */
  props: LinkProps
}

export interface LinkGroupWidget extends WidgetBase {
  /**
   * type: 固定为 linkGroup
   */
  type: 'linkGroup'
  /**
   * props: 链接组数据
   */
  props: LinkGroupProps
}

export interface ClockWidget extends WidgetBase {
  /**
   * type: 固定为 clock
   */
  type: 'clock'
  /**
   * props: 时钟配置
   */
  props: ClockProps
}

export interface TodoWidget extends WidgetBase {
  /**
   * type: 固定为 todo
   */
  type: 'todo'
  /**
   * props: 待办数据
   */
  props: TodoProps
}

export interface SearchWidget extends WidgetBase {
  /**
   * type: 固定为 search
   */
  type: 'search'
  /**
   * props: 搜索框配置
   */
  props: SearchProps
}

export interface RssWidget extends WidgetBase {
  /**
   * type: 固定为 rss
   */
  type: 'rss'
  /**
   * props: RSS 订阅配置
   */
  props: RssProps
}

export interface WeatherWidget extends WidgetBase {
  /**
   * type: 固定为 weather
   */
  type: 'weather'
  /**
   * props: 天气配置
   */
  props: WeatherProps
}

export type Widget =
  | LinkWidget
  | LinkGroupWidget
  | ClockWidget
  | TodoWidget
  | SearchWidget
  | RssWidget
  | WeatherWidget

export interface Page {
  /**
   * id: 页面唯一标识
   */
  id: string
  /**
   * title: 页面名称
   */
  title: string
  /**
   * widgets: 页面内的组件（含已软删除的墓碑）
   */
  widgets: Widget[]
  /**
   * updatedAt: 最后修改时间戳(ms)
   */
  updatedAt: number
  /**
   * deleted: 软删除标记（墓碑）
   */
  deleted?: boolean
}

export interface Background {
  /**
   * kind: 背景类型，color 纯色 | gradient 渐变 | image 本地图片（图片只存本机，不同步）
   */
  kind: 'color' | 'gradient' | 'image'
  /**
   * value: color/gradient 为 CSS 值；image 为本机图片 id
   */
  value: string
}

export interface Settings {
  /**
   * theme: 主题，system 跟随系统 | light | dark
   */
  theme: 'system' | 'light' | 'dark'
  /**
   * background: 页面背景
   */
  background: Background
  /**
   * searchEngine: 全局搜索面板在无结果时使用的搜索引擎标识
   */
  searchEngine: string
  /**
   * layoutMode: 布局方式，flow 整齐排列（每行靠左、空位自动补上，一行不用排满，可以另起一行）| free 自由摆放（可以留空位）；缺省 flow
   */
  layoutMode?: 'flow' | 'free'
}

export interface AppData {
  /**
   * schemaVersion: 数据结构版本，用于迁移
   */
  schemaVersion: number
  /**
   * deviceId: 当前设备标识，仅用于排查同步问题
   */
  deviceId: string
  /**
   * updatedAt: 整体最后修改时间戳(ms)
   */
  updatedAt: number
  /**
   * pages: 页面列表（含已软删除的墓碑），按数组顺序显示
   */
  pages: Page[]
  /**
   * settings: 全局设置
   */
  settings: Settings
}
