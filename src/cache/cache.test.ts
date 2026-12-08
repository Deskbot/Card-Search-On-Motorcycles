import { assertEquals } from "@std/assert"
import { newSearchable } from "../search/types.ts"
import { IndexSources, loadIndexSources } from "./cache.ts"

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
