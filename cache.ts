import { CACHE_FILE, CACHE_MAX_AGE_MS, INDEX_CACHE_FILE, INDEX_CACHE_GZIP } from "./backend-config.ts";
import { fetchCardData } from "./data.ts";
import { IndexFile, SerializableCardInfo } from "./indexing.ts";

export type CacheFile = { fetchedAt: string; cards: SerializableCardInfo[] }

export async function loadCardData(): Promise<SerializableCardInfo[]> {
  const cache = await readCache()
  if (cache) {
    return cache.cards
  }

  const cards = await fetchCardData()
  await writeCache({ fetchedAt: new Date().toISOString(), cards })
  return cards
}

export async function readCache(): Promise<CacheFile | null> {
  let text: string
  try {
    text = await Deno.readTextFile(CACHE_FILE)
  } catch {
    return null
  }

  const cache = JSON.parse(text) as CacheFile
  const age = Date.now() - new Date(cache.fetchedAt).getTime()
  if (age > CACHE_MAX_AGE_MS) {
    return null
  }
  if (!Array.isArray(cache.cards)) {
    return null
  }
  return cache
}

export async function writeCache(cache: CacheFile): Promise<void> {
  try {
    await Deno.writeTextFile(CACHE_FILE, JSON.stringify(cache))
  } catch (error) {
    console.error("Unable to write cache file:", error)
  }
}

export async function readIndexCache(): Promise<IndexFile | null> {
  let text: string
  try {
    text = await Deno.readTextFile(INDEX_CACHE_FILE)
  } catch {
    return null
  }

  const cache = JSON.parse(text) as IndexFile
  const age = Date.now() - new Date(cache.fetchedAt).getTime()
  if (age > CACHE_MAX_AGE_MS) {
    return null
  }
  if (!Array.isArray(cache.cards) || typeof cache.exact !== "object") {
    return null
  }
  if (cache.wordTree !== undefined && cache.wordTree !== null && typeof cache.wordTree !== "object") {
    return null
  }
  if (cache.wordTrie !== undefined && cache.wordTrie !== null && typeof cache.wordTrie !== "object") {
    return null
  }

  return cache
}

export async function writeIndexCache(cache: IndexFile): Promise<void> {
  try {
    await Deno.writeTextFile(INDEX_CACHE_FILE, JSON.stringify(cache))

    const bytes = new TextEncoder().encode(JSON.stringify(cache))
    const stream = new CompressionStream("gzip")
    const writer = stream.writable.getWriter()

    const writeGzipPromise = writer.write(bytes)
    const writeFilePromise = Deno.writeFile(INDEX_CACHE_GZIP, stream.readable)

    await writer.close()
    await writeGzipPromise
    await writeFilePromise

  } catch (error) {
    console.error("Unable to write index cache file:", error)
  }
}

export async function readIndexCacheGzip(): Promise<ReadableStream<Uint8Array<ArrayBuffer>>> {
  const file = await Deno.open(INDEX_CACHE_GZIP)
  return file.readable
}
