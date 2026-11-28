import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { analyzeInput } from '@/importers/analyze'
import { homelyToImportDocument } from '@/importers/homely'
import { extractJsonText, normalizeImportDocument, parseJsonLoose } from '@/importers/parseImportDocument'
import { importDocumentSchema } from '@/types/import'

const read = (name: string) => readFileSync(resolve(__dirname, '../docs/ai-import/examples', name), 'utf8')
const readJson = (name: string): unknown => JSON.parse(read(name))

describe('docs/ai-import 示例', () => {
  for (const name of ['output-keep-structure.json', 'output-flatten.json', 'output-by-page.json']) {
    it(`${name} 能通过 zod 校验且解析无错误`, () => {
      const value = readJson(name)
      expect(importDocumentSchema.safeParse(value).success).toBe(true)
      const result = normalizeImportDocument(value)
      expect(result.issues.filter((i) => i.level === 'error')).toEqual([])
      expect(result.doc).not.toBeNull()
    })
  }

  it('三种整理方式的链接总数一致', () => {
    const counts = ['output-keep-structure.json', 'output-flatten.json', 'output-by-page.json'].map(
      (n) => normalizeImportDocument(readJson(n)).stats.links,
    )
    expect(new Set(counts).size).toBe(1)
  })

  it('byPage 示例拆成多个页面', () => {
    expect(normalizeImportDocument(readJson('output-by-page.json')).stats.pages).toBeGreaterThan(1)
  })
})

describe('normalizeImportDocument', () => {
  it('不合法的链接被跳过，并给出精确到字段的路径', () => {
    const result = normalizeImportDocument({
      format: 'homepage-import/v1',
      pages: [
        {
          title: '首页',
          widgets: [
            {
              type: 'linkGroup',
              title: '组',
              items: [
                { type: 'link', title: 'ok', url: 'https://example.com' },
                { type: 'link', title: 'bad', url: 'not a url' },
              ],
            },
          ],
        },
      ],
    })
    const errors = result.issues.filter((i) => i.level === 'error')
    expect(errors).toHaveLength(1)
    expect(errors[0]?.path).toBe('pages[0].widgets[0].items[1].url')
    expect(result.stats.links).toBe(1)
  })

  it('接受常见别名字段（name / href）并给出提示', () => {
    const result = normalizeImportDocument({
      pages: [{ title: 'P', widgets: [{ type: 'link', name: 'Example', href: 'example.com' }] }],
    })
    expect(result.issues.filter((i) => i.level === 'error')).toEqual([])
    const widget = result.doc?.pages[0]?.widgets[0]
    expect(widget).toMatchObject({ type: 'link', title: 'Example', url: 'https://example.com' })
    expect(result.issues.some((i) => i.level === 'warning')).toBe(true)
  })

  it('整体不是对象时返回 doc = null', () => {
    expect(normalizeImportDocument('hello').doc).toBeNull()
  })
})

describe('JSON 提取', () => {
  it('去掉 ```json 围栏和前后的解释文字', () => {
    const text = '好的，结果如下：\n```json\n{"a": 1}\n```\n希望有帮助'
    expect(extractJsonText(text)).toBe('{"a": 1}')
    expect(parseJsonLoose(text)).toEqual({ ok: true, value: { a: 1 } })
  })

  it('不是 JSON 时给出失败信息', () => {
    const result = parseJsonLoose('{oops')
    expect(result.ok).toBe(false)
  })
})

describe('Homely 导入', () => {
  const source = readJson('homely-source.json')

  it('block → 链接组；button url → 链接；button menu → 文件夹；字符串菜单项 → 分隔标题', () => {
    const doc = normalizeImportDocument(homelyToImportDocument(source))
    expect(doc.issues.filter((i) => i.level === 'error')).toEqual([])
    const page = doc.doc?.pages[0]
    expect(page?.title).toBe('首页')
    const search = page?.widgets[0]
    expect(search).toMatchObject({ type: 'linkGroup', title: '搜索' })
    if (search?.type !== 'linkGroup') throw new Error('应为 linkGroup')
    expect(search.items[0]).toMatchObject({ type: 'link', title: 'Google', openInNewTab: true })
    const folder = search.items[1]
    expect(folder).toMatchObject({ type: 'folder', title: 'Google 家族' })
    if (folder?.type !== 'folder') throw new Error('应为 folder')
    expect(folder.children.map((c) => c.type)).toEqual(['link', 'heading', 'link'])
  })

  it('analyzeInput 自动识别 Homely 格式', () => {
    const analysis = analyzeInput(read('homely-source.json'))
    expect(analysis.format).toBe('homely')
    expect(analysis.result?.stats.links).toBe(4)
  })

  it('analyzeInput 识别本应用的 homepage-import 文档', () => {
    expect(analyzeInput(read('output-flatten.json')).format).toBe('import-doc')
  })
})

describe('书签 HTML', () => {
  const html = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<DL><p>
  <DT><H3>书签栏</H3>
  <DL><p>
    <DT><A HREF="https://github.com">GitHub</A>
    <DT><H3>工具</H3>
    <DL><p>
      <DT><A HREF="https://example.com/a">A</A>
      <DT><A HREF="javascript:void(0)">脚本</A>
    </DL><p>
  </DL><p>
</DL><p>`

  it('根文件夹变页面，子文件夹变链接组，javascript: 书签被跳过并提示', () => {
    const analysis = analyzeInput(html)
    expect(analysis.format).toBe('netscape')
    const result = analysis.result
    expect(result?.stats.pages).toBe(1)
    expect(result?.stats.links).toBe(2)
    expect(result?.issues.some((i) => i.level === 'warning' && i.message.includes('跳过'))).toBe(true)
  })
})
