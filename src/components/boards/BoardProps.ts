import type { Page, Widget } from '@/types/data'

/** 两种布局方式：flow 整齐排列（像手机桌面，连续重排），free 自由摆放（保留空隙） */
export type LayoutMode = 'flow' | 'free'

export interface BoardProps {
  /**
   * page: 当前页面
   */
  page: Page
  /**
   * widgets: 当前页面里未删除的组件
   */
  widgets: Widget[]
  /**
   * editMode: 是否处于编辑模式（显示缩放手柄、工具栏）
   */
  editMode: boolean
  /**
   * layoutMode: 布局方式
   */
  layoutMode: LayoutMode
  /**
   * selected: 编辑模式下被选中的单链接 id（用于合并为链接组）
   */
  selected: Set<string>
  /**
   * onToggleSelect: 切换某个单链接的选中状态
   */
  onToggleSelect: (id: string) => void
}
