import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'

function crc32(buf) {
  let crc = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i]
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
    }
  }
  return (crc ^ 0xffffffff) >>> 0
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length, 0)
  const typeBuf = Buffer.from(type, 'ascii')
  const crcBuf = Buffer.alloc(4)
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0)
  return Buffer.concat([len, typeBuf, data, crcBuf])
}

function generatePng(size) {
  const raw = Buffer.alloc(size * (size * 4 + 1))
  const cx = size / 2
  const cy = size / 2
  const radius = size * 0.44
  const innerRadius = size * 0.30
  const dotRadius = size * 0.12

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1)
    raw[rowStart] = 0 // filter type None
    for (let x = 0; x < size; x++) {
      const idx = rowStart + 1 + x * 4
      const dx = x - cx
      const dy = y - cy
      const dist = Math.hypot(dx, dy)

      // Rounded square mask
      const nx = Math.abs(dx) / (size * 0.46)
      const ny = Math.abs(dy) / (size * 0.46)
      const cornerDist = Math.hypot(Math.max(nx - 0.62, 0), Math.max(ny - 0.62, 0))

      if (nx <= 1 && ny <= 1 && cornerDist <= 0.38) {
        // Dark indigo background gradient
        const t = (x + y) / (2 * size)
        let r = Math.round(13 + 22 * t)
        let g = Math.round(20 + 28 * t)
        let b = Math.round(42 + 64 * t)
        let a = 255

        // Soft edge anti-aliasing
        if (cornerDist > 0.35) {
          a = Math.round(255 * Math.max(0, (0.38 - cornerDist) / 0.03))
        }

        // Shield / Signal ring (emerald -> indigo)
        const angle = Math.atan2(dy, dx)
        if (dist <= radius && dist >= innerRadius && !(angle > 0.5 && angle < 1.3)) {
          const gMix = (Math.sin(angle) + 1) / 2
          r = Math.round(52 * gMix + 99 * (1 - gMix))
          g = Math.round(211 * gMix + 102 * (1 - gMix))
          b = Math.round(153 * gMix + 241 * (1 - gMix))
        }

        // Center glowing dot
        if (dist <= dotRadius) {
          r = 224
          g = 247
          b = 250
        } else if (dist <= dotRadius + size * 0.035) {
          const glow = 1 - (dist - dotRadius) / (size * 0.035)
          r = Math.round(r * (1 - glow) + 52 * glow)
          g = Math.round(g * (1 - glow) + 211 * glow)
          b = Math.round(b * (1 - glow) + 153 * glow)
        }

        raw[idx] = r
        raw[idx + 1] = g
        raw[idx + 2] = b
        raw[idx + 3] = a
      } else {
        raw[idx] = 0
        raw[idx + 1] = 0
        raw[idx + 2] = 0
        raw[idx + 3] = 0
      }
    }
  }

  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  const idat = zlib.deflateSync(raw)
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0))
  ])
}

function wrapPngAsIco(pngBuffer) {
  // ICONDIR (6 bytes)
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0) // reserved
  header.writeUInt16LE(1, 2) // type: 1 = ICO
  header.writeUInt16LE(1, 4) // count: 1 image

  // ICONDIRENTRY (16 bytes)
  const entry = Buffer.alloc(16)
  entry.writeUInt8(0, 0) // width: 0 = 256px
  entry.writeUInt8(0, 1) // height: 0 = 256px
  entry.writeUInt8(0, 2) // color count
  entry.writeUInt8(0, 3) // reserved
  entry.writeUInt16LE(1, 4) // planes
  entry.writeUInt16LE(32, 6) // bit depth
  entry.writeUInt32LE(pngBuffer.length, 8) // image size in bytes
  entry.writeUInt32LE(22, 12) // offset (6 + 16)

  return Buffer.concat([header, entry, pngBuffer])
}

const pngData = generatePng(256)
const outPngPath = path.resolve(process.cwd(), 'resources', 'icon.png')
const outIcoPath = path.resolve(process.cwd(), 'resources', 'icon.ico')
fs.mkdirSync(path.dirname(outPngPath), { recursive: true })
fs.writeFileSync(outPngPath, pngData)
fs.writeFileSync(outIcoPath, wrapPngAsIco(pngData))
console.log(`Generated icon at ${outPngPath} and ${outIcoPath}`)
