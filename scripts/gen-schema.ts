/**
 * 从 zod schema 生成 docs/ai-import/schema.v1.json。
 * schema 的修改入口是 src/types/import.ts，改完后运行：pnpm gen:schema
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import { importDocumentSchema } from '../src/types/import'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const out = resolve(root, 'docs/ai-import/schema.v1.json')

// schema 里用 .meta({ id }) 命名了 link / heading 等公共定义，输出为 definitions + $ref，体积更小，粘给 AI 时更省 token
const schema = z.toJSONSchema(importDocumentSchema, { target: 'draft-7' })
await mkdir(dirname(out), { recursive: true })
await writeFile(out, `${JSON.stringify(schema, null, 2)}\n`)
console.log(`已生成 ${out}`)
