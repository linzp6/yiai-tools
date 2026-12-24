import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { runCli } from '../plugins/yiai-image-gen/skills/yiai-image-gen/scripts/lib/cli.mjs'
import {
  captureIO,
  cleanEnv,
  decodePngRaw,
  encodePngRgba,
  makeTempDir,
  PNG_BYTES,
  removeTempDir,
  sendJson,
  sendPng,
  startServer,
} from './helpers.mjs'

const API_KEY = 'sk-test-integration-secret-9876'

function envFor(baseUrl, configDir) {
  return cleanEnv({
    YIAI_IMAGE_BASE_URL: baseUrl,
    YIAI_IMAGE_API_KEY: API_KEY,
    YIAI_IMAGE_CONFIG_DIR: configDir,
  })
}

async function run(env, cwd, args, extra = {}) {
  const captured = captureIO()
  const code = await runCli(args, {
    env,
    cwd,
    out: captured.io.out,
    err: captured.io.err,
    ...extra,
  })
  return { code, out: captured.out.join('\n'), err: captured.err.join('\n'), captured }
}

async function readJobs(configDir) {
  const dir = path.join(configDir, 'jobs')
  const files = (await fs.readdir(dir)).filter((name) => name.endsWith('.json'))
  return Promise.all(files.map(async (name) => ({
    path: path.join(dir, name),
    data: JSON.parse(await fs.readFile(path.join(dir, name), 'utf8')),
  })))
}

test('list-models filters text models and authenticates only with the configured key', async () => {
  const root = await makeTempDir()
  const mock = await startServer((req, res) => {
    sendJson(res, 200, {
      object: 'list',
      data: [
        { id: 'gpt-image-2' },
        { id: 'gemini-3-pro-image', owned_by: 'google' },
        { id: 'grok-imagine-image' },
        { id: 'gpt-5.6-luna' },
      ],
    })
  })
  try {
    const env = envFor(mock.baseUrl, path.join(root, 'state'))
    const result = await run(env, root, ['--list-models'])
    assert.equal(result.code, 0, result.err)
    assert.match(result.out, /gpt-image-2/)
    assert.match(result.out, /gemini-3-pro-image/)
    assert.match(result.out, /grok-imagine-image/)
    assert.equal(result.out.includes('gpt-5.6-luna'), false)
    assert.equal(mock.requests.length, 1)
    assert.equal(mock.requests[0].method, 'GET')
    assert.equal(mock.requests[0].url, '/v1/models')
    assert.equal(mock.requests[0].headers.authorization, `Bearer ${API_KEY}`)
    assert.equal(mock.requests[0].body.length, 0)
  } finally {
    await mock.close()
    await removeTempDir(root)
  }
})

test('choose-model fetches the image list and saves the selected default model', async () => {
  const root = await makeTempDir()
  const mock = await startServer((req, res) => {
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
    const env = envFor(mock.baseUrl, stateDir)
    const list = await run(env, root, ['--choose-model'])
    assert.equal(list.code, 0, list.err)
    assert.match(list.out, /1\. gpt-image-2/)
    assert.match(list.out, /2\. gemini-3-pro-image/)
    assert.equal(list.out.includes('gpt-5.6-luna'), false)
    assert.match(list.out, /当前默认模型来自内置默认值/)
    assert.match(list.out, /--choose-model <编号或模型ID>/)
    await assert.rejects(fs.access(path.join(stateDir, 'config.json')))

    const selected = await run(env, root, ['--choose-model', '2'])
    assert.equal(selected.code, 0, selected.err)
    assert.match(selected.out, /已保存默认生图模型：gemini-3-pro-image/)
    const stored = JSON.parse(await fs.readFile(path.join(stateDir, 'config.json'), 'utf8'))
    assert.equal(stored.default_model, 'gemini-3-pro-image')

    const shown = await run(env, root, ['--get-config'])
    assert.equal(shown.code, 0, shown.err)
    assert.match(shown.out, /Default model: gemini-3-pro-image（已由用户选择）/)

    const byId = await run(env, root, ['--choose-model', 'grok-imagine-image'])
    assert.equal(byId.code, 0, byId.err)
    assert.match(byId.out, /已保存默认生图模型：grok-imagine-image/)
    const storedById = JSON.parse(await fs.readFile(path.join(stateDir, 'config.json'), 'utf8'))
    assert.equal(storedById.default_model, 'grok-imagine-image')

    const invalid = await run(env, root, ['--choose-model', 'not-a-model'])
    assert.equal(invalid.code, 1)
    assert.match(invalid.err, /不在当前可选/)
    const unchanged = JSON.parse(await fs.readFile(path.join(stateDir, 'config.json'), 'utf8'))
    assert.equal(unchanged.default_model, 'grok-imagine-image')
    assert.equal(mock.requests.length, 4)
    for (const request of mock.requests) {
      assert.equal(request.url, '/v1/models')
      assert.equal(request.headers.authorization, `Bearer ${API_KEY}`)
    }
  } finally {
    await mock.close()
    await removeTempDir(root)
  }
})

test('choose-model reports when the gateway lists no known image models', async () => {
  const root = await makeTempDir()
  const mock = await startServer((req, res) => {
    sendJson(res, 200, { data: [{ id: 'gpt-5.6-luna' }, { id: 'deepseek-chat' }] })
  })
  try {
    const stateDir = path.join(root, 'state')
    const result = await run(envFor(mock.baseUrl, stateDir), root, ['--choose-model'])
    assert.equal(result.code, 1)
    assert.match(result.err, /没有从 \/v1\/models 返回已知的图片模型/)
    await assert.rejects(fs.access(path.join(stateDir, 'config.json')))
  } finally {
    await mock.close()
    await removeTempDir(root)
  }
})

test('generation saves a b64 image and keeps prompts and keys out of task records', async () => {
  const root = await makeTempDir()
  const mock = await startServer((req, res) => {
    sendJson(res, 200, { created: 1, data: [{ b64_json: PNG_BYTES.toString('base64') }] })
  })
  try {
    const stateDir = path.join(root, 'state')
    const outputDir = path.join(root, 'output')
    const env = envFor(mock.baseUrl, stateDir)
    const prompt = 'draw a very private cat prompt'
    const result = await run(env, root, [
      '--model', 'gpt-image-2',
      '--prompt', prompt,
      '--aspect', '16:9',
      '--resolution', '2K',
      '--output-dir', outputDir,
    ])
    assert.equal(result.code, 0, result.err)
    assert.equal(mock.requests.length, 1)
    const request = mock.requests[0]
    assert.equal(request.method, 'POST')
    assert.equal(request.url, '/v1/images/generations')
    assert.equal(request.headers.authorization, `Bearer ${API_KEY}`)
    assert.deepEqual(request.json, {
      model: 'gpt-image-2',
      prompt,
      size: '2560x1440',
    })

    const files = await fs.readdir(outputDir)
    assert.equal(files.length, 1)
    assert.match(files[0], /^yiai-.*-01-01\.png$/)
    const saved = await fs.readFile(path.join(outputDir, files[0]))
    assert.equal(saved.equals(PNG_BYTES), true)
    assert.match(result.out, /已保存/)

    const jobs = await readJobs(stateDir)
    assert.equal(jobs.length, 1)
    const record = jobs[0].data
    assert.equal(record.items[0].state, 'saved')
    assert.equal(record.items[0].http_status, 200)
    assert.equal(record.items[0].total_images, 1)
    assert.equal(record.request.size, '2560x1440')
    const recordText = JSON.stringify(record)
    assert.equal(recordText.includes(prompt), false)
    assert.equal(recordText.includes(API_KEY), false)
    assert.equal(recordText.includes('b64_json'), false)

    const status = await run(env, root, ['--job-status', record.job_id])
    assert.equal(status.code, 0, status.err)
    assert.match(status.out, /已保存/)
    assert.match(status.out, new RegExp(record.job_id))

    const list = await run(env, root, ['--job-status'])
    assert.equal(list.code, 0, list.err)
    assert.match(list.out, new RegExp(record.job_id))
  } finally {
    await mock.close()
    await removeTempDir(root)
  }
})

test('CLI removes unwanted result alpha by default and keeps it when transparency is requested', async () => {
  const root = await makeTempDir()
  const width = 3
  const height = 2
  const rgba = Buffer.alloc(width * height * 4)
  const rgb = Buffer.alloc(width * height * 3)
  for (let index = 0; index < width * height; index += 1) {
    rgba[index * 4] = 20 + index * 9
    rgba[index * 4 + 1] = 70 + index * 11
    rgba[index * 4 + 2] = 140 - index * 13
    rgba[index * 4 + 3] = index === 0 ? 0 : index * 30 + 25
    rgba.copy(rgb, index * 3, index * 4, index * 4 + 3)
  }
  const translucent = encodePngRgba(width, height, rgba, { filters: [0, 2] })
  const mock = await startServer((req, res) => {
    sendJson(res, 200, { created: 1, data: [{ b64_json: translucent.toString('base64') }] })
  })
  try {
    const stateDir = path.join(root, 'state')
    const env = envFor(mock.baseUrl, stateDir)
    const opaqueDir = path.join(root, 'opaque')
    const normal = await run(env, root, [
      '--model', 'gpt-image-2',
      '--prompt', 'an opaque poster',
      '--output-dir', opaqueDir,
    ])
    assert.equal(normal.code, 0, normal.err)
    const opaqueName = (await fs.readdir(opaqueDir))[0]
    const saved = decodePngRaw(await fs.readFile(path.join(opaqueDir, opaqueName)))
    assert.equal(saved.colorType, 2)
    assert.equal(saved.pixels.equals(rgb), true)
    assert.equal(mock.requests[0].json.background, undefined)

    const transparentDir = path.join(root, 'transparent')
    const transparent = await run(env, root, [
      '--model', 'gpt-image-2',
      '--prompt', 'a transparent sticker',
      '--background', 'transparent',
      '--output-dir', transparentDir,
    ])
    assert.equal(transparent.code, 0, transparent.err)
    const transparentName = (await fs.readdir(transparentDir))[0]
    assert.equal((await fs.readFile(path.join(transparentDir, transparentName))).equals(translucent), true)
    assert.equal(mock.requests[1].json.background, 'transparent')
    assert.equal(mock.requests[1].json.output_format, 'png')
  } finally {
    await mock.close()
    await removeTempDir(root)
  }
})

test('dry-run works without credentials and never touches the network', async () => {
  const root = await makeTempDir()
  const env = cleanEnv({ YIAI_IMAGE_CONFIG_DIR: path.join(root, 'missing-config') })
  const result = await run(env, root, [
    '--prompt', 'dry run cat',
    '--aspect', '16:9',
    '--resolution', '2K',
    '--dry-run',
  ])
  assert.equal(result.code, 0, result.err)
  assert.match(result.out, /Dry run/)
  assert.match(result.out, /2560x1440/)
  assert.match(result.out, /<YIAI_BASE_URL>\/v1\/images\/generations/)
  assert.match(result.out, /Authorization: Bearer <省略/)
  assert.equal(result.err.includes('API Key'), false)
  await assert.rejects(fs.access(path.join(root, 'missing-config')))
})

test('GIF output is accepted for a GPT Image model', async () => {
  const root = await makeTempDir()
  const env = cleanEnv({ YIAI_IMAGE_CONFIG_DIR: path.join(root, 'missing-config') })
  const result = await run(env, root, [
    '--model', 'gpt-image-2.6-sunburst',
    '--prompt', 'a looping lantern',
    '--output-format', 'gif',
    '--dry-run',
  ])
  assert.equal(result.code, 0, result.err)
  assert.match(result.out, /Profile: gpt-image/)
  assert.match(result.out, /"output_format": "gif"/)
})

test('missing credentials and invalid parameters fail before any paid request', async () => {
  const root = await makeTempDir()
  const mock = await startServer((req, res) => sendJson(res, 200, {}))
  try {
    const emptyEnv = cleanEnv({ YIAI_IMAGE_CONFIG_DIR: path.join(root, 'empty') })
    const missing = await run(emptyEnv, root, ['--list-models'])
    assert.equal(missing.code, 1)
    assert.match(missing.err, /尚未配置 YiAI 网关地址/)

    const env = envFor(mock.baseUrl, path.join(root, 'state'))
    const invalid = await run(env, root, [
      '--prompt', 'x',
      '--quality', 'ultra',
      '--output-dir', path.join(root, 'output'),
    ])
    assert.equal(invalid.code, 1)
    assert.match(invalid.err, /只支持/)
    assert.equal(mock.requests.length, 0)

    const noImages = await run(env, root, [
      '--prompt', 'x',
      '--edit',
      '--output-dir', path.join(root, 'output'),
    ])
    assert.equal(noImages.code, 1)
    assert.equal(mock.requests.length, 0)
  } finally {
    await mock.close()
    await removeTempDir(root)
  }
})

test('local edit requests use the edits endpoint as multipart with one image per file part', async () => {
  const root = await makeTempDir()
  const mock = await startServer((req, res) => {
    sendJson(res, 200, { data: [{ b64_json: PNG_BYTES.toString('base64') }] })
  })
  try {
    const localImage = path.join(root, 'reference image.png')
    await fs.writeFile(localImage, PNG_BYTES)
    const stateDir = path.join(root, 'state')
    const outputDir = path.join(root, 'output')
    const result = await run(envFor(mock.baseUrl, stateDir), root, [
      '--edit',
      '--image', localImage,
      '--prompt', 'make it blue',
      '--output-dir', outputDir,
    ])
    assert.equal(result.code, 0, result.err)
    assert.equal(mock.requests.length, 1)
    const request = mock.requests[0]
    assert.equal(request.method, 'POST')
    assert.equal(request.url, '/v1/images/edits')
    assert.match(request.headers['content-type'], /^multipart\/form-data; boundary=/)
    assert.equal(request.headers.authorization, `Bearer ${API_KEY}`)
    assert.equal(request.body.includes(PNG_BYTES), true)
    assert.match(request.body.toString('utf8'), /name="model"\r\n\r\ngpt-image-2/)
    assert.match(request.body.toString('utf8'), /name="prompt"\r\n\r\nmake it blue/)
    const jobs = await readJobs(stateDir)
    assert.equal(jobs[0].data.command, 'edit')
    assert.equal(jobs[0].data.endpoint, 'images/edits')
    assert.equal(jobs[0].data.request.reference_count, 1)
    assert.equal(jobs[0].data.request.request_mode, 'multipart')
    assert.equal(jobs[0].data.items[0].state, 'saved')
  } finally {
    await mock.close()
    await removeTempDir(root)
  }
})

test('URL results are downloaded without the API key and pending files are removed on success', async () => {
  const root = await makeTempDir()
  const mock = await startServer((req, res, record) => {
    if (req.method === 'POST' && record.url === '/v1/images/generations') {
      sendJson(res, 200, {
        data: [{ url: `http://${req.headers.host}/download/image.png` }],
      })
      return
    }
    if (req.method === 'GET' && record.url === '/download/image.png') {
      sendPng(res)
      return
    }
    sendJson(res, 404, {})
  })
  try {
    const stateDir = path.join(root, 'state')
    const outputDir = path.join(root, 'output')
    const result = await run(envFor(mock.baseUrl, stateDir), root, [
      '--prompt', 'url result',
      '--output-dir', outputDir,
    ])
    assert.equal(result.code, 0, result.err)
    assert.equal(mock.requests.length, 2)
    assert.equal(mock.requests[1].url, '/download/image.png')
    assert.equal(mock.requests[1].headers.authorization, undefined)
    const files = (await fs.readdir(outputDir)).filter((name) => !name.startsWith('.'))
    assert.equal(files.length, 1)
    const jobs = await readJobs(stateDir)
    assert.equal(jobs[0].data.items[0].state, 'saved')
    assert.deepEqual(jobs[0].data.items[0].pending_files, [])
    const pending = (await fs.readdir(outputDir)).filter((name) => name.startsWith('.yiai-pending-'))
    assert.deepEqual(pending, [])
  } finally {
    await mock.close()
    await removeTempDir(root)
  }
})

test('batch-inline submits each prompt once and concurrency does not duplicate work', async () => {
  const root = await makeTempDir()
  const mock = await startServer((req, res) => {
    sendJson(res, 200, { data: [{ b64_json: PNG_BYTES.toString('base64') }] })
  })
  try {
    const stateDir = path.join(root, 'state')
    const outputDir = path.join(root, 'output')
    const result = await run(envFor(mock.baseUrl, stateDir), root, [
      '--batch-inline', 'first prompt', 'second prompt',
      '--concurrency', '2',
      '--output-dir', outputDir,
    ])
    assert.equal(result.code, 0, result.err)
    assert.equal(mock.requests.length, 2)
    const prompts = mock.requests.map((request) => request.json.prompt).sort()
    assert.deepEqual(prompts, ['first prompt', 'second prompt'])
    const jobs = await readJobs(stateDir)
    assert.equal(jobs.length, 1)
    assert.equal(jobs[0].data.items.length, 2)
    assert.ok(jobs[0].data.items.every((item) => item.state === 'saved'))
    const files = (await fs.readdir(outputDir)).filter((name) => !name.startsWith('.'))
    assert.equal(files.length, 2)
  } finally {
    await mock.close()
    await removeTempDir(root)
  }
})

test('a 4xx group/auth failure stops scheduling the remaining batch', async () => {
  const root = await makeTempDir()
  const mock = await startServer((req, res) => {
    sendJson(res, 401, { error: { message: 'invalid api key', type: 'authentication_error' } })
  })
  try {
    const stateDir = path.join(root, 'state')
    const result = await run(envFor(mock.baseUrl, stateDir), root, [
      '--prompt', 'repeated',
      '--count', '3',
      '--output-dir', path.join(root, 'output'),
    ])
    assert.equal(result.code, 2)
    assert.equal(mock.requests.length, 1)
    const jobs = await readJobs(stateDir)
    const states = jobs[0].data.items.map((item) => item.state)
    assert.deepEqual(states, ['rejected', 'not-sent', 'not-sent'])
    assert.match(result.err, /已停止提交剩余任务/)
    assert.match(result.err, /NO-AUTO-RETRY/)
  } finally {
    await mock.close()
    await removeTempDir(root)
  }
})

test('a 5xx response is recorded as unknown and the request is not retried', async () => {
  const root = await makeTempDir()
  const mock = await startServer((req, res) => {
    sendJson(res, 500, { error: { message: 'upstream failed' } })
  })
  try {
    const stateDir = path.join(root, 'state')
    const result = await run(envFor(mock.baseUrl, stateDir), root, [
      '--prompt', 'once',
      '--output-dir', path.join(root, 'output'),
    ])
    assert.equal(result.code, 2)
    assert.equal(mock.requests.length, 1)
    const jobs = await readJobs(stateDir)
    assert.equal(jobs[0].data.items[0].state, 'unknown')
    assert.equal(jobs[0].data.items[0].http_status, 500)
    assert.match(result.err, /NO-AUTO-RETRY/)
    assert.match(result.err, /可能已扣费/)
  } finally {
    await mock.close()
    await removeTempDir(root)
  }
})

test('aborting an in-flight request preserves an unknown-state task record', async () => {
  const root = await makeTempDir()
  let reached
  const requestSeen = new Promise((resolve) => { reached = resolve })
  const mock = await startServer(() => {
    reached()
    return new Promise(() => {})
  })
  try {
    const stateDir = path.join(root, 'state')
    const controller = new AbortController()
    const pending = runCli([
      '--prompt', 'interrupted',
      '--output-dir', path.join(root, 'output'),
    ], {
      env: envFor(mock.baseUrl, stateDir),
      cwd: root,
      signal: controller.signal,
      out: () => {},
      err: () => {},
    })
    await requestSeen
    controller.abort()
    const code = await pending
    assert.equal(code, 130)
    assert.equal(mock.requests.length, 1)
    const jobs = await readJobs(stateDir)
    assert.equal(jobs.length, 1)
    assert.equal(jobs[0].data.items[0].state, 'unknown')
    assert.equal(jobs[0].data.items[0].error_code, 'ABORT_ERR')
  } finally {
    await mock.close()
    await removeTempDir(root)
  }
})

test('download recovery keeps the result link and retry-download never posts a new generation', async () => {
  const root = await makeTempDir()
  let downloadMode = 'fail'
  const mock = await startServer((req, res, record) => {
    if (req.method === 'POST' && record.url === '/v1/images/generations') {
      sendJson(res, 200, {
        data: [{ url: `http://${req.headers.host}/download/image.png` }],
      })
      return
    }
    if (req.method === 'GET' && record.url === '/download/image.png') {
      if (downloadMode === 'fail') sendJson(res, 500, { error: { message: 'temporary' } })
      else sendPng(res)
      return
    }
    sendJson(res, 404, {})
  })
  try {
    const stateDir = path.join(root, 'state')
    const outputDir = path.join(root, 'output')
    const env = envFor(mock.baseUrl, stateDir)
    const initial = await runCli([
      '--prompt', 'recover me',
      '--output-dir', outputDir,
    ], {
      env,
      cwd: root,
      out: () => {},
      err: () => {},
      downloadRetryDelaysMs: [0, 0],
    })
    assert.equal(initial, 2)
    const postCount = mock.requests.filter((request) => request.method === 'POST').length
    assert.equal(postCount, 1)
    const downloadCount = mock.requests.filter((request) => request.method === 'GET').length
    assert.equal(downloadCount, 3)

    const jobs = await readJobs(stateDir)
    const job = jobs[0]
    const item = job.data.items[0]
    assert.equal(item.state, 'billed-not-saved')
    assert.equal(item.pending_files.length, 1)
    const pendingPath = item.pending_files[0]
    assert.equal((await fs.stat(pendingPath)).isFile(), true)

    downloadMode = 'ok'
    const retry = await runCli(['--retry-download', pendingPath], {
      env: cleanEnv({ YIAI_IMAGE_CONFIG_DIR: stateDir }),
      cwd: root,
      out: () => {},
      err: () => {},
    })
    assert.equal(retry, 0)
    assert.equal(mock.requests.filter((request) => request.method === 'POST').length, 1)
    assert.equal(mock.requests.filter((request) => request.method === 'GET').length, 4)
    await assert.rejects(fs.access(pendingPath))
    const files = (await fs.readdir(outputDir)).filter((name) => !name.startsWith('.'))
    assert.equal(files.length, 1)
    const jobsAfter = await readJobs(stateDir)
    const itemAfter = jobsAfter[0].data.items[0]
    assert.equal(itemAfter.state, 'saved')
    assert.deepEqual(itemAfter.pending_files, [])
    assert.equal(itemAfter.saved_files.length, 1)
  } finally {
    await mock.close()
    await removeTempDir(root)
  }
})

test('arguments cannot mix config actions with generation flags', async () => {
  const root = await makeTempDir()
  const env = cleanEnv({ YIAI_IMAGE_CONFIG_DIR: path.join(root, 'state') })
  const result = await run(env, root, ['--get-config', '--prompt', 'x'])
  assert.equal(result.code, 1)
  assert.match(result.err, /不能与生成参数同时使用/)
})
