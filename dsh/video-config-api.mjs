import {
  loadSettings,
  saveVideoGenerationDefaults,
  validateModelId,
} from '../plugins/yiai-video-gen/skills/yiai-video-gen/scripts/lib/config.mjs'
import { fetchVisibleModels } from '../plugins/yiai-video-gen/skills/yiai-video-gen/scripts/lib/models.mjs'
import {
  detectProvider,
  isVideoEditModel,
  videoModelCandidates,
} from '../plugins/yiai-video-gen/skills/yiai-video-gen/scripts/lib/providers.mjs'
import {
  getVideoModelSpec,
  normalizeVideoModelDefaults,
} from '../plugins/yiai-video-gen/skills/yiai-video-gen/scripts/lib/model-specs.mjs'
import { CliError, redactText, truncate } from '../plugins/yiai-video-gen/skills/yiai-video-gen/scripts/lib/util.mjs'

export const VIDEO_CONFIG_PATH = '/yiai-tools/video-config'

const BODY_LIMIT_BYTES = 64 * 1024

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

function modelInfo(candidate, spec, { notInList = false } = {}) {
  return {
    id: candidate.id,
    provider: candidate.provider,
    providerLabel: candidate.providerLabel,
    familyLabel: spec?.familyLabel || candidate.providerLabel,
    notInList,
    spec,
  }
}

function missingCredentialMessage(hasBase, hasApiKey) {
  if (!hasBase && !hasApiKey) return ['missing_credentials', '尚未配置 YiAI 网关地址和 API Key。']
  if (!hasBase) return ['missing_base_url', '尚未配置 YiAI 网关地址。']
  return ['missing_api_key', '尚未配置 YiAI API Key。']
}

export async function getVideoConfigState(options = {}) {
  const opts = {
    env: options.env ?? process.env,
    cwd: options.cwd ?? process.cwd(),
    homeDir: options.homeDir,
  }
  const settings = await loadSettings(opts)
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
      models = videoModelCandidates(rawModels).map((candidate) => {
        const spec = getVideoModelSpec(candidate.provider, candidate.id)
        return modelInfo(candidate, spec)
      })
      if (models.length === 0) modelWarning = '当前 /v1/models 中没有已知的视频模型。'
    } catch (error) {
      modelErrorCode = error?.code || 'model_list_failed'
      const message = error?.message || String(error)
      modelError = truncate(redactText(message, [settings.apiKey]), 500)
    }
  }

  if (settings.defaultModel && !models.some((item) => item.id === settings.defaultModel)) {
    const provider = detectProvider(settings.defaultModel)
    const supportedProvider = provider && !isVideoEditModel(settings.defaultModel)
      ? provider
      : null
    const spec = supportedProvider
      ? getVideoModelSpec(supportedProvider, settings.defaultModel)
      : null
    models.unshift({
      id: settings.defaultModel,
      provider: spec ? supportedProvider : null,
      providerLabel: spec?.providerLabel || '',
      familyLabel: spec?.familyLabel || '',
      notInList: spec ? !modelError : true,
      unsupported: !spec,
      spec,
    })
  }

  return {
    hasBase: Boolean(settings.base),
    hasApiKey: Boolean(settings.apiKey),
    defaultModel: settings.defaultModel,
    defaultModelSource: settings.defaultModelSource,
    generationDefaults: settings.videoGenerationDefaults,
    videoConfigPath: settings.videoConfigPath,
    models,
    modelError,
    modelErrorCode,
    modelWarning,
  }
}

export async function saveVideoConfig(payload, options = {}) {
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
  const provider = detectProvider(model)
  if (!provider || isVideoEditModel(model)) {
    throw new CliError('该模型不是当前视频插件支持的模型，无法保存视频默认参数。', {
      code: 'unsupported_video_model',
    })
  }
  const spec = getVideoModelSpec(provider, model)
  if (!spec) {
    throw new CliError('该模型不在当前视频参数说明中，无法保存视频默认参数。', {
      code: 'unsupported_video_model',
    })
  }
  const normalized = normalizeVideoModelDefaults(spec, payload.defaults, { forSaved: true })
  const opts = {
    env: options.env ?? process.env,
    cwd: options.cwd ?? process.cwd(),
    homeDir: options.homeDir,
  }
  const saved = await saveVideoGenerationDefaults(opts, { model, defaults: normalized })
  return {
    defaultModel: saved.model,
    defaultModelSource: 'config',
    generationDefaults: saved.generationDefaults,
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

export function createVideoConfigHandler({ connection, env, cwd, homeDir } = {}) {
  if (!connection || typeof connection.requestRejection !== 'function') {
    throw new TypeError('video config route requires a connection service')
  }
  const options = { env, cwd, homeDir }
  return async function videoConfigHandler(req, res) {
    try {
      const rejection = connection.requestRejection(req)
      if (rejection !== undefined) {
        res.statusCode = rejection
        res.end()
        return
      }
      if (req.method === 'GET') {
        sendJson(res, 200, await getVideoConfigState(options))
        return
      }
      if (req.method === 'POST') {
        const contentType = String(req.headers['content-type'] || '').split(';', 1)[0].trim().toLowerCase()
        if (contentType !== 'application/json') {
          throw new RequestError('Content-Type 必须是 application/json。', 415, 'unsupported_media_type')
        }
        const payload = await readJsonBody(req)
        sendJson(res, 200, await saveVideoConfig(payload, options))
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

export function registerVideoConfigRoute(ctx) {
  const webServer = Reflect.get(ctx, 'webServer')
  const connection = Reflect.get(ctx, 'connection')
  if (!webServer || !connection) return
  const handler = createVideoConfigHandler({ connection })
  ctx.effect(
    () => webServer.register({
      kind: 'exact',
      path: VIDEO_CONFIG_PATH,
      handler,
    }),
    `yiai-tools: GET/POST ${VIDEO_CONFIG_PATH}`,
  )
}
