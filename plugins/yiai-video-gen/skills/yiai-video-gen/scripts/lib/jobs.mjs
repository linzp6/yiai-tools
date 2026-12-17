import fs from 'node:fs/promises'
import path from 'node:path'
import { CliError, atomicWriteJson, describeFsError } from './util.mjs'

const JOB_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/

export class VideoJobStore {
  constructor(filePath, record) {
    this.filePath = filePath
    this.record = record
    this.chain = Promise.resolve()
  }

  static async create(filePath, record) {
    const store = new VideoJobStore(filePath, record)
    try {
      await atomicWriteJson(filePath, record, { mode: 0o600 })
    } catch (error) {
      throw new CliError(`无法写入视频任务记录：${filePath}（${describeFsError(error)}）`, {
        code: 'job_write_failed',
        hint: '任务记录必须保存到磁盘。不会在无法保存任务记录时发起付费请求。',
      })
    }
    return store
  }

  static fromFile(filePath, record) {
    return new VideoJobStore(filePath, record)
  }

  async update(mutator) {
    const mutate = () => {
      const next = structuredClone(this.record)
      mutator(next)
      next.updated_at = new Date().toISOString()
      return next
    }
    const operation = this.chain.then(async () => {
      const next = mutate()
      await atomicWriteJson(this.filePath, next, { mode: 0o600 })
      this.record = next
      return next
    })
    this.chain = operation.catch(() => {})
    return operation
  }
}

export function createVideoJobRecord({
  jobId,
  provider,
  providerLabel,
  model,
  endpoint,
  request,
  outputDir,
  now = new Date(),
}) {
  const timestamp = now.toISOString()
  return {
    schema_version: 1,
    kind: 'video',
    job_id: jobId,
    created_at: timestamp,
    updated_at: timestamp,
    completed_at: null,
    provider,
    provider_label: providerLabel || provider,
    model,
    endpoint,
    output_dir: outputDir || null,
    status: 'sending',
    http_status: null,
    provider_task_id: null,
    last_remote_status: null,
    request,
    result: null,
    error: null,
  }
}

export function jobFilePath(jobsDir, jobId) {
  if (!JOB_ID_PATTERN.test(String(jobId))) {
    throw new CliError('任务号格式无效。', { code: 'invalid_job_id' })
  }
  return path.join(jobsDir, `${jobId}.json`)
}

export async function readVideoJobFile(filePath) {
  let parsed
  try {
    parsed = JSON.parse(await fs.readFile(filePath, 'utf8'))
  } catch (error) {
    throw new CliError(`无法读取视频任务记录：${filePath}（${describeFsError(error)}）`, {
      code: 'job_read_failed',
    })
  }
  if (
    !parsed ||
    parsed.schema_version !== 1 ||
    parsed.kind !== 'video' ||
    typeof parsed.job_id !== 'string' ||
    typeof parsed.provider !== 'string' ||
    typeof parsed.model !== 'string'
  ) {
    throw new CliError(`视频任务记录格式无效：${filePath}`, { code: 'invalid_job_record' })
  }
  return parsed
}

export async function findVideoJobFile(jobId, directories) {
  if (!JOB_ID_PATTERN.test(String(jobId))) {
    throw new CliError('任务号格式无效。', { code: 'invalid_job_id' })
  }
  for (const dir of directories) {
    const candidate = path.join(dir, `${jobId}.json`)
    try {
      await fs.access(candidate)
      return candidate
    } catch {
      // Try the next directory.
    }
  }
  return null
}

export async function listVideoJobFiles(directories) {
  const seen = new Set()
  const files = []
  for (const dir of directories) {
    const absolute = path.resolve(dir)
    if (seen.has(absolute)) continue
    seen.add(absolute)
    let entries
    try {
      entries = await fs.readdir(absolute, { withFileTypes: true })
    } catch (error) {
      if (error?.code === 'ENOENT') continue
      throw new CliError(`无法读取视频任务目录：${absolute}（${describeFsError(error)}）`, {
        code: 'job_read_failed',
      })
    }
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith('.json')) continue
      const filePath = path.join(absolute, entry.name)
      try {
        const stat = await fs.stat(filePath)
        files.push({ filePath, mtimeMs: stat.mtimeMs })
      } catch {
        // The file disappeared while listing; skip it.
      }
    }
  }
  files.sort((a, b) => b.mtimeMs - a.mtimeMs)
  return files
}

export function videoJobStatusText(record) {
  switch (record.status) {
    case 'sending':
      return '请求已准备或正在发送；若进程中断，可能已发出，状态未知'
    case 'not-sent':
      return '未发出（不会扣费）'
    case 'rejected':
      return `网关拒绝（HTTP ${record.http_status || '?'}）；通常未生成`
    case 'unknown':
      return '状态未知（请求可能已被受理/扣费）；不要自动重新提交'
    case 'accepted':
      return '任务已创建，等待查询结果'
    case 'running':
      return '任务仍在运行'
    case 'query_failed':
      return '状态查询失败，已停止；任务可能仍在运行，可用 --resume 继续查询'
    case 'succeeded':
      return '视频已生成，尚未下载'
    case 'download_failed':
      return '视频已生成，但下载失败；可用 --resume 重试下载'
    case 'downloaded':
      return '已下载'
    case 'failed':
      return '任务失败或已取消'
    default:
      return record.status || '未知状态'
  }
}
