import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import http from 'node:http'
import path from 'node:path'
import {
  VIDEO_CONFIG_PATH,
  createVideoConfigHandler,
  getVideoConfigState,
  registerVideoConfigRoute,
  saveVideoConfig,
} from '../dsh/video-config-api.mjs'
import {
  cleanEnv,
  makeTempDir,
  removeTempDir,
  sendJson,
  startServer,
} from './helpers.mjs'

const API_KEY = 'sk-dsh-video-config-secret-8765'
const SEEDANCE = 'doubao-seedance-2-0-260128'
const SEEDANCE_MINI = 'doubao-seedance-2-0-mini-260615'
const MINIMAX = 'minimax-h3'

async function startHandlerServer(handler) {
  const server = http.createServer((req, res) => {
    Promise.resolve(handler(req, res)).catch((error) => {
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'application/json' })
      }
      if (!res.writableEnded) {
        res.end(JSON.stringify({ error: error?.message || String(error) }))
      }
    })
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const { port } = server.address()
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    async close() {
      server.closeAllConnections?.()
      await new Promise((resolve) => server.close(resolve))
    },
  }
}

test('DSH video config state reports model specs, saved defaults and never exposes credentials', async () => {
  const root = await makeTempDir()
  const modelServer = await startServer((req, res) => {
    sendJson(res, 200, {
      data: [
        { id: SEEDANCE },
        { id: SEEDANCE_MINI },
        { id: 'minimax-h3' },
        { id: 'minimax-h3-max' },
        { id: 'minimax-h3-lite' },
        { id: 'MiniMax-Hailuo-2.3' },
        { id: 'happyhorse-1.1-t2v' },
        { id: 'minimax-h3-image' },
        { id: 'MiniMax-M3' },
        { id: 'gpt-image-2' },
      ],
    })
  })
  try {
    const stateDir = path.join(root, 'state')
    const env = cleanEnv({
      YIAI_IMAGE_BASE_URL: modelServer.baseUrl,
      YIAI_IMAGE_API_KEY: API_KEY,
      YIAI_IMAGE_CONFIG_DIR: stateDir,
    })
    const options = { env, cwd: root, homeDir: root }
    await saveVideoConfig({
      model: SEEDANCE,
      defaults: { duration: '5', resolution: '720P', aspect: 'adaptive' },
    }, options)

    const state = await getVideoConfigState(options)
    assert.equal(state.defaultModel, SEEDANCE)
    assert.equal(state.defaultModelSource, 'config')
    assert.deepEqual(state.generationDefaults[SEEDANCE], {
      duration: 5,
      resolution: '720p',
      aspect: 'adaptive',
    })
    assert.deepEqual(state.models.map((model) => model.id), [
      SEEDANCE,
      SEEDANCE_MINI,
      'minimax-h3',
      'minimax-h3-max',
      'minimax-h3-lite',
      'MiniMax-Hailuo-2.3',
      'happyhorse-1.1-t2v',
    ])
    const seedance = state.models.find((model) => model.id === SEEDANCE)
    assert.equal(seedance.provider, 'seedance')
    assert.equal(seedance.familyLabel, 'Seedance 2.0')
    assert.deepEqual(seedance.spec.fields.resolution.options, ['480p', '720p', '1080p', '4k'])
    assert.equal(seedance.spec.fields.aspect.default, 'adaptive')
    assert.equal(seedance.spec.fields.duration.allowAuto, true)
    const mini = state.models.find((model) => model.id === SEEDANCE_MINI)
    assert.deepEqual(mini.spec.fields.resolution.options, ['480p', '720p'])
    const minimax = state.models.find((model) => model.id === 'minimax-h3')
    assert.deepEqual(minimax.spec.fields.resolution.options, ['768P', '2K'])
    assert.deepEqual(minimax.spec.fields.aspect.uiOptions, ['16:9', '4:3', '1:1', '3:4', '9:16', '21:9'])
    assert.ok(minimax.spec.fields.aspect.uiOptions.includes('adaptive') === false)
    assert.ok(minimax.spec.requiredForDefault.includes('aspect'))
    const minimaxMax = state.models.find((model) => model.id === 'minimax-h3-max')
    assert.equal(minimaxMax.spec.fields.resolution.default, null)
    assert.equal(minimaxMax.spec.fields.resolution.suggested, '768P')
    assert.deepEqual(minimaxMax.spec.fields.resolution.options, ['480P', '768P'])
    assert.equal(state.modelError, null)
    assert.equal(state.videoConfigPath, path.join(stateDir, 'video-config.json'))
    assert.ok(!JSON.stringify(state).includes(API_KEY))
    assert.ok(!JSON.stringify(state).includes('apiKey'))
    assert.equal(modelServer.requests.length, 1)
    assert.equal(modelServer.requests[0].url, '/v1/models')
    assert.equal(modelServer.requests[0].headers.authorization, `Bearer ${API_KEY}`)

    const missing = await getVideoConfigState({
      env: cleanEnv({ YIAI_IMAGE_CONFIG_DIR: stateDir }),
      cwd: root,
      homeDir: root,
    })
    assert.equal(missing.hasBase, false)
    assert.equal(missing.hasApiKey, false)
    assert.equal(missing.modelErrorCode, 'missing_credentials')
    assert.equal(missing.defaultModel, SEEDANCE)
    assert.equal(missing.models.length, 1)
    assert.equal(missing.models[0].id, SEEDANCE)
    assert.equal(modelServer.requests.length, 1)
  } finally {
    await modelServer.close()
    await removeTempDir(root)
  }
})

test('DSH video config uses video-specific credentials before shared config', async () => {
  const root = await makeTempDir()
  const sharedServer = await startServer((req, res) => {
    sendJson(res, 200, { data: [{ id: 'gpt-image-2' }] })
  })
  const videoServer = await startServer((req, res) => {
    sendJson(res, 200, { data: [{ id: SEEDANCE }] })
  })
  const videoKey = 'sk-dsh-own-video-secret-2222'
  try {
    const stateDir = path.join(root, 'state')
    await fs.mkdir(stateDir, { recursive: true })
    await fs.writeFile(path.join(stateDir, 'config.json'), JSON.stringify({
      base_url: sharedServer.baseUrl,
      api_key: 'sk-dsh-shared-video-secret-0000',
    }), 'utf8')
    await fs.writeFile(path.join(stateDir, 'video-config.json'), JSON.stringify({
      video_base_url: videoServer.baseUrl,
      video_api_key: videoKey,
    }), 'utf8')
    const state = await getVideoConfigState({
      env: cleanEnv({ YIAI_IMAGE_CONFIG_DIR: stateDir }),
      cwd: root,
      homeDir: root,
    })
    assert.equal(state.modelError, null)
    assert.deepEqual(state.models.map((model) => model.id), [SEEDANCE])
    assert.equal(videoServer.requests.length, 1)
    assert.equal(videoServer.requests[0].url, '/v1/models')
    assert.equal(videoServer.requests[0].headers.authorization, `Bearer ${videoKey}`)
    assert.equal(sharedServer.requests.length, 0)
    assert.equal(JSON.stringify(state).includes(videoKey), false)
  } finally {
    await videoServer.close()
    await sharedServer.close()
    await removeTempDir(root)
  }
})

test('DSH video config state re-reads /v1/models on every refresh request', async () => {
  const root = await makeTempDir()
  let visible = [{ id: MINIMAX }]
  const modelServer = await startServer((req, res) => {
    if (req.method === 'GET' && req.url === '/v1/models') {
      sendJson(res, 200, { data: visible })
      return
    }
    sendJson(res, 404, { error: { message: 'not found' } })
  })
  try {
    const options = {
      env: cleanEnv({
        YIAI_IMAGE_BASE_URL: modelServer.baseUrl,
        YIAI_IMAGE_API_KEY: API_KEY,
        YIAI_IMAGE_CONFIG_DIR: path.join(root, 'state'),
      }),
      cwd: root,
      homeDir: root,
    }
    let state = await getVideoConfigState(options)
    assert.deepEqual(state.models.map((model) => model.id), [MINIMAX])
    visible = [{ id: SEEDANCE }]
    state = await getVideoConfigState(options)
    assert.deepEqual(state.models.map((model) => model.id), [SEEDANCE])
    assert.equal(modelServer.requests.length, 2)
  } finally {
    await modelServer.close()
    await removeTempDir(root)
  }
})

test('video config state preserves defaults that are unsupported or not in the visible list', async () => {
  const root = await makeTempDir()
  let visible = [{ id: MINIMAX }]
  const modelServer = await startServer((req, res) => {
    if (req.method === 'GET' && req.url === '/v1/models') {
      sendJson(res, 200, { data: visible })
      return
    }
    sendJson(res, 404, { error: { message: 'not found' } })
  })
  try {
    const stateDir = path.join(root, 'state')
    await fs.mkdir(stateDir, { recursive: true })
    const configPath = path.join(stateDir, 'video-config.json')
    const env = cleanEnv({
      YIAI_IMAGE_BASE_URL: modelServer.baseUrl,
      YIAI_IMAGE_API_KEY: API_KEY,
      YIAI_IMAGE_CONFIG_DIR: stateDir,
    })
    const options = { env, cwd: root, homeDir: root }

    await fs.writeFile(configPath, JSON.stringify({ default_model: 'my-custom-video' }), 'utf8')
    let state = await getVideoConfigState(options)
    assert.equal(state.defaultModel, 'my-custom-video')
    assert.deepEqual(state.models.map((model) => model.id), ['my-custom-video', MINIMAX])
    assert.equal(state.models[0].unsupported, true)
    assert.equal(state.models[0].notInList, true)
    assert.equal(state.models[0].spec, null)
    assert.equal(state.models[1].id, MINIMAX)
    assert.equal(state.modelWarning, null)

    await fs.writeFile(configPath, JSON.stringify({
      default_model: SEEDANCE,
      generation_defaults: {
        [SEEDANCE]: { duration: 5, resolution: '720p', aspect: 'adaptive' },
      },
    }), 'utf8')
    state = await getVideoConfigState(options)
    assert.equal(state.models[0].id, SEEDANCE)
    assert.equal(state.models[0].unsupported, false)
    assert.equal(state.models[0].notInList, true)
    assert.equal(state.models[0].spec.familyLabel, 'Seedance 2.0')
    assert.deepEqual(state.generationDefaults[SEEDANCE], {
      duration: 5,
      resolution: '720p',
      aspect: 'adaptive',
    })
    assert.equal(state.modelWarning, null)

    visible = [{ id: 'gpt-image-2' }]
    state = await getVideoConfigState(options)
    assert.match(state.modelWarning, /没有已知的视频模型/)
    assert.equal(state.models.length, 1)
    assert.equal(state.models[0].id, SEEDANCE)
    assert.equal(state.models[0].notInList, true)
  } finally {
    await modelServer.close()
    await removeTempDir(root)
  }
})

test('saving DSH video config validates required MiniMax fields and model-specific options', async () => {
  const root = await makeTempDir()
  try {
    const stateDir = path.join(root, 'state')
    const options = {
      env: cleanEnv({ YIAI_IMAGE_CONFIG_DIR: stateDir }),
      cwd: root,
      homeDir: root,
    }
    const filePath = path.join(stateDir, 'video-config.json')

    const seedance = await saveVideoConfig({
      model: SEEDANCE,
      defaults: { duration: '-1', resolution: '1080p', aspect: '16:9' },
    }, options)
    assert.equal(seedance.defaultModel, SEEDANCE)
    assert.deepEqual(seedance.generationDefaults[SEEDANCE], {
      duration: -1,
      resolution: '1080p',
      aspect: '16:9',
    })

    const seedanceDefaults = await saveVideoConfig({
      model: SEEDANCE_MINI,
      defaults: {},
    }, options)
    assert.deepEqual(seedanceDefaults.generationDefaults[SEEDANCE_MINI], {
      duration: 5,
      resolution: '720p',
      aspect: 'adaptive',
    })

    await assert.rejects(
      saveVideoConfig({
        model: SEEDANCE_MINI,
        defaults: { duration: 5, resolution: '1080p', aspect: '16:9' },
      }, options),
      /分辨率可选值/,
    )
    await assert.rejects(
      saveVideoConfig({
        model: SEEDANCE,
        defaults: { duration: 31, resolution: '720p', aspect: '16:9' },
      }, options),
      /时长必须在 4 到 15 秒/,
    )
    await assert.rejects(
      saveVideoConfig({
        model: SEEDANCE,
        defaults: { duration: 5, resolution: '720p', aspect: '2:1' },
      }, options),
      /宽高比可选值/,
    )

    await assert.rejects(
      saveVideoConfig({
        model: MINIMAX,
        defaults: { duration: 5, resolution: '2K' },
      }, options),
      /必须设置 aspect/,
    )
    await assert.rejects(
      saveVideoConfig({
        model: MINIMAX,
        defaults: { duration: 5, resolution: '2K', aspect: 'adaptive' },
      }, options),
      /宽高比可选值/,
    )
    await assert.rejects(
      saveVideoConfig({
        model: MINIMAX,
        defaults: { duration: 3, resolution: '2K', aspect: '16:9' },
      }, options),
      /时长必须在 4 到 15 秒/,
    )
    await assert.rejects(
      saveVideoConfig({
        model: 'minimax-h3-image',
        defaults: { duration: 5, resolution: '2K', aspect: '16:9' },
      }, options),
      /不是当前视频插件支持的模型/,
    )
    await assert.rejects(
      saveVideoConfig({
        model: SEEDANCE,
        defaults: { duration: 5, resolution: '720p', aspect: '16:9', extra: true },
      }, options),
      /不支持字段 "extra"/,
    )

    const minimax = await saveVideoConfig({
      model: MINIMAX,
      defaults: { duration: '5', resolution: '2k', aspect: '16:9' },
    }, options)
    assert.deepEqual(minimax.generationDefaults[MINIMAX], {
      duration: 5,
      resolution: '2K',
      aspect: '16:9',
    })
    const minimaxMax = await saveVideoConfig({
      model: 'minimax-h3-max',
      defaults: { duration: 5, resolution: '480P', aspect: '9:16' },
    }, options)
    assert.deepEqual(minimaxMax.generationDefaults['minimax-h3-max'], {
      duration: 5,
      resolution: '480P',
      aspect: '9:16',
    })

    const stored = JSON.parse(await fs.readFile(filePath, 'utf8'))
    assert.equal(stored.default_model, 'minimax-h3-max')
    assert.deepEqual(stored.generation_defaults[SEEDANCE], {
      duration: -1,
      resolution: '1080p',
      aspect: '16:9',
    })
    assert.deepEqual(stored.generation_defaults[SEEDANCE_MINI], {
      duration: 5,
      resolution: '720p',
      aspect: 'adaptive',
    })
    assert.deepEqual(stored.generation_defaults[MINIMAX], {
      duration: 5,
      resolution: '2K',
      aspect: '16:9',
    })
    assert.equal(Object.hasOwn(stored, 'api_key'), false)
  } finally {
    await removeTempDir(root)
  }
})

test('the DSH video config route serves GET and POST', async () => {
  const root = await makeTempDir()
  const modelServer = await startServer((req, res) => {
    sendJson(res, 200, { data: [{ id: SEEDANCE }, { id: MINIMAX }] })
  })
  let handlerServer
  try {
    const stateDir = path.join(root, 'state')
    const env = cleanEnv({
      YIAI_IMAGE_BASE_URL: modelServer.baseUrl,
      YIAI_IMAGE_API_KEY: API_KEY,
      YIAI_IMAGE_CONFIG_DIR: stateDir,
    })
    const handler = createVideoConfigHandler({
      env,
      cwd: root,
      homeDir: root,
    })
    handlerServer = await startHandlerServer(handler)
    const url = `${handlerServer.baseUrl}${VIDEO_CONFIG_PATH}`

    const getResponse = await fetch(url)
    assert.equal(getResponse.status, 200)
    assert.match(getResponse.headers.get('content-type') || '', /application\/json/)
    assert.equal(getResponse.headers.get('cache-control'), 'no-store')
    const before = await getResponse.json()
    assert.deepEqual(before.models.map((model) => model.id), [SEEDANCE, MINIMAX])
    assert.equal(before.defaultModel, null)

    const postResponse = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model: MINIMAX,
        defaults: { duration: 5, resolution: '2K', aspect: '16:9' },
      }),
    })
    assert.equal(postResponse.status, 200)
    const saved = await postResponse.json()
    assert.equal(saved.defaultModel, MINIMAX)
    assert.deepEqual(saved.generationDefaults[MINIMAX], {
      duration: 5,
      resolution: '2K',
      aspect: '16:9',
    })

    const invalid = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model: MINIMAX,
        defaults: { duration: 5, resolution: '2K', aspect: 'adaptive' },
      }),
    })
    assert.equal(invalid.status, 400)
    assert.match((await invalid.json()).error, /宽高比可选值/)

    const invalidJson = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{',
    })
    assert.equal(invalidJson.status, 400)
    assert.equal((await invalidJson.json()).code, 'invalid_json')

    const wrongType = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'text/plain' },
      body: 'x',
    })
    assert.equal(wrongType.status, 415)

    const wrongMethod = await fetch(url, { method: 'PUT' })
    assert.equal(wrongMethod.status, 405)
    assert.equal(wrongMethod.headers.get('allow'), 'GET, POST')
  } finally {
    if (handlerServer) await handlerServer.close()
    await modelServer.close()
    await removeTempDir(root)
  }
})

test('the video host route is registered as an exact authenticated endpoint', () => {
  let registration
  let effectLabel
  const ctx = {
    webServer: {
      register(options) {
        registration = options
        return () => {}
      },
    },
    effect(callback, label) {
      effectLabel = label
      return callback()
    },
  }
  registerVideoConfigRoute(ctx)
  assert.equal(VIDEO_CONFIG_PATH, '/yiai-tools/video-config')
  assert.equal(registration.kind, 'exact')
  assert.equal(registration.path, VIDEO_CONFIG_PATH)
  assert.equal(typeof registration.handler, 'function')
  assert.equal(registration.auth, 'required')
  assert.match(effectLabel, /GET\/POST \/yiai-tools\/video-config/)
})
