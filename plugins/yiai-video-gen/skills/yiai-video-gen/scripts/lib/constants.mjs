export const PLUGIN_NAME = 'yiai-video-gen'
export const VERSION = '0.6.12'

export const MODEL_LIST_TIMEOUT_MS = 30_000
export const CREATE_TIMEOUT_MS = 120_000
export const STATUS_TIMEOUT_MS = 60_000
export const DOWNLOAD_TIMEOUT_MS = 300_000
export const DOWNLOAD_RETRY_DELAYS_MS = [2000, 5000]
export const DEFAULT_POLL_INTERVAL_SECONDS = 5
export const MIN_POLL_INTERVAL_SECONDS = 0.05
export const DEFAULT_MAX_WAIT_SECONDS = 1800
export const MAX_TIMEOUT_SECONDS = 3600

export const MAX_LOCAL_IMAGE_BYTES = 20 * 1024 * 1024
export const MAX_REFERENCE_IMAGES = 9
export const MAX_API_RESPONSE_BYTES = 16 * 1024 * 1024
export const MAX_DOWNLOAD_BYTES = 512 * 1024 * 1024
export const MAX_REDIRECTS = 5

export const DEFAULT_OUTPUT_FALLBACK = 'yiai-videos'
export const DEFAULT_JOBS_FALLBACK = '.yiai-video-gen-jobs'
