import type { ImportDocument } from '@/types/import'

export interface ImportIssue {
  /**
   * path: 出问题的位置，如 pages[0].widgets[2].items[1].url
   */
  path: string
  /**
   * message: 问题描述与修复建议
   */
  message: string
  /**
   * level: error 表示该项被跳过；warning 表示已自动修正或忽略了某个字段
   */
  level: 'error' | 'warning'
}

export interface ImportStats {
  /**
   * pages: 页面数量
   */
  pages: number
  /**
   * widgets: 页面内组件数量（单链接、链接组等）
   */
  widgets: number
  /**
   * links: 链接总数（含链接组和文件夹内的链接）
   */
  links: number
}

export interface ParseResult {
  /**
   * doc: 解析并规范化后的文档；整体无法解析时为 null
   */
  doc: ImportDocument | null
  /**
   * issues: 解析过程中的错误与警告
   */
  issues: ImportIssue[]
  /**
   * stats: 规范化后文档的统计信息
   */
  stats: ImportStats
}

/**
 * 识别到的输入类型：
 * import-doc 为 homepage-import/v1；homely 为 Homely 的 Links JSON；
 * app-backup 为本应用的完整备份；netscape 为浏览器书签 HTML；unknown 无法识别
 */
export type InputFormat = 'import-doc' | 'homely' | 'app-backup' | 'netscape' | 'unknown'
