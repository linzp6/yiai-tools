import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { DEFAULT_JOBS_FALLBACK, DEFAULT_OUTPUT_FALLBACK } from './constants.mjs'
import { normalizeBaseUrl } from './url.mjs'
import {
  CliError,
  atomicWriteJson,
  describeFsError,
  ensureWritableDir,
} from './util.mjs'

const VIDEO_CONFIG_KEYS = new Set([
  'video_base_url',
  'video_api_key',
  'default_model',
  'generation_defaults',
])
const VIDEO_DEFAULT_KEYS = new Set(['duration', 'resolution', 'aspect'])

export function homeDirectory(homeDir) {
  if (homeDir) return path.resolve(homeDir)
  return os.homedir()
}

export function configDirectory({ env = process.env, cwd = process.cwd(), homeDir } = {}) {
  const custom = typeof env.YIAI_IMAGE_CONFIG_DIR === 'string' ? env.YIAI_IMAGE_CONFIG_DIR.trim() : ''
  if (custom) return path.resolve(cwd, custom)
  return path.join(homeDirectory(homeDir), '.yiai-image-gen')
}

export function imageConfigPath(options = {}) {
  return path.join(configDirectory(options), 'config.json')
}

export function videoConfigPath(options = {}) {
  return path.join(configDirectory(options), 'video-config.json')
}

function validateStoredKey(key) {
  if (typeof key !== 'string' || key.trim() === '') {
    throw new CliError('YiAI API Key 不能为空。', { code: 'invalid_api_key' })
  }
  if (/[\u0000-\u001f\u007f]/.test(key) || /\s/.test(key.trim())) {
    throw new CliError('YiAI API Key 中不能包含空白或换行字符。', { code: 'invalid_api_key' })
  }
  if (key.trim().length > 20_000) {
    throw new CliError('YiAI API Key 过长。', { code: 'invalid_api_key' })
  }
  return key.trim()
}

export function validateModelId(model) {
  if (typeof model !== 'string' || model.trim() === '') {
    throw new CliError('模型名不能为空。', { code: 'invalid_model' })
  }
  const trimmed = model.trim()
  if (trimmed.length > 200 || /[\u0000-\u001f\u007f]/.test(trimmed) || /\s/.test(trimmed)) {
    throw new CliError('模型名不能包含空白或控制字符，且长度不能超过 200。', { code: 'invalid_model' })
  }
  return trimmed
}

async function readJsonObject(filePath) {
  let text
  try {
    text = await fs.readFile(filePath, 'utf8')
  } catch (error) {
    if (error?.code === 'ENOENT') return { exists: false, value: {} }
    throw new CliError(`无法读取配置：${filePath}（${describeFsError(error)}）`, {
      code: 'config_read_failed',
    })
  }
  let parsed
  try {
    parsed = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch {
    throw new CliError(`配置文件不是有效 JSON：${filePath}`, { code: 'invalid_config' })
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new CliError(`配置文件内容必须是 JSON 对象：${filePath}`, { code: 'invalid_config' })
  }
  return { exists: true, value: parsed }
}

function parseSharedConfigValue(raw, filePath) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new CliError(`配置文件内容必须是 JSON 对象：${filePath}`, { code: 'invalid_config' })
  }
  if (raw.base_url !== undefined && typeof raw.base_url !== 'string') {
    throw new CliError('共享配置字段 base_url 必须是字符串。', { code: 'invalid_config' })
  }
  if (raw.api_key !== undefined && typeof raw.api_key !== 'string') {
    throw new CliError('共享配置字段 api_key 必须是字符串。', { code: 'invalid_config' })
  }
  return raw
}

export async function loadSharedConfig(options = {}) {
  const filePath = imageConfigPath(options)
  const loaded = await readJsonObject(filePath)
  return {
    exists: loaded.exists,
    path: filePath,
    config: parseSharedConfigValue(loaded.value, filePath),
  }
}

function parseVideoConfigValue(raw, filePath) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new CliError(`视频配置内容必须是 JSON 对象：${filePath}`, { code: 'invalid_config' })
  }
  for (const key of Object.keys(raw)) {
    if (!VIDEO_CONFIG_KEYS.has(key)) {
      throw new CliError(`视频配置中存在未知字段 "${key}"：${filePath}`, { code: 'invalid_config' })
    }
  }
  const config = {}
  if (raw.video_base_url !== undefined) {
    if (typeof raw.video_base_url !== 'string') {
      throw new CliError('视频配置字段 video_base_url 必须是字符串。', { code: 'invalid_config' })
    }
    if (raw.video_base_url.trim()) {
      config.video_base_url = normalizeBaseUrl(raw.video_base_url).baseUrl
    }
  }
  if (raw.video_api_key !== undefined) {
    if (typeof raw.video_api_key !== 'string') {
      throw new CliError('视频配置字段 video_api_key 必须是字符串。', { code: 'invalid_config' })
    }
    if (raw.video_api_key.trim()) config.video_api_key = validateStoredKey(raw.video_api_key)
  }
  if (raw.default_model !== undefined) config.default_model = validateModelId(raw.default_model)
  if (raw.generation_defaults !== undefined) {
    const rawDefaults = raw.generation_defaults
    if (!rawDefaults || typeof rawDefaults !== 'object' || Array.isArray(rawDefaults)) {
      throw new CliError('视频配置字段 generation_defaults 必须是对象。', { code: 'invalid_config' })
    }
    const defaults = {}
    for (const [modelKey, rawEntry] of Object.entries(rawDefaults)) {
      const model = validateModelId(modelKey)
      if (!rawEntry || typeof rawEntry !== 'object' || Array.isArray(rawEntry)) {
        throw new CliError(`视频默认参数 "${model}" 必须是对象。`, { code: 'invalid_config' })
      }
      for (const key of Object.keys(rawEntry)) {
        if (!VIDEO_DEFAULT_KEYS.has(key)) {
          throw new CliError(`视频默认参数 "${model}" 中存在未知字段 "${key}"。`, { code: 'invalid_config' })
        }
      }
      const entry = {}
      if (rawEntry.duration !== undefined) {
        if (!Number.isSafeInteger(rawEntry.duration) || rawEntry.duration === 0 || rawEntry.duration < -1) {
          throw new CliError(`视频默认参数 "${model}".duration 必须是整数秒或 -1。`, { code: 'invalid_config' })
        }
        entry.duration = rawEntry.duration
      }
      for (const key of ['resolution', 'aspect']) {
        if (rawEntry[key] !== undefined) {
          if (typeof rawEntry[key] !== 'string' || rawEntry[key].trim() === '') {
            throw new CliError(`视频默认参数 "${model}".${key} 必须是非空字符串。`, { code: 'invalid_config' })
          }
          entry[key] = rawEntry[key].trim()
        }
      }
      defaults[model] = entry
    }
    config.generation_defaults = defaults
  }
  return config
}

export async function loadVideoConfig(options = {}) {
  const filePath = videoConfigPath(options)
  const loaded = await readJsonObject(filePath)
  return {
    exists: loaded.exists,
    path: filePath,
    config: parseVideoConfigValue(loaded.value, filePath),
  }
}

function envValue(env, name) {
  const value = env?.[name]
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

export async function loadSettings({ env = process.env, cwd = process.cwd(), homeDir } = {}) {
  const options = { env, cwd, homeDir }
  const shared = await loadSharedConfig(options)
  const video = await loadVideoConfig(options)
  const envVideoBase = envValue(env, 'YIAI_VIDEO_BASE_URL')
  const envVideoKey = envValue(env, 'YIAI_VIDEO_API_KEY')
  const envSharedBase = envValue(env, 'YIAI_IMAGE_BASE_URL')
  const envSharedKey = envValue(env, 'YIAI_IMAGE_API_KEY')
  const videoBase = video.config.video_base_url || null
  const videoKey = video.config.video_api_key || null
  const sharedBase = shared.config.base_url || null
  const sharedKey = shared.config.api_key || null
  const rawBase = envVideoBase ?? videoBase ?? envSharedBase ?? sharedBase
  const base = rawBase ? normalizeBaseUrl(rawBase) : null
  const apiKey = envVideoKey ?? videoKey ?? envSharedKey ?? (sharedKey ? validateStoredKey(sharedKey) : null)
  return {
    base,
    baseSource: envVideoBase
      ? 'environment'
      : videoBase
        ? 'video-config'
        : envSharedBase
          ? 'environment-shared'
          : sharedBase
            ? 'shared-config'
            : 'none',
    apiKey,
    apiKeySource: envVideoKey
      ? 'environment'
      : videoKey
        ? 'video-config'
        : envSharedKey
          ? 'environment-shared'
          : sharedKey
            ? 'shared-config'
            : 'none',
    defaultModel: video.config.default_model || null,
    defaultModelSource: video.config.default_model ? 'config' : 'default',
    videoGenerationDefaults: video.config.generation_defaults || {},
    configDir: configDirectory(options),
    imageConfigPath: imageConfigPath(options),
    videoConfigPath: videoConfigPath(options),
    videoConfigExists: video.exists,
  }
}

export async function setBaseUrl(options, raw) {
  const normalized = normalizeBaseUrl(raw).baseUrl
  const shared = await loadSharedConfig(options)
  await atomicWriteJson(shared.path, { ...shared.config, base_url: normalized }, { mode: 0o600 })
  return normalized
}

export async function setApiKey(options, raw) {
  const key = validateStoredKey(raw)
  const shared = await loadSharedConfig(options)
  await atomicWriteJson(shared.path, { ...shared.config, api_key: key }, { mode: 0o600 })
  return key
}

export async function setVideoBaseUrl(options, raw) {
  const normalized = normalizeBaseUrl(raw).baseUrl
  const video = await loadVideoConfig(options)
  await atomicWriteJson(video.path, { ...video.config, video_base_url: normalized }, { mode: 0o600 })
  return normalized
}

export async function setVideoApiKey(options, raw) {
  const key = validateStoredKey(raw)
  const video = await loadVideoConfig(options)
  await atomicWriteJson(video.path, { ...video.config, video_api_key: key }, { mode: 0o600 })
  return key
}

export async function clearVideoCredentials(options = {}) {
  const video = await loadVideoConfig(options)
  if (video.config.video_base_url === undefined && video.config.video_api_key === undefined) {
    return false
  }
  const next = { ...video.config }
  delete next.video_base_url
  delete next.video_api_key
  await atomicWriteJson(video.path, next, { mode: 0o600 })
  return true
}

export async function setVideoDefaultModel(options, raw) {
  const model = validateModelId(raw)
  const video = await loadVideoConfig(options)
  await atomicWriteJson(video.path, { ...video.config, default_model: model }, { mode: 0o600 })
  return model
}

export async function saveVideoGenerationDefaults(options, { model: rawModel, defaults }) {
  const model = validateModelId(rawModel)
  if (!defaults || typeof defaults !== 'object' || Array.isArray(defaults)) {
    throw new CliError('视频默认参数必须是对象。', { code: 'invalid_config' })
  }
  const video = await loadVideoConfig(options)
  const nextDefaults = { ...(video.config.generation_defaults || {}), [model]: { ...defaults } }
  await atomicWriteJson(video.path, {
    ...video.config,
    default_model: model,
    generation_defaults: nextDefaults,
  }, { mode: 0o600 })
  return {
    model,
    defaults: nextDefaults[model],
    generationDefaults: nextDefaults,
  }
}

export async function resolveOutputDirectory({ explicit, cwd = process.cwd(), homeDir } = {}) {
  if (explicit) {
    const dir = path.resolve(cwd, explicit)
    try {
      await ensureWritableDir(dir)
    } catch (error) {
      throw new CliError(`输出目录不可写：${dir}（${describeFsError(error)}）`, {
        code: 'output_dir_unwritable',
      })
    }
    return { dir, fallback: false, explicit: true }
  }

  let home
  try {
    home = homeDirectory(homeDir)
  } catch {
    home = null
  }
  if (home) {
    const primary = path.join(home, 'Videos', 'yiai-video-gen')
    try {
      await ensureWritableDir(primary)
      return { dir: primary, fallback: false, explicit: false }
    } catch {
      // Fall through to the workspace directory.
    }
  }
  const fallback = path.resolve(cwd, DEFAULT_OUTPUT_FALLBACK)
  try {
    await ensureWritableDir(fallback)
  } catch (error) {
    throw new CliError(`默认输出目录不可写：${fallback}（${describeFsError(error)}）`, {
      code: 'output_dir_unwritable',
    })
  }
  return { dir: fallback, fallback: true, explicit: false }
}

export function jobDirectoryCandidates({ env = process.env, cwd = process.cwd(), homeDir } = {}) {
  return [
    path.join(configDirectory({ env, cwd, homeDir }), 'video-jobs'),
    path.resolve(cwd, DEFAULT_JOBS_FALLBACK),
  ]
}

export async function resolveJobsDirectory(options = {}) {
  const [primary, fallback] = jobDirectoryCandidates(options)
  try {
    await ensureWritableDir(primary)
    return { dir: primary, fallback: false }
  } catch {
    try {
      await ensureWritableDir(fallback)
      return { dir: fallback, fallback: true }
    } catch (error) {
      throw new CliError(`无法创建视频任务记录目录：${primary} 或 ${fallback}（${describeFsError(error)}）`, {
        code: 'jobs_dir_unwritable',
        hint: '插件必须在发起付费请求前写入任务记录，因此不会在无法保存任务记录时继续。',
      })
    }
  }
}
