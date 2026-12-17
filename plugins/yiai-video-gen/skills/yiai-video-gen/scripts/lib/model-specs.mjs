import { CliError, hasWhiteSpace, isSafeValue } from './util.mjs'

export const PROVIDER_LABELS = {
  seedance: 'Seedance',
  minimax: 'MiniMax',
  happyhorse: 'HappyHorse',
}

export const VIDEO_DOCS = {
  seedance: {
    title: '火山方舟 · 创建视频生成任务',
    url: 'https://ark.volcengine.com/region:cn-beijing/docs/create-video-generation-task-api',
  },
  minimax: {
    title: 'MiniMax · 视频生成 V2 创建任务',
    url: 'https://platform.minimax.cn/docs/api-reference/video-generation-v2-create',
  },
  minimaxGuide: {
    title: 'MiniMax · 视频生成指南',
    url: 'https://platform.minimax.cn/docs/guides/video-generation',
  },
}

const MINIMAX_ASPECTS = ['16:9', '4:3', '1:1', '3:4', '9:16', '21:9', 'adaptive']
const MINIMAX_DEFAULT_ASPECTS = ['16:9', '4:3', '1:1', '3:4', '9:16', '21:9']
const SEEDANCE_ASPECTS = ['16:9', '4:3', '1:1', '3:4', '9:16', '21:9', 'adaptive']
const HAPPYHORSE_ASPECTS = ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9', 'adaptive']

function lower(value) {
  return String(value ?? '').trim().toLowerCase()
}

function durationField({
  required = false,
  requiredForDefault = false,
  min = null,
  max = null,
  values = null,
  allowAuto = false,
  defaultValue = null,
  suggested = defaultValue,
} = {}) {
  return { required, requiredForDefault, min, max, values, allowAuto, default: defaultValue, suggested }
}

function resolutionField({
  required = false,
  requiredForDefault = false,
  options = null,
  allowCustom = false,
  caseMode = 'preserve',
  defaultValue = null,
  suggested = defaultValue,
} = {}) {
  return {
    required,
    requiredForDefault,
    options,
    allowCustom,
    caseMode,
    default: defaultValue,
    suggested,
  }
}

function aspectField({
  required = false,
  requiredForDefault = false,
  options = null,
  uiOptions = options,
  allowCustom = false,
  allowUnset = false,
  defaultValue = null,
  suggested = defaultValue,
} = {}) {
  return {
    required,
    requiredForDefault,
    options,
    uiOptions,
    allowCustom,
    allowUnset,
    default: defaultValue,
    suggested,
  }
}

function minimaxH3Spec(model, variant) {
  const isMax = variant === 'max'
  const isHighspeed = variant === 'highspeed'
  const isLite = variant === 'lite'
  const resolutionOptions = isMax || isHighspeed || isLite
    ? ['480P', '768P']
    : ['768P', '2K']
  const defaultResolution = isMax || isHighspeed || isLite ? '768P' : '2K'
  const minDuration = isMax ? 5 : 4
  const familyLabel = isMax
    ? 'MiniMax H3 Max'
    : isHighspeed
      ? 'MiniMax H3 Highspeed'
      : isLite
        ? 'MiniMax H3 Lite'
        : 'MiniMax H3'
  const noteKeys = ['minimax-content-text', 'minimax-t2va-ratio', 'minimax-i2va-ratio']
  if (isLite) noteKeys.push('minimax-r2va-lite')
  if (isMax) noteKeys.push('minimax-max-last-frame')

  return {
    provider: 'minimax',
    providerLabel: PROVIDER_LABELS.minimax,
    model,
    familyKey: isMax ? 'minimax-h3-max' : isHighspeed ? 'minimax-h3-highspeed' : isLite ? 'minimax-h3-lite' : 'minimax-h3',
    familyLabel,
    docs: VIDEO_DOCS.minimax,
    docsGuide: VIDEO_DOCS.minimaxGuide,
    requiredForRequest: ['model', 'content', 'duration', 'resolution', 'ratio (t2va)'],
    requiredForDefault: ['duration', 'resolution', 'aspect'],
    promptMaxLength: 7000,
    fields: {
      duration: durationField({
        required: true,
        requiredForDefault: true,
        min: minDuration,
        max: 15,
        defaultValue: null,
        suggested: 5,
      }),
      resolution: resolutionField({
        required: true,
        requiredForDefault: true,
        options: resolutionOptions,
        defaultValue: null,
        suggested: defaultResolution,
      }),
      aspect: aspectField({
        required: false,
        requiredForDefault: true,
        options: MINIMAX_ASPECTS,
        uiOptions: MINIMAX_DEFAULT_ASPECTS,
        defaultValue: null,
        suggested: '16:9',
      }),
    },
    noteKeys,
  }
}

function minimaxLegacySpec(model) {
  return {
    provider: 'minimax',
    providerLabel: PROVIDER_LABELS.minimax,
    model,
    familyKey: 'minimax-hailuo',
    familyLabel: 'MiniMax Hailuo',
    docs: VIDEO_DOCS.minimax,
    docsGuide: VIDEO_DOCS.minimaxGuide,
    requiredForRequest: ['model', 'content', 'duration', 'resolution'],
    requiredForDefault: ['duration', 'resolution'],
    fields: {
      duration: durationField({
        required: true,
        requiredForDefault: true,
        values: [6, 10],
        defaultValue: 6,
        suggested: 6,
      }),
      resolution: resolutionField({
        required: true,
        requiredForDefault: true,
        options: ['768P', '1080P'],
        defaultValue: '768P',
        suggested: '768P',
      }),
      aspect: aspectField({
        required: false,
        requiredForDefault: false,
        options: MINIMAX_ASPECTS,
        uiOptions: MINIMAX_DEFAULT_ASPECTS,
        allowUnset: true,
        defaultValue: null,
        suggested: null,
      }),
    },
    noteKeys: ['minimax-content-text', 'minimax-legacy-model'],
  }
}

function seedanceSpec(model, version, variant) {
  const is25 = version === '2.5'
  const is20 = version === '2.0'
  const is10 = version === '1.0'
  const isFast = variant === 'fast' || variant === 'mini'
  const isFlash = version === '2.5' && variant === 'flash'
  let resolutionOptions = null
  let allowCustomResolution = false
  if (is25) {
    resolutionOptions = isFast || isFlash ? ['480p', '720p'] : ['480p', '720p', '1080p', '4k']
  } else if (is20) {
    resolutionOptions = isFast ? ['480p', '720p'] : ['480p', '720p', '1080p', '4k']
  } else if (is10) {
    resolutionOptions = ['480p', '720p', '1080p']
  } else {
    allowCustomResolution = true
  }
  const smallResolution = resolutionOptions?.length === 2
    && resolutionOptions[0] === '480p'
    && resolutionOptions[1] === '720p'

  const familyLabel = is25
    ? (variant === 'flash' ? 'Seedance 2.5 Flash' : variant === 'mini' ? 'Seedance 2.5 Mini' : 'Seedance 2.5')
    : is20
      ? (variant === 'fast' ? 'Seedance 2.0 Fast' : variant === 'mini' ? 'Seedance 2.0 Mini' : 'Seedance 2.0')
      : is10
        ? (variant === 'fast' ? 'Seedance 1.0 Fast' : variant === 'mini' ? 'Seedance 1.0 Mini' : 'Seedance 1.0')
        : 'Seedance'
  const minDuration = is25 ? 4 : is20 ? 4 : 1
  const maxDuration = is25 ? 30 : is20 ? 15 : 600
  const allowAuto = is25 || is20
  const noteKeys = ['seedance-content-required', 'seedance-ratio-default']
  if (is25) noteKeys.push('seedance-2-5-duration')
  if (smallResolution) noteKeys.push('seedance-small-resolution')
  if (allowAuto) noteKeys.push('seedance-auto-duration')

  return {
    provider: 'seedance',
    providerLabel: PROVIDER_LABELS.seedance,
    model,
    familyKey: `seedance-${version || 'unknown'}${variant ? `-${variant}` : ''}`,
    familyLabel,
    docs: VIDEO_DOCS.seedance,
    requiredForRequest: ['model', 'content'],
    requiredForDefault: [],
    fields: {
      duration: durationField({
        required: false,
        requiredForDefault: false,
        min: minDuration,
        max: maxDuration,
        allowAuto,
        defaultValue: 5,
        suggested: 5,
      }),
      resolution: resolutionField({
        required: false,
        requiredForDefault: false,
        options: resolutionOptions,
        allowCustom: allowCustomResolution,
        caseMode: 'lower',
        defaultValue: '720p',
        suggested: '720p',
      }),
      aspect: aspectField({
        required: false,
        requiredForDefault: false,
        options: SEEDANCE_ASPECTS,
        uiOptions: SEEDANCE_ASPECTS,
        defaultValue: 'adaptive',
        suggested: 'adaptive',
      }),
    },
    noteKeys,
  }
}

function happyhorseSpec(model) {
  return {
    provider: 'happyhorse',
    providerLabel: PROVIDER_LABELS.happyhorse,
    model,
    familyKey: 'happyhorse',
    familyLabel: 'HappyHorse',
    docs: null,
    docsGuide: null,
    requiredForRequest: ['model', 'input'],
    requiredForDefault: [],
    fields: {
      duration: durationField({
        required: false,
        requiredForDefault: false,
        min: 1,
        max: 600,
        defaultValue: 5,
        suggested: 5,
      }),
      resolution: resolutionField({
        required: false,
        requiredForDefault: false,
        options: null,
        allowCustom: true,
        caseMode: 'upper',
        defaultValue: '720P',
        suggested: '720P',
      }),
      aspect: aspectField({
        required: false,
        requiredForDefault: false,
        options: HAPPYHORSE_ASPECTS,
        uiOptions: HAPPYHORSE_ASPECTS,
        allowUnset: true,
        defaultValue: null,
        suggested: null,
      }),
    },
    noteKeys: ['happyhorse-flexible-params'],
  }
}

function seedanceVersionAndVariant(model) {
  const id = lower(model)
  let version = null
  if (/seedance[-_.]?2[-_.]?5(?:[-_.]|$)/.test(id)) version = '2.5'
  else if (/seedance[-_.]?2[-_.]?0(?:[-_.]|$)/.test(id)) version = '2.0'
  else if (/seedance[-_.]?1[-_.]?0(?:[-_.]|$)/.test(id)) version = '1.0'
  const variant = id.includes('flash')
    ? 'flash'
    : id.includes('fast')
      ? 'fast'
      : id.includes('mini')
        ? 'mini'
        : null
  return { version, variant }
}

export function getVideoModelSpec(provider, model) {
  const providerId = lower(provider)
  const providerLabel = PROVIDER_LABELS[providerId]
  if (!providerLabel) return null
  const id = lower(model)
  if (providerId === 'minimax') {
    if (id.startsWith('minimax-hailuo') || id.startsWith('minimax-video')) {
      return minimaxLegacySpec(model)
    }
    const isH3 = /minimax[-_.]?h3/.test(id)
    if (isH3) {
      const variant = /h3[-_.]?max(?:$|[-_.])/.test(id)
        ? 'max'
        : /h3[-_.]?highspeed(?:$|[-_.])/.test(id)
          ? 'highspeed'
          : /h3[-_.]?lite(?:$|[-_.])/.test(id)
            ? 'lite'
            : 'base'
      return minimaxH3Spec(model, variant)
    }
    return {
      provider: providerId,
      providerLabel,
      model,
      familyKey: 'minimax-unknown',
      familyLabel: 'MiniMax',
      docs: VIDEO_DOCS.minimax,
      docsGuide: VIDEO_DOCS.minimaxGuide,
      requiredForRequest: ['model', 'content', 'duration', 'resolution'],
      requiredForDefault: ['duration', 'resolution'],
      fields: {
        duration: durationField({ required: true, requiredForDefault: true, min: 1, max: 600, defaultValue: 5, suggested: 5 }),
        resolution: resolutionField({ required: true, requiredForDefault: true, options: null, allowCustom: true, caseMode: 'upper', defaultValue: '768P', suggested: '768P' }),
        aspect: aspectField({ required: false, requiredForDefault: false, options: MINIMAX_ASPECTS, uiOptions: MINIMAX_DEFAULT_ASPECTS, allowUnset: true, defaultValue: null, suggested: null }),
      },
      noteKeys: ['minimax-content-text', 'minimax-legacy-model'],
    }
  }
  if (providerId === 'seedance') {
    const { version, variant } = seedanceVersionAndVariant(model)
    return seedanceSpec(model, version, variant)
  }
  return happyhorseSpec(model)
}

export function normalizeDurationValue(field, raw) {
  if (raw === undefined || raw === null || raw === '') return null
  const text = String(raw).trim()
  if (!/^-?\d+$/.test(text)) {
    throw new CliError('时长必须是整数秒。', { code: 'invalid_duration' })
  }
  const seconds = Number(text)
  if (!Number.isSafeInteger(seconds)) {
    throw new CliError('时长必须是整数秒。', { code: 'invalid_duration' })
  }
  if (seconds === -1) {
    if (!field.allowAuto) {
      throw new CliError('该模型不支持 -1（自动时长）；请填写明确的秒数。', { code: 'invalid_duration' })
    }
    return -1
  }
  if (field.values) {
    if (!field.values.includes(seconds)) {
      const allowed = field.values.join('、')
      throw new CliError(`该模型的时长只支持 ${allowed} 秒。`, { code: 'invalid_duration' })
    }
    return seconds
  }
  if (seconds < (field.min ?? -Infinity) || seconds > (field.max ?? Infinity)) {
    const range = field.min !== null && field.max !== null ? `${field.min} 到 ${field.max} 秒` : '允许范围内'
    throw new CliError(`该模型的时长必须在 ${range}。`, { code: 'invalid_duration' })
  }
  return seconds
}

function canonicalOption(options, value) {
  if (!Array.isArray(options)) return null
  const wanted = value.toLowerCase()
  return options.find((option) => String(option).toLowerCase() === wanted) || null
}

export function normalizeResolutionValue(field, raw) {
  if (raw === undefined || raw === null || raw === '') return null
  const value = String(raw).trim()
  if (!isSafeValue(value, { maxLength: 32 }) || hasWhiteSpace(value)) {
    throw new CliError('分辨率取值不合法。', { code: 'invalid_resolution' })
  }
  if (field.options) {
    const matched = canonicalOption(field.options, value)
    if (matched) return matched
    if (!field.allowCustom) {
      throw new CliError(`该模型的分辨率可选值：${field.options.join('、')}。`, { code: 'invalid_resolution' })
    }
  }
  if (!field.allowCustom && !field.options) {
    throw new CliError('该模型的分辨率取值不合法。', { code: 'invalid_resolution' })
  }
  if (field.caseMode === 'lower') return value.toLowerCase()
  if (field.caseMode === 'upper') return value.toUpperCase()
  return value
}

export function normalizeAspectValue(field, raw, { useUiOptions = false } = {}) {
  if (raw === undefined || raw === null || raw === '') return null
  const value = String(raw).trim()
  if (!isSafeValue(value, { maxLength: 20 }) || hasWhiteSpace(value)) {
    throw new CliError('宽高比取值不合法，例如 16:9、9:16 或 adaptive。', { code: 'invalid_aspect' })
  }
  const options = useUiOptions ? field.uiOptions : field.options
  if (options) {
    const matched = canonicalOption(options, value)
    if (matched) return matched
    if (!field.allowCustom) {
      throw new CliError(`该模型的宽高比可选值：${options.join('、')}。`, { code: 'invalid_aspect' })
    }
  }
  return value === 'ADAPTIVE' ? 'adaptive' : value
}

export function normalizeVideoModelDefaults(spec, raw, { forSaved = false } = {}) {
  if (!spec) throw new CliError('无法确定视频模型参数说明。', { code: 'invalid_video_model' })
  if (raw === undefined || raw === null) raw = {}
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    throw new CliError('视频默认参数必须是对象。', { code: 'invalid_config' })
  }
  const allowed = new Set(['duration', 'resolution', 'aspect'])
  for (const key of Object.keys(raw)) {
    if (!allowed.has(key)) {
      throw new CliError(`视频默认参数不支持字段 "${key}"。`, { code: 'invalid_config' })
    }
  }
  const fields = spec.fields
  const out = {}
  for (const fieldName of ['duration', 'resolution', 'aspect']) {
    const field = fields[fieldName]
    const rawValue = raw[fieldName]
    let value = null
    if (rawValue === undefined || rawValue === null || rawValue === '') {
      if (forSaved && spec.requiredForDefault.includes(fieldName)) {
        throw new CliError(`保存视频默认参数前必须设置 ${fieldName}。`, {
          code: 'missing_required_video_param',
        })
      }
      value = field.default
    } else if (fieldName === 'duration') {
      value = normalizeDurationValue(field, rawValue)
    } else if (fieldName === 'resolution') {
      value = normalizeResolutionValue(field, rawValue)
    } else {
      value = normalizeAspectValue(field, rawValue, { useUiOptions: forSaved })
    }
    if (value !== null && value !== undefined) out[fieldName] = value
  }
  if (forSaved) {
    for (const fieldName of spec.requiredForDefault) {
      if (out[fieldName] === null || out[fieldName] === undefined) {
        throw new CliError(`保存视频默认参数前必须设置 ${fieldName}。`, {
          code: 'missing_required_video_param',
        })
      }
    }
  }
  return out
}

export function formatModelParamOptions(spec) {
  if (!spec) return ''
  const parts = []
  const duration = spec.fields.duration
  if (duration) {
    if (duration.values) parts.push(`时长 ${duration.values.join('/')} 秒`)
    else if (duration.min !== null && duration.max !== null) parts.push(`时长 ${duration.min}-${duration.max} 秒${duration.allowAuto ? '（或 -1 自动）' : ''}`)
  }
  const resolution = spec.fields.resolution
  if (resolution?.options?.length) parts.push(`分辨率 ${resolution.options.join('/')}`)
  const aspect = spec.fields.aspect
  if (aspect?.options?.length) parts.push(`比例 ${aspect.options.join('/')}`)
  return parts.join('；')
}

export function formatModelRequired(spec) {
  if (!spec) return ''
  return (spec.requiredForRequest || []).join('、')
}
