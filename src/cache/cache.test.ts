import { assertEquals } from "@std/assert"
import { INDEX_FILE_VERSION } from "../search/indexing.ts"
import { newSearchable } from "../search/searchable.ts"
import { IndexSources, loadCardIndex, loadIndexSources, readIndexCache } from "./cache.ts"

const sources: IndexSources = {
  cards: [newSearchable(1, "Wattuna")],
  archetypes: ["Watt"],
}

Deno.test(async function loadIndexSources_nothingCached_fetchesOnceAndCachesBoth() {
  const cacheDir = await Deno.makeTempDir()
  try {
    // Given no cached cards or archetypes
    const options = {
      cardDataCacheFile: cacheDir + "/cards.json",
      archetypeCacheFile: cacheDir + "/archetypes.json",
      fetchIndexSources: () => {
        fetches += 1
        return Promise.resolve(sources)
      },
    }
    let fetches = 0

    // When both are loaded, then again
    const first = await loadIndexSources(options)
    const second = await loadIndexSources(options)

    // Then the card database is fetched once for both, and the second load comes from the caches
    assertEquals(fetches, 1)
    assertEquals(first.archetypes, ["Watt"])
    assertEquals(second.archetypes, ["Watt"])
    assertEquals(second.cards.map((card) => card.name), ["Wattuna"])
  } finally {
    await Deno.remove(cacheDir, { recursive: true })
  }
})

Deno.test(async function loadIndexSources_onlyArchetypesMissing_keepsGivenCards() {
  // Given cards but no archetypes
  const givenCards = [newSearchable(2, "Dark Magician")]

  // When the sources are loaded
  const loaded = await loadIndexSources({
    cards: givenCards,
    fetchIndexSources: () => Promise.resolve(sources),
  })

  // Then the fetch only supplies the archetypes
  assertEquals(loaded.cards, givenCards)
  assertEquals(loaded.archetypes, ["Watt"])
})

Deno.test(async function loadCardIndex_indexCacheFromOlderVersion_rebuildsAndRecaches() {
  const cacheDir = await Deno.makeTempDir()
  const indexCacheFile = cacheDir + "/index.json"
  try {
    // Given an index cache written by an older version
    await Deno.writeTextFile(indexCacheFile, JSON.stringify({ version: INDEX_FILE_VERSION - 1, cards: {}, exact: {} }))

    // When the index is loaded
    const index = await loadCardIndex({ ...sources, indexCacheFile })

    // Then it is rebuilt from the sources, and the cache is replaced with the current version
    assertEquals([...index.cards.values()].map((card) => card.name), ["Wattuna"])
    assertEquals((await readIndexCache(indexCacheFile))?.version, INDEX_FILE_VERSION)
  } finally {
    await Deno.remove(cacheDir, { recursive: true })
  }
})

Deno.test(async function loadCardIndex_currentIndexCache_usedWithoutFetching() {
  const cacheDir = await Deno.makeTempDir()
  const indexCacheFile = cacheDir + "/index.json"
  try {
    // Given an index cache written by this version
    await loadCardIndex({ ...sources, indexCacheFile })

    // When the index is loaded with nothing to build it from
    const index = await loadCardIndex({
      indexCacheFile,
      fetchIndexSources: () => Promise.reject(new Error("The cached index should have been used")),
    })

    // Then the cached index is used
    assertEquals([...index.cards.values()].map((card) => card.name), ["Wattuna"])
  } finally {
    await Deno.remove(cacheDir, { recursive: true })
  }
})
