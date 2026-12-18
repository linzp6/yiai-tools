export const PLUGIN_NAME = 'yiai-image-gen'
export const VERSION = '0.6.0'
export const DEFAULT_MODEL = 'gpt-image-2'

export const MAX_ITEMS_PER_RUN = 100
export const MAX_CONCURRENCY = 8
export const MIN_TIMEOUT_SECONDS = 1
export const MAX_TIMEOUT_SECONDS = 3600
export const DEFAULT_TIMEOUT_SECONDS = 600

export const MODEL_LIST_TIMEOUT_MS = 30_000
export const DOWNLOAD_TIMEOUT_MS = 120_000
export const DOWNLOAD_RETRY_DELAYS_MS = [2000, 5000]
export const MAX_LOCAL_IMAGE_BYTES = 20 * 1024 * 1024
export const MAX_API_RESPONSE_BYTES = 256 * 1024 * 1024
export const MAX_DOWNLOAD_BYTES = 128 * 1024 * 1024
export const MAX_REDIRECTS = 5

export const DEFAULT_OUTPUT_FALLBACK = 'yiai-images'
export const DEFAULT_JOBS_FALLBACK = '.yiai-image-gen-jobs'
