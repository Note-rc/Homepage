// docs/ai-import 是导入格式的唯一事实来源，构建时通过 ?raw 打包进扩展
import promptTemplate from '../../docs/ai-import/prompt.md?raw'
import fixTemplate from '../../docs/ai-import/fix-prompt.md?raw'
import fieldGuide from '../../docs/ai-import/field-guide.md?raw'
import schemaText from '../../docs/ai-import/schema.v1.json?raw'
import exampleKeep from '../../docs/ai-import/examples/output-keep-structure.json?raw'
import exampleFlatten from '../../docs/ai-import/examples/output-flatten.json?raw'
import exampleByPage from '../../docs/ai-import/examples/output-by-page.json?raw'

export type StrategyId = 'keep' | 'flatten' | 'byPage' | 'regroup' | 'dedupe'

export interface Strategy {
  /**
   * id: 策略标识
   */
  id: StrategyId
  /**
   * label: 界面显示名称
   */
  label: string
  /**
   * desc: 界面显示的一句话说明
   */
  desc: string
  /**
   * example: 提示词里附带的示例 JSON
   */
  example: string
  /**
   * instruction: 写进提示词的整理策略正文，{{maxPages}} 会被替换
   */
  instruction: string
}

export const STRATEGIES: Strategy[] = [
  {
    id: 'keep',
    label: '保持原结构',
    desc: '原来的每个分组变成链接组，下拉菜单变成文件夹，全部放在一个页面',
    example: exampleKeep,
    instruction:
      '保持原结构：原来的每个分组（block / 文件夹）变成一个 `linkGroup`；带下拉菜单的按钮变成 `folder`；菜单里的分隔标题变成 `heading`。全部放进同一个页面，页面名称叫「首页」。',
  },
  {
    id: 'flatten',
    label: '全部链接展开',
    desc: '每个链接都变成独立的单链接磁贴，原分组名记在标签里',
    example: exampleFlatten,
    instruction:
      '全部链接展开：不要使用 `linkGroup`，每个链接都输出成独立的 `link` 组件。把原来的分组名写进 `tags`（多级分组就写多个标签）。全部放进同一个页面，页面名称叫「全部链接」。',
  },
  {
    id: 'byPage',
    label: '每个分组一页',
    desc: '原来的每个分组变成一个页面，页内展开成单链接',
    example: exampleByPage,
    instruction:
      '每个分组一页：原来的每个分组（block / 顶层文件夹）变成一个 `page`，页面名称取分组名；页内把链接展开成独立的 `link` 组件（下拉菜单或子文件夹里的链接一并展开，并用 `tags` 记录它们原来的文件夹名）。',
  },
  {
    id: 'regroup',
    label: '按主题重新归类',
    desc: '让 AI 忽略原有分组，按网站用途重新分类',
    example: exampleKeep,
    instruction:
      '按主题重新归类：忽略原有分组，按网站用途自行归类，最多 {{maxPages}} 个页面；每个页面里用若干个 `linkGroup`，每组不超过 12 个链接，分类名要简短明确。最常用的 5 到 8 个站点可以输出成独立的 `link` 放在第一页。无法归类的放进名为「未分类」的页面。',
  },
  {
    id: 'dedupe',
    label: '仅清洗去重',
    desc: '结构不变，只合并重复网址、修正标题和协议',
    example: exampleKeep,
    instruction:
      '仅清洗去重：保持原有结构不变；合并重复的网址（保留第一次出现的位置）；修正明显的标题错别字；补全缺失的协议。不要新增或删除其他内容。',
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
}

const RAW_PLACEHOLDER = '（请把需要转换的原始数据粘贴在这里）'

/** JSON Schema 压成单行，省 token */
function compactSchema(): string {
  try {
    return JSON.stringify(JSON.parse(schemaText))
  } catch {
    return schemaText
  }
}

function fill(template: string, values: Record<string, string>): string {
  // 用函数形式替换，避免替换内容里的 $ 被当成特殊替换模式
  return template.replace(/\{\{(\w+)\}\}/g, (match, key: string) => values[key] ?? match)
}

/** 生成「复制给 AI」的完整提示词 */
export function buildPrompt({ strategy, maxPages = 5, rawData }: BuildPromptOptions): string {
  const info = STRATEGIES.find((s) => s.id === strategy) ?? (STRATEGIES[0] as (typeof STRATEGIES)[number])
  return fill(promptTemplate, {
    FIELD_GUIDE: fieldGuide.trim(),
    SCHEMA: compactSchema(),
    EXAMPLE: info.example.trim(),
    STRATEGY: info.instruction.replace('{{maxPages}}', String(maxPages)),
    RAW_DATA: rawData?.trim() ? `\`\`\`\n${rawData.trim()}\n\`\`\`` : RAW_PLACEHOLDER,
  })
}

/** 生成「把校验错误发回给 AI 修复」的提示词 */
export function buildFixPrompt(issuesText: string): string {
  return fill(fixTemplate, { ISSUES: issuesText })
}
