import test from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import http from 'node:http'
import path from 'node:path'
import {
  WORKBENCH_LIBRARY_LIMIT,
  WORKBENCH_MAX_COUNT,
  WORKBENCH_PATH,
  WORKBENCH_REFERENCE_LIMIT_BYTES,
  createWorkbenchHandler,
  registerWorkbenchRoute,
} from '../dsh/workbench-api.mjs'
import {
  PNG_BYTES,
  cleanEnv,
  encodePngRgba,
  jsonResult,
  makeMaskPng,
  makeTempDir,
  removeTempDir,
  sendJson,
  startServer,
} from './helpers.mjs'
import {
  JobStore,
  jobFilePath,
} from '../plugins/yiai-image-gen/skills/yiai-image-gen/scripts/lib/jobs.mjs'
import { invertMaskAlpha } from '../plugins/yiai-image-gen/skills/yiai-image-gen/scripts/lib/mask.mjs'

const SESSION_A = 'session-workbench-a'
const SESSION_B = 'session-workbench-b'
const API_KEY = 'sk-workbench-secret-9876'

function newSubmissionId() {
  return `yiai-wb-${crypto.randomBytes(16).toString('hex')}`
}

function sessionOwner(sessionId) {
  return crypto.createHash('sha256').update(`yiai-workbench\0${sessionId}`).digest('hex')
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function waitFor(check, { timeoutMs = 5_000, intervalMs = 20 } = {}) {
  const deadline = Date.now() + timeoutMs
  let lastError
  while (Date.now() < deadline) {
    try {
      const result = await check()
      if (result) return result
    } catch (error) {
      lastError = error
    }
    await sleep(intervalMs)
  }
  throw lastError || new Error('timed out waiting for workbench state')
}

async function startHandlerServer(handler) {
  const server = http.createServer((req, res) => {
    Promise.resolve(handler(req, res)).catch((error) => {
      if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'application/json' })
      if (!res.writableEnded) res.end(JSON.stringify({ error: error?.message || String(error) }))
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

async function postWorkbench(baseUrl, payload, session = SESSION_A) {
  const url = new URL(serverUrl(baseUrl) + WORKBENCH_PATH)
  url.searchParams.set('action', 'jobs')
  url.searchParams.set('sessionId', session)
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return { status: response.status, json: await response.json() }
}

async function getWorkbench(baseUrl, action, query, session = SESSION_A) {
  const url = new URL(serverUrl(baseUrl) + WORKBENCH_PATH)
  url.searchParams.set('action', action)
  url.searchParams.set('sessionId', session)
  for (const [key, value] of Object.entries(query || {})) url.searchParams.set(key, value)
  const response = await fetch(url, { cache: 'no-store' })
  return { status: response.status, json: await response.json() }
}

function serverUrl(baseUrl) {
  return String(baseUrl).replace(/\/+$/, '')
}

async function setup(t, options = {}) {
  const root = await makeTempDir('yiai-workbench-test-')
  const stateDir = path.join(root, 'state')
  const env = cleanEnv({
    YIAI_IMAGE_CONFIG_DIR: stateDir,
    ...options.env,
  })
  const sessions = new Map([
    [SESSION_A, { id: SESSION_A, cwd: root }],
    [SESSION_B, { id: SESSION_B, cwd: path.join(root, 'other-workspace') }],
  ])
  const workingDirectory = {
    defaultDirectory: root,
    get: (session) => session.cwd,
  }
  const handler = createWorkbenchHandler({
    sessions: { get: (id) => sessions.get(id) },
    workingDirectory,
    env,
    homeDir: root,
    ...options.handlerOptions,
  })
  const server = await startHandlerServer(handler)
  t.after(async () => {
    await server.close()
    await removeTempDir(root)
  })

  function apiUrl(action, { session = SESSION_A, query = {} } = {}) {
    const url = new URL(server.baseUrl + WORKBENCH_PATH)
    url.searchParams.set('action', action)
    url.searchParams.set('sessionId', session)
    for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value)
    return url
  }

  async function getJson(action, query, session) {
    const response = await fetch(apiUrl(action, { session, query }), { cache: 'no-store' })
    return { response, json: await response.json() }
  }

  async function postJson(action, payload, session) {
    const body = action === 'jobs' && payload && payload.submissionId === undefined
      ? { ...payload, submissionId: newSubmissionId() }
      : payload
    const response = await fetch(apiUrl(action, { session }), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    return { response, json: await response.json() }
  }

  async function upload(bytes, session, contentType = 'image/png') {
    const response = await fetch(apiUrl('reference', { session }), {
      method: 'POST',
      headers: { 'content-type': contentType },
      body: bytes,
    })
    return { response, json: await response.json() }
  }

  async function uploadMask(bytes, session, contentType = 'image/png') {
    const response = await fetch(apiUrl('mask', { session }), {
      method: 'POST',
      headers: { 'content-type': contentType },
      body: bytes,
    })
    return { response, json: await response.json() }
  }

  return {
    root,
    stateDir,
    env,
    sessions,
    workingDirectory,
    defaultOutput: path.join(root, 'yiai-image-gen'),
    fallbackOutput: path.join(root, 'yiai-images'),
    sessions,
    server,
    apiUrl,
    getJson,
    postJson,
    upload,
    uploadMask,
  }
}

test('the workbench route is exact, authenticated and guarded by an effect', () => {
  let registration
  let effectLabel
  let callback
  const ctx = {
    webServer: {
      register(options) {
        registration = options
        return () => {}
      },
    },
    sessions: { get: () => undefined },
    workingDirectory: { get: () => undefined },
    effect(effect, label) {
      effectLabel = label
      callback = effect
      return effect()
    },
  }
  registerWorkbenchRoute(ctx)
  assert.equal(typeof callback, 'function')
  assert.equal(WORKBENCH_PATH, '/yiai-tools/workbench')
  assert.equal(registration.kind, 'exact')
  assert.equal(registration.path, WORKBENCH_PATH)
  assert.equal(registration.auth, 'required')
  assert.equal(typeof registration.handler, 'function')
  assert.match(effectLabel, /yiai-tools/)
})

test('the workbench library exposes readable generated images without leaking local paths', async (t) => {
  const { root, defaultOutput, fallbackOutput, getJson } = await setup(t)
  const legacyGlobalOutput = path.join(root, 'Pictures', 'yiai-image-gen')
  await fs.mkdir(defaultOutput, { recursive: true })
  await fs.mkdir(fallbackOutput, { recursive: true })
  await fs.mkdir(legacyGlobalOutput, { recursive: true })
  await fs.writeFile(path.join(defaultOutput, 'generated-alpha.png'), PNG_BYTES)
  await fs.writeFile(path.join(defaultOutput, 'not-an-image.png'), 'not an image')
  await fs.writeFile(path.join(root, 'outside.png'), PNG_BYTES)
  await fs.writeFile(path.join(legacyGlobalOutput, 'another-workspaces-image.png'), PNG_BYTES)
  const gif = Buffer.concat([Buffer.from('GIF89a'), Buffer.alloc(20)])
  await fs.writeFile(path.join(fallbackOutput, 'generated-beta.gif'), gif)

  const { response, json } = await getJson('library')
  assert.equal(response.status, 200)
  assert.equal(json.items.length, 2)
  assert.equal(json.total, 2)
  assert.equal(json.truncated, false)
  assert.ok(json.items.every((item) => /^[a-f0-9]{64}$/.test(item.id)))
  assert.ok(json.items.every((item) => item.source === 'generated'))
  const png = json.items.find((item) => item.mime === 'image/png')
  const gifItem = json.items.find((item) => item.mime === 'image/gif')
  assert.equal(png.bytes, PNG_BYTES.length)
  assert.equal(png.canReference, true)
  assert.equal(gifItem.canReference, false)
  assert.equal(JSON.stringify(json).includes(root), false)
  assert.equal(JSON.stringify(json).includes('generated-alpha'), false)
  assert.equal(JSON.stringify(json).includes('not-an-image'), false)

  const assetResponse = await fetch(new URL(
    `/yiai-tools/workbench?action=asset&sessionId=${SESSION_A}&id=${png.id}`,
    `http://${new URL(response.url).host}`,
  ))
  assert.equal(assetResponse.status, 200)
  assert.equal(assetResponse.headers.get('content-type'), 'image/png')
  assert.equal(assetResponse.headers.get('x-content-type-options'), 'nosniff')
  assert.equal(assetResponse.headers.get('content-disposition'), null)
  assert.deepEqual(Buffer.from(await assetResponse.arrayBuffer()), PNG_BYTES)

  const downloadResponse = await fetch(new URL(
    `/yiai-tools/workbench?action=asset&sessionId=${SESSION_A}&id=${png.id}&download=1`,
    `http://${new URL(response.url).host}`,
  ))
  assert.equal(downloadResponse.status, 200)
  assert.equal(downloadResponse.headers.get('content-type'), 'image/png')
  assert.equal(
    downloadResponse.headers.get('content-disposition'),
    `attachment; filename="yiai-image-${png.id.slice(0, 12)}.png"`,
  )
  assert.deepEqual(Buffer.from(await downloadResponse.arrayBuffer()), PNG_BYTES)

  for (const badId of [
    '../outside.png',
    'not-an-id',
    encodeURIComponent(path.join(root, 'outside.png')),
  ]) {
    const missing = await fetch(new URL(
      `/yiai-tools/workbench?action=asset&sessionId=${SESSION_A}&id=${badId}`,
      `http://${new URL(response.url).host}`,
    ))
    assert.equal(missing.status, 404)
    assert.equal((await missing.json()).code, 'asset_not_found')
  }

  const wrongMethod = await fetch(`http://${new URL(response.url).host}${WORKBENCH_PATH}?action=library&sessionId=${SESSION_A}`, {
    method: 'PUT',
  })
  assert.equal(wrongMethod.status, 405)
  assert.equal(wrongMethod.headers.get('allow'), 'GET, POST')
})

test('uploaded references are validated, content-addressed and private to their session', async (t) => {
  const { getJson, upload, apiUrl } = await setup(t)
  const first = await upload(PNG_BYTES, SESSION_A)
  assert.equal(first.response.status, 201)
  assert.equal(first.json.asset.source, 'upload')
  assert.equal(first.json.asset.mime, 'image/png')
  assert.equal(first.json.asset.canReference, true)
  assert.equal(first.json.asset.bytes, PNG_BYTES.length)

  const again = await upload(PNG_BYTES, SESSION_A)
  assert.equal(again.response.status, 201)
  assert.equal(again.json.asset.id, first.json.asset.id)

  const library = await getJson('library')
  assert.ok(library.json.items.some((item) => item.id === first.json.asset.id && item.source === 'upload'))
  const assetResponse = await fetch(apiUrl('asset', { query: { id: first.json.asset.id } }))
  assert.equal(assetResponse.status, 200)
  assert.deepEqual(Buffer.from(await assetResponse.arrayBuffer()), PNG_BYTES)

  const text = await upload(Buffer.from('not an image'), SESSION_A, 'image/png')
  assert.equal(text.response.status, 415)
  assert.equal(text.json.code, 'reference_image_type')
  const gif = await upload(Buffer.concat([Buffer.from('GIF89a'), Buffer.alloc(20)]), SESSION_A)
  assert.equal(gif.response.status, 415)
  assert.equal(gif.json.code, 'reference_image_type')

  const otherSession = await fetch(apiUrl('asset', { session: SESSION_B, query: { id: first.json.asset.id } }))
  assert.equal(otherSession.status, 404)
  assert.equal((await otherSession.json()).code, 'asset_not_found')

  const tooLarge = await new Promise((resolve, reject) => {
    const request = http.request(apiUrl('reference'), {
      method: 'POST',
      headers: {
        'content-type': 'application/octet-stream',
        'content-length': String(WORKBENCH_REFERENCE_LIMIT_BYTES + 1),
      },
    }, (response) => {
      const chunks = []
      response.on('data', (chunk) => chunks.push(chunk))
      response.on('end', () => resolve({
        status: response.statusCode,
        json: JSON.parse(Buffer.concat(chunks).toString('utf8')),
      }))
    })
    request.on('error', reject)
    request.end(Buffer.alloc(1024))
  })
  assert.equal(tooLarge.status, 413)
  assert.equal(tooLarge.json.code, 'reference_too_large')
})

test('job submission maps ordered references and generation parameters to the official CLI', async (t) => {
  const uploaded = []
  let release
  const gate = new Promise((resolve) => { release = resolve })
  const calls = []
  const { upload, postJson, root } = await setup(t, {
    handlerOptions: {
      async runJob(argv, options) {
        calls.push({ argv, options })
        options.onJobCreated({
          jobId: options.jobId,
          jobPath: path.join(root, `${options.jobId}.json`),
        })
        await gate
        return 0
      },
    },
  })

  const first = await upload(PNG_BYTES, SESSION_A)
  const secondBytes = Buffer.concat([PNG_BYTES, Buffer.from([0, 0, 0, 0])])
  const second = await upload(secondBytes, SESSION_A)
  uploaded.push(first.json.asset, second.json.asset)
  assert.notEqual(uploaded[0].id, uploaded[1].id)

  const submitted = await postJson('jobs', {
    prompt: '把两张图合成一张海报',
    model: 'gpt-image-2',
    count: 2,
    references: uploaded.map((asset) => asset.id),
    aspect: '16:9',
    resolution: '2K',
    quality: 'high',
    background: 'opaque',
    outputFormat: 'webp',
  })
  assert.equal(submitted.response.status, 202)
  assert.match(submitted.json.jobId, /^yiai-wb-[a-f0-9]{32}$/)
  assert.equal(calls.length, 1)
  const { argv, options } = calls[0]
  assert.equal(argv[argv.indexOf('--prompt') + 1], '把两张图合成一张海报')
  assert.equal(argv[argv.indexOf('--output-dir') + 1], path.join(root, 'yiai-image-gen'))
  assert.equal(argv[argv.indexOf('--model') + 1], 'gpt-image-2')
  assert.equal(argv[argv.indexOf('--aspect') + 1], '16:9')
  assert.equal(argv[argv.indexOf('--resolution') + 1], '2K')
  assert.equal(argv[argv.indexOf('--quality') + 1], 'high')
  assert.equal(argv[argv.indexOf('--background') + 1], 'opaque')
  assert.equal(argv[argv.indexOf('--output-format') + 1], 'webp')
  assert.equal(argv[argv.indexOf('--count') + 1], '2')
  assert.equal(argv[argv.indexOf('--concurrency') + 1], '1')
  assert.ok(argv.includes('--edit'))
  const imagePaths = argv
    .map((value, index) => (value === '--image' ? argv[index + 1] : null))
    .filter(Boolean)
  assert.equal(imagePaths.length, 2)
  assert.deepEqual(await fs.readFile(imagePaths[0]), PNG_BYTES)
  assert.deepEqual(await fs.readFile(imagePaths[1]), secondBytes)
  assert.equal(options.cwd, root)
  assert.equal(typeof options.onJobCreated, 'function')
  assert.equal(options.jobId, submitted.json.jobId)
  assert.equal(options.workbenchOwner, sessionOwner(SESSION_A))

  const duplicate = await postJson('jobs', {
    prompt: '重复点击不应再次付费',
    model: 'gpt-image-2',
    count: 1,
  })
  assert.equal(duplicate.response.status, 409)
  assert.equal(duplicate.json.code, 'workbench_job_active')
  assert.equal(calls.length, 1)
  release()
  await waitFor(async () => {
    await sleep(20)
    return true
  })

  assert.equal(WORKBENCH_MAX_COUNT, 4)
  assert.ok(WORKBENCH_LIBRARY_LIMIT >= 100)
})

test('invalid workbench job requests fail before invoking the paid runner', async (t) => {
  const calls = []
  const { postJson, server, apiUrl } = await setup(t, {
    handlerOptions: {
      async runJob(argv, options) {
        calls.push(argv)
        options.err('错误: 模拟预检失败，未发起请求。')
        return 2
      },
    },
  })
  for (const [payload, code] of [
    [{ prompt: '   ' }, 'invalid_prompt'],
    [{ prompt: 'ok', count: 5 }, 'invalid_count'],
    [{ prompt: 'ok', references: ['../../outside'] }, 'invalid_reference'],
    [{ prompt: 'ok', unexpected: true }, 'invalid_request'],
  ]) {
    const { response, json } = await postJson('jobs', payload)
    assert.equal(response.status, 400)
    assert.equal(json.code, code)
  }
  assert.equal(calls.length, 0)

  const failed = await postJson('jobs', { prompt: '模拟预检' })
  assert.equal(failed.response.status, 400)
  assert.equal(failed.json.code, 'generation_not_started')
  assert.match(failed.json.error, /模拟预检失败/)
  assert.equal(calls.length, 1)

  const wrongType = await fetch(apiUrl('jobs'), {
    method: 'POST',
    headers: { 'content-type': 'text/plain' },
    body: JSON.stringify({ prompt: 'ok' }),
  })
  assert.equal(wrongType.status, 415)
  const wrongAction = await fetch(`${server.baseUrl}${WORKBENCH_PATH}?action=other&sessionId=${SESSION_A}`)
  assert.equal(wrongAction.status, 400)
})

test('the real CLI submits one generation, exposes only safe results and reuses a reference for edit', async (t) => {
  const upstream = await startServer((req, res) => sendJson(res, 200, jsonResult()))
  t.after(() => upstream.close())
  const { upload, postJson, getJson, apiUrl, root } = await setup(t, {
    env: {
      YIAI_IMAGE_BASE_URL: upstream.baseUrl,
      YIAI_IMAGE_API_KEY: API_KEY,
    },
  })

  async function submitWhenIdle(payload) {
    return waitFor(async () => {
      const attempt = await postJson('jobs', payload)
      if (attempt.response.status === 409) return null
      return attempt
    })
  }

  async function waitForJob(jobId) {
    return waitFor(async () => {
      const state = await getJson('job', { jobId })
      assert.equal(state.response.status, 200)
      return state.json.terminal ? state.json : null
    })
  }

  const submitted = await submitWhenIdle({ prompt: '一只坐在窗边的橘猫' })
  assert.equal(submitted.response.status, 202)
  const first = await waitForJob(submitted.json.jobId)
  assert.equal(first.command, 'generate')
  assert.equal(first.model, 'gpt-image-2')
  assert.equal(first.active, false)
  assert.equal(first.running, false)
  assert.equal(first.terminal, true)
  assert.equal(first.items.length, 1)
  assert.equal(first.items[0].state, 'saved')
  assert.equal(first.items[0].assets.length, 1)
  assert.equal(first.items[0].assets[0].mime, 'image/png')
  assert.equal(first.items[0].assets[0].canReference, true)
  const serialized = JSON.stringify(first)
  assert.equal(serialized.includes(API_KEY), false)
  assert.equal(serialized.includes(root), false)
  assert.equal(serialized.includes('saved_files'), false)
  assert.equal(serialized.includes('upstream'), false)
  assert.equal(upstream.requests.length, 1)
  assert.equal(upstream.requests[0].url, '/v1/images/generations')
  assert.equal(upstream.requests[0].headers.authorization, `Bearer ${API_KEY}`)
  const outputDir = path.join(root, 'yiai-image-gen')
  assert.deepEqual(await fs.readdir(outputDir), [`${submitted.json.jobId}-01-01.png`])
  await assert.rejects(fs.access(path.join(root, 'Pictures', 'yiai-image-gen')), { code: 'ENOENT' })

  const duplicatePoll = await getJson('job', { jobId: submitted.json.jobId })
  assert.equal(duplicatePoll.json.items[0].state, 'saved')
  assert.equal(upstream.requests.length, 1)

  const assetResponse = await fetch(apiUrl('asset', { query: { id: first.items[0].assets[0].id } }))
  assert.equal(assetResponse.status, 200)
  assert.deepEqual(Buffer.from(await assetResponse.arrayBuffer()), PNG_BYTES)
  const library = await getJson('library')
  assert.ok(library.json.items.some((item) => item.id === first.items[0].assets[0].id))

  const reference = await upload(PNG_BYTES, SESSION_A)
  const edited = await submitWhenIdle({
    prompt: '把图片改成水彩画风格',
    model: 'gpt-image-2',
    references: [reference.json.asset.id],
    count: 1,
  })
  assert.equal(edited.response.status, 202)
  const second = await waitForJob(edited.json.jobId)
  assert.equal(second.command, 'edit')
  assert.equal(second.request.referenceCount, 1)
  assert.equal(second.items[0].state, 'saved')
  assert.equal(second.items[0].assets.length, 1)
  assert.equal(upstream.requests.length, 2)
  assert.equal(upstream.requests[1].url, '/v1/images/edits')
  assert.match(upstream.requests[1].headers['content-type'], /^multipart\/form-data;/)
  assert.ok(upstream.requests[1].body.includes('name="image"'))
  assert.equal(upstream.requests[1].headers.authorization, `Bearer ${API_KEY}`)
})

test('an active record left by a dead host is reported as interrupted instead of retried', async (t) => {
  const { stateDir, getJson, root } = await setup(t, {
    handlerOptions: {
      now: () => Date.parse('2026-01-01T12:00:00.000Z'),
      async runJob() {
        throw new Error('must not run a job while reading status')
      },
    },
  })
  const jobsDir = path.join(stateDir, 'jobs')
  await fs.mkdir(jobsDir, { recursive: true })
  const stale = {
    schema_version: 1,
    job_id: 'job-orphaned-workbench',
    workbench_session_key: sessionOwner(SESSION_A),
    created_at: '2026-01-01T09:00:00.000Z',
    updated_at: '2026-01-01T09:00:00.000Z',
    completed_at: null,
    command: 'generate',
    model: 'gpt-image-2',
    profile: 'gpt-image',
    endpoint: 'images/generations',
    timeout_seconds: 600,
    request: { reference_count: 0 },
    items: [{ index: 0, state: 'sending', http_status: null, error_code: null, total_images: null, saved_files: [], pending_files: [] }],
  }
  await fs.writeFile(path.join(jobsDir, 'job-orphaned-workbench.json'), JSON.stringify(stale))
  const state = await getJson('job', { jobId: stale.job_id })
  assert.equal(state.response.status, 200)
  assert.equal(state.json.active, true)
  assert.equal(state.json.running, false)
  assert.equal(state.json.interrupted, true)
  assert.equal(state.json.terminal, false)
  assert.equal(JSON.stringify(state.json).includes(root), false)

  for (const [name, owner] of [
    ['job-classic-cli', undefined],
    ['job-other-session', sessionOwner(SESSION_B)],
  ]) {
    const record = { ...stale, job_id: name, workbench_session_key: owner }
    if (owner === undefined) delete record.workbench_session_key
    await fs.writeFile(path.join(jobsDir, `${name}.json`), JSON.stringify(record))
    const hidden = await getJson('job', { jobId: name })
    assert.equal(hidden.response.status, 404)
    assert.equal(hidden.json.code, 'job_not_found')
  }
})

test('a runner that stops with an active record is reported as interrupted without resubmitting', async (t) => {
  let release
  const gate = new Promise((resolve) => { release = resolve })
  const calls = []
  const { postJson, getJson } = await setup(t, {
    handlerOptions: {
      async runJob(argv, options) {
        calls.push(argv)
        const jobId = options.jobId
        const jobPath = path.join(options.cwd, 'state', 'jobs', `${jobId}.json`)
        await fs.mkdir(path.dirname(jobPath), { recursive: true })
        await fs.writeFile(jobPath, JSON.stringify({
          schema_version: 1,
          job_id: jobId,
          workbench_session_key: options.workbenchOwner,
          created_at: '2026-01-01T09:00:00.000Z',
          updated_at: '2026-01-01T09:00:00.000Z',
          completed_at: null,
          command: 'generate',
          model: 'gpt-image-2',
          profile: 'gpt-image',
          request: { reference_count: 0 },
          items: [{ index: 0, state: 'queued', saved_files: [], pending_files: [] }],
        }))
        options.onJobCreated({ jobId, jobPath })
        await gate
        throw new Error('simulated runner failure after the task record was created')
      },
    },
  })

  const submitted = await postJson('jobs', { prompt: '模拟运行器在创建任务后停止' })
  assert.equal(submitted.response.status, 202)
  assert.match(submitted.json.jobId, /^yiai-wb-[a-f0-9]{32}$/)
  release()
  const interrupted = await waitFor(async () => {
    const state = await getJson('job', { jobId: submitted.json.jobId })
    return state.json.interrupted ? state.json : null
  })
  assert.equal(interrupted.active, true)
  assert.equal(interrupted.running, false)
  assert.equal(interrupted.terminal, false)
  assert.equal(interrupted.items[0].state, 'queued')

  await sleep(50)
  const polledAgain = await getJson('job', { jobId: submitted.json.jobId })
  assert.equal(polledAgain.json.interrupted, true)
  assert.equal(calls.length, 1)

  const next = await postJson('jobs', { prompt: '未确认结束前不能提交新任务' })
  assert.equal(next.response.status, 409)
  assert.equal(next.json.code, 'workbench_job_active')
  assert.equal(calls.length, 1)
})

test('an unknown upstream outcome becomes terminal and polling never resubmits it', async (t) => {
  const upstream = await startServer((req, res) => sendJson(res, 503, { error: { message: 'mock unavailable' } }))
  t.after(() => upstream.close())
  const { postJson, getJson } = await setup(t, {
    env: {
      YIAI_IMAGE_BASE_URL: upstream.baseUrl,
      YIAI_IMAGE_API_KEY: API_KEY,
    },
  })

  const submitted = await waitFor(async () => {
    const attempt = await postJson('jobs', { prompt: '模拟上游返回未知结果', model: 'gpt-image-2' })
    return attempt.response.status === 409 ? null : attempt
  })
  assert.equal(submitted.response.status, 202)
  const outcome = await waitFor(async () => {
    const state = await getJson('job', { jobId: submitted.json.jobId })
    return state.json.terminal ? state.json : null
  })
  assert.equal(outcome.active, false)
  assert.equal(outcome.running, false)
  assert.equal(outcome.items[0].state, 'unknown')
  assert.equal(outcome.items[0].errorCode, 'http_503')
  assert.deepEqual(outcome.items[0].assets, [])

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const again = await getJson('job', { jobId: submitted.json.jobId })
    assert.equal(again.json.items[0].state, 'unknown')
  }
  assert.equal(upstream.requests.length, 1)
})

test('a repeated submission id coalesces while active and across a DSH host reload', async (t) => {
  const upstream = await startServer((req, res) => sendJson(res, 200, jsonResult()))
  t.after(() => upstream.close())
  const {
    root, env, sessions, workingDirectory, postJson, getJson,
  } = await setup(t, {
    env: {
      YIAI_IMAGE_BASE_URL: upstream.baseUrl,
      YIAI_IMAGE_API_KEY: API_KEY,
    },
  })
  const submissionId = newSubmissionId()
  const payload = { submissionId, prompt: '只生成一次的幂等提交', count: 1 }
  const first = await waitFor(async () => {
    const attempt = await postJson('jobs', payload)
    return attempt.response.status === 409 ? null : attempt
  })
  assert.equal(first.response.status, 202)
  assert.equal(first.json.jobId, submissionId)
  const terminal = await waitFor(async () => {
    const state = await getJson('job', { jobId: submissionId })
    return state.json.terminal ? state.json : null
  })
  assert.equal(terminal.items[0].state, 'saved')
  assert.equal(upstream.requests.length, 1)

  const replay = await postJson('jobs', payload)
  assert.equal(replay.response.status, 202)
  assert.equal(replay.json.jobId, submissionId)
  assert.equal(upstream.requests.length, 1)

  const foreignRead = await getJson('job', { jobId: submissionId }, SESSION_B)
  assert.equal(foreignRead.response.status, 404)
  assert.equal(foreignRead.json.code, 'job_not_found')
  const foreignSubmit = await postJson('jobs', payload, SESSION_B)
  assert.equal(foreignSubmit.response.status, 409)
  assert.equal(foreignSubmit.json.code, 'submission_conflict')
  assert.equal(upstream.requests.length, 1)

  const replacement = createWorkbenchHandler({
    sessions,
    workingDirectory,
    env,
    homeDir: root,
  })
  const reloaded = await startHandlerServer(replacement)
  t.after(() => reloaded.close())
  const afterReload = await postWorkbench(reloaded.baseUrl, payload)
  assert.equal(afterReload.status, 202)
  assert.equal(afterReload.json.jobId, submissionId)
  const reloadedState = await getWorkbench(reloaded.baseUrl, 'job', { jobId: submissionId })
  assert.equal(reloadedState.status, 200)
  assert.equal(reloadedState.json.terminal, true)
  assert.equal(reloadedState.json.items[0].state, 'saved')
  assert.equal(upstream.requests.length, 1)
})

test('a retry during task creation is rejected provisionally, then joins the same run', async (t) => {
  let entered
  let releaseEntry
  const enteredCreation = new Promise((resolve) => { entered = resolve })
  const creationGate = new Promise((resolve) => { releaseEntry = resolve })
  let releaseRun
  const runGate = new Promise((resolve) => { releaseRun = resolve })
  const calls = []
  const { postJson } = await setup(t, {
    handlerOptions: {
      async runJob(argv, options) {
        calls.push(options.jobId)
        entered()
        await creationGate
        options.onJobCreated({ jobId: options.jobId })
        await runGate
        return 0
      },
    },
  })
  const submissionId = newSubmissionId()
  const payload = { submissionId, prompt: '创建记录期间的重复提交' }
  const original = postJson('jobs', payload)
  await enteredCreation
  const provisional = await postJson('jobs', payload)
  assert.equal(provisional.response.status, 409)
  assert.equal(provisional.json.code, 'workbench_job_active')
  assert.equal(calls.length, 1)
  releaseEntry()
  const accepted = await original
  assert.equal(accepted.response.status, 202)
  assert.equal(accepted.json.jobId, submissionId)
  const joined = await postJson('jobs', payload)
  assert.equal(joined.response.status, 202)
  assert.equal(joined.json.jobId, submissionId)
  assert.equal(calls.length, 1)
  releaseRun()
})

test('two hosts racing to create one submission create a single durable job', async (t) => {
  const { root, stateDir, env, sessions, workingDirectory } = await setup(t)
  let arrived = 0
  let release
  const barrier = new Promise((resolve) => { release = resolve })
  let created = 0
  const runner = async (argv, options) => {
    arrived += 1
    if (arrived === 2) release()
    await barrier
    await JobStore.create(jobFilePath(path.join(stateDir, 'jobs'), options.jobId), {
      schema_version: 1,
      job_id: options.jobId,
      workbench_session_key: options.workbenchOwner,
      command: 'generate',
      model: 'gpt-image-2',
      profile: 'gpt-image',
      request: { reference_count: 0 },
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
      items: [{ index: 0, state: 'queued', saved_files: [], pending_files: [] }],
    })
    created += 1
    options.onJobCreated({ jobId: options.jobId })
    return 0
  }
  const first = await startHandlerServer(createWorkbenchHandler({
    sessions, workingDirectory, env, homeDir: root, runJob: runner,
  }))
  const second = await startHandlerServer(createWorkbenchHandler({
    sessions, workingDirectory, env, homeDir: root, runJob: runner,
  }))
  t.after(() => first.close())
  t.after(() => second.close())
  const submissionId = newSubmissionId()
  const payload = { submissionId, prompt: '两个宿主同时收到同一个提交' }
  const [left, right] = await Promise.all([
    postWorkbench(first.baseUrl, payload),
    postWorkbench(second.baseUrl, payload),
  ])
  assert.equal(left.status, 202, JSON.stringify(left.json))
  assert.equal(right.status, 202, JSON.stringify(right.json))
  assert.equal(left.json.jobId, submissionId)
  assert.equal(right.json.jobId, submissionId)
  assert.equal(arrived, 2)
  assert.equal(created, 1)
  const state = await waitFor(async () => {
    const result = await getWorkbench(first.baseUrl, 'job', { jobId: submissionId })
    return result.json.interrupted ? result.json : null
  })
  assert.equal(state.active, true)
  assert.equal(state.running, false)
  assert.equal(state.terminal, false)
})

test('only readable owned records block a new submission', async (t) => {
  const calls = []
  const { stateDir, postJson, getJson } = await setup(t, {
    handlerOptions: {
      async runJob(argv, options) {
        calls.push(options.jobId)
        options.onJobCreated({ jobId: options.jobId })
        return 0
      },
    },
  })
  const jobsDir = path.join(stateDir, 'jobs')
  await fs.mkdir(jobsDir, { recursive: true })
  const active = (jobId, owner) => ({
    schema_version: 1,
    job_id: jobId,
    workbench_session_key: owner,
    command: 'generate',
    model: 'gpt-image-2',
    request: { reference_count: 0 },
    items: [{ index: 0, state: 'sending', saved_files: [], pending_files: [] }],
  })
  await fs.writeFile(path.join(jobsDir, 'classic.json'), JSON.stringify(active('classic')))
  await fs.writeFile(path.join(jobsDir, 'private.json'), JSON.stringify(active('private', sessionOwner(SESSION_B))))
  const allowed = await postJson('jobs', { prompt: '别的会话或 CLI 的任务不阻塞本会话' })
  assert.equal(allowed.response.status, 202, JSON.stringify(allowed.json))
  assert.equal(calls.length, 1)
  await sleep(20)
  assert.equal(calls.length, 1)

  const unknownState = active('uncertain', sessionOwner(SESSION_A))
  unknownState.items[0].state = 'a-future-unfinished-state'
  await fs.writeFile(path.join(jobsDir, 'uncertain.json'), JSON.stringify(unknownState))
  const held = await postJson('jobs', { prompt: '未知状态不能当作已经结束' })
  assert.equal(held.response.status, 409)
  assert.equal(held.json.code, 'workbench_job_active')
  const uncertain = await getJson('job', { jobId: 'uncertain' })
  assert.equal(uncertain.json.active, true)
  assert.equal(uncertain.json.interrupted, true)
  assert.equal(uncertain.json.terminal, false)
  assert.equal(calls.length, 1)

  await fs.writeFile(path.join(jobsDir, 'broken.json'), '{not json')
  const blocked = await postJson('jobs', { prompt: '无法检查记录时不要冒险提交' })
  assert.equal(blocked.response.status, 500)
  assert.equal(blocked.json.code, 'workbench_records_unreadable')
  assert.equal(calls.length, 1)
})

test('local masks are validated RGBA PNGs, content-addressed, private and never enter the reference library', async (t) => {
  const calls = []
  const { upload, uploadMask, getJson, apiUrl, postJson } = await setup(t, {
    handlerOptions: {
      async runJob() {
        calls.push('unexpected run')
        return 1
      },
    },
  })
  const rgba = encodePngRgba(4, 3, Buffer.alloc(4 * 3 * 4, 255))
  const paintedMask = makeMaskPng(4, 3, [[1, 1], [2, 1]])
  const canonicalMask = invertMaskAlpha(paintedMask)
  const uploaded = await uploadMask(paintedMask, SESSION_A)
  assert.equal(uploaded.response.status, 201)
  assert.equal(uploaded.json.mask.assetId, crypto.createHash('sha256').update(canonicalMask).digest('hex'))
  assert.equal(uploaded.json.mask.width, 4)
  assert.equal(uploaded.json.mask.height, 3)
  assert.equal(uploaded.json.mask.bytes, canonicalMask.length)

  const duplicate = await uploadMask(paintedMask, SESSION_A)
  assert.equal(duplicate.response.status, 201)
  assert.equal(duplicate.json.mask.assetId, uploaded.json.mask.assetId)
  const library = await getJson('library')
  assert.equal(library.json.items.some((item) => item.id === uploaded.json.mask.assetId), false)
  const direct = await apiUrl('asset', { query: { id: uploaded.json.mask.assetId } })
  assert.equal((await fetch(direct)).status, 404)

  const empty = await uploadMask(makeMaskPng(3, 2, []), SESSION_A)
  assert.equal(empty.response.status, 400)
  assert.equal(empty.json.code, 'invalid_mask_empty')
  const gray = await uploadMask(PNG_BYTES, SESSION_A)
  assert.equal(gray.response.status, 400)
  assert.equal(gray.json.code, 'invalid_mask_image')
  const wrongType = await uploadMask(paintedMask, SESSION_A, 'image/jpeg')
  assert.equal(wrongType.response.status, 415)
  assert.equal(wrongType.json.code, 'invalid_mask_type')
  const text = await uploadMask(Buffer.from('not png'), SESSION_A)
  assert.equal(text.response.status, 400)
  assert.equal(text.json.code, 'invalid_mask_image')

  const source = await upload(rgba, SESSION_A)
  const sourceId = source.json.asset.id
  const validMaskId = uploaded.json.mask.assetId
  for (const [maskValue, code] of [
    [null, 'invalid_mask'],
    [{ referenceId: sourceId }, 'invalid_mask'],
    [{ referenceId: sourceId, assetId: validMaskId, extra: true }, 'invalid_mask'],
    [{ referenceId: '0'.repeat(64), assetId: validMaskId }, 'invalid_mask'],
  ]) {
    const result = await postJson('jobs', { prompt: 'x', model: 'gpt-image-2', references: [sourceId], mask: maskValue })
    assert.equal(result.response.status, 400)
    assert.equal(result.json.code, code)
  }

  const wrongSize = await uploadMask(makeMaskPng(5, 3, [[0, 0]]), SESSION_A)
  const mismatch = await postJson('jobs', {
    prompt: 'x',
    model: 'gpt-image-2',
    references: [sourceId],
    mask: { referenceId: sourceId, assetId: wrongSize.json.mask.assetId },
  })
  assert.equal(mismatch.response.status, 400)
  assert.equal(mismatch.json.code, 'mask_dimensions_mismatch')

  const asReference = await postJson('jobs', { prompt: 'x', model: 'gpt-image-2', references: [validMaskId] })
  assert.equal(asReference.response.status, 400)
  assert.equal(asReference.json.code, 'reference_not_found')

  const foreignSource = await upload(rgba, SESSION_B)
  const foreignId = foreignSource.json.asset.id
  const foreignMask = await postJson('jobs', {
    prompt: 'x',
    model: 'gpt-image-2',
    references: [foreignId],
    mask: { referenceId: foreignId, assetId: validMaskId },
  }, SESSION_B)
  assert.equal(foreignMask.response.status, 400)
  assert.equal(foreignMask.json.code, 'mask_not_found')
  assert.equal(calls.length, 0)
})

test('the real CLI applies a persisted local mask to the first reference and never retries it with another request', async (t) => {
  const upstream = await startServer((req, res) => sendJson(res, 200, jsonResult()))
  t.after(() => upstream.close())
  const {
    root, env, sessions, workingDirectory, upload, uploadMask, postJson, getJson,
  } = await setup(t, {
    env: {
      YIAI_IMAGE_BASE_URL: upstream.baseUrl,
      YIAI_IMAGE_API_KEY: API_KEY,
    },
  })
  const source = encodePngRgba(4, 3, Buffer.alloc(4 * 3 * 4, 255))
  const paintedMaskBytes = makeMaskPng(4, 3, [[1, 1], [2, 1]])
  // The canvas paints white marks; the workbench uploads, persists and sends
  // the inverse-alpha mask where only those marks are transparent/editable.
  const maskBytes = invertMaskAlpha(paintedMaskBytes)
  const sourceAsset = await upload(source, SESSION_A)
  const uploadedMask = await uploadMask(paintedMaskBytes, SESSION_A)
  const sourceId = sourceAsset.json.asset.id
  const payload = {
    submissionId: newSubmissionId(),
    prompt: '只把标记的像素区域改成蓝色',
    model: 'gpt-image-2',
    references: [sourceId],
    mask: { referenceId: sourceId, assetId: uploadedMask.json.mask.assetId },
    count: 1,
  }
  const submitted = await waitFor(async () => {
    const attempt = await postJson('jobs', payload)
    return attempt.response.status === 409 ? null : attempt
  })
  assert.equal(submitted.response.status, 202, JSON.stringify(submitted.json))
  assert.equal(submitted.json.jobId, payload.submissionId)
  const terminal = await waitFor(async () => {
    const state = await getJson('job', { jobId: payload.submissionId })
    return state.json.terminal ? state.json : null
  })
  assert.equal(terminal.command, 'edit')
  assert.equal(terminal.request.hasMask, true)
  assert.equal(terminal.items[0].state, 'saved')
  assert.equal(terminal.items[0].assets.length, 1)
  assert.equal(upstream.requests.length, 1)
  const request = upstream.requests[0]
  assert.equal(request.url, '/v1/images/edits')
  assert.match(request.headers['content-type'], /^multipart\/form-data;/)
  assert.match(request.body.toString('latin1'), /name="image"; filename="[^"]+"/)
  assert.ok(request.body.includes(Buffer.from('name="mask"; filename="')))
  assert.ok(request.body.includes(Buffer.from('Content-Type: image/png')))
  assert.ok(request.body.indexOf(maskBytes) >= 0, 'upstream must receive the canonical RGBA mask bytes')
  assert.equal(request.body.indexOf(paintedMaskBytes) >= 0, false, 'raw browser paint alpha must never reach upstream')
  assert.ok(request.body.indexOf(source) >= 0, 'upstream must receive the original reference bytes')

  const replay = await postJson('jobs', payload)
  assert.equal(replay.response.status, 202)
  assert.equal(replay.json.jobId, payload.submissionId)
  assert.equal(upstream.requests.length, 1)

  const replacement = createWorkbenchHandler({
    sessions, workingDirectory, env, homeDir: root,
  })
  const reloaded = await startHandlerServer(replacement)
  t.after(() => reloaded.close())
  const replayAfterReload = await postWorkbench(reloaded.baseUrl, payload)
  assert.equal(replayAfterReload.status, 202)
  assert.equal(replayAfterReload.json.jobId, payload.submissionId)
  assert.equal(upstream.requests.length, 1)

  const nextId = newSubmissionId()
  const resubmitted = await postWorkbench(reloaded.baseUrl, { ...payload, submissionId: nextId, prompt: '把标记区域改成绿色' })
  assert.equal(resubmitted.status, 202, JSON.stringify(resubmitted.json))
  const nextTerminal = await waitFor(async () => {
    const state = await getJson('job', { jobId: nextId })
    return state.json.terminal ? state.json : null
  })
  assert.equal(nextTerminal.items[0].state, 'saved')
  assert.equal(upstream.requests.length, 2)
  assert.ok(upstream.requests[1].body.indexOf(maskBytes) >= 0, 'stored mask remains usable after a host reload')

  const unsupportedId = newSubmissionId()
  const unsupported = await postJson('jobs', {
    ...payload,
    submissionId: unsupportedId,
    model: 'gemini-3-pro-image',
    prompt: 'unsupported masked call should fail before network',
  })
  assert.equal(unsupported.response.status, 400)
  assert.equal(unsupported.json.code, 'generation_not_started')
  assert.match(unsupported.json.error, /不支持局部遮罩/)
  assert.equal(upstream.requests.length, 2)
})
