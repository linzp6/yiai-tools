import fs from 'node:fs/promises'
import path from 'node:path'
import {
  DOWNLOAD_RETRY_DELAYS_MS,
  DOWNLOAD_TIMEOUT_MS,
  MAX_DOWNLOAD_BYTES,
  MAX_LOCAL_IMAGE_BYTES,
  MAX_REDIRECTS,
} from './constants.mjs'
import { HttpError, requestBuffer } from './http.mjs'
import { makePngOpaque } from './png.mjs'
import { validateDownloadUrl } from './url.mjs'
import {
  CliError,
  atomicWriteJson,
  describeFsError,
  sleep,
  truncate,
} from './util.mjs'

const IMAGE_TYPES = [
  { mime: 'image/png', ext: 'png', test: (buffer) => buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { mime: 'image/jpeg', ext: 'jpg', test: (buffer) => buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff },
  { mime: 'image/webp', ext: 'webp', test: (buffer) => buffer.length >= 12 && buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP' },
  { mime: 'image/gif', ext: 'gif', test: (buffer) => buffer.length >= 6 && ['GIF87a', 'GIF89a'].includes(buffer.subarray(0, 6).toString('ascii')) },
  { mime: 'image/avif', ext: 'avif', test: (buffer) => buffer.length >= 12 && buffer.subarray(4, 8).toString('ascii') === 'ftyp' && ['avif', 'avis'].includes(buffer.subarray(8, 12).toString('ascii')) },
]

const INPUT_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp'])
const DOWNLOAD_REDIRECTS = new Set([301, 302, 303, 307, 308])

export function detectImageType(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) return null
  for (const type of IMAGE_TYPES) {
    if (type.test(buffer)) return { mime: type.mime, ext: type.ext }
  }
  return null
}

export function decodeBase64Image(value) {
  const raw = String(value).trim()
  if (!raw) throw new Error('图片 base64 为空。')
  const match = /^data:image\/[a-z0-9.+-]+;base64,(.*)$/is.exec(raw)
  const buffer = Buffer.from(match ? match[1] : raw, 'base64')
  if (buffer.length === 0) throw new Error('图片 base64 解码后为空。')
  return buffer
}

export class ImageResultError extends Error {
  constructor(message, code = 'invalid_image_result') {
    super(message)
    this.name = 'ImageResultError'
    this.code = code
  }
}

export function extractResultMedia(json) {
  if (!json || typeof json !== 'object' || Array.isArray(json)) {
    throw new ImageResultError('网关返回的图片结果不是 JSON 对象。')
  }
  if (!Array.isArray(json.data)) {
    throw new ImageResultError('网关返回的图片结果缺少 data 数组。')
  }
  const media = []
  for (const entry of json.data) {
    if (!entry || typeof entry !== 'object') {
      throw new ImageResultError('网关返回的 data 项不是对象。')
    }
    if (typeof entry.b64_json === 'string' && entry.b64_json.trim()) {
      const buffer = decodeBase64Image(entry.b64_json)
      media.push({ kind: 'inline', buffer })
      continue
    }
    if (typeof entry.url === 'string' && entry.url.trim()) {
      const url = entry.url.trim()
      if (/^data:/i.test(url)) {
        const buffer = decodeBase64Image(url)
        media.push({ kind: 'inline', buffer })
      } else {
        media.push({ kind: 'url', url: validateDownloadUrl(url) })
      }
      continue
    }
    throw new ImageResultError('网关返回的 data 项既没有 b64_json 也没有 url。')
  }
  return media
}

export async function readLocalImage(filePath, { cwd = process.cwd() } = {}) {
  const absolutePath = path.resolve(cwd, filePath)
  let stat
  try {
    stat = await fs.stat(absolutePath)
  } catch (error) {
    throw new CliError(`参考图不存在或不可读取：${absolutePath}（${describeFsError(error)}）`, {
      code: 'reference_image_unreadable',
    })
  }
  if (!stat.isFile()) {
    throw new CliError(`参考图必须是普通文件：${absolutePath}`, { code: 'reference_image_not_file' })
  }
  if (stat.size <= 0) {
    throw new CliError(`参考图为空文件：${absolutePath}`, { code: 'reference_image_empty' })
  }
  if (stat.size > MAX_LOCAL_IMAGE_BYTES) {
    throw new CliError(
      `参考图超过 ${Math.round(MAX_LOCAL_IMAGE_BYTES / 1024 / 1024)}MB 上限：${absolutePath}（${stat.size} 字节）`,
      { code: 'reference_image_too_large' },
    )
  }
  let data
  try {
    data = await fs.readFile(absolutePath)
  } catch (error) {
    throw new CliError(`无法读取参考图：${absolutePath}（${describeFsError(error)}）`, {
      code: 'reference_image_unreadable',
    })
  }
  const type = detectImageType(data)
  if (!type || !INPUT_MIMES.has(type.mime)) {
    throw new CliError(`参考图只支持 PNG、JPEG 或 WebP：${absolutePath}`, {
      code: 'reference_image_type',
    })
  }
  return {
    kind: 'local',
    path: absolutePath,
    filename: path.basename(absolutePath),
    mime: type.mime,
    size: data.length,
    data,
  }
}

function sanitizeNamePart(value) {
  const cleaned = String(value).replace(/[^A-Za-z0-9._-]/g, '-').replace(/^\.+/, '').slice(0, 120)
  return cleaned || 'image'
}

export function makeResultBasename(jobId, itemIndex, imageIndex) {
  const jobPart = sanitizeNamePart(jobId)
  const itemPart = String(itemIndex + 1).padStart(2, '0')
  const imagePart = String(imageIndex + 1).padStart(2, '0')
  return `${jobPart}-${itemPart}-${imagePart}`
}

export function pendingFilePath(outputDir, jobId, itemIndex, imageIndex) {
  return path.join(
    outputDir,
    `.yiai-pending-${sanitizeNamePart(jobId)}-${String(itemIndex + 1).padStart(2, '0')}-${String(imageIndex + 1).padStart(2, '0')}.json`,
  )
}

export async function writePendingDownload({
  outputDir,
  jobId,
  itemIndex,
  imageIndex,
  url,
  basename,
  preserveTransparency = false,
}) {
  const filePath = pendingFilePath(outputDir, jobId, itemIndex, imageIndex)
  try {
    await atomicWriteJson(filePath, {
      schema_version: 1,
      job_id: jobId,
      item_index: itemIndex,
      image_index: imageIndex,
      url,
      output_dir: outputDir,
      basename,
      preserve_transparency: preserveTransparency === true,
      created_at: new Date().toISOString(),
    }, { mode: 0o600 })
  } catch (error) {
    throw new ImageResultError(`无法写入待下载记录：${filePath}（${describeFsError(error)}）`, 'pending_write_failed')
  }
  return filePath
}

export async function readPendingDownload(filePath, { cwd = process.cwd() } = {}) {
  const absolute = path.resolve(cwd, filePath)
  let parsed
  try {
    parsed = JSON.parse(await fs.readFile(absolute, 'utf8'))
  } catch (error) {
    throw new CliError(`无法读取待下载记录：${absolute}（${describeFsError(error)}）`, {
      code: 'pending_unreadable',
    })
  }
  if (!parsed || parsed.schema_version !== 1) {
    throw new CliError('待下载记录格式无效。', { code: 'invalid_pending' })
  }
  const jobId = String(parsed.job_id || '')
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(jobId)) {
    throw new CliError('待下载记录中的任务号无效。', { code: 'invalid_pending' })
  }
  const itemIndex = Number(parsed.item_index)
  const imageIndex = Number(parsed.image_index)
  if (!Number.isInteger(itemIndex) || itemIndex < 0 || !Number.isInteger(imageIndex) || imageIndex < 0) {
    throw new CliError('待下载记录中的图片位置无效。', { code: 'invalid_pending' })
  }
  if (typeof parsed.url !== 'string' || typeof parsed.output_dir !== 'string' || typeof parsed.basename !== 'string') {
    throw new CliError('待下载记录缺少必要字段。', { code: 'invalid_pending' })
  }
  if (!path.isAbsolute(parsed.output_dir)) {
    throw new CliError('待下载记录中的输出目录不是绝对路径。', { code: 'invalid_pending' })
  }
  let url
  try {
    url = validateDownloadUrl(parsed.url)
  } catch (error) {
    throw new CliError(`待下载记录中的链接无效：${truncate(error.message, 200)}`, { code: 'invalid_pending' })
  }
  return {
    path: absolute,
    jobId,
    itemIndex,
    imageIndex,
    url,
    outputDir: parsed.output_dir,
    basename: sanitizeNamePart(parsed.basename),
    preserveTransparency: parsed.preserve_transparency === true,
  }
}

export async function writeImageFile(outputDir, basename, media, { preserveTransparency = false } = {}) {
  const type = detectImageType(media)
  if (!type) {
    throw new ImageResultError('返回的数据不是可识别的图片。', 'not_an_image')
  }
  // Some image models return RGBA PNGs with a faint alpha wash or transparent
  // border even for an opaque request. Keep the opaque pixel values instead of
  // asking the API for another paid result. Explicit transparent output keeps
  // the provider's original PNG bytes.
  const output = !preserveTransparency && type.mime === 'image/png' ? makePngOpaque(media) : media
  const cleanBase = sanitizeNamePart(basename)
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const suffix = attempt === 0 ? '' : `-${attempt + 1}`
    const target = path.join(outputDir, `${cleanBase}${suffix}.${type.ext}`)
    try {
      await fs.writeFile(target, output, { flag: 'wx', mode: 0o644 })
      return { path: target, mime: type.mime, ext: type.ext, bytes: output.length }
    } catch (error) {
      if (error?.code === 'EEXIST') continue
      throw new ImageResultError(`无法保存图片 ${target}（${describeFsError(error)}）`, 'image_save_failed')
    }
  }
  throw new ImageResultError(`无法为图片生成不冲突的文件名：${cleanBase}`, 'image_save_failed')
}

export class DownloadError extends Error {
  constructor(message, { code = 'download_failed', retryable = true, statusCode } = {}) {
    super(message)
    this.name = 'DownloadError'
    this.code = code
    this.retryable = retryable
    this.statusCode = statusCode
  }
}

async function fetchImageOnce(startUrl, { signal, timeoutMs, maxBytes, env }) {
  let current = validateDownloadUrl(startUrl)
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    let response
    try {
      response = await requestBuffer(current, {
        method: 'GET',
        headers: { Accept: 'image/*,*/*;q=0.8' },
        timeoutMs,
        maxResponseBytes: maxBytes,
        signal,
        env,
      })
    } catch (error) {
      if (error instanceof HttpError) {
        throw new DownloadError(error.message, {
          code: error.code || 'download_network_error',
          retryable: error.code !== 'ABORT_ERR',
        })
      }
      throw new DownloadError(error.message || '下载图片失败。', { retryable: true })
    }

    if (DOWNLOAD_REDIRECTS.has(response.statusCode)) {
      const location = response.headers.location
      if (typeof location !== 'string' || !location) {
        throw new DownloadError(`图片链接返回 HTTP ${response.statusCode}，但没有 Location。`, {
          code: 'download_redirect',
          retryable: false,
          statusCode: response.statusCode,
        })
      }
      if (hop === MAX_REDIRECTS) {
        throw new DownloadError('图片下载重定向次数过多。', {
          code: 'too_many_redirects',
          retryable: false,
        })
      }
      let next
      try {
        next = new URL(location, current)
      } catch {
        throw new DownloadError('图片下载重定向地址无效。', {
          code: 'download_redirect',
          retryable: false,
        })
      }
      if (new URL(current).protocol === 'https:' && next.protocol === 'http:') {
        throw new DownloadError('为避免降级传输，已拒绝从 HTTPS 图片地址重定向到 HTTP。', {
          code: 'download_downgrade',
          retryable: false,
        })
      }
      current = validateDownloadUrl(next.toString())
      continue
    }

    if (response.statusCode < 200 || response.statusCode >= 300) {
      const retryable = response.statusCode === 408 ||
        response.statusCode === 425 ||
        response.statusCode === 429 ||
        response.statusCode >= 500
      throw new DownloadError(`下载图片返回 HTTP ${response.statusCode}。`, {
        code: `http_${response.statusCode}`,
        retryable,
        statusCode: response.statusCode,
      })
    }
    if (response.body.length === 0) {
      throw new DownloadError('下载到的图片内容为空。', {
        code: 'download_empty',
        retryable: false,
      })
    }
    const type = detectImageType(response.body)
    if (!type) {
      throw new DownloadError('下载到的内容不是可识别的图片。', {
        code: 'download_not_image',
        retryable: false,
      })
    }
    return { buffer: response.body, ...type }
  }
  throw new DownloadError('图片下载重定向次数过多。', { code: 'too_many_redirects', retryable: false })
}

export async function downloadImageWithRetries(url, {
  signal,
  timeoutMs = DOWNLOAD_TIMEOUT_MS,
  maxBytes = MAX_DOWNLOAD_BYTES,
  retryDelaysMs = DOWNLOAD_RETRY_DELAYS_MS,
  env = process.env,
} = {}) {
  let lastError
  for (let attempt = 0; attempt <= retryDelaysMs.length; attempt += 1) {
    if (signal?.aborted) {
      throw new DownloadError('图片下载已中断。', { code: 'ABORT_ERR', retryable: false })
    }
    try {
      return await fetchImageOnce(url, { signal, timeoutMs, maxBytes, env })
    } catch (error) {
      lastError = error
      if (!(error instanceof DownloadError) || !error.retryable || attempt === retryDelaysMs.length) {
        break
      }
      try {
        await sleep(retryDelaysMs[attempt], signal)
      } catch {
        throw new DownloadError('图片下载已中断。', { code: 'ABORT_ERR', retryable: false })
      }
    }
  }
  throw lastError
}
