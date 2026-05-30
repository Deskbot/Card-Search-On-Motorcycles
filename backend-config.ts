export const CACHE_PATH = "/tmp/ytdb-cache"
export const CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
export const SERVER_PORT = 8000
export const SERVER_URL = `http://localhost:${SERVER_PORT}`
export const CACHE_FILE = CACHE_PATH + "/cards.json"
export const INDEX_CACHE_FILE = CACHE_PATH + "/index.json"
export const INDEX_CACHE_GZIP = CACHE_PATH + "/index.json.gz"
