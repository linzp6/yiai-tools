import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import {
  applyGenerationDefaults,
  normalizeGenerationDefaults,
  normalizeProfileDefaults,
} from '../plugins/yiai-image-gen/skills/yiai-image-gen/scripts/lib/preferences.mjs'
import {
  loadConfig,
  resolveSettings,
  saveConfig,
} from '../plugins/yiai-image-gen/skills/yiai-image-gen/scripts/lib/config.mjs'
import { cleanEnv, makeTempDir, removeTempDir } from './helpers.mjs'

test('generation defaults normalize into profile-specific stored fields', () => {
  const defaults = normalizeGenerationDefaults({
    'gpt-image': {
      aspect: '9:16',
      resolution: '1k',
      quality: 'HIGH',
      background: 'Transparent',
      output_format: 'PNG',
    },
    grok: { aspect: '16:9', resolution: '2k' },
    generic: {
      size: '1024x1536',
      quality: 'High',
      background: 'Opaque',
      output_format: 'WebP',
    },
  })

  assert.deepEqual(defaults, {
    'gpt-image': {
      aspect: '9:16',
      resolution: '1K',
      quality: 'high',
      background: 'transparent',
      output_format: 'png',
    },
    grok: { aspect: '16:9', resolution: '2K' },
    generic: {
      size: '1024x1536',
      quality: 'high',
      background: 'opaque',
      output_format: 'webp',
    },
  })
  assert.deepEqual(normalizeProfileDefaults('gpt-image', { aspect: '9:16' }), { aspect: '9:16' })
  assert.deepEqual(normalizeProfileDefaults('gpt-image', { output_format: 'GIF' }), { output_format: 'gif' })
  assert.deepEqual(normalizeProfileDefaults('grok', { resolution: '2k' }), { resolution: '2K' })
})

test('generation defaults reject unknown profiles, fields and invalid combinations', () => {
  assert.throws(
    () => normalizeGenerationDefaults({ unknown: { size: '1024x1024' } }),
    /未知模型档位 "unknown"/,
  )
  assert.throws(
    () => normalizeProfileDefaults('gpt-image', { aspect: '5:4', quality: 'high' }),
    /不支持比例 5:4/,
  )
  assert.throws(
    () => normalizeProfileDefaults('gpt-image', { background: 'transparent', output_format: 'jpeg' }),
    /透明背景需要使用/,
  )
  assert.throws(
    () => normalizeProfileDefaults('grok', { quality: 'high' }),
    /不支持字段 "quality"/,
  )
  assert.throws(
    () => normalizeProfileDefaults('generic', { aspect: '16:9' }),
    /不支持字段 "aspect"/,
  )
  assert.throws(
    () => normalizeGenerationDefaults({ 'gpt-image': { quality: 1 } }),
    /必须是字符串/,
  )
  assert.throws(
    () => normalizeGenerationDefaults([]),
    /generation_defaults 必须是对象/,
  )
})

test('default generation options fill only unspecified fields', () => {
  const defaults = {
    aspect: '9:16',
    resolution: '1K',
    quality: 'high',
    background: 'transparent',
    output_format: 'png',
  }
  const input = { prompt: 'test' }
  const applied = applyGenerationDefaults(input, { defaults })
  assert.deepEqual(applied, ['aspect', 'resolution', 'quality', 'background', 'output_format'])
  assert.deepEqual(input, {
    prompt: 'test',
    aspect: '9:16',
    resolution: '1K',
    quality: 'high',
    background: 'transparent',
    outputFormat: 'png',
  })

  const partial = { aspect: '1:1', quality: 'low' }
  const partialApplied = applyGenerationDefaults(partial, { defaults })
  assert.deepEqual(partialApplied, ['resolution', 'background', 'output_format'])
  assert.equal(partial.aspect, '1:1')
  assert.equal(partial.quality, 'low')
  assert.equal(partial.resolution, '1K')

  const sized = { size: '1024x1024' }
  assert.deepEqual(applyGenerationDefaults(sized, { defaults }), ['quality', 'background', 'output_format'])
  assert.equal(sized.size, '1024x1024')
  assert.equal(sized.aspect, undefined)
  assert.equal(sized.resolution, undefined)

  const edited = { prompt: 'edit' }
  assert.deepEqual(applyGenerationDefaults(edited, { defaults, edit: true }), [])
  assert.deepEqual(edited, { prompt: 'edit' })
})

test('generation defaults can be stored in and read from the plugin config', async () => {
  const root = await makeTempDir()
  try {
    const stateDir = path.join(root, 'state')
    const env = cleanEnv({ YIAI_IMAGE_CONFIG_DIR: stateDir })
    const options = { env, cwd: root, homeDir: root }
    const generationDefaults = {
      'gpt-image': { aspect: '9:16', resolution: '1K', quality: 'high' },
    }
    const saved = await saveConfig(options, {
      default_model: 'gpt-image-2',
      generation_defaults: generationDefaults,
    })
    assert.deepEqual(saved.generation_defaults, generationDefaults)

    const loaded = await loadConfig(options)
    assert.deepEqual(loaded.config.generation_defaults, generationDefaults)
    const settings = resolveSettings({ ...options, config: loaded.config })
    assert.deepEqual(settings.generationDefaults, generationDefaults)
  } finally {
    await removeTempDir(root)
  }
})
