import http from 'node:http'
import https from 'node:https'
import { MAX_API_RESPONSE_BYTES, VERSION } from './constants.mjs'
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
  return `yiai-image-gen/${VERSION}`
}

export function requestBuffer(url, options = {}) {
  const {
    method = 'GET',
    headers = {},
    body = null,
    timeoutMs = 600_000,
    maxResponseBytes = MAX_API_RESPONSE_BYTES,
    signal,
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

    const requestHeaders = { ...headers }
    if (!Object.keys(requestHeaders).some((name) => name.toLowerCase() === 'user-agent')) {
      requestHeaders['User-Agent'] = userAgent()
    }
    let payload
    if (body !== null && body !== undefined) {
      payload = Buffer.isBuffer(body) ? body : Buffer.from(body)
      if (!Object.keys(requestHeaders).some((name) => name.toLowerCase() === 'content-length')) {
        requestHeaders['Content-Length'] = String(payload.length)
      }
    }

    const transport = parsed.protocol === 'https:' ? https : http
    let req
    try {
      req = transport.request(parsed, {
        method,
        headers: requestHeaders,
        agent: false,
      })
    } catch (error) {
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
      const eventName = parsed.protocol === 'https:' ? 'secureConnect' : 'connect'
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
