import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { PNG_BYTES, makeTempDir, removeTempDir } from './helpers.mjs'
import {
  buildProviderRequest,
  detectProvider,
  isVideoEditModel,
  parseCreateTaskId,
  parseTaskState,
  resolveProvider,
  videoModelCandidates,
} from '../plugins/yiai-video-gen/skills/yiai-video-gen/scripts/lib/providers.mjs'
import { detectVideoType, loadVideoMedia } from '../plugins/yiai-video-gen/skills/yiai-video-gen/scripts/lib/media.mjs'

const FIRST = { role: 'first_frame', url: 'https://example.com/first.png' }
const LAST = { role: 'last_frame', url: 'https://example.com/last.png' }
const REF = { role: 'reference_image', url: 'https://example.com/ref.png' }

test('video model detection covers the three providers and ignores text or edit models', () => {
  assert.equal(detectProvider('doubao-seedance-2-0-260128'), 'seedance')
  assert.equal(detectProvider('seedance-1-0-pro'), 'seedance')
  assert.equal(detectProvider('minimax-h3'), 'minimax')
  assert.equal(detectProvider('minimax-h3-max'), 'minimax')
  assert.equal(detectProvider('MiniMax-Hailuo-2.3'), 'minimax')
  assert.equal(detectProvider('happyhorse-1.1-t2v'), 'happyhorse')
  assert.equal(detectProvider('MiniMax-M3'), null)
  assert.equal(detectProvider('minimax-h3-image'), null)
  assert.equal(detectProvider('grok-imagine-video'), null)
  assert.equal(isVideoEditModel('happyhorse-1.0-video-edit'), true)

  const candidates = videoModelCandidates([
    { id: 'doubao-seedance-2-0-260128' },
    { id: 'doubao-seedance-2-0-260128' },
    { id: 'minimax-h3' },
    { id: 'MiniMax-M3' },
    { id: 'minimax-h3-image' },
    { id: 'happyhorse-1.1-i2v' },
    { id: 'happyhorse-1.0-video-edit' },
    { id: 'gpt-image-2' },
  ])
  assert.deepEqual(candidates.map((item) => item.id), [
    'doubao-seedance-2-0-260128',
    'minimax-h3',
    'happyhorse-1.1-i2v',
  ])
  assert.deepEqual(candidates.map((item) => item.provider), ['seedance', 'minimax', 'happyhorse'])
})

test('Seedance request uses content, defaults and optional aspect', () => {
  const model = 'doubao-seedance-2-0-260128'
  const plan = buildProviderRequest({
    provider: resolveProvider(model),
    model,
    prompt: 'ocean waves',
    media: [FIRST, LAST, REF],
  })
  assert.equal(plan.path, 'api/v3/contents/generations/tasks')
  assert.equal(plan.effective.duration, 5)
  assert.equal(plan.effective.resolution, '720p')
  assert.equal(plan.body.duration, 5)
  assert.equal(plan.body.resolution, '720p')
  assert.equal(plan.body.content[0].type, 'text')
  assert.equal(plan.body.content[0].text, 'ocean waves')
  assert.deepEqual(plan.body.content[1], {
    type: 'image_url',
    image_url: { url: FIRST.url },
    role: 'first_frame',
  })
  assert.equal(plan.body.content.length, 4)
  assert.equal(plan.body.ratio, undefined)

  const explicit = buildProviderRequest({
    provider: resolveProvider(model),
    model,
    prompt: 'ocean waves',
    duration: '6',
    resolution: '1080P',
    aspect: '16:9',
  })
  assert.equal(explicit.body.duration, 6)
  assert.equal(explicit.body.resolution, '1080p')
  assert.equal(explicit.body.ratio, '16:9')

  const imageOnly = buildProviderRequest({
    provider: resolveProvider(model),
    model,
    prompt: '',
    media: [FIRST],
  })
  assert.equal(imageOnly.body.content.length, 1)
  assert.equal(imageOnly.body.content[0].type, 'image_url')
})

test('MiniMax request requires text and applies H3 or Hailuo defaults', () => {
  const h3 = 'minimax-h3'
  const plan = buildProviderRequest({
    provider: resolveProvider(h3),
    model: h3,
    prompt: 'animate',
    media: [FIRST],
  })
  assert.equal(plan.path, 'v2/video_generation')
  assert.equal(plan.body.duration, 5)
  assert.equal(plan.body.resolution, '2K')
  assert.equal(plan.body.content[0].text, 'animate')
  assert.deepEqual(plan.body.content[1], {
    type: 'image_url',
    image_url: { url: FIRST.url },
    role: 'first_frame',
  })

  const hailuo = 'MiniMax-Hailuo-2.3'
  const hailuoPlan = buildProviderRequest({
    provider: resolveProvider(hailuo),
    model: hailuo,
    prompt: 'animate',
    resolution: '768p',
    aspect: 'adaptive',
  })
  assert.equal(hailuoPlan.body.duration, 6)
  assert.equal(hailuoPlan.body.resolution, '768P')
  assert.equal(hailuoPlan.body.ratio, 'adaptive')

  assert.throws(
    () => buildProviderRequest({
      provider: resolveProvider(h3),
      model: h3,
      prompt: '   ',
      media: [FIRST],
    }),
    /MiniMax 视频需要 --prompt/,
  )
})

test('HappyHorse request maps media roles and rejects unsupported combinations', () => {
  const i2v = 'happyhorse-1.1-i2v'
  const plan = buildProviderRequest({
    provider: resolveProvider(i2v),
    model: i2v,
    prompt: 'waves',
    media: [FIRST],
  })
  assert.equal(plan.path, 'api/v1/services/aigc/video-generation/video-synthesis')
  assert.deepEqual(plan.body, {
    model: i2v,
    input: { prompt: 'waves', media: [{ type: 'first_frame', url: FIRST.url }] },
    parameters: { duration: 5, resolution: '720P' },
  })

  const imageOnly = buildProviderRequest({
    provider: resolveProvider(i2v),
    model: i2v,
    prompt: '',
    media: [FIRST],
  })
  assert.deepEqual(imageOnly.body.input, { media: [{ type: 'first_frame', url: FIRST.url }] })

  const r2v = 'happyhorse-1.1-r2v'
  const reference = buildProviderRequest({
    provider: resolveProvider(r2v),
    model: r2v,
    prompt: 'waves',
    media: [REF],
  })
  assert.deepEqual(reference.body.input.media, [{ type: 'reference_image', url: REF.url }])

  assert.throws(
    () => buildProviderRequest({
      provider: resolveProvider('happyhorse-1.1-t2v'),
      model: 'happyhorse-1.1-t2v',
      prompt: 'waves',
      media: [FIRST],
    }),
    /t2v 模型不能接收图片/,
  )
  assert.throws(
    () => buildProviderRequest({
      provider: resolveProvider('happyhorse-1.1-i2v'),
      model: 'happyhorse-1.1-i2v',
      prompt: 'waves',
    }),
    /需要且只能提供 1 张首帧/,
  )
  assert.throws(
    () => buildProviderRequest({
      provider: resolveProvider(i2v),
      model: i2v,
      prompt: 'waves',
      media: [LAST],
    }),
    /不支持 --last-frame/,
  )
  assert.throws(
    () => buildProviderRequest({
      provider: resolveProvider('happyhorse-1.0-video-edit'),
      model: 'happyhorse-1.0-video-edit',
      prompt: 'waves',
      media: [FIRST],
    }),
    /暂不支持 HappyHorse 的 video-edit/,
  )
  assert.throws(
    () => buildProviderRequest({
      provider: resolveProvider(r2v),
      model: r2v,
      prompt: 'waves',
      media: [FIRST],
    }),
    /r2v 模型需要至少 1 张参考图/,
  )
})

test('create and status responses are normalized for all three providers', () => {
  assert.equal(parseCreateTaskId('seedance', { id: 'seed-1' }), 'seed-1')
  assert.equal(parseCreateTaskId('minimax', { task_id: 'mm-1' }), 'mm-1')
  assert.equal(parseCreateTaskId('happyhorse', { output: { task_id: 'hh-1' } }), 'hh-1')
  assert.throws(() => parseCreateTaskId('seedance', { status: 'queued' }), /缺少任务 ID/)

  assert.deepEqual(parseTaskState('seedance', { status: 'running' }), {
    state: 'pending',
    remoteStatus: 'running',
    videoUrl: null,
    error: null,
  })
  assert.deepEqual(
    parseTaskState('seedance', { status: 'succeeded', content: { video_url: 'https://v/1.mp4' } }),
    { state: 'succeeded', remoteStatus: 'succeeded', videoUrl: 'https://v/1.mp4', error: null },
  )
  assert.equal(
    parseTaskState('seedance', { status: 'succeeded' }).state,
    'pending',
  )
  assert.equal(
    parseTaskState('seedance', { status: 'failed', error: { message: 'boom' } }).state,
    'failed',
  )
  assert.equal(
    parseTaskState('minimax', {
      task: { status: 'succeeded', content: { url: 'https://v/1.mp4' } },
    }).videoUrl,
    'https://v/1.mp4',
  )
  assert.equal(
    parseTaskState('minimax', { task: { status: 'failed', error: { message: 'boom' } } }).state,
    'failed',
  )
  assert.equal(
    parseTaskState('happyhorse', {
      output: { task_status: 'SUCCEEDED', video_url: 'https://v/1.mp4' },
    }).state,
    'succeeded',
  )
  assert.equal(
    parseTaskState('happyhorse', { output: { task_status: 'FAILED', message: 'boom' } }).state,
    'failed',
  )
  assert.throws(() => parseTaskState('seedance', {}), /缺少可识别的状态字段/)
  assert.equal(parseTaskState('happyhorse', { output: { task_status: 'RUNNING' } }).state, 'pending')
})

test('local images become data URLs and video type detection rejects non-video bytes', async () => {
  const dir = await makeTempDir('yiai-video-media-')
  try {
    const imagePath = path.join(dir, 'first.png')
    await fs.writeFile(imagePath, PNG_BYTES)
    const media = await loadVideoMedia({
      firstFrame: imagePath,
      referenceImages: ['https://example.com/ref.png'],
      cwd: dir,
    })
    assert.equal(media.length, 2)
    assert.equal(media[0].role, 'first_frame')
    assert.match(media[0].url, /^data:image\/png;base64,/)
    assert.equal(media[1].role, 'reference_image')
    assert.equal(media[1].url, 'https://example.com/ref.png')
  } finally {
    await removeTempDir(dir)
  }

  const mp4 = Buffer.concat([
    Buffer.from([0, 0, 0, 0x18]),
    Buffer.from('ftypisom', 'ascii'),
    Buffer.alloc(24),
  ])
  assert.deepEqual(detectVideoType(mp4), { mime: 'video/mp4', ext: 'mp4' })
  assert.deepEqual(
    detectVideoType(Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0])),
    { mime: 'video/webm', ext: 'webm' },
  )
  assert.equal(detectVideoType(Buffer.from('<html>not a video</html>')), null)
})
