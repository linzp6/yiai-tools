import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { MAX_LOCAL_IMAGE_BYTES } from '../plugins/yiai-image-gen/skills/yiai-image-gen/scripts/lib/constants.mjs'
import {
  downloadImageWithRetries,
  extractResultMedia,
  makeResultBasename,
  pendingFilePath,
  readPendingDownload,
  readLocalImage,
  writeImageFile,
  writePendingDownload,
} from '../plugins/yiai-image-gen/skills/yiai-image-gen/scripts/lib/images.mjs'
import {
  decodePngRaw,
  encodePngRgba,
  makeTempDir,
  PNG_BASE64,
  PNG_BYTES,
  removeTempDir,
  sendJson,
  sendPng,
  startServer,
} from './helpers.mjs'

test('extractResultMedia handles b64_json, ordinary URLs and data URLs', () => {
  const base64 = extractResultMedia({ data: [{ b64_json: PNG_BASE64 }] })
  assert.equal(base64.length, 1)
  assert.equal(base64[0].kind, 'inline')
  assert.equal(base64[0].buffer.equals(PNG_BYTES), true)

  const urls = extractResultMedia({
    data: [
      { url: 'https://example.com/a.png' },
      { url: `data:image/png;base64,${PNG_BASE64}` },
    ],
  })
  assert.equal(urls[0].kind, 'url')
  assert.equal(urls[1].kind, 'inline')

  assert.deepEqual(extractResultMedia({ data: [] }), [])
  assert.throws(() => extractResultMedia({}), /缺少 data 数组/)
  assert.throws(() => extractResultMedia({ data: [{}] }), /既没有 b64_json 也没有 url/)
})

test('readLocalImage detects real content instead of the file extension', async () => {
  const root = await makeTempDir()
  try {
    const valid = path.join(root, 'actually-png.txt')
    await fs.writeFile(valid, PNG_BYTES)
    const read = await readLocalImage(valid)
    assert.equal(read.mime, 'image/png')
    assert.equal(read.size, PNG_BYTES.length)
    assert.equal(read.filename, 'actually-png.txt')

    const invalid = path.join(root, 'fake.png')
    await fs.writeFile(invalid, 'hello')
    await assert.rejects(readLocalImage(invalid), /只支持 PNG、JPEG 或 WebP/)

    const tooLarge = path.join(root, 'large.png')
    const handle = await fs.open(tooLarge, 'w')
    await handle.truncate(MAX_LOCAL_IMAGE_BYTES + 1)
    await handle.close()
    await assert.rejects(readLocalImage(tooLarge), /超过 20MB 上限/)
  } finally {
    await removeTempDir(root)
  }
})

test('writeImageFile writes opaque PNGs unchanged and never overwrites an existing image', async () => {
  const root = await makeTempDir()
  try {
    const first = await writeImageFile(root, 'result', PNG_BYTES)
    assert.equal(path.basename(first.path), 'result.png')
    assert.equal((await fs.readFile(first.path)).equals(PNG_BYTES), true)
    const second = await writeImageFile(root, 'result', PNG_BYTES)
    assert.equal(path.basename(second.path), 'result-2.png')
    assert.notEqual(first.path, second.path)
    const gif = await writeImageFile(root, 'anim', Buffer.from('GIF89a'))
    assert.equal(path.basename(gif.path), 'anim.gif')
    assert.equal(gif.mime, 'image/gif')
    await assert.rejects(writeImageFile(root, 'bad', Buffer.from('not an image')), /不是可识别的图片/)
  } finally {
    await removeTempDir(root)
  }
})

test('saved translucent PNGs lose only alpha unless transparency was explicitly requested', async () => {
  const root = await makeTempDir()
  try {
    const width = 4
    const height = 3
    const rgba = Buffer.alloc(width * height * 4)
    const rgb = Buffer.alloc(width * height * 3)
    for (let index = 0; index < width * height; index += 1) {
      rgba[index * 4] = index * 11
      rgba[index * 4 + 1] = 180 - index * 5
      rgba[index * 4 + 2] = 35 + index * 7
      rgba[index * 4 + 3] = (index * 31) % 254
      rgba.copy(rgb, index * 3, index * 4, index * 4 + 3)
    }
    const translucent = encodePngRgba(width, height, rgba, { filters: [1, 2, 3, 4] })

    const opaqueResult = await writeImageFile(root, 'opaque', translucent)
    const opaqueBytes = await fs.readFile(opaqueResult.path)
    const decoded = decodePngRaw(opaqueBytes)
    assert.equal(opaqueResult.bytes, opaqueBytes.length)
    assert.equal(decoded.colorType, 2)
    assert.equal(decoded.pixels.equals(rgb), true)

    const transparentResult = await writeImageFile(root, 'transparent', translucent, {
      preserveTransparency: true,
    })
    assert.equal((await fs.readFile(transparentResult.path)).equals(translucent), true)
  } finally {
    await removeTempDir(root)
  }
})

test('downloads use no Authorization header and follow same-protocol redirects safely', async () => {
  const mock = await startServer((req, res) => {
    if (req.url === '/redirect') {
      res.writeHead(302, { Location: '/final.png' })
      res.end()
      return
    }
    if (req.url === '/final.png') {
      sendPng(res)
      return
    }
    sendJson(res, 404, {})
  })
  try {
    const result = await downloadImageWithRetries(`${mock.baseUrl}/redirect`, {
      retryDelaysMs: [0, 0],
      env: {},
    })
    assert.equal(result.mime, 'image/png')
    assert.equal(result.buffer.equals(PNG_BYTES), true)
    assert.equal(mock.requests.length, 2)
    for (const request of mock.requests) assert.equal(request.headers.authorization, undefined)
  } finally {
    await mock.close()
  }
})

test('download retries transient failures and stops after the configured attempts', async () => {
  let failuresLeft = 2
  const mock = await startServer((req, res) => {
    if (failuresLeft > 0) {
      failuresLeft -= 1
      sendJson(res, 500, {})
      return
    }
    sendPng(res)
  })
  try {
    const result = await downloadImageWithRetries(`${mock.baseUrl}/image.png`, { retryDelaysMs: [0, 0], env: {} })
    assert.equal(result.mime, 'image/png')
    assert.equal(mock.requests.length, 3)
  } finally {
    await mock.close()
  }

  const alwaysFails = await startServer((req, res) => {
    res.writeHead(404, { 'Content-Type': 'text/plain' })
    res.end('missing')
  })
  try {
    await assert.rejects(
      downloadImageWithRetries(`${alwaysFails.baseUrl}/missing.png`, { retryDelaysMs: [0, 0], env: {} }),
      /HTTP 404/,
    )
    assert.equal(alwaysFails.requests.length, 1, 'a 404 is not retried')
  } finally {
    await alwaysFails.close()
  }
})

test('non-image or empty download responses fail and are not saved', async () => {
  let mode = 'html'
  const mock = await startServer((req, res) => {
    res.writeHead(200, { 'Content-Type': mode === 'html' ? 'text/html' : 'image/png' })
    res.end(mode === 'html' ? '<html>not an image</html>' : '')
  })
  try {
    await assert.rejects(
      downloadImageWithRetries(`${mock.baseUrl}/not-image`, { retryDelaysMs: [0, 0], env: {} }),
      /不是可识别的图片/,
    )
    assert.equal(mock.requests.length, 1)
    mode = 'empty'
    await assert.rejects(
      downloadImageWithRetries(`${mock.baseUrl}/empty`, { retryDelaysMs: [0, 0], env: {} }),
      /内容为空/,
    )
  } finally {
    await mock.close()
  }
})

test('pending download records are private, parseable, and preserve the download-only path', async () => {
  const root = await makeTempDir()
  try {
    const basename = makeResultBasename('yiai-20260101-000000-abcdef', 0, 0)
    const pending = await writePendingDownload({
      outputDir: root,
      jobId: 'yiai-20260101-000000-abcdef',
      itemIndex: 0,
      imageIndex: 0,
      url: 'https://example.com/image.png',
      basename,
    })
    assert.equal(pending, pendingFilePath(root, 'yiai-20260101-000000-abcdef', 0, 0))
    const parsed = await readPendingDownload(pending)
    assert.equal(parsed.jobId, 'yiai-20260101-000000-abcdef')
    assert.equal(parsed.itemIndex, 0)
    assert.equal(parsed.imageIndex, 0)
    assert.equal(parsed.url, 'https://example.com/image.png')
    assert.equal(parsed.basename, basename)
    assert.equal(parsed.preserveTransparency, false)
    const transparentPath = await writePendingDownload({
      outputDir: root,
      jobId: 'yiai-20260101-000001-abcdef',
      itemIndex: 0,
      imageIndex: 0,
      url: 'https://example.com/transparent.png',
      basename,
      preserveTransparency: true,
    })
    assert.equal((await readPendingDownload(transparentPath)).preserveTransparency, true)
    if (process.platform !== 'win32') {
      const stat = await fs.stat(pending)
      assert.equal(stat.mode & 0o077, 0)
    }
  } finally {
    await removeTempDir(root)
  }
})
