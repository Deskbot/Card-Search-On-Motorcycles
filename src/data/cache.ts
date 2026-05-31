import { buildCardIndex, Index, IndexFile, indexFileToIndex, indexToFile } from "../search/indexing.ts"
import { SearchableCard, SerializableSearchableCard } from "./types.ts"

export const DEFAULT_CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000 // 7 days
export const INDEX_CACHE_VERSION = 2

export type CardCacheFile<TCard extends SearchableCard = SearchableCard> = {
  fetchedAt: string
  cards: SerializableSearchableCard<TCard>[]
}

export type CacheReadOptions = {
  maxAgeMs?: number
}

export type LoadCardDataOptions<TCard extends SearchableCard> =
  & CacheReadOptions
  & {
    cacheFile?: string
    fetchCards: () => Promise<TCard[]>
  }

export type LoadCardIndexOptions<TCard extends SearchableCard> =
  & CacheReadOptions
  & {
    cards?: TCard[]
    fetchCards?: () => Promise<TCard[]>
    cardDataCacheFile?: string
    indexCacheFile?: string
    indexGzipCacheFile?: string
  }

export async function loadCardData<TCard extends SearchableCard>(
  options: LoadCardDataOptions<TCard>,
): Promise<TCard[]> {
  if (options.cacheFile !== undefined) {
    const cache = await readCache<TCard>(options.cacheFile, options)
    if (cache !== undefined) {
      return cache.cards.map((card) => ({
        ...card,
        words: new Set(card.words),
      })) as TCard[]
    }
  }

  const cards = await options.fetchCards()
  if (options.cacheFile !== undefined) {
    await writeCache(options.cacheFile, {
      fetchedAt: new Date().toISOString(),
      cards: cards.map((card) => ({
        ...card,
        words: Array.from(card.words),
      })),
    })
  }
  return cards
}

export async function loadCardIndex<TCard extends SearchableCard>(
  options: LoadCardIndexOptions<TCard>,
): Promise<Index<TCard>> {
  if (options.indexCacheFile !== undefined) {
    const indexCache = await readIndexCache<TCard>(
      options.indexCacheFile,
      options,
    )
    if (indexCache !== undefined) {
      return indexFileToIndex(indexCache)
    }
  }

  const cards = options.cards ?? await loadCardsForIndex(options)
  const index = buildCardIndex(cards)

  if (options.indexCacheFile !== undefined) {
    const indexFile = indexToFile(index)
    await writeIndexCache(options.indexCacheFile, indexFile)
    if (options.indexGzipCacheFile !== undefined) {
      await writeIndexCacheGzip(options.indexGzipCacheFile, indexFile)
    }
  }

  return index
}

export async function readCache<TCard extends SearchableCard>(
  filePath: string,
  options: CacheReadOptions = {},
): Promise<CardCacheFile<TCard> | undefined> {
  let text: string
  try {
    text = await Deno.readTextFile(filePath)
  } catch {
    return undefined
  }

  const cache = JSON.parse(text) as CardCacheFile<TCard>
  if (isExpired(cache.fetchedAt, options.maxAgeMs)) {
    return undefined
  }
  if (!Array.isArray(cache.cards)) {
    return undefined
  }
  return cache
}

export async function writeCache<TCard extends SearchableCard>(
  filePath: string,
  cache: CardCacheFile<TCard>,
): Promise<void> {
  await ensureParentDir(filePath)
  await Deno.writeTextFile(filePath, JSON.stringify(cache))
}

export async function readIndexCache<TCard extends SearchableCard>(
  filePath: string,
  options: CacheReadOptions = {},
): Promise<IndexFile<TCard> | undefined> {
  let text: string
  try {
    text = await Deno.readTextFile(filePath)
  } catch {
    return undefined
  }

  const cache = JSON.parse(text) as IndexFile<TCard>
  if (cache.version !== INDEX_CACHE_VERSION) {
    return undefined
  }
  if (isExpired(cache.fetchedAt, options.maxAgeMs)) {
    return undefined
  }
  if (!Array.isArray(cache.cards) || typeof cache.exact !== "object") {
    return undefined
  }
  if (
    cache.wordTree !== undefined && cache.wordTree !== null &&
    typeof cache.wordTree !== "object"
  ) {
    return undefined
  }
  if (
    cache.wordTrie !== undefined && cache.wordTrie !== null &&
    typeof cache.wordTrie !== "object"
  ) {
    return undefined
  }

  return cache
}

export async function writeIndexCache<TCard extends SearchableCard>(
  filePath: string,
  cache: IndexFile<TCard>,
): Promise<void> {
  await ensureParentDir(filePath)
  await Deno.writeTextFile(filePath, JSON.stringify(cache))
}

export async function writeIndexCacheGzip<TCard extends SearchableCard>(
  filePath: string,
  cache: IndexFile<TCard>,
): Promise<void> {
  await ensureParentDir(filePath)
  const bytes = new TextEncoder().encode(JSON.stringify(cache))
  const stream = new CompressionStream("gzip")
  const writer = stream.writable.getWriter()

  const writeGzipPromise = writer.write(bytes)
  const writeFilePromise = Deno.writeFile(filePath, stream.readable)

  await writer.close()
  await writeGzipPromise
  await writeFilePromise
}

export async function readIndexCacheGzip(
  filePath: string,
): Promise<ReadableStream<Uint8Array<ArrayBuffer>>> {
  const file = await Deno.open(filePath)
  return file.readable
}

async function loadCardsForIndex<TCard extends SearchableCard>(
  options: LoadCardIndexOptions<TCard>,
): Promise<TCard[]> {
  if (options.fetchCards === undefined) {
    throw new Error(
      "loadCardIndex requires cards or fetchCards when no valid index cache exists.",
    )
  }

  return await loadCardData({
    cacheFile: options.cardDataCacheFile,
    fetchCards: options.fetchCards,
    maxAgeMs: options.maxAgeMs,
  })
}

function isExpired(
  fetchedAt: string,
  maxAgeMs = DEFAULT_CACHE_MAX_AGE_MS,
): boolean {
  const age = Date.now() - new Date(fetchedAt).getTime()
  return age > maxAgeMs
}

async function ensureParentDir(filePath: string): Promise<void> {
  const parent = filePath.substring(0, filePath.lastIndexOf("/"))
  if (parent === "") {
    return
  }
  await Deno.mkdir(parent, { recursive: true })
}
