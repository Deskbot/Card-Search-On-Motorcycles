import { buildCardIndex } from "../indexer/buildIndex.ts"
import { deserializeIndex, Index, INDEX_FILE_VERSION, IndexFile, serializeIndex } from "../search/indexing.ts"
import { newSearchable, Searchable } from "../search/types.ts"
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
    cards?: Searchable[]
    /** Archetype names to use when splitting compound words. Takes precedence over cached or fetched ones. */
    archetypes?: string[]
    /** Fetches the cards and archetype names when either isn't given or cached. */
    fetchIndexSources?: () => Promise<IndexSources>

    cardDataCacheFile?: string
    /**
     * Where to cache archetype names. They are only needed to build the index,
     * so they are kept apart from the card data, which is also served to the browser.
     */
    archetypeCacheFile?: string
    indexCacheFile?: string
    indexGzipCacheFile?: string
  }

/**
 * Everything an index is built from.
 * Both come from the same card database, so they are fetched together to download it only once.
 */
export type IndexSources = {
  cards: Searchable[]
  /** Archetype names, e.g. "Watt". @see buildCardIndex */
  archetypes: string[]
}

function defaultLoadCardIndexOptions(): LoadCardIndexOptions {
  return {
    fetchIndexSources: defaultFetchIndexSources,
  }
}

/**
 * Fetches every card from YgoPro, along with the distinct archetype names of those cards, sorted.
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
    cards: data.cards.map((card) => newSearchable(card.id, card.name)),
    archetypes: [...archetypes].sort(),
  }
}

/**
 * Gets the cards and archetype names to build an index from. Each is given, cached, or fetched (and then cached),
 * in that order. When either needs fetching, both come from the one fetch.
 */
export async function loadIndexSources(options: LoadCardIndexOptions): Promise<IndexSources> {
  let cards = options.cards ?? await readCachedCards(options)
  let archetypes = options.archetypes ?? await readCachedArchetypes(options)
  if (cards !== undefined && archetypes !== undefined) {
    return { cards, archetypes }
  }

  if (options.fetchIndexSources === undefined) {
    throw new Error(
      "Building an index requires cards and archetypes, either given or cached, or fetchIndexSources to fetch them.",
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
  if (archetypes === undefined) {
    archetypes = fetched.archetypes
    if (options.archetypeCacheFile !== undefined) {
      await writeCache(options.archetypeCacheFile, { fetchedAt, cards: archetypes })
    }
  }

  return { cards, archetypes }
}

/**
 * Reads the cached cards, or undefined if there is no up-to-date cache.
 */
async function readCachedCards(options: LoadCardIndexOptions): Promise<Searchable[] | undefined> {
  if (options.cardDataCacheFile === undefined) {
    return undefined
  }
  const cache = await readCache<Searchable>(options.cardDataCacheFile, options)

  // Rebuild each card from its id and name rather than trusting the cached derived fields (norm, word spans, etc.),
  // so that changes to how cards are tokenised take effect without needing to re-fetch the card data.
  return cache?.cards.map((card) => newSearchable(card.id, card.name))
}

/**
 * Reads the cached archetype names, or undefined if there is no up-to-date cache.
 */
async function readCachedArchetypes(options: LoadCardIndexOptions): Promise<string[] | undefined> {
  if (options.archetypeCacheFile === undefined) {
    return undefined
  }
  const cache = await readCache<unknown>(options.archetypeCacheFile, options)
  if (cache === undefined) {
    return undefined
  }
  if (!cache.cards.every((archetype) => typeof archetype === "string")) {
    throw new Error(`Archetype cache ${options.archetypeCacheFile} contains values that aren't names`)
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

  const { cards, archetypes } = await loadIndexSources(options)
  const index = buildCardIndex(cards, archetypes)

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
  const bytes = new TextEncoder().encode(JSON.stringify(cache))
  const stream = new CompressionStream("gzip")
  const writer = stream.writable.getWriter()

  const writeGzipPromise = writer.write(bytes)
  const writeFilePromise = Deno.writeFile(filePath, stream.readable)

  await writer.close()
  await writeGzipPromise
  await writeFilePromise
}

export async function readFile(filePath: string): Promise<ReadableStream<Uint8Array<ArrayBuffer>>> {
  const file = await Deno.open(filePath)
  return file.readable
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
