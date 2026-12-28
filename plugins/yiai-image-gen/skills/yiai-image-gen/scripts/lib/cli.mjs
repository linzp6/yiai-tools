import fs from 'node:fs/promises'
import {
  MAX_CONCURRENCY,
  PLUGIN_NAME,
  VERSION,
} from './constants.mjs'
import {
  clearImageCredentials,
  configPath,
  jobDirectoryCandidates,
  loadConfig,
  resolveJobsDirectory,
  resolveOutputDirectory,
  resolveSettings,
  setApiKey,
  setBaseUrl,
  setDefaultModel,
  setImageApiKey,
  setImageBaseUrl,
} from './config.mjs'
import {
  downloadImageWithRetries,
  readPendingDownload,
  writeImageFile,
} from './images.mjs'
import {
  findJobFile,
  formatJobStatus,
  listJobFiles,
  readJobFile,
  summarizeJob,
  updateJobAfterDownload,
} from './jobs.mjs'
import { fetchVisibleModels } from './models.mjs'
import {
  createPlan,
  previewRequest,
} from './plan.mjs'
import { applyGenerationDefaults } from './preferences.mjs'
import {
  availableProfileIds,
  imageModelCandidates,
  resolveProfile,
  validateProfilesData,
} from './profiles.mjs'
import { runPaidPlan } from './runner.mjs'
import { normalizeBaseUrl } from './url.mjs'
import {
  CliError,
  describeFsError,
  ensureWritableDir,
  maskSecret,
  redactText,
  truncate,
} from './util.mjs'
const OPTION_SPECS = {
  '--help': { type: 'flag', key: 'help' },
  '--version': { type: 'flag', key: 'version' },
  '--self-test': { type: 'flag', key: 'selfTest' },
  '--get-config': { type: 'flag', key: 'getConfig' },
  '--config-path': { type: 'flag', key: 'configPath' },
  '--set-base-url': { type: 'value', key: 'setBaseUrl' },
  '--set-key': { type: 'value', key: 'setKey' },
  '--set-image-base-url': { type: 'value', key: 'setImageBaseUrl' },
  '--set-image-key': { type: 'value', key: 'setImageApiKey' },
  '--clear-image-credentials': { type: 'flag', key: 'clearImageCredentials' },
  '--set-model': { type: 'value', key: 'setModel' },
  '--choose-model': { type: 'optionalValue', key: 'chooseModel' },
  '--list-models': { type: 'flag', key: 'listModels' },
  '--job-status': { type: 'optionalValue', key: 'jobStatus' },
  '--retry-download': { type: 'value', key: 'retryDownload' },
  '--dry-run': { type: 'flag', key: 'dryRun' },
  '--edit': { type: 'flag', key: 'edit' },
  '--prompt': { type: 'value', key: 'prompt' },
  '--batch-inline': { type: 'batch', key: 'batchInline' },
  '--image': { type: 'value', key: 'images', repeatable: true },
  '--mask': { type: 'value', key: 'mask' },
  '--markup': { type: 'value', key: 'markup' },
  '--model': { type: 'value', key: 'model' },
  '--profile': { type: 'value', key: 'profile' },
  '--aspect': { type: 'value', key: 'aspect' },
  '--resolution': { type: 'value', key: 'resolution' },
  '--size': { type: 'value', key: 'size' },
  '--quality': { type: 'value', key: 'quality' },
  '--background': { type: 'value', key: 'background' },
  '--output-format': { type: 'value', key: 'outputFormat' },
  '--output-dir': { type: 'value', key: 'outputDir' },
  '--count': { type: 'value', key: 'count' },
  '--concurrency': { type: 'value', key: 'concurrency' },
  '--timeout-seconds': { type: 'value', key: 'timeoutSeconds' },
}

const ACTION_KEYS = [
  'selfTest',
  'getConfig',
  'configPath',
  'setBaseUrl',
  'setKey',
  'setImageBaseUrl',
  'setImageApiKey',
  'clearImageCredentials',
  'setModel',
  'chooseModel',
  'listModels',
  'jobStatus',
  'retryDownload',
]

const GENERATION_KEYS = [
  'dryRun',
  'edit',
  'prompt',
  'batchInline',
  'images',
  'mask',
  'markup',
  'model',
  'profile',
  'aspect',
  'resolution',
  'size',
  'quality',
  'background',
  'outputFormat',
  'outputDir',
  'count',
  'concurrency',
  'timeoutSeconds',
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

    if (spec.type === 'batch') {
      if (has(parsed, key)) throw new CliError(`${name} 只能出现一次。`, { code: 'invalid_arguments' })
      const prompts = []
      if (inline !== null) {
        if (inline !== '') prompts.push(inline)
      }
      while (argv[index + 1] !== undefined && !argv[index + 1].startsWith('--')) {
        prompts.push(argv[index + 1])
        index += 1
      }
      if (prompts.length === 0) {
        throw new CliError(`${name} 至少需要一个提示词。`, { code: 'invalid_arguments' })
      }
      parsed[key] = prompts
      continue
    }
  }
  return parsed
}

function buildHelp() {
  return [
    `${PLUGIN_NAME} ${VERSION} — 通过自托管 YiAI 网关生成和修改图片`,
    '',
    '用法：',
    '  node generate.mjs --set-base-url <YOUR_YIAI_GATEWAY>',
    '  node generate.mjs --set-key <YOUR_YIAI_API_KEY>',
    '  node generate.mjs --list-models',
    '  node generate.mjs --prompt "一只坐在窗边的橘猫" --aspect 16:9 --resolution 2K',
    '  node generate.mjs --edit --image ./cat.png --prompt "改成水彩画风格"',
    '',
    '配置：',
    '  --set-base-url <url>       保存共享 YiAI 网关根地址（不要带 /v1/images 等路径）',
    '  --set-key <key>            保存共享 YiAI API Key',
    '  --set-image-base-url <url> 保存生图独立网关根地址（优先于共享网关地址）',
    '  --set-image-key <key>      保存生图独立 API Key（优先于共享 Key）',
    '  --clear-image-credentials  清除生图独立地址和 Key，回退到共享配置',
    '  --set-model <id>           直接设置默认模型（不校验模型列表）',
    '  --choose-model [编号|ID]   拉取模型列表并选择默认图片模型；不带值时只显示列表',
    '  --get-config               显示配置（Key 只显示脱敏结果）',
    '  --config-path              显示配置文件路径',
    '',
    '查询：',
    '  --list-models              免费列出 /v1/models 中可见的图片模型',
    '  --dry-run                  不联网、不需要 Key，只打印请求预览',
    '  --self-test                离线检查内置档位和基础能力',
    '  --job-status [ID]          查看最近任务或指定任务（不联网、不重发）',
    '  --retry-download <file>    只重新下载已生成图片，不发起新的生图请求',
    '',
    '生图 / 改图：',
    '  --prompt <text>            提示词（必填）',
    '  --model <id>               指定模型，不自动替换用户点名的模型',
    '  --profile <id>             显式档位：auto、gpt-image、grok、generic',
    '  --aspect <ratio>           比例；GPT Image 和 Grok Imagine 支持',
    '  --resolution <1K|2K|4K>    分辨率；GPT Image 与 Grok 的可用值见档位',
    '  --size <WxH|1K-4K|auto>    显式尺寸；不能与 --aspect / --resolution 同时使用',
    '  --quality / --background / --output-format',
    '                             显式透传公共字段，校验范围随档位而定',
    '  --edit --image <path|url>  改图；--image 可重复多次',
    '  --mask <PNG>               局部改图遮罩；与第一张本地 --image 同尺寸，透明处可修改',
    '  --markup <PNG>             GPT Image 2.6 标注图层；与第一张本地 --image 同尺寸',
    '  --output-dir <dir>         保存目录',
    '  --count <N>                同一需求重复 N 次（每次都是独立付费请求）',
    '  --batch-inline "p1" "p2"   一次提交多个提示词（与 --count 互斥）',
    '  --concurrency <1-8>        批量并发，默认 1',
    '  --timeout-seconds <1-3600> 单个付费请求的等待时间，默认 600',
    '',
    '安全说明：',
    '  - 插件不会自动重发任何可能已发出的生图请求。',
    '  - 详细的档位、限制和恢复流程见 README.md 和 SKILL.md。',
    '  - 可选档位：auto、' + availableProfileIds().join('、'),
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
    downloadRetryDelaysMs: options.downloadRetryDelaysMs,
    onJobCreated: typeof options.onJobCreated === 'function' ? options.onJobCreated : undefined,
    jobId: options.jobId,
    workbenchOwner: options.workbenchOwner,
    secrets: [],
  }
}

function rememberSecret(ctx, value) {
  if (typeof value !== 'string' || !value) return
  if (!ctx.secrets.includes(value)) ctx.secrets.push(value)
}

function rememberEnvSecret(ctx) {
  rememberSecret(ctx, ctx.env?.YIAI_IMAGE_API_KEY)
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
      hint: '请让用户提供自己的 YiAI 网关地址（例如 https://yiai.example.com），然后运行 --set-base-url <地址> 配置共享网关，或运行 --set-image-base-url <地址> 配置生图独立网关；也可以设置 YIAI_IMAGE_BASE_URL。',
    })
  }
  if (!settings.apiKey) {
    throw new CliError('尚未配置 YiAI API Key。', {
      code: 'missing_api_key',
      hint: '请让用户到 YiAI 控制台创建有生图权限的 API Key，并在可信对话里直接发送给你；然后运行 --set-key <KEY> 保存共享 Key，或运行 --set-image-key <KEY> 保存生图独立 Key，不要把 Key 写进项目文件。也可设置 YIAI_IMAGE_API_KEY。',
    })
  }
}

async function loadSettings(ctx) {
  const loaded = await loadConfig(ctx)
  const settings = resolveSettings({
    env: ctx.env,
    cwd: ctx.cwd,
    homeDir: ctx.homeDir,
    config: loaded.config,
  })
  if (settings.apiKey) rememberSecret(ctx, settings.apiKey)
  return settings
}

function describeSource(source) {
  if (source === 'environment') return '环境变量'
  if (source === 'environment-shared') return '环境变量（共享）'
  if (source === 'image-config') return '配置文件（生图独立）'
  if (source === 'shared-config' || source === 'config') return '配置文件（共享）'
  return '未配置'
}

const DEFAULT_FIELD_ORDER = ['aspect', 'resolution', 'size', 'quality', 'background', 'output_format']
const DEFAULT_FIELD_LABELS = {
  aspect: '比例',
  resolution: '分辨率',
  size: '尺寸',
  quality: '质量',
  background: '背景',
  output_format: '输出格式',
}

function formatDefaultFields(fields) {
  const parts = []
  for (const field of DEFAULT_FIELD_ORDER) {
    if (fields[field] !== undefined && fields[field] !== null && fields[field] !== '') {
      parts.push(`${DEFAULT_FIELD_LABELS[field]}=${fields[field]}`)
    }
  }
  return parts.join('，')
}

function appliedDefaultFields(input, applied) {
  const fields = {
    aspect: input.aspect,
    resolution: input.resolution,
    size: input.size,
    quality: input.quality,
    background: input.background,
    output_format: input.outputFormat,
  }
  const selected = {}
  for (const field of applied) {
    if (fields[field] !== undefined && fields[field] !== null && fields[field] !== '') {
      selected[field] = fields[field]
    }
  }
  return formatDefaultFields(selected)
}

async function handleConfigPath(ctx) {
  ctx.io.out(configPath(ctx))
  return 0
}

async function handleGetConfig(ctx) {
  const loaded = await loadConfig(ctx)
  const settings = resolveSettings({
    env: ctx.env,
    cwd: ctx.cwd,
    homeDir: ctx.homeDir,
    config: loaded.config,
  })
  if (settings.apiKey) rememberSecret(ctx, settings.apiKey)
  ctx.io.out(`Config: ${settings.configPath}`)
  ctx.io.out(`YiAI base URL: ${settings.base?.baseUrl || '（未配置）'}（来源：${describeSource(settings.baseSource)}）`)
  ctx.io.out(`API Key: ${settings.apiKey ? maskSecret(settings.apiKey) : '（未配置）'}（来源：${describeSource(settings.apiKeySource)}）`)
  ctx.io.out(`Default model: ${settings.defaultModel}（${settings.defaultModelSource === 'config' ? '已由用户选择' : '默认值，尚未选择'}）`)
  const generationDefaults = Object.entries(settings.generationDefaults || {})
  if (generationDefaults.length === 0) {
    ctx.io.out('Generation defaults: （未设置）')
  } else {
    for (const [profileId, fields] of generationDefaults) {
      ctx.io.out(`Generation defaults (${profileId}): ${formatDefaultFields(fields) || '（未设置）'}`)
    }
  }
  ctx.io.out(`Config file exists: ${loaded.exists ? 'yes' : 'no'}`)
  warnInsecure(settings.base, ctx.io.err)
  return 0
}

async function handleSetBaseUrl(ctx, raw) {
  const normalized = await setBaseUrl(ctx, raw)
  ctx.io.out(`已保存 YiAI 网关地址：${normalized}`)
  ctx.io.out(`配置路径：${configPath(ctx)}`)
  warnInsecure(normalizeBaseUrl(normalized), ctx.io.err)
  return 0
}

async function handleSetKey(ctx, raw) {
  const key = await setApiKey(ctx, raw)
  ctx.io.out(`已保存 YiAI API Key：${maskSecret(key)}`)
  ctx.io.out(`配置路径：${configPath(ctx)}`)
  return 0
}

async function handleSetImageBaseUrl(ctx, raw) {
  const normalized = await setImageBaseUrl(ctx, raw)
  ctx.io.out(`已保存生图独立 YiAI 网关地址：${normalized}`)
  ctx.io.out(`配置路径：${configPath(ctx)}`)
  warnInsecure(normalizeBaseUrl(normalized), ctx.io.err)
  return 0
}

async function handleSetImageApiKey(ctx, raw) {
  const key = await setImageApiKey(ctx, raw)
  ctx.io.out(`已保存生图独立 YiAI API Key：${maskSecret(key)}`)
  ctx.io.out(`配置路径：${configPath(ctx)}`)
  return 0
}

async function handleClearImageCredentials(ctx) {
  await clearImageCredentials(ctx)
  ctx.io.out('已清除生图独立网关地址和 API Key；之后生图会回退到共享配置。')
  ctx.io.out(`配置路径：${configPath(ctx)}`)
  return 0
}

async function handleSetModel(ctx, raw) {
  const model = await setDefaultModel(ctx, raw)
  ctx.io.out(`已保存默认模型：${model}`)
  return 0
}

async function handleChooseModel(ctx, rawSelection) {
  const settings = await loadSettings(ctx)
  missingCredentials(settings)
  warnInsecure(settings.base, ctx.io.err)
  const models = await fetchVisibleModels(settings, { signal: ctx.signal, env: ctx.env })
  const candidates = imageModelCandidates(models)
  ctx.io.out(`YiAI: ${settings.base.baseUrl}`)
  const selection = rawSelection === null || rawSelection === undefined ? null : String(rawSelection).trim()
  if (candidates.length === 0) {
    ctx.io.err('没有从 /v1/models 返回已知的图片模型，无法选择默认模型。')
    ctx.io.err('请检查 API Key 分组是否开启图片生成、模型白名单和上游配置；如需手动指定未识别别名，可使用 --set-model <模型ID>。')
    return 1
  }

  if (!selection) {
    ctx.io.out(`可选的图片模型（共 ${candidates.length} 个）：`)
    candidates.forEach((candidate, index) => {
      const current = candidate.id === settings.defaultModel ? '  ← 当前默认' : ''
      ctx.io.out(`${index + 1}. ${candidate.id}  [${candidate.family.label} → ${candidate.family.profile}]${current}`)
    })
    if (settings.defaultModelSource !== 'config') {
      ctx.io.out('当前默认模型来自内置默认值，用户尚未显式选择。')
    }
    if (!candidates.some((candidate) => candidate.id === settings.defaultModel)) {
      ctx.io.out(`注意: 当前默认模型 ${settings.defaultModel} 不在本次模型列表中。`)
    }
    ctx.io.out('请让用户选择编号或模型 ID，然后用 --choose-model <编号或模型ID> 保存为默认模型。')
    return 0
  }

  let chosen = candidates.find((candidate) => candidate.id === selection)
  if (!chosen && /^\d+$/.test(selection)) {
    const index = Number(selection) - 1
    if (index >= 0 && index < candidates.length) chosen = candidates[index]
  }
  if (!chosen) {
    throw new CliError(
      `模型 "${selection}" 不在当前可选的图片模型列表中。可用模型：${candidates.map((candidate) => candidate.id).join('、')}`,
      { code: 'model_not_in_list' },
    )
  }
  await setDefaultModel(ctx, chosen.id)
  const profile = resolveProfile(chosen.id)
  ctx.io.out(`已保存默认生图模型：${chosen.id}（${profile.label} 档位）`)
  ctx.io.out(`配置路径：${configPath(ctx)}`)
  ctx.io.out('之后未指定 --model 的请求会使用这个默认模型。')
  return 0
}

async function handleListModels(ctx) {
  const settings = await loadSettings(ctx)
  missingCredentials(settings)
  warnInsecure(settings.base, ctx.io.err)
  const models = await fetchVisibleModels(settings, { signal: ctx.signal, env: ctx.env })
  const candidates = imageModelCandidates(models)
  ctx.io.out(`YiAI: ${settings.base.baseUrl}`)
  ctx.io.out(`Total models: ${models.length}; visible image candidates: ${candidates.length}`)
  if (candidates.length === 0) {
    ctx.io.out('没有从 /v1/models 返回已知的图片模型。模型列表只表示可见性；请检查分组、模型白名单和上游配置。')
    return 0
  }
  for (const candidate of candidates) {
    const profile = candidate.family.profile
    ctx.io.out(`- ${candidate.id} [${candidate.family.label} → ${profile}]${candidate.ownedBy ? ` owned_by=${candidate.ownedBy}` : ''}`)
  }
  ctx.io.out('提示: 可见不代表分组已开启图片生成，也不代表模型支持所有可选参数；以实际请求返回为准。')
  return 0
}

async function handleJobStatus(ctx, jobId) {
  const directories = jobDirectoryCandidates(ctx)
  if (jobId !== null && jobId !== undefined) {
    const recordPath = await findJobFile(jobId, directories)
    if (!recordPath) {
      throw new CliError(`未找到任务记录：${jobId}`, { code: 'job_not_found' })
    }
    const record = await readJobFile(recordPath)
    ctx.io.out(formatJobStatus(record, { filePath: recordPath }))
    return 0
  }
  const files = await listJobFiles(directories)
  if (files.length === 0) {
    ctx.io.out('没有找到任务记录。')
    return 0
  }
  ctx.io.out('最近的任务：')
  let shown = 0
  for (const entry of files) {
    let record
    try {
      record = await readJobFile(entry.filePath)
    } catch (error) {
      ctx.io.err(`跳过无效任务记录 ${entry.filePath}：${truncate(error.message, 200)}`)
      continue
    }
    if (shown >= 20) break
    ctx.io.out(`- ${record.job_id} | ${record.updated_at} | ${record.model} | ${summarizeJob(record)}`)
    ctx.io.out(`  ${entry.filePath}`)
    shown += 1
  }
  if (files.length > 20) ctx.io.out(`只显示最近 20 条；共找到 ${files.length} 个任务记录。`)
  return 0
}

async function handleRetryDownload(ctx, filePath) {
  let pending
  try {
    pending = await readPendingDownload(filePath, { cwd: ctx.cwd })
  } catch (error) {
    throw new CliError(error.message || '无法读取待下载记录。', { code: error.code || 'invalid_pending' })
  }
  try {
    await ensureWritableDir(pending.outputDir)
  } catch (error) {
    throw new CliError(`待下载图片的输出目录不可写：${pending.outputDir}（${describeFsError(error)}）`, {
      code: 'output_dir_unwritable',
    })
  }
  ctx.io.out(`恢复下载：${pending.jobId} 的第 ${pending.itemIndex + 1} 个任务的第 ${pending.imageIndex + 1} 张图`)
  let downloaded
  try {
    downloaded = await downloadImageWithRetries(pending.url, {
      signal: ctx.signal,
      retryDelaysMs: ctx.downloadRetryDelaysMs,
      env: ctx.env,
    })
  } catch (error) {
    ctx.io.err(`下载失败（未发起任何新的生图请求）：${truncate(error.message, 400)}`)
    ctx.io.err(`待下载记录仍保留：${pending.path}`)
    if (ctx.signal?.aborted) return 130
    return 2
  }
  let saved
  try {
    saved = await writeImageFile(pending.outputDir, pending.basename, downloaded.buffer, {
      preserveTransparency: pending.preserveTransparency,
    })
  } catch (error) {
    ctx.io.err(`无法保存图片：${truncate(error.message, 400)}`)
    ctx.io.err(`待下载记录仍保留：${pending.path}`)
    return 2
  }
  try {
    await fs.rm(pending.path, { force: true })
  } catch (error) {
    ctx.io.err(`图片已保存: ${saved.path}`)
    ctx.io.err(`但无法删除待下载记录 ${pending.path}（${describeFsError(error)}）；再次使用它可能产生重复文件。`)
    return 2
  }
  ctx.io.out(`已保存: ${saved.path}`)
  try {
    const updated = await updateJobAfterDownload({
      jobId: pending.jobId,
      itemIndex: pending.itemIndex,
      pendingPath: pending.path,
      savedPath: saved.path,
      searchDirectories: jobDirectoryCandidates(ctx),
    })
    if (updated.updated) ctx.io.out(`任务记录已更新：${updated.filePath}`)
    else ctx.io.out(`任务记录未更新（${updated.reason}）；图片已成功恢复下载。`)
  } catch (error) {
    ctx.io.err(`任务记录更新失败，但图片已成功恢复下载：${truncate(error.message, 300)}`)
  }
  ctx.io.out('下载恢复完成，未发起新的生图请求。')
  return 0
}

async function handleSelfTest(ctx) {
  const validation = validateProfilesData()
  if (!validation.ok) {
    ctx.io.err(`内置档位自检失败：${validation.errors.join('；')}`)
    return 1
  }
  try {
    const normalized = normalizeBaseUrl('https://yiai.example.com/v1/')
    if (normalized.baseUrl !== 'https://yiai.example.com') throw new Error('Base URL 规范化结果不符合预期')
    const gpt = await createPlan({
      model: 'gpt-image-2',
      profile: 'auto',
      prompt: 'self test',
      aspect: '16:9',
      resolution: '2K',
    }, { defaultModel: 'gpt-image-2' })
    if (gpt.fields.size !== '2560x1440') throw new Error(`GPT Image 尺寸换算错误：${gpt.fields.size}`)
    const grok = await createPlan({
      model: 'grok-imagine-image',
      profile: 'auto',
      prompt: 'self test',
      aspect: '16:9',
      resolution: '2K',
    }, { defaultModel: 'gpt-image-2' })
    if (grok.fields.aspect_ratio !== '16:9' || grok.fields.resolution !== '2k') {
      throw new Error('Grok Imagine 参数换算错误')
    }
  } catch (error) {
    ctx.io.err(`自检失败：${truncate(error.message, 500)}`)
    return 1
  }
  ctx.io.out(`self-test ok (${PLUGIN_NAME} ${VERSION})`)
  return 0
}

function parseConcurrency(raw) {
  if (raw === undefined) return 1
  const concurrency = Number(raw)
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > MAX_CONCURRENCY) {
    throw new CliError(`--concurrency 必须是 1 到 ${MAX_CONCURRENCY} 之间的整数。`, { code: 'invalid_concurrency' })
  }
  return concurrency
}

async function handleGenerate(ctx, parsed) {
  const settings = await loadSettings(ctx)
  if (ctx.signal?.aborted) {
    ctx.io.err('操作已中断，未发起任何请求。')
    return 130
  }

  const concurrency = parseConcurrency(parsed.concurrency)
  const input = {
    model: parsed.model,
    profile: parsed.profile,
    prompt: parsed.prompt,
    batchPrompts: parsed.batchInline,
    count: parsed.count,
    edit: Boolean(parsed.edit),
    images: parsed.images,
    mask: parsed.mask,
    markup: parsed.markup,
    aspect: parsed.aspect,
    resolution: parsed.resolution,
    size: parsed.size,
    quality: parsed.quality,
    background: parsed.background,
    outputFormat: parsed.outputFormat,
    timeoutSeconds: parsed.timeoutSeconds,
  }

  let appliedDefaults = []
  if (!input.edit) {
    const effectiveModel = input.model || settings.defaultModel
    const profile = resolveProfile(effectiveModel, input.profile || 'auto')
    appliedDefaults = applyGenerationDefaults(input, {
      defaults: settings.generationDefaults?.[profile.id],
    })
  }

  const plan = await createPlan(input, {
    defaultModel: settings.defaultModel,
    cwd: ctx.cwd,
  })
  if (appliedDefaults.length > 0) {
    const summary = appliedDefaultFields(input, appliedDefaults)
    if (summary) plan.warnings.push(`已应用保存的默认生图参数（${plan.profileLabel}）：${summary}`)
  }

  if (parsed.dryRun) {
    ctx.io.out('Dry run：不会发起网络请求，也不需要 API Key。')
    ctx.io.out(`Tasks: ${plan.items.length}`)
    ctx.io.out(`Timeout: ${plan.timeoutSeconds}s`)
    if (parsed.batchInline) {
      plan.items.forEach((entry, index) => {
        ctx.io.out(`Prompt #${index + 1}: ${truncate(entry.prompt, 240)}`)
      })
    } else if (plan.items.length > 1) {
      ctx.io.out(`同一提示词将作为 ${plan.items.length} 个独立请求提交。`)
    }
    for (const warning of plan.warnings) ctx.io.err(`注意: ${warning}`)
    if (!settings.base) {
      ctx.io.err('注意: 尚未配置 YiAI 网关地址，预览中使用 <YIAI_BASE_URL> 占位。')
    } else {
      warnInsecure(settings.base, ctx.io.err)
    }
    ctx.io.out(previewRequest(plan, plan.items[0], { base: settings.base }))
    return 0
  }

  missingCredentials(settings)
  warnInsecure(settings.base, ctx.io.err)

  const outputDir = await resolveOutputDirectory({
    explicit: parsed.outputDir,
    cwd: ctx.cwd,
  })
  const jobsDir = await resolveJobsDirectory(ctx)
  if (jobsDir.fallback) {
    ctx.io.err(`注意: 默认任务记录目录不可写，已改用当前工作目录下的 ${jobsDir.dir}。`)
  }
  if (ctx.signal?.aborted) {
    ctx.io.err('操作已中断，未发起任何请求。')
    return 130
  }

  const result = await runPaidPlan(plan, {
    base: settings.base,
    apiKey: settings.apiKey,
    outputDir: outputDir.dir,
    jobsDir: jobsDir.dir,
    concurrency,
    signal: ctx.signal,
    io: ctx.io,
    env: ctx.env,
    downloadRetryDelaysMs: ctx.downloadRetryDelaysMs ?? undefined,
    onJobCreated: ctx.onJobCreated,
    jobId: ctx.jobId,
    workbenchOwner: ctx.workbenchOwner,
  })
  if (ctx.signal?.aborted && result.exitCode !== 0) return 130
  return result.exitCode
}

export async function runCli(argv, options = {}) {
  const ctx = contextFromOptions(options)
  rememberEnvSecret(ctx)
  try {
    if (!Array.isArray(argv)) throw new CliError('参数列表无效。', { code: 'invalid_arguments' })
    const parsed = parseArgs(argv)
    if (has(parsed, 'setKey')) rememberSecret(ctx, parsed.setKey)
    if (has(parsed, 'setImageApiKey')) rememberSecret(ctx, parsed.setImageApiKey)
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
      if (action === 'selfTest') return await handleSelfTest(ctx)
      if (action === 'getConfig') return await handleGetConfig(ctx)
      if (action === 'configPath') return await handleConfigPath(ctx)
      if (action === 'setBaseUrl') return await handleSetBaseUrl(ctx, parsed.setBaseUrl)
      if (action === 'setKey') return await handleSetKey(ctx, parsed.setKey)
      if (action === 'setImageBaseUrl') return await handleSetImageBaseUrl(ctx, parsed.setImageBaseUrl)
      if (action === 'setImageApiKey') return await handleSetImageApiKey(ctx, parsed.setImageApiKey)
      if (action === 'clearImageCredentials') return await handleClearImageCredentials(ctx)
      if (action === 'setModel') return await handleSetModel(ctx, parsed.setModel)
      if (action === 'chooseModel') return await handleChooseModel(ctx, parsed.chooseModel)
      if (action === 'listModels') return await handleListModels(ctx)
      if (action === 'jobStatus') return await handleJobStatus(ctx, parsed.jobStatus)
      if (action === 'retryDownload') return await handleRetryDownload(ctx, parsed.retryDownload)
      throw new CliError(`未实现的操作：${action}`, { code: 'unsupported_action' })
    }

    const hasGenerationInput = has(parsed, 'prompt') || has(parsed, 'batchInline') || has(parsed, 'edit') || has(parsed, 'images')
    if (!hasGenerationInput) {
      throw new CliError('缺少命令。请提供 --prompt 或 --batch-inline，或运行 --help 查看其他命令。', {
        code: 'missing_command',
      })
    }
    const code = await handleGenerate(ctx, parsed)
    if (ctx.signal?.aborted && code === 130) return 130
    if (ctx.signal?.aborted && code !== 0) return 130
    return code
  } catch (error) {
    if (error instanceof CliError) {
      ctx.io.err(`错误: ${redactText(error.message, ctx.secrets)}`)
      if (error.hint) ctx.io.err(`提示: ${redactText(error.hint, ctx.secrets)}`)
      return error.exitCode || 1
    }
    ctx.io.err(`内部错误: ${truncate(redactText(error?.message || String(error), ctx.secrets), 700)}`)
    if (ctx.signal?.aborted) return 130
    return 2
  }
}
