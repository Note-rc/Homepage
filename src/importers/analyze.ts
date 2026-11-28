import { t } from '@/i18n'
import { isAppData, sanitizeAppData } from '@/lib/appData'
import type { AppData } from '@/types/data'
import { bookmarksToImportDocument, isNetscapeHtml, parseNetscapeHtml, type BookmarkNode } from './bookmarks'
import { homelyToImportDocument, isHomelyLinks } from './homely'
import { normalizeImportDocument, parseJsonLoose } from './parseImportDocument'
import type { ImportIssue, InputFormat, ParseResult } from './types'

export interface AnalyzeResult {
  /**
   * format: 识别到的输入类型
   */
  format: InputFormat
  /**
   * result: 解析结果；app-backup 与无法解析时为 null
   */
  result: ParseResult | null
  /**
   * backup: 识别为完整备份时的数据，走"恢复备份"流程而不是导入流程
   */
  backup?: AppData
  /**
   * fatal: 整体无法解析时的原因（如不是合法 JSON）
   */
  fatal?: string
}

function isObj(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 书签树转成统一的解析结果，并把"跳过了非网页书签"作为 warning 带上 */
export function analyzeBookmarkTree(roots: BookmarkNode[], source: string): ParseResult {
  const { doc, skipped } = bookmarksToImportDocument(roots, source)
  const result = normalizeImportDocument(doc)
  if (skipped > 0) {
    const issue: ImportIssue = {
      path: 'bookmarks',
      message: t('已跳过 {count} 个非网页书签（javascript:、chrome:// 等）', { count: skipped }),
      level: 'warning',
    }
    result.issues.unshift(issue)
  }
  return result
}

/**
 * 自动识别输入内容并解析：
 *  - 以 < 开头：Netscape 书签 HTML
 *  - JSON：homepage-import/v1、Homely Links JSON、本应用的完整备份
 */
export function analyzeInput(input: string): AnalyzeResult {
  const trimmed = input.trim()
  if (!trimmed) return { format: 'unknown', result: null, fatal: t('内容为空') }

  if (trimmed.startsWith('<')) {
    if (!isNetscapeHtml(trimmed)) {
      return { format: 'unknown', result: null, fatal: t('看起来是 HTML，但不是浏览器导出的书签文件') }
    }
    const roots = parseNetscapeHtml(trimmed)
    return { format: 'netscape', result: analyzeBookmarkTree(roots, 'bookmarks-html') }
  }

  const parsed = parseJsonLoose(trimmed)
  if (!parsed.ok) return { format: 'unknown', result: null, fatal: parsed.message }
  const value = parsed.value

  if (isObj(value) && Array.isArray(value.pages) && 'schemaVersion' in value && 'deviceId' in value) {
    if (isAppData(value)) return { format: 'app-backup', result: null, backup: sanitizeAppData(value) }
  }

  if (isHomelyLinks(value)) {
    const doc = homelyToImportDocument(value)
    return { format: 'homely', result: normalizeImportDocument(doc) }
  }

  if (isObj(value) && (value.format !== undefined || Array.isArray(value.pages))) {
    return { format: 'import-doc', result: normalizeImportDocument(value) }
  }

  return {
    format: 'unknown',
    result: null,
    fatal: t(
      '无法识别的数据格式。支持：homepage-import/v1 文档、Homely Links JSON、浏览器书签 HTML、本应用的完整备份。其他来源的数据可以用「AI 导入助手」转换。',
    ),
  }
}

/** 把解析问题格式化成可以直接粘贴给 AI 的文本 */
export function formatIssuesForAi(issues: ImportIssue[]): string {
  const lines = issues.map((i) => `- [${i.level === 'error' ? t('错误') : t('警告')}] ${i.path}: ${i.message}`)
  return lines.join('\n')
}
