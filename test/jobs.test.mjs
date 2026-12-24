import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import {
  JobStore,
  createJobRecord,
  findJobFile,
  formatJobStatus,
  jobFilePath,
  listJobFiles,
  readJobFile,
  updateJobAfterDownload,
} from '../plugins/yiai-image-gen/skills/yiai-image-gen/scripts/lib/jobs.mjs'
import { makeTempDir, removeTempDir } from './helpers.mjs'

const plan = {
  model: 'gpt-image-2',
  profileId: 'gpt-image',
  endpoint: 'images/generations',
  timeoutSeconds: 600,
  fields: { size: '1024x1024' },
  aspect: '1:1',
  resolution: '1K',
  referenceCount: 0,
  requestMode: 'json',
  edit: false,
}

test('job records can be created before submission and preserve ambiguous states', async () => {
  const root = await makeTempDir()
  try {
    const jobsDir = path.join(root, 'jobs')
    const jobId = 'yiai-20260101-000000-abcdef'
    const filePath = jobFilePath(jobsDir, jobId)
    const store = await JobStore.create(filePath, createJobRecord({ jobId, plan, itemCount: 1 }))
    assert.equal(store.record.items[0].state, 'queued')
    assert.equal(JSON.stringify(store.record).includes('prompt'), false)
    await store.update((next) => { next.items[0].state = 'sending' })
    const loaded = await readJobFile(filePath)
    assert.equal(loaded.items[0].state, 'sending')
    const original = await fs.readFile(filePath, 'utf8')
    await assert.rejects(
      JobStore.create(filePath, createJobRecord({ jobId, plan, itemCount: 4 })),
      (error) => error?.code === 'job_exists',
    )
    assert.equal(await fs.readFile(filePath, 'utf8'), original)
    assert.equal((await readJobFile(filePath)).items.length, 1)
    const text = formatJobStatus(loaded, { filePath })
    assert.match(text, /状态未知/)
    assert.match(text, /可能已扣费/)
    assert.equal(await findJobFile(jobId, [path.join(root, 'missing'), jobsDir]), filePath)
    const files = await listJobFiles([jobsDir])
    assert.equal(files.length, 1)
    assert.equal(files[0].filePath, filePath)
  } finally {
    await removeTempDir(root)
  }
})

test('download recovery updates a persisted job only after all images are saved', async () => {
  const root = await makeTempDir()
  try {
    const jobsDir = path.join(root, 'jobs')
    const jobId = 'yiai-20260101-000000-123456'
    const filePath = jobFilePath(jobsDir, jobId)
    const pendingPath = path.join(root, 'pending.json')
    const savedPath = path.join(root, 'saved.png')
    const store = await JobStore.create(filePath, createJobRecord({ jobId, plan, itemCount: 1 }))
    await store.update((next) => {
      next.items[0].state = 'billed-not-saved'
      next.items[0].total_images = 1
      next.items[0].pending_files = [pendingPath]
    })
    const updated = await updateJobAfterDownload({
      jobId,
      itemIndex: 0,
      pendingPath,
      savedPath,
      searchDirectories: [jobsDir],
    })
    assert.equal(updated.updated, true)
    const loaded = await readJobFile(filePath)
    assert.equal(loaded.items[0].state, 'saved')
    assert.deepEqual(loaded.items[0].saved_files, [savedPath])
    assert.deepEqual(loaded.items[0].pending_files, [])
    assert.ok(loaded.completed_at)
  } finally {
    await removeTempDir(root)
  }
})
