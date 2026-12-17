import {
  loadConfig,
  resolveSettings,
  updateConfig,
  validateModelId,
} from '../plugins/yiai-image-gen/skills/yiai-image-gen/scripts/lib/config.mjs'
import { fetchVisibleModels } from '../plugins/yiai-image-gen/skills/yiai-image-gen/scripts/lib/models.mjs'
import { normalizeProfileDefaults } from '../plugins/yiai-image-gen/skills/yiai-image-gen/scripts/lib/preferences.mjs'
import {
  allProfiles,
  imageModelCandidates,
  resolveProfile,
} from '../plugins/yiai-image-gen/skills/yiai-image-gen/scripts/lib/profiles.mjs'
import { CliError, redactText, truncate } from '../plugins/yiai-image-gen/skills/yiai-image-gen/scripts/lib/util.mjs'

export const IMAGE_CONFIG_PATH = '/yiai-image-gen/config'

const BODY_LIMIT_BYTES = 64 * 1024
const DEFAULT_FIELDS = new Set([
  'mode',
  'aspect',
  'resolution',
  'size',
  'quality',
  'background',
  'output_format',
])
const GENERIC_OPTIONS = {
  quality: ['auto', 'low', 'medium', 'high', 'xhigh', 'max'],
  background: ['auto', 'opaque', 'transparent'],
  output_format: ['png', 'jpeg', 'webp'],
}

class RequestError extends Error {
  constructor(message, statusCode, code) {
    super(message)
    this.statusCode = statusCode
    this.code = code
  }
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function optionsWithDefaults(options) {
  return {
    env: options?.env ?? process.env,
    cwd: options?.cwd ?? process.cwd(),
    homeDir: options?.homeDir,
  }
}

export function profileCapabilities() {
  const data = allProfiles()
  const result = {}
  for (const [id, definition] of Object.entries(data.profiles)) {
    const generic = id === 'generic'
    const qualityValues = definition.quality_values
      ? [...definition.quality_values]
      : generic
        ? [...GENERIC_OPTIONS.quality]
        : []
    const backgroundValues = definition.background_values
      ? [...definition.background_values]
      : generic
        ? [...GENERIC_OPTIONS.background]
        : []
    const outputFormatValues = definition.output_format_values
      ? [...definition.output_format_values]
      : generic
        ? [...GENERIC_OPTIONS.output_format]
        : []
    const transparentOutputFormats = definition.transparent_output_formats
      ? [...definition.transparent_output_formats]
      : []
    result[id] = {
      label: definition.label,
      supportsAspect: Array.isArray(definition.aspects),
      supportsResolution: Array.isArray(definition.resolutions),
      supportsSize: true,
      supportsQuality: qualityValues.length > 0,
      supportsBackground: backgroundValues.length > 0,
      supportsOutputFormat: outputFormatValues.length > 0,
      aspects: definition.aspects ? [...definition.aspects] : [],
      resolutions: definition.resolutions ? [...definition.resolutions] : [],
      qualityValues,
      backgroundValues,
      outputFormatValues,
      transparentOutputFormats,
      defaultAspect: definition.default_aspect ?? null,
      defaultResolution: definition.default_resolution ?? null,
    }
  }
  return result
}

function missingCredentialMessage(hasBase, hasApiKey) {
  if (!hasBase && !hasApiKey) return ['missing_credentials', '尚未配置 YiAI 网关地址和 API Key。']
  if (!hasBase) return ['missing_base_url', '尚未配置 YiAI 网关地址。']
  return ['missing_api_key', '尚未配置 YiAI API Key。']
}

export async function getImageConfigState(options = {}) {
  const opts = optionsWithDefaults(options)
  const loaded = await loadConfig(opts)
  const settings = resolveSettings({ ...opts, config: loaded.config })
  const profiles = profileCapabilities()
  const defaultProfile = resolveProfile(settings.defaultModel, 'auto')
  let models = []
  let modelError = null
  let modelErrorCode = null
  let modelWarning = null

  if (!settings.base || !settings.apiKey) {
    const [code, message] = missingCredentialMessage(Boolean(settings.base), Boolean(settings.apiKey))
    modelErrorCode = code
    modelError = message
  } else {
    try {
      const rawModels = await fetchVisibleModels(settings, {
        env: opts.env,
        signal: options.signal,
      })
      models = imageModelCandidates(rawModels).map((candidate) => ({
        id: candidate.id,
        ownedBy: candidate.ownedBy,
        familyId: candidate.family.id,
        familyLabel: candidate.family.label,
        profileId: candidate.family.profile,
        profileLabel: profiles[candidate.family.profile]?.label ?? candidate.family.label,
      }))
      if (models.length === 0) modelWarning = '当前 /v1/models 中没有已知的图片模型。'
    } catch (error) {
      modelErrorCode = error?.code || 'model_list_failed'
      const message = error?.message || String(error)
      modelError = truncate(redactText(message, [settings.apiKey]), 500)
    }
  }

  return {
    hasBase: Boolean(settings.base),
    hasApiKey: Boolean(settings.apiKey),
    defaultModel: settings.defaultModel,
    defaultModelSource: settings.defaultModelSource,
    defaultProfileId: defaultProfile.id,
    defaultProfileLabel: defaultProfile.label,
    generationDefaults: settings.generationDefaults,
    profiles,
    models,
    modelError,
    modelErrorCode,
    modelWarning,
  }
}

function readOptionalString(object, key) {
  const value = object[key]
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string') {
    throw new CliError(`defaults.${key} 必须是字符串。`, { code: 'invalid_config' })
  }
  const trimmed = value.trim()
  return trimmed || undefined
}

export async function saveImageConfig(payload, options = {}) {
  if (!isPlainObject(payload)) {
    throw new CliError('请求体必须是 JSON 对象。', { code: 'invalid_config' })
  }
  for (const key of Object.keys(payload)) {
    if (key !== 'model' && key !== 'defaults') {
      throw new CliError(`请求体不支持字段 "${key}"。`, { code: 'invalid_config' })
    }
  }
  if (typeof payload.model !== 'string') {
    throw new CliError('model 必须是字符串。', { code: 'invalid_config' })
  }
  const model = validateModelId(payload.model)
  if (!isPlainObject(payload.defaults)) {
    throw new CliError('defaults 必须是对象。', { code: 'invalid_config' })
  }
  for (const key of Object.keys(payload.defaults)) {
    if (!DEFAULT_FIELDS.has(key)) {
      throw new CliError(`defaults 不支持字段 "${key}"。`, { code: 'invalid_config' })
    }
  }
  const mode = payload.defaults.mode
  if (!['none', 'ratio', 'exact'].includes(mode)) {
    throw new CliError('defaults.mode 必须是 none、ratio 或 exact。', { code: 'invalid_config' })
  }
  const aspect = readOptionalString(payload.defaults, 'aspect')
  const resolution = readOptionalString(payload.defaults, 'resolution')
  const size = readOptionalString(payload.defaults, 'size')
  const quality = readOptionalString(payload.defaults, 'quality')
  const background = readOptionalString(payload.defaults, 'background')
  const outputFormat = readOptionalString(payload.defaults, 'output_format')

  if (mode === 'none') {
    if (aspect || resolution || size) {
      throw new CliError('mode 为 none 时不能设置 aspect、resolution 或 size。', { code: 'invalid_config' })
    }
  } else if (mode === 'ratio') {
    if (size) throw new CliError('mode 为 ratio 时不能设置 size。', { code: 'invalid_config' })
    if (!aspect && !resolution) {
      throw new CliError('mode 为 ratio 时至少设置 aspect 或 resolution 之一。', { code: 'invalid_config' })
    }
  } else if (aspect || resolution) {
    throw new CliError('mode 为 exact 时不能设置 aspect 或 resolution。', { code: 'invalid_config' })
  } else if (!size) {
    throw new CliError('mode 为 exact 时必须设置 size。', { code: 'invalid_config' })
  }

  const profile = resolveProfile(model, 'auto')
  const rawFields = {}
  if (mode === 'ratio') {
    if (aspect) rawFields.aspect = aspect
    if (resolution) rawFields.resolution = resolution
  }
  if (mode === 'exact') rawFields.size = size
  if (quality) rawFields.quality = quality
  if (background) rawFields.background = background
  if (outputFormat) rawFields.output_format = outputFormat

  const normalized = normalizeProfileDefaults(profile.id, rawFields)
  const opts = optionsWithDefaults(options)
  const saved = await updateConfig(opts, (current) => {
    const next = { ...current, default_model: model }
    const generationDefaults = { ...(current.generation_defaults || {}) }
    if (Object.keys(normalized).length > 0) {
      generationDefaults[profile.id] = normalized
    } else {
      delete generationDefaults[profile.id]
    }
    if (Object.keys(generationDefaults).length > 0) {
      next.generation_defaults = generationDefaults
    } else {
      delete next.generation_defaults
    }
    return next
  })

  return {
    defaultModel: saved.default_model || model,
    defaultModelSource: 'config',
    defaultProfileId: profile.id,
    defaultProfileLabel: profile.label,
    generationDefaults: saved.generation_defaults || {},
  }
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload)
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Length': Buffer.byteLength(body),
  })
  res.end(body)
}

async function readJsonBody(req) {
  const declared = Number(req.headers['content-length'])
  if (Number.isFinite(declared) && declared > BODY_LIMIT_BYTES) {
    throw new RequestError('请求体过大。', 413, 'payload_too_large')
  }
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    total += chunk.length
    if (total > BODY_LIMIT_BYTES) {
      throw new RequestError('请求体过大。', 413, 'payload_too_large')
    }
    chunks.push(chunk)
  }
  const text = Buffer.concat(chunks).toString('utf8')
  if (!text.trim()) {
    throw new RequestError('请求体不能为空。', 400, 'invalid_json')
  }
  try {
    return JSON.parse(text)
  } catch {
    throw new RequestError('请求体不是有效 JSON。', 400, 'invalid_json')
  }
}

function errorStatus(error, method) {
  if (error instanceof RequestError) return error.statusCode
  if (!(error instanceof CliError)) return 500
  if (method === 'GET') return 500
  if (error.code === 'config_read_failed' || error.code === 'config_write_failed') return 500
  return 400
}

export function createImageConfigHandler({ connection, env, cwd, homeDir } = {}) {
  if (!connection || typeof connection.requestRejection !== 'function') {
    throw new TypeError('image config route requires a connection service')
  }
  const options = { env, cwd, homeDir }
  return async function imageConfigHandler(req, res) {
    try {
      const rejection = connection.requestRejection(req)
      if (rejection !== undefined) {
        res.statusCode = rejection
        res.end()
        return
      }
      if (req.method === 'GET') {
        sendJson(res, 200, await getImageConfigState(options))
        return
      }
      if (req.method === 'POST') {
        const contentType = String(req.headers['content-type'] || '').split(';', 1)[0].trim().toLowerCase()
        if (contentType !== 'application/json') {
          throw new RequestError('Content-Type 必须是 application/json。', 415, 'unsupported_media_type')
        }
        const payload = await readJsonBody(req)
        sendJson(res, 200, await saveImageConfig(payload, options))
        return
      }
      res.setHeader('Allow', 'GET, POST')
      sendJson(res, 405, { error: '仅支持 GET 和 POST。', code: 'method_not_allowed' })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      sendJson(res, errorStatus(error, req.method), {
        error: truncate(message, 500),
        code: typeof error?.code === 'string' ? error.code : 'internal_error',
      })
    }
  }
}

export function registerImageConfigRoute(ctx) {
  const webServer = Reflect.get(ctx, 'webServer')
  const connection = Reflect.get(ctx, 'connection')
  if (!webServer || !connection) return
  const handler = createImageConfigHandler({ connection })
  ctx.effect(
    () => webServer.register({
      kind: 'exact',
      path: IMAGE_CONFIG_PATH,
      handler,
    }),
    `yiai-image-gen: GET/POST ${IMAGE_CONFIG_PATH}`,
  )
}
