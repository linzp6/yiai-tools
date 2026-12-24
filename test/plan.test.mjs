import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { MAX_LOCAL_IMAGE_BYTES } from '../plugins/yiai-image-gen/skills/yiai-image-gen/scripts/lib/constants.mjs'
import { buildRequest, createPlan, previewRequest } from '../plugins/yiai-image-gen/skills/yiai-image-gen/scripts/lib/plan.mjs'
import {
  encodePngRgba,
  makeMaskPng,
  makeTempDir,
  PNG_BYTES,
  removeTempDir,
} from './helpers.mjs'

const DEFAULTS = { defaultModel: 'gpt-image-2' }

test('GPT Image aspect and resolution map to exact pixel sizes', async () => {
  const plan = await createPlan({
    prompt: 'a cat',
    aspect: '16:9',
    resolution: '2K',
  }, DEFAULTS)
  assert.equal(plan.model, 'gpt-image-2')
  assert.equal(plan.profileId, 'gpt-image')
  assert.equal(plan.fields.size, '2560x1440')
  assert.equal(plan.aspect, '16:9')
  assert.equal(plan.resolution, '2K')
  assert.equal(plan.endpoint, 'images/generations')
  assert.equal(plan.requestMode, 'json')
})

test('GPT Image fills the missing dimension with its profile default', async () => {
  const aspectOnly = await createPlan({ prompt: 'a cat', aspect: '1:1' }, DEFAULTS)
  assert.equal(aspectOnly.fields.size, '1024x1024')
  const resolutionOnly = await createPlan({ prompt: 'a cat', resolution: '2K' }, DEFAULTS)
  assert.equal(resolutionOnly.fields.size, '2048x2048')
  const unspecified = await createPlan({ prompt: 'a cat' }, DEFAULTS)
  assert.equal('size' in unspecified.fields, false)
})

test('GPT Image validates option values and transparent background rules', async () => {
  const transparent = await createPlan({
    prompt: 'sticker',
    background: 'transparent',
  }, DEFAULTS)
  assert.equal(transparent.fields.background, 'transparent')
  assert.equal(transparent.fields.output_format, 'png')

  await assert.rejects(
    createPlan({
      prompt: 'sticker',
      background: 'transparent',
      outputFormat: 'jpeg',
    }, DEFAULTS),
    /透明背景/,
  )
  await assert.rejects(createPlan({ prompt: 'x', quality: 'ultra' }, DEFAULTS), /只支持/)
  await assert.rejects(createPlan({ prompt: 'x', background: 'blue' }, DEFAULTS), /只支持/)
})

test('GPT Image passes through GIF output for models that support it', async () => {
  const plan = await createPlan({
    model: 'gpt-image-2.6-sunburst',
    prompt: 'a looping lantern',
    outputFormat: 'GIF',
  }, DEFAULTS)
  assert.equal(plan.profileId, 'gpt-image')
  assert.equal(plan.fields.output_format, 'gif')

  await assert.rejects(
    createPlan({
      model: 'gpt-image-2.6-sunburst',
      prompt: 'x',
      background: 'transparent',
      outputFormat: 'gif',
    }, DEFAULTS),
    /透明背景/,
  )
})

test('--size cannot be combined with --aspect or --resolution', async () => {
  await assert.rejects(
    createPlan({ prompt: 'x', size: '1024x1024', aspect: '1:1' }, DEFAULTS),
    /不能同时/,
  )
  await assert.rejects(
    createPlan({ prompt: 'x', aspect: '7:3' }, DEFAULTS),
    /不支持比例/,
  )
  await assert.rejects(
    createPlan({ prompt: 'x', resolution: '8K' }, DEFAULTS),
    /不支持分辨率/,
  )
  await assert.rejects(
    createPlan({ prompt: 'x', size: 'huge' }, DEFAULTS),
    /--size/,
  )
  const explicit = await createPlan({ prompt: 'x', size: '1536x1024' }, DEFAULTS)
  assert.equal(explicit.fields.size, '1536x1024')
})

test('Grok Imagine uses native aspect_ratio and resolution fields and its own limits', async () => {
  const plan = await createPlan({
    model: 'grok-imagine-image',
    prompt: 'x',
    aspect: '16:9',
    resolution: '2K',
  }, DEFAULTS)
  assert.equal(plan.profileId, 'grok')
  assert.equal(plan.fields.aspect_ratio, '16:9')
  assert.equal(plan.fields.resolution, '2k')
  await assert.rejects(
    createPlan({ model: 'grok-imagine-image', prompt: 'x', resolution: '4K' }, DEFAULTS),
    /不支持分辨率/,
  )
  await assert.rejects(
    createPlan({ model: 'grok-imagine-image', prompt: 'x', quality: 'high' }, DEFAULTS),
    /不接受/,
  )
})

test('generic profile refuses aspect conversion and keeps explicit public fields', async () => {
  const generic = await createPlan({
    model: 'gemini-3-pro-image',
    prompt: 'x',
    size: '1024x1024',
    quality: 'high',
  }, DEFAULTS)
  assert.equal(generic.profileId, 'generic')
  assert.equal(generic.fields.size, '1024x1024')
  assert.equal(generic.fields.quality, 'high')
  assert.ok(generic.warnings.some((warning) => warning.includes('通用档位')))
  await assert.rejects(
    createPlan({ model: 'gemini-3-pro-image', prompt: 'x', aspect: '16:9' }, DEFAULTS),
    /通用档位/,
  )
  await assert.rejects(
    createPlan({ model: 'gemini-3-pro-image', prompt: 'x', background: 'blue' }, DEFAULTS),
    /只支持/,
  )
})

test('explicit profile works for a custom model alias', async () => {
  const plan = await createPlan({
    model: 'my-image-alias',
    profile: 'gpt-image',
    prompt: 'x',
    aspect: '1:1',
  }, DEFAULTS)
  assert.equal(plan.profileId, 'gpt-image')
  assert.equal(plan.fields.size, '1024x1024')
  assert.ok(plan.warnings.some((warning) => warning.includes('--profile')))
})

test('prompt repetition and batch-inline produce independent items', async () => {
  const repeated = await createPlan({ prompt: 'same', count: 3 }, DEFAULTS)
  assert.deepEqual(repeated.items.map((item) => item.prompt), ['same', 'same', 'same'])
  const batch = await createPlan({ batchPrompts: ['one', 'two'], count: undefined }, DEFAULTS)
  assert.deepEqual(batch.items.map((item) => item.prompt), ['one', 'two'])
  await assert.rejects(createPlan({ prompt: 'x', count: 101 }, DEFAULTS), /最多提交 100/)
  await assert.rejects(createPlan({ prompt: 'x', count: 'abc' }, DEFAULTS), /--count/)
  await assert.rejects(createPlan({ batchPrompts: ['ok', '   '] }, DEFAULTS), /第 2 项/)
  await assert.rejects(createPlan({ prompt: 'x', batchPrompts: ['y'] }, DEFAULTS), /不能与 --prompt/)
  await assert.rejects(createPlan({ batchPrompts: ['y'], count: 2 }, DEFAULTS), /不能与 --count/)
  await assert.rejects(createPlan({ batchPrompts: ['y'], count: 1 }, DEFAULTS), /不能与 --count/)
})

test('edit validation requires images and rejects images on generation', async () => {
  await assert.rejects(createPlan({ prompt: 'x', edit: true }, DEFAULTS), /至少需要一个 --image/)
  await assert.rejects(
    createPlan({ prompt: 'x', images: ['https://example.com/a.png'] }, DEFAULTS),
    /--edit/,
  )
  await assert.rejects(
    createPlan({ prompt: 'x', edit: true, images: [] }, DEFAULTS),
    /至少需要一个 --image/,
  )
})

test('local references use multipart, while remote or mixed references use JSON edits', async () => {
  const root = await makeTempDir()
  try {
    const localPath = path.join(root, 'reference image.png')
    await fs.writeFile(localPath, PNG_BYTES)
    const local = await createPlan({
      prompt: 'make it blue',
      edit: true,
      images: [localPath],
    }, { ...DEFAULTS, cwd: root })
    assert.equal(local.requestMode, 'multipart')
    const localRequest = buildRequest(local, local.items[0])
    assert.match(localRequest.headers['Content-Type'], /^multipart\/form-data; boundary=/)
    assert.match(localRequest.headers['Content-Type'], /boundary=/)
    const localBody = localRequest.body.toString('utf8')
    assert.match(localBody, /name="model"\r\n\r\ngpt-image-2/)
    assert.match(localBody, /name="prompt"\r\n\r\nmake it blue/)
    assert.match(localBody, /name="image"; filename="reference image\.png"/)
    assert.equal(localBody.includes('Authorization'), false)

    const mixed = await createPlan({
      prompt: 'combine',
      edit: true,
      images: [localPath, 'https://example.com/remote.png'],
    }, { ...DEFAULTS, cwd: root })
    assert.equal(mixed.requestMode, 'json-edits')
    const jsonRequest = buildRequest(mixed, mixed.items[0])
    assert.equal(jsonRequest.headers['Content-Type'], 'application/json')
    const mixedBody = JSON.parse(jsonRequest.body.toString('utf8'))
    assert.equal(mixedBody.images.length, 2)
    assert.match(mixedBody.images[0].image_url, /^data:image\/png;base64,/)
    assert.equal(mixedBody.images[1].image_url, 'https://example.com/remote.png')

    const remoteOnly = await createPlan({
      prompt: 'edit',
      edit: true,
      images: ['https://example.com/a.png'],
    }, DEFAULTS)
    assert.equal(remoteOnly.requestMode, 'json-edits')
    assert.equal(buildRequest(remoteOnly, remoteOnly.items[0]).body.includes('data:image'), false)
  } finally {
    await removeTempDir(root)
  }
})

test('malformed, oversized and too-many reference images fail during preflight', async () => {
  const root = await makeTempDir()
  try {
    const textPath = path.join(root, 'not-image.png')
    await fs.writeFile(textPath, 'this is not an image')
    await assert.rejects(
      createPlan({ prompt: 'x', edit: true, images: [textPath] }, { ...DEFAULTS, cwd: root }),
      /只支持 PNG、JPEG 或 WebP/,
    )

    const largePath = path.join(root, 'large.png')
    const handle = await fs.open(largePath, 'w')
    await handle.truncate(MAX_LOCAL_IMAGE_BYTES + 1)
    await handle.close()
    await assert.rejects(
      createPlan({ prompt: 'x', edit: true, images: [largePath] }, { ...DEFAULTS, cwd: root }),
      /超过 20MB 上限/,
    )

    const urls = Array.from({ length: 4 }, (_, index) => `https://example.com/${index}.png`)
    await assert.rejects(
      createPlan({
        model: 'grok-imagine-image',
        prompt: 'x',
        edit: true,
        images: urls,
      }, DEFAULTS),
      /最多支持 3 张参考图/,
    )
  } finally {
    await removeTempDir(root)
  }
})

test('batch edits share one set of reference images', async () => {
  const root = await makeTempDir()
  try {
    const localPath = path.join(root, 'ref.png')
    await fs.writeFile(localPath, PNG_BYTES)
    const plan = await createPlan({
      prompt: undefined,
      batchPrompts: ['one', 'two'],
      edit: true,
      images: [localPath],
    }, { ...DEFAULTS, cwd: root })
    assert.equal(plan.items.length, 2)
    assert.equal(plan.referenceCount, 1)
    assert.equal(plan.requestMode, 'multipart')
  } finally {
    await removeTempDir(root)
  }
})

test('request previews never include the Authorization value or raw local image bytes', async () => {
  const root = await makeTempDir()
  try {
    const localPath = path.join(root, 'ref.png')
    await fs.writeFile(localPath, PNG_BYTES)
    const plan = await createPlan({
      prompt: 'x',
      edit: true,
      images: [localPath],
    }, { ...DEFAULTS, cwd: root })
    const preview = previewRequest(plan, plan.items[0], {
      base: { baseUrl: 'https://yiai.example.com', origin: 'https://yiai.example.com' },
    })
    assert.match(preview, /https:\/\/yiai\.example\.com\/v1\/images\/edits/)
    assert.match(preview, /Authorization: Bearer <省略/)
    assert.equal(preview.includes(PNG_BYTES.toString('base64')), false)
    const remote = await createPlan({
      prompt: 'x',
      edit: true,
      images: ['https://example.com/a.png'],
    }, DEFAULTS)
    const jsonPreview = previewRequest(remote, remote.items[0], { base: null })
    assert.match(jsonPreview, /<YIAI_BASE_URL>\/v1\/images\/edits/)
    assert.match(jsonPreview, /https:\/\/example\.com\/a\.png/)
  } finally {
    await removeTempDir(root)
  }
})

test('masked edits send the RGBA mask for the first reference with an explicit supported profile', async () => {
  const root = await makeTempDir()
  try {
    const sourcePath = path.join(root, 'source.png')
    const maskPath = path.join(root, 'region.png')
    const source = encodePngRgba(4, 3, Buffer.alloc(4 * 3 * 4, 255))
    const mask = makeMaskPng(4, 3, [[1, 1], [2, 1], [1, 2]])
    await fs.writeFile(sourcePath, source)
    await fs.writeFile(maskPath, mask)
    const plan = await createPlan({
      prompt: '把标记区域改成蓝色',
      edit: true,
      images: [sourcePath],
      mask: maskPath,
    }, { ...DEFAULTS, cwd: root })
    assert.equal(plan.mask.width, 4)
    assert.equal(plan.mask.height, 3)
    assert.equal(plan.profileId, 'gpt-image')

    const request = buildRequest(plan, plan.items[0])
    assert.match(request.headers['Content-Type'], /^multipart\/form-data; boundary=/)
    const body = request.body
    const maskPart = body.indexOf(Buffer.from('name="mask"; filename="region.png"'))
    const imagePart = body.indexOf(Buffer.from('name="image"; filename="source.png"'))
    assert.ok(maskPart > imagePart && imagePart >= 0)
    assert.ok(body.indexOf(mask) >= 0, 'multipart body must include the exact RGBA mask bytes')
    assert.match(body.toString('latin1'), /Content-Type: image\/png\r\n\r\n/)

    const preview = previewRequest(plan, plan.items[0], { base: null })
    assert.match(preview, /Mask: 4x3 RGBA PNG/)
    assert.match(preview, /mask=<region\.png, image\/png/)
    assert.equal(preview.includes(mask.toString('base64')), false)

    await assert.rejects(
      createPlan({ model: 'grok-imagine-image', prompt: 'change the marked area', edit: true, images: [sourcePath], mask: maskPath }, { ...DEFAULTS, cwd: root }),
      (error) => error.code === 'mask_unsupported_profile',
    )
  } finally {
    await removeTempDir(root)
  }
})

test('masked JSON edits encode the mask as a data URL while previews redact it', async () => {
  const root = await makeTempDir()
  try {
    const sourcePath = path.join(root, 'source.png')
    const maskPath = path.join(root, 'region.png')
    await fs.writeFile(sourcePath, encodePngRgba(4, 3, Buffer.alloc(4 * 3 * 4, 255)))
    const mask = makeMaskPng(4, 3, [[0, 0]])
    await fs.writeFile(maskPath, mask)
    const plan = await createPlan({
      prompt: 'edit only the marked dot',
      edit: true,
      images: [sourcePath, 'https://example.com/style.png'],
      mask: maskPath,
    }, { ...DEFAULTS, cwd: root })
    assert.equal(plan.requestMode, 'json-edits')
    const request = buildRequest(plan, plan.items[0])
    const body = JSON.parse(request.body.toString('utf8'))
    assert.equal(body.images.length, 2)
    assert.equal(body.mask.image_url, `data:image/png;base64,${mask.toString('base64')}`)
    const preview = previewRequest(plan, plan.items[0])
    assert.equal(preview.includes(mask.toString('base64')), false)
    assert.match(preview, /"mask"[\s\S]*<data:image\/png;base64,\d+ bytes 已省略>/)
  } finally {
    await removeTempDir(root)
  }
})

test('masked edits reject unsupported profiles, non-local first references and size mismatches', async () => {
  const root = await makeTempDir()
  try {
    const sourcePath = path.join(root, 'source.png')
    const maskPath = path.join(root, 'region.png')
    await fs.writeFile(sourcePath, encodePngRgba(4, 3, Buffer.alloc(4 * 3 * 4, 255)))
    await fs.writeFile(maskPath, makeMaskPng(5, 3, [[1, 1]]))
    await assert.rejects(
      createPlan({ prompt: 'x', mask: maskPath }, { ...DEFAULTS, cwd: root }),
      (error) => error.code === 'invalid_mask',
    )
    await assert.rejects(
      createPlan({ prompt: 'x', edit: true, images: [sourcePath], mask: maskPath, model: 'gemini-3-pro-image' }, { ...DEFAULTS, cwd: root }),
      (error) => error.code === 'mask_unsupported_profile',
    )
    await assert.rejects(
      createPlan({ prompt: 'x', edit: true, images: ['https://example.com/source.png'], mask: maskPath }, { ...DEFAULTS, cwd: root }),
      (error) => error.code === 'invalid_mask_source',
    )
    await assert.rejects(
      createPlan({ prompt: 'x', edit: true, images: [sourcePath], mask: maskPath }, { ...DEFAULTS, cwd: root }),
      (error) => error.code === 'mask_dimensions_mismatch',
    )
  } finally {
    await removeTempDir(root)
  }
})

test('GPT Image 2.6 markup edits encode markup and reject mask conflicts', async () => {
  const root = await makeTempDir()
  try {
    const sourcePath = path.join(root, 'source.png')
    const markupPath = path.join(root, 'markup.png')
    await fs.writeFile(sourcePath, encodePngRgba(4, 3, Buffer.alloc(4 * 3 * 4, 255)))
    const markup = makeMaskPng(4, 3, [[1, 1]])
    await fs.writeFile(markupPath, markup)
    const plan = await createPlan({ model: 'gpt-image-2.6-sunburst', prompt: 'edit the marked area', edit: true, images: [sourcePath], markup: markupPath }, { ...DEFAULTS, cwd: root })
    const request = buildRequest(plan, plan.items[0])
    assert.match(request.headers['Content-Type'], /^multipart\/form-data/)
    assert.ok(request.body.includes(Buffer.from('name="markup"; filename="markup.png"')))
    assert.ok(request.body.includes(markup))
    await assert.rejects(
      createPlan({ model: 'gpt-image-2.6-sunburst', prompt: 'x', edit: true, images: [sourcePath], mask: markupPath, markup: markupPath }, { ...DEFAULTS, cwd: root }),
      (error) => error.code === 'conflicting_markup_mask',
    )
  } finally {
    await removeTempDir(root)
  }
})
