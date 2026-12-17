import http from 'node:http'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const SKILL_DIR = path.join(REPO_ROOT, 'plugins', 'yiai-image-gen', 'skills', 'yiai-image-gen')
export const SCRIPT_PATH = path.join(SKILL_DIR, 'scripts', 'generate.mjs')
export const LIB_DIR = path.join(SKILL_DIR, 'scripts', 'lib')

export const PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
export const PNG_BYTES = Buffer.from(PNG_BASE64, 'base64')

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
