import test from 'node:test'
import assert from 'node:assert/strict'
import {
  formatModelParamOptions,
  formatModelRequired,
  getVideoModelSpec,
  normalizeVideoModelDefaults,
} from '../plugins/yiai-video-gen/skills/yiai-video-gen/scripts/lib/model-specs.mjs'

test('MiniMax H3 model specs vary by submodel and expose required/default ratios', () => {
  const h3 = getVideoModelSpec('minimax', 'minimax-h3')
  assert.equal(h3.familyKey, 'minimax-h3')
  assert.deepEqual(h3.fields.resolution.options, ['768P', '2K'])
  assert.equal(h3.fields.resolution.default, null)
  assert.equal(h3.fields.resolution.suggested, '2K')
  assert.equal(h3.fields.duration.default, null)
  assert.equal(h3.fields.duration.suggested, 5)
  assert.equal(h3.fields.duration.min, 4)
  assert.equal(h3.fields.duration.max, 15)
  assert.ok(h3.requiredForDefault.includes('duration'))
  assert.ok(h3.requiredForDefault.includes('resolution'))
  assert.ok(h3.requiredForDefault.includes('aspect'))
  assert.equal(h3.fields.aspect.default, null)
  assert.equal(h3.fields.aspect.suggested, '16:9')
  assert.equal(h3.fields.aspect.uiOptions.includes('adaptive'), false)
  assert.match(h3.docs.url, /platform\.minimax\.cn/)

  const max = getVideoModelSpec('minimax', 'minimax-h3-max')
  assert.equal(max.familyKey, 'minimax-h3-max')
  assert.deepEqual(max.fields.resolution.options, ['480P', '768P'])
  assert.equal(max.fields.resolution.default, null)
  assert.equal(max.fields.resolution.suggested, '768P')
  assert.equal(max.fields.duration.min, 5)
  assert.ok(max.noteKeys.includes('minimax-max-last-frame'))

  const highspeed = getVideoModelSpec('minimax', 'minimax-h3-highspeed')
  assert.equal(highspeed.familyKey, 'minimax-h3-highspeed')
  assert.deepEqual(highspeed.fields.resolution.options, ['480P', '768P'])

  const lite = getVideoModelSpec('minimax', 'minimax-h3-lite')
  assert.equal(lite.familyKey, 'minimax-h3-lite')
  assert.ok(lite.noteKeys.includes('minimax-r2va-lite'))

  const hailuo = getVideoModelSpec('minimax', 'MiniMax-Hailuo-2.3')
  assert.equal(hailuo.familyKey, 'minimax-hailuo')
  assert.deepEqual(hailuo.fields.duration.values, [6, 10])
  assert.deepEqual(hailuo.fields.resolution.options, ['768P', '1080P'])
})

test('Seedance model specs expose official resolution, duration and ratio constraints', () => {
  const std = getVideoModelSpec('seedance', 'doubao-seedance-2-0-260128')
  assert.deepEqual(std.fields.resolution.options, ['480p', '720p', '1080p', '4k'])
  assert.equal(std.fields.resolution.default, '720p')
  assert.equal(std.fields.duration.allowAuto, true)
  assert.equal(std.fields.duration.max, 15)
  assert.equal(std.fields.aspect.default, 'adaptive')
  assert.deepEqual(std.fields.aspect.options, ['16:9', '4:3', '1:1', '3:4', '9:16', '21:9', 'adaptive'])
  assert.equal(std.requiredForDefault.length, 0)
  assert.match(std.docs.url, /ark\.volcengine\.com/)

  const mini = getVideoModelSpec('seedance', 'doubao-seedance-2-0-mini-260615')
  assert.deepEqual(mini.fields.resolution.options, ['480p', '720p'])
  const fast = getVideoModelSpec('seedance', 'doubao-seedance-2-0-fast-260128')
  assert.deepEqual(fast.fields.resolution.options, ['480p', '720p'])

  const v25 = getVideoModelSpec('seedance', 'doubao-seedance-2-5-260628')
  assert.equal(v25.familyLabel, 'Seedance 2.5')
  assert.deepEqual(v25.fields.resolution.options, ['480p', '720p', '1080p', '4k'])
  assert.equal(v25.fields.duration.max, 30)
  assert.ok(v25.noteKeys.includes('seedance-2-5-duration'))
  const flash = getVideoModelSpec('seedance', 'doubao-seedance-2-5-flash-260628')
  assert.deepEqual(flash.fields.resolution.options, ['480p', '720p'])

  const older = getVideoModelSpec('seedance', 'doubao-seedance-1-0-pro-250528')
  assert.deepEqual(older.fields.resolution.options, ['480p', '720p', '1080p'])
  const olderFast = getVideoModelSpec('seedance', 'doubao-seedance-1-0-fast-250528')
  assert.deepEqual(olderFast.fields.resolution.options, ['480p', '720p', '1080p'])
  assert.equal(olderFast.noteKeys.includes('seedance-small-resolution'), false)
  assert.equal(mini.noteKeys.includes('seedance-small-resolution'), true)
})

test('saved model defaults enforce required fields and per-model option lists', () => {
  const minimax = getVideoModelSpec('minimax', 'minimax-h3')
  assert.deepEqual(normalizeVideoModelDefaults(minimax, {
    duration: '5',
    resolution: '2k',
    aspect: '16:9',
  }, { forSaved: true }), {
    duration: 5,
    resolution: '2K',
    aspect: '16:9',
  })
  assert.throws(
    () => normalizeVideoModelDefaults(minimax, { duration: 5, resolution: '2K' }, { forSaved: true }),
    /必须设置 aspect/,
  )
  assert.throws(
    () => normalizeVideoModelDefaults(minimax, { duration: 5, resolution: '2K', aspect: 'adaptive' }, { forSaved: true }),
    /宽高比可选值/,
  )
  assert.throws(
    () => normalizeVideoModelDefaults(minimax, { duration: 5, resolution: '4K', aspect: '16:9' }, { forSaved: true }),
    /分辨率可选值/,
  )

  const seedance = getVideoModelSpec('seedance', 'doubao-seedance-2-0-mini-260615')
  assert.deepEqual(normalizeVideoModelDefaults(seedance, {}, { forSaved: true }), {
    duration: 5,
    resolution: '720p',
    aspect: 'adaptive',
  })
  assert.deepEqual(normalizeVideoModelDefaults(seedance, {
    duration: '-1',
    resolution: '480P',
    aspect: '9:16',
  }, { forSaved: true }), {
    duration: -1,
    resolution: '480p',
    aspect: '9:16',
  })
  assert.throws(
    () => normalizeVideoModelDefaults(seedance, { resolution: '1080p' }, { forSaved: true }),
    /分辨率可选值/,
  )

  const happyhorse = getVideoModelSpec('happyhorse', 'happyhorse-1.1-t2v')
  assert.equal(happyhorse.fields.resolution.allowCustom, true)
  assert.deepEqual(normalizeVideoModelDefaults(happyhorse, { resolution: '1080p' }, { forSaved: true }), {
    duration: 5,
    resolution: '1080P',
  })
})

test('model spec summaries list required and supported parameters', () => {
  const seedance = getVideoModelSpec('seedance', 'doubao-seedance-2-0-mini-260615')
  assert.equal(formatModelRequired(seedance), 'model、content')
  assert.match(formatModelParamOptions(seedance), /时长 4-15 秒/)
  assert.match(formatModelParamOptions(seedance), /分辨率 480p\/720p/)
  const minimax = getVideoModelSpec('minimax', 'minimax-h3')
  assert.match(formatModelParamOptions(minimax), /分辨率 768P\/2K/)
})
