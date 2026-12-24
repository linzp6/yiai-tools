import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'

export class CliError extends Error {
  constructor(message, { code = 'error', exitCode = 1, hint = '', noAutoRetry = false } = {}) {
    super(message)
    this.name = 'CliError'
    this.code = code
    this.exitCode = exitCode
    this.hint = hint
    this.noAutoRetry = noAutoRetry
  }
}

export function maskSecret(value) {
  if (typeof value !== 'string' || value.length === 0) return '（未配置）'
  if (value.length <= 8) return '********'
  return `${value.slice(0, 3)}…${value.slice(-4)}`
}

export function redactText(text, secrets = []) {
  let result = String(text ?? '')
  const ordered = [...new Set(secrets.filter((item) => typeof item === 'string' && item.length > 0))]
    .sort((a, b) => b.length - a.length)
  for (const secret of ordered) {
    result = result.split(secret).join('[REDACTED]')
  }
  return result
}

async function renameReplacing(temporary, filePath) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      await fs.rename(temporary, filePath)
      return
    } catch (error) {
      // Windows readers and scanners can hold a destination handle briefly,
      // making an otherwise atomic replacement fail with EPERM/EBUSY. Retry
      // the same complete temporary file before reporting an update failure.
      if (process.platform !== 'win32'
        || !['EPERM', 'EACCES', 'EBUSY'].includes(error?.code)
        || attempt >= 11) throw error
      await new Promise((resolve) => setTimeout(resolve, Math.min(10 * (attempt + 1), 80)))
    }
  }
}

export async function atomicWriteFile(filePath, data, { mode = 0o600, exclusive = false } = {}) {
  const dir = path.dirname(filePath)
  await fs.mkdir(dir, { recursive: true })
  const temporary = path.join(
    dir,
    `.${path.basename(filePath)}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`,
  )
  try {
    await fs.writeFile(temporary, data, { mode })
    if (exclusive) {
      // A hard link publishes the complete file only if the destination does
      // not exist. Unlike rename it cannot replace an earlier task record.
      await fs.link(temporary, filePath)
      await fs.rm(temporary, { force: true })
    } else {
      await renameReplacing(temporary, filePath)
    }
    if (process.platform !== 'win32') {
      await fs.chmod(filePath, mode).catch(() => {})
    }
  } catch (error) {
    await fs.rm(temporary, { force: true }).catch(() => {})
    throw error
  }
}

export async function atomicWriteJson(filePath, value, options = {}) {
  await atomicWriteFile(filePath, `${JSON.stringify(value, null, 2)}\n`, options)
}

export async function ensureWritableDir(dir) {
  await fs.mkdir(dir, { recursive: true })
  const probe = path.join(dir, `.write-probe-${process.pid}-${crypto.randomBytes(4).toString('hex')}`)
  let handle
  try {
    handle = await fs.open(probe, 'wx', 0o600)
    await handle.close()
    handle = undefined
    await fs.rm(probe, { force: true })
  } catch (error) {
    if (handle) await handle.close().catch(() => {})
    await fs.rm(probe, { force: true }).catch(() => {})
    throw error
  }
}

export function sleep(ms, signal) {
  if (!signal) return new Promise((resolve) => setTimeout(resolve, ms))
  if (signal.aborted) {
    return Promise.reject(Object.assign(new Error('操作已中断'), { name: 'AbortError', code: 'ABORT_ERR' }))
  }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(timer)
      signal.removeEventListener('abort', onAbort)
      reject(Object.assign(new Error('操作已中断'), { name: 'AbortError', code: 'ABORT_ERR' }))
    }
    signal.addEventListener('abort', onAbort, { once: true })
  })
}

export function fileStamp(date = new Date()) {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z').replace('T', '-')
}

export function newJobId(date = new Date()) {
  return `yiai-${fileStamp(date).toLowerCase()}-${crypto.randomBytes(3).toString('hex')}`
}

export function isSafeValue(value, { maxLength = 200 } = {}) {
  return typeof value === 'string' &&
    value.length > 0 &&
    value.length <= maxLength &&
    !/[\u0000-\u001f\u007f]/.test(value)
}

export function hasWhiteSpace(value) {
  return /\s/.test(value)
}

export function describeFsError(error) {
  if (!error || typeof error !== 'object') return '未知错误'
  if (error.code === 'EACCES' || error.code === 'EPERM' || error.code === 'EROFS') return '没有写入权限'
  if (error.code === 'ENOSPC') return '磁盘空间不足'
  if (error.code === 'ENOENT') return '路径不存在'
  return error.code || error.message || '未知错误'
}

export function truncate(value, max = 400) {
  const text = String(value ?? '')
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return text.length > max ? `${text.slice(0, max)}…` : text
}
