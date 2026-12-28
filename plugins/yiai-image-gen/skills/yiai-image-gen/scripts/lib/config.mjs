import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { DEFAULT_JOBS_FALLBACK, DEFAULT_MODEL, DEFAULT_OUTPUT_DIR } from './constants.mjs'
import { normalizeGenerationDefaults } from './preferences.mjs'
import { normalizeBaseUrl } from './url.mjs'
import {
  CliError,
  atomicWriteJson,
  describeFsError,
  ensureWritableDir,
} from './util.mjs'

const CONFIG_KEYS = new Set([
  'base_url',
  'api_key',
  'image_base_url',
  'image_api_key',
  'default_model',
  'generation_defaults',
])

export function homeDirectory(homeDir) {
  if (homeDir) return path.resolve(homeDir)
  return os.homedir()
}

export function configDirectory({ env = process.env, cwd = process.cwd(), homeDir } = {}) {
  const custom = typeof env.YIAI_IMAGE_CONFIG_DIR === 'string' ? env.YIAI_IMAGE_CONFIG_DIR.trim() : ''
  if (custom) return path.resolve(cwd, custom)
  return path.join(homeDirectory(homeDir), '.yiai-image-gen')
}

export function configPath(options = {}) {
  return path.join(configDirectory(options), 'config.json')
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

function parseStoredConfig(text, filePath) {
  let parsed
  try {
    parsed = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch {
    throw new CliError(`配置文件不是有效 JSON：${filePath}`, { code: 'invalid_config' })
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new CliError(`配置文件内容必须是 JSON 对象：${filePath}`, { code: 'invalid_config' })
  }
  for (const key of Object.keys(parsed)) {
    if (!CONFIG_KEYS.has(key)) {
      throw new CliError(`配置文件中存在未知字段 "${key}"：${filePath}`, { code: 'invalid_config' })
    }
  }
  const config = {}
  if (parsed.base_url !== undefined) {
    if (typeof parsed.base_url !== 'string') {
      throw new CliError('配置字段 base_url 必须是字符串。', { code: 'invalid_config' })
    }
    if (parsed.base_url.trim()) config.base_url = normalizeBaseUrl(parsed.base_url).baseUrl
  }
  if (parsed.api_key !== undefined) {
    if (typeof parsed.api_key !== 'string') {
      throw new CliError('配置字段 api_key 必须是字符串。', { code: 'invalid_config' })
    }
    if (parsed.api_key.trim()) config.api_key = validateStoredKey(parsed.api_key)
  }
  if (parsed.image_base_url !== undefined) {
    if (typeof parsed.image_base_url !== 'string') {
      throw new CliError('配置字段 image_base_url 必须是字符串。', { code: 'invalid_config' })
    }
    if (parsed.image_base_url.trim()) {
      config.image_base_url = normalizeBaseUrl(parsed.image_base_url).baseUrl
    }
  }
  if (parsed.image_api_key !== undefined) {
    if (typeof parsed.image_api_key !== 'string') {
      throw new CliError('配置字段 image_api_key 必须是字符串。', { code: 'invalid_config' })
    }
    if (parsed.image_api_key.trim()) config.image_api_key = validateStoredKey(parsed.image_api_key)
  }
  if (parsed.default_model !== undefined) {
    config.default_model = validateModelId(parsed.default_model)
  }
  if (parsed.generation_defaults !== undefined) {
    const generationDefaults = normalizeGenerationDefaults(parsed.generation_defaults)
    if (Object.keys(generationDefaults).length > 0) config.generation_defaults = generationDefaults
  }
  return config
}

export async function loadConfig({ env = process.env, cwd = process.cwd(), homeDir } = {}) {
  const filePath = configPath({ env, cwd, homeDir })
  let text
  try {
    text = await fs.readFile(filePath, 'utf8')
  } catch (error) {
    if (error?.code === 'ENOENT') {
      return { exists: false, path: filePath, config: {} }
    }
    throw new CliError(`无法读取配置：${filePath}（${describeFsError(error)}）`, { code: 'config_read_failed' })
  }
  return { exists: true, path: filePath, config: parseStoredConfig(text, filePath) }
}

export async function saveConfig({ env = process.env, cwd = process.cwd(), homeDir } = {}, config) {
  const filePath = configPath({ env, cwd, homeDir })
  const clean = {}
  if (config.base_url) clean.base_url = normalizeBaseUrl(config.base_url).baseUrl
  if (config.api_key) clean.api_key = validateStoredKey(config.api_key)
  if (config.image_base_url) clean.image_base_url = normalizeBaseUrl(config.image_base_url).baseUrl
  if (config.image_api_key) clean.image_api_key = validateStoredKey(config.image_api_key)
  if (config.default_model) clean.default_model = validateModelId(config.default_model)
  if (config.generation_defaults !== undefined) {
    const generationDefaults = normalizeGenerationDefaults(config.generation_defaults)
    if (Object.keys(generationDefaults).length > 0) clean.generation_defaults = generationDefaults
  }
  try {
    await atomicWriteJson(filePath, clean, { mode: 0o600 })
  } catch (error) {
    throw new CliError(`无法写入配置：${filePath}（${describeFsError(error)}）`, {
      code: 'config_write_failed',
      hint: '如果客户端沙箱不允许写家目录，请允许这条配置命令在家目录写入，或使用服务端/环境变量提供配置；不要把 API Key 写进项目文件。',
    })
  }
  return clean
}

export async function updateConfig(options, mutate) {
  const loaded = await loadConfig(options)
  const next = mutate({ ...loaded.config })
  return saveConfig(options, next)
}

export async function setBaseUrl(options, raw) {
  const normalized = normalizeBaseUrl(raw).baseUrl
  await updateConfig(options, (config) => ({ ...config, base_url: normalized }))
  return normalized
}

export async function setApiKey(options, raw) {
  const key = validateStoredKey(raw)
  await updateConfig(options, (config) => ({ ...config, api_key: key }))
  return key
}

export async function setImageBaseUrl(options, raw) {
  const normalized = normalizeBaseUrl(raw).baseUrl
  await updateConfig(options, (config) => ({ ...config, image_base_url: normalized }))
  return normalized
}

export async function setImageApiKey(options, raw) {
  const key = validateStoredKey(raw)
  await updateConfig(options, (config) => ({ ...config, image_api_key: key }))
  return key
}

export async function clearImageCredentials(options = {}) {
  const loaded = await loadConfig(options)
  if (loaded.config.image_base_url === undefined && loaded.config.image_api_key === undefined) {
    return false
  }
  const next = { ...loaded.config }
  delete next.image_base_url
  delete next.image_api_key
  await saveConfig(options, next)
  return true
}

export async function setDefaultModel(options, raw) {
  const model = validateModelId(raw)
  await updateConfig(options, (config) => ({ ...config, default_model: model }))
  return model
}

function envValue(env, name) {
  const value = env?.[name]
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

export function resolveSettings({ env = process.env, cwd = process.cwd(), homeDir, config = {} } = {}) {
  const envBase = envValue(env, 'YIAI_IMAGE_BASE_URL')
  const envKey = envValue(env, 'YIAI_IMAGE_API_KEY')
  const imageBase = config.image_base_url || null
  const sharedBase = config.base_url || null
  const rawBase = envBase ?? imageBase ?? sharedBase
  const base = rawBase ? normalizeBaseUrl(rawBase) : null
  const imageKey = config.image_api_key || null
  const sharedKey = config.api_key || null
  const apiKey = envKey ?? imageKey ?? sharedKey
  const defaultModel = config.default_model || DEFAULT_MODEL
  return {
    base,
    baseSource: envBase ? 'environment' : imageBase ? 'image-config' : sharedBase ? 'shared-config' : 'none',
    apiKey,
    apiKeySource: envKey ? 'environment' : imageKey ? 'image-config' : sharedKey ? 'shared-config' : 'none',
    defaultModel,
    defaultModelSource: config.default_model ? 'config' : 'default',
    generationDefaults: config.generation_defaults ? { ...config.generation_defaults } : {},
    configDir: configDirectory({ env, cwd, homeDir }),
    configPath: configPath({ env, cwd, homeDir }),
  }
}

export async function resolveOutputDirectory({ explicit, cwd = process.cwd() } = {}) {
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

  const dir = path.resolve(cwd, DEFAULT_OUTPUT_DIR)
  try {
    await ensureWritableDir(dir)
  } catch (error) {
    throw new CliError(`默认输出目录不可写：${dir}（${describeFsError(error)}）`, {
      code: 'output_dir_unwritable',
    })
  }
  return { dir, fallback: false, explicit: false }
}

export function jobDirectoryCandidates({ env = process.env, cwd = process.cwd(), homeDir } = {}) {
  return [
    path.join(configDirectory({ env, cwd, homeDir }), 'jobs'),
    path.resolve(cwd, DEFAULT_JOBS_FALLBACK),
  ]
}

export async function resolveJobsDirectory({ env = process.env, cwd = process.cwd(), homeDir } = {}) {
  const [primary, fallback] = jobDirectoryCandidates({ env, cwd, homeDir })
  try {
    await ensureWritableDir(primary)
    return { dir: primary, fallback: false }
  } catch {
    try {
      await ensureWritableDir(fallback)
      return { dir: fallback, fallback: true }
    } catch (error) {
      throw new CliError(`无法创建任务记录目录：${primary} 或 ${fallback}（${describeFsError(error)}）`, {
        code: 'jobs_dir_unwritable',
        hint: '插件必须在发起付费请求前写入任务记录，因此不会在无法保存任务记录时继续。',
      })
    }
  }
}
