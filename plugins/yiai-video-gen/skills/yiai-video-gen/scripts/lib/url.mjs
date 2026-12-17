import { CliError } from './util.mjs'

const ENDPOINT_SUFFIX = /\/(?:images\/generations|images\/edits|images|models|chat\/completions|responses|videos(?:\/.*)?|v2\/video_generation|v2\/query\/video_generation(?:\/.*)?|api\/v3\/contents\/generations\/tasks(?:\/.*)?|api\/v1\/services\/aigc\/video-generation\/video-synthesis|api\/v1\/tasks(?:\/.*)?)$/i

export function normalizeBaseUrl(raw) {
  if (typeof raw !== 'string') {
    throw new CliError('YiAI 网关地址必须是 URL 字符串。', { code: 'invalid_base_url' })
  }
  const trimmed = raw.trim()
  if (!trimmed) {
    throw new CliError('YiAI 网关地址不能为空。', { code: 'invalid_base_url' })
  }
  if (/\s/.test(trimmed)) {
    throw new CliError('YiAI 网关地址中不能包含空白字符。', { code: 'invalid_base_url' })
  }

  let parsed
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new CliError('YiAI 网关地址不是合法 URL。请填写形如 https://yiai.example.com 的地址。', {
      code: 'invalid_base_url',
    })
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new CliError('YiAI 网关地址只支持 http:// 或 https://。', { code: 'invalid_base_url' })
  }
  if (parsed.username || parsed.password) {
    throw new CliError('YiAI 网关地址不能包含用户名或密码。请把凭据放在 API Key 配置中。', {
      code: 'invalid_base_url',
    })
  }
  if (parsed.search || parsed.hash) {
    throw new CliError('YiAI 网关地址不能包含查询参数或 # 片段。', { code: 'invalid_base_url' })
  }

  let pathname = parsed.pathname.replace(/\/+$/u, '')
  if (ENDPOINT_SUFFIX.test(pathname)) {
    throw new CliError('请填写 YiAI 网关根地址，不要包含 /v1/models、/v1/videos 或视频任务等 API 路径。', {
      code: 'invalid_base_url',
    })
  }
  while (/\/v1$/i.test(pathname)) {
    pathname = pathname.slice(0, -3).replace(/\/+$/u, '')
  }
  if (pathname === '/') pathname = ''

  const origin = parsed.origin
  return {
    baseUrl: `${origin}${pathname}`,
    origin,
    pathPrefix: pathname,
    protocol: parsed.protocol,
    insecure: parsed.protocol === 'http:',
  }
}

export function apiUrl(base, endpoint) {
  const info = typeof base === 'string' ? normalizeBaseUrl(base) : base
  const cleanEndpoint = String(endpoint).replace(/^\/+/, '')
  return `${info.baseUrl}/v1/${cleanEndpoint}`
}

export function nativeUrl(base, route) {
  const info = typeof base === 'string' ? normalizeBaseUrl(base) : base
  const cleanRoute = String(route).replace(/^\/+/, '')
  return `${info.baseUrl}/${cleanRoute}`
}

export function validateDownloadUrl(raw) {
  let parsed
  try {
    parsed = new URL(String(raw))
  } catch {
    throw new CliError('视频结果链接不是合法 URL。', { code: 'invalid_download_url' })
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new CliError('视频结果链接只支持 http:// 或 https://。', { code: 'invalid_download_url' })
  }
  if (parsed.username || parsed.password) {
    throw new CliError('视频结果链接不能包含用户名或密码。', { code: 'invalid_download_url' })
  }
  return parsed.toString()
}
