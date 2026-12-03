/**
 * 生成扩展自身的图标（工具栏 / 扩展管理页 / 商店用）。
 * 不依赖图像库：有向距离场画圆角矩形 + 超采样抗锯齿，再手写 PNG。
 *
 * 设计：靛蓝→蓝色渐变底上的三块白色「便当格」，对应新标签页的磁贴布局。
 * Chrome Web Store 要求：方形图标内容约 96×96，四周各留 16px 透明边距（总计 128×128）；
 * 不要画外框、不要大阴影；在浅色 / 深色底上都要能看清。
 *
 * 运行：pnpm gen:icons:app
 * 额外输出：docs/chrome-web-store/store-icon-128.png（Dashboard 上传用）
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateSync } from 'node:zlib'

const SIZES = [16, 32, 48, 96, 128]
const SUPERSAMPLE = 4

/** 与应用默认背景气质一致的靛蓝→蓝 */
const FROM = [67, 56, 202] // #4338ca
const TO = [37, 99, 235] // #2563eb
const HIGHLIGHT = [165, 180, 252] // #a5b4fc，左上柔光

interface Tile {
  /**
   * x0,y0,x1,y1: 磁贴在图标内容区（0~1）里的左上、右下
   */
  x0: number
  y0: number
  x1: number
  y1: number
  /**
   * alpha: 白色不透明度
   */
  alpha: number
}

/** 圆角矩形有向距离：负=内，正=外 */
function sdRoundRect(px: number, py: number, x0: number, y0: number, x1: number, y1: number, r: number): number {
  const cx = (x0 + x1) / 2
  const cy = (y0 + y1) / 2
  const qx = Math.abs(px - cx) - (x1 - x0) / 2 + r
  const qy = Math.abs(py - cy) - (y1 - y0) / 2 + r
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r
}

/**
 * 内容区相对整张画布的边距比例。
 * 128：按商店规范约 16/128；越小的尺寸略收紧，避免工具栏上糊成一团。
 */
function contentInset(size: number): number {
  if (size >= 128) return 16 / 128
  if (size >= 96) return 12 / 96
  if (size >= 48) return 5 / 48
  if (size >= 32) return 3 / 32
  return 1.5 / 16
}

function layoutTiles(size: number): { tiles: Tile[]; radius: number; plateRadius: number } {
  const small = size <= 32
  const m = small ? 0.16 : 0.18
  const gap = small ? 0.07 : 0.06
  const mid = 0.5
  const top = { x0: m, y0: m, x1: 1 - m, y1: mid - gap / 2 }
  const bottomY = { y0: mid + gap / 2, y1: 1 - m }
  return {
    plateRadius: 0.22,
    radius: small ? 0.055 : 0.08,
    tiles: [
      { ...top, alpha: 1 },
      { x0: m, x1: mid - gap / 2, ...bottomY, alpha: 1 },
      { x0: mid + gap / 2, x1: 1 - m, ...bottomY, alpha: 0.55 },
    ],
  }
}

function samplePixel(u: number, v: number, size: number): [number, number, number, number] {
  const inset = contentInset(size)
  const span = 1 - 2 * inset
  // 画布坐标 → 内容区 0~1；内容区外全透明（商店要求的 padding）
  const cu = (u - inset) / span
  const cv = (v - inset) / span
  if (cu < 0 || cv < 0 || cu > 1 || cv > 1) return [0, 0, 0, 0]

  const { tiles, radius, plateRadius } = layoutTiles(size)
  const plate = sdRoundRect(cu, cv, 0, 0, 1, 1, plateRadius)
  // 只在圆角板内部（含 1px 级抗锯齿）上色，不往 padding 扩散
  if (plate > 0.02) return [0, 0, 0, 0]

  // 极轻的外缘亮度，深色底上更清晰；不是大投影
  const edgeGlow = plate > 0 ? Math.max(0, 1 - plate / 0.02) * 0.28 : 0

  const t = (cu + cv) / 2
  let cr = FROM[0]! + (TO[0]! - FROM[0]!) * t
  let cg = FROM[1]! + (TO[1]! - FROM[1]!) * t
  let cb = FROM[2]! + (TO[2]! - FROM[2]!) * t

  // 左上柔光，增加一点立体感
  const glow = Math.max(0, 1 - Math.hypot(cu - 0.18, cv - 0.16) / 0.7) * 0.28
  cr += (HIGHLIGHT[0]! - cr) * glow
  cg += (HIGHLIGHT[1]! - cg) * glow
  cb += (HIGHLIGHT[2]! - cb) * glow

  for (const tile of tiles) {
    if (sdRoundRect(cu, cv, tile.x0, tile.y0, tile.x1, tile.y1, radius) <= 0) {
      cr += (255 - cr) * tile.alpha
      cg += (255 - cg) * tile.alpha
      cb += (255 - cb) * tile.alpha
    }
  }

  if (edgeGlow > 0) {
    cr += (255 - cr) * edgeGlow
    cg += (255 - cg) * edgeGlow
    cb += (255 - cb) * edgeGlow
  }

  const cover = plate <= 0 ? 1 : Math.max(0, 1 - plate / 0.02)
  return [cr, cg, cb, cover]
}

function render(size: number): Buffer {
  const raw = Buffer.alloc((size * 4 + 1) * size)
  const samples = SUPERSAMPLE * SUPERSAMPLE

  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0
    for (let x = 0; x < size; x++) {
      let r = 0
      let g = 0
      let b = 0
      let a = 0
      for (let sy = 0; sy < SUPERSAMPLE; sy++) {
        for (let sx = 0; sx < SUPERSAMPLE; sx++) {
          const u = (x + (sx + 0.5) / SUPERSAMPLE) / size
          const v = (y + (sy + 0.5) / SUPERSAMPLE) / size
          const [cr, cg, cb, ca] = samplePixel(u, v, size)
          if (ca <= 0) continue
          r += cr * ca
          g += cg * ca
          b += cb * ca
          a += ca
        }
      }
      const offset = y * (size * 4 + 1) + 1 + x * 4
      if (a > 0) {
        raw[offset] = Math.round(r / a)
        raw[offset + 1] = Math.round(g / a)
        raw[offset + 2] = Math.round(b / a)
      }
      raw[offset + 3] = Math.round((a / samples) * 255)
    }
  }
  return raw
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function crc32(buf: Buffer): number {
  let c = 0xffffffff
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff]! ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, crc])
}

function encodePng(size: number): Buffer {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  header[8] = 8
  header[9] = 6 // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(render(size), { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = resolve(root, 'src/public/icon')
const storeDir = resolve(root, 'docs/chrome-web-store')
mkdirSync(outDir, { recursive: true })
mkdirSync(storeDir, { recursive: true })

for (const size of SIZES) {
  const file = resolve(outDir, `${size}.png`)
  writeFileSync(file, encodePng(size))
  console.log(`已生成 ${file}`)
}

const storeIcon = encodePng(128)
writeFileSync(resolve(storeDir, 'store-icon-128.png'), storeIcon)
console.log(`已生成 ${resolve(storeDir, 'store-icon-128.png')}（Dashboard Store icon）`)
