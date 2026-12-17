import http from 'node:http'
import https from 'node:https'
import net from 'node:net'
import tls from 'node:tls'
import { truncate } from './util.mjs'

const DEFAULT_PORTS = { 'http:': 80, 'https:': 443 }

export class ProxyConfigError extends Error {
  constructor(message, code = 'proxy_config') {
    super(message)
    this.name = 'ProxyConfigError'
    this.code = code
  }
}

function readEnv(env, name) {
  const value = env?.[name]
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

function firstEnv(env, names) {
  for (const name of names) {
    const value = readEnv(env, name)
    if (value) return value
  }
  return null
}

function stripBrackets(hostname) {
  return String(hostname).replace(/^\[/, '').replace(/\]$/, '')
}

function normalizeHost(hostname) {
  return stripBrackets(hostname).replace(/\.$/, '').toLowerCase()
}

export function formatAuthority(hostname, port) {
  const host = String(hostname)
  const formatted = net.isIP(stripBrackets(host)) === 6 ? `[${stripBrackets(host)}]` : host
  return `${formatted}:${port}`
}

function defaultPort(protocol) {
  return DEFAULT_PORTS[protocol] || null
}

function parseNoProxyEntries(raw) {
  if (!raw) return []
  return raw.split(/[,\s]+/).map((entry) => entry.trim()).filter(Boolean)
}

function parseNoProxyEntry(rawEntry) {
  let entry = rawEntry
  if (entry === '*') return { wildcard: true }

  entry = entry.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '')
  entry = entry.replace(/\/+$/u, '')
  if (entry.startsWith('*.')) {
    entry = entry.slice(2)
  } else if (entry.startsWith('.')) {
    entry = entry.slice(1)
  }

  if (entry.includes('/')) {
    const [host, prefixText] = entry.split('/')
    return {
      host: normalizeHost(host),
      prefix: Number(prefixText),
      port: null,
      isCidr: true,
    }
  }

  let host = entry
  let port = null
  if (entry.startsWith('[')) {
    const closing = entry.indexOf(']')
    if (closing > 0) {
      host = entry.slice(1, closing)
      const rest = entry.slice(closing + 1)
      if (rest.startsWith(':') && /^\d+$/.test(rest.slice(1))) port = Number(rest.slice(1))
    }
  } else {
    const colons = (entry.match(/:/g) || []).length
    if (colons === 1) {
      const separator = entry.lastIndexOf(':')
      const possiblePort = entry.slice(separator + 1)
      if (/^\d+$/.test(possiblePort)) {
        port = Number(possiblePort)
        host = entry.slice(0, separator)
      }
    }
  }

  return {
    host: normalizeHost(host),
    port,
    prefix: null,
    isCidr: false,
  }
}

function cidrMatches(entry, targetHost, targetIpVersion) {
  if (!entry.isCidr || !Number.isInteger(entry.prefix) || targetIpVersion === 0) return false
  if (entry.prefix < 0 || entry.prefix > (targetIpVersion === 4 ? 32 : 128)) return false
  const entryVersion = net.isIP(entry.host)
  if (entryVersion === 0 || entryVersion !== targetIpVersion) return false
  try {
    const blockList = new net.BlockList()
    blockList.addSubnet(entry.host, entry.prefix, entryVersion === 4 ? 'ipv4' : 'ipv6')
    return blockList.check(stripBrackets(targetHost), entryVersion === 4 ? 'ipv4' : 'ipv6')
  } catch {
    return false
  }
}

export function shouldBypassProxy(target, env = process.env) {
  const raw = firstEnv(env, ['NO_PROXY', 'no_proxy'])
  if (!raw) return false
  const targetUrl = target instanceof URL ? target : new URL(String(target))
  const targetHost = normalizeHost(targetUrl.hostname)
  const targetPort = targetUrl.port ? Number(targetUrl.port) : defaultPort(targetUrl.protocol)
  const targetIpVersion = net.isIP(targetHost)

  for (const rawEntry of parseNoProxyEntries(raw)) {
    const entry = parseNoProxyEntry(rawEntry)
    if (entry.wildcard) return true
    if (entry.port !== null && entry.port !== targetPort) continue
    if (entry.isCidr) {
      if (cidrMatches(entry, targetHost, targetIpVersion)) return true
      continue
    }
    if (!entry.host) continue
    if (entry.host === targetHost) return true
    if (!targetIpVersion && targetHost.endsWith(`.${entry.host}`)) return true
  }
  return false
}

function parseProxyUrl(raw) {
  let value = String(raw).trim()
  if (!value) return null
  if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1)
  if (value.startsWith("'") && value.endsWith("'")) value = value.slice(1, -1)
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) value = `http://${value}`

  let parsed
  try {
    parsed = new URL(value)
  } catch {
    throw new ProxyConfigError('代理地址不是合法 URL，请检查 HTTP_PROXY / HTTPS_PROXY。')
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new ProxyConfigError(
      `代理只支持 http:// 或 https://，当前为 ${parsed.protocol}//。不支持 SOCKS 代理。`,
    )
  }
  if (parsed.pathname && parsed.pathname !== '/' && parsed.pathname !== '') {
    throw new ProxyConfigError('代理地址不能包含路径，只支持 协议://主机:端口。')
  }
  if (parsed.search || parsed.hash) {
    throw new ProxyConfigError('代理地址不能包含查询参数或片段。')
  }
  const hostname = stripBrackets(parsed.hostname)
  if (!hostname) throw new ProxyConfigError('代理地址缺少主机名。')
  const port = parsed.port ? Number(parsed.port) : defaultPort(parsed.protocol)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new ProxyConfigError('代理端口必须是 1 到 65535 之间的整数。')
  }

  let authHeader = null
  if (parsed.username || parsed.password) {
    const decode = (part) => {
      try {
        return decodeURIComponent(part)
      } catch {
        return part
      }
    }
    const token = Buffer.from(`${decode(parsed.username)}:${decode(parsed.password)}`).toString('base64')
    authHeader = `Basic ${token}`
  }

  return {
    protocol: parsed.protocol,
    hostname,
    port,
    authHeader,
    label: formatAuthority(hostname, port),
  }
}

export function selectProxy(target, env = process.env) {
  const targetUrl = target instanceof URL ? target : new URL(String(target))
  if (targetUrl.protocol !== 'http:' && targetUrl.protocol !== 'https:') return null
  if (shouldBypassProxy(targetUrl, env)) return null

  const raw = targetUrl.protocol === 'https:'
    ? firstEnv(env, ['HTTPS_PROXY', 'https_proxy'])
    : firstEnv(env, ['HTTP_PROXY', 'http_proxy'])
  if (!raw) return null
  return parseProxyUrl(raw)
}

function abortError() {
  return Object.assign(new Error('代理连接已中断。'), { name: 'AbortError', code: 'ABORT_ERR' })
}

function openTunnel({ target, proxy, timeoutMs, tlsOptions, signal }) {
  return new Promise((resolve, reject) => {
    let settled = false
    let connectRequest = null
    let rawSocket = null
    let tlsSocket = null
    let timer = null

    const cleanup = () => {
      if (timer) clearTimeout(timer)
      timer = null
      if (signal) signal.removeEventListener('abort', onAbort)
    }
    const fail = (error) => {
      if (settled) return
      settled = true
      cleanup()
      connectRequest?.destroy()
      rawSocket?.destroy()
      tlsSocket?.destroy()
      reject(error)
    }
    const succeed = (socket) => {
      if (settled) return
      settled = true
      cleanup()
      resolve(socket)
    }
    const onAbort = () => fail(abortError())

    if (signal?.aborted) {
      fail(abortError())
      return
    }
    if (signal) signal.addEventListener('abort', onAbort, { once: true })
    timer = setTimeout(() => {
      fail(Object.assign(new Error(`代理 ${proxy.label} 的 CONNECT 握手超时。`), { code: 'proxy_timeout' }))
    }, timeoutMs)

    const authority = formatAuthority(target.hostname, target.port)
    const headers = { Host: authority }
    if (proxy.authHeader) headers['Proxy-Authorization'] = proxy.authHeader

    const transport = proxy.protocol === 'https:' ? https : http
    try {
      connectRequest = transport.request({
        host: proxy.hostname,
        port: proxy.port,
        method: 'CONNECT',
        path: authority,
        headers,
        agent: false,
        ...(proxy.protocol === 'https:' && !net.isIP(proxy.hostname)
          ? { servername: proxy.hostname }
          : {}),
      })
    } catch (error) {
      fail(error)
      return
    }

    connectRequest.once('connect', (response, socket, head) => {
      if (response.statusCode !== 200) {
        socket?.destroy()
        fail(Object.assign(
          new Error(`代理 ${proxy.label} 拒绝 CONNECT（HTTP ${response.statusCode}）。`),
          { code: `proxy_connect_${response.statusCode}` },
        ))
        return
      }
      if (head && head.length > 0) {
        socket?.destroy()
        fail(Object.assign(new Error(`代理 ${proxy.label} 在 CONNECT 后返回了意外数据。`), {
          code: 'proxy_unexpected_data',
        }))
        return
      }
      rawSocket = socket
      rawSocket.once('error', (error) => fail(error))
      try {
        tlsSocket = tls.connect({
          ...(tlsOptions || {}),
          socket: rawSocket,
          host: target.hostname,
          port: target.port,
          servername: net.isIP(target.hostname) ? undefined : target.hostname,
          ALPNProtocols: ['http/1.1'],
        })
      } catch (error) {
        fail(error)
        return
      }
      tlsSocket.once('secureConnect', () => succeed(tlsSocket))
      tlsSocket.once('error', (error) => fail(error))
    })

    connectRequest.once('response', (response) => {
      let body = ''
      response.setEncoding?.('utf8')
      response.on('data', (chunk) => {
        if (body.length < 1024) body += chunk
      })
      response.on('end', () => {
        const detail = truncate(body, 200)
        fail(Object.assign(
          new Error(`代理 ${proxy.label} 拒绝 CONNECT（HTTP ${response.statusCode}）${detail ? `：${detail}` : ''}`),
          { code: `proxy_connect_${response.statusCode}` },
        ))
      })
      response.on('error', (error) => fail(error))
    })

    connectRequest.once('error', (error) => {
      const wrapped = Object.assign(
        new Error(`连接代理 ${proxy.label} 失败：${error.message}`),
        { code: error.code || 'proxy_connection_failed' },
      )
      fail(wrapped)
    })
    connectRequest.end()
  })
}

export class HttpsOverProxyAgent extends https.Agent {
  constructor({ target, proxy, timeoutMs, tlsOptions, signal }) {
    super({ keepAlive: false, maxSockets: 1 })
    this._tunnelOptions = { target, proxy, timeoutMs, tlsOptions, signal }
  }

  createConnection(_options, callback) {
    let done = false
    const finish = (error, socket) => {
      if (done) return
      done = true
      callback(error, socket)
    }
    openTunnel(this._tunnelOptions).then(
      (socket) => finish(null, socket),
      (error) => finish(error),
    )
  }
}
