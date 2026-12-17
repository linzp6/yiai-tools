import crypto from 'node:crypto'
import path from 'node:path'
import {
  DEFAULT_TIMEOUT_SECONDS,
  MAX_ITEMS_PER_RUN,
  MAX_TIMEOUT_SECONDS,
  MIN_TIMEOUT_SECONDS,
} from './constants.mjs'
import { validateModelId } from './config.mjs'
import { readLocalImage } from './images.mjs'
import { resolveProfile } from './profiles.mjs'
import { apiUrl, validateDownloadUrl } from './url.mjs'
import { CliError, hasWhiteSpace, isSafeValue, truncate } from './util.mjs'

function normalizeAspect(profile, raw) {
  if (raw === undefined || raw === null || raw === '') return null
  const aspect = String(raw).trim()
  if (!profile.definition.aspects.includes(aspect)) {
    throw new CliError(
      `模型档位 ${profile.id} 不支持比例 ${aspect}。可用比例：${profile.definition.aspects.join('、')}。`,
      { code: 'unsupported_aspect' },
    )
  }
  return aspect
}

function normalizeResolution(profile, raw) {
  if (raw === undefined || raw === null || raw === '') return null
  const resolution = String(raw).trim().toUpperCase()
  if (!profile.definition.resolutions.includes(resolution)) {
    throw new CliError(
      `模型档位 ${profile.id} 不支持分辨率 ${raw}。可用分辨率：${profile.definition.resolutions.join('、')}。`,
      { code: 'unsupported_resolution' },
    )
  }
  return resolution
}

function normalizeSizeToken(raw) {
  if (raw === undefined || raw === null || raw === '') return null
  const size = String(raw).trim()
  if (size.length > 64 || /[\u0000-\u001f\u007f]/.test(size)) {
    throw new CliError('--size 的取值不合法。', { code: 'invalid_size' })
  }
  if (/^auto$/i.test(size)) return 'auto'
  if (/^[1-4][kK]$/.test(size)) return size
  const dimensions = /^(\d{1,5})x(\d{1,5})$/i.exec(size)
  if (!dimensions) {
    throw new CliError('--size 需要是 auto、1K/2K/4K 或 WIDTHxHEIGHT。', { code: 'invalid_size' })
  }
  if (Number(dimensions[1]) <= 0 || Number(dimensions[2]) <= 0) {
    throw new CliError('--size 的宽高必须大于 0。', { code: 'invalid_size' })
  }
  return size
}

function normalizeSafeField(raw, name) {
  if (raw === undefined || raw === null || raw === '') return null
  const value = String(raw).trim()
  if (value.length > 64 || !isSafeValue(value) || hasWhiteSpace(value)) {
    throw new CliError(`${name} 的取值不合法。`, { code: 'invalid_field' })
  }
  return value
}

function normalizeOptionValue(raw, allowed, name) {
  const value = normalizeSafeField(raw, name)
  if (value === null) return null
  const normalized = value.toLowerCase()
  if (!allowed.includes(normalized)) {
    throw new CliError(`${name} 只支持：${allowed.join('、')}。`, { code: 'unsupported_value' })
  }
  return normalized
}

function resolveFields(profile, input) {
  if (input.size && (input.aspect || input.resolution)) {
    throw new CliError('--size 不能同时与 --aspect 或 --resolution 使用。', { code: 'conflicting_size_options' })
  }
  const fields = {}
  let quality = null
  let background = null
  let outputFormat = null
  let aspect = null
  let resolution = null

  if (profile.id === 'generic') {
    if (input.aspect || input.resolution) {
      throw new CliError(
        '通用档位不换算比例和分辨率。请使用 --size 指定尺寸，或用 --profile gpt-image / --profile grok 明确指定模型档位。',
        { code: 'generic_size_mapping_unavailable' },
      )
    }
    const size = normalizeSizeToken(input.size)
    quality = normalizeSafeField(input.quality, '--quality')
    background = normalizeSafeField(input.background, '--background')
    outputFormat = normalizeSafeField(input.outputFormat, '--output-format')
    if (background !== null && !['auto', 'opaque', 'transparent'].includes(background.toLowerCase())) {
      throw new CliError('--background 只支持 auto、opaque、transparent。', { code: 'unsupported_value' })
    }
    if (outputFormat !== null && !['png', 'jpeg', 'webp'].includes(outputFormat.toLowerCase())) {
      throw new CliError('--output-format 只支持 png、jpeg、webp。', { code: 'unsupported_value' })
    }
    if (size !== null) fields.size = size
    if (quality !== null) fields.quality = quality
    if (background !== null) fields.background = background.toLowerCase()
    if (outputFormat !== null) fields.output_format = outputFormat.toLowerCase()
    return { fields, quality, background, outputFormat, aspect, resolution }
  }

  if (profile.id === 'gpt-image') {
    const definition = profile.definition
    const rawAspect = normalizeAspect(profile, input.aspect)
    const rawResolution = normalizeResolution(profile, input.resolution)
    if (input.size) {
      const size = normalizeSizeToken(input.size)
      fields.size = size
    } else if (rawAspect || rawResolution) {
      aspect = rawAspect || definition.default_aspect
      resolution = rawResolution || definition.default_resolution
      fields.size = definition.size_matrix[resolution][aspect]
    }
    quality = normalizeOptionValue(input.quality, definition.quality_values, '--quality')
    background = normalizeOptionValue(input.background, definition.background_values, '--background')
    outputFormat = normalizeOptionValue(input.outputFormat, definition.output_format_values, '--output-format')
    if (background === 'transparent') {
      if (!outputFormat) {
        outputFormat = 'png'
      }
      if (!definition.transparent_output_formats.includes(outputFormat)) {
        throw new CliError('透明背景需要使用 --output-format png 或 webp。', {
          code: 'transparent_format_conflict',
        })
      }
    }
    if (quality !== null) fields.quality = quality
    if (background !== null) fields.background = background
    if (outputFormat !== null) fields.output_format = outputFormat
    return { fields, quality, background, outputFormat, aspect, resolution }
  }

  if (profile.id === 'grok') {
    if (input.quality || input.background || input.outputFormat) {
      throw new CliError(
        'Grok Imagine 档位不接受 --quality、--background 或 --output-format。请移除这些参数，或使用 --profile generic 显式透传。',
        { code: 'unsupported_grok_option' },
      )
    }
    if (input.size) {
      fields.size = normalizeSizeToken(input.size)
    }
    if (input.aspect) {
      aspect = normalizeAspect(profile, input.aspect)
      fields[profile.definition.native_fields.aspect] = aspect
    }
    if (input.resolution) {
      resolution = normalizeResolution(profile, input.resolution)
      fields[profile.definition.native_fields.resolution] = resolution.toLowerCase()
    }
    return { fields, quality, background, outputFormat, aspect, resolution }
  }

  throw new CliError(`不支持的模型档位：${profile.id}`, { code: 'invalid_profile' })
}

function normalizePrompt(value, label = 'prompt') {
  if (typeof value !== 'string') {
    throw new CliError(`${label} 必须是字符串。`, { code: 'invalid_prompt' })
  }
  if (!value.trim()) {
    throw new CliError(`${label} 不能为空。`, { code: 'invalid_prompt' })
  }
  return value
}

function validateCount(value) {
  if (value === undefined || value === null) return 1
  const count = Number(value)
  if (!Number.isInteger(count) || count < 1) {
    throw new CliError('--count 必须是大于 0 的整数。', { code: 'invalid_count' })
  }
  if (count > MAX_ITEMS_PER_RUN) {
    throw new CliError(`一次调用最多提交 ${MAX_ITEMS_PER_RUN} 个任务，--count 为 ${count}。`, {
      code: 'too_many_items',
    })
  }
  return count
}

export function normalizeTimeoutSeconds(value) {
  if (value === undefined || value === null) return DEFAULT_TIMEOUT_SECONDS
  const timeout = Number(value)
  if (!Number.isInteger(timeout) || timeout < MIN_TIMEOUT_SECONDS || timeout > MAX_TIMEOUT_SECONDS) {
    throw new CliError(
      `--timeout-seconds 必须是 ${MIN_TIMEOUT_SECONDS} 到 ${MAX_TIMEOUT_SECONDS} 之间的整数。`,
      { code: 'invalid_timeout' },
    )
  }
  return timeout
}

async function readReferenceImages(images, profile, cwd) {
  const references = []
  for (const image of images) {
    if (typeof image !== 'string' || !image.trim()) {
      throw new CliError('--image 需要本地文件路径或 http(s) URL。', { code: 'invalid_reference' })
    }
    const value = image.trim()
    if (/^https?:\/\//i.test(value)) {
      references.push({ kind: 'url', url: validateDownloadUrl(value) })
    } else if (/^data:/i.test(value)) {
      throw new CliError('--image 不接受内联 data URL，请传入本地文件或 http(s) 链接。', {
        code: 'invalid_reference',
      })
    } else {
      references.push(await readLocalImage(value, { cwd }))
    }
  }
  const max = profile.definition.max_reference_images
  if (Number.isInteger(max) && references.length > max) {
    throw new CliError(`${profile.id} 档位最多支持 ${max} 张参考图，当前为 ${references.length} 张。`, {
      code: 'too_many_references',
    })
  }
  return references
}

export async function createPlan(input, { defaultModel, cwd = process.cwd() } = {}) {
  const model = validateModelId(input.model || defaultModel)
  const profile = resolveProfile(model, input.profile || 'auto')
  const edit = Boolean(input.edit)
  const images = Array.isArray(input.images) ? input.images : []
  if (edit && images.length === 0) {
    throw new CliError('使用 --edit 时至少需要一个 --image 参考图。', { code: 'missing_images' })
  }
  if (!edit && images.length > 0) {
    throw new CliError('传入 --image 时必须同时使用 --edit。', { code: 'edit_flag_required' })
  }

  const references = edit ? await readReferenceImages(images, profile, cwd) : []
  const { fields, aspect, resolution } = resolveFields(profile, input)

  const batchPrompts = Array.isArray(input.batchPrompts) ? input.batchPrompts : null
  let prompts
  if (batchPrompts) {
    if (input.prompt !== undefined && input.prompt !== null) {
      throw new CliError('--batch-inline 不能与 --prompt 同时使用。', { code: 'conflicting_prompts' })
    }
    if (input.count !== undefined && input.count !== null) {
      throw new CliError('--batch-inline 不能与 --count 同时使用。', { code: 'conflicting_batch' })
    }
    if (batchPrompts.length === 0) {
      throw new CliError('--batch-inline 至少需要一个提示词。', { code: 'missing_batch_prompts' })
    }
    if (batchPrompts.length > MAX_ITEMS_PER_RUN) {
      throw new CliError(`一次调用最多提交 ${MAX_ITEMS_PER_RUN} 个任务，当前批量为 ${batchPrompts.length} 个。`, {
        code: 'too_many_items',
      })
    }
    prompts = batchPrompts.map((prompt, index) => normalizePrompt(prompt, `--batch-inline 第 ${index + 1} 项`))
  } else {
    const prompt = normalizePrompt(input.prompt)
    const count = validateCount(input.count)
    prompts = Array.from({ length: count }, () => prompt)
  }

  const warnings = []
  if (profile.id === 'generic') {
    warnings.push('当前模型使用通用档位：只校验公共字段的提交格式，不保证模型支持这些参数；失败时不要自动重发。')
  }
  if (profile.explicit && profile.id !== 'generic') {
    warnings.push(`已按 --profile ${profile.id} 提交显式档位。`)
  }
  if (!profile.familyId) {
    warnings.push(`模型 "${model}" 未识别为内置图片模型族；请确认它是当前分组可用的图片模型。`)
  }

  return {
    model,
    profileId: profile.id,
    profileLabel: profile.label,
    profileExplicit: profile.explicit,
    familyId: profile.familyId,
    familyLabel: profile.familyLabel,
    endpoint: edit ? 'images/edits' : 'images/generations',
    edit,
    fields,
    aspect,
    resolution,
    references,
    requestMode: references.length === 0
      ? 'json'
      : references.every((reference) => reference.kind === 'local')
        ? 'multipart'
        : 'json-edits',
    items: prompts.map((prompt) => ({ prompt })),
    warnings,
    timeoutSeconds: normalizeTimeoutSeconds(input.timeoutSeconds),
    referenceCount: references.length,
  }
}

function escapeHeaderValue(value) {
  return String(value).replace(/[\r\n]/g, '').replace(/\\/g, '\\\\').replace(/"/g, '\\"')
}

function localDataUrl(reference) {
  return `data:${reference.mime};base64,${reference.data.toString('base64')}`
}

function requestJson(plan, item, { redactDataUrls = false } = {}) {
  const body = {
    model: plan.model,
    prompt: item.prompt,
    ...plan.fields,
  }
  if (plan.references.length > 0) {
    body.images = plan.references.map((reference) => {
      if (reference.kind === 'url') return { image_url: reference.url }
      return {
        image_url: redactDataUrls
          ? `<data:${reference.mime};base64,${reference.size} bytes 已省略>`
          : localDataUrl(reference),
      }
    })
  }
  return body
}

function buildMultipart(plan, item) {
  const boundary = `----yiai-image-gen-${crypto.randomBytes(16).toString('hex')}`
  const chunks = []
  const addText = (name, value) => {
    chunks.push(Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="${escapeHeaderValue(name)}"\r\n\r\n${value}\r\n`,
      'utf8',
    ))
  }
  addText('model', plan.model)
  addText('prompt', item.prompt)
  for (const [name, value] of Object.entries(plan.fields)) addText(name, String(value))
  for (const reference of plan.references) {
    const filename = escapeHeaderValue(path.basename(reference.filename))
    chunks.push(Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="image"; filename="${filename}"\r\nContent-Type: ${reference.mime}\r\n\r\n`,
      'utf8',
    ))
    chunks.push(reference.data)
    chunks.push(Buffer.from('\r\n', 'utf8'))
  }
  chunks.push(Buffer.from(`--${boundary}--\r\n`, 'utf8'))
  return {
    body: Buffer.concat(chunks),
    contentType: `multipart/form-data; boundary=${boundary}`,
  }
}

export function buildRequest(plan, item) {
  const headers = { Accept: 'application/json' }
  if (plan.requestMode === 'multipart') {
    const { body, contentType } = buildMultipart(plan, item)
    headers['Content-Type'] = contentType
    return { endpoint: plan.endpoint, headers, body }
  }
  headers['Content-Type'] = 'application/json'
  const body = requestJson(plan, item)
  return {
    endpoint: plan.endpoint,
    headers,
    body: Buffer.from(JSON.stringify(body), 'utf8'),
  }
}

export function previewRequest(plan, item, { base, maxPromptLength = 4000 } = {}) {
  const route = base
    ? apiUrl(base, plan.endpoint)
    : `<YIAI_BASE_URL>/v1/${plan.endpoint}`
  const lines = [
    `Method: POST`,
    `URL: ${route}`,
    `Profile: ${plan.profileId} (${plan.profileLabel})`,
    `Model: ${plan.model}`,
  ]
  if (plan.fields.size) lines.push(`Size: ${plan.fields.size}`)
  if (plan.aspect) lines.push(`Aspect: ${plan.aspect}`)
  if (plan.resolution) lines.push(`Resolution: ${plan.resolution}`)
  if (plan.referenceCount) lines.push(`Images: ${plan.referenceCount} 张参考图`)
  if (plan.requestMode === 'multipart') {
    lines.push('Body: multipart/form-data')
    lines.push('Fields:')
    lines.push(`  model=${plan.model}`)
    lines.push(`  prompt=${truncate(item.prompt, maxPromptLength)}`)
    for (const [name, value] of Object.entries(plan.fields)) lines.push(`  ${name}=${value}`)
    for (const reference of plan.references) {
      lines.push(`  image=<${reference.filename}, ${reference.mime}, ${reference.size} bytes>`)
    }
  } else {
    const body = requestJson(plan, item, { redactDataUrls: true })
    if (body.prompt && body.prompt.length > maxPromptLength) {
      body.prompt = `${body.prompt.slice(0, maxPromptLength)}…`
    }
    lines.push('Body: application/json')
    lines.push(JSON.stringify(body, null, 2))
  }
  lines.push('Authorization: Bearer <省略；不会在预览中显示>')
  return lines.join('\n')
}
