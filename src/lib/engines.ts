import { t } from '@/i18n'

export interface SearchEngine {
  /**
   * id: 搜索引擎标识
   */
  id: string
  /**
   * label: 显示名称
   */
  label: string
  /**
   * url: 生成搜索地址
   */
  url: (query: string) => string
}

export const SEARCH_ENGINES: SearchEngine[] = [
  { id: 'google', label: 'Google', url: (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}` },
  { id: 'bing', label: 'Bing', url: (q) => `https://www.bing.com/search?q=${encodeURIComponent(q)}` },
  {
    id: 'baidu',
    // 用 getter：每次读取时按当前界面语言翻译
    get label() {
      return t('百度')
    },
    url: (q) => `https://www.baidu.com/s?wd=${encodeURIComponent(q)}`,
  },
  { id: 'duckduckgo', label: 'DuckDuckGo', url: (q) => `https://duckduckgo.com/?q=${encodeURIComponent(q)}` },
]

export function getEngine(id: string): SearchEngine {
  return SEARCH_ENGINES.find((e) => e.id === id) ?? (SEARCH_ENGINES[0] as SearchEngine)
}
