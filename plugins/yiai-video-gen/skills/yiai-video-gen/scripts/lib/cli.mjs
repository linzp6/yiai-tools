import {
  CREATE_TIMEOUT_MS,
  DEFAULT_MAX_WAIT_SECONDS,
  DEFAULT_POLL_INTERVAL_SECONDS,
  MAX_TIMEOUT_SECONDS,
  MIN_POLL_INTERVAL_SECONDS,
  PLUGIN_NAME,
  STATUS_TIMEOUT_MS,
  VERSION,
} from './constants.mjs'
import {
  clearVideoCredentials,
  jobDirectoryCandidates,
  loadSettings as loadVideoSettings,
  resolveJobsDirectory,
  resolveOutputDirectory,
  setApiKey,
  setBaseUrl,
  setVideoApiKey,
  setVideoBaseUrl,
  setVideoDefaultModel,
  validateModelId,
} from './config.mjs'
import { extractErrorMessage, HttpError, requestBuffer } from './http.mjs'
import {
  createVideoJobRecord,
  findVideoJobFile,
  jobFilePath,
  listVideoJobFiles,
  readVideoJobFile,
  VideoJobStore,
  videoJobStatusText,
} from './jobs.mjs'
import {
  downloadVideoWithRetries,
  loadVideoMedia,
  newVideoBasename,
  writeVideoFile,
} from './media.mjs'
import { fetchVisibleModels } from './models.mjs'
import {
  buildProviderRequest,
  parseCreateTaskId,
  parseTaskState,
  providerDefaultSummary,
  resolveProvider,
  videoModelCandidates,
  PROVIDERS,
} from './providers.mjs'
import { nativeUrl } from './url.mjs'
import {
  CliError,
  maskSecret,
  newJobId,
  redactText,
  sleep,
  truncate,
} from './util.mjs'

const OPTION_SPECS = {
  '--help': { type: 'flag', key: 'help' },
  '--version': { type: 'flag', key: 'version' },
  '--get-config': { type: 'flag', key: 'getConfig' },
  '--config-path': { type: 'flag', key: 'configPath' },
  '--set-base-url': { type: 'value', key: 'setBaseUrl' },
  '--set-key': { type: 'value', key: 'setKey' },
  '--set-video-base-url': { type: 'value', key: 'setVideoBaseUrl' },
  '--set-video-key': { type: 'value', key: 'setVideoApiKey' },
  '--clear-video-credentials': { type: 'flag', key: 'clearVideoCredentials' },
  '--set-model': { type: 'value', key: 'setModel' },
  '--choose-model': { type: 'optionalValue', key: 'chooseModel' },
  '--list-models': { type: 'flag', key: 'listModels' },
  '--job-status': { type: 'optionalValue', key: 'jobStatus' },
  '--resume': { type: 'value', key: 'resume' },
  '--dry-run': { type: 'flag', key: 'dryRun' },
  '--prompt': { type: 'value', key: 'prompt' },
  '--model': { type: 'value', key: 'model' },
  '--provider': { type: 'value', key: 'provider' },
  '--duration': { type: 'value', key: 'duration' },
  '--resolution': { type: 'value', key: 'resolution' },
  '--aspect': { type: 'value', key: 'aspect' },
  '--first-frame': { type: 'value', key: 'firstFrame' },
  '--last-frame': { type: 'value', key: 'lastFrame' },
  '--reference-image': { type: 'value', key: 'referenceImage', repeatable: true },
  '--output-dir': { type: 'value', key: 'outputDir' },
  '--submit-only': { type: 'flag', key: 'submitOnly' },
  '--poll-interval-seconds': { type: 'value', key: 'pollIntervalSeconds' },
  '--max-wait-seconds': { type: 'value', key: 'maxWaitSeconds' },
}

const ACTION_KEYS = [
  'getConfig',
  'configPath',
  'setBaseUrl',
  'setKey',
  'setVideoBaseUrl',
  'setVideoApiKey',
  'clearVideoCredentials',
  'setModel',
  'chooseModel',
  'listModels',
  'jobStatus',
  'resume',
]

const GENERATION_KEYS = [
  'dryRun',
  'prompt',
  'model',
  'provider',
  'duration',
  'resolution',
  'aspect',
  'firstFrame',
  'lastFrame',
  'referenceImage',
  'outputDir',
  'submitOnly',
]

function has(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key)
}

function takeValue(argv, index, name, inline) {
  if (inline !== null) {
    if (inline === '') throw new CliError(`${name} 需要一个值。`, { code: 'invalid_arguments' })
    return { value: inline, nextIndex: index }
  }
  const next = argv[index + 1]
  if (next === undefined || next.startsWith('--')) {
    throw new CliError(`${name} 缺少参数值。`, { code: 'invalid_arguments' })
  }
  return { value: next, nextIndex: index + 1 }
}

export function parseArgs(argv) {
  const parsed = {}
  for (let index = 0; index < argv.length; index += 1) {
    const raw = argv[index]
    if (!raw.startsWith('--') || raw === '--') {
      throw new CliError(`无法识别的参数 "${raw}"。`, { code: 'invalid_arguments' })
    }
    const equals = raw.indexOf('=')
    const name = equals >= 0 ? raw.slice(0, equals) : raw
    const inline = equals >= 0 ? raw.slice(equals + 1) : null
    const spec = OPTION_SPECS[name]
    if (!spec) {
      throw new CliError(`未知选项 ${name}。运行 --help 查看支持的参数。`, { code: 'invalid_arguments' })
    }
    const key = spec.key

    if (spec.type === 'flag') {
      if (inline !== null) throw new CliError(`${name} 不接受参数值。`, { code: 'invalid_arguments' })
      if (has(parsed, key)) throw new CliError(`${name} 重复出现。`, { code: 'invalid_arguments' })
      parsed[key] = true
      continue
    }

    if (spec.type === 'value' || spec.type === 'optionalValue') {
      if (spec.repeatable) {
        const taken = takeValue(argv, index, name, inline)
        if (!Array.isArray(parsed[key])) parsed[key] = []
        parsed[key].push(taken.value)
        index = taken.nextIndex
        continue
      }
      if (has(parsed, key)) throw new CliError(`${name} 重复出现。`, { code: 'invalid_arguments' })
      if (spec.type === 'optionalValue') {
        if (inline !== null) {
          if (inline === '') throw new CliError(`${name} 的参数值不能为空。`, { code: 'invalid_arguments' })
          parsed[key] = inline
        } else if (argv[index + 1] !== undefined && !argv[index + 1].startsWith('--')) {
          parsed[key] = argv[index + 1]
          index += 1
        } else {
          parsed[key] = null
        }
        continue
      }
      const taken = takeValue(argv, index, name, inline)
      parsed[key] = taken.value
      index = taken.nextIndex
      continue
    }
  }
  return parsed
}

function buildHelp() {
  return [
    `${PLUGIN_NAME} ${VERSION} — 通过自托管 YiAI 网关生成视频`,
    '',
    '支持 provider：Seedance、MiniMax、HappyHorse。',
    '支持文生视频、首帧 / 尾帧 / 参考图图生视频，创建任务后自动轮询并下载。',
    '',
    '用法：',
    '  node generate.mjs --get-config',
    '  node generate.mjs --list-models',
    '  node generate.mjs --choose-model <模型 ID>',
    '  node generate.mjs --prompt "海浪拍打礁石" --model doubao-seedance-2-0-260128 --duration 5 --resolution 720p',
    '  node generate.mjs --prompt "让画面动起来" --first-frame ./first.png',
    '  node generate.mjs --resume <任务号>',
    '',
    '配置（默认使用与生图技能共享的网关地址和 API Key）：',
    '  --set-base-url <url>       保存共享 YiAI 网关根地址（不要带 /v1 或视频任务路径）',
    '  --set-key <key>            保存共享 YiAI API Key',
    '  --set-video-base-url <url> 保存视频独立网关根地址（优先于共享网关地址）',
    '  --set-video-key <key>      保存视频独立 API Key（优先于共享 Key）',
    '  --clear-video-credentials  清除视频独立地址和 Key，回退到共享配置',
    '  --set-model <id>           直接设置视频默认模型（不校验模型列表）',
    '  --choose-model [ID]        拉取 /v1/models 后选择视频默认模型；不带值时只显示候选',
    '  --get-config               显示当前生效的凭据来源、视频默认模型和配置路径',
    '  --config-path              显示共享配置、视频配置和任务目录路径',
    '',
    '查询 / 恢复：',
    '  --list-models              免费列出可见的视频模型候选',
    '  --dry-run                  不联网、不需要 Key，只打印 provider 与请求预览',
    '  --job-status [任务号]      查看最近视频任务或指定任务（不联网、不重发）',
    '  --resume <任务号>          继续查询已创建的任务并下载视频（不会重新创建）',
    '',
    '视频输入：',
    '  --prompt <text>            提示词；MiniMax 需要，Seedance/HappyHorse 可与图片二选一',
    '  --model <id>               指定模型；省略时使用视频默认模型',
    '  --provider <id>            仅自定义别名时显式指定：seedance、minimax、happyhorse',
    '  --duration <秒>            时长；未指定时使用视频配置默认或插件默认；Seedance 2.x 支持 -1（自动）',
    '  --resolution <值>          分辨率；未指定时使用视频配置默认或插件默认',
    '  --aspect <比例>            比例；MiniMax H3 纯文本必填且不能为 adaptive；Seedance 默认 adaptive',
    '  --first-frame <path|url>   首帧图片，最多一张',
    '  --last-frame <path|url>    尾帧图片，最多一张（HappyHorse 暂不支持）',
    '  --reference-image <path|url> 参考图，可重复；最多 9 张',
    '  --output-dir <dir>         输出目录；默认 ~/Videos/yiai-video-gen',
    '  --submit-only              只创建任务并保存任务记录，立即返回',
    '  --poll-interval-seconds <秒> 查询间隔，默认 5',
    '  --max-wait-seconds <秒>    本次最多等待多久，默认 1800',
    '',
    'providers：',
    '  - Seedance: doubao-seedance-*、seedance-*',
    '  - MiniMax: minimax-h3、minimax-h3-max、MiniMax-Hailuo-* 等',
    '  - HappyHorse: happyhorse-*-t2v / i2v / r2v（video-edit 暂不支持）',
    '',
    '默认参数（最终以视频配置及模型约束为准）：',
    '  - Seedance 5 秒 / 720p / adaptive；HappyHorse 5 秒 / 720P',
    '  - MiniMax H3 系列没有安全的插件默认：时长、分辨率必填，纯文本还必须传具体比例；',
    '    请先确认参数并在 DSH 视频配置保存默认，或在命令里显式传 --duration / --resolution / --aspect',
    '  - MiniMax H3 建议 5 秒；H3 基础版分辨率 768P/2K，Max/Highspeed/Lite 为 480P/768P；Hailuo 6 秒 / 768P',
    '  - 显式提供 --duration / --resolution / --aspect 时覆盖视频配置默认与插件默认',
    '',
    '官方参数说明：',
    '  - Seedance: https://ark.volcengine.com/region:cn-beijing/docs/create-video-generation-task-api',
    '  - MiniMax: https://platform.minimax.cn/docs/api-reference/video-generation-v2-create',
    '  - MiniMax 指南: https://platform.minimax.cn/docs/guides/video-generation',
    '',
    '安全说明：',
    '  - 创建视频任务会扣费；CLI 不会自动重发可能已发出的创建请求。',
    '  - 状态查询返回 HTTP 错误、网络错误或无法解析的响应时会立即停止并记录为 query_failed。',
    '  - 查询与下载是免费操作；中断或查询失败后用 --resume <任务号> 继续，不会重新创建任务。',
    '  - 任务记录不会保存 API Key、提示词正文或图片 base64。',
    '  - 配置文件路径仍沿用生图插件的 ~/.yiai-image-gen（可用 YIAI_IMAGE_CONFIG_DIR 覆盖）。',
  ].join('\n')
}

function createIO(options = {}) {
  const out = typeof options.out === 'function'
    ? options.out
    : (text) => process.stdout.write(`${text}\n`)
  const err = typeof options.err === 'function'
    ? options.err
    : (text) => process.stderr.write(`${text}\n`)
  return { out, err }
}

function contextFromOptions(options = {}) {
  return {
    env: options.env ?? process.env,
    cwd: options.cwd ?? process.cwd(),
    homeDir: options.homeDir,
    signal: options.signal,
    io: createIO(options),
    secrets: [],
    downloadRetryDelaysMs: options.downloadRetryDelaysMs,
  }
}

function rememberSecret(ctx, value) {
  if (typeof value !== 'string' || !value) return
  if (!ctx.secrets.includes(value)) ctx.secrets.push(value)
}

function rememberEnvSecret(ctx) {
  rememberSecret(ctx, ctx.env?.YIAI_IMAGE_API_KEY)
  rememberSecret(ctx, ctx.env?.YIAI_VIDEO_API_KEY)
}

function warnInsecure(base, err) {
  if (base?.insecure) {
    err('注意: 此 YiAI 网关地址使用 HTTP，API Key 将以未加密方式在网络上传输。建议改用 HTTPS，并仅在可信网络中使用。')
  }
}

function missingCredentials(settings) {
  if (!settings.base) {
    throw new CliError('尚未配置 YiAI 网关地址。', {
      code: 'missing_base_url',
      hint: '请让用户提供自己的 YiAI 网关地址（例如 https://yiai.example.com），然后运行 --set-base-url <地址> 配置共享网关，或运行 --set-video-base-url <地址> 配置视频独立网关；也可以设置 YIAI_VIDEO_BASE_URL 或 YIAI_IMAGE_BASE_URL。',
    })
  }
  if (!settings.apiKey) {
    throw new CliError('尚未配置 YiAI API Key。', {
      code: 'missing_api_key',
      hint: '请让用户到 YiAI 控制台创建可生成视频的 API Key，并在可信对话里直接发送给你；然后运行 --set-key <KEY> 保存共享 Key，或运行 --set-video-key <KEY> 保存视频独立 Key，不要把 Key 写进项目文件。也可设置 YIAI_VIDEO_API_KEY 或 YIAI_IMAGE_API_KEY。',
    })
  }
}

async function loadSettings(ctx) {
  const settings = await loadVideoSettings({
    env: ctx.env,
    cwd: ctx.cwd,
    homeDir: ctx.homeDir,
  })
  if (settings.apiKey) rememberSecret(ctx, settings.apiKey)
  return settings
}

function describeSource(source) {
  if (source === 'environment') return '环境变量'
  if (source === 'environment-shared') return '环境变量（共享）'
  if (source === 'video-config') return '配置文件（视频独立）'
  if (source === 'shared-config' || source === 'config') return '配置文件（共享）'
  return '未配置'
}

function sanitizeMessage(message, settings) {
  return redactText(truncate(String(message ?? ''), 800), [settings?.apiKey])
}

function responseErrorMessage(response, settings) {
  return sanitizeMessage(extractErrorMessage(response.body, response.statusCode), settings)
}

function resolveJobModel(settings, parsed) {
  let model
  if (has(parsed, 'model')) {
    model = validateModelId(parsed.model)
  } else {
    model = settings.defaultModel
  }
  if (!model) {
    throw new CliError('尚未选择视频默认模型。', {
      code: 'missing_video_model',
      hint: '先运行 --list-models 获取可见模型，再运行 --choose-model <模型 ID> 保存默认模型；也可以直接在生成命令里传 --model <id>。',
    })
  }
  return model
}

function parseSeconds(raw, { name, min, max }) {
  const text = String(raw).trim()
  if (!/^\d+(?:\.\d+)?$/.test(text)) {
    throw new CliError(`${name} 必须是数字秒数。`, { code: 'invalid_arguments' })
  }
  const value = Number(text)
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new CliError(`${name} 必须在 ${min} 到 ${max} 秒之间。`, { code: 'invalid_arguments' })
  }
  return value
}

function pollTiming(parsed) {
  const pollIntervalSeconds = has(parsed, 'pollIntervalSeconds')
    ? parseSeconds(parsed.pollIntervalSeconds, {
      name: '--poll-interval-seconds',
      min: MIN_POLL_INTERVAL_SECONDS,
      max: MAX_TIMEOUT_SECONDS,
    })
    : DEFAULT_POLL_INTERVAL_SECONDS
  const maxWaitSeconds = has(parsed, 'maxWaitSeconds')
    ? parseSeconds(parsed.maxWaitSeconds, {
      name: '--max-wait-seconds',
      min: 1,
      max: MAX_TIMEOUT_SECONDS,
    })
    : DEFAULT_MAX_WAIT_SECONDS
  return {
    pollIntervalMs: Math.round(pollIntervalSeconds * 1000),
    maxWaitMs: Math.round(maxWaitSeconds * 1000),
  }
}

async function handleGetConfig(ctx) {
  const settings = await loadSettings(ctx)
  ctx.io.out(`YiAI 网关地址: ${settings.base ? settings.base.baseUrl : '未配置'}（来源：${describeSource(settings.baseSource)}）`)
  ctx.io.out(`API Key: ${settings.apiKey ? maskSecret(settings.apiKey) : '未配置'}（来源：${describeSource(settings.apiKeySource)}）`)
  ctx.io.out(`共享配置: ${settings.imageConfigPath}`)
  ctx.io.out(`视频配置: ${settings.videoConfigPath}`)
  ctx.io.out(`视频默认模型: ${settings.defaultModel || '未选择'}`)
  const savedDefaults = settings.defaultModel
    ? settings.videoGenerationDefaults?.[settings.defaultModel]
    : null
  if (savedDefaults && Object.keys(savedDefaults).length > 0) {
    const parts = []
    if (savedDefaults.duration !== undefined) parts.push(`时长 ${savedDefaults.duration} 秒`)
    if (savedDefaults.resolution !== undefined) parts.push(`分辨率 ${savedDefaults.resolution}`)
    if (savedDefaults.aspect !== undefined) parts.push(`比例 ${savedDefaults.aspect}`)
    ctx.io.out(`视频默认参数（来自视频配置）: ${parts.join(' / ')}`)
  } else if (settings.defaultModel) {
    ctx.io.out('视频默认参数: 未保存（DSH 可在“视频配置”中设置；其他智能体生成前需确认模型必填参数）')
  }
  if (!settings.base) ctx.io.out('提示: 使用 --set-base-url <url> 配置共享网关地址，或使用 --set-video-base-url <url> 配置视频独立网关地址。')
  if (!settings.apiKey) ctx.io.out('提示: 使用 --set-key <key> 配置共享 API Key，或使用 --set-video-key <key> 配置视频独立 API Key。')
  if (!settings.defaultModel) ctx.io.out('提示: 使用 --list-models 查看候选，再使用 --choose-model <模型 ID> 选择视频默认模型。')
  return 0
}

async function handleConfigPath(ctx) {
  const settings = await loadSettings(ctx)
  const dirs = jobDirectoryCandidates(ctx)
  ctx.io.out(`共享配置: ${settings.imageConfigPath}`)
  ctx.io.out(`视频配置: ${settings.videoConfigPath}`)
  ctx.io.out(`视频任务记录目录候选: ${dirs.join(' 或 ')}`)
  return 0
}

async function handleSetBaseUrl(ctx, raw) {
  const normalized = await setBaseUrl(ctx, raw)
  const settings = await loadSettings(ctx)
  ctx.io.out(`YiAI 网关地址已保存: ${normalized}`)
  ctx.io.out(`共享配置: ${settings.imageConfigPath}`)
  warnInsecure(settings.base, ctx.io.err)
  return 0
}

async function handleSetKey(ctx, raw) {
  rememberSecret(ctx, raw)
  const saved = await setApiKey(ctx, raw)
  rememberSecret(ctx, saved)
  const settings = await loadSettings(ctx)
  ctx.io.out(`YiAI API Key 已保存: ${maskSecret(saved)}`)
  ctx.io.out(`共享配置: ${settings.imageConfigPath}`)
  return 0
}

async function handleSetVideoBaseUrl(ctx, raw) {
  const normalized = await setVideoBaseUrl(ctx, raw)
  const settings = await loadSettings(ctx)
  ctx.io.out(`视频独立 YiAI 网关地址已保存: ${normalized}`)
  ctx.io.out(`视频配置: ${settings.videoConfigPath}`)
  warnInsecure(settings.base, ctx.io.err)
  return 0
}

async function handleSetVideoKey(ctx, raw) {
  rememberSecret(ctx, raw)
  const saved = await setVideoApiKey(ctx, raw)
  rememberSecret(ctx, saved)
  const settings = await loadSettings(ctx)
  ctx.io.out(`视频独立 YiAI API Key 已保存: ${maskSecret(saved)}`)
  ctx.io.out(`视频配置: ${settings.videoConfigPath}`)
  return 0
}

async function handleClearVideoCredentials(ctx) {
  await clearVideoCredentials(ctx)
  const settings = await loadSettings(ctx)
  ctx.io.out('已清除视频独立网关地址和 API Key；之后视频会回退到共享配置。')
  ctx.io.out(`视频配置: ${settings.videoConfigPath}`)
  return 0
}

function formatVideoCandidates(candidates, defaultModel) {
  const lines = []
  const groups = new Map()
  for (const candidate of candidates) {
    if (!groups.has(candidate.providerLabel)) groups.set(candidate.providerLabel, [])
    groups.get(candidate.providerLabel).push(candidate)
  }
  for (const [label, items] of groups) {
    lines.push(`${label}:`)
    for (const item of items) {
      lines.push(`- ${item.id}${item.id === defaultModel ? '（当前默认）' : ''}`)
    }
  }
  return lines
}

async function loadModelCandidates(ctx) {
  const settings = await loadSettings(ctx)
  missingCredentials(settings)
  warnInsecure(settings.base, ctx.io.err)
  const models = await fetchVisibleModels(settings, { signal: ctx.signal, env: ctx.env })
  return { settings, models, candidates: videoModelCandidates(models) }
}

function printModelList(ctx, { settings, models, candidates }) {
  ctx.io.out(`YiAI: ${settings.base.baseUrl}`)
  ctx.io.out(`Total models: ${models.length}; visible video candidates: ${candidates.length}`)
  if (candidates.length === 0) {
    ctx.io.out('没有从 /v1/models 返回已知的 Seedance / MiniMax / HappyHorse 视频模型。模型列表只表示可见性；请检查分组、模型白名单和上游配置。')
    return
  }
  for (const line of formatVideoCandidates(candidates, settings.defaultModel)) {
    ctx.io.out(line)
  }
  if (settings.defaultModel && !candidates.some((item) => item.id === settings.defaultModel)) {
    ctx.io.out(`当前视频默认模型 ${settings.defaultModel} 不在本次可见候选中；仍可在请求中显式传 --model 或重新选择。`)
  }
  ctx.io.out('提示: 可见不代表分组已开启视频生成，也不代表模型支持所有可选参数；以实际请求返回为准。')
}

async function handleListModels(ctx) {
  printModelList(ctx, await loadModelCandidates(ctx))
  return 0
}

async function handleChooseModel(ctx, chosen) {
  if (chosen === null || chosen === undefined) {
    printModelList(ctx, await loadModelCandidates(ctx))
    ctx.io.out('请选择一个模型 ID，然后重新运行 --choose-model <模型 ID> 保存为视频默认模型。')
    return 0
  }
  const { candidates } = await loadModelCandidates(ctx)
  const id = String(chosen).trim()
  if (!candidates.some((item) => item.id === id)) {
    throw new CliError(`模型 "${id}" 不在当前可见的视频候选列表中。`, {
      code: 'model_not_found',
      hint: '要从列表选择，请使用 --list-models；自定义模型名可以使用 --set-model <id>，但生成前要确保 provider 可从模型名识别或显式传 --provider。',
    })
  }
  const saved = await setVideoDefaultModel(ctx, id)
  ctx.io.out(`视频默认模型已保存: ${saved}`)
  return 0
}

async function handleSetModel(ctx, raw) {
  const saved = await setVideoDefaultModel(ctx, raw)
  ctx.io.out(`视频默认模型已保存: ${saved}`)
  ctx.io.out('提示: --set-model 不校验模型列表；请确保模型名属于 Seedance / MiniMax / HappyHorse，或在生成时用 --provider 指定协议。')
  return 0
}

function formatJobRecord(record, { filePath }) {
  const lines = [
    `Job: ${record.job_id}`,
    `Task record: ${filePath}`,
    `Provider: ${record.provider_label || record.provider}（${record.provider}）`,
    `Model: ${record.model}`,
    `任务状态: ${videoJobStatusText(record)}`,
  ]
  if (record.http_status) lines.push(`HTTP 状态: ${record.http_status}`)
  if (record.provider_task_id) lines.push(`Provider task ID: ${record.provider_task_id}`)
  if (record.last_remote_status) lines.push(`最近远端状态: ${record.last_remote_status}`)
  if (record.request) {
    const req = record.request
    const parts = []
    if (req.duration !== undefined && req.duration !== null) parts.push(`duration=${req.duration}`)
    if (req.resolution) parts.push(`resolution=${req.resolution}`)
    if (req.aspect) parts.push(`aspect=${req.aspect}`)
    if (req.prompt_present) parts.push('prompt=已提供')
    if (req.input) {
      parts.push(`首帧=${req.input.first_frame || 0}`, `尾帧=${req.input.last_frame || 0}`, `参考图=${req.input.reference_image || 0}`)
    }
    if (parts.length > 0) lines.push(`请求: ${parts.join('，')}`)
  }
  if (record.result?.saved_file) lines.push(`视频文件: ${record.result.saved_file}`)
  if (record.result?.url && !record.result?.saved_file) lines.push('视频链接: 已生成，尚未下载')
  if (record.error) lines.push(`错误: ${truncate(record.error, 600)}`)
  lines.push(`创建: ${record.created_at}；更新: ${record.updated_at}`)
  if (
    record.provider_task_id &&
    ['accepted', 'running', 'query_failed', 'succeeded', 'download_failed', 'sending'].includes(record.status)
  ) {
    lines.push(`继续查询: --resume ${record.job_id}`)
  }
  return lines.join('\n')
}

async function handleJobStatus(ctx, jobId) {
  const directories = jobDirectoryCandidates(ctx)
  if (jobId !== null && jobId !== undefined) {
    const recordPath = await findVideoJobFile(jobId, directories)
    if (!recordPath) {
      throw new CliError(`未找到视频任务记录：${jobId}`, { code: 'job_not_found' })
    }
    const record = await readVideoJobFile(recordPath)
    ctx.io.out(formatJobRecord(record, { filePath: recordPath }))
    return 0
  }
  const files = await listVideoJobFiles(directories)
  if (files.length === 0) {
    ctx.io.out('没有找到视频任务记录。')
    return 0
  }
  ctx.io.out('最近的视频任务：')
  let shown = 0
  for (const entry of files) {
    let record
    try {
      record = await readVideoJobFile(entry.filePath)
    } catch (error) {
      ctx.io.err(`跳过无效任务记录 ${entry.filePath}：${truncate(error.message, 200)}`)
      continue
    }
    if (shown >= 20) break
    ctx.io.out(`- ${record.job_id} | ${record.updated_at} | ${record.provider_label || record.provider} | ${record.model} | ${videoJobStatusText(record)}`)
    ctx.io.out(`  ${entry.filePath}`)
    shown += 1
  }
  if (files.length > 20) ctx.io.out(`只显示最近 20 条；共找到 ${files.length} 个任务记录。`)
  return 0
}

function previewBody(body) {
  return JSON.stringify(body, (key, value) => {
    if (typeof value === 'string') {
      if (value.startsWith('data:image/')) return '<本地图片 base64 已省略>'
      if (value.startsWith('data:video/')) return '<内联视频数据已省略>'
    }
    return value
  }, 2)
}

function inputSummary(media) {
  const summary = { first_frame: 0, last_frame: 0, reference_image: 0 }
  for (const item of media) {
    if (item.role === 'first_frame') summary.first_frame += 1
    else if (item.role === 'last_frame') summary.last_frame += 1
    else if (item.role === 'reference_image') summary.reference_image += 1
  }
  return summary
}

async function buildGenerationContext(ctx, parsed) {
  const settings = await loadSettings(ctx)
  const model = resolveJobModel(settings, parsed)
  const provider = resolveProvider(model, parsed.provider)
  const media = await loadVideoMedia({
    firstFrame: parsed.firstFrame,
    lastFrame: parsed.lastFrame,
    referenceImages: parsed.referenceImage || [],
    cwd: ctx.cwd,
  })
  const prompt = parsed.prompt === undefined ? '' : String(parsed.prompt).trim()
  const modelDefaults = settings.videoGenerationDefaults?.[model]
  const plan = buildProviderRequest({
    provider,
    model,
    prompt,
    duration: parsed.duration,
    resolution: parsed.resolution,
    aspect: parsed.aspect,
    media,
    modelDefaults,
  })
  return { settings, model, provider, media, prompt, plan }
}

function printDryRun(ctx, context) {
  const { settings, model, plan } = context
  const endpoint = settings.base
    ? nativeUrl(settings.base, plan.path)
    : `<YIAI_BASE_URL>/${plan.path}`
  ctx.io.out('Dry run：未发起网络请求，也不需要 API Key。')
  ctx.io.out(`Provider: ${plan.provider.label}`)
  ctx.io.out(`Model: ${model}`)
  ctx.io.out(`Create endpoint: ${endpoint}`)
  ctx.io.out(`Effective parameters: duration=${plan.effective.duration}，resolution=${plan.effective.resolution}，aspect=${plan.effective.aspect || '未指定'}`)
  const sourceLabel = { flag: '命令行', config: '视频配置默认', default: '插件默认', rule: '按官方规则' }
  const sourceText = Object.entries(plan.sources || {})
    .map(([key, source]) => `${key}=${sourceLabel[source] || source}`)
    .join('，')
  if (sourceText) ctx.io.out(`参数来源: ${sourceText}`)
  ctx.io.out(`未指定时的插件默认值: ${providerDefaultSummary(plan.provider.id, model)}`)
  if (plan.modelSpec?.requiredForRequest?.length) {
    ctx.io.out(`模型必填项: ${plan.modelSpec.requiredForRequest.join('、')}`)
  }
  if (plan.modelSpec?.docs?.url) ctx.io.out(`官方参数说明: ${plan.modelSpec.docs.url}`)
  const headerNote = plan.provider.id === 'happyhorse'
    ? 'Authorization: Bearer <已省略>，Content-Type: application/json，X-DashScope-Async: enable'
    : 'Authorization: Bearer <已省略>，Content-Type: application/json'
  ctx.io.out(`Headers: ${headerNote}`)
  ctx.io.out('请求体：')
  ctx.io.out(previewBody(plan.body))
}

function resolveResultUrl(rawUrl, base) {
  if (/^data:/i.test(rawUrl)) return rawUrl
  if (/^https?:\/\//i.test(rawUrl)) return rawUrl
  return new URL(rawUrl, base.baseUrl).toString()
}

function resultUrlForStorage(url) {
  return /^data:/i.test(url) ? null : url
}

async function waitAndDownload(ctx, { jobStore, settings, jobId, pollIntervalMs, maxWaitMs }) {
  const deadline = Date.now() + maxWaitMs
  const providerInfo = PROVIDERS[jobStore.record.provider]
  const taskId = jobStore.record.provider_task_id
  if (!providerInfo) {
    throw new CliError(`任务记录中的 provider 无效：${jobStore.record.provider}`, {
      code: 'invalid_job_record',
    })
  }
  if (!taskId) {
    throw new CliError('任务记录缺少 provider task ID，无法查询。', {
      code: 'missing_video_task_id',
      hint: '不要重新提交；请先确认原始创建请求是否已被网关受理。',
    })
  }
  let lastPrintedStatus = null

  const timeoutOrAbort = async (message) => {
    await jobStore.update((next) => {
      next.error = message
    })
    ctx.io.err(`错误: ${message}`)
    ctx.io.out(`任务可能仍在运行。Job: ${jobId}；使用 --resume ${jobId} 继续查询并下载；不要重新提交。`)
    return 1
  }

  const queryFailed = async (message) => {
    const clean = sanitizeMessage(message, settings)
    await jobStore.update((next) => {
      next.status = 'query_failed'
      next.error = clean
    })
    ctx.io.err(`错误: ${clean}`)
    ctx.io.out(`本次查询已停止，任务记录已更新：${jobStore.filePath}`)
    ctx.io.out(`Job: ${jobId}；Provider task: ${taskId}。稍后用 --resume ${jobId} 继续查询已有任务；不会重新创建任务。`)
    return 1
  }

  while (true) {
    if (ctx.signal?.aborted) {
      return timeoutOrAbort('视频查询已被本地中断。')
    }
    if (Date.now() >= deadline) {
      return timeoutOrAbort(
        `等待视频任务超时（${Math.round(maxWaitMs / 1000)} 秒）。`,
      )
    }

    let response
    try {
      response = await requestBuffer(nativeUrl(settings.base, providerInfo.statusPath(taskId)), {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${settings.apiKey}`,
          Accept: 'application/json',
        },
        timeoutMs: STATUS_TIMEOUT_MS,
        signal: ctx.signal,
        env: ctx.env,
      })
    } catch (error) {
      if (ctx.signal?.aborted || error?.code === 'ABORT_ERR') {
        return timeoutOrAbort('视频查询已被本地中断。')
      }
      return queryFailed(`查询视频状态失败：${error?.message || '网络请求失败。'}`)
    }

    if (response.statusCode < 200 || response.statusCode >= 300) {
      return queryFailed(
        `查询视频状态返回 HTTP ${response.statusCode}：${responseErrorMessage(response, settings)}`,
      )
    }

    let remote
    try {
      const payload = JSON.parse(response.body.toString('utf8'))
      remote = parseTaskState(providerInfo.id, payload)
    } catch (error) {
      return queryFailed(`视频状态响应无法解析：${error?.message || '响应格式不符合预期。'}`)
    }

    if (remote.state === 'failed') {
      const message = sanitizeMessage(remote.error || '视频任务失败。', settings)
      await jobStore.update((next) => {
        next.status = 'failed'
        next.last_remote_status = remote.remoteStatus
        next.error = message
        next.completed_at = new Date().toISOString()
      })
      ctx.io.err(`错误: 视频任务失败：${message}`)
      return 1
    }

    if (remote.state === 'pending') {
      await jobStore.update((next) => {
        next.status = 'running'
        next.last_remote_status = remote.remoteStatus
        next.error = remote.error ? sanitizeMessage(remote.error, settings) : null
      })
      if (lastPrintedStatus !== remote.remoteStatus) {
        ctx.io.out(`任务状态: ${remote.remoteStatus}（继续查询中）`)
        lastPrintedStatus = remote.remoteStatus
      }
      const remaining = deadline - Date.now()
      if (remaining <= 0) {
        return timeoutOrAbort(
          `等待视频任务超时（${Math.round(maxWaitMs / 1000)} 秒）。`,
        )
      }
      try {
        await sleep(Math.min(pollIntervalMs, remaining), ctx.signal)
      } catch {
        return timeoutOrAbort('视频查询已被本地中断。')
      }
      continue
    }

    if (remote.state === 'succeeded') {
      let videoUrl
      try {
        videoUrl = resolveResultUrl(remote.videoUrl, settings.base)
      } catch (error) {
        const message = sanitizeMessage(`视频结果地址无效：${error.message}`, settings)
        await jobStore.update((next) => {
          next.status = 'download_failed'
          next.error = message
        })
        ctx.io.err(`错误: ${message}`)
        ctx.io.out(`Job: ${jobId}；视频任务已完成但结果地址不可用。`)
        return 1
      }
      const storedUrl = resultUrlForStorage(videoUrl)
      await jobStore.update((next) => {
        next.status = 'succeeded'
        next.last_remote_status = remote.remoteStatus
        next.error = null
        next.result = { ...(next.result || {}), url: storedUrl, inline_video: storedUrl === null }
      })
      ctx.io.out('视频任务已完成，开始下载。')
      try {
        const downloaded = await downloadVideoWithRetries(videoUrl, {
          signal: ctx.signal,
          retryDelaysMs: ctx.downloadRetryDelaysMs,
          env: ctx.env,
        })
        const outputDir = jobStore.record.output_dir
        if (!outputDir) {
          throw new CliError('任务记录缺少输出目录，无法保存视频。', { code: 'missing_output_dir' })
        }
        const saved = await writeVideoFile(
          outputDir,
          newVideoBasename(jobStore.record.job_id),
          downloaded.buffer,
          downloaded.ext,
        )
        await jobStore.update((next) => {
          next.status = 'downloaded'
          next.error = null
          next.completed_at = new Date().toISOString()
          next.result = {
            ...(next.result || {}),
            url: storedUrl,
            inline_video: storedUrl === null,
            saved_file: saved,
            bytes: downloaded.buffer.length,
            mime: downloaded.mime,
            downloaded_at: new Date().toISOString(),
          }
        })
        ctx.io.out(`视频已保存: ${saved}`)
        return 0
      } catch (error) {
        const message = sanitizeMessage(error?.message || '视频下载或保存失败。', settings)
        await jobStore.update((next) => {
          next.status = 'download_failed'
          next.error = message
        })
        ctx.io.err(`错误: 视频已生成，但下载或保存失败：${message}`)
        ctx.io.out(`Job: ${jobId}；使用 --resume ${jobId} 重试查询和下载；不要重新创建任务。`)
        return 1
      }
    }

    throw new CliError(`未处理的视频状态：${remote.state}`, { code: 'invalid_video_status' })
  }
}

async function handleGenerate(ctx, parsed) {
  const timing = pollTiming(parsed)
  const generation = await buildGenerationContext(ctx, parsed)

  if (parsed.dryRun) {
    printDryRun(ctx, generation)
    return 0
  }

  missingCredentials(generation.settings)
  warnInsecure(generation.settings.base, ctx.io.err)

  const output = await resolveOutputDirectory({
    explicit: parsed.outputDir,
    cwd: ctx.cwd,
    homeDir: ctx.homeDir,
  })
  const jobsDir = await resolveJobsDirectory(ctx)
  if (output.fallback) {
    ctx.io.err(`注意: 默认视频输出目录不可写，已改用当前工作目录下的 ${output.dir}。`)
  }
  if (jobsDir.fallback) {
    ctx.io.err(`注意: 默认任务记录目录不可写，已改用当前工作目录下的 ${jobsDir.dir}。`)
  }

  const jobId = newJobId()
  const record = createVideoJobRecord({
    jobId,
    provider: generation.provider.id,
    providerLabel: generation.provider.label,
    model: generation.model,
    endpoint: generation.plan.path,
    outputDir: output.dir,
    request: {
      prompt_present: Boolean(generation.prompt),
      prompt_length: generation.prompt.length,
      input: inputSummary(generation.media),
      duration: generation.plan.effective.duration,
      resolution: generation.plan.effective.resolution,
      aspect: generation.plan.effective.aspect,
    },
  })
  const recordPath = jobFilePath(jobsDir.dir, jobId)
  const store = await VideoJobStore.create(recordPath, record)
  ctx.io.out(`Job: ${jobId}`)
  ctx.io.out(`Task record: ${recordPath}`)
  ctx.io.out(`Output directory: ${output.dir}`)

  const createHeaders = {
    Authorization: `Bearer ${generation.settings.apiKey}`,
    Accept: 'application/json',
    'Content-Type': 'application/json',
  }
  if (generation.provider.id === 'happyhorse') createHeaders['X-DashScope-Async'] = 'enable'

  let response
  try {
    response = await requestBuffer(nativeUrl(generation.settings.base, generation.plan.path), {
      method: 'POST',
      headers: createHeaders,
      body: JSON.stringify(generation.plan.body),
      timeoutMs: CREATE_TIMEOUT_MS,
      signal: ctx.signal,
      env: ctx.env,
    })
  } catch (error) {
    const mayHaveBeenSent = error instanceof HttpError ? error.mayHaveBeenSent : true
    const message = sanitizeMessage(error?.message || '视频创建请求失败。', generation.settings)
    const status = mayHaveBeenSent ? 'unknown' : 'not-sent'
    await store.update((next) => {
      next.status = status
      next.error = message
      if (!mayHaveBeenSent) next.completed_at = new Date().toISOString()
    })
    throw new CliError(`视频创建请求失败：${message}`, {
      code: mayHaveBeenSent ? 'video_create_ambiguous' : 'video_create_not_sent',
      noAutoRetry: mayHaveBeenSent,
      hint: mayHaveBeenSent
        ? `请求可能已经发出。任务记录：${recordPath}。先用 --job-status 查看；不要自动重新提交，缺少 task ID 时需确认网关是否受理。`
        : `请求未发出（不会扣费）。任务记录：${recordPath}。检查网络或代理后可重新提交。`,
    })
  }

  if (response.statusCode < 200 || response.statusCode >= 300) {
    const message = responseErrorMessage(response, generation.settings)
    const terminal = response.statusCode >= 400 && response.statusCode < 500 && response.statusCode !== 408 && response.statusCode !== 429
    await store.update((next) => {
      next.status = terminal ? 'rejected' : 'unknown'
      next.http_status = response.statusCode
      next.error = message
      if (terminal) next.completed_at = new Date().toISOString()
    })
    throw new CliError(`视频创建返回 HTTP ${response.statusCode}：${message}`, {
      code: terminal ? 'video_create_rejected' : 'video_create_ambiguous',
      noAutoRetry: !terminal,
      hint: terminal
        ? `任务记录：${recordPath}。修正参数后需要手动重新提交。`
        : `请求可能已经被网关受理。任务记录：${recordPath}。先用 --job-status 查看；不要自动重新提交。`,
    })
  }

  let payload
  try {
    payload = JSON.parse(response.body.toString('utf8'))
  } catch {
    const message = '视频创建响应不是有效 JSON。'
    await store.update((next) => {
      next.status = 'unknown'
      next.http_status = response.statusCode
      next.error = message
    })
    throw new CliError(message, {
      code: 'video_create_ambiguous',
      noAutoRetry: true,
      hint: `任务可能已经创建。任务记录：${recordPath}。先用 --job-status 查看；不要自动重新提交。`,
    })
  }

  let taskId
  try {
    taskId = parseCreateTaskId(generation.provider.id, payload)
  } catch (error) {
    const message = sanitizeMessage(error?.message || '视频创建响应缺少任务 ID。', generation.settings)
    await store.update((next) => {
      next.status = 'unknown'
      next.http_status = response.statusCode
      next.error = message
    })
    throw new CliError(message, {
      code: 'video_create_ambiguous',
      noAutoRetry: true,
      hint: `任务可能已经创建。任务记录：${recordPath}。先用 --job-status 查看；不要自动重新提交。`,
    })
  }

  await store.update((next) => {
    next.status = 'accepted'
    next.http_status = response.statusCode
    next.provider_task_id = taskId
    next.error = null
  })
  ctx.io.out(`Provider task: ${taskId}`)

  if (parsed.submitOnly) {
    ctx.io.out('已提交视频任务，尚未完成。')
    ctx.io.out(`稍后运行 --resume ${jobId} 继续查询并下载；不要重复提交。`)
    return 0
  }

  return await waitAndDownload(ctx, {
    jobStore: store,
    settings: generation.settings,
    jobId,
    pollIntervalMs: timing.pollIntervalMs,
    maxWaitMs: timing.maxWaitMs,
  })
}

async function handleResume(ctx, parsed, jobId) {
  const settings = await loadSettings(ctx)
  missingCredentials(settings)
  warnInsecure(settings.base, ctx.io.err)
  const directories = jobDirectoryCandidates(ctx)
  const recordPath = await findVideoJobFile(jobId, directories)
  if (!recordPath) {
    throw new CliError(`未找到视频任务记录：${jobId}`, { code: 'job_not_found' })
  }
  const record = await readVideoJobFile(recordPath)
  const store = VideoJobStore.fromFile(recordPath, record)
  ctx.io.out(`Job: ${record.job_id}`)
  ctx.io.out(`Task record: ${recordPath}`)
  ctx.io.out(`Provider: ${record.provider_label || record.provider}`)
  ctx.io.out(`Model: ${record.model}`)

  if (record.status === 'downloaded') {
    if (record.result?.saved_file) ctx.io.out(`视频已下载: ${record.result.saved_file}`)
    else ctx.io.out('任务已下载。')
    return 0
  }
  if (['rejected', 'failed', 'not-sent'].includes(record.status)) {
    ctx.io.err(`错误: 任务状态为 ${record.status}，不能查询结果：${truncate(record.error || '', 400)}`)
    return 1
  }
  if (!record.provider_task_id) {
    throw new CliError('任务记录缺少 provider task ID，不能恢复查询。', {
      code: 'missing_video_task_id',
      hint: '不要重新提交。请先确认创建请求是否已被网关受理；如果请求未发出，可以手动重新提交。',
    })
  }
  if (!['accepted', 'running', 'succeeded', 'download_failed', 'sending'].includes(record.status)) {
    ctx.io.out(`任务状态: ${videoJobStatusText(record)}`)
  }
  const timing = pollTiming(parsed)
  return await waitAndDownload(ctx, {
    jobStore: store,
    settings,
    jobId: record.job_id,
    pollIntervalMs: timing.pollIntervalMs,
    maxWaitMs: timing.maxWaitMs,
  })
}

function hasGenerationInput(parsed) {
  return has(parsed, 'prompt') ||
    has(parsed, 'firstFrame') ||
    has(parsed, 'lastFrame') ||
    has(parsed, 'referenceImage')
}

export async function runCli(argv, options = {}) {
  const ctx = contextFromOptions(options)
  rememberEnvSecret(ctx)
  try {
    if (!Array.isArray(argv)) throw new CliError('参数列表无效。', { code: 'invalid_arguments' })
    const parsed = parseArgs(argv)
    if (has(parsed, 'setKey')) rememberSecret(ctx, parsed.setKey)
    if (has(parsed, 'setVideoApiKey')) rememberSecret(ctx, parsed.setVideoApiKey)
    if (parsed.help) {
      ctx.io.out(buildHelp())
      return 0
    }
    if (parsed.version) {
      ctx.io.out(`${PLUGIN_NAME} ${VERSION}`)
      return 0
    }

    const actions = ACTION_KEYS.filter((key) => has(parsed, key))
    if (actions.length > 1) {
      throw new CliError('一次只能运行一个配置、查询或恢复操作。', { code: 'conflicting_actions' })
    }
    if (actions.length === 1) {
      const stray = GENERATION_KEYS.filter((key) => has(parsed, key))
      if (stray.length > 0) {
        throw new CliError('配置、查询或恢复操作不能与生成参数同时使用。', { code: 'conflicting_actions' })
      }
      const action = actions[0]
      let code
      if (action === 'getConfig') code = await handleGetConfig(ctx)
      else if (action === 'configPath') code = await handleConfigPath(ctx)
      else if (action === 'setBaseUrl') code = await handleSetBaseUrl(ctx, parsed.setBaseUrl)
      else if (action === 'setKey') code = await handleSetKey(ctx, parsed.setKey)
      else if (action === 'setVideoBaseUrl') code = await handleSetVideoBaseUrl(ctx, parsed.setVideoBaseUrl)
      else if (action === 'setVideoApiKey') code = await handleSetVideoKey(ctx, parsed.setVideoApiKey)
      else if (action === 'clearVideoCredentials') code = await handleClearVideoCredentials(ctx)
      else if (action === 'setModel') code = await handleSetModel(ctx, parsed.setModel)
      else if (action === 'chooseModel') code = await handleChooseModel(ctx, parsed.chooseModel)
      else if (action === 'listModels') code = await handleListModels(ctx)
      else if (action === 'jobStatus') code = await handleJobStatus(ctx, parsed.jobStatus)
      else if (action === 'resume') code = await handleResume(ctx, parsed, parsed.resume)
      else throw new CliError(`未实现的操作：${action}`, { code: 'unsupported_action' })
      if (ctx.signal?.aborted && code !== 0) return 130
      return code
    }

    if (!hasGenerationInput(parsed)) {
      throw new CliError('缺少命令。请提供 --prompt 或图片输入（--first-frame / --last-frame / --reference-image），或运行 --help 查看其他命令。', {
        code: 'missing_command',
      })
    }
    const code = await handleGenerate(ctx, parsed)
    if (ctx.signal?.aborted && code !== 0) return 130
    return code
  } catch (error) {
    if (error instanceof CliError) {
      ctx.io.err(`错误: ${redactText(error.message, ctx.secrets)}`)
      if (error.hint) ctx.io.err(`提示: ${redactText(error.hint, ctx.secrets)}`)
      if (error.noAutoRetry) {
        ctx.io.err('[NO-AUTO-RETRY] 不要自动重新提交或原样重试可能已发出的创建请求。')
      }
      if (ctx.signal?.aborted) return 130
      return error.exitCode || 1
    }
    ctx.io.err(`内部错误: ${truncate(redactText(error?.message || String(error), ctx.secrets), 700)}`)
    if (ctx.signal?.aborted) return 130
    return 2
  }
}
