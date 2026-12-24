import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { VERSION } from '../plugins/yiai-image-gen/skills/yiai-image-gen/scripts/lib/constants.mjs'
import { VERSION as VIDEO_VERSION } from '../plugins/yiai-video-gen/skills/yiai-video-gen/scripts/lib/constants.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

async function readJson(relativePath) {
  return JSON.parse(await fs.readFile(path.join(ROOT, relativePath), 'utf8'))
}

test('package metadata and the bundled runtime report the same version', async () => {
  const pkg = await readJson('package.json')
  assert.equal(pkg.name, 'yiai-tools')
  assert.equal(pkg.version, VERSION)
  assert.equal(pkg.version, VIDEO_VERSION)
  assert.equal(pkg.type, 'module')
  assert.equal(pkg.main, './dsh/index.js')
  assert.equal(pkg.dsh?.bundle?.patch, './dsh/cordis.patch.yml')
  assert.equal(pkg.engines?.dsh, '^0.3.0-rc.4')
  assert.equal(pkg.exports?.['./client'], './dsh/client.js')
  assert.equal(pkg.dsh?.client?.platform, 'web')
  assert.equal(pkg.dsh?.client?.immediately, true)
  for (const packageId of [
    '@deepseek-ai/dsh-client-ui-conversation',
    '@deepseek-ai/dsh-client-ui-layout',
    '@deepseek-ai/dsh-client-locale',
  ]) {
    assert.ok(pkg.dsh?.client?.inject?.includes(packageId), `client inject must include ${packageId}`)
  }
  assert.equal(pkg.exports?.['./locale/*'], './locale/*')
  assert.equal(pkg.peerDependenciesMeta?.['@deepseek-ai/dsh-skill-filesystem']?.optional, true)
  assert.equal(pkg.license, 'LGPL-3.0-or-later')
})

test('the package publishes both DSH entry files, both skills and the icon', async () => {
  const pkg = await readJson('package.json')
  for (const required of [
    'dsh/',
    'locale/',
    'plugins/yiai-image-gen/skills/',
    'plugins/yiai-image-gen/assets/plugin-icon.png',
    'plugins/yiai-video-gen/skills/',
    'README.md',
    'LICENSE',
  ]) {
    assert.ok(pkg.files.includes(required), `files must include ${required}`)
  }
  await fs.access(path.join(ROOT, 'dsh/index.js'))
  await fs.access(path.join(ROOT, 'dsh/client.js'))
  await fs.access(path.join(ROOT, 'dsh/image-config-api.mjs'))
  await fs.access(path.join(ROOT, 'dsh/video-config-api.mjs'))
  await fs.access(path.join(ROOT, 'dsh/workbench-api.mjs'))
  await fs.access(path.join(ROOT, 'dsh/cordis.patch.yml'))
  await fs.access(path.join(ROOT, 'LICENSE'))
  await fs.access(path.join(ROOT, 'plugins/yiai-image-gen/skills/yiai-image-gen/scripts/generate.mjs'))
  await fs.access(path.join(ROOT, 'plugins/yiai-video-gen/skills/yiai-video-gen/scripts/generate.mjs'))
})

test('the DSH bundle patch and plugin entry stay aligned', async () => {
  const pkg = await readJson('package.json')
  const patch = await fs.readFile(path.join(ROOT, 'dsh/cordis.patch.yml'), 'utf8')
  assert.match(patch, /id: yiai-tools/)
  assert.match(patch, /name: yiai-tools/)
  assert.equal(pkg.dsh?.bundle?.patch, './dsh/cordis.patch.yml')
  const entry = await fs.readFile(path.join(ROOT, 'dsh/index.js'), 'utf8')
  assert.match(entry, /export const name = 'yiai-tools'/)
  assert.match(entry, /includeDefaultRoots: false/)
  assert.match(entry, /providerName: 'yiai-tools'/)
  assert.match(entry, /plugins\/yiai-image-gen\/skills/)
  assert.match(entry, /plugins\/yiai-video-gen\/skills/)
  assert.match(entry, /registerImageConfigRoute/)
  assert.match(entry, /registerVideoConfigRoute/)
  assert.match(entry, /registerWorkbenchRoute/)
  assert.match(entry, /ctx\.inject\(\['webServer'\]/)
  assert.match(entry, /ctx\.inject\(\['webServer', 'sessions', 'workingDirectory'\]/)
  assert.doesNotMatch(entry, /connection/)
})

test('the DSH client and host share the settings route and slots', async () => {
  const client = await fs.readFile(path.join(ROOT, 'dsh/client.js'), 'utf8')
  const api = await fs.readFile(path.join(ROOT, 'dsh/image-config-api.mjs'), 'utf8')
  const videoApi = await fs.readFile(path.join(ROOT, 'dsh/video-config-api.mjs'), 'utf8')
  const workbenchApi = await fs.readFile(path.join(ROOT, 'dsh/workbench-api.mjs'), 'utf8')
  assert.match(client, /window\.__ModuleLoader__\.load\(\{/)
  assert.match(client, /id: 'yiai-tools'/)
  assert.match(client, /CONFIG_ROUTE = 'yiai-tools\/config'/)
  assert.match(client, /VIDEO_CONFIG_ROUTE = 'yiai-tools\/video-config'/)
  assert.match(client, /WORKBENCH_ROUTE = 'yiai-tools\/workbench'/)
  assert.match(client, /'conversation\.input\.left'/)
  assert.doesNotMatch(client, /conversation\.composer\.dock/)
  assert.match(client, /'shell\.overlay'/)
  assert.match(client, /id: 'yiai-tools-video-settings'/)
  assert.match(client, /id: 'yiai-tools-video-settings-dialog'/)
  assert.match(client, /function VideoSettingsTrigger\(/)
  assert.match(client, /function VideoSettingsDialog\(/)
  assert.match(client, /function WorkbenchView\(/)
  assert.match(client, /name: 'conversation\.view'/)
  assert.match(client, /id: 'yiai-tools-workbench'/)
  assert.match(client, /'data-conversation-composer-overlay': ''/)
  assert.match(client, /\[data-conversation-content\]:has\(\[data-yiai-workbench\]\) \[data-composer-seat\] \{\s+display: none;/)
  assert.match(client, /function handleSubmit\(\)/)
  assert.match(client, /WORKBENCH_UNCREATED_CODES/)
  const uncreatedCodes = client.slice(
    client.indexOf('const WORKBENCH_UNCREATED_CODES'),
    client.indexOf('const WORKBENCH_KNOWN_STATES'),
  )
  assert.doesNotMatch(uncreatedCodes, /'workbench_job_active'/, 'an in-flight submission must not release its retry guard')
  assert.match(client, /pendingCanRetry/)
  const savedIntent = client.indexOf('if (!saveWorkbenchState(requestSession, nextCanvas))')
  const postedIntent = client.indexOf("workbenchRequest('jobs', requestSession", savedIntent)
  assert.ok(savedIntent > 0 && postedIntent > savedIntent, 'submission intent must be persisted before the paid POST')
  assert.match(client, /workbench\.jobInterrupted/)
  assert.match(client, /workbenchRequest\('jobs'/)
  assert.match(workbenchApi, /WORKBENCH_PATH = '\/yiai-tools\/workbench'/)
  assert.match(workbenchApi, /createWorkbenchHandler/)
  assert.match(workbenchApi, /registerWorkbenchRoute/)
  assert.match(workbenchApi, /auth: 'required'/)
  assert.match(workbenchApi, /onJobCreated/)
  assert.match(workbenchApi, /workbench_session_key !== ws\.key/)
  assert.match(workbenchApi, /hasActiveOwnedJob/)
  assert.match(workbenchApi, /SUBMISSION_ID_PATTERN/)
  assert.match(client, /videoConfig\.unsupportedModel/)
  assert.match(client, /data\.modelWarning/)
  assert.match(client, /async function refreshModels\(\)/)
  assert.match(client, /imageConfig\.refreshModels/)
  assert.match(client, /imageConfig\.refreshing/)
  assert.match(client, /imageConfig\.refreshFailed/)
  assert.match(client, /videoConfig\.refreshModels/)
  assert.match(client, /videoConfig\.refreshing/)
  assert.match(client, /videoConfig\.refreshFailed/)
  assert.match(client, /draftsRef\.current\[form\.model\]/)
  assert.doesNotMatch(client, /tr\('imageConfig\.footnote'\)/)
  assert.doesNotMatch(client, /tr\('videoConfig\.footnote'/)
  assert.doesNotMatch(client, /tr\('videoConfig\.contentRequired'\)/)
  assert.doesNotMatch(client, /tr\('videoConfig\.unsavedDefaults'\)/)
  assert.doesNotMatch(client, /tr\('videoConfig\.requiredHint'\)/)
  assert.doesNotMatch(client, /tr\('videoConfig\.officialDocs'\)/)
  assert.doesNotMatch(client, /tr\('imageConfig\.reopenToRetry'\)/)
  assert.doesNotMatch(client, /tr\('videoConfig\.reopenToRetry'\)/)
  assert.doesNotMatch(client, /for \(const key of asArray\(spec\.noteKeys\)\)/)
  assert.match(api, /IMAGE_CONFIG_PATH = '\/yiai-tools\/config'/)
  assert.match(videoApi, /VIDEO_CONFIG_PATH = '\/yiai-tools\/video-config'/)
  assert.match(api, /auth: 'required'/)
  assert.match(videoApi, /auth: 'required'/)
  assert.doesNotMatch(api, /requestRejection/)
  assert.doesNotMatch(videoApi, /requestRejection/)
  assert.match(videoApi, /unsupported: !spec/)
  assert.match(videoApi, /videoConfigPath: settings\.videoConfigPath/)
})

test('image and video settings refresh their own routes without resetting the form', async () => {
  const client = await fs.readFile(path.join(ROOT, 'dsh/client.js'), 'utf8')
  const blocks = [...client.matchAll(/async function refreshModels\(\) \{([\s\S]*?)\n      \}\n/g)]
    .map((match) => match[1])
  assert.equal(blocks.length, 2)
  assert.match(blocks[0], /fetch\(CONFIG_ROUTE, \{[\s\S]*?cache: 'no-store'/)
  assert.match(blocks[0], /if \(body\.modelError\)/)
  assert.match(blocks[0], /setData\(\(current\) =>/)
  assert.doesNotMatch(blocks[0], /setForm\(/)
  assert.match(blocks[1], /fetch\(VIDEO_CONFIG_ROUTE, \{[\s\S]*?cache: 'no-store'/)
  assert.match(blocks[1], /if \(body\.modelError\)/)
  assert.match(blocks[1], /setData\(\(current\) =>/)
  assert.doesNotMatch(blocks[1], /setForm\(/)
})

test('the DSH client locale dictionaries stay balanced', async () => {
  const client = await fs.readFile(path.join(ROOT, 'dsh/client.js'), 'utf8')
  const [zhPart, enPart] = client.split('const en = {', 2)
  const keysOf = (part, prefix) => new Set(
    [...part.matchAll(new RegExp(`'${prefix}\\.([^']+)':`, 'g'))].map((match) => match[1]),
  )
  for (const prefix of ['imageConfig', 'videoConfig', 'workbench']) {
    const zhKeys = keysOf(zhPart, prefix)
    const enKeys = keysOf(enPart, prefix)
    assert.ok(zhKeys.size > (prefix === 'imageConfig' ? 20 : 40))
    assert.deepEqual([...zhKeys].sort(), [...enKeys].sort())
  }
  const referenced = new Set(
    [...client.matchAll(/tr\('(workbench\.[^']+)'/g)].map((match) => match[1]),
  )
  for (const key of referenced) {
    const zhKeys = keysOf(zhPart, 'workbench')
    const enKeys = keysOf(enPart, 'workbench')
    const name = key.slice('workbench.'.length)
    assert.ok(zhKeys.has(name), `missing Chinese workbench key ${key}`)
    assert.ok(enKeys.has(name), `missing English workbench key ${key}`)
  }
})

test('the DSH client stays free of host client imports and literal colors', async () => {
  const client = await fs.readFile(path.join(ROOT, 'dsh/client.js'), 'utf8')
  assert.doesNotMatch(client, /require\(['"]@deepseek-ai\//)
  assert.doesNotMatch(client, /#[0-9a-fA-F]{3,8}\b/)
  assert.doesNotMatch(client, /\brgba?\(/)
  assert.doesNotMatch(client, /\bhsla?\(/)
})

test('the DSH workbench paints real masks and persists them before a paid submission', async () => {
  const client = await fs.readFile(path.join(ROOT, 'dsh/client.js'), 'utf8')
  assert.match(client, /supportsMask: false/)
  assert.match(client, /const maskActive = Boolean\(maskMatchesFirst && maskDraft\s+&& \(maskDraft\.strokes\.length > 0 \|\| maskDraft\.redo\.length > 0\)\)/)
  assert.match(client, /const WORKBENCH_MASK_MAX_DIMENSION = 4096/)
  assert.match(client, /function paintWorkbenchMaskHistory\(/)
  assert.match(client, /globalCompositeOperation = stroke\.erase \? 'destination-out' : 'source-over'/)
  assert.match(client, /function handleMaskPointerDown\(/)
  assert.match(client, /function undoMaskStroke\(/)
  assert.match(client, /function redoMaskStroke\(/)
  assert.match(client, /function clearMaskMarks\(/)
  assert.match(client, /ref: maskCanvasRef/)
  assert.match(client, /toBlob\(\(blob\) =>/)
  assert.match(client, /raw\.mask\.referenceId !== references\[0\]/)
  assert.match(client, /payload\.mask = \{ referenceId: references\[0\], assetId: raw\.mask\.assetId \}/)
  assert.match(client, /maskUploadRef\.current = uploadToken/)
  assert.match(client, /const annotationAction = markupMode \? 'markup' : 'mask'/)
  assert.match(client, /if \(maskPayload\) payload\.mask = maskPayload/)
  assert.match(client, /if \(maskActive && !annotationSupported\)/)
  assert.match(client, /if \(!maskHasPaint\) \{\s+setSubmitError\(tr\('workbench\.maskEmpty'\)\)/)
  assert.match(client, /maskActive && \(!annotationSupported \|\| !maskHasPaint\)/)
  const maskUploaded = client.indexOf('const annotationAction = markupMode ? \'markup\' : \'mask\'')
  const intentSaved = client.indexOf('if (!saveWorkbenchState(requestSession, nextCanvas))')
  assert.ok(maskUploaded > 0 && intentSaved > maskUploaded, 'the uploaded annotation must be saved in the pending snapshot before the paid POST')
  assert.match(client, /if \(maskActive\) \{\s+if \(!maskDraft \|\| !maskMatchesFirst\)/)
  assert.match(client, /pending\?\.payload\?\.mask/)
  assert.match(client, /if \(maskDraft && remainingReferences\[0\] !== maskDraft\.referenceId\) discardMaskDraft\(\)/)
  assert.match(client, /if \(maskDraft && assetId === maskDraft\.referenceId\) discardMaskDraft\(\)/)
  assert.match(client, /tr\(!maskSupported\s+\? 'workbench\.maskModelUnsupported'\s+: maskHasPaint\s+\? 'workbench\.maskAttached'\s+: 'workbench\.maskEmpty'\)/)
})

test('the DSH workbench reflows a resizable library and saves images without a native download', async () => {
  const client = await fs.readFile(path.join(ROOT, 'dsh/client.js'), 'utf8')
  const workbenchApi = await fs.readFile(path.join(ROOT, 'dsh/workbench-api.mjs'), 'utf8')
  assert.match(client, /const WORKBENCH_LIBRARY_DEFAULT_WIDTH = 320/)
  assert.match(client, /function workbenchDownloadName\(assetId, mime\)/)
  assert.match(client, /\.yiai-wb-libraryRows \{\s+display: grid;\s+grid-template-columns: repeat\(auto-fill, minmax\(112px, 1fr\)\);\s+align-content: start;/)
  assert.doesNotMatch(client, /grid-auto-flow: column/)
  assert.doesNotMatch(client, /grid-auto-columns: 144px/)
  assert.doesNotMatch(client, /grid-template-rows: repeat\(2/)
  assert.doesNotMatch(client, /startLibraryDrag|libraryScrollRef/)
  assert.match(client, /onPointerDown: startLibraryResize/)
  assert.match(client, /setLibraryWidth\(clampWorkbenchLibraryWidth\(resize\.startWidth \+ event\.clientX - resize\.startX\)\)/)
  assert.match(client, /role: 'separator'/)
  assert.match(client, /'aria-valuenow': libraryWidth/)
  assert.match(client, /if \(typeof window\.showSaveFilePicker !== 'function'\) return/)
  assert.match(client, /handle = await window\.showSaveFilePicker\(\{/)
  assert.match(client, /const writable = await handle\.createWritable\(\)/)
  assert.match(client, /await writable\.write\(await response\.blob\(\)\)/)
  assert.match(client, /await writable\.close\(\)/)
  assert.match(client, /kind: 'success',\s+text: tr\('workbench\.downloadSaved'/)
  assert.match(client, /kind: 'error',\s+text: tr\('workbench\.downloadSaveFailed'/)
  const libraryItem = client.slice(client.indexOf('function renderLibraryItem('), client.indexOf('function renderCanvasNode('))
  assert.match(libraryItem, /href: workbenchDownloadUrl\(sessionId, item\.id\)/)
  assert.match(libraryItem, /download: workbenchDownloadName\(item\.id, item\.mime\)/)
  assert.match(libraryItem, /onClick: \(event\) => \{ void saveWorkbenchAsset\(event, item\.id, item\.mime\) \}/)
  const canvasNode = client.slice(client.indexOf('function renderCanvasNode('), client.indexOf('function renderJobCard('))
  assert.match(canvasNode, /href: workbenchDownloadUrl\(sessionId, node\.assetId\)/)
  assert.match(canvasNode, /download: workbenchDownloadName\(node\.assetId, node\.mime\)/)
  assert.match(canvasNode, /onPointerDown: stopCanvasPointer/)
  assert.match(canvasNode, /onClick: \(event\) => \{ void saveWorkbenchAsset\(event, node\.assetId, node\.mime\) \}/)
  assert.match(workbenchApi, /function assetDownloadName\(entry\)/)
  assert.match(workbenchApi, /headers\['Content-Disposition'\] = `attachment; filename="\$\{assetDownloadName\(entry\)\}"`/)
})

test('image downloads save through the picker and stay native only as a fallback', async () => {
  const client = await fs.readFile(path.join(ROOT, 'dsh/client.js'), 'utf8')
  const marker = 'async function saveWorkbenchAsset(event, assetId, mime) {'
  const start = client.indexOf(marker)
  const end = client.indexOf('\n      function renderLibraryItem(item) {', start)
  assert.ok(start >= 0 && end > start, 'saveWorkbenchAsset must remain testable in isolation')
  const saveWorkbenchAsset = new Function(
    'window', 'fetch', 'tr', 'workbenchDownloadUrl', 'workbenchDownloadName',
    'WORKBENCH_DOWNLOAD_EXTENSIONS', 'workbenchErrorText', 'sessionId',
    'downloadBusyRef', 'setDownloadNotice',
    `${client.slice(start, end)}\nreturn saveWorkbenchAsset`,
  )
  const assetId = `${'f535c2ac43cd'}${'0'.repeat(52)}`
  const bytes = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3])
  const downloads = []
  const pickerCalls = []
  const writes = []
  const notices = []
  const downloadExtensions = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif' }
  let closed = false
  let aborted = false
  let pickerError = null
  const handle = {
    name: 'saved-here.png',
    async createWritable() {
      return {
        async write(value) {
          writes.push(new Uint8Array(await value.arrayBuffer()))
        },
        async close() {
          closed = true
        },
        async abort() {
          aborted = true
        },
      }
    },
  }
  const windowStub = {
    async showSaveFilePicker(options) {
      pickerCalls.push(options)
      if (pickerError) throw pickerError
      return handle
    },
  }
  const fetchStub = async (url) => {
    downloads.push(url)
    return new Response(bytes, { status: 200, headers: { 'content-type': 'image/png' } })
  }
  const tr = (key, values = {}) => `${key}:${JSON.stringify(values)}`
  const makeRun = (withPicker = true) => {
    const downloadBusyRef = { current: false }
    const run = saveWorkbenchAsset(
      withPicker ? windowStub : {},
      fetchStub,
      tr,
      (session, asset) => `/yiai-tools/workbench?action=asset&sessionId=${session}&id=${asset}&download=1`,
      (id, mime) => `yiai-image-${id.slice(0, 12)}.${downloadExtensions[mime] || 'img'}`,
      downloadExtensions,
      (error, translate) => error.invalidResponse
        ? translate('workbench.invalidResponse')
        : error.network
          ? translate('workbench.networkFailed', { message: error.message })
          : error.message,
      'session-1',
      downloadBusyRef,
      (notice) => notices.push(notice),
    )
    return { run, downloadBusyRef }
  }
  const makeClick = (extra = {}) => ({
    button: 0,
    metaKey: false,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    defaultPrevented: false,
    stopped: false,
    preventDefault() { this.defaultPrevented = true },
    stopPropagation() { this.stopped = true },
    ...extra,
  })
  const { run, downloadBusyRef } = makeRun()

  const click = makeClick()
  await run(click, assetId, 'image/png')
  assert.equal(click.defaultPrevented, true)
  assert.equal(click.stopped, true)
  assert.equal(downloadBusyRef.current, false)
  assert.equal(pickerCalls.length, 1)
  assert.equal(pickerCalls[0].suggestedName, 'yiai-image-f535c2ac43cd.png')
  assert.deepEqual(pickerCalls[0].types[0].accept, { 'image/png': ['.png'] })
  assert.deepEqual(downloads, [`/yiai-tools/workbench?action=asset&sessionId=session-1&id=${assetId}&download=1`])
  assert.deepEqual(writes, [bytes])
  assert.equal(closed, true)
  assert.equal(aborted, false)
  assert.equal(notices.length, 1)
  assert.equal(notices[0].kind, 'success')
  assert.match(notices[0].text, /saved-here\.png/)

  // Cancelling the chooser must not fall back to a browser download.
  const cancelled = makeRun()
  pickerError = Object.assign(new Error('cancelled'), { name: 'AbortError' })
  const cancelledClick = makeClick()
  await cancelled.run(cancelledClick, assetId, 'image/png')
  assert.equal(cancelledClick.defaultPrevented, true)
  assert.equal(cancelled.downloadBusyRef.current, false)
  pickerError = null

  // A failing write aborts its stream and reports an error, never success.
  const originalCreateWritable = handle.createWritable
  handle.createWritable = async () => ({
    async write() { throw new Error('disk full') },
    async close() {},
    async abort() { aborted = true },
  })
  const failed = makeRun()
  await failed.run(makeClick(), assetId, 'image/png')
  assert.equal(aborted, true)
  assert.equal(failed.downloadBusyRef.current, false)
  assert.equal(notices.at(-1).kind, 'error')
  assert.match(notices.at(-1).text, /disk full/)
  handle.createWritable = originalCreateWritable

  // Browsers without this API keep the anchor's ordinary download behavior.
  const fallback = makeRun(false)
  const fallbackClick = makeClick()
  await fallback.run(fallbackClick, assetId, 'image/png')
  assert.equal(fallbackClick.defaultPrevented, false)
  assert.equal(fallbackClick.stopped, false)
  assert.equal(fallback.downloadBusyRef.current, false)

  // Modified clicks use the same save path instead of the desktop's native download.
  const modified = makeRun()
  const modifiedClick = makeClick({ ctrlKey: true })
  await modified.run(modifiedClick, assetId, 'image/png')
  assert.equal(modifiedClick.defaultPrevented, true)
  assert.equal(modifiedClick.stopped, true)
})

test('the icon is a small square PNG and metadata is present in both locales', async () => {
  const pkg = await readJson('package.json')
  const icon = await fs.stat(path.join(ROOT, pkg.icon))
  assert.equal(icon.isFile(), true)
  assert.ok(icon.size > 0 && icon.size <= 256 * 1024, 'icon must be no larger than 256 KiB')
  const iconBody = await fs.readFile(path.join(ROOT, pkg.icon))
  assert.deepEqual([...iconBody.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  const width = iconBody.readUInt32BE(16)
  const height = iconBody.readUInt32BE(20)
  assert.equal(width, height)
  assert.ok(width >= 256, 'icon must be at least 256px for high-DPI displays')

  for (const locale of ['en', 'zh']) {
    const data = await readJson(`locale/${locale}.json`)
    assert.equal(typeof data.meta?.title, 'string')
    assert.equal(typeof data.meta?.description, 'string')
    assert.ok(data.meta.title.length > 0)
    assert.ok(data.meta.description.length > 0)
  }
})

test('both bundled skills have valid frontmatter and point at their actual scripts', async () => {
  for (const skillName of ['yiai-image-gen', 'yiai-video-gen']) {
    const skillPath = path.join(ROOT, `plugins/${skillName}/skills/${skillName}/SKILL.md`)
    const skill = await fs.readFile(skillPath, 'utf8')
    assert.match(skill, /^---\r?\n/)
    assert.match(skill, new RegExp(`\\nname:\\s*${skillName}\\s*\\r?\\n`))
    assert.match(skill, /\ndescription:\s*\S/)
    assert.match(skill, /scripts\/generate\.mjs/)
    await fs.access(path.join(ROOT, `plugins/${skillName}/skills/${skillName}/scripts/generate.mjs`))
  }
})

test('the repository ignores local configuration, generated media and task records', async () => {
  const ignore = await fs.readFile(path.join(ROOT, '.gitignore'), 'utf8')
  for (const pattern of [
    'node_modules/',
    '.yiai-image-gen/',
    'yiai-images/',
    '.yiai-image-gen-jobs/',
    'yiai-videos/',
    '.yiai-video-gen-jobs/',
    '.env',
  ]) {
    assert.ok(ignore.includes(pattern), `.gitignore must include ${pattern}`)
  }
})
