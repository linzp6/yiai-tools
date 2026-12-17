import { CliError, hasWhiteSpace, isSafeValue } from './util.mjs'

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

export function resolveFields(profile, input) {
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
