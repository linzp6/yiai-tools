import http from 'node:http'
import https from 'node:https'
import { MAX_API_RESPONSE_BYTES, VERSION } from './constants.mjs'
import {
  HttpsOverProxyAgent,
  ProxyConfigError,
  selectProxy,
} from './proxy.mjs'
import { truncate } from './util.mjs'

export class HttpError extends Error {
  constructor(message, { code = 'http_error', mayHaveBeenSent = false, cause } = {}) {
    super(message)
    this.name = 'HttpError'
    this.code = code
    this.mayHaveBeenSent = mayHaveBeenSent
    if (cause) this.cause = cause
  }
}

export function userAgent() {
  return `yiai-video-gen/${VERSION}`
}

function headerPresent(headers, name) {
  const lower = name.toLowerCase()
  return Object.keys(headers).some((key) => key.toLowerCase() === lower)
}

function targetAddress(parsed) {
  const hostname = parsed.hostname.replace(/^\[/, '').replace(/\]$/, '')
  const port = parsed.port ? Number(parsed.port) : parsed.protocol === 'https:' ? 443 : 80
  return { hostname, port }
}

export function requestBuffer(url, options = {}) {
  const {
    method = 'GET',
    headers = {},
    body = null,
    timeoutMs = 600_000,
    maxResponseBytes = MAX_API_RESPONSE_BYTES,
    signal,
    env = process.env,
    tlsOptions,
  } = options

  return new Promise((resolve, reject) => {
    let parsed
    try {
      parsed = url instanceof URL ? url : new URL(url)
    } catch (error) {
      reject(new HttpError('无效的请求地址。', { code: 'invalid_url', cause: error }))
      return
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      reject(new HttpError('请求只支持 http:// 或 https:// 地址。', { code: 'unsupported_protocol' }))
      return
    }
    if (signal?.aborted) {
      reject(new HttpError('操作已中断，请求尚未发出。', { code: 'ABORT_ERR', mayHaveBeenSent: false }))
      return
    }

    let proxy = null
    try {
      proxy = selectProxy(parsed, env)
    } catch (error) {
      if (error instanceof ProxyConfigError) {
        reject(new HttpError(error.message, { code: error.code || 'proxy_config', mayHaveBeenSent: false }))
        return
      }
      throw error
    }

    const requestHeaders = { ...headers }
    if (!headerPresent(requestHeaders, 'user-agent')) {
      requestHeaders['User-Agent'] = userAgent()
    }
    let payload
    if (body !== null && body !== undefined) {
      payload = Buffer.isBuffer(body) ? body : Buffer.from(body)
      if (!headerPresent(requestHeaders, 'content-length')) {
        requestHeaders['Content-Length'] = String(payload.length)
      }
    }

    let transport = parsed.protocol === 'https:' ? https : http
    let requestTarget = parsed
    let requestOptions = { method, headers: requestHeaders, agent: false }
    let tunneledHttps = false
    let tunnelController = null
    let usesHttpProxy = false

    if (proxy && parsed.protocol === 'http:') {
      usesHttpProxy = true
      transport = proxy.protocol === 'https:' ? https : http
      requestTarget = null
      const proxyHeaders = { ...requestHeaders }
      if (!headerPresent(proxyHeaders, 'host')) proxyHeaders.Host = parsed.host
      if (proxy.authHeader && !headerPresent(proxyHeaders, 'proxy-authorization')) {
        proxyHeaders['Proxy-Authorization'] = proxy.authHeader
      }
      requestOptions = {
        host: proxy.hostname,
        port: proxy.port,
        method,
        headers: proxyHeaders,
        path: `${parsed.origin}${parsed.pathname}${parsed.search}`,
        agent: false,
      }
    } else if (proxy && parsed.protocol === 'https:') {
      tunnelController = new AbortController()
      tunneledHttps = true
      transport = https
      requestTarget = parsed
      requestOptions = {
        method,
        headers: requestHeaders,
        agent: new HttpsOverProxyAgent({
          target: targetAddress(parsed),
          proxy,
          timeoutMs,
          tlsOptions,
          signal: tunnelController.signal,
        }),
      }
    }

    let req
    try {
      req = requestTarget
        ? transport.request(requestTarget, requestOptions)
        : transport.request(requestOptions)
    } catch (error) {
      tunnelController?.abort()
      reject(new HttpError(`无法创建 HTTP 请求：${error.message}`, { code: error.code, cause: error }))
      return
    }

    let connected = false
    let settled = false
    let response = null
    let timer = null
    let abortListener = null

    const cleanup = () => {
      if (timer) clearTimeout(timer)
      timer = null
      if (signal && abortListener) signal.removeEventListener('abort', abortListener)
      abortListener = null
    }

    const finishReject = (error) => {
      if (settled) return
      settled = true
      cleanup()
      tunnelController?.abort()
      if (error instanceof HttpError) {
        reject(error)
      } else {
        reject(new HttpError(error?.message || 'HTTP 请求失败', {
          code: error?.code || 'http_error',
          mayHaveBeenSent: connected,
          cause: error,
        }))
      }
    }

    const finishResolve = (value) => {
      if (settled) return
      settled = true
      cleanup()
      resolve(value)
    }

    const abortAndReject = (message, code) => {
      const error = new HttpError(message, { code, mayHaveBeenSent: connected })
      finishReject(error)
      req.destroy()
      response?.destroy()
    }

    if (signal) {
      abortListener = () => abortAndReject('操作已中断。', 'ABORT_ERR')
      signal.addEventListener('abort', abortListener, { once: true })
    }

    timer = setTimeout(() => {
      abortAndReject(`等待网关响应超过 ${Math.round(timeoutMs / 1000)} 秒。`, 'ETIMEDOUT')
    }, timeoutMs)

    req.on('socket', (socket) => {
      if (tunneledHttps) {
        connected = true
        return
      }
      const eventName = transport === https ? 'secureConnect' : 'connect'
      if (socket.connecting) {
        socket.once(eventName, () => {
          connected = true
        })
      } else {
        connected = true
      }
    })

    req.on('error', (error) => finishReject(error))

    req.on('response', (res) => {
      if (usesHttpProxy && res.statusCode === 407) {
        finishReject(new HttpError(`代理要求认证（HTTP 407）。请检查 HTTP_PROXY / HTTPS_PROXY 中的代理凭据。`, {
          code: 'proxy_auth_required',
          mayHaveBeenSent: true,
        }))
        res.resume()
        req.destroy()
        return
      }
      response = res
      const chunks = []
      let total = 0
      res.on('data', (chunk) => {
        total += chunk.length
        if (total > maxResponseBytes) {
          const error = new HttpError(`网关响应超过大小上限（${maxResponseBytes} 字节）。`, {
            code: 'response_too_large',
            mayHaveBeenSent: true,
          })
          finishReject(error)
          res.destroy()
          req.destroy()
          return
        }
        chunks.push(chunk)
      })
      res.on('end', () => {
        finishResolve({
          statusCode: res.statusCode || 0,
          statusMessage: res.statusMessage || '',
          headers: res.headers,
          body: Buffer.concat(chunks),
        })
      })
      res.on('aborted', () => {
        finishReject(new HttpError('读取网关响应时连接中断。', {
          code: 'response_aborted',
          mayHaveBeenSent: true,
        }))
      })
      res.on('error', (error) => {
        finishReject(new HttpError(`读取网关响应失败：${error.message}`, {
          code: error.code || 'response_error',
          mayHaveBeenSent: true,
          cause: error,
        }))
      })
      res.on('close', () => {
        if (!res.complete) {
          finishReject(new HttpError('网关响应未完整返回。', {
            code: 'response_incomplete',
            mayHaveBeenSent: true,
          }))
        }
      })
    })

    try {
      if (payload) req.write(payload)
      req.end()
    } catch (error) {
      finishReject(error)
      req.destroy()
    }
  })
}

export function extractErrorMessage(responseBody, statusCode) {
  let text = ''
  try {
    const parsed = JSON.parse(responseBody.toString('utf8'))
    if (parsed && typeof parsed === 'object') {
      const candidate = parsed.error?.message ?? parsed.error?.type ?? parsed.message ?? parsed.detail
      if (typeof candidate === 'string') text = candidate
      else if (candidate && typeof candidate === 'object') text = JSON.stringify(candidate)
    }
  } catch {
    text = responseBody.toString('utf8')
  }
  text = truncate(text, 600)
  return text || `HTTP ${statusCode}`
}
