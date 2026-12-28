import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import {
  cleanEnv,
  captureIO,
  makeTempDir,
  removeTempDir,
  startServer,
  sendJson,
  PNG_BYTES,
} from './helpers.mjs'
import { runCli } from '../plugins/yiai-video-gen/skills/yiai-video-gen/scripts/lib/cli.mjs'
import { loadSettings as loadVideoSettings } from '../plugins/yiai-video-gen/skills/yiai-video-gen/scripts/lib/config.mjs'

const API_KEY = 'sk-video-test-secret-1234'
const NEW_KEY = 'sk-video-new-secret-5678'
const MP4_BYTES = Buffer.concat([
  Buffer.from([0, 0, 0, 0x18]),
  Buffer.from('ftypisom', 'ascii'),
  Buffer.alloc(64, 0x2a),
])

async function createContext(prefix = 'yiai-video-test-') {
  const dir = await makeTempDir(prefix)
  const configDir = path.join(dir, 'config')
  const homeDir = path.join(dir, 'home')
  await fs.mkdir(configDir, { recursive: true })
  return {
    dir,
    configDir,
    homeDir,
    env: cleanEnv({ YIAI_IMAGE_CONFIG_DIR: configDir }),
  }
}

async function writeSharedConfig(context, value) {
  const filePath = path.join(context.configDir, 'config.json')
  await fs.writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
  return filePath
}

async function runVideo(args, context, extraOptions = {}) {
  const capture = captureIO()
  const code = await runCli(args, {
    env: context.env,
    cwd: context.dir,
    homeDir: context.homeDir,
    out: capture.io.out,
    err: capture.io.err,
    downloadRetryDelaysMs: [],
    ...extraOptions,
  })
  return {
    code,
    out: capture.out.join('\n'),
    err: capture.err.join('\n'),
    capture,
  }
}

function jobIdFrom(output) {
  const match = /^Job: (.+)$/m.exec(output)
  assert.ok(match, `missing Job line in:\n${output}`)
  return match[1].trim()
}

function recordPathFrom(output) {
  const match = /^Task record: (.+)$/m.exec(output)
  assert.ok(match, `missing Task record line in:\n${output}`)
  return match[1].trim()
}

function savedPathFrom(output) {
  const match = /^视频已保存: (.+)$/m.exec(output)
  assert.ok(match, `missing saved path in:\n${output}`)
  return match[1].trim()
}

async function readRecord(filePath) {
  return JSON.parse(await fs.readFile(filePath, 'utf8'))
}

test('video settings share image credentials but keep a separate default model', async () => {
  const context = await createContext('yiai-video-config-')
  try {
    const generationDefaults = { 'gpt-image': { aspect: '16:9', quality: 'high' } }
    await writeSharedConfig(context, {
      base_url: 'https://yiai.example.com',
      api_key: API_KEY,
      default_model: 'gpt-image-2',
      generation_defaults: generationDefaults,
    })

    const current = await runVideo(['--get-config'], context)
    assert.equal(current.code, 0)
    assert.match(current.out, /https:\/\/yiai\.example\.com/)
    assert.match(current.out, /视频默认模型: 未选择/)
    assert.match(current.out, /API Key: sk-…1234/)
    assert.ok(!current.out.includes(API_KEY))

    const updated = await runVideo(['--set-key', NEW_KEY], context)
    assert.equal(updated.code, 0)
    assert.ok(!updated.out.includes(NEW_KEY))
    const sharedAfterKey = JSON.parse(await fs.readFile(path.join(context.configDir, 'config.json'), 'utf8'))
    assert.equal(sharedAfterKey.api_key, NEW_KEY)
    assert.equal(sharedAfterKey.base_url, 'https://yiai.example.com')
    assert.equal(sharedAfterKey.default_model, 'gpt-image-2')
    assert.deepEqual(sharedAfterKey.generation_defaults, generationDefaults)

    const selected = await runVideo(['--set-model', 'minimax-h3'], context)
    assert.equal(selected.code, 0)
    const sharedAfterModel = JSON.parse(await fs.readFile(path.join(context.configDir, 'config.json'), 'utf8'))
    assert.deepEqual(sharedAfterModel, sharedAfterKey)
    const videoConfig = JSON.parse(await fs.readFile(path.join(context.configDir, 'video-config.json'), 'utf8'))
    assert.deepEqual(videoConfig, { default_model: 'minimax-h3' })

    const refreshed = await runVideo(['--get-config'], context)
    assert.equal(refreshed.code, 0)
    assert.match(refreshed.out, /视频默认模型: minimax-h3/)
    assert.match(refreshed.out, /sk-…5678/)
    assert.ok(!refreshed.out.includes(NEW_KEY))
  } finally {
    await removeTempDir(context.dir)
  }
})

test('video settings prefer video credentials and fall back to shared credentials per field', async () => {
  const root = await makeTempDir()
  const stateDir = path.join(root, 'state')
  await fs.mkdir(stateDir, { recursive: true })
  const configFile = path.join(stateDir, 'config.json')
  const videoConfigFile = path.join(stateDir, 'video-config.json')
  const baseOptions = {
    env: cleanEnv({ YIAI_IMAGE_CONFIG_DIR: stateDir }),
    cwd: root,
    homeDir: root,
  }
  try {
    await fs.writeFile(configFile, JSON.stringify({
      base_url: 'https://shared.example.com',
      api_key: 'sk-shared-secret-1234',
    }))
    let settings = await loadVideoSettings(baseOptions)
    assert.equal(settings.base.baseUrl, 'https://shared.example.com')
    assert.equal(settings.baseSource, 'shared-config')
    assert.equal(settings.apiKey, 'sk-shared-secret-1234')
    assert.equal(settings.apiKeySource, 'shared-config')

    await fs.writeFile(videoConfigFile, JSON.stringify({
      video_base_url: 'https://video.example.com/v1/',
      video_api_key: 'sk-video-only-secret-5678',
    }))
    settings = await loadVideoSettings(baseOptions)
    assert.equal(settings.base.baseUrl, 'https://video.example.com')
    assert.equal(settings.baseSource, 'video-config')
    assert.equal(settings.apiKey, 'sk-video-only-secret-5678')
    assert.equal(settings.apiKeySource, 'video-config')

    settings = await loadVideoSettings({
      ...baseOptions,
      env: cleanEnv({
        YIAI_IMAGE_CONFIG_DIR: stateDir,
        YIAI_VIDEO_BASE_URL: 'https://video-env.example.com',
        YIAI_VIDEO_API_KEY: 'sk-video-env',
        YIAI_IMAGE_BASE_URL: 'https://shared-env.example.com',
        YIAI_IMAGE_API_KEY: 'sk-shared-env',
      }),
    })
    assert.equal(settings.base.baseUrl, 'https://video-env.example.com')
    assert.equal(settings.baseSource, 'environment')
    assert.equal(settings.apiKey, 'sk-video-env')
    assert.equal(settings.apiKeySource, 'environment')

    // A video-specific file wins over the legacy shared environment variables.
    settings = await loadVideoSettings({
      ...baseOptions,
      env: cleanEnv({
        YIAI_IMAGE_CONFIG_DIR: stateDir,
        YIAI_IMAGE_BASE_URL: 'https://shared-env.example.com',
        YIAI_IMAGE_API_KEY: 'sk-shared-env',
      }),
    })
    assert.equal(settings.base.baseUrl, 'https://video.example.com')
    assert.equal(settings.baseSource, 'video-config')
    assert.equal(settings.apiKey, 'sk-video-only-secret-5678')
    assert.equal(settings.apiKeySource, 'video-config')

    // Missing video-specific fields fall back independently to shared values.
    await fs.writeFile(videoConfigFile, JSON.stringify({
      video_base_url: 'https://video.example.com',
    }))
    settings = await loadVideoSettings({
      ...baseOptions,
      env: cleanEnv({ YIAI_IMAGE_CONFIG_DIR: stateDir }),
    })
    assert.equal(settings.base.baseUrl, 'https://video.example.com')
    assert.equal(settings.baseSource, 'video-config')
    assert.equal(settings.apiKey, 'sk-shared-secret-1234')
    assert.equal(settings.apiKeySource, 'shared-config')

    await fs.rm(videoConfigFile)
    settings = await loadVideoSettings({
      ...baseOptions,
      env: cleanEnv({
        YIAI_IMAGE_CONFIG_DIR: stateDir,
        YIAI_IMAGE_BASE_URL: 'https://shared-env.example.com',
        YIAI_IMAGE_API_KEY: 'sk-shared-env',
      }),
    })
    assert.equal(settings.base.baseUrl, 'https://shared-env.example.com')
    assert.equal(settings.baseSource, 'environment-shared')
    assert.equal(settings.apiKey, 'sk-shared-env')
    assert.equal(settings.apiKeySource, 'environment-shared')
  } finally {
    await removeTempDir(root)
  }
})

test('video independent credential commands write video-config and preserve shared config', async () => {
  const context = await createContext('yiai-video-own-credentials-')
  try {
    const shared = {
      base_url: 'https://shared.example.com',
      api_key: 'sk-shared-secret-1234',
      default_model: 'gpt-image-2',
      generation_defaults: { 'gpt-image': { aspect: '16:9', quality: 'high' } },
    }
    const sharedFile = await writeSharedConfig(context, shared)
    const videoDefaults = {
      default_model: 'minimax-h3',
      generation_defaults: {
        'minimax-h3': { duration: 5, resolution: '2K', aspect: '16:9' },
      },
    }
    const videoFile = path.join(context.configDir, 'video-config.json')
    await fs.writeFile(videoFile, `${JSON.stringify(videoDefaults, null, 2)}\n`, 'utf8')

    const videoSecret = 'sk-video-only-secret-5678'
    const savedBase = await runVideo(['--set-video-base-url', 'https://video.example.com/v1/'], context)
    assert.equal(savedBase.code, 0, savedBase.err)
    assert.match(savedBase.out, /https:\/\/video\.example\.com/)
    const savedKey = await runVideo(['--set-video-key', videoSecret], context)
    assert.equal(savedKey.code, 0, savedKey.err)
    assert.equal(savedKey.out.includes(videoSecret), false)
    assert.match(savedKey.out, /sk-…5678/)

    const sharedAfter = JSON.parse(await fs.readFile(sharedFile, 'utf8'))
    assert.deepEqual(sharedAfter, shared)
    let videoAfter = JSON.parse(await fs.readFile(videoFile, 'utf8'))
    assert.equal(videoAfter.video_base_url, 'https://video.example.com')
    assert.equal(videoAfter.video_api_key, videoSecret)
    assert.deepEqual(videoAfter.generation_defaults, videoDefaults.generation_defaults)
    assert.equal(videoAfter.default_model, videoDefaults.default_model)

    const shown = await runVideo(['--get-config'], context)
    assert.equal(shown.code, 0)
    assert.match(shown.out, /https:\/\/video\.example\.com/)
    assert.match(shown.out, /来源：配置文件（视频独立）/)
    assert.match(shown.out, /sk-…5678/)
    assert.equal(shown.out.includes(videoSecret), false)

    const cleared = await runVideo(['--clear-video-credentials'], context)
    assert.equal(cleared.code, 0, cleared.err)
    videoAfter = JSON.parse(await fs.readFile(videoFile, 'utf8'))
    assert.equal(Object.hasOwn(videoAfter, 'video_base_url'), false)
    assert.equal(Object.hasOwn(videoAfter, 'video_api_key'), false)
    assert.deepEqual(videoAfter.generation_defaults, videoDefaults.generation_defaults)
    assert.equal(videoAfter.default_model, videoDefaults.default_model)
    assert.deepEqual(JSON.parse(await fs.readFile(sharedFile, 'utf8')), shared)

    const fallback = await runVideo(['--get-config'], context)
    assert.equal(fallback.code, 0)
    assert.match(fallback.out, /https:\/\/shared\.example\.com/)
    assert.match(fallback.out, /来源：配置文件（共享）/)
    assert.match(fallback.out, /sk-…1234/)
  } finally {
    await removeTempDir(context.dir)
  }
})

test('video model list filters candidates and choose-model rejects non-video models', async () => {
  const context = await createContext('yiai-video-models-')
  const server = await startServer(async (req, res) => {
    if (req.method === 'GET' && req.url === '/v1/models') {
      sendJson(res, 200, {
        object: 'list',
        data: [
          { id: 'gpt-image-2' },
          { id: 'doubao-seedance-2-0-260128' },
          { id: 'minimax-h3' },
          { id: 'MiniMax-M3' },
          { id: 'minimax-h3-image' },
          { id: 'happyhorse-1.1-t2v' },
          { id: 'happyhorse-1.0-video-edit' },
          { id: 'grok-imagine-video' },
        ],
      })
      return
    }
    sendJson(res, 404, { error: { message: 'not found' } })
  })
  try {
    await writeSharedConfig(context, { base_url: server.baseUrl, api_key: API_KEY })

    const listed = await runVideo(['--list-models'], context)
    assert.equal(listed.code, 0)
    assert.match(listed.out, /visible video candidates: 3/)
    for (const expected of [
      'doubao-seedance-2-0-260128',
      'minimax-h3',
      'happyhorse-1.1-t2v',
    ]) {
      assert.ok(listed.out.includes(expected), `missing ${expected}`)
    }
    for (const excluded of [
      'MiniMax-M3',
      'minimax-h3-image',
      'happyhorse-1.0-video-edit',
      'grok-imagine-video',
      'gpt-image-2',
    ]) {
      assert.ok(!listed.out.includes(excluded), `unexpected ${excluded}`)
    }
    assert.equal(server.requests[0].url, '/v1/models')
    assert.equal(server.requests[0].headers.authorization, `Bearer ${API_KEY}`)

    const chosen = await runVideo(['--choose-model', 'doubao-seedance-2-0-260128'], context)
    assert.equal(chosen.code, 0)
    const videoConfig = JSON.parse(await fs.readFile(path.join(context.configDir, 'video-config.json'), 'utf8'))
    assert.deepEqual(videoConfig, { default_model: 'doubao-seedance-2-0-260128' })

    const rejected = await runVideo(['--choose-model', 'MiniMax-M3'], context)
    assert.equal(rejected.code, 1)
    assert.match(rejected.err, /不在当前可见的视频候选列表/)
    const unchanged = JSON.parse(await fs.readFile(path.join(context.configDir, 'video-config.json'), 'utf8'))
    assert.deepEqual(unchanged, { default_model: 'doubao-seedance-2-0-260128' })
    assert.equal(server.requests.filter((item) => item.url === '/v1/models').length, 3)
  } finally {
    await server.close()
    await removeTempDir(context.dir)
  }
})

const LIFECYCLE_CASES = [
  {
    provider: 'seedance',
    model: 'doubao-seedance-2-0-260128',
    createPath: '/api/v3/contents/generations/tasks',
    statusPath: '/api/v3/contents/generations/tasks/seed-1',
    createResponse: { id: 'seed-1', status: 'queued' },
    createImagePath: (body) => body.content[1].image_url.url,
    addMedia: (body) => body.content[1],
    duration: 5,
    resolution: '720p',
    firstStatus: { id: 'seed-1', status: 'running' },
    successStatus: (mediaUrl) => ({
      id: 'seed-1',
      status: 'succeeded',
      content: { video_url: mediaUrl },
    }),
  },
  {
    provider: 'minimax',
    model: 'minimax-h3',
    createPath: '/v2/video_generation',
    statusPath: '/v2/query/video_generation/mm-1',
    createResponse: { task_id: 'mm-1' },
    createImagePath: (body) => body.content[1].image_url.url,
    addMedia: (body) => body.content[1],
    duration: 5,
    resolution: '2K',
    firstStatus: null,
    successStatus: (mediaUrl) => ({
      task: { task_id: 'mm-1', status: 'succeeded', content: { url: mediaUrl } },
    }),
  },
  {
    provider: 'happyhorse',
    model: 'happyhorse-1.1-i2v',
    createPath: '/api/v1/services/aigc/video-generation/video-synthesis',
    statusPath: '/api/v1/tasks/hh-1',
    createResponse: { output: { task_id: 'hh-1', task_status: 'PENDING' } },
    createImagePath: (body) => body.input.media[0].url,
    addMedia: (body) => body.input.media[0],
    duration: 5,
    resolution: '720P',
    firstStatus: null,
    successStatus: (mediaUrl) => ({
      output: { task_id: 'hh-1', task_status: 'SUCCEEDED', video_url: mediaUrl },
    }),
  },
]

for (const testCase of LIFECYCLE_CASES) {
  test(`generation, polling and download work for ${testCase.provider}`, async () => {
    const context = await createContext(`yiai-video-${testCase.provider}-`)
    let statusCalls = 0
    const server = await startServer(async (req, res) => {
      if (req.method === 'POST' && req.url === testCase.createPath) {
        sendJson(res, 200, testCase.createResponse)
        return
      }
      if (req.method === 'GET' && req.url === testCase.statusPath) {
        statusCalls += 1
        if (testCase.firstStatus && statusCalls === 1) {
          sendJson(res, 200, testCase.firstStatus)
          return
        }
        sendJson(res, 200, testCase.successStatus(`http://${req.headers.host}/media/out.mp4`))
        return
      }
      if (req.method === 'GET' && req.url === '/media/out.mp4') {
        res.writeHead(200, {
          'Content-Type': 'video/mp4',
          'Content-Length': MP4_BYTES.length,
        })
        res.end(MP4_BYTES)
        return
      }
      sendJson(res, 404, { error: { message: 'not found' } })
    })
    try {
      await writeSharedConfig(context, { base_url: server.baseUrl, api_key: API_KEY })
      const imagePath = path.join(context.dir, 'first.png')
      await fs.writeFile(imagePath, PNG_BYTES)
      const prompt = `secret-prompt-${testCase.provider}`
      const result = await runVideo([
        '--model', testCase.model,
        '--prompt', prompt,
        '--first-frame', imagePath,
        ...(testCase.provider === 'minimax' ? ['--duration', '5', '--resolution', '2K'] : []),
        '--poll-interval-seconds', '0.05',
        '--max-wait-seconds', '3',
      ], context)
      assert.equal(result.code, 0, result.err)
      if (testCase.firstStatus) assert.match(result.out, /任务状态: running/)
      const createRequest = server.requests.find((item) => item.method === 'POST')
      assert.ok(createRequest)
      assert.equal(createRequest.url, testCase.createPath)
      assert.equal(createRequest.headers.authorization, `Bearer ${API_KEY}`)
      assert.equal(createRequest.json.model, testCase.model)
      const duration = createRequest.json.duration ?? createRequest.json.parameters?.duration
      const resolution = createRequest.json.resolution ?? createRequest.json.parameters?.resolution
      assert.equal(duration, testCase.duration)
      assert.equal(resolution, testCase.resolution)
      assert.match(testCase.createImagePath(createRequest.json), /^data:image\/png;base64,/)
      assert.ok(testCase.addMedia(createRequest.json))
      if (testCase.provider === 'happyhorse') {
        assert.equal(createRequest.headers['x-dashscope-async'], 'enable')
      } else {
        assert.equal(createRequest.headers['x-dashscope-async'], undefined)
      }
      const statusRequests = server.requests.filter((item) => item.url === testCase.statusPath)
      assert.equal(statusRequests.length, testCase.firstStatus ? 2 : 1)
      assert.equal(statusRequests[0].headers.authorization, `Bearer ${API_KEY}`)
      const downloadRequests = server.requests.filter((item) => item.url === '/media/out.mp4')
      assert.equal(downloadRequests.length, 1)
      assert.equal(downloadRequests[0].headers.authorization, undefined)

      const jobId = jobIdFrom(result.out)
      const recordPath = recordPathFrom(result.out)
      const savedPath = savedPathFrom(result.out)
      assert.ok(savedPath.startsWith(path.join(context.homeDir, 'Videos', 'yiai-video-gen')))
      const stat = await fs.stat(savedPath)
      assert.equal(stat.size, MP4_BYTES.length)
      assert.match(savedPath, /\.mp4$/)
      const record = await readRecord(recordPath)
      assert.equal(record.job_id, jobId)
      assert.equal(record.provider, testCase.provider)
      assert.equal(record.model, testCase.model)
      assert.equal(record.status, 'downloaded')
      assert.equal(record.provider_task_id, testCase.createResponse.id || testCase.createResponse.task_id || testCase.createResponse.output.task_id)
      assert.equal(record.request.input.first_frame, 1)
      assert.equal(record.result.saved_file, savedPath)
      assert.equal(record.result.bytes, MP4_BYTES.length)
      assert.equal(record.result.mime, 'video/mp4')
      const serialized = JSON.stringify(record)
      assert.ok(!serialized.includes(API_KEY))
      assert.ok(!serialized.includes(prompt))
      assert.ok(!serialized.includes('data:image'))
    } finally {
      await server.close()
      await removeTempDir(context.dir)
    }
  })
}

test('video generation uses independent video credentials without calling the shared endpoint', async () => {
  const context = await createContext('yiai-video-independent-endpoint-')
  const videoKey = 'sk-video-endpoint-secret-2468'
  const sharedKey = 'sk-shared-image-secret-1357'
  const sharedServer = await startServer((req, res) => {
    sendJson(res, 200, { data: [] })
  })
  const videoServer = await startServer((req, res) => {
    if (req.method === 'POST' && req.url === '/api/v3/contents/generations/tasks') {
      sendJson(res, 200, { id: 'seed-own-credentials' })
      return
    }
    if (req.method === 'GET' && req.url === '/api/v3/contents/generations/tasks/seed-own-credentials') {
      sendJson(res, 200, {
        id: 'seed-own-credentials',
        status: 'succeeded',
        content: { video_url: `http://${req.headers.host}/media/own.mp4` },
      })
      return
    }
    if (req.method === 'GET' && req.url === '/media/own.mp4') {
      res.writeHead(200, { 'Content-Type': 'video/mp4', 'Content-Length': MP4_BYTES.length })
      res.end(MP4_BYTES)
      return
    }
    sendJson(res, 404, { error: { message: 'not found' } })
  })
  try {
    await writeSharedConfig(context, { base_url: sharedServer.baseUrl, api_key: sharedKey })
    const videoFile = path.join(context.configDir, 'video-config.json')
    await fs.writeFile(videoFile, `${JSON.stringify({
      video_base_url: videoServer.baseUrl,
      video_api_key: videoKey,
    }, null, 2)}\n`, 'utf8')

    const result = await runVideo([
      '--model', 'doubao-seedance-2-0-260128',
      '--prompt', 'independent video endpoint',
      '--poll-interval-seconds', '0.05',
      '--max-wait-seconds', '3',
    ], context)
    assert.equal(result.code, 0, result.err)
    assert.equal(sharedServer.requests.length, 0)
    const creates = videoServer.requests.filter((item) => item.method === 'POST')
    assert.equal(creates.length, 1)
    assert.equal(creates[0].headers.authorization, `Bearer ${videoKey}`)
    const statuses = videoServer.requests.filter(
      (item) => item.url === '/api/v3/contents/generations/tasks/seed-own-credentials',
    )
    assert.equal(statuses.length, 1)
    assert.equal(statuses[0].headers.authorization, `Bearer ${videoKey}`)
    const downloads = videoServer.requests.filter((item) => item.url === '/media/own.mp4')
    assert.equal(downloads.length, 1)
    assert.equal(downloads[0].headers.authorization, undefined)

    const record = await readRecord(recordPathFrom(result.out))
    assert.equal(record.status, 'downloaded')
    assert.equal(JSON.stringify(record).includes(videoKey), false)
    assert.equal(JSON.stringify(record).includes(sharedKey), false)
  } finally {
    await videoServer.close()
    await sharedServer.close()
    await removeTempDir(context.dir)
  }
})

test('submit-only stores the task and resume finishes it without another create', async () => {
  const context = await createContext('yiai-video-resume-')
  const server = await startServer(async (req, res) => {
    if (req.method === 'POST' && req.url === '/api/v3/contents/generations/tasks') {
      sendJson(res, 200, { id: 'seed-resume' })
      return
    }
    if (req.method === 'GET' && req.url === '/api/v3/contents/generations/tasks/seed-resume') {
      sendJson(res, 200, {
        id: 'seed-resume',
        status: 'succeeded',
        content: { video_url: `http://${req.headers.host}/media/resume.mp4` },
      })
      return
    }
    if (req.method === 'GET' && req.url === '/media/resume.mp4') {
      res.writeHead(200, { 'Content-Type': 'video/mp4', 'Content-Length': MP4_BYTES.length })
      res.end(MP4_BYTES)
      return
    }
    sendJson(res, 404, { error: { message: 'not found' } })
  })
  try {
    await writeSharedConfig(context, { base_url: server.baseUrl, api_key: API_KEY })
    const submitted = await runVideo([
      '--model', 'doubao-seedance-2-0-260128',
      '--prompt', 'resume test',
      '--submit-only',
    ], context)
    assert.equal(submitted.code, 0, submitted.err)
    assert.match(submitted.out, /已提交视频任务，尚未完成/)
    const jobId = jobIdFrom(submitted.out)
    const recordPath = recordPathFrom(submitted.out)
    const pending = await readRecord(recordPath)
    assert.equal(pending.status, 'accepted')
    assert.equal(pending.provider_task_id, 'seed-resume')
    assert.equal(server.requests.filter((item) => item.method === 'POST').length, 1)
    assert.equal(server.requests.filter((item) => item.method === 'GET').length, 0)

    const status = await runVideo(['--job-status', jobId], context)
    assert.equal(status.code, 0)
    assert.match(status.out, /任务已创建，等待查询结果/)
    assert.equal(server.requests.length, 1)

    const resumed = await runVideo([
      '--resume', jobId,
      '--poll-interval-seconds', '0.05',
      '--max-wait-seconds', '3',
    ], context)
    assert.equal(resumed.code, 0, resumed.err)
    assert.ok(resumed.out.includes('视频已保存'))
    assert.equal(server.requests.filter((item) => item.method === 'POST').length, 1)
    assert.equal(server.requests.filter((item) => item.url === '/media/resume.mp4').length, 1)
    const done = await readRecord(recordPath)
    assert.equal(done.status, 'downloaded')
    assert.equal(done.result.saved_file, savedPathFrom(resumed.out))
  } finally {
    await server.close()
    await removeTempDir(context.dir)
  }
})

test('create failure is recorded as unknown and never retried by status or resume', async () => {
  const context = await createContext('yiai-video-unknown-')
  const server = await startServer(async (req, res) => {
    if (req.method === 'POST' && req.url === '/api/v3/contents/generations/tasks') {
      sendJson(res, 500, { error: { message: 'upstream boom' } })
      return
    }
    sendJson(res, 404, { error: { message: 'not found' } })
  })
  try {
    await writeSharedConfig(context, { base_url: server.baseUrl, api_key: API_KEY })
    const failed = await runVideo([
      '--model', 'doubao-seedance-2-0-260128',
      '--prompt', 'do not resend',
      '--max-wait-seconds', '3',
      '--poll-interval-seconds', '0.05',
    ], context)
    assert.equal(failed.code, 1)
    assert.match(failed.err, /视频创建返回 HTTP 500/)
    assert.match(failed.err, /\[NO-AUTO-RETRY\]/)
    const jobId = jobIdFrom(failed.out)
    const record = await readRecord(recordPathFrom(failed.out))
    assert.equal(record.status, 'unknown')
    assert.equal(record.provider_task_id, null)
    assert.equal(record.http_status, 500)
    assert.equal(server.requests.length, 1)

    const status = await runVideo(['--job-status', jobId], context)
    assert.equal(status.code, 0)
    assert.match(status.out, /状态未知/)
    assert.equal(server.requests.length, 1)

    const resumed = await runVideo(['--resume', jobId, '--max-wait-seconds', '3'], context)
    assert.equal(resumed.code, 1)
    assert.match(resumed.err, /缺少 provider task ID/)
    assert.equal(server.requests.length, 1)
  } finally {
    await server.close()
    await removeTempDir(context.dir)
  }
})

test('status query failure stops immediately, records query_failed and can be resumed', async () => {
  const context = await createContext('yiai-video-query-failed-')
  let statusMode = 'fail'
  let statusCalls = 0
  const server = await startServer(async (req, res) => {
    if (req.method === 'POST' && req.url === '/v2/video_generation') {
      sendJson(res, 200, { task_id: 'mm-query' })
      return
    }
    if (req.method === 'GET' && req.url === '/v2/query/video_generation/mm-query') {
      statusCalls += 1
      if (statusMode === 'fail') {
        sendJson(res, 502, { error: { message: 'Upstream request failed' } })
        return
      }
      sendJson(res, 200, {
        task: {
          task_id: 'mm-query',
          status: 'succeeded',
          content: { url: `http://${req.headers.host}/media/query.mp4` },
        },
      })
      return
    }
    if (req.method === 'GET' && req.url === '/media/query.mp4') {
      res.writeHead(200, { 'Content-Type': 'video/mp4', 'Content-Length': MP4_BYTES.length })
      res.end(MP4_BYTES)
      return
    }
    sendJson(res, 404, { error: { message: 'not found' } })
  })
  try {
    await writeSharedConfig(context, { base_url: server.baseUrl, api_key: API_KEY })
    const failed = await runVideo([
      '--model', 'minimax-h3',
      '--prompt', 'status failure',
      '--duration', '5',
      '--resolution', '2K',
      '--aspect', '16:9',
      '--poll-interval-seconds', '0.05',
      '--max-wait-seconds', '5',
    ], context)
    assert.equal(failed.code, 1)
    assert.match(failed.err, /查询视频状态返回 HTTP 502/)
    assert.match(failed.err, /Upstream request failed/)
    assert.match(failed.out, /稍后用 --resume/)
    const jobId = jobIdFrom(failed.out)
    const recordPath = recordPathFrom(failed.out)
    const record = await readRecord(recordPath)
    assert.equal(record.status, 'query_failed')
    assert.equal(record.provider_task_id, 'mm-query')
    assert.match(record.error, /HTTP 502/)
    assert.equal(record.completed_at, null)
    assert.equal(server.requests.filter((item) => item.method === 'POST').length, 1)
    assert.equal(statusCalls, 1)

    statusMode = 'ok'
    const resumed = await runVideo([
      '--resume', jobId,
      '--poll-interval-seconds', '0.05',
      '--max-wait-seconds', '3',
    ], context)
    assert.equal(resumed.code, 0, resumed.err)
    assert.equal(server.requests.filter((item) => item.method === 'POST').length, 1)
    assert.equal(server.requests.filter((item) => item.url === '/media/query.mp4').length, 1)
    assert.equal(statusCalls, 2)
    const done = await readRecord(recordPath)
    assert.equal(done.status, 'downloaded')
    assert.equal(done.result.saved_file, savedPathFrom(resumed.out))
  } finally {
    await server.close()
    await removeTempDir(context.dir)
  }
})

test('dry-run needs no API key and does not create jobs or touch the network', async () => {
  const context = await createContext('yiai-video-dryrun-')
  const server = await startServer(async (req, res) => {
    sendJson(res, 200, { unexpected: true })
  })
  try {
    await writeSharedConfig(context, { base_url: server.baseUrl })
    const result = await runVideo([
      '--dry-run',
      '--model', 'doubao-seedance-2-0-260128',
      '--prompt', 'preview only',
      '--first-frame', 'https://example.com/first.png',
    ], context)
    assert.equal(result.code, 0, result.err)
    assert.match(result.out, /Dry run/)
    assert.match(result.out, /Provider: Seedance/)
    assert.match(result.out, /Create endpoint: .*api\/v3\/contents\/generations\/tasks/)
    assert.equal(server.requests.length, 0)
    await assert.rejects(fs.access(path.join(context.configDir, 'video-jobs')))
  } finally {
    await server.close()
    await removeTempDir(context.dir)
  }
})

function previewBodyFrom(output) {
  const marker = '请求体：'
  const index = output.indexOf(marker)
  assert.ok(index >= 0, `missing preview body in:\n${output}`)
  const text = output.slice(index + marker.length)
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  assert.ok(start >= 0 && end > start, `invalid preview JSON in:\n${output}`)
  return JSON.parse(text.slice(start, end + 1))
}

test('video config defaults drive CLI parameters and set-model preserves them', async () => {
  const context = await createContext('yiai-video-defaults-')
  const server = await startServer(async (req, res) => {
    sendJson(res, 200, { unexpected: true })
  })
  try {
    await writeSharedConfig(context, { base_url: server.baseUrl })
    await fs.writeFile(path.join(context.configDir, 'video-config.json'), `${JSON.stringify({
      default_model: 'minimax-h3',
      generation_defaults: {
        'minimax-h3': { duration: 5, resolution: '2K', aspect: '16:9' },
        'doubao-seedance-2-0-260128': { duration: -1, resolution: '720p', aspect: '16:9' },
      },
    }, null, 2)}\n`, 'utf8')

    const minimax = await runVideo(['--dry-run', '--prompt', 'ocean'], context)
    assert.equal(minimax.code, 0, minimax.err)
    const minimaxBody = previewBodyFrom(minimax.out)
    assert.equal(minimaxBody.model, 'minimax-h3')
    assert.equal(minimaxBody.duration, 5)
    assert.equal(minimaxBody.resolution, '2K')
    assert.equal(minimaxBody.ratio, '16:9')
    assert.match(minimax.out, /参数来源: duration=视频配置默认，resolution=视频配置默认，aspect=视频配置默认/)

    const seedance = await runVideo([
      '--dry-run',
      '--model', 'doubao-seedance-2-0-260128',
      '--prompt', 'ocean',
    ], context)
    assert.equal(seedance.code, 0, seedance.err)
    const seedanceBody = previewBodyFrom(seedance.out)
    assert.equal(seedanceBody.duration, -1)
    assert.equal(seedanceBody.resolution, '720p')
    assert.equal(seedanceBody.ratio, '16:9')

    const config = await runVideo(['--get-config'], context)
    assert.equal(config.code, 0)
    assert.match(config.out, /视频默认模型: minimax-h3/)
    assert.match(config.out, /视频默认参数（来自视频配置）: 时长 5 秒 \/ 分辨率 2K \/ 比例 16:9/)

    const selected = await runVideo(['--set-model', 'minimax-h3-max'], context)
    assert.equal(selected.code, 0, selected.err)
    const stored = JSON.parse(await fs.readFile(path.join(context.configDir, 'video-config.json'), 'utf8'))
    assert.equal(stored.default_model, 'minimax-h3-max')
    assert.deepEqual(stored.generation_defaults, {
      'minimax-h3': { duration: 5, resolution: '2K', aspect: '16:9' },
      'doubao-seedance-2-0-260128': { duration: -1, resolution: '720p', aspect: '16:9' },
    })
    assert.equal(server.requests.length, 0)
  } finally {
    await server.close()
    await removeTempDir(context.dir)
  }
})

test('CLI rejects missing MiniMax text ratio and invalid Seedance parameters before creating', async () => {
  const context = await createContext('yiai-video-params-')
  try {
    await writeSharedConfig(context, { base_url: 'https://yiai.example.com' })

    const missingRequired = await runVideo([
      '--dry-run',
      '--model', 'minimax-h3',
      '--prompt', 'ocean',
    ], context)
    assert.equal(missingRequired.code, 1)
    assert.match(missingRequired.err, /需要显式指定时长/)
    assert.match(missingRequired.err, /DSH 视频配置/)

    const missingRatio = await runVideo([
      '--dry-run',
      '--model', 'minimax-h3',
      '--prompt', 'ocean',
      '--duration', '5',
      '--resolution', '2K',
    ], context)
    assert.equal(missingRatio.code, 1)
    assert.match(missingRatio.err, /MiniMax H3 纯文本（t2va）必须显式指定具体宽高比/)
    assert.match(missingRatio.err, /不能使用 adaptive/)

    const withRatio = await runVideo([
      '--dry-run',
      '--model', 'minimax-h3',
      '--prompt', 'ocean',
      '--duration', '5',
      '--resolution', '2K',
      '--aspect', '16:9',
    ], context)
    assert.equal(withRatio.code, 0, withRatio.err)
    assert.equal(previewBodyFrom(withRatio.out).ratio, '16:9')

    const mini1080 = await runVideo([
      '--dry-run',
      '--model', 'doubao-seedance-2-0-mini-260615',
      '--prompt', 'ocean',
      '--resolution', '1080p',
    ], context)
    assert.equal(mini1080.code, 1)
    assert.match(mini1080.err, /分辨率可选值：480p、720p/)

    const seedanceAuto = await runVideo([
      '--dry-run',
      '--model', 'doubao-seedance-2-0-260128',
      '--prompt', 'ocean',
      '--duration', '-1',
    ], context)
    assert.equal(seedanceAuto.code, 0, seedanceAuto.err)
    assert.equal(previewBodyFrom(seedanceAuto.out).duration, -1)
  } finally {
    await removeTempDir(context.dir)
  }
})
