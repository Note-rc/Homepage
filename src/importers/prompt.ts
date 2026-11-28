// docs/ai-import 是导入格式的唯一事实来源，构建时通过 ?raw 打包进扩展
import promptTemplate from '../../docs/ai-import/prompt.md?raw'
import fixTemplate from '../../docs/ai-import/fix-prompt.md?raw'
import fieldGuide from '../../docs/ai-import/field-guide.md?raw'
import schemaText from '../../docs/ai-import/schema.v1.json?raw'
import exampleKeep from '../../docs/ai-import/examples/output-keep-structure.json?raw'
import exampleFlatten from '../../docs/ai-import/examples/output-flatten.json?raw'
import exampleByPage from '../../docs/ai-import/examples/output-by-page.json?raw'
// 英文界面使用英文版提示词、字段说明、schema 和示例（docs/ai-import/en）
import promptTemplateEn from '../../docs/ai-import/en/prompt.md?raw'
import fixTemplateEn from '../../docs/ai-import/en/fix-prompt.md?raw'
import fieldGuideEn from '../../docs/ai-import/en/field-guide.md?raw'
import schemaTextEn from '../../docs/ai-import/en/schema.v1.json?raw'
import exampleKeepEn from '../../docs/ai-import/en/examples/output-keep-structure.json?raw'
import exampleFlattenEn from '../../docs/ai-import/en/examples/output-flatten.json?raw'
import exampleByPageEn from '../../docs/ai-import/en/examples/output-by-page.json?raw'
import { getLocale, msg, type Locale, type PlainMsgKey } from '@/i18n'

export type StrategyId = 'keep' | 'flatten' | 'byPage' | 'regroup' | 'dedupe'

export interface Strategy {
  /**
   * id: 策略标识
   */
  id: StrategyId
  /**
   * label: 界面显示名称（翻译键，渲染时用 t() 翻译）
   */
  label: PlainMsgKey
  /**
   * desc: 界面显示的一句话说明（翻译键，渲染时用 t() 翻译）
   */
  desc: PlainMsgKey
  /**
   * example: 提示词里附带的示例 JSON，按语言区分
   */
  example: Record<Locale, string>
  /**
   * instruction: 写进提示词的整理策略正文，按语言区分，{{maxPages}} 会被替换
   */
  instruction: Record<Locale, string>
}

export const STRATEGIES: Strategy[] = [
  {
    id: 'keep',
    label: msg('保持原结构'),
    desc: msg('原来的每个分组变成链接组，下拉菜单变成文件夹，全部放在一个页面'),
    example: { zh: exampleKeep, en: exampleKeepEn },
    instruction: {
      zh: '保持原结构：原来的每个分组（block / 文件夹）变成一个 `linkGroup`；带下拉菜单的按钮变成 `folder`；菜单里的分隔标题变成 `heading`。全部放进同一个页面，页面名称叫「首页」。',
      en: 'Keep the original structure: turn every original group (block / folder) into a `linkGroup`; turn a button with a drop-down menu into a `folder`; turn separator headings inside a menu into `heading` items. Put everything on a single page named "Home".',
    },
  },
  {
    id: 'flatten',
    label: msg('全部链接展开'),
    desc: msg('每个链接都变成独立的单链接磁贴，原分组名记在标签里'),
    example: { zh: exampleFlatten, en: exampleFlattenEn },
    instruction: {
      zh: '全部链接展开：不要使用 `linkGroup`，每个链接都输出成独立的 `link` 组件。把原来的分组名写进 `tags`（多级分组就写多个标签）。全部放进同一个页面，页面名称叫「全部链接」。',
      en: 'Flatten all links: do not use `linkGroup`; output every link as a standalone `link` widget. Write the original group names into `tags` (one tag per level for nested groups). Put everything on a single page named "All links".',
    },
  },
  {
    id: 'byPage',
    label: msg('每个分组一页'),
    desc: msg('原来的每个分组变成一个页面，页内展开成单链接'),
    example: { zh: exampleByPage, en: exampleByPageEn },
    instruction: {
      zh: '每个分组一页：原来的每个分组（block / 顶层文件夹）变成一个 `page`，页面名称取分组名；页内把链接展开成独立的 `link` 组件（下拉菜单或子文件夹里的链接一并展开，并用 `tags` 记录它们原来的文件夹名）。',
      en: 'One page per group: turn every original group (block / top-level folder) into a `page` named after the group; inside each page, flatten the links into standalone `link` widgets (links inside drop-down menus or sub-folders are flattened too, and their original folder names are recorded in `tags`).',
    },
  },
  {
    id: 'regroup',
    label: msg('按主题重新归类'),
    desc: msg('让 AI 忽略原有分组，按网站用途重新分类'),
    example: { zh: exampleKeep, en: exampleKeepEn },
    instruction: {
      zh: '按主题重新归类：忽略原有分组，按网站用途自行归类，最多 {{maxPages}} 个页面；每个页面里用若干个 `linkGroup`，每组不超过 12 个链接，分类名要简短明确。最常用的 5 到 8 个站点可以输出成独立的 `link` 放在第一页。无法归类的放进名为「未分类」的页面。',
      en: 'Regroup by topic: ignore the original groups and categorize the sites by purpose yourself, using at most {{maxPages}} pages; use several `linkGroup` widgets per page, with no more than 12 links per group, and keep the category names short and clear. The 5 to 8 most commonly used sites can be output as standalone `link` widgets on the first page. Put anything that cannot be categorized on a page named "Uncategorized".',
    },
  },
  {
    id: 'dedupe',
    label: msg('仅清洗去重'),
    desc: msg('结构不变，只合并重复网址、修正标题和协议'),
    example: { zh: exampleKeep, en: exampleKeepEn },
    instruction: {
      zh: '仅清洗去重：保持原有结构不变；合并重复的网址（保留第一次出现的位置）；修正明显的标题错别字；补全缺失的协议。不要新增或删除其他内容。',
      en: 'Clean up and deduplicate only: keep the original structure unchanged; merge duplicate URLs (keep the first occurrence); fix obvious typos in titles; add missing URL schemes. Do not add or remove anything else.',
    },
  },
]

export interface BuildPromptOptions {
  /**
   * strategy: 整理策略
   */
  strategy: StrategyId
  /**
   * maxPages: 「按主题重新归类」时的最大页面数，默认 5
   */
  maxPages?: number
  /**
   * rawData: 要转换的原始数据；留空时保留占位提示，由用户自己拼接
   */
  rawData?: string
  /**
   * locale: 提示词语言，默认跟随当前界面语言
   */
  locale?: Locale
}

/** 每种语言对应的一整套文档，统一从 docs/ai-import 打包而来 */
const DOCS: Record<Locale, { prompt: string; fix: string; fieldGuide: string; schema: string; rawPlaceholder: string }> = {
  zh: {
    prompt: promptTemplate,
    fix: fixTemplate,
    fieldGuide,
    schema: schemaText,
    rawPlaceholder: '（请把需要转换的原始数据粘贴在这里）',
  },
  en: {
    prompt: promptTemplateEn,
    fix: fixTemplateEn,
    fieldGuide: fieldGuideEn,
    schema: schemaTextEn,
    rawPlaceholder: '(Paste the raw data to convert here)',
  },
}

/** JSON Schema 压成单行，省 token */
function compactSchema(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text))
  } catch {
    return text
  }
}

function fill(template: string, values: Record<string, string>): string {
  // 用函数形式替换，避免替换内容里的 $ 被当成特殊替换模式
  return template.replace(/\{\{(\w+)\}\}/g, (match, key: string) => values[key] ?? match)
}

/** 生成「复制给 AI」的完整提示词 */
export function buildPrompt({ strategy, maxPages = 5, rawData, locale = getLocale() }: BuildPromptOptions): string {
  const info = STRATEGIES.find((s) => s.id === strategy) ?? (STRATEGIES[0] as (typeof STRATEGIES)[number])
  const docs = DOCS[locale]
  return fill(docs.prompt, {
    FIELD_GUIDE: docs.fieldGuide.trim(),
    SCHEMA: compactSchema(docs.schema),
    EXAMPLE: info.example[locale].trim(),
    STRATEGY: info.instruction[locale].replace('{{maxPages}}', String(maxPages)),
    RAW_DATA: rawData?.trim() ? `\`\`\`\n${rawData.trim()}\n\`\`\`` : docs.rawPlaceholder,
  })
}

/** 生成「把校验错误发回给 AI 修复」的提示词 */
export function buildFixPrompt(issuesText: string, locale: Locale = getLocale()): string {
  return fill(DOCS[locale].fix, { ISSUES: issuesText })
}
