import fs from 'node:fs/promises'
import path from 'node:path'
import { CliError, atomicWriteJson, describeFsError } from './util.mjs'

const JOB_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/

export class JobStore {
  constructor(filePath, record) {
    this.filePath = filePath
    this.record = record
    this.chain = Promise.resolve()
  }

  static async create(filePath, record) {
    const store = new JobStore(filePath, record)
    try {
      // Never replace an existing job record: a repeated submission must find
      // the first record instead of starting a second paid run under its id.
      await atomicWriteJson(filePath, record, { mode: 0o600, exclusive: true })
    } catch (error) {
      if (error?.code === 'EEXIST') {
        throw new CliError(`任务记录已存在，不会覆盖：${filePath}`, {
          code: 'job_exists',
          hint: '请用 --job-status 检查已有任务；不要覆盖或重新提交它。',
        })
      }
      throw new CliError(`无法写入任务记录：${filePath}（${describeFsError(error)}）`, {
        code: 'job_write_failed',
        hint: '任务记录必须保存在磁盘上。不会在无法保存任务记录时发起付费请求。',
      })
    }
    return store
  }

  static fromFile(filePath, record) {
    return new JobStore(filePath, record)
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

export function createJobRecord({ jobId, plan, itemCount, now = new Date() }) {
  const timestamp = now.toISOString()
  return {
    schema_version: 1,
    job_id: jobId,
    created_at: timestamp,
    updated_at: timestamp,
    completed_at: null,
    command: plan.edit ? 'edit' : 'generate',
    model: plan.model,
    profile: plan.profileId,
    endpoint: plan.endpoint,
    timeout_seconds: plan.timeoutSeconds,
    request: {
      size: plan.fields.size || null,
      aspect: plan.aspect || null,
      resolution: plan.resolution || null,
      quality: plan.fields.quality || null,
      background: plan.fields.background || null,
      output_format: plan.fields.output_format || null,
      reference_count: plan.referenceCount,
      has_mask: Boolean(plan.mask),
      has_markup: Boolean(plan.markup),
      request_mode: plan.requestMode,
    },
    items: Array.from({ length: itemCount }, (_, index) => ({
      index,
      state: 'queued',
      http_status: null,
      error_code: null,
      total_images: null,
      saved_files: [],
      pending_files: [],
    })),
  }
}

export function jobFilePath(jobsDir, jobId) {
  if (!JOB_ID_PATTERN.test(String(jobId))) {
    throw new CliError('任务号格式无效。', { code: 'invalid_job_id' })
  }
  return path.join(jobsDir, `${jobId}.json`)
}

export async function readJobFile(filePath) {
  let parsed
  try {
    parsed = JSON.parse(await fs.readFile(filePath, 'utf8'))
  } catch (error) {
    throw new CliError(`无法读取任务记录：${filePath}（${describeFsError(error)}）`, {
      code: 'job_read_failed',
    })
  }
  if (!parsed || parsed.schema_version !== 1 || typeof parsed.job_id !== 'string' || !Array.isArray(parsed.items)) {
    throw new CliError(`任务记录格式无效：${filePath}`, { code: 'invalid_job_record' })
  }
  return parsed
}

export async function findJobFile(jobId, directories) {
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

export async function listJobFiles(directories) {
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
      throw new CliError(`无法读取任务目录：${absolute}（${describeFsError(error)}）`, {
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

function stateSummary(item) {
  return item?.state || 'unknown'
}

export function summarizeJob(record) {
  const counts = {}
  for (const item of record.items || []) {
    counts[stateSummary(item)] = (counts[stateSummary(item)] || 0) + 1
  }
  const saved = counts.saved || 0
  const unknown = (counts.sending || 0) + (counts.responded || 0) + (counts.unknown || 0) + (counts['empty-result'] || 0)
  const pending = (counts['billed-not-saved'] || 0)
  const parts = []
  if (saved) parts.push(`${saved} 已保存`)
  if (unknown) parts.push(`${unknown} 状态未知`)
  if (pending) parts.push(`${pending} 已生成未保存`)
  if (counts.rejected) parts.push(`${counts.rejected} 被拒绝`)
  if (counts['not-sent']) parts.push(`${counts['not-sent']} 未发出`)
  if (counts.queued) parts.push(`${counts.queued} 排队`)
  return parts.join('，') || '无任务'
}

export function itemStatusText(item) {
  switch (item.state) {
    case 'queued':
      return '尚未发出（queued）'
    case 'sending':
      return '请求已发起或可能发起；进程若已中断，状态未知（可能已扣费）'
    case 'responded':
      return '已收到网关响应但结果未记录完整；可能已扣费'
    case 'saved':
      return '已保存'
    case 'not-sent':
      return '未发出（不会扣费）'
    case 'rejected':
      return `网关拒绝（HTTP ${item.http_status || '?'}）；通常未生成，修正前不要原样重试`
    case 'unknown':
      return '状态未知（可能已受理/扣费）；不要自动重发'
    case 'billed-not-saved':
      return '已生成但未全部保存（可能已扣费）；不要自动重发'
    case 'empty-result':
      return '网关响应成功但没有图片；可能已扣费；不要自动重发'
    default:
      return `未知状态：${item.state}`
  }
}

export function formatJobStatus(record, { filePath } = {}) {
  const lines = [
    `Job: ${record.job_id}`,
    `Task record: ${filePath || '(未知路径)'}`,
    `Model: ${record.model}  Profile: ${record.profile}`,
    `Endpoint: /v1/${record.endpoint}`,
    record.request?.has_mask ? 'Mask: 是（仅作用于第一张参考图）' : null,
    record.request?.size ? `Size: ${record.request.size}` : null,
    `Items: ${record.items.length}`,
    `Summary: ${summarizeJob(record)}`,
    `Created: ${record.created_at}`,
    `Updated: ${record.updated_at}`,
  ].filter(Boolean)
  for (const item of record.items) {
    lines.push(`[${item.index + 1}/${record.items.length}] ${itemStatusText(item)}${item.error_code ? ` (code: ${item.error_code})` : ''}`)
    for (const file of item.saved_files || []) lines.push(`  saved: ${file}`)
    for (const file of item.pending_files || []) lines.push(`  pending download: ${file}`)
  }
  return lines.join('\n')
}

export async function updateJobAfterDownload({
  jobId,
  itemIndex,
  pendingPath,
  savedPath,
  searchDirectories,
}) {
  const filePath = await findJobFile(jobId, searchDirectories)
  if (!filePath) return { updated: false, reason: '任务记录未找到' }
  const record = await readJobFile(filePath)
  const item = record.items.find((entry) => entry.index === itemIndex)
  if (!item) return { updated: false, reason: '任务项未找到' }
  const store = JobStore.fromFile(filePath, record)
  await store.update((next) => {
    const target = next.items.find((entry) => entry.index === itemIndex)
    if (!target) return
    target.pending_files = (target.pending_files || []).filter((file) => file !== pendingPath)
    if (!(target.saved_files || []).includes(savedPath)) {
      target.saved_files = [...(target.saved_files || []), savedPath]
    }
    if (
      Number.isInteger(target.total_images) &&
      target.total_images > 0 &&
      target.saved_files.length >= target.total_images &&
      target.pending_files.length === 0
    ) {
      target.state = 'saved'
    }
    if (!next.completed_at && next.items.every((entry) => !['queued', 'sending', 'responded'].includes(entry.state))) {
      next.completed_at = new Date().toISOString()
    }
  })
  return { updated: true, filePath }
}
