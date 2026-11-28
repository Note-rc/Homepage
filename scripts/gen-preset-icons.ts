/**
 * 生成常用网站的 logo 资源：
 *  - 有 simple-icons slug 的，把 SVG path 与品牌色写进 src/presets/icons.generated.ts
 *  - 没有的，从 favicon 服务抓取 PNG 到 src/public/preset-icons/<id>.png
 *  - 抓取失败的会在运行时回退到浏览器 favicon / 文字图标
 *
 * 用法：pnpm gen:icons            （已存在的 PNG 不会重复下载）
 *       pnpm gen:icons -- --force （强制重新下载）
 */
import { mkdir, writeFile, access } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as simpleIcons from 'simple-icons'
import { SITE_PRESETS } from '../src/presets/sites'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const pngDir = resolve(root, 'src/public/preset-icons')
const outFile = resolve(root, 'src/presets/icons.generated.ts')
const force = process.argv.includes('--force')

interface SvgIcon {
  path: string
  hex: string
}

function siKey(slug: string): string {
  return `si${slug.charAt(0).toUpperCase()}${slug.slice(1)}`
}

async function exists(file: string): Promise<boolean> {
  try {
    await access(file)
    return true
  } catch {
    return false
  }
}

async function downloadFavicon(domain: string): Promise<Uint8Array | null> {
  const url = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(15000) })
    if (!res.ok) return null
    const type = res.headers.get('content-type') ?? ''
    if (!type.startsWith('image/')) return null
    const buf = new Uint8Array(await res.arrayBuffer())
    return buf.length > 200 ? buf : null
  } catch {
    return null
  }
}

async function main() {
  await mkdir(pngDir, { recursive: true })
  const svgIcons: Record<string, SvgIcon> = {}
  const pngIds: string[] = []
  const failed: string[] = []

  const store = simpleIcons as unknown as Record<string, { path: string; hex: string } | undefined>

  for (const preset of SITE_PRESETS) {
    const si = preset.si ? store[siKey(preset.si)] : undefined
    if (si) {
      svgIcons[preset.id] = { path: si.path, hex: si.hex }
      continue
    }
    if (preset.si) console.warn(`[warn] ${preset.id}: simple-icons 中没有 ${preset.si}，改用 favicon`)
    const file = resolve(pngDir, `${preset.id}.png`)
    if (!force && (await exists(file))) {
      pngIds.push(preset.id)
      continue
    }
    const data = await downloadFavicon(preset.domains[0] ?? preset.url)
    if (data) {
      await writeFile(file, data)
      pngIds.push(preset.id)
      console.log(`[ok] ${preset.id} <- ${preset.domains[0]}`)
    } else {
      failed.push(preset.id)
      console.warn(`[fail] ${preset.id} (${preset.domains[0]})`)
    }
  }

  const source = `// 由 scripts/gen-preset-icons.ts 生成，请勿手改。重新生成：pnpm gen:icons
export interface PresetSvgIcon {
  /** path: simple-icons 的 SVG path（24x24 viewBox） */
  path: string
  /** hex: 品牌色，不带 # */
  hex: string
}

export const PRESET_SVG_ICONS: Record<string, PresetSvgIcon> = ${JSON.stringify(svgIcons, null, 2)}

/** 在 public/preset-icons/<id>.png 有位图 logo 的预设 id */
export const PRESET_PNG_IDS: string[] = ${JSON.stringify(pngIds.sort())}
`
  await writeFile(outFile, source)
  console.log(`\nSVG: ${Object.keys(svgIcons).length}，PNG: ${pngIds.length}，失败: ${failed.length}`)
  if (failed.length) console.log('失败列表:', failed.join(', '))
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
