import crypto from 'node:crypto'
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
import { validateDownloadUrl } from './url.mjs'
import { CliError, describeFsError, ensureWritableDir, sleep } from './util.mjs'

const INPUT_IMAGE_TYPES = [
  { mime: 'image/png', ext: 'png', test: (buffer) => buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { mime: 'image/jpeg', ext: 'jpg', test: (buffer) => buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff },
  { mime: 'image/webp', ext: 'webp', test: (buffer) => buffer.length >= 12 && buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP' },
]

const REDIRECTS = new Set([301, 302, 303, 307, 308])

export function detectVideoType(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) return null
  if (buffer.length >= 12 && buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
    return { mime: 'video/mp4', ext: 'mp4' }
  }
  if (buffer.length >= 4 && buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3) {
    return { mime: 'video/webm', ext: 'webm' }
  }
  return null
}

function detectInputImageType(buffer) {
  for (const type of INPUT_IMAGE_TYPES) {
    if (type.test(buffer)) return type
  }
  return null
}

function validateInputUrl(raw) {
  let parsed
  try {
    parsed = new URL(String(raw))
  } catch {
    throw new CliError(`视频输入图片地址不是合法 URL：${String(raw).slice(0, 120)}`, {
      code: 'invalid_video_input',
    })
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new CliError('视频输入图片 URL 只支持 http:// 或 https://。', {
      code: 'invalid_video_input',
    })
  }
  if (parsed.username || parsed.password) {
    throw new CliError('视频输入图片 URL 不能包含用户名或密码。', { code: 'invalid_video_input' })
  }
  return parsed.toString()
}

export async function readLocalImage(filePath, { cwd = process.cwd() } = {}) {
  const absolutePath = path.resolve(cwd, filePath)
  let stat
  try {
    stat = await fs.stat(absolutePath)
  } catch (error) {
    throw new CliError(`输入图片不存在或不可读取：${absolutePath}（${describeFsError(error)}）`, {
      code: 'invalid_video_input',
    })
  }
  if (!stat.isFile()) {
    throw new CliError(`输入图片必须是普通文件：${absolutePath}`, { code: 'invalid_video_input' })
  }
  if (stat.size <= 0) {
    throw new CliError(`输入图片为空文件：${absolutePath}`, { code: 'invalid_video_input' })
  }
  if (stat.size > MAX_LOCAL_IMAGE_BYTES) {
    throw new CliError(
      `输入图片超过 ${Math.round(MAX_LOCAL_IMAGE_BYTES / 1024 / 1024)}MB 上限：${absolutePath}`,
      { code: 'invalid_video_input' },
    )
  }
  const data = await fs.readFile(absolutePath)
  const type = detectInputImageType(data)
  if (!type) {
    throw new CliError(`输入图片只支持 PNG、JPEG、WebP：${absolutePath}`, {
      code: 'invalid_video_input',
    })
  }
  return { mime: type.mime, ext: type.ext, data }
}

async function mediaReference(raw, { cwd }) {
  const value = typeof raw === 'string' ? raw.trim() : ''
  if (!value) {
    throw new CliError('视频输入图片不能为空。', { code: 'invalid_video_input' })
  }
  if (/^data:image\/(?:png|jpeg|webp);base64,/i.test(value)) {
    return value
  }
  if (/^https?:\/\//i.test(value)) {
    return validateInputUrl(value)
  }
  const image = await readLocalImage(value, { cwd })
  return `data:${image.mime};base64,${image.data.toString('base64')}`
}

export async function loadVideoMedia({ firstFrame, lastFrame, referenceImages = [], cwd = process.cwd() }) {
  const media = []
  if (firstFrame) {
    media.push({ role: 'first_frame', url: await mediaReference(firstFrame, { cwd }) })
  }
  if (lastFrame) {
    media.push({ role: 'last_frame', url: await mediaReference(lastFrame, { cwd }) })
  }
  for (const reference of referenceImages) {
    media.push({ role: 'reference_image', url: await mediaReference(reference, { cwd }) })
  }
  return media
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

function contentExtensionFromType(contentType) {
  const lower = String(contentType || '').toLowerCase()
  if (lower.includes('mp4') || lower.includes('quicktime')) return 'mp4'
  if (lower.includes('webm')) return 'webm'
  return null
}

async function fetchVideoOnce(startUrl, { signal, timeoutMs, maxBytes, env }) {
  let current = validateDownloadUrl(startUrl)
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    let response
    try {
      response = await requestBuffer(current, {
        method: 'GET',
        headers: { Accept: 'video/*,*/*;q=0.8' },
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
      throw new DownloadError(error.message || '下载视频失败。', { retryable: true })
    }

    if (REDIRECTS.has(response.statusCode)) {
      const location = response.headers.location
      if (typeof location !== 'string' || !location) {
        throw new DownloadError(`视频链接返回 HTTP ${response.statusCode}，但没有 Location。`, {
          code: 'download_redirect',
          retryable: false,
          statusCode: response.statusCode,
        })
      }
      if (hop === MAX_REDIRECTS) {
        throw new DownloadError('视频下载重定向次数过多。', {
          code: 'too_many_redirects',
          retryable: false,
        })
      }
      let next
      try {
        next = new URL(location, current)
      } catch {
        throw new DownloadError('视频下载重定向地址无效。', {
          code: 'download_redirect',
          retryable: false,
        })
      }
      if (new URL(current).protocol === 'https:' && next.protocol === 'http:') {
        throw new DownloadError('为避免降级传输，已拒绝从 HTTPS 视频地址重定向到 HTTP。', {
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
      throw new DownloadError(`下载视频返回 HTTP ${response.statusCode}。`, {
        code: `http_${response.statusCode}`,
        retryable,
        statusCode: response.statusCode,
      })
    }
    if (response.body.length === 0) {
      throw new DownloadError('下载到的视频内容为空。', {
        code: 'download_empty',
        retryable: false,
      })
    }
    let type = detectVideoType(response.body)
    if (!type) {
      const ext = contentExtensionFromType(response.headers['content-type'])
      if (!ext) {
        throw new DownloadError('下载到的内容不是可识别的视频。', {
          code: 'download_not_video',
          retryable: false,
        })
      }
      type = { mime: ext === 'webm' ? 'video/webm' : 'video/mp4', ext }
    }
    return { buffer: response.body, ...type }
  }
  throw new DownloadError('视频下载重定向次数过多。', { code: 'too_many_redirects', retryable: false })
}

export async function downloadVideoWithRetries(url, {
  signal,
  timeoutMs = DOWNLOAD_TIMEOUT_MS,
  maxBytes = MAX_DOWNLOAD_BYTES,
  retryDelaysMs = DOWNLOAD_RETRY_DELAYS_MS,
  env = process.env,
} = {}) {
  if (/^data:video\//i.test(String(url).trim())) {
    const match = /^data:([^;,]+)?;base64,(.*)$/is.exec(String(url).trim())
    if (!match) {
      throw new DownloadError('视频 data URL 格式无效。', { code: 'invalid_video_result', retryable: false })
    }
    const buffer = Buffer.from(match[2], 'base64')
    const type = detectVideoType(buffer)
    if (!type) {
      throw new DownloadError('视频 data URL 内容不是可识别的视频。', {
        code: 'invalid_video_result',
        retryable: false,
      })
    }
    return { buffer, ...type }
  }

  let lastError
  for (let attempt = 0; attempt <= retryDelaysMs.length; attempt += 1) {
    if (signal?.aborted) {
      throw new DownloadError('视频下载已中断。', { code: 'ABORT_ERR', retryable: false })
    }
    try {
      return await fetchVideoOnce(url, { signal, timeoutMs, maxBytes, env })
    } catch (error) {
      lastError = error
      if (!(error instanceof DownloadError) || !error.retryable || attempt === retryDelaysMs.length) {
        break
      }
      try {
        await sleep(retryDelaysMs[attempt], signal)
      } catch {
        throw new DownloadError('视频下载已中断。', { code: 'ABORT_ERR', retryable: false })
      }
    }
  }
  throw lastError
}

function sanitizeBaseName(value) {
  const clean = String(value || 'video')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-')
    .replace(/[. ]+$/g, '')
    .slice(0, 120)
  return clean || 'video'
}

export async function writeVideoFile(outputDir, basename, buffer, ext = 'mp4') {
  try {
    await ensureWritableDir(outputDir)
  } catch (error) {
    throw new CliError(`输出目录不可写：${outputDir}（${describeFsError(error)}）`, {
      code: 'output_dir_unwritable',
    })
  }
  const safeBase = sanitizeBaseName(basename)
  const suffix = String(ext || 'mp4').replace(/[^a-z0-9]/gi, '') || 'mp4'
  for (let index = 0; index < 1000; index += 1) {
    const candidate = path.join(outputDir, `${safeBase}${index === 0 ? '' : `-${index + 1}`}.${suffix}`)
    let handle
    try {
      handle = await fs.open(candidate, 'wx', 0o644)
      await handle.writeFile(buffer)
      return candidate
    } catch (error) {
      if (error?.code === 'EEXIST') continue
      throw new CliError(`无法保存视频：${candidate}（${describeFsError(error)}）`, {
        code: 'video_save_failed',
      })
    } finally {
      await handle?.close().catch(() => {})
    }
  }
  throw new CliError(`无法为视频生成不冲突的文件名：${safeBase}`, { code: 'video_save_failed' })
}

export function newVideoBasename(jobId) {
  return sanitizeBaseName(`yiai-video-${jobId || crypto.randomUUID()}`)
}
