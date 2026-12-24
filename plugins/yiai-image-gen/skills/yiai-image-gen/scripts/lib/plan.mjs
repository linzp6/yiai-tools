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
import { profileSupportsMask, resolveProfile } from './profiles.mjs'
import { apiUrl, validateDownloadUrl } from './url.mjs'
import { resolveFields } from './fields.mjs'
import { readImageDimensions, readMaskImage } from './mask.mjs'
import { CliError, truncate } from './util.mjs'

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
  let mask = null
  let markup = null
  if (input.mask !== undefined && input.mask !== null && input.markup !== undefined && input.markup !== null) {
    throw new CliError('不能同时使用 --mask 和 --markup。', { code: 'conflicting_markup_mask' })
  }
  if (input.markup !== undefined && input.markup !== null) {
    if (!edit || images.length === 0) throw new CliError('--markup 只能与 --edit 和至少一张 --image 一起使用。', { code: 'invalid_markup' })
    if (!/^gpt-image-2\.6(?:-|$)/i.test(model)) throw new CliError(`模型 ${model} 不支持 markup 编辑。`, { code: 'markup_unsupported_profile' })
    if (references[0].kind !== 'local') throw new CliError('使用 --markup 时第一张 --image 必须是本地文件。', { code: 'invalid_markup_source' })
    const sourceSize = readImageDimensions(references[0].data)
    markup = await readMaskImage(input.markup, { cwd, expectedWidth: sourceSize.width, expectedHeight: sourceSize.height })
    markup.kind = 'markup'
  }
  if (input.mask !== undefined && input.mask !== null) {
    if (!edit || references.length === 0) {
      throw new CliError('--mask 只能与 --edit 和至少一张 --image 一起使用。', { code: 'invalid_mask' })
    }
    if (!profileSupportsMask(profile, model)) {
      throw new CliError(
        `模型 ${model} 不支持局部遮罩。请使用 GPT Image 2.5/2，或等待该模型的 markup 编辑支持。`,
        { code: 'mask_unsupported_profile' },
      )
    }
    if (references[0].kind !== 'local') {
      throw new CliError('使用 --mask 时第一张 --image 必须是本地文件，以便核对遮罩尺寸。', {
        code: 'invalid_mask_source',
      })
    }
    let sourceSize
    try {
      sourceSize = readImageDimensions(references[0].data)
    } catch (error) {
      throw new CliError(`无法读取第一张参考图的尺寸，不能应用遮罩：${error.message}`, {
        code: 'invalid_mask_source',
      })
    }
    mask = await readMaskImage(input.mask, {
      cwd,
      expectedWidth: sourceSize.width,
      expectedHeight: sourceSize.height,
    })
  }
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
    mask,
    markup,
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
  if (plan.mask) {
    body.mask = {
      image_url: redactDataUrls
        ? `<data:${plan.mask.mime};base64,${plan.mask.size} bytes 已省略>`
        : localDataUrl(plan.mask),
    }
  }
  if (plan.markup) {
    body.markup = { image_url: redactDataUrls ? `<data:${plan.markup.mime};base64,${plan.markup.size} bytes 已省略>` : localDataUrl(plan.markup) }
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
  if (plan.mask) {
    const filename = escapeHeaderValue(path.basename(plan.mask.filename))
    chunks.push(Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="mask"; filename="${filename}"\r\nContent-Type: ${plan.mask.mime}\r\n\r\n`,
      'utf8',
    ))
    chunks.push(plan.mask.data)
    chunks.push(Buffer.from('\r\n', 'utf8'))
  }
  if (plan.markup) {
    const filename = escapeHeaderValue(path.basename(plan.markup.filename))
    chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="markup"; filename="${filename}"\r\nContent-Type: ${plan.markup.mime}\r\n\r\n`, 'utf8'))
    chunks.push(plan.markup.data)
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
  if (plan.mask) {
    lines.push(`Mask: ${plan.mask.width}x${plan.mask.height} RGBA PNG（透明区域可修改；仅对应第一张参考图）`)
  }
  if (plan.requestMode === 'multipart') {
    lines.push('Body: multipart/form-data')
    lines.push('Fields:')
    lines.push(`  model=${plan.model}`)
    lines.push(`  prompt=${truncate(item.prompt, maxPromptLength)}`)
    for (const [name, value] of Object.entries(plan.fields)) lines.push(`  ${name}=${value}`)
    for (const reference of plan.references) {
      lines.push(`  image=<${reference.filename}, ${reference.mime}, ${reference.size} bytes>`)
    }
    if (plan.mask) {
      lines.push(`  mask=<${plan.mask.filename}, ${plan.mask.mime}, ${plan.mask.size} bytes>`)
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
