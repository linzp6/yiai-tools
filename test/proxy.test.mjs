import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import https from 'node:https'
import { execFileSync } from 'node:child_process'
import { requestBuffer } from '../plugins/yiai-image-gen/skills/yiai-image-gen/scripts/lib/http.mjs'
import { ProxyConfigError, selectProxy, shouldBypassProxy } from '../plugins/yiai-image-gen/skills/yiai-image-gen/scripts/lib/proxy.mjs'
import { runCli } from '../plugins/yiai-image-gen/skills/yiai-image-gen/scripts/lib/cli.mjs'
import {
  PNG_BYTES,
  captureIO,
  cleanEnv,
  makeTempDir,
  removeTempDir,
  sendJson,
  startProxyServer,
  startServer,
} from './helpers.mjs'

const PROXY_ENV = { HTTPS_PROXY: 'http://proxy.example:8080', NO_PROXY: '' }

test('selectProxy uses the protocol-specific proxy and ignores unsupported protocols', () => {
  const https = selectProxy('https://api.example.com/v1/models', PROXY_ENV)
  assert.equal(https.protocol, 'http:')
  assert.equal(https.hostname, 'proxy.example')
  assert.equal(https.port, 8080)
  assert.equal(https.label, 'proxy.example:8080')

  const http = selectProxy('http://api.example.com/v1/models', {
    HTTP_PROXY: 'http://proxy.example:3128',
    HTTPS_PROXY: 'http://secret-https.example:8443',
  })
  assert.equal(http.port, 3128)

  const lowerCase = selectProxy('https://api.example.com/v1/models', {
    https_proxy: 'http://lower.example:9000',
  })
  assert.equal(lowerCase.hostname, 'lower.example')

  assert.equal(selectProxy('https://api.example.com/v1/models', {}), null)
  assert.equal(selectProxy('https://api.example.com/v1/models', {
    HTTPS_PROXY: 'http://proxy.example:8080',
    NO_PROXY: '*',
  }), null)
  assert.throws(
    () => selectProxy('https://api.example.com/v1/models', { HTTPS_PROXY: 'socks5://127.0.0.1:1080' }),
    ProxyConfigError,
  )
})

test('NO_PROXY supports domain, suffix, wildcard, port and CIDR entries', () => {
  const target = new URL('https://api.example.com/v1/models')
  assert.equal(shouldBypassProxy(target, { NO_PROXY: 'example.com' }), true)
  assert.equal(shouldBypassProxy(target, { NO_PROXY: '.example.com' }), true)
  assert.equal(shouldBypassProxy(target, { NO_PROXY: 'api.example.com' }), true)
  assert.equal(shouldBypassProxy(target, { NO_PROXY: 'other.example.com' }), false)
  assert.equal(shouldBypassProxy(target, { NO_PROXY: '*' }), true)
  assert.equal(shouldBypassProxy(target, {
    NO_PROXY: 'other.example.com, example.com:8443',
  }), false)
  assert.equal(shouldBypassProxy(new URL('https://api.example.com:8443/v1/models'), {
    NO_PROXY: 'api.example.com:8443',
  }), true)
  assert.equal(shouldBypassProxy(new URL('http://127.0.0.1:8080/'), {
    NO_PROXY: '127.0.0.0/8',
  }), true)
  assert.equal(shouldBypassProxy(new URL('https://10.0.0.4/'), {
    NO_PROXY: '10.0.0.0/8',
  }), true)
  assert.equal(shouldBypassProxy(new URL('https://11.1.0.4/'), {
    NO_PROXY: '10.0.0.0/8',
  }), false)
})

test('plain HTTP requests go through HTTP_PROXY and can bypass it with NO_PROXY', async () => {
  const target = await startServer((req, res, record) => {
    sendJson(res, 200, {
      method: record.method,
      path: record.url,
      host: record.headers.host,
      authorization: record.headers.authorization,
      body: record.body.toString('utf8'),
    })
  })
  const proxy = await startProxyServer()
  try {
    const response = await requestBuffer(`${target.baseUrl}/echo?x=1`, {
      method: 'POST',
      headers: { Authorization: 'Bearer target-secret' },
      body: Buffer.from('payload'),
      timeoutMs: 5000,
      env: { HTTP_PROXY: proxy.baseUrl, NO_PROXY: '' },
    })
    assert.equal(response.statusCode, 200)
    const result = JSON.parse(response.body.toString('utf8'))
    assert.equal(result.method, 'POST')
    assert.equal(result.path, '/echo?x=1')
    assert.equal(result.host, new URL(target.baseUrl).host)
    assert.equal(result.authorization, 'Bearer target-secret')
    assert.equal(result.body, 'payload')
    assert.equal(proxy.requests.length, 1)
    assert.equal(proxy.requests[0].url, `${target.baseUrl}/echo?x=1`)
    assert.equal(proxy.requests[0].headers.authorization, 'Bearer target-secret')

    const direct = await requestBuffer(`${target.baseUrl}/direct`, {
      timeoutMs: 5000,
      env: { HTTP_PROXY: proxy.baseUrl, NO_PROXY: '127.0.0.1' },
    })
    assert.equal(direct.statusCode, 200)
    assert.equal(proxy.requests.length, 1, 'NO_PROXY must bypass the configured HTTP proxy')
    assert.equal(target.requests.length, 2)
  } finally {
    await proxy.close()
    await target.close()
  }
})

test('proxy credentials are sent as Proxy-Authorization and are not echoed on failure', async () => {
  const target = await startServer((req, res) => sendJson(res, 200, { ok: true }))
  const auth = `Basic ${Buffer.from('proxy-user:proxy-pass').toString('base64')}`
  const proxy = await startProxyServer({ requiredProxyAuthorization: auth })
  try {
    const ok = await requestBuffer(`${target.baseUrl}/ok`, {
      timeoutMs: 5000,
      env: {
        HTTP_PROXY: 'http://proxy-user:proxy-pass@127.0.0.1:' + proxy.port,
        NO_PROXY: '',
      },
    })
    assert.equal(ok.statusCode, 200)
    assert.equal(proxy.requests[0].headers['proxy-authorization'], auth)

    await assert.rejects(
      requestBuffer(`${target.baseUrl}/ok`, {
        timeoutMs: 5000,
        env: {
          HTTP_PROXY: 'http://proxy-user:wrong-password@127.0.0.1:' + proxy.port,
          NO_PROXY: '',
        },
      }),
      (error) => error.code === 'proxy_auth_required' &&
        !error.message.includes('wrong-password') &&
        !error.message.includes('proxy-pass'),
    )
  } finally {
    await proxy.close()
    await target.close()
  }
})

test('HTTPS targets are tunneled through CONNECT and keep target headers inside TLS', async (t) => {
  const certificates = await getTestCertificates()
  if (!certificates) {
    if (typeof t.skip === 'function') t.skip('OpenSSL is unavailable')
    else t.diagnostic?.('OpenSSL is unavailable; TLS proxy test skipped')
    return
  }
  const target = await startHttpsTarget(certificates, (req, res, record) => {
    sendJson(res, 200, {
      path: record.url,
      authorization: record.headers.authorization,
      host: record.headers.host,
    })
  })
  const proxy = await startProxyServer()
  try {
    const response = await requestBuffer(`${target.baseUrl}/v1/models`, {
      method: 'GET',
      headers: { Authorization: 'Bearer tunneled-secret' },
      timeoutMs: 5000,
      env: { HTTPS_PROXY: proxy.baseUrl, NO_PROXY: '' },
      tlsOptions: { ca: certificates.ca },
    })
    assert.equal(response.statusCode, 200)
    const result = JSON.parse(response.body.toString('utf8'))
    assert.equal(result.path, '/v1/models')
    assert.equal(result.authorization, 'Bearer tunneled-secret')
    assert.equal(result.host, new URL(target.baseUrl).host)
    assert.equal(proxy.tunnels.length, 1)
    assert.equal(proxy.tunnels[0].authority, new URL(target.baseUrl).host)
    assert.equal(proxy.tunnels[0].headers.authorization, undefined)
    assert.equal(proxy.requests.length, 0)
  } finally {
    await proxy.close()
    await target.close()
  }
})

test('a failed proxy tunnel is classified as not sent to the target', async () => {
  const closedProxy = await startProxyServer()
  const proxyPort = closedProxy.port
  await closedProxy.close()
  await assert.rejects(
    requestBuffer('https://127.0.0.1:9/v1/models', {
      timeoutMs: 2000,
      env: { HTTPS_PROXY: `http://127.0.0.1:${proxyPort}`, NO_PROXY: '' },
    }),
    (error) => error.mayHaveBeenSent === false &&
      !error.message.includes('Bearer'),
  )
})

test('CLI model listing, generation and image download use HTTP_PROXY from the supplied environment', async () => {
  const root = await makeTempDir()
  let target
  target = await startServer((req, res, record) => {
    if (record.url === '/v1/models') {
      sendJson(res, 200, { data: [{ id: 'gpt-image-2' }] })
      return
    }
    if (record.url === '/v1/images/generations') {
      sendJson(res, 200, { data: [{ url: `${target.baseUrl}/result.png` }] })
      return
    }
    if (record.url === '/result.png') {
      res.writeHead(200, { 'Content-Type': 'image/png' })
      res.end(PNG_BYTES)
      return
    }
    sendJson(res, 404, {})
  })
  const proxy = await startProxyServer()
  try {
    const env = cleanEnv({
      YIAI_IMAGE_BASE_URL: target.baseUrl,
      YIAI_IMAGE_API_KEY: 'sk-proxy-test',
      YIAI_IMAGE_CONFIG_DIR: path.join(root, 'state'),
      HTTP_PROXY: proxy.baseUrl,
      NO_PROXY: '',
    })
    const list = captureIO()
    const listCode = await runCli(['--list-models'], {
      env,
      cwd: root,
      out: list.io.out,
      err: list.io.err,
    })
    assert.equal(listCode, 0, list.err.join('\n'))
    assert.match(list.out.join('\n'), /gpt-image-2/)
    assert.equal(proxy.requests.length, 1)
    assert.match(proxy.requests[0].url, /\/v1\/models$/)

    const generate = captureIO()
    const generateCode = await runCli([
      '--prompt', 'proxy test',
      '--output-dir', path.join(root, 'output'),
    ], {
      env,
      cwd: root,
      out: generate.io.out,
      err: generate.io.err,
    })
    assert.equal(generateCode, 0, generate.err.join('\n'))
    assert.equal(proxy.requests.length, 3)
    assert.match(proxy.requests[1].url, /\/v1\/images\/generations$/)
    assert.match(proxy.requests[2].url, /\/result\.png$/)
    assert.equal(proxy.requests[2].headers.authorization, undefined)
    const saved = await fs.readdir(path.join(root, 'output'))
    assert.equal(saved.length, 1)
    assert.match(saved[0], /\.png$/)
  } finally {
    await proxy.close()
    await target.close()
    await removeTempDir(root)
  }
})

async function startHttpsTarget(certificates, handler) {
  const requests = []
  const sockets = new Set()
  const server = https.createServer({
    key: certificates.key,
    cert: certificates.cert,
  }, async (req, res) => {
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    const record = {
      method: req.method,
      url: req.url,
      headers: { ...req.headers },
      body: Buffer.concat(chunks),
    }
    requests.push(record)
    await handler(req, res, record)
  })
  server.on('connection', (socket) => {
    sockets.add(socket)
    socket.on('close', () => sockets.delete(socket))
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const address = server.address()
  return {
    baseUrl: `https://127.0.0.1:${address.port}`,
    requests,
    async close() {
      server.closeAllConnections?.()
      for (const socket of sockets) socket.destroy()
      await new Promise((resolve) => server.close(resolve))
    },
  }
}

let certificatePromise

function getTestCertificates() {
  if (!certificatePromise) {
    certificatePromise = generateTestCertificates().catch((error) => {
      if (error?.code === 'ENOENT') return null
      throw error
    })
  }
  return certificatePromise
}

async function generateTestCertificates() {
  const dir = await makeTempDir('yiai-tls-test-')
  try {
    const run = (args) => execFileSync('openssl', args, {
      cwd: dir,
      stdio: 'ignore',
      timeout: 30_000,
    })
    run(['genrsa', '-out', 'ca.key', '2048'])
    run([
      'req', '-x509', '-new', '-nodes', '-key', 'ca.key', '-sha256', '-days', '2',
      '-subj', '/CN=YiAI Image Gen Test CA',
      '-addext', 'basicConstraints=critical,CA:TRUE',
      '-addext', 'keyUsage=critical,keyCertSign,cRLSign',
      '-out', 'ca.crt',
    ])
    run(['genrsa', '-out', 'server.key', '2048'])
    run([
      'req', '-new', '-key', 'server.key',
      '-subj', '/CN=localhost',
      '-out', 'server.csr',
    ])
    await fs.writeFile(path.join(dir, 'server.ext'), [
      'subjectAltName=DNS:localhost,IP:127.0.0.1',
      'basicConstraints=CA:FALSE',
      'keyUsage=digitalSignature,keyEncipherment',
      'extendedKeyUsage=serverAuth',
      '',
    ].join('\n'))
    run([
      'x509', '-req', '-in', 'server.csr',
      '-CA', 'ca.crt', '-CAkey', 'ca.key', '-CAcreateserial',
      '-out', 'server.crt', '-days', '2', '-sha256',
      '-extfile', 'server.ext',
    ])
    return {
      ca: await fs.readFile(path.join(dir, 'ca.crt'), 'utf8'),
      cert: await fs.readFile(path.join(dir, 'server.crt'), 'utf8'),
      key: await fs.readFile(path.join(dir, 'server.key'), 'utf8'),
    }
  } finally {
    await removeTempDir(dir)
  }
}
