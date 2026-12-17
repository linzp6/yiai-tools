import { resolveFields } from './fields.mjs'
import { allProfiles } from './profiles.mjs'
import { CliError } from './util.mjs'

const FIELDS_BY_PROFILE = {
  'gpt-image': ['aspect', 'resolution', 'size', 'quality', 'background', 'output_format'],
  grok: ['aspect', 'resolution', 'size'],
  generic: ['size', 'quality', 'background', 'output_format'],
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function hasValue(value) {
  return value !== undefined && value !== null && value !== ''
}

export function normalizeProfileDefaults(profileId, rawFields) {
  const profiles = allProfiles().profiles
  if (!Object.prototype.hasOwnProperty.call(profiles, profileId)) {
    throw new CliError(`generation_defaults 中存在未知模型档位 "${profileId}"。`, { code: 'invalid_config' })
  }
  if (!isPlainObject(rawFields)) {
    throw new CliError(`generation_defaults.${profileId} 必须是对象。`, { code: 'invalid_config' })
  }
  const allowed = FIELDS_BY_PROFILE[profileId]
  if (!allowed) {
    throw new CliError(`模型档位 "${profileId}" 不支持保存默认参数。`, { code: 'invalid_config' })
  }
  const fields = {}
  for (const key of Object.keys(rawFields)) {
    if (!allowed.includes(key)) {
      throw new CliError(`generation_defaults.${profileId} 不支持字段 "${key}"。`, { code: 'invalid_config' })
    }
    const value = rawFields[key]
    if (value === undefined || value === null || value === '') continue
    if (typeof value !== 'string') {
      throw new CliError(`generation_defaults.${profileId}.${key} 必须是字符串。`, { code: 'invalid_config' })
    }
    const trimmed = value.trim()
    if (trimmed) fields[key] = trimmed
  }
  if (Object.keys(fields).length === 0) return {}

  const profile = {
    id: profileId,
    label: profiles[profileId].label,
    definition: profiles[profileId],
  }
  const result = resolveFields(profile, {
    size: fields.size,
    aspect: fields.aspect,
    resolution: fields.resolution,
    quality: fields.quality,
    background: fields.background,
    outputFormat: fields.output_format,
  })

  const stored = {}
  if (hasValue(fields.aspect) && result.aspect) stored.aspect = result.aspect
  if (hasValue(fields.resolution) && result.resolution) stored.resolution = result.resolution
  if (hasValue(fields.size) && result.fields.size) stored.size = result.fields.size
  if (hasValue(fields.quality) && result.fields.quality) {
    stored.quality = String(result.fields.quality).toLowerCase()
  }
  if (hasValue(fields.background) && result.fields.background) {
    stored.background = String(result.fields.background).toLowerCase()
  }
  if (hasValue(fields.output_format) && result.fields.output_format) {
    stored.output_format = String(result.fields.output_format).toLowerCase()
  }
  return stored
}

export function normalizeGenerationDefaults(raw) {
  if (raw === undefined) return {}
  if (!isPlainObject(raw)) {
    throw new CliError('generation_defaults 必须是对象。', { code: 'invalid_config' })
  }
  const normalized = {}
  for (const [profileId, fields] of Object.entries(raw)) {
    const value = normalizeProfileDefaults(profileId, fields)
    if (Object.keys(value).length > 0) normalized[profileId] = value
  }
  return normalized
}

export function applyGenerationDefaults(input, { defaults, edit = false } = {}) {
  if (edit || !isPlainObject(defaults)) return []
  const applied = new Set()
  const has = hasValue

  if (!has(input.size)) {
    if (has(input.aspect) || has(input.resolution)) {
      if (!has(input.aspect) && has(defaults.aspect)) {
        input.aspect = defaults.aspect
        applied.add('aspect')
      }
      if (!has(input.resolution) && has(defaults.resolution)) {
        input.resolution = defaults.resolution
        applied.add('resolution')
      }
    } else if (has(defaults.size)) {
      input.size = defaults.size
      applied.add('size')
    } else {
      if (has(defaults.aspect)) {
        input.aspect = defaults.aspect
        applied.add('aspect')
      }
      if (has(defaults.resolution)) {
        input.resolution = defaults.resolution
        applied.add('resolution')
      }
    }
  }

  if (!has(input.quality) && has(defaults.quality)) {
    input.quality = defaults.quality
    applied.add('quality')
  }
  if (!has(input.background) && has(defaults.background)) {
    input.background = defaults.background
    applied.add('background')
  }
  if (!has(input.outputFormat) && has(defaults.output_format)) {
    input.outputFormat = defaults.output_format
    applied.add('output_format')
  }
  return [...applied]
}
