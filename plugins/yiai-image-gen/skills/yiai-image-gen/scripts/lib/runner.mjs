import fs from 'node:fs/promises'
import {
  DOWNLOAD_RETRY_DELAYS_MS,
} from './constants.mjs'
import { extractErrorMessage, requestBuffer } from './http.mjs'
import {
  downloadImageWithRetries,
  extractResultMedia,
  makeResultBasename,
  pendingFilePath,
  writeImageFile,
  writePendingDownload,
} from './images.mjs'
import {
  JobStore,
  createJobRecord,
  jobFilePath,
} from './jobs.mjs'
import { buildRequest } from './plan.mjs'
import { apiUrl } from './url.mjs'
import { newJobId, redactText, truncate } from './util.mjs'

const GATE_STATUSES = new Set([401, 402, 403, 404])

function safeMessage(error, secrets) {
  return truncate(redactText(error?.message || String(error), secrets), 700)
}

export async function runPaidPlan(plan, {
  base,
  apiKey,
  outputDir,
  jobsDir,
  concurrency = 1,
  signal,
  io,
  env = process.env,
  downloadRetryDelaysMs = DOWNLOAD_RETRY_DELAYS_MS,
  onJobCreated,
  jobId: requestedJobId,
  workbenchOwner,
} = {}) {
  if (!base || !apiKey) {
    throw new Error('runPaidPlan requires base URL and API key')
  }
  if (!outputDir || !jobsDir) throw new Error('runPaidPlan requires output and job directories')

  if (workbenchOwner !== undefined && !/^[a-f0-9]{64}$/.test(String(workbenchOwner))) {
    throw new Error('workbenchOwner must be a SHA-256 session key')
  }
  if (requestedJobId !== undefined && (typeof requestedJobId !== 'string' || !requestedJobId)) {
    throw new Error('jobId must be a non-empty string')
  }
  const jobId = requestedJobId || newJobId()
  const jobPath = jobFilePath(jobsDir, jobId)
  const record = createJobRecord({ jobId, plan, itemCount: plan.items.length })
  if (workbenchOwner) record.workbench_session_key = workbenchOwner
  const store = await JobStore.create(jobPath, record)
  if (typeof onJobCreated === 'function') onJobCreated({ jobId, jobPath, record })
  const secrets = [apiKey]
  const endpointUrl = apiUrl(base, plan.endpoint)
  const timeoutMs = plan.timeoutSeconds * 1000
  const preserveTransparency = plan.fields.background === 'transparent'

  io.out(`Job: ${jobId}`)
  io.out(`Task record: ${jobPath}`)
  io.out(`Endpoint: ${endpointUrl}`)
  io.out(`Model: ${plan.model} | Profile: ${plan.profileId} | Tasks: ${plan.items.length}`)
  for (const warning of plan.warnings) io.err(`注意: ${warning}`)

  let nextIndex = 0
  let gateStopStatus = null
  let gateStop = false
  let fatalError = null
  let fatalReported = false

  const findItem = (recordValue, index) => recordValue.items.find((entry) => entry.index === index)

  const noteFatal = (error) => {
    if (!fatalError) fatalError = error
    if (!fatalReported) {
      fatalReported = true
      io.err(`错误: 任务记录写入失败或运行器异常：${safeMessage(error, secrets)}`)
      io.err('注意: 为避免无法追踪付费请求，已停止提交剩余任务。')
    }
  }

  const updateSafely = async (mutator) => {
    try {
      await store.update(mutator)
      return true
    } catch (error) {
      noteFatal(error)
      return false
    }
  }

  const finalizeItemUnknown = async (index, code, message) => {
    await updateSafely((next) => {
      const item = findItem(next, index)
      if (!item) return
      item.state = 'unknown'
      item.error_code = code || 'unknown'
    })
    io.err(`[${index + 1}/${plan.items.length}] [NO-AUTO-RETRY] 请求可能已受理，但状态未知：${message}。不要自动重发；用 --job-status "${jobId}" 查看。`)
  }

  const finalizeItemNotSent = async (index, code, message) => {
    await updateSafely((next) => {
      const item = findItem(next, index)
      if (!item) return
      if (['queued', 'sending'].includes(item.state)) item.state = 'not-sent'
      item.error_code = code || 'not_sent'
    })
    io.err(`[${index + 1}/${plan.items.length}] 请求未发出（不会扣费）：${message}`)
  }

  async function processItem(index) {
    const itemInput = plan.items[index]
    let prepared
    try {
      prepared = buildRequest(plan, itemInput)
    } catch (error) {
      await finalizeItemNotSent(index, error.code || 'request_build_failed', safeMessage(error, secrets))
      return
    }

    try {
      await store.update((next) => {
        const item = findItem(next, index)
        if (!item) return
        item.state = 'sending'
        item.error_code = null
      })
    } catch (error) {
      noteFatal(error)
      return
    }

    let response
    try {
      response = await requestBuffer(endpointUrl, {
        method: 'POST',
        headers: {
          ...prepared.headers,
          Authorization: `Bearer ${apiKey}`,
        },
        body: prepared.body,
        timeoutMs,
        signal,
        env,
      })
    } catch (error) {
      const mayHaveBeenSent = Boolean(error?.mayHaveBeenSent)
      const code = error?.code || 'network_error'
      if (mayHaveBeenSent) {
        await finalizeItemUnknown(index, code, safeMessage(error, secrets))
      } else {
        await finalizeItemNotSent(index, code, safeMessage(error, secrets))
      }
      return
    }

    const status = response.statusCode
    if (status >= 200 && status < 300) {
      await handleSuccessResponse(index, response, jobId)
      return
    }

    const serverMessage = redactText(extractErrorMessage(response.body, status), secrets)
    if (status >= 400 && status < 500) {
      await updateSafely((next) => {
        const item = findItem(next, index)
        if (!item) return
        item.state = 'rejected'
        item.http_status = status
        item.error_code = `http_${status}`
      })
      io.err(`[${index + 1}/${plan.items.length}] [NO-AUTO-RETRY] 网关拒绝（HTTP ${status}）：${safeMessage({ message: serverMessage }, secrets)}。不要原样自动重发。`)
      if (GATE_STATUSES.has(status) && !gateStop) {
        gateStop = true
        gateStopStatus = status
      }
      return
    }
    if (status >= 500) {
      await updateSafely((next) => {
        const item = findItem(next, index)
        if (!item) return
        item.state = 'unknown'
        item.http_status = status
        item.error_code = `http_${status}`
      })
      io.err(`[${index + 1}/${plan.items.length}] [NO-AUTO-RETRY] 网关返回 HTTP ${status}，请求可能已被上游受理；状态未知（可能已扣费）：${safeMessage({ message: serverMessage }, secrets)}。不要自动重发。`)
      return
    }

    await updateSafely((next) => {
      const item = findItem(next, index)
      if (!item) return
      item.state = 'unknown'
      item.http_status = status
      item.error_code = `http_${status}`
    })
    io.err(`[${index + 1}/${plan.items.length}] [NO-AUTO-RETRY] 网关返回 HTTP ${status}。为避免 API Key 外泄，插件不跟随重定向或未知状态；请修正网关地址，不要自动重发。`)
  }

  async function handleSuccessResponse(index, response, currentJobId) {
    try {
      await updateSafely((next) => {
        const item = findItem(next, index)
        if (!item) return
        item.state = 'responded'
        item.http_status = response.statusCode
      })
    } catch {
      // updateSafely has already recorded the failure.
    }

    let parsed
    try {
      parsed = JSON.parse(response.body.toString('utf8'))
    } catch {
      await finalizeItemUnknown(index, 'invalid_json', '网关返回成功，但响应不是有效 JSON')
      return
    }

    let media
    try {
      media = extractResultMedia(parsed)
    } catch (error) {
      const code = error?.code || 'invalid_result'
      await finalizeItemUnknown(index, code, `网关返回成功，但图片结果无法解析（${safeMessage(error, secrets)}）`)
      return
    }

    if (media.length === 0) {
      await updateSafely((next) => {
        const item = findItem(next, index)
        if (!item) return
        item.state = 'empty-result'
        item.total_images = 0
        item.error_code = 'empty_result'
      })
      io.err(`[${index + 1}/${plan.items.length}] [NO-AUTO-RETRY] 网关返回成功但没有图片，可能已扣费。不要自动重发。`)
      return
    }

    const basenames = media.map((_, imageIndex) => makeResultBasename(currentJobId, index, imageIndex))
    const pendingSet = new Set()
    const pendingWarnings = []

    for (let imageIndex = 0; imageIndex < media.length; imageIndex += 1) {
      const entry = media[imageIndex]
      if (entry.kind !== 'url') continue
      const pendingPath = pendingFilePath(outputDir, currentJobId, index, imageIndex)
      try {
        await writePendingDownload({
          outputDir,
          jobId: currentJobId,
          itemIndex: index,
          imageIndex,
          url: entry.url,
          basename: basenames[imageIndex],
          preserveTransparency,
        })
        pendingSet.add(pendingPath)
      } catch (error) {
        pendingWarnings.push(`第 ${imageIndex + 1} 张图的待下载记录写入失败：${safeMessage(error, secrets)}`)
      }
    }

    await updateSafely((next) => {
      const item = findItem(next, index)
      if (!item) return
      item.state = 'responded'
      item.total_images = media.length
      item.pending_files = [...pendingSet]
    })
    for (const warning of pendingWarnings) {
      io.err(`[${index + 1}/${plan.items.length}] 注意: ${warning}`)
    }

    const savedFiles = []
    const failed = new Map()
    const recordProgress = async () => {
      await updateSafely((next) => {
        const item = findItem(next, index)
        if (!item) return
        item.saved_files = [...savedFiles]
        item.pending_files = [...pendingSet]
        item.state = 'responded'
      })
    }

    for (let imageIndex = 0; imageIndex < media.length; imageIndex += 1) {
      const entry = media[imageIndex]
      const basename = basenames[imageIndex]
      if (entry.kind === 'inline') {
        try {
          const saved = await writeImageFile(outputDir, basename, entry.buffer, { preserveTransparency })
          savedFiles.push(saved.path)
        } catch (error) {
          failed.set(imageIndex, error)
        }
        await recordProgress()
        continue
      }

      const pendingPath = pendingFilePath(outputDir, currentJobId, index, imageIndex)
      if (signal?.aborted) {
        failed.set(imageIndex, Object.assign(new Error('图片下载已中断。'), { code: 'ABORT_ERR' }))
        await recordProgress()
        continue
      }
      try {
        const downloaded = await downloadImageWithRetries(entry.url, {
          signal,
          retryDelaysMs: downloadRetryDelaysMs,
          env,
        })
        const saved = await writeImageFile(outputDir, basename, downloaded.buffer, { preserveTransparency })
        savedFiles.push(saved.path)
        if (pendingSet.has(pendingPath)) {
          await fs.rm(pendingPath, { force: true })
          pendingSet.delete(pendingPath)
        }
      } catch (error) {
        failed.set(imageIndex, error)
      }
      await recordProgress()
    }

    const failedCodes = [...failed.values()].map((error) => error?.code || 'image_failed')
    const firstCode = failedCodes[0] || (pendingSet.size > 0 ? 'pending_download' : null)
    const allSaved = savedFiles.length === media.length && pendingSet.size === 0 && failed.size === 0
    await updateSafely((next) => {
      const item = findItem(next, index)
      if (!item) return
      item.saved_files = [...savedFiles]
      item.pending_files = [...pendingSet]
      item.total_images = media.length
      item.state = allSaved ? 'saved' : 'billed-not-saved'
      item.error_code = allSaved ? null : (firstCode || 'image_not_saved')
    })

    if (allSaved) {
      io.out(`[${index + 1}/${plan.items.length}] 已保存: ${savedFiles.join(', ')}`)
      return
    }

    io.err(`[${index + 1}/${plan.items.length}] [NO-AUTO-RETRY] 图片已生成，但未全部保存（可能已扣费）。不要自动重发。`)
    if (savedFiles.length) io.out(`  已保存: ${savedFiles.join(', ')}`)
    for (const file of pendingSet) io.err(`  待下载记录: ${file}（可用 --retry-download 免费重试）`)
    if (failed.size) {
      const detail = failed.values().next().value
      io.err(`  失败原因: ${safeMessage(detail, secrets)}`)
    }
    if (failedCodes.length && !pendingSet.size && failedCodes.every((code) => code === 'image_save_failed')) {
      io.err('  结果没有可重下的链接或写入失败，无法通过下载恢复。')
    }
  }

  const workerCount = Math.max(1, Math.min(Number(concurrency) || 1, plan.items.length))
  const workers = Array.from({ length: workerCount }, async () => {
    while (true) {
      if (signal?.aborted || gateStop || fatalError) return
      if (nextIndex >= plan.items.length) return
      const index = nextIndex
      nextIndex += 1
      try {
        await processItem(index)
      } catch (error) {
        noteFatal(error)
        await updateSafely((next) => {
          const item = findItem(next, index)
          if (!item) return
          if (!['saved', 'rejected', 'unknown', 'billed-not-saved', 'empty-result', 'not-sent'].includes(item.state)) {
            item.state = 'unknown'
            item.error_code = error?.code || 'runner_error'
          }
        })
        return
      }
    }
  })
  await Promise.all(workers)

  await updateSafely((next) => {
    for (const item of next.items) {
      if (item.state === 'queued') {
        item.state = 'not-sent'
        item.error_code = 'not_started'
      }
    }
  })

  if (gateStop) {
    io.err(`已停止提交剩余任务：HTTP ${gateStopStatus} 通常影响同一 Key 的全部请求。`)
  }
  if (signal?.aborted) {
    io.err(`操作已中断。可能已有请求受理；不要自动重发。用 --job-status "${jobId}" 查看每个任务的状态。`)
  }

  let finalRecord = store.record
  try {
    await store.update((next) => {
      if (next.items.every((item) => item.state !== 'queued' && item.state !== 'sending' && item.state !== 'responded')) {
        next.completed_at = new Date().toISOString()
      }
    })
    finalRecord = store.record
  } catch (error) {
    noteFatal(error)
  }

  const savedCount = finalRecord.items.filter((item) => item.state === 'saved').length
  const allSaved = savedCount === finalRecord.items.length
  io.out(`Summary: ${savedCount}/${finalRecord.items.length} tasks saved. Job: ${jobId}`)
  if (allSaved) {
    io.out(`完成。任务记录：${jobPath}`)
    return { exitCode: fatalError ? 2 : 0, jobId, jobPath, record: finalRecord, savedCount }
  }

  const riskyStates = new Set(['sending', 'responded', 'unknown', 'billed-not-saved', 'empty-result', 'rejected'])
  const hasRiskyItem = finalRecord.items.some((item) => riskyStates.has(item.state))
  if (hasRiskyItem) {
    io.err(`[NO-AUTO-RETRY] 仍有任务未保存。查看：node "<SKILL_DIR>/scripts/generate.mjs" --job-status "${jobId}"`)
  } else {
    io.err(`仍有任务未保存，但请求均未发出或未产生结果记录。查看：node "<SKILL_DIR>/scripts/generate.mjs" --job-status "${jobId}"`)
  }
  if (fatalError) io.err(`运行器错误：${safeMessage(fatalError, secrets)}`)
  return { exitCode: 2, jobId, jobPath, record: finalRecord, savedCount }
}
