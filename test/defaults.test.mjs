import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { runCli } from '../plugins/yiai-image-gen/skills/yiai-image-gen/scripts/lib/cli.mjs'
import {
  captureIO,
  cleanEnv,
  makeTempDir,
  PNG_BYTES,
  removeTempDir,
} from './helpers.mjs'

async function run(env, cwd, args) {
  const captured = captureIO()
  const code = await runCli(args, {
    env,
    cwd,
    out: captured.io.out,
    err: captured.io.err,
  })
  return { code, out: captured.out.join('\n'), err: captured.err.join('\n') }
}

async function writeConfig(stateDir, config) {
  await fs.mkdir(stateDir, { recursive: true })
  await fs.writeFile(path.join(stateDir, 'config.json'), JSON.stringify(config))
}

test('saved generation defaults apply to new generations while explicit flags win', async () => {
  const root = await makeTempDir()
  try {
    const stateDir = path.join(root, 'state')
    await writeConfig(stateDir, {
      default_model: 'gpt-image-2',
      generation_defaults: {
        'gpt-image': {
          aspect: '9:16',
          resolution: '1K',
          quality: 'high',
          background: 'opaque',
          output_format: 'png',
        },
        grok: { aspect: '16:9', resolution: '2K' },
      },
    })
    const env = cleanEnv({ YIAI_IMAGE_CONFIG_DIR: stateDir })

    const defaults = await run(env, root, ['--dry-run', '--prompt', 'test'])
    assert.equal(defaults.code, 0, defaults.err)
    assert.match(defaults.err, /已应用保存的默认生图参数（GPT Image）/)
    assert.match(defaults.out, /^Aspect: 9:16$/m)
    assert.match(defaults.out, /^Resolution: 1K$/m)
    assert.match(defaults.out, /"size": "720x1280"/)
    assert.match(defaults.out, /"quality": "high"/)
    assert.match(defaults.out, /"background": "opaque"/)
    assert.match(defaults.out, /"output_format": "png"/)

    const explicit = await run(env, root, [
      '--dry-run', '--prompt', 'test',
      '--size', '1024x1024',
      '--quality', 'low',
      '--background', 'opaque',
      '--output-format', 'webp',
    ])
    assert.equal(explicit.code, 0, explicit.err)
    assert.doesNotMatch(explicit.err, /已应用保存的默认生图参数/)
    assert.match(explicit.out, /"size": "1024x1024"/)
    assert.match(explicit.out, /"quality": "low"/)
    assert.match(explicit.out, /"background": "opaque"/)
    assert.match(explicit.out, /"output_format": "webp"/)
    assert.doesNotMatch(explicit.out, /^Aspect: 9:16$/m)
    assert.doesNotMatch(explicit.out, /^Resolution: 1K$/m)

    const grok = await run(env, root, [
      '--dry-run', '--prompt', 'test', '--model', 'grok-imagine-image',
    ])
    assert.equal(grok.code, 0, grok.err)
    assert.match(grok.err, /已应用保存的默认生图参数（Grok Imagine）/)
    assert.match(grok.out, /"aspect_ratio": "16:9"/)
    assert.match(grok.out, /"resolution": "2k"/)
    assert.doesNotMatch(grok.out, /"size": "720x1280"/)
  } finally {
    await removeTempDir(root)
  }
})

test('edits skip saved defaults and --get-config reports the saved defaults', async () => {
  const root = await makeTempDir()
  try {
    const stateDir = path.join(root, 'state')
    await writeConfig(stateDir, {
      generation_defaults: {
        'gpt-image': {
          aspect: '9:16',
          resolution: '1K',
          quality: 'high',
          background: 'opaque',
          output_format: 'png',
        },
      },
    })
    const imagePath = path.join(root, 'reference.png')
    await fs.writeFile(imagePath, PNG_BYTES)
    const env = cleanEnv({ YIAI_IMAGE_CONFIG_DIR: stateDir })

    const edit = await run(env, root, [
      '--dry-run', '--edit', '--prompt', 'edit it', '--image', imagePath,
    ])
    assert.equal(edit.code, 0, edit.err)
    assert.match(edit.out, /Fields:/)
    assert.match(edit.out, /image=</)
    assert.doesNotMatch(edit.err, /已应用保存的默认生图参数/)
    assert.doesNotMatch(edit.out, /^Size:/m)
    assert.doesNotMatch(edit.out, /^Aspect:/m)
    assert.doesNotMatch(edit.out, /^Resolution:/m)
    assert.doesNotMatch(edit.out, /^\s+size=/m)
    assert.doesNotMatch(edit.out, /^\s+aspect=/m)
    assert.doesNotMatch(edit.out, /^\s+quality=/m)
    assert.doesNotMatch(edit.out, /^\s+background=/m)
    assert.doesNotMatch(edit.out, /^\s+output_format=/m)

    const shown = await run(env, root, ['--get-config'])
    assert.equal(shown.code, 0, shown.err)
    assert.match(shown.out, /Generation defaults \(gpt-image\): 比例=9:16，分辨率=1K，质量=high，背景=opaque，输出格式=png/)
  } finally {
    await removeTempDir(root)
  }
})
