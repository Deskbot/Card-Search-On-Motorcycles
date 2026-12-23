import { buildCardIndex } from "../indexer/buildIndex.ts"
import { deserializeIndex, Index, INDEX_FILE_VERSION, IndexFile, serializeIndex } from "../indexer/indexing.ts"
import { CardName, newCardName } from "../search/searchable.ts"
import { fetchYgoProCards } from "../ygopro/ygopro.ts"

export const DEFAULT_CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000 // 7 days

export type CardCacheFile<T> = {
  fetchedAt: string
  cards: T[]
}

export type CacheReadOptions = {
  maxAgeMs?: number
}

export type LoadCardDataOptions<T> =
  & CacheReadOptions
  & {
    cacheFile?: string
    fetchCards: () => Promise<T[]>
    serializeCardInfo?: (card: T) => unknown
    deserializeCardInfo?: (data: unknown) => T
  }

export type LoadCardIndexOptions =
  & CacheReadOptions
  & {
    /** Cards to index. Takes precedence over cached or fetched cards. */
    cards?: CardName[]
    /** Additional words to use when splitting compound words. Takes precedence over cached or fetched ones. */
    additionalWords?: string[]
    /** Fetches the cards and additional words when either isn't given or cached. */
    fetchIndexSources?: () => Promise<IndexSources>

    cardDataCacheFile?: string
    additionalWordsCacheFile?: string
    indexCacheFile?: string
    indexGzipCacheFile?: string
  }

/**
 * Everything an index is built from.
 * Both may come from the same card database, so they are fetched together to download it only once.
 */
export type IndexSources = {
  cards: CardName[]
  /** Words or names the English dictionary lacks. @see buildCardIndex */
  additionalWords: string[]
}

function defaultLoadCardIndexOptions(): LoadCardIndexOptions {
  return {
    fetchIndexSources: defaultFetchIndexSources,
  }
}

/**
 * Fetches every card from YgoPro. The additional words are the distinct archetype names of those cards, sorted.
 */
export async function defaultFetchIndexSources(): Promise<IndexSources> {
  const data = await fetchYgoProCards()

  const archetypes = new Set<string>()
  for (const card of data.cards) {
    if (card.archetype !== undefined) {
      archetypes.add(card.archetype)
    }
  }

  return {
    cards: data.cards.map((card) => newCardName(card.id, card.name)),
    additionalWords: [...archetypes].sort(),
  }
}

/**
 * Gets the cards and additional words to build an index from. Each is given, cached, or fetched (and then cached),
 * in that order. When either needs fetching, both come from the one fetch.
 */
export async function loadIndexSources(options: LoadCardIndexOptions): Promise<IndexSources> {
  let cards = options.cards ?? await readCachedCards(options)
  let additionalWords = options.additionalWords ?? await readCachedAdditionalWords(options)
  if (cards !== undefined && additionalWords !== undefined) {
    return { cards, additionalWords }
  }

  if (options.fetchIndexSources === undefined) {
    throw new Error(
      "Building an index requires cards and additional words, either given or cached, or fetchIndexSources to fetch them.",
    )
  }
  const fetched = await options.fetchIndexSources()
  const fetchedAt = new Date().toISOString()

  if (cards === undefined) {
    cards = fetched.cards
    if (options.cardDataCacheFile !== undefined) {
      await writeCache(options.cardDataCacheFile, { fetchedAt, cards })
    }
  }
  if (additionalWords === undefined) {
    additionalWords = fetched.additionalWords
    if (options.additionalWordsCacheFile !== undefined) {
      await writeCache(options.additionalWordsCacheFile, { fetchedAt, cards: additionalWords })
    }
  }

  return { cards, additionalWords }
}

/**
 * Reads the cached cards, or undefined if there is no up-to-date cache.
 */
async function readCachedCards(options: LoadCardIndexOptions): Promise<CardName[] | undefined> {
  if (options.cardDataCacheFile === undefined) {
    return undefined
  }
  const cache = await readCache<CardName>(options.cardDataCacheFile, options)

  // Keep only the id and name: caches written by older versions also hold fields derived from them.
  return cache?.cards.map((card) => newCardName(card.id, card.name))
}

/**
 * Reads the cached additional words, or undefined if there is no up-to-date cache.
 */
async function readCachedAdditionalWords(options: LoadCardIndexOptions): Promise<string[] | undefined> {
  if (options.additionalWordsCacheFile === undefined) {
    return undefined
  }
  const cache = await readCache<unknown>(options.additionalWordsCacheFile, options)
  if (cache === undefined) {
    return undefined
  }
  if (!cache.cards.every((word) => typeof word === "string")) {
    throw new Error(`Additional words cache ${options.additionalWordsCacheFile} contains values that aren't strings`)
  }
  return cache.cards as string[]
}

export async function loadCardData<T>(options: LoadCardDataOptions<T>): Promise<T[]> {
  if (options.cacheFile !== undefined) {
    const cache = await readCache<T>(options.cacheFile, options)
    if (cache !== undefined) {
      return cache.cards.map((card) => ({ ...card })) as T[]
    }
  }

  const cards = await options.fetchCards()
  if (options.cacheFile !== undefined) {
    await writeCache(options.cacheFile, {
      fetchedAt: new Date().toISOString(),
      cards,
    })
  }
  return cards
}

export async function loadCardIndex(options: LoadCardIndexOptions = defaultLoadCardIndexOptions()): Promise<Index> {
  if (options.indexCacheFile !== undefined) {
    const indexCache = await readIndexCache(options.indexCacheFile, options)
    if (indexCache !== undefined) {
      return deserializeIndex(indexCache)
    }
  }

  const { cards, additionalWords } = await loadIndexSources(options)
  const index = buildCardIndex(cards, additionalWords)

  if (options.indexCacheFile !== undefined) {
    const indexFile = serializeIndex(index)
    await writeIndexCache(options.indexCacheFile, indexFile)
    if (options.indexGzipCacheFile !== undefined) {
      await writeIndexCacheGzip(options.indexGzipCacheFile, indexFile)
    }
  }

  return index
}

export async function readCache<T>(filePath: string, options: CacheReadOptions = {}): Promise<CardCacheFile<T> | undefined> {
  let text: string
  try {
    text = await Deno.readTextFile(filePath)
  } catch {
    return undefined
  }

  const cache = JSON.parse(text) as CardCacheFile<T>
  if (isExpired(new Date(cache.fetchedAt), options.maxAgeMs)) {
    return undefined
  }
  if (!Array.isArray(cache.cards)) {
    return undefined
  }
  return cache
}

export async function writeCache<T>(filePath: string, cache: CardCacheFile<T>): Promise<void> {
  await ensureParentDir(filePath)
  await Deno.writeTextFile(filePath, JSON.stringify(cache))
}

export async function readIndexCache(filePath: string, options: CacheReadOptions = {}): Promise<IndexFile | undefined> {
  let text: string
  try {
    text = await Deno.readTextFile(filePath)
  } catch {
    return undefined
  }

  const stats = await Deno.stat(filePath)
  if (stats.mtime === null) {
    console.warn("Could not get age of index cache. Treating it as up to date.")
  }

  // If we have the file age and it's too old, return undefined to indicate we don't have the file cached.
  if (stats.mtime && isExpired(stats.mtime, options.maxAgeMs)) {
    return undefined
  }

  const cache = JSON.parse(text) as IndexFile

  // An index built by an older version is treated as missing, so that it is rebuilt and cached again.
  if (cache.version !== INDEX_FILE_VERSION) {
    return undefined
  }

  // Cards are serialised as an object keyed by card id.
  if (typeof cache.cards !== "object" || cache.cards === null || typeof cache.exact !== "object") {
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

export async function writeIndexCache(filePath: string, cache: IndexFile): Promise<void> {
  await ensureParentDir(filePath)
  await Deno.writeTextFile(filePath, JSON.stringify(cache))
}

export async function writeIndexCacheGzip(filePath: string, cache: IndexFile): Promise<void> {
  await ensureParentDir(filePath)
  const json = new Blob([JSON.stringify(cache)])

  // Compress in memory, then write the bytes. Passing the stream straight to Deno.writeFile doesn't type check under
  // dnt's Node shim, whose streams have Node's types rather than the DOM's.
  const gzipped = json.stream().pipeThrough(new CompressionStream("gzip"))
  const bytes = new Uint8Array(await new Response(gzipped).arrayBuffer())
  await Deno.writeFile(filePath, bytes)
}

export async function readFile(filePath: string): Promise<ReadableStream<Uint8Array<ArrayBuffer>>> {
  const file = await Deno.open(filePath)
  // Under dnt's Node shim this is Node's global ReadableStream, which has different types but is the same at runtime
  return file.readable as ReadableStream<Uint8Array<ArrayBuffer>>
}

function isExpired(mtime: Date, maxAgeMs = DEFAULT_CACHE_MAX_AGE_MS): boolean {
  const age = Date.now() - mtime.getTime()
  return age > maxAgeMs
}

async function ensureParentDir(filePath: string): Promise<void> {
  const parent = filePath.substring(0, filePath.lastIndexOf("/"))
  if (parent === "") {
    return
  }
  await Deno.mkdir(parent, { recursive: true })
}
