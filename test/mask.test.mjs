import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import {
  invertMaskAlpha,
  inspectMask,
  readImageDimensions,
  readMaskImage,
} from '../plugins/yiai-image-gen/skills/yiai-image-gen/scripts/lib/mask.mjs'
import {
  crc32,
  encodePngRgba,
  makeMaskPng,
  makeTempDir,
  removeTempDir,
} from './helpers.mjs'

test('mask validation reads RGBA pixels and requires painted and transparent regions', () => {
  const mask = makeMaskPng(6, 4, [[1, 1], [5, 3]])
  assert.deepEqual(inspectMask(mask), {
    width: 6,
    height: 4,
    painted: 2,
    transparent: 22,
  })

  assert.throws(() => inspectMask(makeMaskPng(3, 2, [])), (error) => error.code === 'invalid_mask_empty')
  const allPainted = Array.from({ length: 6 }, (_, index) => [index % 3, Math.floor(index / 3)])
  assert.throws(() => inspectMask(makeMaskPng(3, 2, allPainted)), (error) => error.code === 'invalid_mask_empty')

  const corrupt = Buffer.from(mask)
  corrupt.fill(0, corrupt.indexOf(Buffer.from('IDAT')) + 4)
  assert.throws(() => inspectMask(corrupt), (error) => error.code === 'invalid_mask_image')
  const badCrc = Buffer.from(mask)
  const idatType = badCrc.indexOf(Buffer.from('IDAT'))
  const idatDataLength = badCrc.readUInt32BE(idatType - 4)
  badCrc[idatType + 4 + idatDataLength] ^= 0xff
  assert.throws(() => inspectMask(badCrc), (error) => error.code === 'invalid_mask_image')
  const notRgba = Buffer.from(mask)
  // IHDR payload starts at byte 16; color type follows width and height.
  notRgba[25] = 2
  notRgba.writeUInt32BE(crc32(notRgba.subarray(12, 29)), 29)
  assert.throws(() => inspectMask(notRgba), /RGBA/)
  assert.throws(() => inspectMask(Buffer.from('not png')), (error) => error.code === 'invalid_mask_image')
})

test('workbench paint marks become transparent editable pixels for the images-edits mask', () => {
  // The canvas starts transparent and draws opaque white marks.
  const canvasPng = makeMaskPng(6, 4, [[1, 1], [5, 3]])
  assert.deepEqual(inspectMask(canvasPng), { width: 6, height: 4, painted: 2, transparent: 22 })

  const apiMask = invertMaskAlpha(canvasPng)
  assert.deepEqual(inspectMask(apiMask), { width: 6, height: 4, painted: 22, transparent: 2 })

  // Only painted pixels are editable; all other pixels remain protected.
  const roundTrip = invertMaskAlpha(apiMask)
  assert.deepEqual(inspectMask(roundTrip), { width: 6, height: 4, painted: 2, transparent: 22 })

  // Antialiased brush edges have partial canvas alpha. They are still painted
  // marks and must be fully editable rather than partially protected.
  const softPixels = Buffer.alloc(6 * 4 * 4)
  softPixels.set([255, 255, 255, 255], (1 * 6 + 1) * 4)
  softPixels.set([255, 255, 255, 96], (2 * 6 + 1) * 4)
  const softApiMask = invertMaskAlpha(encodePngRgba(6, 4, softPixels))
  assert.deepEqual(inspectMask(softApiMask), { width: 6, height: 4, painted: 22, transparent: 2 })
})

test('image dimension probing supports PNG, JPEG and extended or lossless WebP headers', () => {
  const pixels = Buffer.alloc(4 * 3 * 4)
  assert.deepEqual(readImageDimensions(encodePngRgba(4, 3, pixels)), { width: 4, height: 3, mime: 'image/png' })

  const jpeg = Buffer.from([
    0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0x03, 0x00, 0x04,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xff, 0xd9,
  ])
  assert.deepEqual(readImageDimensions(jpeg), { width: 4, height: 3, mime: 'image/jpeg' })

  const webp = Buffer.alloc(30)
  webp.write('RIFF', 0, 'ascii')
  webp.write('WEBP', 8, 'ascii')
  webp.write('VP8X', 12, 'ascii')
  webp.writeUInt32LE(10, 16)
  webp.writeUIntLE(5, 24, 3)
  webp.writeUIntLE(3, 27, 3)
  assert.deepEqual(readImageDimensions(webp), { width: 6, height: 4, mime: 'image/webp' })

  const lossless = Buffer.alloc(30)
  lossless.write('RIFF', 0, 'ascii')
  lossless.write('WEBP', 8, 'ascii')
  lossless.write('VP8L', 12, 'ascii')
  lossless.writeUInt32LE(5, 16)
  lossless[20] = 0x2f
  lossless.writeUInt32LE((3 << 14) | (5 - 1), 21)
  assert.deepEqual(readImageDimensions(lossless), { width: 5, height: 4, mime: 'image/webp' })

  assert.throws(() => readImageDimensions(Buffer.from('unknown')), (error) => error.code === 'unreadable_image_dimensions')
  assert.throws(() => readImageDimensions(Buffer.alloc(24)), (error) => error.code === 'unreadable_image_dimensions')
})

test('--mask files must be local PNGs matching the first reference dimensions', async () => {
  const root = await makeTempDir()
  try {
    const maskPath = path.join(root, 'region.png')
    const mask = makeMaskPng(4, 3, [[2, 1]])
    await fs.writeFile(maskPath, mask)
    const valid = await readMaskImage(maskPath, { cwd: root, expectedWidth: 4, expectedHeight: 3 })
    assert.equal(valid.kind, 'mask')
    assert.equal(valid.width, 4)
    assert.deepEqual(valid.data, mask)

    await assert.rejects(
      readMaskImage(maskPath, { cwd: root, expectedWidth: 5, expectedHeight: 3 }),
      (error) => error.code === 'mask_dimensions_mismatch',
    )
    const wrongType = path.join(root, 'region.jpg')
    await fs.writeFile(wrongType, Buffer.from('not a PNG'))
    await assert.rejects(readMaskImage(wrongType, { cwd: root }), (error) => error.code === 'invalid_mask_image')
    await assert.rejects(readMaskImage(path.join(root, 'missing.png'), { cwd: root }), (error) => error.code === 'mask_unreadable')
    await assert.rejects(readMaskImage('', { cwd: root }), (error) => error.code === 'invalid_mask')
  } finally {
    await removeTempDir(root)
  }
})
