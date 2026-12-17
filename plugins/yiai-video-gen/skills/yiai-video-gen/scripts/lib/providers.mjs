import { MAX_REFERENCE_IMAGES } from './constants.mjs'
import {
  getVideoModelSpec,
  normalizeAspectValue,
  normalizeDurationValue,
  normalizeResolutionValue,
} from './model-specs.mjs'
import { CliError } from './util.mjs'

export const PROVIDERS = {
  seedance: {
    id: 'seedance',
    label: 'Seedance',
    createPath: 'api/v3/contents/generations/tasks',
    statusPath: (taskId) => `api/v3/contents/generations/tasks/${encodeURIComponent(taskId)}`,
  },
  minimax: {
    id: 'minimax',
    label: 'MiniMax',
    createPath: 'v2/video_generation',
    statusPath: (taskId) => `v2/query/video_generation/${encodeURIComponent(taskId)}`,
  },
  happyhorse: {
    id: 'happyhorse',
    label: 'HappyHorse',
    createPath: 'api/v1/services/aigc/video-generation/video-synthesis',
    statusPath: (taskId) => `api/v1/tasks/${encodeURIComponent(taskId)}`,
  },
}

export const PROVIDER_ORDER = ['seedance', 'minimax', 'happyhorse']
const MEDIA_ROLES = new Set(['first_frame', 'last_frame', 'reference_image'])
const FAILED_STATUSES = new Set(['failed', 'cancelled', 'canceled', 'expired', 'error', 'timeout'])
const SUCCESS_STATUSES = new Set(['succeeded', 'success', 'completed', 'complete'])

function lower(value) {
  return String(value ?? '').trim().toLowerCase()
}

export function detectProvider(model) {
  const id = lower(model)
  if (!id) return null
  if (
    id === 'doubao-seedance' ||
    id.startsWith('doubao-seedance-') ||
    id.startsWith('dreamina-seedance-') ||
    id.startsWith('seedance-')
  ) return 'seedance'
  if (id.startsWith('happyhorse-')) return 'happyhorse'
  if (
    id.startsWith('minimax-hailuo') ||
    id.startsWith('minimax-video') ||
    /^minimax-h\d+(?:$|[.-])/.test(id)
  ) {
    return /(?:^|[-_.])image(?:$|[-_.])/.test(id) ? null : 'minimax'
  }
  return null
}

export function isVideoEditModel(model) {
  return /video[-_]?edit/i.test(String(model ?? ''))
}

export function videoModelCandidates(models) {
  const seen = new Set()
  const result = []
  for (const model of Array.isArray(models) ? models : []) {
    const id = typeof model?.id === 'string' ? model.id.trim() : ''
    if (!id || seen.has(id)) continue
    const provider = detectProvider(id)
    if (!provider || isVideoEditModel(id)) continue
    seen.add(id)
    result.push({ id, provider, providerLabel: PROVIDERS[provider].label })
  }
  return result
}

export function resolveProvider(model, override) {
  const requested = override === undefined || override === null || override === ''
    ? null
    : lower(override)
  if (requested) {
    const provider = PROVIDERS[requested]
    if (!provider) {
      throw new CliError(`未知视频 provider "${override}"。可选：${PROVIDER_ORDER.join('、')}。`, {
        code: 'invalid_video_provider',
      })
    }
    return provider
  }
  const detected = detectProvider(model)
  if (!detected) {
    throw new CliError(
      `无法从模型名识别视频 provider。当前支持 Seedance、MiniMax、HappyHorse；自定义别名请显式传 --provider seedance|minimax|happyhorse。`,
      { code: 'unknown_video_provider' },
    )
  }
  return PROVIDERS[detected]
}

function resolveField(spec, fieldName, raw, stored) {
  const field = spec.fields[fieldName]
  let value = null
  let source = null
  if (raw !== undefined && raw !== null && raw !== '') {
    value = fieldName === 'duration'
      ? normalizeDurationValue(field, raw)
      : fieldName === 'resolution'
        ? normalizeResolutionValue(field, raw)
        : normalizeAspectValue(field, raw)
    source = 'flag'
  } else if (stored !== undefined && stored !== null && stored !== '') {
    value = fieldName === 'duration'
      ? normalizeDurationValue(field, stored)
      : fieldName === 'resolution'
        ? normalizeResolutionValue(field, stored)
        : normalizeAspectValue(field, stored)
    source = 'config'
  } else if (field.default !== null && field.default !== undefined) {
    value = field.default
    source = 'default'
  }
  return { value, source, field }
}

function countMediaRoles(media) {
  const counts = { first_frame: 0, last_frame: 0, reference_image: 0 }
  for (const item of media) counts[item.role] += 1
  return counts
}

function normalizePrompt(raw) {
  if (raw === undefined || raw === null) return ''
  if (typeof raw !== 'string') {
    throw new CliError('--prompt 必须是文本。', { code: 'invalid_prompt' })
  }
  const prompt = raw.trim()
  if (prompt.length > 16_000) {
    throw new CliError('--prompt 过长，当前上限为 16000 个字符。', { code: 'invalid_prompt' })
  }
  if (prompt.includes('\u0000')) {
    throw new CliError('--prompt 不能包含 NUL 字符。', { code: 'invalid_prompt' })
  }
  return prompt
}

function normalizeMedia(rawMedia) {
  if (!Array.isArray(rawMedia)) return []
  return rawMedia.map((item) => {
    const role = lower(item?.role)
    const url = typeof item?.url === 'string' ? item.url.trim() : ''
    if (!MEDIA_ROLES.has(role)) {
      throw new CliError(`未知的视频图片角色 "${item?.role || ''}"。可用：first_frame、last_frame、reference_image。`, {
        code: 'invalid_video_input_role',
      })
    }
    if (!url) {
      throw new CliError('视频输入图片的 URL 不能为空。', { code: 'invalid_video_input' })
    }
    return { role, url }
  })
}

function validateMedia(provider, model, media, prompt, spec) {
  const counts = countMediaRoles(media)
  if (counts.first_frame > 1) {
    throw new CliError('最多只能提供 1 张首帧图片。', { code: 'too_many_first_frames' })
  }
  if (counts.last_frame > 1) {
    throw new CliError('最多只能提供 1 张尾帧图片。', { code: 'too_many_last_frames' })
  }
  if (counts.reference_image > MAX_REFERENCE_IMAGES) {
    throw new CliError(`参考图最多 ${MAX_REFERENCE_IMAGES} 张。`, { code: 'too_many_reference_images' })
  }
  if (provider === 'minimax' && !prompt) {
    throw new CliError('MiniMax 视频需要 --prompt，不能只提供图片。', { code: 'missing_prompt' })
  }
  if (provider === 'minimax') {
    if (counts.reference_image > 0 && (counts.first_frame > 0 || counts.last_frame > 0)) {
      throw new CliError('MiniMax 不能混用参考图（--reference-image）与首帧/尾帧（--first-frame/--last-frame）。', {
        code: 'unsupported_video_input',
      })
    }
    if (spec?.familyKey === 'minimax-h3-max' && counts.last_frame > 0 && counts.first_frame === 0) {
      throw new CliError('MiniMax H3 Max 使用尾帧（--last-frame）时必须同时提供首帧（--first-frame）。', {
        code: 'unsupported_video_input',
      })
    }
    return
  }

  if (provider === 'seedance') {
    if (!prompt && media.length === 0) {
      throw new CliError('Seedance 视频至少需要 --prompt 或一张输入图片。', {
        code: 'missing_video_input',
      })
    }
    return
  }

  if (isVideoEditModel(model)) {
    throw new CliError('当前视频 CLI 暂不支持 HappyHorse 的 video-edit 模型。', {
      code: 'unsupported_video_model',
    })
  }
  if (provider === 'happyhorse') {
    const id = lower(model)
    const isT2V = /(?:^|-)t2v(?:$|-)/.test(id)
    const isI2V = /(?:^|-)i2v(?:$|-)/.test(id)
    const isR2V = /(?:^|-)r2v(?:$|-)/.test(id)
    if (counts.last_frame > 0) {
      throw new CliError('HappyHorse 当前只支持首帧和参考图，不支持 --last-frame。', {
        code: 'unsupported_last_frame',
      })
    }
    if (isT2V && (counts.first_frame > 0 || counts.reference_image > 0)) {
      throw new CliError('HappyHorse t2v 模型不能接收图片输入。', { code: 'unsupported_video_input' })
    }
    if (isI2V && (counts.first_frame !== 1 || counts.reference_image > 0)) {
      throw new CliError('HappyHorse i2v 模型需要且只能提供 1 张首帧图片（--first-frame）。', {
        code: 'unsupported_video_input',
      })
    }
    if (isR2V && (counts.reference_image === 0 || counts.first_frame > 0)) {
      throw new CliError('HappyHorse r2v 模型需要至少 1 张参考图（--reference-image），且不能提供首帧。', {
        code: 'unsupported_video_input',
      })
    }
    if (!prompt && media.length === 0) {
      throw new CliError('HappyHorse 视频至少需要 --prompt 或一张输入图片。', {
        code: 'missing_video_input',
      })
    }
  }
}

export function buildProviderRequest({
  provider,
  model,
  prompt: rawPrompt,
  duration: rawDuration,
  resolution: rawResolution,
  aspect: rawAspect,
  media: rawMedia,
  modelDefaults = {},
}) {
  const info = typeof provider === 'string' ? PROVIDERS[provider] : provider
  if (!info) throw new CliError('未指定视频 provider。', { code: 'invalid_video_provider' })
  const spec = getVideoModelSpec(info.id, model)
  if (!spec) throw new CliError('无法识别该视频模型的参数说明。', { code: 'invalid_video_model' })
  const prompt = normalizePrompt(rawPrompt)
  if (spec.promptMaxLength && prompt.length > spec.promptMaxLength) {
    throw new CliError(`该模型的 --prompt 最长 ${spec.promptMaxLength} 个字符。`, {
      code: 'invalid_prompt',
    })
  }
  const media = normalizeMedia(rawMedia)
  validateMedia(info.id, model, media, prompt, spec)
  const stored = modelDefaults && typeof modelDefaults === 'object' ? modelDefaults : {}
  const duration = resolveField(spec, 'duration', rawDuration, stored.duration)
  const resolution = resolveField(spec, 'resolution', rawResolution, stored.resolution)
  const aspect = resolveField(spec, 'aspect', rawAspect, stored.aspect)

  if (duration.source === null && spec.fields.duration.required) {
    throw new CliError('该模型需要显式指定时长：请传 --duration <秒>，或在 DSH 视频配置中保存默认时长。', {
      code: 'missing_video_param',
    })
  }
  if (resolution.source === null && spec.fields.resolution.required) {
    throw new CliError('该模型需要显式指定分辨率：请传 --resolution <值>，或在 DSH 视频配置中保存默认分辨率。', {
      code: 'missing_video_param',
    })
  }

  if (info.id === 'minimax' && spec.familyKey.startsWith('minimax-h3')) {
    const counts = countMediaRoles(media)
    const concrete = spec.fields.aspect.options.filter((value) => value !== 'adaptive')
    if (counts.first_frame > 0 || counts.last_frame > 0) {
      aspect.value = 'adaptive'
      aspect.source = 'rule'
    } else if (counts.reference_image > 0) {
      if (spec.familyKey === 'minimax-h3-lite' && (aspect.value === null || aspect.value === 'adaptive')) {
        throw new CliError(`MiniMax H3 Lite 参考生视频（r2va）不支持 adaptive，请指定具体比例：${concrete.join('、')}。`, {
          code: 'missing_aspect_ratio',
        })
      }
      if (aspect.value === null) {
        aspect.value = 'adaptive'
        aspect.source = 'rule'
      }
    } else if (aspect.value === null || aspect.value === 'adaptive') {
      throw new CliError(`MiniMax H3 纯文本（t2va）必须显式指定具体宽高比，不能使用 adaptive。可选：${concrete.join('、')}。请传 --aspect，或在 DSH 视频配置中保存默认比例。`, {
        code: 'missing_aspect_ratio',
      })
    }
  }

  const effective = {
    duration: duration.value,
    resolution: resolution.value,
    aspect: aspect.value,
  }
  const sources = {
    duration: duration.source,
    resolution: resolution.source,
    aspect: aspect.source,
  }

  if (info.id === 'seedance') {
    const content = []
    if (prompt) content.push({ type: 'text', text: prompt })
    for (const item of media) {
      content.push({ type: 'image_url', image_url: { url: item.url }, role: item.role })
    }
    const body = { model, content, duration: effective.duration, resolution: effective.resolution }
    if (effective.aspect) body.ratio = effective.aspect
    return { provider: info, path: info.createPath, body, effective, sources, modelSpec: spec }
  }

  if (info.id === 'minimax') {
    const content = [{ type: 'text', text: prompt }]
    for (const item of media) {
      content.push({ type: 'image_url', image_url: { url: item.url }, role: item.role })
    }
    const body = { model, content, duration: effective.duration, resolution: effective.resolution }
    if (effective.aspect) body.ratio = effective.aspect
    return { provider: info, path: info.createPath, body, effective, sources, modelSpec: spec }
  }

  const input = prompt ? { prompt } : {}
  if (media.length > 0) {
    input.media = media.map((item) => ({ type: item.role, url: item.url }))
  }
  const parameters = { duration: effective.duration, resolution: effective.resolution }
  if (effective.aspect) parameters.ratio = effective.aspect
  return {
    provider: info,
    path: info.createPath,
    body: { model, input, parameters },
    effective,
    sources,
    modelSpec: spec,
  }
}

function asObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : null
}

function errorMessageFrom(...candidates) {
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim()) return candidate.trim()
  }
  return null
}

export function parseCreateTaskId(provider, body) {
  const root = asObject(body)
  if (!root) {
    throw new CliError('视频创建响应不是 JSON 对象。', { code: 'invalid_video_response' })
  }
  const id = provider === 'seedance'
    ? root.id
    : provider === 'minimax'
      ? root.task_id
      : asObject(root.output)?.task_id
  if (typeof id !== 'string' || !id.trim()) {
    throw new CliError('视频创建响应缺少任务 ID。', { code: 'missing_video_task_id', noAutoRetry: true })
  }
  return id.trim()
}

export function parseTaskState(provider, body) {
  const root = asObject(body)
  if (!root) {
    throw new CliError('视频状态响应不是 JSON 对象。', { code: 'invalid_video_response' })
  }
  let remoteStatus
  let videoUrl = null
  let error = null

  if (provider === 'seedance') {
    remoteStatus = typeof root.status === 'string' ? root.status : ''
    videoUrl = asObject(root.content)?.video_url ?? root.download_url ?? null
    error = errorMessageFrom(
      asObject(root.error)?.message,
      asObject(root.error)?.code,
      typeof root.message === 'string' ? root.message : null,
    )
  } else if (provider === 'minimax') {
    const task = asObject(root.task)
    remoteStatus = typeof task?.status === 'string' ? task.status : ''
    const content = asObject(task?.content)
    videoUrl = content?.url ?? content?.video_url ?? task?.video_url ?? null
    error = errorMessageFrom(
      asObject(task?.error)?.message,
      asObject(task?.error)?.code,
      asObject(root.base_resp)?.status_msg,
      typeof root.message === 'string' ? root.message : null,
    )
  } else if (provider === 'happyhorse') {
    const output = asObject(root.output)
    remoteStatus = typeof output?.task_status === 'string' ? output.task_status : ''
    videoUrl = output?.video_url ?? output?.videoUrl ?? null
    error = errorMessageFrom(
      output?.message,
      output?.code,
      typeof root.message === 'string' ? root.message : null,
    )
  } else {
    throw new CliError('未知视频 provider。', { code: 'invalid_video_provider' })
  }

  if (typeof videoUrl !== 'string' || !videoUrl.trim()) {
    videoUrl = null
  } else {
    videoUrl = videoUrl.trim()
  }
  const normalized = lower(remoteStatus)
  if (!normalized) {
    throw new CliError(
      '视频状态响应缺少可识别的状态字段。',
      { code: 'invalid_video_status', noAutoRetry: true },
    )
  }
  if (FAILED_STATUSES.has(normalized)) {
    return {
      state: 'failed',
      remoteStatus,
      videoUrl: null,
      error: error || `视频任务状态为 ${remoteStatus}。`,
    }
  }
  if (SUCCESS_STATUSES.has(normalized) && videoUrl) {
    return { state: 'succeeded', remoteStatus, videoUrl, error: null }
  }
  if (SUCCESS_STATUSES.has(normalized)) {
    return { state: 'pending', remoteStatus, videoUrl: null, error: error || null }
  }
  return {
    state: 'pending',
    remoteStatus,
    videoUrl: null,
    error: null,
  }
}

export function providerDefaultSummary(provider, model) {
  const spec = getVideoModelSpec(provider, model)
  if (!spec) return ''
  const parts = []
  if (spec.fields.duration.default !== null) parts.push(`时长 ${spec.fields.duration.default} 秒`)
  if (spec.fields.resolution.default !== null) parts.push(`分辨率 ${spec.fields.resolution.default}`)
  if (spec.fields.aspect.default !== null) parts.push(`比例 ${spec.fields.aspect.default}`)
  if (parts.length === 0) {
    return '必填参数无插件默认；请显式传入或使用 DSH 视频配置。'
  }
  return parts.join(' / ')
}
