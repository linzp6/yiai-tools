import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import http from 'node:http'
import path from 'node:path'
import {
  IMAGE_CONFIG_PATH,
  createImageConfigHandler,
  getImageConfigState,
  profileCapabilities,
  registerImageConfigRoute,
  saveImageConfig,
} from '../dsh/image-config-api.mjs'
import {
  cleanEnv,
  makeTempDir,
  removeTempDir,
  sendJson,
  startServer,
} from './helpers.mjs'

const API_KEY = 'sk-dsh-image-config-secret-4321'

test('image configuration advertises masks only for the verified model profiles', () => {
  const profiles = profileCapabilities()
  assert.equal(profiles['gpt-image'].supportsMask, true)
  assert.equal(profiles.grok.supportsMask, false)
  assert.equal(profiles.generic.supportsMask, false)
})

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

test('DSH image config state reports model candidates and never exposes credentials', async () => {
  const root = await makeTempDir()
  const modelServer = await startServer((req, res) => {
    sendJson(res, 200, {
      data: [
        { id: 'gpt-image-2' },
        { id: 'gemini-3-pro-image' },
        { id: 'grok-imagine-image' },
        { id: 'gpt-5.6-luna' },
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
    await saveImageConfig({
      model: 'gpt-image-2',
      defaults: {
        mode: 'ratio',
        aspect: '9:16',
        resolution: '1K',
        quality: 'high',
        background: 'opaque',
        output_format: 'png',
      },
    }, options)

    const state = await getImageConfigState(options)
    assert.equal(state.defaultModel, 'gpt-image-2')
    assert.equal(state.defaultModelSource, 'config')
    assert.equal(state.defaultProfileId, 'gpt-image')
    assert.deepEqual(state.generationDefaults['gpt-image'], {
      aspect: '9:16',
      resolution: '1K',
      quality: 'high',
      background: 'opaque',
      output_format: 'png',
    })
    assert.deepEqual(state.models.map((model) => model.id), [
      'gpt-image-2',
      'gemini-3-pro-image',
      'grok-imagine-image',
    ])
    assert.equal(state.models[0].profileId, 'gpt-image')
    assert.equal(state.models[2].profileId, 'grok')
    assert.equal(state.profiles['gpt-image'].supportsAspect, true)
    assert.equal(state.profiles['gpt-image'].supportsQuality, true)
    assert.equal(state.profiles['gpt-image'].outputFormatValues.includes('gif'), true)
    assert.equal(state.profiles.grok.supportsAspect, true)
    assert.equal(state.profiles.grok.supportsQuality, false)
    assert.equal(state.profiles.generic.supportsAspect, false)
    assert.equal(state.profiles.generic.supportsQuality, true)
    assert.equal(state.modelError, null)
    assert.equal(JSON.stringify(state).includes(API_KEY), false)

    assert.equal(modelServer.requests.length, 1)
    assert.equal(modelServer.requests[0].url, '/v1/models')
    assert.equal(modelServer.requests[0].headers.authorization, `Bearer ${API_KEY}`)

    const missing = await getImageConfigState({
      env: cleanEnv({ YIAI_IMAGE_CONFIG_DIR: stateDir }),
      cwd: root,
      homeDir: root,
    })
    assert.equal(missing.hasBase, false)
    assert.equal(missing.hasApiKey, false)
    assert.equal(missing.modelErrorCode, 'missing_credentials')
    assert.deepEqual(missing.models, [])
    assert.equal(modelServer.requests.length, 1)
  } finally {
    await modelServer.close()
    await removeTempDir(root)
  }
})

test('DSH image config uses image-specific credentials before shared config', async () => {
  const root = await makeTempDir()
  const sharedServer = await startServer((req, res) => {
    sendJson(res, 200, { data: [{ id: 'grok-imagine-image' }] })
  })
  const imageServer = await startServer((req, res) => {
    sendJson(res, 200, { data: [{ id: 'gpt-image-2' }] })
  })
  const imageKey = 'sk-dsh-own-image-secret-1111'
  try {
    const stateDir = path.join(root, 'state')
    await fs.mkdir(stateDir, { recursive: true })
    await fs.writeFile(path.join(stateDir, 'config.json'), JSON.stringify({
      base_url: sharedServer.baseUrl,
      api_key: 'sk-dsh-shared-image-secret-0000',
      image_base_url: imageServer.baseUrl,
      image_api_key: imageKey,
    }), 'utf8')
    const state = await getImageConfigState({
      env: cleanEnv({ YIAI_IMAGE_CONFIG_DIR: stateDir }),
      cwd: root,
      homeDir: root,
    })
    assert.equal(state.modelError, null)
    assert.deepEqual(state.models.map((model) => model.id), ['gpt-image-2'])
    assert.equal(imageServer.requests.length, 1)
    assert.equal(imageServer.requests[0].url, '/v1/models')
    assert.equal(imageServer.requests[0].headers.authorization, `Bearer ${imageKey}`)
    assert.equal(sharedServer.requests.length, 0)
    assert.equal(JSON.stringify(state).includes(imageKey), false)
  } finally {
    await imageServer.close()
    await sharedServer.close()
    await removeTempDir(root)
  }
})

test('DSH image config state re-reads /v1/models on every refresh request', async () => {
  const root = await makeTempDir()
  let visible = [{ id: 'gpt-image-2' }]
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
    let state = await getImageConfigState(options)
    assert.deepEqual(state.models.map((model) => model.id), ['gpt-image-2'])
    visible = [{ id: 'gemini-3-pro-image' }]
    state = await getImageConfigState(options)
    assert.deepEqual(state.models.map((model) => model.id), ['gemini-3-pro-image'])
    assert.equal(modelServer.requests.length, 2)
  } finally {
    await modelServer.close()
    await removeTempDir(root)
  }
})

test('saving DSH image config validates, persists and clears per-profile defaults', async () => {
  const root = await makeTempDir()
  try {
    const stateDir = path.join(root, 'state')
    const env = cleanEnv({ YIAI_IMAGE_CONFIG_DIR: stateDir })
    const options = { env, cwd: root, homeDir: root }
    const filePath = path.join(stateDir, 'config.json')

    const saved = await saveImageConfig({
      model: 'gpt-image-2',
      defaults: {
        mode: 'ratio',
        aspect: '9:16',
        resolution: '1K',
        quality: 'high',
        background: 'transparent',
        output_format: 'png',
      },
    }, options)
    assert.equal(saved.defaultModel, 'gpt-image-2')
    assert.equal(saved.defaultModelSource, 'config')
    assert.deepEqual(saved.generationDefaults['gpt-image'], {
      aspect: '9:16',
      resolution: '1K',
      quality: 'high',
      background: 'transparent',
      output_format: 'png',
    })

    await saveImageConfig({
      model: 'grok-imagine-image',
      defaults: { mode: 'ratio', aspect: '16:9', resolution: '2K' },
    }, options)
    let stored = JSON.parse(await fs.readFile(filePath, 'utf8'))
    assert.equal(stored.default_model, 'grok-imagine-image')
    assert.deepEqual(stored.generation_defaults, {
      'gpt-image': {
        aspect: '9:16',
        resolution: '1K',
        quality: 'high',
        background: 'transparent',
        output_format: 'png',
      },
      grok: { aspect: '16:9', resolution: '2K' },
    })
    assert.equal(Object.hasOwn(stored, 'api_key'), false)

    await assert.rejects(
      saveImageConfig({
        model: 'gpt-image-2',
        defaults: { mode: 'ratio' },
      }, options),
      /至少设置 aspect 或 resolution 之一/,
    )
    await assert.rejects(
      saveImageConfig({
        model: 'grok-imagine-image',
        defaults: { mode: 'none', quality: 'high' },
      }, options),
      /不支持字段 "quality"/,
    )
    await assert.rejects(
      saveImageConfig({
        model: 'gpt-image-2',
        defaults: { mode: 'none' },
        extra: true,
      }, options),
      /不支持字段 "extra"/,
    )

    stored = JSON.parse(await fs.readFile(filePath, 'utf8'))
    assert.deepEqual(stored.generation_defaults, {
      'gpt-image': {
        aspect: '9:16',
        resolution: '1K',
        quality: 'high',
        background: 'transparent',
        output_format: 'png',
      },
      grok: { aspect: '16:9', resolution: '2K' },
    })

    const partial = await saveImageConfig({
      model: 'grok-imagine-image',
      defaults: { mode: 'ratio', aspect: '4:3' },
    }, options)
    assert.deepEqual(partial.generationDefaults.grok, { aspect: '4:3' })
    stored = JSON.parse(await fs.readFile(filePath, 'utf8'))
    assert.deepEqual(stored.generation_defaults.grok, { aspect: '4:3' })

    const clearedGpt = await saveImageConfig({
      model: 'gpt-image-2',
      defaults: { mode: 'none' },
    }, options)
    assert.equal(clearedGpt.generationDefaults['gpt-image'], undefined)
    assert.deepEqual(clearedGpt.generationDefaults.grok, { aspect: '4:3' })
    stored = JSON.parse(await fs.readFile(filePath, 'utf8'))
    assert.deepEqual(stored.generation_defaults, {
      grok: { aspect: '4:3' },
    })

    const clearedAll = await saveImageConfig({
      model: 'grok-imagine-image',
      defaults: { mode: 'none' },
    }, options)
    assert.deepEqual(clearedAll.generationDefaults, {})
    stored = JSON.parse(await fs.readFile(filePath, 'utf8'))
    assert.equal(Object.hasOwn(stored, 'generation_defaults'), false)
  } finally {
    await removeTempDir(root)
  }
})

test('the DSH config route serves GET and POST', async () => {
  const root = await makeTempDir()
  const modelServer = await startServer((req, res) => {
    sendJson(res, 200, { data: [{ id: 'gpt-image-2' }] })
  })
  let handlerServer
  try {
    const stateDir = path.join(root, 'state')
    const env = cleanEnv({
      YIAI_IMAGE_BASE_URL: modelServer.baseUrl,
      YIAI_IMAGE_API_KEY: API_KEY,
      YIAI_IMAGE_CONFIG_DIR: stateDir,
    })
    const handler = createImageConfigHandler({
      env,
      cwd: root,
      homeDir: root,
    })
    handlerServer = await startHandlerServer(handler)
    const url = `${handlerServer.baseUrl}${IMAGE_CONFIG_PATH}`

    const getResponse = await fetch(url)
    assert.equal(getResponse.status, 200)
    assert.match(getResponse.headers.get('content-type') || '', /application\/json/)
    assert.equal(getResponse.headers.get('cache-control'), 'no-store')
    const before = await getResponse.json()
    assert.equal(before.defaultModel, 'gpt-image-2')
    assert.deepEqual(before.models.map((model) => model.id), ['gpt-image-2'])

    const postResponse = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model: 'gpt-image-2',
        defaults: {
          mode: 'ratio',
          aspect: '9:16',
          resolution: '1K',
          quality: 'high',
        },
      }),
    })
    assert.equal(postResponse.status, 200)
    const saved = await postResponse.json()
    assert.equal(saved.defaultModel, 'gpt-image-2')
    assert.deepEqual(saved.generationDefaults['gpt-image'], {
      aspect: '9:16',
      resolution: '1K',
      quality: 'high',
    })
    const stored = JSON.parse(await fs.readFile(path.join(stateDir, 'config.json'), 'utf8'))
    assert.deepEqual(stored.generation_defaults['gpt-image'], {
      aspect: '9:16',
      resolution: '1K',
      quality: 'high',
    })

    const invalid = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model: 'gpt-image-2',
        defaults: { mode: 'ratio' },
      }),
    })
    assert.equal(invalid.status, 400)
    assert.match((await invalid.json()).error, /至少设置 aspect 或 resolution 之一/)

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

test('the host route is registered as an exact authenticated endpoint', () => {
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
  registerImageConfigRoute(ctx)
  assert.equal(IMAGE_CONFIG_PATH, '/yiai-tools/config')
  assert.equal(registration.kind, 'exact')
  assert.equal(registration.path, IMAGE_CONFIG_PATH)
  assert.equal(typeof registration.handler, 'function')
  assert.equal(registration.auth, 'required')
  assert.match(effectLabel, /yiai-tools/)
})
