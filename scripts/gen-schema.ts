/**
 * 从 zod schema 生成 docs/ai-import/schema.v1.json（中文描述）和 docs/ai-import/en/schema.v1.json（英文描述）。
 * schema 的修改入口是 src/types/import.ts，改完后运行：pnpm gen:schema
 *
 * 英文版不是再建一份 zod schema（同一个 .meta({ id }) 不能重复注册），
 * 而是把生成结果里的中文 description 按下面的对照表换成英文。
 * src/types/import.ts 里新增或修改了 describe 文案时，这里也要补上对应的翻译，否则脚本会报错。
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import { importDocumentSchema } from '../src/types/import'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/** 中文 description → 英文 description */
const DESCRIPTIONS_EN: Record<string, string> = {
  '固定值 "homepage-import/v1"': 'Fixed value "homepage-import/v1"',
  '来源说明，不影响导入结果': 'Where the data came from; does not affect the import',
  '来源名称，如 homely': 'Name of the source, e.g. homely',
  '备注，如 "按分组分页"': 'A note, e.g. "one page per group"',
  '页面列表，按数组顺序排列': 'The pages, in array order',
  'Homepage 导入文档 v1': 'Homepage import document v1',
  '页面名称，必填': 'Page name, required',
  '页面内的组件，按数组顺序自动排布，不需要坐标': 'Widgets on the page, laid out automatically in array order; no coordinates needed',
  '一个页面': 'A page',
  '固定为 "link"，表示单个网站': 'Always "link": a single website',
  '显示名称，必填': 'Display name, required',
  '网址，必填；缺少协议时自动补 https://': 'URL, required; https:// is added when the scheme is missing',
  '图标：auto（默认，按域名匹配常用网站 logo，否则用 favicon）| preset:<id> | emoji:<字符> | text:<1到2个字符> | url:<图片地址>':
    'Icon: auto (default; matches a well-known site logo by domain, otherwise uses the favicon) | preset:<id> | emoji:<character> | text:<1 to 2 characters> | url:<image address>',
  '强调色，十六进制（如 #4f46e5）或 primary/success/danger/warning/info/light/dark':
    'Accent color: hex (e.g. #4f46e5) or primary/success/danger/warning/info/light/dark',
  '是否新标签页打开，默认 false': 'Whether to open in a new tab, default false',
  '标签，仅用于搜索，可用来保留原分组信息': 'Tags, used only for search; can be used to keep the original grouping',
  '仅对页面上独立的 link 生效：S 为 1×1 小磁贴，M 为 2×1 横条，L 为 2×2 大磁贴，默认 S':
    'Only for a standalone link on a page: S is a 1×1 small tile, M a 2×1 bar, L a 2×2 large tile; default S',
  '单个网站': 'A single website',
  '固定为 "linkGroup"，表示带标题的链接列表': 'Always "linkGroup": a titled list of links',
  '分组标题，必填': 'Group title, required',
  '分组内节点，按顺序显示': 'Nodes in the group, shown in order',
  '带标题的链接列表': 'A titled list of links',
  '固定为 "folder"，表示下拉文件夹': 'Always "folder": a drop-down folder',
  '文件夹名称，必填': 'Folder name, required',
  '文件夹内的 link 或 heading，不允许再嵌套 folder': 'link or heading items inside the folder; folders cannot be nested',
  '下拉文件夹': 'A drop-down folder',
  '固定为 "heading"，仅作为分隔标题': 'Always "heading": only a separator heading',
  '标题文字，必填': 'Heading text, required',
  '分隔标题，没有链接': 'A separator heading without a link',
  '固定为 "rss"，表示一个 RSS / Atom 订阅': 'Always "rss": an RSS / Atom subscription',
  '组件标题，必填': 'Widget title, required',
  '订阅地址（RSS / Atom 的 feed 地址），必填；缺少协议时自动补 https://':
    'Feed address (the RSS / Atom feed URL), required; https:// is added when the scheme is missing',
  'RSS 订阅，显示订阅源的最新文章': 'An RSS subscription that shows the latest articles of a feed',
  '内置组件类型；weather 为天气，自动定位当前位置': 'Built-in widget type; weather shows the weather and locates the current position automatically',
  '内置组件，无需其他字段': 'A built-in widget; no other fields needed',
}

/** 递归把所有 description 换成英文；遇到对照表里没有的中文描述就抛错，免得英文版里混进中文 */
function translateDescriptions(node: unknown, missing: Set<string>): unknown {
  if (Array.isArray(node)) return node.map((item) => translateDescriptions(item, missing))
  if (typeof node !== 'object' || node === null) return node
  return Object.fromEntries(
    Object.entries(node).map(([key, value]) => {
      if (key === 'description' && typeof value === 'string') {
        const en = DESCRIPTIONS_EN[value]
        if (en === undefined) missing.add(value)
        return [key, en ?? value]
      }
      return [key, translateDescriptions(value, missing)]
    }),
  )
}

async function write(file: string, schema: unknown): Promise<void> {
  const out = resolve(root, file)
  await mkdir(dirname(out), { recursive: true })
  await writeFile(out, `${JSON.stringify(schema, null, 2)}\n`)
  console.log(`已生成 ${out}`)
}

// schema 里用 .meta({ id }) 命名了 link / heading 等公共定义，输出为 definitions + $ref，体积更小，粘给 AI 时更省 token
const schema = z.toJSONSchema(importDocumentSchema, { target: 'draft-7' })
const missing = new Set<string>()
const schemaEn = translateDescriptions(schema, missing)
if (missing.size > 0) {
  throw new Error(`下面这些 description 还没有英文翻译，请补到 scripts/gen-schema.ts 的 DESCRIPTIONS_EN：\n${[...missing].map((m) => `  - ${m}`).join('\n')}`)
}

await write('docs/ai-import/schema.v1.json', schema)
await write('docs/ai-import/en/schema.v1.json', schemaEn)
