import http from 'node:http'
import net from 'node:net'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import zlib from 'node:zlib'

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const SKILL_DIR = path.join(REPO_ROOT, 'plugins', 'yiai-image-gen', 'skills', 'yiai-image-gen')
export const SCRIPT_PATH = path.join(SKILL_DIR, 'scripts', 'generate.mjs')
export const LIB_DIR = path.join(SKILL_DIR, 'scripts', 'lib')

export const PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
export const PNG_BYTES = Buffer.from(PNG_BASE64, 'base64')

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let value = n
    for (let bit = 0; bit < 8; bit += 1) {
      value = (value & 1) ? 0xedb88320 ^ (value >>> 1) : value >>> 1
    }
    table[n] = value >>> 0
  }
  return table
})()

export function crc32(bytes) {
  let value = 0xffffffff
  for (const byte of bytes) value = CRC_TABLE[(value ^ byte) & 0xff] ^ (value >>> 8)
  return (value ^ 0xffffffff) >>> 0
}

function pngChunk(type, data) {
  const name = Buffer.from(type, 'ascii')
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const checksum = Buffer.alloc(4)
  checksum.writeUInt32BE(crc32(Buffer.concat([name, data])))
  return Buffer.concat([length, name, data, checksum])
}

/** Build a real 8-bit RGBA PNG for local mask and request tests. */
export function encodePngRgba(width, height, pixels) {
  if (pixels.length !== width * height * 4) throw new Error('RGBA buffer does not match dimensions')
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 6
  const rows = []
  for (let y = 0; y < height; y += 1) {
    rows.push(Buffer.from([0]), pixels.subarray(y * width * 4, (y + 1) * width * 4))
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', zlib.deflateSync(Buffer.concat(rows))),
    pngChunk('IEND', Buffer.alloc(0)),
  ])
}

/** Canonical upstream mask: white opaque pixels are protected; transparent pixels are editable. */
export function makeMaskPng(width, height, painted = []) {
  const pixels = Buffer.alloc(width * height * 4)
  for (const [x, y] of painted) {
    const offset = (y * width + x) * 4
    pixels[offset] = 255
    pixels[offset + 1] = 255
    pixels[offset + 2] = 255
    pixels[offset + 3] = 255
  }
  return encodePngRgba(width, height, pixels)
}

export async function makeTempDir(prefix = 'yiai-image-gen-test-') {
  return fs.mkdtemp(path.join(os.tmpdir(), prefix))
}

export async function removeTempDir(dir) {
  await fs.rm(dir, { recursive: true, force: true })
}

export function cleanEnv(extra = {}) {
  const env = { ...process.env }
  delete env.YIAI_IMAGE_BASE_URL
  delete env.YIAI_IMAGE_API_KEY
  delete env.YIAI_IMAGE_CONFIG_DIR
  for (const name of [
    'HTTP_PROXY', 'HTTPS_PROXY', 'NO_PROXY',
    'http_proxy', 'https_proxy', 'no_proxy',
  ]) {
    delete env[name]
  }
  return { ...env, ...extra }
}

export function captureIO() {
  const out = []
  const err = []
  return {
    out,
    err,
    io: {
      out: (text) => out.push(String(text)),
      err: (text) => err.push(String(text)),
    },
  }
}

export async function startServer(handler) {
  const requests = []
  const sockets = new Set()
  const server = http.createServer(async (req, res) => {
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    const body = Buffer.concat(chunks)
    const record = {
      method: req.method,
      url: req.url,
      headers: { ...req.headers },
      body,
      json: undefined,
    }
    if (String(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) {
      try {
        record.json = JSON.parse(body.toString('utf8'))
      } catch {
        record.json = undefined
      }
    }
    requests.push(record)
    try {
      await handler(req, res, record, requests)
    } catch (error) {
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'application/json' })
      }
      if (!res.writableEnded) {
        res.end(JSON.stringify({ error: { message: error.message } }))
      }
    }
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
  const baseUrl = `http://127.0.0.1:${address.port}`
  return {
    server,
    baseUrl,
    port: address.port,
    requests,
    async close() {
      server.closeAllConnections?.()
      for (const socket of sockets) socket.destroy()
      await new Promise((resolve) => server.close(resolve))
    },
  }
}

export async function startProxyServer({ requiredProxyAuthorization = null } = {}) {
  const requests = []
  const tunnels = []
  const sockets = new Set()
  const server = http.createServer((req, res) => {
    requests.push({
      method: req.method,
      url: req.url,
      headers: { ...req.headers },
    })
    if (requiredProxyAuthorization && req.headers['proxy-authorization'] !== requiredProxyAuthorization) {
      res.writeHead(407, { 'Proxy-Authenticate': 'Basic realm="test-proxy"' })
      res.end('proxy authentication required')
      return
    }
    let target
    try {
      target = new URL(req.url)
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain' })
      res.end('absolute URL required')
      return
    }
    if (target.protocol !== 'http:') {
      res.writeHead(400, { 'Content-Type': 'text/plain' })
      res.end('only plain HTTP forwarding is implemented by this test proxy')
      return
    }
    const forwardHeaders = { ...req.headers, host: target.host }
    delete forwardHeaders['proxy-authorization']
    delete forwardHeaders['proxy-connection']
    const upstream = http.request({
      hostname: target.hostname.replace(/^\[|\]$/g, ''),
      port: target.port || 80,
      path: `${target.pathname}${target.search}`,
      method: req.method,
      headers: forwardHeaders,
    }, (upstreamResponse) => {
      res.writeHead(upstreamResponse.statusCode || 502, upstreamResponse.headers)
      upstreamResponse.pipe(res)
    })
    upstream.on('error', () => {
      if (!res.headersSent) res.writeHead(502, { 'Content-Type': 'text/plain' })
      if (!res.writableEnded) res.end('proxy upstream error')
    })
    req.pipe(upstream)
  })
  server.on('connection', (socket) => {
    sockets.add(socket)
    socket.on('close', () => sockets.delete(socket))
  })
  server.on('connect', (req, clientSocket, head) => {
    sockets.add(clientSocket)
    clientSocket.on('close', () => sockets.delete(clientSocket))
    tunnels.push({
      authority: req.url,
      headers: { ...req.headers },
    })
    if (requiredProxyAuthorization && req.headers['proxy-authorization'] !== requiredProxyAuthorization) {
      clientSocket.write('HTTP/1.1 407 Proxy Authentication Required\r\nProxy-Authenticate: Basic realm="test-proxy"\r\n\r\n')
      clientSocket.destroy()
      return
    }
    let target
    try {
      target = new URL(`http://${req.url}`)
    } catch {
      clientSocket.write('HTTP/1.1 400 Bad Request\r\n\r\n')
      clientSocket.destroy()
      return
    }
    const upstream = net.connect({
      host: target.hostname.replace(/^\[|\]$/g, ''),
      port: target.port ? Number(target.port) : 443,
    }, () => {
      clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n')
      if (head?.length) upstream.write(head)
      upstream.pipe(clientSocket)
      clientSocket.pipe(upstream)
    })
    upstream.on('error', () => clientSocket.destroy())
    clientSocket.on('error', () => upstream.destroy())
    upstream.on('close', () => clientSocket.destroy())
    clientSocket.on('close', () => upstream.destroy())
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const address = server.address()
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    port: address.port,
    requests,
    tunnels,
    async close() {
      server.closeAllConnections?.()
      for (const socket of sockets) socket.destroy()
      await new Promise((resolve) => server.close(resolve))
    },
  }
}

export function sendJson(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(value))
}

export function sendPng(res, status = 200) {
  res.writeHead(status, { 'Content-Type': 'image/png', 'Content-Length': PNG_BYTES.length })
  res.end(PNG_BYTES)
}

export function jsonResult(base64 = PNG_BASE64) {
  return { created: 1, data: [{ b64_json: base64 }] }
}
