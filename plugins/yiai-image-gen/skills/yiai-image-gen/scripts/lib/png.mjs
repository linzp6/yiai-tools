import zlib from 'node:zlib'

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const MAX_OPAQUE_PIXELS = 4096 * 4096
const COLOR_CHUNKS = new Set(['cHRM', 'gAMA', 'iCCP', 'sRGB', 'cICP', 'mDCV', 'cLLI'])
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

function crc32(data, start, end) {
  let value = 0xffffffff
  for (let index = start; index < end; index += 1) {
    value = CRC_TABLE[(value ^ data[index]) & 0xff] ^ (value >>> 8)
  }
  return (value ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const name = Buffer.from(type, 'ascii')
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const checksum = Buffer.alloc(4)
  const body = Buffer.concat([name, data])
  checksum.writeUInt32BE(crc32(body, 0, body.length))
  return Buffer.concat([length, body, checksum])
}

function paeth(left, up, upLeft) {
  const estimate = left + up - upLeft
  const leftDistance = Math.abs(estimate - left)
  const upDistance = Math.abs(estimate - up)
  const diagonalDistance = Math.abs(estimate - upLeft)
  if (leftDistance <= upDistance && leftDistance <= diagonalDistance) return left
  return upDistance <= diagonalDistance ? up : upLeft
}

/**
 * Discard an unwanted PNG alpha channel without compositing over a guessed
 * background color. The stored RGB values are kept verbatim. Only static,
 * non-interlaced 8/16-bit grayscale-alpha and RGBA PNGs are rewritten; other
 * PNGs and already-opaque images are returned unchanged. Corrupt, unsupported
 * or oversized inputs also take the untouched path so saving never becomes
 * riskier than saving the original response.
 */
export function makePngOpaque(data) {
  if (!Buffer.isBuffer(data) || data.length < 33 || !data.subarray(0, 8).equals(PNG_SIGNATURE)) return data
  const idat = []
  const original = []
  let offset = PNG_SIGNATURE.length
  let header = null
  let colorType = 0
  let bitDepth = 0
  let width = 0
  let height = 0
  let interlaced = false
  let animated = false
  let sawTransparency = false
  while (offset + 12 <= data.length) {
    const length = data.readUInt32BE(offset)
    if (length > data.length - offset - 12) return data
    const end = offset + 12 + length
    if (crc32(data, offset + 4, offset + 8 + length) !== data.readUInt32BE(offset + 8 + length)) return data
    const type = data.subarray(offset + 4, offset + 8).toString('ascii')
    const body = data.subarray(offset + 8, offset + 8 + length)
    if (!header) {
      if (type !== 'IHDR' || length !== 13) return data
      header = body
      width = body.readUInt32BE(0)
      height = body.readUInt32BE(4)
      bitDepth = body[8]
      colorType = body[9]
      interlaced = body[12] === 1
      if (!width || !height || body[10] !== 0 || body[11] !== 0 || body[12] > 1) return data
    } else if (type === 'IHDR') {
      return data
    } else if (type === 'acTL') {
      animated = true
    } else if (type === 'tRNS') {
      sawTransparency = true
    } else if (type === 'IDAT') {
      idat.push(body)
    } else if (type === 'IEND') {
      original.push(data.subarray(offset, end))
      offset = end
      break
    }
    original.push(data.subarray(offset, end))
    offset = end
  }
  if (!header || idat.length === 0 || original.at(-1)?.subarray(4, 8).toString('ascii') !== 'IEND') return data

  const alphaChannel = colorType === 4 || colorType === 6
  const rewritePixels = alphaChannel && (bitDepth === 8 || bitDepth === 16) && !interlaced && !animated
  if (!rewritePixels) {
    if (!sawTransparency || animated || (colorType !== 0 && colorType !== 2 && colorType !== 3)) return data
    // tRNS only makes selected colors/entries transparent. Removing it makes
    // those pixels opaque while leaving every original IDAT byte in place.
    return Buffer.concat([
      PNG_SIGNATURE,
      ...original.filter((entry) => !['tRNS', 'caBX'].includes(entry.subarray(4, 8).toString('ascii'))),
    ])
  }
  if (width * height > MAX_OPAQUE_PIXELS) return data

  const channels = colorType === 6 ? 4 : 2
  const bytesPerChannel = bitDepth / 8
  const inputPixelBytes = channels * bytesPerChannel
  const outputPixelBytes = (colorType === 6 ? 3 : 1) * bytesPerChannel
  const inputRowBytes = width * inputPixelBytes
  const outputRowBytes = width * outputPixelBytes
  const expected = height * (inputRowBytes + 1)
  let raw
  try {
    raw = zlib.inflateSync(Buffer.concat(idat), { maxOutputLength: expected })
  } catch {
    return data
  }
  if (raw.length !== expected) return data

  const scanlines = Buffer.allocUnsafe(height * (outputRowBytes + 1))
  let hasTransparency = false
  for (let y = 0; y < height; y += 1) {
    const start = y * (inputRowBytes + 1)
    const filter = raw[start]
    if (filter > 4) return data
    const current = raw.subarray(start + 1, start + 1 + inputRowBytes)
    const previousStart = start - inputRowBytes - 1
    for (let x = 0; x < inputRowBytes; x += 1) {
      const left = x >= inputPixelBytes ? current[x - inputPixelBytes] : 0
      const up = y > 0 ? raw[previousStart + 1 + x] : 0
      const upLeft = x >= inputPixelBytes && y > 0 ? raw[previousStart + 1 + x - inputPixelBytes] : 0
      let prediction = 0
      if (filter === 1) prediction = left
      else if (filter === 2) prediction = up
      else if (filter === 3) prediction = (left + up) >>> 1
      else if (filter === 4) prediction = paeth(left, up, upLeft)
      current[x] = (current[x] + prediction) & 0xff
    }
    const outputStart = y * (outputRowBytes + 1)
    scanlines[outputStart] = 0
    for (let x = 0; x < width; x += 1) {
      const source = x * inputPixelBytes
      const destination = outputStart + 1 + x * outputPixelBytes
      for (let channel = 0; channel < outputPixelBytes; channel += 1) {
        scanlines[destination + channel] = current[source + channel]
      }
      const alpha = source + inputPixelBytes - bytesPerChannel
      for (let byte = 0; byte < bytesPerChannel; byte += 1) {
        if (current[alpha + byte] !== 255) hasTransparency = true
      }
    }
  }
  if (!hasTransparency) return data

  const nextHeader = Buffer.from(header)
  nextHeader[9] = colorType === 6 ? 2 : 0
  return Buffer.concat([
    PNG_SIGNATURE,
    chunk('IHDR', nextHeader),
    ...original.filter((entry) => COLOR_CHUNKS.has(entry.subarray(4, 8).toString('ascii'))),
    chunk('IDAT', zlib.deflateSync(scanlines)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}
