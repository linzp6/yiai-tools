import fs from 'node:fs/promises'
import path from 'node:path'
import zlib from 'node:zlib'
import { MAX_LOCAL_IMAGE_BYTES } from './constants.mjs'
import { detectImageType } from './images.mjs'
import { CliError, describeFsError } from './util.mjs'

export const MAX_MASK_DIMENSION = 4096
export const MAX_MASK_PIXELS = 4096 * 4096

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let value = n
    for (let bit = 0; bit < 8; bit += 1) {
      value = (value & 1) ? 0xedb88320 ^ (value >>> 1) : value >>> 1
    }
    table[n] = value >>> 0
  }
  return table
})()

function pngCrc32(data, start, end) {
  let value = 0xffffffff
  for (let index = start; index < end; index += 1) {
    value = CRC_TABLE[(value ^ data[index]) & 0xff] ^ (value >>> 8)
  }
  return (value ^ 0xffffffff) >>> 0
}

function pngChunk(type, data) {
  const typeBytes = Buffer.from(type, 'ascii')
  const chunk = Buffer.alloc(12 + data.length)
  chunk.writeUInt32BE(data.length, 0)
  typeBytes.copy(chunk, 4)
  data.copy(chunk, 8)
  chunk.writeUInt32BE(pngCrc32(chunk, 4, 8 + data.length), 8 + data.length)
  return chunk
}

function encodeRgbaPng(width, height, pixels) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 6
  const rowBytes = width * 4
  const scanlines = Buffer.alloc(height * (rowBytes + 1))
  for (let y = 0; y < height; y += 1) {
    pixels.copy(scanlines, y * (rowBytes + 1) + 1, y * rowBytes, (y + 1) * rowBytes)
  }
  return Buffer.concat([
    PNG_SIGNATURE,
    pngChunk('IHDR', header),
    pngChunk('IDAT', zlib.deflateSync(scanlines)),
    pngChunk('IEND', Buffer.alloc(0)),
  ])
}

function invalidImage(message) {
  return new CliError(message, { code: 'unreadable_image_dimensions' })
}

function readPngDimensions(data) {
  if (data.length < 24 || data.readUInt32BE(8) !== 13 || data.subarray(12, 16).toString('ascii') !== 'IHDR') {
    throw invalidImage('PNG 缺少有效的 IHDR 文件头。')
  }
  const width = data.readUInt32BE(16)
  const height = data.readUInt32BE(20)
  if (!width || !height) throw invalidImage('PNG 的宽高无效。')
  return { width, height }
}

function readJpegDimensions(data) {
  let offset = 2
  while (offset + 1 < data.length) {
    while (offset < data.length && data[offset] === 0xff) offset += 1
    if (offset >= data.length) break
    const marker = data[offset]
    offset += 1
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) continue
    if (offset + 2 > data.length) break
    const length = data.readUInt16BE(offset)
    if (length < 2 || offset + length > data.length) break
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      if (length < 7) break
      const height = data.readUInt16BE(offset + 3)
      const width = data.readUInt16BE(offset + 5)
      if (!width || !height) throw invalidImage('JPEG 的宽高无效。')
      return { width, height }
    }
    if (marker === 0xda) break
    offset += length
  }
  throw invalidImage('无法读取 JPEG 的图片尺寸。')
}

function readWebpDimensions(data) {
  if (data.length < 30) throw invalidImage('WebP 文件不完整。')
  const chunk = data.subarray(12, 16).toString('ascii')
  if (chunk === 'VP8X') {
    const width = data.readUIntLE(24, 3) + 1
    const height = data.readUIntLE(27, 3) + 1
    return { width, height }
  }
  if (chunk === 'VP8 ') {
    if (data[23] !== 0x9d || data[24] !== 0x01 || data[25] !== 0x2a) {
      throw invalidImage('WebP 的关键帧头无效。')
    }
    return { width: data.readUInt16LE(26) & 0x3fff, height: data.readUInt16LE(28) & 0x3fff }
  }
  if (chunk === 'VP8L') {
    if (data[20] !== 0x2f) throw invalidImage('WebP 的无损帧头无效。')
    const bits = data.readUInt32LE(21)
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 }
  }
  throw invalidImage('不支持读取这种 WebP 的尺寸。')
}

/** Read dimensions from the container header without decoding image pixels. */
export function readImageDimensions(data) {
  const type = detectImageType(data)
  if (!type) throw invalidImage('图片格式无法识别。')
  let dimensions
  if (type.mime === 'image/png') dimensions = readPngDimensions(data)
  else if (type.mime === 'image/jpeg') dimensions = readJpegDimensions(data)
  else if (type.mime === 'image/webp') dimensions = readWebpDimensions(data)
  else throw invalidImage('只支持读取 PNG、JPEG 或 WebP 的尺寸。')
  if (!Number.isInteger(dimensions.width) || !Number.isInteger(dimensions.height)
    || dimensions.width <= 0 || dimensions.height <= 0) {
    throw invalidImage('图片的宽高无效。')
  }
  return { ...dimensions, mime: type.mime }
}

function paeth(left, up, upLeft) {
  const estimate = left + up - upLeft
  const leftDistance = Math.abs(estimate - left)
  const upDistance = Math.abs(estimate - up)
  const diagonalDistance = Math.abs(estimate - upLeft)
  if (leftDistance <= upDistance && leftDistance <= diagonalDistance) return left
  return upDistance <= diagonalDistance ? up : upLeft
}

function decodeRgbaMask(data) {
  if (!Buffer.isBuffer(data) || data.length < 33 || data.length > MAX_LOCAL_IMAGE_BYTES
    || !data.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) {
    throw new CliError('遮罩必须是不超过 20MB 的 PNG 图片。', { code: 'invalid_mask_image' })
  }
  let offset = PNG_SIGNATURE.length
  let width = 0
  let height = 0
  let sawHeader = false
  let sawEnd = false
  const idat = []
  while (offset + 12 <= data.length) {
    const length = data.readUInt32BE(offset)
    if (length > data.length - offset - 12) {
      throw new CliError('遮罩 PNG 的数据块不完整。', { code: 'invalid_mask_image' })
    }
    const storedCrc = data.readUInt32BE(offset + 8 + length)
    if (pngCrc32(data, offset + 4, offset + 8 + length) !== storedCrc) {
      throw new CliError('遮罩 PNG 的数据块校验失败。', { code: 'invalid_mask_image' })
    }
    const name = data.subarray(offset + 4, offset + 8).toString('ascii')
    const body = data.subarray(offset + 8, offset + 8 + length)
    offset += 12 + length
    if (!sawHeader) {
      if (name !== 'IHDR' || length !== 13) {
        throw new CliError('遮罩 PNG 的文件头无效。', { code: 'invalid_mask_image' })
      }
      width = body.readUInt32BE(0)
      height = body.readUInt32BE(4)
      if (body[8] !== 8 || body[9] !== 6 || body[10] !== 0 || body[11] !== 0 || body[12] !== 0) {
        throw new CliError('遮罩 PNG 必须是 8 位 RGBA、非隔行格式。', { code: 'invalid_mask_image' })
      }
      if (!width || !height || width > MAX_MASK_DIMENSION || height > MAX_MASK_DIMENSION
        || width * height > MAX_MASK_PIXELS) {
        throw new CliError(`遮罩尺寸不能超过 ${MAX_MASK_DIMENSION}×${MAX_MASK_DIMENSION}。`, {
          code: 'mask_too_large',
        })
      }
      sawHeader = true
    } else if (name === 'IHDR') {
      throw new CliError('遮罩 PNG 包含重复的文件头。', { code: 'invalid_mask_image' })
    } else if (name === 'IDAT') {
      idat.push(body)
    } else if (name === 'IEND') {
      if (length !== 0) {
        throw new CliError('遮罩 PNG 的结束块无效。', { code: 'invalid_mask_image' })
      }
      sawEnd = true
      break
    } else if (!(body.length >= 0 && (name.charCodeAt(0) & 0x20) !== 0)) {
      throw new CliError('遮罩 PNG 含不支持的必需数据块。', { code: 'invalid_mask_image' })
    }
  }
  if (!sawHeader || !sawEnd || idat.length === 0) {
    throw new CliError('遮罩 PNG 不完整。', { code: 'invalid_mask_image' })
  }
  const rowBytes = width * 4
  const expected = height * (rowBytes + 1)
  let raw
  try {
    raw = zlib.inflateSync(Buffer.concat(idat), { maxOutputLength: expected })
  } catch {
    throw new CliError('遮罩 PNG 的像素数据无法解压。', { code: 'invalid_mask_image' })
  }
  if (raw.length !== expected) {
    throw new CliError('遮罩 PNG 的像素数据长度无效。', { code: 'invalid_mask_image' })
  }
  const pixels = Buffer.allocUnsafe(height * rowBytes)
  let previous = Buffer.alloc(rowBytes)
  let current = Buffer.alloc(rowBytes)
  for (let y = 0; y < height; y += 1) {
    const start = y * (rowBytes + 1)
    const filter = raw[start]
    for (let x = 0; x < rowBytes; x += 1) {
      const value = raw[start + 1 + x]
      const left = x >= 4 ? current[x - 4] : 0
      const up = previous[x]
      const upLeft = x >= 4 ? previous[x - 4] : 0
      if (filter === 0) current[x] = value
      else if (filter === 1) current[x] = (value + left) & 0xff
      else if (filter === 2) current[x] = (value + up) & 0xff
      else if (filter === 3) current[x] = (value + ((left + up) >>> 1)) & 0xff
      else if (filter === 4) current[x] = (value + paeth(left, up, upLeft)) & 0xff
      else throw new CliError('遮罩 PNG 使用了未知的行过滤方式。', { code: 'invalid_mask_image' })
    }
    current.copy(pixels, y * rowBytes)
    const swap = previous
    previous = current
    current = swap
  }
  return { width, height, pixels }
}

/**
 * Validate a canonical images-edits mask: alpha=0 is the editable region and
 * any non-zero alpha protects the original pixels. Fully transparent or fully
 * opaque masks are rejected because neither marks a local region.
 */
export function inspectMask(data) {
  const { width, height, pixels } = decodeRgbaMask(data)
  let painted = 0
  let transparent = 0
  for (let index = 3; index < pixels.length; index += 4) {
    if (pixels[index] === 0) transparent += 1
    else painted += 1
  }
  if (painted === 0 || transparent === 0) {
    throw new CliError('遮罩必须同时包含已标记和未标记的区域。', { code: 'invalid_mask_empty' })
  }
  return { width, height, painted, transparent }
}

/**
 * The workbench canvas paints white marks on transparency for display. The
 * images-edits API uses the opposite alpha convention, so turn every painted
 * pixel (including antialiased edges with partial alpha) into a transparent
 * editable pixel, and every untouched pixel into opaque protection.
 */
export function invertMaskAlpha(data) {
  const { width, height, pixels } = decodeRgbaMask(data)
  for (let index = 0; index < pixels.length; index += 4) {
    const painted = pixels[index + 3] !== 0
    pixels[index] = 255
    pixels[index + 1] = 255
    pixels[index + 2] = 255
    pixels[index + 3] = painted ? 0 : 255
  }
  return encodeRgbaPng(width, height, pixels)
}

export async function readMaskImage(filePath, { cwd = process.cwd(), expectedWidth, expectedHeight } = {}) {
  if (typeof filePath !== 'string' || !filePath.trim()) {
    throw new CliError('--mask 需要一个本地 PNG 文件路径。', { code: 'invalid_mask' })
  }
  const absolutePath = path.resolve(cwd, filePath.trim())
  let stat
  try {
    stat = await fs.stat(absolutePath)
  } catch (error) {
    throw new CliError(`遮罩文件不存在或不可读取：${absolutePath}（${describeFsError(error)}）`, {
      code: 'mask_unreadable',
    })
  }
  if (!stat.isFile()) throw new CliError(`遮罩必须是普通文件：${absolutePath}`, { code: 'invalid_mask' })
  if (stat.size <= 0) throw new CliError(`遮罩文件为空：${absolutePath}`, { code: 'invalid_mask' })
  if (stat.size > MAX_LOCAL_IMAGE_BYTES) {
    throw new CliError('遮罩文件不能超过 20MB。', { code: 'mask_too_large' })
  }
  let data
  try {
    data = await fs.readFile(absolutePath)
  } catch (error) {
    throw new CliError(`无法读取遮罩文件：${absolutePath}（${describeFsError(error)}）`, {
      code: 'mask_unreadable',
    })
  }
  if (detectImageType(data)?.mime !== 'image/png') {
    throw new CliError('遮罩只支持 PNG 图片。', { code: 'invalid_mask_image' })
  }
  const info = inspectMask(data)
  if (expectedWidth !== undefined && expectedHeight !== undefined
    && (info.width !== expectedWidth || info.height !== expectedHeight)) {
    throw new CliError(
      `遮罩尺寸 ${info.width}×${info.height} 必须与第一张参考图 ${expectedWidth}×${expectedHeight} 完全一致。`,
      { code: 'mask_dimensions_mismatch' },
    )
  }
  return {
    kind: 'mask',
    path: absolutePath,
    filename: path.basename(absolutePath),
    mime: 'image/png',
    size: data.length,
    data,
    width: info.width,
    height: info.height,
  }
}
