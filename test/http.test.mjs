import test from 'node:test'
import assert from 'node:assert/strict'
import { extractErrorMessage, HttpError, requestBuffer } from '../plugins/yiai-image-gen/skills/yiai-image-gen/scripts/lib/http.mjs'
import { sendJson, startServer } from './helpers.mjs'

test('requestBuffer sends method, headers and body and returns the response', async () => {
  const mock = await startServer((req, res, record) => {
    sendJson(res, 200, {
      method: record.method,
      auth: record.headers.authorization,
      contentType: record.headers['content-type'],
      body: record.body.toString('utf8'),
    })
  })
  try {
    const response = await requestBuffer(`${mock.baseUrl}/echo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer test-key' },
      body: Buffer.from('{"hello":"world"}'),
      timeoutMs: 2000,
      env: {},
    })
    assert.equal(response.statusCode, 200)
    const parsed = JSON.parse(response.body.toString('utf8'))
    assert.equal(parsed.method, 'POST')
    assert.equal(parsed.auth, 'Bearer test-key')
    assert.equal(parsed.body, '{"hello":"world"}')
    assert.match(response.headers['content-type'], /^application\/json/)
  } finally {
    await mock.close()
  }
})

test('HTTP 4xx and 5xx are returned to the caller for classification', async () => {
  const mock = await startServer((req, res, record) => {
    if (record.url.startsWith('/v1/images/')) {
      sendJson(res, 401, { error: { message: 'bad key', type: 'invalid_request_error' } })
    } else {
      sendJson(res, 302, {})
    }
  })
  try {
    const unauthorized = await requestBuffer(`${mock.baseUrl}/v1/images/generations`, {
      method: 'POST',
      timeoutMs: 2000,
      env: {},
    })
    assert.equal(unauthorized.statusCode, 401)
    assert.match(extractErrorMessage(unauthorized.body, 401), /bad key/)
    assert.equal(extractErrorMessage(Buffer.from('plain error'), 400), 'plain error')
    assert.equal(extractErrorMessage(Buffer.alloc(0), 502), 'HTTP 502')
  } finally {
    await mock.close()
  }
})

test('connection refused happens before the request is sent', async () => {
  const mock = await startServer((req, res) => sendJson(res, 200, {}))
  const url = `${mock.baseUrl}/never`
  await mock.close()
  await assert.rejects(
    requestBuffer(url, { method: 'POST', timeoutMs: 2000, env: {} }),
    (error) => error instanceof HttpError &&
      error.mayHaveBeenSent === false &&
      ['ECONNREFUSED', 'ECONNRESET', 'EADDRNOTAVAIL'].includes(error.code),
  )
})

test('a timeout after connecting is marked as possibly sent', async () => {
  let reached
  const requestSeen = new Promise((resolve) => { reached = resolve })
  const mock = await startServer(() => {
    reached()
    return new Promise(() => {})
  })
  try {
    await assert.rejects(
      requestBuffer(`${mock.baseUrl}/v1/images/generations`, {
        method: 'POST',
        timeoutMs: 150,
        env: {},
      }),
      (error) => error instanceof HttpError && error.code === 'ETIMEDOUT' && error.mayHaveBeenSent === true,
    )
    await requestSeen
    assert.equal(mock.requests.length, 1)
  } finally {
    await mock.close()
  }
})

test('aborting after connecting is marked as possibly sent', async () => {
  let reached
  const requestSeen = new Promise((resolve) => { reached = resolve })
  const mock = await startServer(() => {
    reached()
    return new Promise(() => {})
  })
  try {
    const controller = new AbortController()
    const pending = requestBuffer(`${mock.baseUrl}/v1/images/generations`, {
      method: 'POST',
      timeoutMs: 5000,
      signal: controller.signal,
      env: {},
    })
    await requestSeen
    controller.abort()
    await assert.rejects(
      pending,
      (error) => error instanceof HttpError && error.code === 'ABORT_ERR' && error.mayHaveBeenSent === true,
    )
    assert.equal(mock.requests.length, 1)
  } finally {
    await mock.close()
  }
})

test('an oversized response is rejected after the request was sent', async () => {
  const mock = await startServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/plain' })
    res.end('x'.repeat(200))
  })
  try {
    await assert.rejects(
      requestBuffer(`${mock.baseUrl}/large`, { maxResponseBytes: 50, timeoutMs: 2000, env: {} }),
      (error) => error.code === 'response_too_large' && error.mayHaveBeenSent === true,
    )
  } finally {
    await mock.close()
  }
})

test('requestBuffer does not follow redirects automatically', async () => {
  const mock = await startServer((req, res) => {
    res.writeHead(307, { Location: 'https://elsewhere.example.com/' })
    res.end()
  })
  try {
    const response = await requestBuffer(`${mock.baseUrl}/redirect`, { timeoutMs: 2000, env: {} })
    assert.equal(response.statusCode, 307)
    assert.equal(mock.requests.length, 1)
  } finally {
    await mock.close()
  }
})
