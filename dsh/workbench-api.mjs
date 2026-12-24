import crypto from 'node:crypto'
import { createReadStream } from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'
import { pipeline } from 'node:stream/promises'
import {
  DEFAULT_OUTPUT_DIR,
  MAX_DOWNLOAD_BYTES,
  MAX_LOCAL_IMAGE_BYTES,
} from '../plugins/yiai-image-gen/skills/yiai-image-gen/scripts/lib/constants.mjs'
import { runCli } from '../plugins/yiai-image-gen/skills/yiai-image-gen/scripts/lib/cli.mjs'
import {
  configDirectory,
  jobDirectoryCandidates,
} from '../plugins/yiai-image-gen/skills/yiai-image-gen/scripts/lib/config.mjs'
import { detectImageType } from '../plugins/yiai-image-gen/skills/yiai-image-gen/scripts/lib/images.mjs'
import {
  invertMaskAlpha,
  inspectMask,
  readImageDimensions,
} from '../plugins/yiai-image-gen/skills/yiai-image-gen/scripts/lib/mask.mjs'
import {
  findJobFile,
  listJobFiles,
  readJobFile,
} from '../plugins/yiai-image-gen/skills/yiai-image-gen/scripts/lib/jobs.mjs'
import { CliError, truncate } from '../plugins/yiai-image-gen/skills/yiai-image-gen/scripts/lib/util.mjs'

export const WORKBENCH_PATH = '/yiai-tools/workbench'
export const WORKBENCH_LIBRARY_LIMIT = 240
export const WORKBENCH_REFERENCE_LIMIT_BYTES = MAX_LOCAL_IMAGE_BYTES
export const WORKBENCH_MAX_COUNT = 4

const JSON_BODY_LIMIT_BYTES = 256 * 1024
const MAX_REFERENCE_COUNT = 32
const PROMPT_LIMIT = 16_000
const INDEX_CACHE_TTL_MS = 5_000
const ASSET_MAX_BYTES = Math.max(MAX_LOCAL_IMAGE_BYTES, MAX_DOWNLOAD_BYTES)
const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif'])
const DOWNLOAD_EXTENSIONS = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
}
const REFERENCE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp'])
const ACTIVE_STATES = new Set(['queued', 'sending', 'responded'])
const TERMINAL_STATES = new Set([
  'saved',
  'not-sent',
  'rejected',
  'unknown',
  'billed-not-saved',
  'empty-result',
])
function isUnfinishedItem(item) {
  const state = typeof item?.state === 'string' ? item.state : 'unknown'
  return ACTIVE_STATES.has(state) || !TERMINAL_STATES.has(state)
}
const JOB_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/
const SUBMISSION_ID_PATTERN = /^yiai-wb-[a-f0-9]{32}$/
const ASSET_ID_PATTERN = /^[a-f0-9]{64}$/
const JOB_KEYS = new Set([
  'submissionId',
  'prompt',
  'model',
  'count',
  'references',
  'mask',
  'markup',
  'aspect',
  'resolution',
  'size',
  'quality',
  'background',
  'outputFormat',
])

class WorkbenchError extends Error {
  constructor(message, statusCode, code) {
    super(message)
    this.name = 'WorkbenchError'
    this.statusCode = statusCode
    this.code = code
  }
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex')
}

function sessionKey(sessionId) {
  return sha256(`yiai-workbench\0${sessionId}`)
}

function isWithin(root, candidate) {
  const relative = path.relative(root, candidate)
  return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative)
}

function assertSessionId(sessionId) {
  if (typeof sessionId !== 'string' || !sessionId || sessionId.length > 512 || /[\u0000-\u001f\u007f]/.test(sessionId)) {
    throw new WorkbenchError('缺少有效的会话标识。', 400, 'invalid_session')
  }
}

function optionalText(value, label, maxLength = 200) {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string') {
    throw new WorkbenchError(`${label} 必须是字符串。`, 400, 'invalid_request')
  }
  const trimmed = value.trim()
  if (trimmed.length > maxLength || /[\u0000-\u001f\u007f]/.test(trimmed)) {
    throw new WorkbenchError(`${label} 格式无效或过长。`, 400, 'invalid_request')
  }
  return trimmed || undefined
}

function normalizeJobPayload(payload) {
  if (!isPlainObject(payload)) {
    throw new WorkbenchError('请求体必须是 JSON 对象。', 400, 'invalid_request')
  }
  for (const key of Object.keys(payload)) {
    if (!JOB_KEYS.has(key)) {
      throw new WorkbenchError(`请求体不支持字段 "${key}"。`, 400, 'invalid_request')
    }
  }
  if (typeof payload.prompt !== 'string' || !payload.prompt.trim()) {
    throw new WorkbenchError('提示词不能为空。', 400, 'invalid_prompt')
  }
  if (payload.prompt.length > PROMPT_LIMIT) {
    throw new WorkbenchError(`提示词不能超过 ${PROMPT_LIMIT} 个字符。`, 400, 'invalid_prompt')
  }

  const count = payload.count === undefined ? 1 : payload.count
  if (!Number.isInteger(count) || count < 1 || count > WORKBENCH_MAX_COUNT) {
    throw new WorkbenchError(`count 必须是 1 到 ${WORKBENCH_MAX_COUNT} 之间的整数。`, 400, 'invalid_count')
  }

  const rawReferences = payload.references === undefined ? [] : payload.references
  if (!Array.isArray(rawReferences) || rawReferences.length > MAX_REFERENCE_COUNT
    || rawReferences.some((id) => typeof id !== 'string' || !ASSET_ID_PATTERN.test(id))) {
    throw new WorkbenchError('references 必须是有效的资产 ID 数组。', 400, 'invalid_reference')
  }
  if (payload.submissionId !== undefined
    && (typeof payload.submissionId !== 'string' || !SUBMISSION_ID_PATTERN.test(payload.submissionId))) {
    throw new WorkbenchError('submissionId 格式无效。', 400, 'invalid_submission')
  }
  let mask
  let markup
  if (payload.mask !== undefined) {
    const value = payload.mask
    if (!isPlainObject(value) || Object.keys(value).length !== 2
      || typeof value.referenceId !== 'string' || !ASSET_ID_PATTERN.test(value.referenceId)
      || typeof value.assetId !== 'string' || !ASSET_ID_PATTERN.test(value.assetId)) {
      throw new WorkbenchError('mask 必须包含有效的 referenceId 和 assetId。', 400, 'invalid_mask')
    }
    if (rawReferences.length === 0 || rawReferences[0] !== value.referenceId) {
      throw new WorkbenchError('局部遮罩只能对应第一张参考图。', 400, 'invalid_mask')
    }
    mask = { referenceId: value.referenceId, assetId: value.assetId }
  }
  if (payload.markup !== undefined) {
    const value = payload.markup
    if (!isPlainObject(value) || Object.keys(value).length !== 2
      || typeof value.referenceId !== 'string' || !ASSET_ID_PATTERN.test(value.referenceId)
      || typeof value.assetId !== 'string' || !ASSET_ID_PATTERN.test(value.assetId)) {
      throw new WorkbenchError('markup 必须包含有效的 referenceId 和 assetId。', 400, 'invalid_markup')
    }
    if (rawReferences.length === 0 || rawReferences[0] !== value.referenceId) {
      throw new WorkbenchError('标注图层只能对应第一张参考图。', 400, 'invalid_markup')
    }
    if (mask) throw new WorkbenchError('不能同时使用 mask 和 markup。', 400, 'conflicting_markup_mask')
    markup = { referenceId: value.referenceId, assetId: value.assetId }
  }

  return {
    submissionId: payload.submissionId,
    prompt: payload.prompt,
    count,
    references: [...rawReferences],
    mask,
    markup,
    model: optionalText(payload.model, 'model'),
    aspect: optionalText(payload.aspect, 'aspect'),
    resolution: optionalText(payload.resolution, 'resolution'),
    size: optionalText(payload.size, 'size'),
    quality: optionalText(payload.quality, 'quality'),
    background: optionalText(payload.background, 'background'),
    outputFormat: optionalText(payload.outputFormat, 'outputFormat'),
  }
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload)
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Length': Buffer.byteLength(body),
    ...extraHeaders,
  })
  res.end(body)
}

async function readRequestBody(req, limit, code) {
  const declared = Number(req.headers['content-length'])
  if (Number.isFinite(declared) && declared > limit) {
    throw new WorkbenchError('请求体过大。', 413, code)
  }
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    total += chunk.length
    if (total > limit) throw new WorkbenchError('请求体过大。', 413, code)
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

async function readJsonBody(req) {
  const body = await readRequestBody(req, JSON_BODY_LIMIT_BYTES, 'payload_too_large')
  const text = body.toString('utf8')
  if (!text.trim()) throw new WorkbenchError('请求体不能为空。', 400, 'invalid_json')
  try {
    return JSON.parse(text)
  } catch {
    throw new WorkbenchError('请求体不是有效 JSON。', 400, 'invalid_json')
  }
}

function publicAsset(entry) {
  return {
    id: entry.id,
    mime: entry.mime,
    bytes: entry.bytes,
    createdAt: new Date(entry.mtimeMs).toISOString(),
    source: entry.source,
    canReference: entry.canReference,
  }
}

function assetDownloadName(entry) {
  return `yiai-image-${entry.id.slice(0, 12)}.${DOWNLOAD_EXTENSIONS[entry.mime] || 'img'}`
}

async function readAssetEntry(realPath, source) {
  let stat
  try {
    stat = await fs.stat(realPath)
  } catch {
    return null
  }
  if (!stat.isFile() || stat.size <= 0 || stat.size > ASSET_MAX_BYTES) return null
  const header = Buffer.alloc(32)
  let handle
  try {
    handle = await fs.open(realPath, 'r')
    const { bytesRead } = await handle.read(header, 0, header.length, 0)
    const type = detectImageType(header.subarray(0, bytesRead))
    if (!type) return null
    return {
      id: sha256(realPath),
      realPath,
      mime: type.mime,
      bytes: stat.size,
      mtimeMs: stat.mtimeMs,
      source,
      canReference: REFERENCE_MIMES.has(type.mime) && stat.size <= MAX_LOCAL_IMAGE_BYTES,
    }
  } catch {
    return null
  } finally {
    await handle?.close().catch(() => {})
  }
}

function runtimeOptions({ env = process.env, cwd, homeDir } = {}) {
  return { env: env ?? process.env, cwd, homeDir }
}

async function resolveReadRoots(options, key) {
  const candidates = [
    {
      dir: path.resolve(options.cwd, DEFAULT_OUTPUT_DIR),
      source: 'generated',
    },
    {
      // Older versions fell back to this sibling directory when a sandbox
      // could not write to Pictures. Keep those workspace images readable.
      dir: path.resolve(options.cwd, 'yiai-images'),
      source: 'generated',
    },
    {
      dir: path.join(configDirectory(options), 'workbench', 'uploads', key),
      source: 'upload',
    },
  ]
  const seen = new Set()
  const roots = []
  for (const candidate of candidates) {
    let real
    try {
      real = await fs.realpath(candidate.dir)
      if (!(await fs.stat(real)).isDirectory()) continue
    } catch {
      continue
    }
    if (seen.has(real)) continue
    seen.add(real)
    roots.push({ real, source: candidate.source })
  }
  return roots
}

async function scanImageDirectory(root, source) {
  const entries = new Map()
  let dirents
  try {
    dirents = await fs.readdir(root, { withFileTypes: true })
  } catch {
    return entries
  }
  for (const dirent of dirents) {
    if (!dirent.isFile() || !IMAGE_EXTENSIONS.has(path.extname(dirent.name).toLowerCase())) continue
    const candidate = path.join(root, dirent.name)
    let realPath
    try {
      realPath = await fs.realpath(candidate)
      if (!isWithin(root, realPath)) continue
    } catch {
      continue
    }
    const entry = await readAssetEntry(realPath, source)
    if (entry) entries.set(entry.id, entry)
  }
  return entries
}

function pickJobError(lines) {
  const selected = lines
    .filter((line) => line.startsWith('错误:') || line.startsWith('提示:'))
    .map((line) => line.replace(/^(错误|提示):\s*/, ''))
    .filter(Boolean)
  if (selected.length === 0) return null
  return truncate(selected.slice(0, 4).join('\n'), 800)
}

export function createWorkbenchHandler({
  sessions,
  workingDirectory,
  env = process.env,
  homeDir,
  runJob = runCli,
  cacheTtlMs = INDEX_CACHE_TTL_MS,
  now = () => Date.now(),
} = {}) {
  const indexCache = new Map()
  const busySessions = new Set()
  const activeBySession = new Map()

  async function workspaceFor(sessionId) {
    assertSessionId(sessionId)
    const session = typeof sessions?.get === 'function' ? sessions.get(sessionId) : undefined
    if (!session) throw new WorkbenchError('当前会话不可用；请打开会话后重试。', 404, 'session_not_found')
    let cwd
    try {
      cwd = workingDirectory?.get?.(session)
    } catch {
      cwd = undefined
    }
    cwd = cwd || session.header?.cwd || workingDirectory?.defaultDirectory
    if (typeof cwd !== 'string' || !cwd) {
      throw new WorkbenchError('无法确定当前会话的工作目录。', 409, 'session_directory_unavailable')
    }
    const key = sessionKey(sessionId)
    const options = runtimeOptions({ env, cwd: path.resolve(cwd), homeDir })
    return { key, options }
  }

  async function getIndex(ws, { refresh = false } = {}) {
    const cached = indexCache.get(ws.key)
    if (!refresh && cached && cached.cwd === ws.options.cwd && cached.expiresAt > now()) return cached
    const roots = await resolveReadRoots(ws.options, ws.key)
    const entries = new Map()
    for (const root of roots) {
      for (const [id, entry] of await scanImageDirectory(root.real, root.source)) entries.set(id, entry)
    }
    const ordered = [...entries.values()].sort((a, b) => b.mtimeMs - a.mtimeMs || a.id.localeCompare(b.id))
    const next = {
      cwd: ws.options.cwd,
      expiresAt: now() + cacheTtlMs,
      entries,
      ordered,
    }
    indexCache.set(ws.key, next)
    return next
  }

  async function assetById(ws, id, { refresh = true } = {}) {
    if (!ASSET_ID_PATTERN.test(id)) return null
    let index = await getIndex(ws)
    let entry = index.entries.get(id)
    if (!entry && refresh) {
      index = await getIndex(ws, { refresh: true })
      entry = index.entries.get(id)
    }
    return entry || null
  }

  async function savedFileAsset(ws, filePath) {
    if (typeof filePath !== 'string' || !filePath || filePath.includes('\0')) return null
    let realPath
    try {
      realPath = await fs.realpath(path.resolve(ws.options.cwd, filePath))
    } catch {
      return null
    }
    const roots = await resolveReadRoots(ws.options, ws.key)
    if (!roots.some((root) => root.source === 'generated' && isWithin(root.real, realPath))) return null
    return readAssetEntry(realPath, 'generated')
  }

  async function readOwnedJob(ws, jobId, { allowForeign = false } = {}) {
    const filePath = await findJobFile(jobId, jobDirectoryCandidates(ws.options))
    if (!filePath) return null
    let record
    try {
      record = await readJobFile(filePath)
    } catch (error) {
      if (error?.code === 'job_read_failed') {
        throw new WorkbenchError('没有找到该任务记录。', 404, 'job_not_found')
      }
      throw new WorkbenchError('无法读取该任务记录。', 500, 'job_read_failed')
    }
    if (record.job_id !== jobId) {
      throw new WorkbenchError('任务记录与任务号不一致。', 500, 'invalid_job_record')
    }
    // Records from the official CLI have no owner. They must never become
    // readable through a guessed workbench id; only records created by this
    // bridge carry the private, hashed session key.
    if (record.workbench_session_key !== ws.key) {
      if (allowForeign) return { conflict: true }
      throw new WorkbenchError('没有找到该任务记录。', 404, 'job_not_found')
    }
    return { filePath, record }
  }

  async function getJobRecord(ws, jobId) {
    if (!JOB_ID_PATTERN.test(jobId)) throw new WorkbenchError('任务号格式无效。', 400, 'invalid_job_id')
    const found = await readOwnedJob(ws, jobId)
    if (!found) throw new WorkbenchError('没有找到该任务记录。', 404, 'job_not_found')
    return found
  }

  async function hasActiveOwnedJob(ws) {
    let files
    try {
      files = await listJobFiles(jobDirectoryCandidates(ws.options))
      for (const { filePath } of files) {
        let record
        try {
          record = await readJobFile(filePath)
        } catch (error) {
          if (error?.code === 'job_read_failed') {
            // A record may disappear between listing and reading; that does
            // not block. Other unreadable records might be this session's
            // active job, so fail closed rather than risk a second paid run.
            try {
              await fs.access(filePath)
            } catch (accessError) {
              if (accessError?.code === 'ENOENT') continue
              throw error
            }
          }
          throw error
        }
        if (record.workbench_session_key !== ws.key) continue
        if (Array.isArray(record.items) && record.items.some(isUnfinishedItem)) {
          return true
        }
      }
    } catch {
      throw new WorkbenchError('无法检查已有任务记录；为避免重复提交，本次没有发送请求。请检查任务目录后重试。', 500, 'workbench_records_unreadable')
    }
    return false
  }

  async function jobState(ws, jobId) {
    const { record } = await getJobRecord(ws, jobId)
    const items = []
    for (const item of record.items) {
      const assets = []
      for (const filePath of Array.isArray(item.saved_files) ? item.saved_files : []) {
        const entry = await savedFileAsset(ws, filePath)
        if (entry && !assets.some((asset) => asset.id === entry.id)) assets.push(publicAsset(entry))
      }
      items.push({
        index: Number.isInteger(item.index) ? item.index : items.length,
        state: typeof item.state === 'string' ? item.state : 'unknown',
        httpStatus: Number.isInteger(item.http_status) ? item.http_status : null,
        errorCode: typeof item.error_code === 'string' ? item.error_code.slice(0, 100) : null,
        totalImages: Number.isInteger(item.total_images) ? item.total_images : null,
        savedFileCount: Array.isArray(item.saved_files) ? item.saved_files.length : 0,
        pendingDownloadCount: Array.isArray(item.pending_files) ? item.pending_files.length : 0,
        assets,
      })
    }
    // Unknown/future states are unfinished too. Only a complete set of
    // explicitly terminal items may release the per-session guard.
    const active = items.some(isUnfinishedItem)
    const tracked = activeBySession.get(ws.key) === jobId
    // A job record created by another process (including the previous host
    // before a reload) is never treated as live. Its last update may still be
    // in flight or may never arrive, so only the handler that started it may
    // report it as running. Everything else is deliberately fail-closed.
    const running = active && tracked
    if (active && !running) indexCache.delete(ws.key)
    const request = isPlainObject(record.request) ? record.request : {}
    return {
      jobId,
      command: record.command === 'edit' ? 'edit' : 'generate',
      model: typeof record.model === 'string' ? record.model.slice(0, 200) : '',
      profile: typeof record.profile === 'string' ? record.profile.slice(0, 80) : '',
      createdAt: typeof record.created_at === 'string' ? record.created_at : null,
      updatedAt: typeof record.updated_at === 'string' ? record.updated_at : null,
      completedAt: typeof record.completed_at === 'string' ? record.completed_at : null,
      request: {
        size: typeof request.size === 'string' ? request.size : null,
        aspect: typeof request.aspect === 'string' ? request.aspect : null,
        resolution: typeof request.resolution === 'string' ? request.resolution : null,
        quality: typeof request.quality === 'string' ? request.quality : null,
        background: typeof request.background === 'string' ? request.background : null,
        outputFormat: typeof request.output_format === 'string' ? request.output_format : null,
        referenceCount: Number.isInteger(request.reference_count) ? request.reference_count : 0,
        hasMask: request.has_mask === true,
      },
      active,
      running,
      interrupted: active && !running,
      terminal: !active && items.length > 0 && items.every((item) => TERMINAL_STATES.has(item.state)),
      items,
    }
  }

  async function libraryState(ws) {
    const index = await getIndex(ws, { refresh: true })
    return {
      items: index.ordered.slice(0, WORKBENCH_LIBRARY_LIMIT).map(publicAsset),
      total: index.ordered.length,
      truncated: index.ordered.length > WORKBENCH_LIBRARY_LIMIT,
      limits: {
        maxCount: WORKBENCH_MAX_COUNT,
        maxReferenceBytes: WORKBENCH_REFERENCE_LIMIT_BYTES,
        maxLibraryItems: WORKBENCH_LIBRARY_LIMIT,
      },
    }
  }

  async function uploadReference(ws, req) {
    const body = await readRequestBody(req, WORKBENCH_REFERENCE_LIMIT_BYTES, 'reference_too_large')
    if (body.length === 0) throw new WorkbenchError('参考图不能为空。', 400, 'invalid_reference_image')
    const type = detectImageType(body)
    if (!type || !REFERENCE_MIMES.has(type.mime)) {
      throw new WorkbenchError('参考图只支持 PNG、JPEG 或 WebP。', 415, 'reference_image_type')
    }
    const directory = path.join(configDirectory(ws.options), 'workbench', 'uploads', ws.key)
    await fs.mkdir(directory, { recursive: true, mode: 0o700 })
    const root = await fs.realpath(directory)
    if (root !== directory && !isWithin(path.dirname(root), root)) {
      throw new WorkbenchError('无法使用参考图存储目录。', 500, 'reference_storage_failed')
    }
    const filename = `${sha256(body)}.${type.ext}`
    const destination = path.join(root, filename)
    const temporary = path.join(root, `.${crypto.randomBytes(8).toString('hex')}.tmp`)
    try {
      await fs.writeFile(temporary, body, { flag: 'wx', mode: 0o600 })
      await fs.rename(temporary, destination)
    } catch {
      await fs.rm(temporary, { force: true }).catch(() => {})
      throw new WorkbenchError('无法保存参考图。', 500, 'reference_storage_failed')
    }
    indexCache.delete(ws.key)
    const entry = await readAssetEntry(destination, 'upload')
    if (!entry) throw new WorkbenchError('无法读取刚保存的参考图。', 500, 'reference_storage_failed')
    return publicAsset(entry)
  }

  function maskDirectory(ws) {
    // v2 stores masks in the images-edits convention. Never reuse masks saved
    // by older workbench versions, which sent their alpha channel inverted.
    return path.join(configDirectory(ws.options), 'workbench', 'masks-v2', ws.key)
  }

  async function resolveMaskAsset(ws, id) {
    if (!ASSET_ID_PATTERN.test(id)) return null
    let directory
    let realPath
    try {
      directory = await fs.realpath(maskDirectory(ws))
      realPath = await fs.realpath(path.join(directory, `${id}.png`))
    } catch {
      return null
    }
    if (path.relative(directory, realPath) !== `${id}.png`) return null
    let data
    try {
      const stat = await fs.stat(realPath)
      if (!stat.isFile() || stat.size <= 0 || stat.size > WORKBENCH_REFERENCE_LIMIT_BYTES) return null
      data = await fs.readFile(realPath)
    } catch {
      return null
    }
    if (sha256(data) !== id) return null
    return { id, realPath, data }
  }

  async function uploadMask(ws, req) {
    const contentType = String(req.headers['content-type'] || '').split(';', 1)[0].trim().toLowerCase()
    if (contentType !== 'image/png') {
      throw new WorkbenchError('局部遮罩必须使用 image/png 上传。', 415, 'invalid_mask_type')
    }
    const body = await readRequestBody(req, WORKBENCH_REFERENCE_LIMIT_BYTES, 'mask_too_large')
    if (body.length === 0) throw new WorkbenchError('局部遮罩不能为空。', 400, 'invalid_mask_image')
    let info
    try {
      info = inspectMask(body)
    } catch (error) {
      throw new WorkbenchError(error.message, 400, error.code || 'invalid_mask_image')
    }
    // The browser canvas uses opaque white for painted marks while the edits
    // API uses transparent pixels for the editable region. Persist only the
    // canonical API orientation so retries and task replays reuse it safely.
    const canonicalMask = invertMaskAlpha(body)
    const directory = maskDirectory(ws)
    await fs.mkdir(directory, { recursive: true, mode: 0o700 })
    const root = await fs.realpath(directory)
    if (root !== directory && !isWithin(path.dirname(root), root)) {
      throw new WorkbenchError('无法使用遮罩存储目录。', 500, 'mask_storage_failed')
    }
    const id = sha256(canonicalMask)
    const destination = path.join(root, `${id}.png`)
    const temporary = path.join(root, `.${crypto.randomBytes(8).toString('hex')}.tmp`)
    try {
      await fs.writeFile(temporary, canonicalMask, { flag: 'wx', mode: 0o600 })
      try {
        await fs.link(temporary, destination)
      } catch (error) {
        if (error?.code !== 'EEXIST') throw error
      }
    } catch {
      throw new WorkbenchError('无法保存局部遮罩。', 500, 'mask_storage_failed')
    } finally {
      await fs.rm(temporary, { force: true }).catch(() => {})
    }
    const stored = await resolveMaskAsset(ws, id)
    if (!stored) throw new WorkbenchError('无法读取刚保存的局部遮罩。', 500, 'mask_storage_failed')
    return { assetId: id, width: info.width, height: info.height, bytes: canonicalMask.length }
  }

  async function uploadMarkup(ws, req) {
    const contentType = String(req.headers['content-type'] || '').split(';', 1)[0].trim().toLowerCase()
    if (contentType !== 'image/png') throw new WorkbenchError('标注图层必须使用 image/png 上传。', 415, 'invalid_markup_type')
    const body = await readRequestBody(req, WORKBENCH_REFERENCE_LIMIT_BYTES, 'markup_too_large')
    if (body.length === 0) throw new WorkbenchError('标注图层不能为空。', 400, 'invalid_markup_image')
    let info
    try { info = inspectMask(body) } catch (error) {
      throw new WorkbenchError(error.message, 400, error.code || 'invalid_markup_image')
    }
    const directory = path.join(configDirectory(ws.options), 'workbench', 'markup-v1', ws.key)
    await fs.mkdir(directory, { recursive: true, mode: 0o700 })
    const root = await fs.realpath(directory)
    const id = sha256(body)
    const destination = path.join(root, `${id}.png`)
    await fs.writeFile(destination, body, { flag: 'wx', mode: 0o600 }).catch((error) => {
      if (error?.code !== 'EEXIST') throw new WorkbenchError('无法保存标注图层。', 500, 'markup_storage_failed')
    })
    return { assetId: id, width: info.width, height: info.height, bytes: body.length }
  }

  async function buildArgv(ws, input) {
    const argv = [
      '--prompt', input.prompt,
      '--output-dir', path.resolve(ws.options.cwd, DEFAULT_OUTPUT_DIR),
    ]
    if (input.model) argv.push('--model', input.model)
    if (input.aspect) argv.push('--aspect', input.aspect)
    if (input.resolution) argv.push('--resolution', input.resolution)
    if (input.size) argv.push('--size', input.size)
    if (input.quality) argv.push('--quality', input.quality)
    if (input.background) argv.push('--background', input.background)
    if (input.outputFormat) argv.push('--output-format', input.outputFormat)
    if (input.references.length > 0) {
      const paths = []
      const entries = []
      for (const id of input.references) {
        let entry = await assetById(ws, id, { refresh: false })
        if (!entry) entry = await assetById(ws, id, { refresh: true })
        if (!entry) throw new WorkbenchError('一张参考图已不存在，请重新选择。', 400, 'reference_not_found')
        if (!entry.canReference) {
          throw new WorkbenchError('参考图只支持不超过 20MB 的 PNG、JPEG 或 WebP。', 400, 'reference_image_type')
        }
        paths.push(entry.realPath)
        entries.push(entry)
      }
      argv.push('--edit')
      for (const referencePath of paths) argv.push('--image', referencePath)
      if (input.mask) {
        if (entries[0].id !== input.mask.referenceId) {
          throw new WorkbenchError('局部遮罩只能对应第一张参考图。', 400, 'invalid_mask')
        }
        const mask = await resolveMaskAsset(ws, input.mask.assetId)
        if (!mask) throw new WorkbenchError('局部遮罩已不存在，请重新标注。', 400, 'mask_not_found')
        let info
        try {
          info = inspectMask(mask.data)
        } catch (error) {
          throw new WorkbenchError('保存的局部遮罩无效，请重新标注。', 400, 'invalid_mask_image')
        }
        let source
        let dimensions
        try {
          source = await fs.readFile(entries[0].realPath)
          dimensions = readImageDimensions(source)
        } catch {
          throw new WorkbenchError('无法核对第一张参考图与遮罩的尺寸。', 400, 'invalid_mask_source')
        }
        if (info.width !== dimensions.width || info.height !== dimensions.height) {
          throw new WorkbenchError('局部遮罩尺寸与第一张参考图不一致，请重新标注。', 400, 'mask_dimensions_mismatch')
        }
        argv.push('--mask', mask.realPath)
      }
      if (input.markup) {
        if (entries[0].id !== input.markup.referenceId) throw new WorkbenchError('标注图层只能对应第一张参考图。', 400, 'invalid_markup')
        const directory = path.join(configDirectory(ws.options), 'workbench', 'markup-v1', ws.key)
        const markupPath = path.join(directory, `${input.markup.assetId}.png`)
        let markup
        try { markup = await fs.readFile(markupPath) } catch { throw new WorkbenchError('标注图层已不存在，请重新标注。', 400, 'markup_not_found') }
        const info = inspectMask(markup)
        const source = await fs.readFile(entries[0].realPath)
        const dimensions = readImageDimensions(source)
        if (info.width !== dimensions.width || info.height !== dimensions.height) throw new WorkbenchError('标注图层尺寸与第一张参考图不一致，请重新标注。', 400, 'markup_dimensions_mismatch')
        argv.push('--markup', markupPath)
      }
    }
    argv.push('--count', String(input.count), '--concurrency', '1')
    return { argv, input }
  }

  async function submitJob(ws, req, res) {
    const contentType = String(req.headers['content-type'] || '').split(';', 1)[0].trim().toLowerCase()
    if (contentType !== 'application/json') {
      throw new WorkbenchError('Content-Type 必须是 application/json。', 415, 'unsupported_media_type')
    }
    const input = normalizeJobPayload(await readJsonBody(req))
    if (input.submissionId && activeBySession.get(ws.key) === input.submissionId) {
      sendJson(res, 202, { jobId: input.submissionId })
      return
    }
    if (busySessions.has(ws.key) || activeBySession.has(ws.key)) {
      throw new WorkbenchError('当前会话已有生成任务在运行，请等待它结束。', 409, 'workbench_job_active')
    }
    busySessions.add(ws.key)
    try {
      if (input.submissionId) {
        const existing = await readOwnedJob(ws, input.submissionId, { allowForeign: true })
        if (existing?.conflict) {
          throw new WorkbenchError('该提交编号已被占用，请重新提交。', 409, 'submission_conflict')
        }
        if (existing) {
          sendJson(res, 202, { jobId: input.submissionId })
          return
        }
      }
      if (await hasActiveOwnedJob(ws)) {
        throw new WorkbenchError('当前会话还有未确认结束的生成任务；请先检查任务记录，不要重复提交。', 409, 'workbench_job_active')
      }
      const { argv } = await buildArgv(ws, input)
      const out = []
      const err = []
      const remember = (bucket) => (line) => {
        if (bucket.length < 24) bucket.push(String(line).slice(0, 2_000))
      }
      let created = null
      let wake
      const createdJob = new Promise((resolve) => { wake = resolve })
      const onJobCreated = (info) => {
        if (created) return
        if (input.submissionId && info?.jobId !== input.submissionId) {
          throw new Error('workbench runner did not preserve the submission id')
        }
        created = info
        wake(info)
      }
      const runPromise = Promise.resolve().then(() => runJob(argv, {
        env: ws.options.env,
        cwd: ws.options.cwd,
        homeDir: ws.options.homeDir,
        onJobCreated,
        jobId: input.submissionId,
        workbenchOwner: ws.key,
        out: remember(out),
        err: remember(err),
      }))
      let settled
      try {
        settled = await Promise.race([
          createdJob.then((info) => ({ created: info })),
          runPromise.then(
            (exitCode) => ({ exitCode }),
            (error) => ({ failure: error }),
          ),
        ])
      } catch (error) {
        settled = { failure: error }
      }
      if (!created && input.submissionId) {
        // Two hosts may race to create the same submission. The loser must
        // report the winner's record, not invite a retry with a new id.
        const raced = await readOwnedJob(ws, input.submissionId, { allowForeign: true })
        if (raced?.conflict) {
          throw new WorkbenchError('该提交编号已被占用，请重新提交。', 409, 'submission_conflict')
        }
        if (raced) {
          sendJson(res, 202, { jobId: input.submissionId })
          return
        }
      }
      if (created) {
        const jobId = created.jobId
        if (typeof jobId !== 'string' || !JOB_ID_PATTERN.test(jobId)) {
          throw new WorkbenchError('任务创建后没有返回有效任务号。', 500, 'invalid_job_id')
        }
        activeBySession.set(ws.key, jobId)
        void runPromise.then(() => {
          if (activeBySession.get(ws.key) === jobId) activeBySession.delete(ws.key)
          indexCache.delete(ws.key)
        }, () => {
          if (activeBySession.get(ws.key) === jobId) activeBySession.delete(ws.key)
          indexCache.delete(ws.key)
        })
        sendJson(res, 202, { jobId })
        return
      }
      const message = pickJobError(err)
        || (settled?.failure ? '无法启动生成任务。' : '生成请求未提交，请检查参数和 YiAI 配置。')
      sendJson(res, 400, {
        error: message,
        code: 'generation_not_started',
        exitCode: Number.isInteger(settled?.exitCode) ? settled.exitCode : null,
      })
    } finally {
      busySessions.delete(ws.key)
    }
  }

  function sendAsset(res, entry, { download = false } = {}) {
    const headers = {
      'Content-Type': entry.mime,
      'Content-Length': entry.bytes,
      'Cache-Control': 'private, max-age=30',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin',
    }
    if (download) headers['Content-Disposition'] = `attachment; filename="${assetDownloadName(entry)}"`
    res.writeHead(200, headers)
    return pipeline(createReadStream(entry.realPath), res).catch(() => {
      res.destroy()
    })
  }

  function errorResponse(res, error) {
    if (res.headersSent) {
      res.destroy()
      return
    }
    if (error instanceof WorkbenchError) {
      sendJson(res, error.statusCode, { error: truncate(error.message, 800), code: error.code })
      return
    }
    if (error instanceof CliError) {
      sendJson(res, 400, {
        error: truncate(error.message, 800),
        code: typeof error.code === 'string' ? error.code : 'invalid_request',
      })
      return
    }
    sendJson(res, 500, { error: '工作台请求失败。', code: 'internal_error' })
  }

  return async function workbenchHandler(req, res) {
    try {
      const url = new URL(req.url || '/', 'http://localhost')
      if (url.pathname !== WORKBENCH_PATH) {
        sendJson(res, 404, { error: '未找到工作台接口。', code: 'not_found' })
        return
      }
      const action = url.searchParams.get('action')
      if (req.method === 'GET') {
        if (action !== 'library' && action !== 'asset' && action !== 'job') {
          throw new WorkbenchError('不支持的工作台操作。', 400, 'invalid_action')
        }
        const ws = await workspaceFor(url.searchParams.get('sessionId'))
        if (action === 'library') {
          sendJson(res, 200, await libraryState(ws))
          return
        }
        if (action === 'asset') {
          const id = url.searchParams.get('id') || ''
          const entry = await assetById(ws, id, { refresh: false })
          if (!entry) throw new WorkbenchError('图片不存在或不可读取。', 404, 'asset_not_found')
          await sendAsset(res, entry, { download: url.searchParams.get('download') === '1' })
          return
        }
        const jobId = url.searchParams.get('jobId') || ''
        sendJson(res, 200, await jobState(ws, jobId))
        return
      }
      if (req.method === 'POST') {
        if (action !== 'reference' && action !== 'mask' && action !== 'markup' && action !== 'jobs') {
          throw new WorkbenchError('不支持的工作台操作。', 400, 'invalid_action')
        }
        const ws = await workspaceFor(url.searchParams.get('sessionId'))
        if (action === 'reference') {
          sendJson(res, 201, { asset: await uploadReference(ws, req) })
          return
        }
        if (action === 'mask') {
          sendJson(res, 201, { mask: await uploadMask(ws, req) })
          return
        }
        if (action === 'markup') {
          sendJson(res, 201, { markup: await uploadMarkup(ws, req) })
          return
        }
        await submitJob(ws, req, res)
        return
      }
      res.setHeader('Allow', 'GET, POST')
      sendJson(res, 405, { error: '仅支持 GET 和 POST。', code: 'method_not_allowed' })
    } catch (error) {
      errorResponse(res, error)
    }
  }
}

export function registerWorkbenchRoute(ctx) {
  const webServer = Reflect.get(ctx, 'webServer')
  if (!webServer) return
  const handler = createWorkbenchHandler({
    sessions: Reflect.get(ctx, 'sessions'),
    workingDirectory: Reflect.get(ctx, 'workingDirectory'),
  })
  ctx.effect(
    () => webServer.register({
      kind: 'exact',
      path: WORKBENCH_PATH,
      handler,
      auth: 'required',
    }),
    `yiai-tools: GET/POST ${WORKBENCH_PATH}`,
  )
}
