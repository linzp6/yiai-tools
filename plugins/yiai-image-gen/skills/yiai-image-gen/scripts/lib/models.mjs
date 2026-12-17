import { MODEL_LIST_TIMEOUT_MS } from './constants.mjs'
import { extractErrorMessage, requestBuffer } from './http.mjs'
import { apiUrl } from './url.mjs'
import { CliError, redactText, truncate } from './util.mjs'

export async function fetchVisibleModels(settings, { signal, env = process.env, timeoutMs = MODEL_LIST_TIMEOUT_MS } = {}) {
  if (!settings?.base) {
    throw new CliError('尚未配置 YiAI 网关地址。', {
      code: 'missing_base_url',
      hint: '请先让 Agent 配置网关地址，或使用 --set-base-url。',
    })
  }
  if (!settings?.apiKey) {
    throw new CliError('尚未配置 YiAI API Key。', {
      code: 'missing_api_key',
      hint: '请先让 Agent 配置 API Key，或使用 --set-key。',
    })
  }
  let response
  try {
    response = await requestBuffer(apiUrl(settings.base, 'models'), {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${settings.apiKey}`,
        Accept: 'application/json',
      },
      timeoutMs,
      signal,
      env,
    })
  } catch (error) {
    throw new CliError(`请求 /v1/models 失败：${truncate(error.message, 400)}`, {
      code: error.code || 'model_list_failed',
    })
  }
  if (response.statusCode < 200 || response.statusCode >= 300) {
    const message = redactText(extractErrorMessage(response.body, response.statusCode), [settings.apiKey])
    throw new CliError(
      `请求 /v1/models 返回 HTTP ${response.statusCode}：${truncate(message, 500)}`,
      { code: 'model_list_failed' },
    )
  }
  let parsed
  try {
    parsed = JSON.parse(response.body.toString('utf8'))
  } catch {
    throw new CliError('/v1/models 返回的内容不是有效 JSON。', { code: 'model_list_invalid' })
  }
  if (Array.isArray(parsed)) return parsed
  if (Array.isArray(parsed?.data)) return parsed.data
  if (Array.isArray(parsed?.models)) return parsed.models
  throw new CliError('/v1/models 返回格式不符合预期，缺少 data 数组。', { code: 'model_list_invalid' })
}
