import test from 'node:test'
import assert from 'node:assert/strict'
import { makePngOpaque } from '../plugins/yiai-image-gen/skills/yiai-image-gen/scripts/lib/png.mjs'
import { decodePngRaw, encodePngRgba } from './helpers.mjs'

test('unrequested PNG alpha is removed without compositing or changing RGB pixels', () => {
  const width = 7
  const height = 5
  const rgba = Buffer.alloc(width * height * 4)
  const expectedRgb = Buffer.alloc(width * height * 3)
  for (let index = 0; index < width * height; index += 1) {
    rgba[index * 4] = (13 + index * 17) % 256
    rgba[index * 4 + 1] = (27 + index * 29) % 256
    rgba[index * 4 + 2] = (51 + index * 43) % 256
    rgba[index * 4 + 3] = index === 0 ? 1 : (index * 37) % 255
    rgba.copy(expectedRgb, index * 3, index * 4, index * 4 + 3)
  }
  rgba[3] = 0
  const source = encodePngRgba(width, height, rgba, { filters: [0, 1, 2, 3, 4] })
  const result = makePngOpaque(source)

  assert.notEqual(result, source)
  const decoded = decodePngRaw(result)
  assert.equal(decoded.width, width)
  assert.equal(decoded.height, height)
  assert.equal(decoded.bitDepth, 8)
  assert.equal(decoded.colorType, 2)
  assert.equal(decoded.channels, 3)
  assert.equal(decoded.pixels.equals(expectedRgb), true)
  assert.equal(decoded.chunks.includes('caBX'), false)
})

test('opaque and non-PNG results keep their original bytes untouched', () => {
  const opaque = Buffer.alloc(3 * 2 * 4, 255)
  const opaquePng = encodePngRgba(3, 2, opaque)
  assert.equal(makePngOpaque(opaquePng), opaquePng)

  const jpegBytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x02, 0xff, 0xd9])
  assert.equal(makePngOpaque(jpegBytes), jpegBytes)
  const corrupt = Buffer.from(opaquePng)
  corrupt[corrupt.length - 1] ^= 0xff
  assert.equal(makePngOpaque(corrupt), corrupt)
})
