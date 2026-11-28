/**
 * 生成扩展自身的图标（工具栏 / 扩展管理页 / 商店用），输出到 src/public/icon/{尺寸}.png。
 * 不依赖任何图像库：用有向距离场画圆角矩形 + 超采样抗锯齿，再手写 PNG 编码。
 * 设计：靛蓝到蓝色的渐变底，上面是三块白色"便当格"，对应页面里的磁贴布局。
 *
 * 运行：pnpm gen:icons:app
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateSync } from 'node:zlib'

const SIZES = [16, 32, 48, 96, 128]
const SUPERSAMPLE = 4

const FROM = [79, 70, 229] // #4f46e5
const TO = [37, 99, 235] // #2563eb

interface Tile {
  /**
   * x0,y0,x1,y1: 磁贴在 0~1 单位正方形里的左上、右下坐标
   */
  x0: number
  y0: number
  x1: number
  y1: number
  /**
   * alpha: 白色的不透明度
   */
  alpha: number
}

/** 圆角矩形的有向距离：负数在内部，正数在外部 */
function sdRoundRect(px: number, py: number, x0: number, y0: number, x1: number, y1: number, r: number): number {
  const cx = (x0 + x1) / 2
  const cy = (y0 + y1) / 2
  const qx = Math.abs(px - cx) - (x1 - x0) / 2 + r
  const qy = Math.abs(py - cy) - (y1 - y0) / 2 + r
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r
}

function layoutTiles(size: number): { tiles: Tile[]; radius: number } {
  // 小尺寸时留白少一点、间距小一点，否则图案会糊成一片
  const small = size <= 32
  const m = small ? 0.17 : 0.21
  const gap = small ? 0.07 : 0.065
  const mid = 0.5
  const top = { x0: m, y0: m, x1: 1 - m, y1: mid - gap / 2 }
  const bottomY = { y0: mid + gap / 2, y1: 1 - m }
  return {
    radius: small ? 0.05 : 0.07,
    tiles: [
      { ...top, alpha: 1 },
      { x0: m, x1: mid - gap / 2, ...bottomY, alpha: 1 },
      { x0: mid + gap / 2, x1: 1 - m, ...bottomY, alpha: 0.6 },
    ],
  }
}

function render(size: number): Buffer {
  const { tiles, radius } = layoutTiles(size)
  const raw = Buffer.alloc((size * 4 + 1) * size)
  const samples = SUPERSAMPLE * SUPERSAMPLE

  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0 // 每行的滤波类型：无
    for (let x = 0; x < size; x++) {
      let r = 0
      let g = 0
      let b = 0
      let a = 0
      for (let sy = 0; sy < SUPERSAMPLE; sy++) {
        for (let sx = 0; sx < SUPERSAMPLE; sx++) {
          const u = (x + (sx + 0.5) / SUPERSAMPLE) / size
          const v = (y + (sy + 0.5) / SUPERSAMPLE) / size
          if (sdRoundRect(u, v, 0, 0, 1, 1, 0.22) > 0) continue

          const t = (u + v) / 2
          let cr = FROM[0]! + (TO[0]! - FROM[0]!) * t
          let cg = FROM[1]! + (TO[1]! - FROM[1]!) * t
          let cb = FROM[2]! + (TO[2]! - FROM[2]!) * t
          for (const tile of tiles) {
            if (sdRoundRect(u, v, tile.x0, tile.y0, tile.x1, tile.y1, radius) <= 0) {
              cr += (255 - cr) * tile.alpha
              cg += (255 - cg) * tile.alpha
              cb += (255 - cb) * tile.alpha
            }
          }
          r += cr
          g += cg
          b += cb
          a += 1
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
  header[8] = 8 // 位深
  header[9] = 6 // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(render(size), { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const outDir = resolve(dirname(fileURLToPath(import.meta.url)), '../src/public/icon')
mkdirSync(outDir, { recursive: true })
for (const size of SIZES) {
  const file = resolve(outDir, `${size}.png`)
  writeFileSync(file, encodePng(size))
  console.log(`已生成 ${file}`)
}
