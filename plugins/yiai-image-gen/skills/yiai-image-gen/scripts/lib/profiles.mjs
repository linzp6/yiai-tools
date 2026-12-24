import { readFileSync } from 'node:fs'
import { CliError } from './util.mjs'

const PROFILES_FILE = new URL('../profiles.json', import.meta.url)
let cachedData
let cachedValidation

function readProfilesData() {
  if (cachedData) return cachedData
  const parsed = JSON.parse(readFileSync(PROFILES_FILE, 'utf8'))
  cachedData = parsed
  return cachedData
}

export function validateProfilesData(data = readProfilesData()) {
  if (cachedValidation?.data === data) return cachedValidation.result
  const errors = []
  const fail = (message) => errors.push(message)
  if (!data || typeof data !== 'object' || Array.isArray(data)) fail('profiles.json 必须是对象')
  if (data?.schema_version !== 1) fail('profiles.json 的 schema_version 必须是 1')
  if (typeof data?.fallback_profile !== 'string' || !data?.profiles?.[data.fallback_profile]) {
    fail('fallback_profile 必须指向已定义的档位')
  }
  const profiles = data?.profiles && typeof data.profiles === 'object' ? data.profiles : {}
  const generic = profiles.generic
  if (!generic || typeof generic.label !== 'string') fail('必须定义 generic 档位')
  for (const [name, profile] of Object.entries(profiles)) {
    if (!profile || typeof profile.label !== 'string' || !profile.label) fail(`档位 ${name} 缺少 label`)
    if (profile && profile.supports_mask !== undefined && typeof profile.supports_mask !== 'boolean') {
      fail(`档位 ${name} 的 supports_mask 必须是布尔值`)
    }
  }
  const gpt = profiles['gpt-image']
  if (!gpt) {
    fail('缺少 gpt-image 档位')
  } else {
    if (!Array.isArray(gpt.aspects) || gpt.aspects.length === 0) fail('gpt-image 缺少 aspects')
    if (!Array.isArray(gpt.resolutions) || gpt.resolutions.length === 0) fail('gpt-image 缺少 resolutions')
    if (!gpt.size_matrix || typeof gpt.size_matrix !== 'object') fail('gpt-image 缺少 size_matrix')
    for (const resolution of gpt.resolutions || []) {
      for (const aspect of gpt.aspects || []) {
        const size = gpt.size_matrix?.[resolution]?.[aspect]
        if (typeof size !== 'string' || !/^\d+x\d+$/.test(size)) {
          fail(`gpt-image 的 ${resolution} ${aspect} 尺寸无效`)
        }
      }
    }
    if (!gpt.aspects?.includes(gpt.default_aspect)) fail('gpt-image 的 default_aspect 不在 aspects 中')
    if (!gpt.resolutions?.includes(gpt.default_resolution)) fail('gpt-image 的 default_resolution 不在 resolutions 中')
    for (const key of ['quality_values', 'background_values', 'output_format_values']) {
      if (!Array.isArray(gpt[key]) || gpt[key].length === 0) fail(`gpt-image 缺少 ${key}`)
    }
    if (!Array.isArray(gpt.transparent_output_formats) || gpt.transparent_output_formats.length === 0) {
      fail('gpt-image 缺少 transparent_output_formats')
    }
  }
  const grok = profiles.grok
  if (!grok) {
    fail('缺少 grok 档位')
  } else {
    if (!Array.isArray(grok.aspects) || grok.aspects.length === 0) fail('grok 缺少 aspects')
    if (!Array.isArray(grok.resolutions) || grok.resolutions.length === 0) fail('grok 缺少 resolutions')
    if (!grok.native_fields || typeof grok.native_fields !== 'object') fail('grok 缺少 native_fields')
  }
  const familyIds = new Set()
  if (!Array.isArray(data?.model_families) || data.model_families.length === 0) {
    fail('缺少 model_families')
  } else {
    for (const family of data.model_families) {
      if (!family?.id || familyIds.has(family.id)) fail('model_families 中存在缺失或重复的 id')
      familyIds.add(family?.id)
      if (!family?.label) fail(`模型族 ${family?.id || '(未知)'} 缺少 label`)
      if (!family?.profile || !profiles[family.profile]) fail(`模型族 ${family?.id || '(未知)'} 指向不存在的档位`)
      const match = family?.match
      const hasMatcher = match && (
        (Array.isArray(match.prefixes) && match.prefixes.length > 0) ||
        (Array.isArray(match.equals) && match.equals.length > 0) ||
        match.gemini_image === true
      )
      if (!hasMatcher) fail(`模型族 ${family?.id || '(未知)'} 缺少匹配规则`)
    }
  }
  const result = {
    ok: errors.length === 0,
    errors,
  }
  cachedValidation = { data, result }
  return result
}

export function allProfiles() {
  const data = readProfilesData()
  const validation = validateProfilesData(data)
  if (!validation.ok) {
    throw new CliError(`内置模型档位配置无效：${validation.errors.join('；')}`, { code: 'invalid_profiles' })
  }
  return data
}

function familyMatches(family, lowerModel) {
  const match = family.match || {}
  if (Array.isArray(match.equals) && match.equals.some((value) => lowerModel === value.toLowerCase())) {
    return true
  }
  if (Array.isArray(match.prefixes) && match.prefixes.some((value) => lowerModel.startsWith(value.toLowerCase()))) {
    return true
  }
  if (match.gemini_image === true) {
    return lowerModel.startsWith('gemini-') && (lowerModel.endsWith('-image') || lowerModel.includes('-image-'))
  }
  return false
}

export function detectFamily(model) {
  const data = allProfiles()
  const lowerModel = String(model).toLowerCase()
  return data.model_families.find((family) => familyMatches(family, lowerModel)) || null
}

export function resolveProfile(model, override = 'auto') {
  const data = allProfiles()
  const requested = String(override ?? 'auto').toLowerCase()
  if (requested !== 'auto') {
    if (!data.profiles[requested]) {
      throw new CliError(
        `未知档位 "${override}"。可选：auto、${Object.keys(data.profiles).join('、')}。`,
        { code: 'invalid_profile' },
      )
    }
    const family = detectFamily(model)
    return {
      id: requested,
      label: data.profiles[requested].label,
      definition: data.profiles[requested],
      familyId: family?.id || null,
      familyLabel: family?.label || null,
      explicit: true,
    }
  }
  const family = detectFamily(model)
  const profileId = family?.profile || data.fallback_profile
  return {
    id: profileId,
    label: data.profiles[profileId].label,
    definition: data.profiles[profileId],
    familyId: family?.id || null,
    familyLabel: family?.label || null,
    explicit: false,
  }
}

export function profileSupportsMask(profile, model) {
  if (profile?.definition?.supports_mask !== true) return false
  if (/^gpt-image-2\.6(?:-|$)/i.test(String(model || ''))) return false
  const prefixes = profile.definition.mask_model_prefixes
  if (!Array.isArray(prefixes) || prefixes.length === 0) return true
  const lowerModel = String(model || '').toLowerCase()
  return prefixes.some((prefix) => lowerModel.startsWith(String(prefix).toLowerCase()))
}

export function availableProfileIds() {
  return Object.keys(allProfiles().profiles)
}

export function imageModelCandidates(models) {
  const seen = new Set()
  const result = []
  for (const model of models) {
    const id = typeof model?.id === 'string' ? model.id : ''
    if (!id || seen.has(id)) continue
    const family = detectFamily(id)
    if (!family) continue
    seen.add(id)
    result.push({ id, family, ownedBy: model.owned_by || model.ownedBy || null })
  }
  return result
}
