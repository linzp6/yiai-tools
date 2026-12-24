import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import {
  configPath,
  loadConfig,
  resolveJobsDirectory,
  resolveOutputDirectory,
  resolveSettings,
} from '../plugins/yiai-image-gen/skills/yiai-image-gen/scripts/lib/config.mjs'
import { runCli } from '../plugins/yiai-image-gen/skills/yiai-image-gen/scripts/lib/cli.mjs'
import { apiUrl, normalizeBaseUrl } from '../plugins/yiai-image-gen/skills/yiai-image-gen/scripts/lib/url.mjs'
import {
  captureIO,
  cleanEnv,
  makeTempDir,
  removeTempDir,
} from './helpers.mjs'

test('normalizeBaseUrl accepts roots with prefixes and strips a trailing /v1', () => {
  assert.equal(normalizeBaseUrl('https://yiai.example.com').baseUrl, 'https://yiai.example.com')
  assert.equal(normalizeBaseUrl('https://yiai.example.com/').baseUrl, 'https://yiai.example.com')
  assert.equal(normalizeBaseUrl('https://yiai.example.com/v1/').baseUrl, 'https://yiai.example.com')
  assert.equal(normalizeBaseUrl('https://yiai.example.com/gateway/v1/').baseUrl, 'https://yiai.example.com/gateway')
  assert.equal(normalizeBaseUrl('http://127.0.0.1:8080').insecure, true)
  assert.equal(normalizeBaseUrl('https://yiai.example.com').insecure, false)
})

test('normalizeBaseUrl rejects endpoint paths, credentials, queries and unsafe schemes', () => {
  for (const value of [
    'https://yiai.example.com/v1/images/generations',
    'https://yiai.example.com/v1/models',
    'https://user:pass@yiai.example.com',
    'https://yiai.example.com/?x=1',
    'https://yiai.example.com/#frag',
    'ftp://yiai.example.com',
    'not a url',
    'https://yiai.example.com/a b',
  ]) {
    assert.throws(() => normalizeBaseUrl(value), /YiAI 网关地址|请填写|只支持|不能包含|不是合法/, value)
  }
})

test('apiUrl keeps a base path prefix and uses the /v1 API prefix exactly once', () => {
  const base = normalizeBaseUrl('https://yiai.example.com/gateway/v1')
  assert.equal(apiUrl(base, 'images/generations'), 'https://yiai.example.com/gateway/v1/images/generations')
  assert.equal(apiUrl(base, '/models'), 'https://yiai.example.com/gateway/v1/models')
})

test('missing config is reported without creating a file', async () => {
  const root = await makeTempDir()
  try {
    const env = cleanEnv({ YIAI_IMAGE_CONFIG_DIR: path.join(root, 'config') })
    const loaded = await loadConfig({ env, cwd: root })
    assert.equal(loaded.exists, false)
    assert.deepEqual(loaded.config, {})
    await assert.rejects(fs.access(loaded.path))
  } finally {
    await removeTempDir(root)
  }
})

test('environment values override stored configuration', () => {
  const settings = resolveSettings({
    env: cleanEnv({
      YIAI_IMAGE_BASE_URL: 'https://env.example.com/v1',
      YIAI_IMAGE_API_KEY: 'sk-environment',
    }),
    config: {
      base_url: 'https://file.example.com',
      api_key: 'sk-file',
      default_model: 'grok-imagine-image',
    },
  })
  assert.equal(settings.base.baseUrl, 'https://env.example.com')
  assert.equal(settings.baseSource, 'environment')
  assert.equal(settings.apiKeySource, 'environment')
  assert.equal(settings.apiKey, 'sk-environment')
  assert.equal(settings.defaultModel, 'grok-imagine-image')
  assert.equal(settings.defaultModelSource, 'config')

  const fallback = resolveSettings({ env: cleanEnv(), config: {} })
  assert.equal(fallback.defaultModel, 'gpt-image-2')
  assert.equal(fallback.defaultModelSource, 'default')
})

test('unknown fields in the config file are rejected', async () => {
  const root = await makeTempDir()
  try {
    const env = cleanEnv({ YIAI_IMAGE_CONFIG_DIR: root })
    const file = configPath({ env, cwd: root })
    await fs.writeFile(file, JSON.stringify({ base_url: 'https://yiai.example.com', extra: 1 }))
    await assert.rejects(loadConfig({ env, cwd: root }), /未知字段/)
  } finally {
    await removeTempDir(root)
  }
})

test('CLI config writes, masks the key, and keeps the stored file private on POSIX', async () => {
  const root = await makeTempDir()
  try {
    const env = cleanEnv({ YIAI_IMAGE_CONFIG_DIR: path.join(root, 'config') })
    const io1 = captureIO()
    const code1 = await runCli(['--set-base-url', 'https://yiai.example.com/v1/'], {
      env,
      cwd: root,
      out: io1.io.out,
      err: io1.io.err,
    })
    assert.equal(code1, 0)
    assert.match(io1.out.join('\n'), /https:\/\/yiai\.example\.com/)

    const secret = 'sk-super-secret-test-1234'
    const io2 = captureIO()
    const code2 = await runCli(['--set-key', secret], {
      env,
      cwd: root,
      out: io2.io.out,
      err: io2.io.err,
    })
    assert.equal(code2, 0)
    assert.equal(io2.out.join('\n').includes(secret), false)
    assert.match(io2.out.join('\n'), /sk-…1234/)

    const file = configPath({ env, cwd: root })
    const stored = JSON.parse(await fs.readFile(file, 'utf8'))
    assert.equal(stored.base_url, 'https://yiai.example.com')
    assert.equal(stored.api_key, secret)
    if (process.platform !== 'win32') {
      const stat = await fs.stat(file)
      assert.equal(stat.mode & 0o077, 0, 'config must not be readable by group or others')
    }

    const io3 = captureIO()
    const code3 = await runCli(['--get-config'], {
      env,
      cwd: root,
      out: io3.io.out,
      err: io3.io.err,
    })
    assert.equal(code3, 0)
    const shown = io3.out.join('\n')
    assert.equal(shown.includes(secret), false)
    assert.match(shown, /sk-…1234/)
    assert.match(shown, /来源：配置文件/)
  } finally {
    await removeTempDir(root)
  }
})

test('CLI set-key rejects keys containing whitespace without writing them', async () => {
  const root = await makeTempDir()
  try {
    const env = cleanEnv({ YIAI_IMAGE_CONFIG_DIR: root })
    const captured = captureIO()
    const code = await runCli(['--set-key', 'sk key with spaces'], {
      env,
      cwd: root,
      out: captured.io.out,
      err: captured.io.err,
    })
    assert.equal(code, 1)
    await assert.rejects(fs.access(configPath({ env, cwd: root })))
  } finally {
    await removeTempDir(root)
  }
})

test('default output is ./yiai-image-gen in the current workspace, even when home Pictures is writable', async () => {
  const root = await makeTempDir()
  try {
    const home = path.join(root, 'home')
    const cwd = path.join(root, 'workspace')
    await fs.mkdir(path.join(home, 'Pictures'), { recursive: true })
    await fs.mkdir(cwd, { recursive: true })
    const resolved = await resolveOutputDirectory({ homeDir: home, cwd })
    assert.equal(resolved.fallback, false)
    assert.equal(resolved.explicit, false)
    assert.equal(resolved.dir, path.join(cwd, 'yiai-image-gen'))
    assert.equal((await fs.stat(resolved.dir)).isDirectory(), true)
    await assert.rejects(fs.access(path.join(home, 'Pictures', 'yiai-image-gen')))
  } finally {
    await removeTempDir(root)
  }
})

test('explicit output directory errors instead of silently falling back', async () => {
  const root = await makeTempDir()
  try {
    const blocker = path.join(root, 'file')
    await fs.writeFile(blocker, 'x')
    await assert.rejects(
      resolveOutputDirectory({ explicit: path.join(blocker, 'images'), cwd: root }),
      /输出目录不可写/,
    )
  } finally {
    await removeTempDir(root)
  }
})

test('job directory falls back to .yiai-image-gen-jobs under the current directory', async () => {
  const root = await makeTempDir()
  try {
    const blocker = path.join(root, 'blocker')
    await fs.writeFile(blocker, 'x')
    const cwd = path.join(root, 'workspace')
    await fs.mkdir(cwd)
    const resolved = await resolveJobsDirectory({
      env: cleanEnv({ YIAI_IMAGE_CONFIG_DIR: path.join(blocker, 'config') }),
      cwd,
    })
    assert.equal(resolved.fallback, true)
    assert.equal(resolved.dir, path.join(cwd, '.yiai-image-gen-jobs'))
    assert.equal((await fs.stat(resolved.dir)).isDirectory(), true)
  } finally {
    await removeTempDir(root)
  }
})
