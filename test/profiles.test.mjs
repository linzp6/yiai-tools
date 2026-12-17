import test from 'node:test'
import assert from 'node:assert/strict'
import {
  detectFamily,
  imageModelCandidates,
  resolveProfile,
  validateProfilesData,
} from '../plugins/yiai-image-gen/skills/yiai-image-gen/scripts/lib/profiles.mjs'

test('bundled profiles pass schema validation', () => {
  const validation = validateProfilesData()
  assert.deepEqual(validation.errors, [])
  assert.equal(validation.ok, true)
})

test('known image model families are detected while unrelated models are not', () => {
  assert.equal(detectFamily('gpt-image-2')?.id, 'gpt-image')
  assert.equal(detectFamily('grok-imagine-image-quality')?.id, 'grok')
  assert.equal(detectFamily('grok-imagine')?.id, 'grok')
  assert.equal(detectFamily('doubao-seedream-5-0-pro')?.id, 'seedream')
  assert.equal(detectFamily('seedream-4-5')?.id, 'seedream')
  assert.equal(detectFamily('gemini-3.1-flash-image')?.id, 'gemini-image')
  assert.equal(detectFamily('gemini-3-pro-image-preview')?.id, 'gemini-image')
  assert.equal(detectFamily('gemini-3-pro-imageless'), null)
  assert.equal(detectFamily('gpt-6-astra'), null)
  assert.equal(detectFamily('grok-4.7'), null)
})

test('resolveProfile honors auto and explicit overrides', () => {
  assert.equal(resolveProfile('gpt-image-2').id, 'gpt-image')
  assert.equal(resolveProfile('gemini-3-pro-image').id, 'generic')
  assert.equal(resolveProfile('my-custom-alias').id, 'generic')
  assert.equal(resolveProfile('my-custom-alias', 'generic').id, 'generic')
  assert.equal(resolveProfile('my-custom-alias', 'grok').id, 'grok')
  assert.equal(resolveProfile('grok-imagine-image', 'gpt-image').id, 'gpt-image')
  assert.throws(() => resolveProfile('gpt-image-2', 'nope'), /未知档位/)
})

test('list filtering shows only image candidates and deduplicates IDs', () => {
  const candidates = imageModelCandidates([
    { id: 'gpt-image-2' },
    { id: 'gemini-3-pro-image', owned_by: 'google' },
    { id: 'gpt-5.6-luna' },
    { id: 'gpt-image-2' },
    { id: 'grok-imagine-image' },
  ])
  assert.deepEqual(candidates.map((entry) => entry.id), ['gpt-image-2', 'gemini-3-pro-image', 'grok-imagine-image'])
  assert.equal(candidates[1].family.profile, 'generic')
})
